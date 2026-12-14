import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { ENV } from '../config/env.ts';
import { store } from '../db/store.ts';
import {
  resolveFirebaseStaffClaims,
  verifyFirebaseIdToken,
} from './firebaseJwt.ts';
import type { StaffPermission, StaffRole, User, UserRole } from '../../src/types/index.ts';

export const SESSION_COOKIE_NAME = 'gea_session';

export const STAFF_ROLES: StaffRole[] = [
  'admin',
  'manager',
  'catalogue_manager',
  'auction_manager',
  'accounts_manager',
  'support_staff',
];

export const ALL_STAFF_PERMISSIONS: StaffPermission[] = [
  'manage_auctions',
  'manage_catalogues',
  'verify_emd',
  'manage_accounts',
  'moderate_listings',
  'manage_enquiries',
  'manage_users',
  'manage_content',
  'view_reports',
];

export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, StaffPermission[]> = {
  buyer: [],
  seller: [],
  both: [],
  admin: [...ALL_STAFF_PERMISSIONS],
  manager: [
    'manage_auctions',
    'manage_catalogues',
    'moderate_listings',
    'manage_enquiries',
    'manage_users',
    'manage_content',
    'view_reports',
  ],
  catalogue_manager: ['manage_catalogues', 'manage_content', 'view_reports'],
  auction_manager: ['manage_auctions', 'manage_catalogues', 'moderate_listings', 'view_reports'],
  accounts_manager: ['verify_emd', 'manage_accounts', 'view_reports'],
  support_staff: ['manage_enquiries', 'moderate_listings', 'manage_users', 'view_reports'],
};

export function isStaffRole(role?: UserRole | string): boolean {
  return Boolean(role && (STAFF_ROLES as string[]).includes(role));
}

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
  permissions?: string[];
  jti?: string;
  exp: number;
  isFirebaseAuth?: boolean;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthTokenPayload;
}

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  if (!hash || !salt) return false;
  const computed = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hash, 'hex');
  if (computed.length !== stored.length) return false;
  return crypto.timingSafeEqual(computed, stored);
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): Buffer {
  const pad = 4 - (input.length % 4 || 4);
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad === 4 ? 0 : pad);
  return Buffer.from(normalized, 'base64');
}

export function signSessionToken(
  user: Pick<User, 'id' | 'role' | 'email' | 'permissions'>,
  ttlHours = 12
): {
  token: string;
  expiresAt: string;
  tokenId: string;
} {
  const expMs = Date.now() + ttlHours * 3600 * 1000;
  const tokenId = crypto.randomUUID();
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: AuthTokenPayload = {
    sub: user.id,
    role: user.role,
    email: user.email,
    permissions:
      Array.isArray(user.permissions) && user.permissions.length > 0
        ? user.permissions
        : ROLE_DEFAULT_PERMISSIONS[user.role] || [],
    jti: tokenId,
    exp: Math.floor(expMs / 1000),
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', ENV.jwtSecret).update(`${header}.${body}`).digest()
  );
  return {
    token: `${header}.${body}.${signature}`,
    expiresAt: new Date(expMs).toISOString(),
    tokenId,
  };
}

export function verifySessionToken(token: string): AuthTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', ENV.jwtSecret).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(body).toString('utf8')) as AuthTokenPayload;
    if (!payload.sub || !payload.role || typeof payload.exp !== 'number') return null;
    if (payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader === 'string' && cookieHeader.length > 0) {
    const parts = cookieHeader.split(';');
    for (const part of parts) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      if (key === SESSION_COOKIE_NAME) {
        return decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
  }
  return null;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure || req.headers['x-forwarded-proto'] === 'https' || ENV.isProd;
  const maxAge = 12 * 3600;
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    attrs.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure || req.headers['x-forwarded-proto'] === 'https' || ENV.isProd;
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    attrs.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

async function validateAndTouchPayload(
  payload: AuthTokenPayload
): Promise<{ valid: boolean; reason?: string }> {
  const dbUser = await store.findUserById(payload.sub);
  if (!dbUser) {
    return { valid: false, reason: 'Account no longer exists.' };
  }
  if (dbUser.status === 'suspended') {
    return { valid: false, reason: 'This business account is currently suspended.' };
  }
  if (payload.jti) {
    const session = await store.findSessionByTokenId(payload.jti);
    if (!session || session.status !== 'active') {
      return { valid: false, reason: 'Session has been logged out or expired. Please sign in.' };
    }
    const now = Date.now();
    const expiresMs = Date.parse(session.expiresAt);
    const siteCfg = await store.getSiteConfig();
    const idleTimeoutMs = Math.max(5, Number(siteCfg.idleTimeoutMinutes) || 45) * 60 * 1000;
    const lastActiveMs = Date.parse(session.lastActiveAt || session.createdAt);
    if (
      (Number.isFinite(expiresMs) && now > expiresMs) ||
      (Number.isFinite(lastActiveMs) && now - lastActiveMs > idleTimeoutMs)
    ) {
      await store.expireSession(payload.jti);
      return { valid: false, reason: 'Session expired due to inactivity. Please sign in again.' };
    }
    if (!Number.isFinite(lastActiveMs) || now - lastActiveMs > 60 * 1000) {
      await store.touchSession(payload.jti, payload.sub);
    }
  }
  return { valid: true };
}

async function authenticateFirebaseBearer(token: string): Promise<AuthTokenPayload | null> {
  try {
    const claims = await verifyFirebaseIdToken(token);
    const staff = await resolveFirebaseStaffClaims(token, claims);
    return {
      sub: claims.sub,
      role: staff.role,
      email: claims.email,
      permissions:
        staff.permissions.length > 0
          ? staff.permissions
          : ROLE_DEFAULT_PERMISSIONS[staff.role] || [],
      exp: claims.exp,
      isFirebaseAuth: true,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractTokenFromRequest(req);
    if (!token) {
      res.status(401).json({ message: 'Authentication required. Please sign in.' });
      return;
    }
    const payload = verifySessionToken(token);
    if (payload) {
      const check = await validateAndTouchPayload(payload);
      if (!check.valid) {
        clearSessionCookie(req, res);
        res.status(401).json({ message: check.reason || 'Session expired. Please sign in again.' });
        return;
      }
      req.authUser = payload;
      next();
      return;
    }

    const fbPayload = await authenticateFirebaseBearer(token);
    if (!fbPayload) {
      res.status(401).json({ message: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    req.authUser = fbPayload;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractTokenFromRequest(req);
    if (token) {
      const payload = verifySessionToken(token);
      if (payload) {
        const check = await validateAndTouchPayload(payload);
        if (check.valid) {
          req.authUser = payload;
        }
      } else {
        const fbPayload = await authenticateFirebaseBearer(token);
        if (fbPayload) {
          req.authUser = fbPayload;
        }
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({ message: 'Insufficient role permissions for this operation.' });
      return;
    }
    next();
  };
}

export function requireStaff(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  if (!isStaffRole(req.authUser.role)) {
    res.status(403).json({ message: 'Authorized enterprise staff access required.' });
    return;
  }
  next();
}

export function requirePermission(...requiredPermissions: StaffPermission[]) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.authUser) {
        res.status(401).json({ message: 'Authentication required.' });
        return;
      }
      if (req.authUser.role === 'admin') {
        next();
        return;
      }
      if (req.authUser.isFirebaseAuth) {
        if (!isStaffRole(req.authUser.role)) {
          res.status(403).json({ message: 'Staff account permission denied.' });
          return;
        }
        const effective =
          Array.isArray(req.authUser.permissions) && req.authUser.permissions.length > 0
            ? req.authUser.permissions
            : ROLE_DEFAULT_PERMISSIONS[req.authUser.role] || [];
        const allowed = requiredPermissions.some((perm) => effective.includes(perm));
        if (!allowed) {
          res.status(403).json({
            message: 'You do not have departmental permission for this operation.',
          });
          return;
        }
        next();
        return;
      }
      const dbUser = await store.findUserById(req.authUser.sub);
      if (!dbUser || dbUser.status === 'suspended' || !isStaffRole(dbUser.role)) {
        res.status(403).json({ message: 'Staff account permission denied.' });
        return;
      }
      const effective =
        Array.isArray(dbUser.permissions) && dbUser.permissions.length > 0
          ? dbUser.permissions
          : ROLE_DEFAULT_PERMISSIONS[dbUser.role] || [];
      const allowed = requiredPermissions.some((perm) => effective.includes(perm));
      if (!allowed) {
        res.status(403).json({
          message: 'You do not have departmental permission for this operation.',
        });
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export async function requireFinancialEnabled(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [settings, siteCfg] = await Promise.all([
      store.getSettings(),
      store.getSiteConfig(),
    ]);
    if (
      settings.freeLaunchPhase !== false ||
      (!siteCfg.financialModulesEnabled && !settings.financialModulesEnabled)
    ) {
      res.status(403).json({
        message:
          'Payment, escrow, paid promotions, and live auction bidding modules are disabled during the free launch marketplace phase.',
        code: 'FINANCIAL_MODULE_DISABLED',
      });
      return;
    }
    next();
  } catch (err) {
    next(err);
  }
}
