import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import type JSZip from 'jszip';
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
  '.playwright',
  '.playwright-cli',
  '.env',
  '.env.local',
  '.DS_Store',
  'uploads',
  'management-review',
  'coverage',
  'build',
]);

const PRECOMPRESSED_EXT_RE = /\.(jpe?g|png|webp|gif|woff2|pdf|mp4|zip|gz)$/i;

function shouldSkipZipEntry(entryName: string, relPath: string): boolean {
  if (ZIP_EXCLUDED.has(entryName)) return true;
  if (entryName.startsWith('.env.') && entryName !== '.env.example') return true;
  if (entryName.endsWith('.log') || entryName.endsWith('.zip')) return true;
  if (entryName.startsWith('__verify_')) return true;
  if (relPath === 'server/data') return true;
  return false;
}

function addDirectoryToZip(zip: JSZip, dirPath: string, zipFolderPath = '') {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const relPath = zipFolderPath ? `${zipFolderPath}/${entry.name}` : entry.name;
    if (shouldSkipZipEntry(entry.name, relPath)) {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, fullPath, relPath);
    } else if (entry.isFile()) {
      const data = fs.readFileSync(fullPath);
      if (PRECOMPRESSED_EXT_RE.test(entry.name)) {
        zip.file(relPath, data, { compression: 'STORE' });
      } else {
        zip.file(relPath, data, { compression: 'DEFLATE', compressionOptions: { level: 6 } });
      }
    }
  }
}

interface ManagementReviewItemDef {
  number: number;
  filename: string;
  title: string;
  routeOrSection: string;
  viewport: string;
  source: 'actual_app' | 'isolated_preview_harness';
  sourceLabel: string;
  notes: string;
}

const MANAGEMENT_REVIEW_ITEMS: readonly ManagementReviewItemDef[] = [
  {
    number: 1,
    filename: '01-homepage-hero-desktop.png',
    title: 'Updated Homepage Hero Banner',
    routeOrSection: '/ (Hero Carousel — Slide 01)',
    viewport: 'Desktop 1440×900 (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Displays Tagline 1 ("One Marketplace. Endless Business Opportunities.") above the primary hero slide.',
  },
  {
    number: 2,
    filename: '02-homepage-vision-mission-desktop.png',
    title: 'Homepage Vision & Mission Section',
    routeOrSection: '/ (Compact Institutional Overview)',
    viewport: 'Desktop 1440×900 (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Compact split Vision & Mission section with bespoke dusk port imagery and exact approved copy.',
  },
  {
    number: 3,
    filename: '03-about-us-desktop-full.png',
    title: 'Complete About Us Page',
    routeOrSection: '/about (Full Page)',
    viewport: 'Desktop 1440px Full Page (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Full page showing intro, two-band Our Vision & Our Mission section, governance pillars, and footer Tagline 5.',
  },
  {
    number: 4,
    filename: '04-international-trade-desktop.png',
    title: 'International Trade & Exporters Section',
    routeOrSection: '/ (International Business Opportunities)',
    viewport: 'Desktop 1440px Full Section (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Displays Tagline 2 ("Connecting Buyers and Sellers Worldwide.") with Incoterm filters and export listings.',
  },
  {
    number: 5,
    filename: '05-marketplace-catalogue-desktop.png',
    title: 'Marketplace Catalogue Page',
    routeOrSection: '/marketplace',
    viewport: 'Desktop 1440×900 (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Displays Tagline 3 ("Where Businesses Meet Opportunities."), all 29 categories, and active product catalogue.',
  },
  {
    number: 6,
    filename: '06-registration-page-desktop.png',
    title: 'Updated Registration Page',
    routeOrSection: '/register (Full Page)',
    viewport: 'Desktop 1440px Full Page (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Displays Tagline 4 ("Discover Products. Connect Businesses. Grow Globally.") and Buyer/Seller/Dual onboarding form.',
  },
  {
    number: 7,
    filename: '07-admin-content-branding-preview-harness.png',
    title: 'Super Admin Content & Branding Section',
    routeOrSection: 'AdminWebsiteSettingsSection (subTab: branding)',
    viewport: 'Desktop 1440px Full Page (2× HiDPI)',
    source: 'isolated_preview_harness',
    sourceLabel: 'Isolated Preview Harness',
    notes: 'Captured from a temporary, read-only local preview harness rendering the real AdminWebsiteSettingsSection component with default branding copy only (zero Firestore writes; /dashboard/admin authentication remained intact; harness deleted after capture).',
  },
  {
    number: 8,
    filename: '08-homepage-mobile.png',
    title: 'Mobile Homepage',
    routeOrSection: '/ (Mobile Viewport — Slide 01)',
    viewport: 'Mobile 390×844 (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Responsive mobile homepage hero banner with Tagline 1 and Direct Trade Desk (0px horizontal overflow).',
  },
  {
    number: 9,
    filename: '09-vision-mission-mobile.png',
    title: 'Mobile Vision & Mission Section',
    routeOrSection: '/ (Mobile Viewport — Vision & Mission)',
    viewport: 'Mobile 390px Full Section (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Responsive stacked Vision & Mission layout below the sticky mobile header (0px horizontal overflow).',
  },
  {
    number: 10,
    filename: '10-categories-directory-desktop.png',
    title: '29 Categories Directory & Instant Search',
    routeOrSection: '/categories',
    viewport: 'Desktop 1440×900 (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Complete 29-category directory (including Other Products / Miscellaneous Products) with instant category search.',
  },
  {
    number: 11,
    filename: '11-product-detail-desktop.png',
    title: 'Product Detail & Enquiry Desk',
    routeOrSection: '/listing/lst-101',
    viewport: 'Desktop 1440×900 (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Live product detail view showing pricing, specifications, currency-aware offer input, and seller verification.',
  },
  {
    number: 12,
    filename: '12-seller-profile-desktop.png',
    title: 'Verified Seller Storefront Profile',
    routeOrSection: '/seller/seller-1',
    viewport: 'Desktop 1440×900 (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Verified supplier profile featuring the 5-card Company Snapshot bar and active product catalogue.',
  },
  {
    number: 13,
    filename: '13-saved-products-searches-desktop.png',
    title: 'Saved Products & Saved Searches',
    routeOrSection: '/saved',
    viewport: 'Desktop 1440×900 (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Wishlist and Saved Searches workspace for tracking industrial products and recurring search queries.',
  },
  {
    number: 14,
    filename: '14-homepage-tablet.png',
    title: 'Tablet Homepage',
    routeOrSection: '/ (Tablet Viewport — Slide 01)',
    viewport: 'Tablet 768×1024 (2× HiDPI)',
    source: 'actual_app',
    sourceLabel: 'Actual Application',
    notes: 'Responsive tablet homepage layout with full-width search bar and 2×2 summary strip (0px horizontal overflow).',
  },
  {
    number: 15,
    filename: '15-admin-reports-preview-harness.png',
    title: 'Super Admin Reports & Analytics Hub',
    routeOrSection: 'AdminWebsiteSettingsSection (subTab: reports)',
    viewport: 'Desktop 1440px Full Page (2× HiDPI)',
    source: 'isolated_preview_harness',
    sourceLabel: 'Isolated Preview Harness',
    notes: 'Captured from a temporary, read-only local preview harness rendering the real AdminWebsiteSettingsSection reports view with zero-count sample state (no live Firestore reads/writes; /dashboard/admin authentication intact; harness deleted after capture).',
  },
  {
    number: 16,
    filename: '16-product-posting-wizard-preview-harness.png',
    title: 'Simplified 3-Step Product Posting Wizard',
    routeOrSection: 'ProductPostingWizard (Step 1)',
    viewport: 'Desktop 1440px Full Page (2× HiDPI)',
    source: 'isolated_preview_harness',
    sourceLabel: 'Isolated Preview Harness',
    notes: 'Captured from a temporary, read-only local preview harness rendering the real 3-step ProductPostingWizard component with drag-and-drop photo zone and 29 categories (no Firestore writes; harness deleted after capture).',
  },
];

const MANAGEMENT_REVIEW_MAP = new Map<string, ManagementReviewItemDef>(
  MANAGEMENT_REVIEW_ITEMS.map((item) => [item.filename, item])
);

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngDimensions(filePath: string): { width: number; height: number } {
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(24);
    const bytesRead = fs.readSync(fd, header, 0, 24, 0);
    if (bytesRead < 24 || !header.subarray(0, 8).equals(PNG_SIGNATURE)) {
      return { width: 0, height: 0 };
    }
    return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
  } finally {
    fs.closeSync(fd);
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
    (req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.path === '/docs' || req.path.startsWith('/docs/')) {
        res.setHeader('Content-Disposition', 'attachment');
      }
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
      const { default: JSZipCtor } = await import('jszip');
      const zip = new JSZipCtor();
      addDirectoryToZip(zip, __dirname);

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="global-e-auction-marketplace-source.zip"'
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');

      const stream = zip.generateNodeStream({ type: 'nodebuffer', streamFiles: true });
      stream.on('error', () => {
        if (!res.headersSent) {
          res.status(500).json({ message: 'Unable to package source archive.' });
        } else {
          res.destroy();
        }
      });
      stream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(500).json({ message: 'Unable to package source archive.' });
      }
    }
  });

  if (!ENV.isProd) {
    const reviewDir = path.resolve(__dirname, 'management-review');

    // Never expose the local review directory via Vite's unauthenticated root middleware.
    app.use('/management-review', (_req, res) => {
      res.status(404).end();
    });

    app.get('/api/management-review/manifest', requireAuth, requireRole('admin'), (_req, res) => {
      if (!fs.existsSync(reviewDir)) {
        res.status(404).json({ message: 'Management review package not present.' });
        return;
      }
      const items = MANAGEMENT_REVIEW_ITEMS.flatMap((def) => {
        const filePath = path.join(reviewDir, def.filename);
        if (!fs.existsSync(filePath)) return [];
        const stat = fs.statSync(filePath);
        const { width, height } = readPngDimensions(filePath);
        return [
          {
            ...def,
            width,
            height,
            sizeBytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
          },
        ];
      });
      if (items.length === 0) {
        res.status(404).json({ message: 'Management review package is empty.' });
        return;
      }
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({
        generatedAt: items.reduce(
          (latest, item) => (item.updatedAt > latest ? item.updatedAt : latest),
          items[0].updatedAt
        ),
        totalCount: items.length,
        actualAppCount: items.filter((i) => i.source === 'actual_app').length,
        previewHarnessCount: items.filter((i) => i.source === 'isolated_preview_harness').length,
        items,
      });
    });

    app.get(
      '/api/management-review/screenshots/:filename',
      requireAuth,
      requireRole('admin'),
      (req, res) => {
        const rawName = String(req.params.filename || '');
        const entry = MANAGEMENT_REVIEW_MAP.get(rawName);
        if (!entry) {
          res.status(404).json({ message: 'Screenshot not found.' });
          return;
        }
        const filePath = path.join(reviewDir, entry.filename);
        if (!fs.existsSync(filePath)) {
          res.status(404).json({ message: 'Screenshot file is missing.' });
          return;
        }
        const asAttachment = req.query.download === '1';
        res.setHeader('Content-Type', 'image/png');
        res.setHeader(
          'Content-Disposition',
          `${asAttachment ? 'attachment' : 'inline'}; filename="${entry.filename}"`
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.sendFile(filePath);
      }
    );

    app.get(
      '/api/management-review/screenshots.zip',
      requireAuth,
      requireRole('admin'),
      async (_req, res) => {
        if (!fs.existsSync(reviewDir)) {
          res.status(404).json({ message: 'Management review package not present.' });
          return;
        }
        try {
          const { default: JSZipCtor } = await import('jszip');
          const zip = new JSZipCtor();
          let added = 0;
          for (const def of MANAGEMENT_REVIEW_ITEMS) {
            const filePath = path.join(reviewDir, def.filename);
            if (fs.existsSync(filePath)) {
              zip.file(def.filename, fs.readFileSync(filePath), { compression: 'STORE' });
              added++;
            }
          }
          const readmePath = path.join(reviewDir, 'README.txt');
          if (fs.existsSync(readmePath)) {
            zip.file('README.txt', fs.readFileSync(readmePath), {
              compression: 'DEFLATE',
              compressionOptions: { level: 6 },
            });
          }
          if (added === 0) {
            res.status(404).json({ message: 'No review screenshots available.' });
            return;
          }
          res.setHeader('Content-Type', 'application/zip');
          res.setHeader(
            'Content-Disposition',
            'attachment; filename="global-e-marketplace-management-screenshots.zip"'
          );
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'private, no-store');
          const stream = zip.generateNodeStream({ type: 'nodebuffer', streamFiles: true });
          stream.on('error', () => {
            if (!res.headersSent) {
              res.status(500).json({ message: 'Unable to package review screenshots.' });
            } else {
              res.destroy();
            }
          });
          stream.pipe(res);
        } catch {
          if (!res.headersSent) {
            res.status(500).json({ message: 'Unable to package review screenshots.' });
          }
        }
      }
    );

    const httpServer = http.createServer(app);
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const [{ createServer: createViteServer }, dbMode] = await Promise.all([
      import('vite'),
      !ENV.mongodbUri || process.env.REQUIRE_MONGODB === 'true'
        ? initDatabase()
        : Promise.resolve<'local-store'>('local-store'),
    ]);
    if (ENV.mongodbUri && process.env.REQUIRE_MONGODB !== 'true') {
      void initDatabase().catch((err) => {
        console.warn(
          'Background database initialization failed (continuing with local store):',
          err instanceof Error ? err.message : err
        );
      });
    }
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    let shuttingDown = false;
    const shutdown = () => {
      if (shuttingDown) return;
      shuttingDown = true;
      void vite.close().catch(() => {});
      httpServer.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 2000).unref();
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);

    httpServer.listen(ENV.port, '0.0.0.0', () => {
      console.log(
        `GLOBAL E-MARKETPLACE server listening on http://0.0.0.0:${ENV.port} (db: ${dbMode})`
      );
    });
    return;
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

  const dbMode =
    !ENV.mongodbUri || process.env.REQUIRE_MONGODB === 'true'
      ? await initDatabase()
      : 'local-store';
  if (ENV.mongodbUri && process.env.REQUIRE_MONGODB !== 'true') {
    void initDatabase().catch((err) => {
      console.warn(
        'Background database initialization failed (continuing with local store):',
        err instanceof Error ? err.message : err
      );
    });
  }

  const prodServer = app.listen(ENV.port, '0.0.0.0', () => {
    console.log(
      `GLOBAL E-MARKETPLACE server listening on http://0.0.0.0:${ENV.port} (db: ${dbMode})`
    );
  });
  process.once('SIGTERM', () => {
    prodServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
