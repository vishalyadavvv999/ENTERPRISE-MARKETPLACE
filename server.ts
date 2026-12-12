import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { ENV } from './server/config/env.ts';
import { getDbDiagnostics, getDbMode, initDatabase } from './server/db/store.ts';
import { requireAuth, requireRole } from './server/middleware/auth.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { listingRouter } from './server/routes/listingRoutes.ts';
import { inquiryRouter } from './server/routes/inquiryRoutes.ts';
import { UPLOADS_DIR, uploadRouter } from './server/routes/uploadRoutes.ts';
import { auctionRouter } from './server/routes/auctionRoutes.ts';
import { adminRouter } from './server/routes/adminRoutes.ts';
import { contactRouter } from './server/routes/contactRoutes.ts';
import { catalogueRouter } from './server/routes/catalogueRoutes.ts';
import { enterpriseRouter } from './server/routes/enterpriseRoutes.ts';
import { monetizationRouter } from './server/routes/monetizationRoutes.ts';
import { ecosystemRouter } from './server/routes/ecosystemRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ZIP_EXCLUDED = new Set([
  'node_modules',
  'dist',
  '.git',
  '.aistudio',
  '.env',
  '.env.local',
  '.DS_Store',
  'uploads',
]);

function addDirectoryToZip(zip: JSZip, dirPath: string, zipFolderPath = '') {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (ZIP_EXCLUDED.has(entry.name)) {
      continue;
    }
    const relPath = zipFolderPath ? `${zipFolderPath}/${entry.name}` : entry.name;
    if (relPath === 'server/data') {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, fullPath, relPath);
    } else if (entry.isFile()) {
      const data = fs.readFileSync(fullPath);
      zip.file(relPath, data);
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '18mb' }));

  const isAllowedOrigin = (originHeader: string, reqHost?: string): boolean => {
    try {
      const parsed = new URL(originHeader);
      if (reqHost && parsed.host === reqHost) return true;
      if (ENV.corsOrigins.includes('*') || ENV.corsOrigins.includes(parsed.origin)) return true;
      if (
        !ENV.isProd &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  // Credentialed CORS support for split Vercel/Render deployments & local dev
  app.use('/api', (req, res, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (origin && isAllowedOrigin(origin, req.headers.host)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With'
      );
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // CSRF origin guard for cookie-authenticated state-changing requests
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      next();
      return;
    }
    const hasBearer =
      typeof req.headers.authorization === 'string' &&
      req.headers.authorization.startsWith('Bearer ');
    const hasCookie =
      typeof req.headers.cookie === 'string' && req.headers.cookie.includes('gea_session=');
    if (!hasBearer && hasCookie) {
      const origin = req.headers.origin || req.headers.referer;
      const host = req.headers.host;
      if (origin && host) {
        try {
          const parsedOrigin = new URL(origin);
          const sameHost = parsedOrigin.host === host;
          const allowlistedXhr =
            isAllowedOrigin(parsedOrigin.origin, host) &&
            req.headers['x-requested-with'] === 'XMLHttpRequest';
          if (!sameHost && !allowlistedXhr) {
            res.status(403).json({ message: 'Cross-origin mutation blocked.' });
            return;
          }
        } catch {
          res.status(403).json({ message: 'Invalid request origin.' });
          return;
        }
      }
    }
    next();
  });

  try {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
  } catch (err) {
    console.warn('Could not pre-create uploads directory:', err instanceof Error ? err.message : err);
  }
  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      next();
    },
    express.static(UPLOADS_DIR)
  );

  app.get('/api/health', (_req, res) => {
    const diag = getDbDiagnostics();
    res.json({
      status: 'ok',
      service: 'global-e-marketplace',
      mode: ENV.isProd ? 'production' : 'development',
      dbMode: diag.dbMode,
      mongodbConfigured: diag.mongodbConfigured,
      mongooseReadyState: diag.mongooseReadyState,
      ...(diag.lastMongoError ? { lastMongoError: diag.lastMongoError } : {}),
      corsOriginsConfigured: ENV.corsOrigins.length,
      freeMarketplaceLaunch: ENV.freeMarketplaceLaunch,
    });
  });

  app.use('/api', authRouter);
  app.use('/api', listingRouter);
  app.use('/api', inquiryRouter);
  app.use('/api', uploadRouter);
  app.use('/api', auctionRouter);
  app.use('/api', adminRouter);
  app.use('/api', contactRouter);
  app.use('/api', catalogueRouter);
  app.use('/api', enterpriseRouter);
  app.use('/api', monetizationRouter);
  app.use('/api', ecosystemRouter);

  app.use(
    (
      err: Error,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (
        err.name === 'MongooseError' ||
        err.name === 'MongoNetworkError' ||
        err.message?.includes('buffering timed out')
      ) {
        console.warn('[AI Studio] Database offline — returning fallback response');
        if (req.method === 'GET') {
          res.json(req.path.endsWith('s') || req.path.endsWith('s/') ? [] : {});
          return;
        }
        res.status(503).json({
          error: 'Service temporarily unavailable (database offline)',
        });
        return;
      }
      next(err);
    }
  );

  app.get('/api/export-zip', requireAuth, requireRole('admin'), async (_req, res) => {
    try {
      const zip = new JSZip();
      addDirectoryToZip(zip, __dirname);
      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="global-e-auction-marketplace-source.zip"'
      );
      res.send(buffer);
    } catch {
      res.status(500).json({ message: 'Unable to package source archive.' });
    }
  });

  if (!ENV.isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ message: 'API route not found.' });
        return;
      }
      if (!fs.existsSync(indexHtml)) {
        res.status(503).send('Frontend build not found.');
        return;
      }
      res.sendFile(indexHtml);
    });
  }

  const dbMode = await initDatabase();

  app.listen(ENV.port, '0.0.0.0', () => {
    console.log(
      `GLOBAL E-MARKETPLACE server listening on http://0.0.0.0:${ENV.port} (db: ${dbMode})`
    );
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
