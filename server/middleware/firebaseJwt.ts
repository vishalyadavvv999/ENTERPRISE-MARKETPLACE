import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { StaffPermission, StaffRole, UserRole } from '../../src/types/index.ts';

const FIREBASE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
export const BOOTSTRAPPED_FIREBASE_ADMIN_EMAIL = 'globaleauction47@gmail.com';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;
export function getFirebaseAppletConfig(): FirebaseAppletConfig {
  if (cachedConfig) return cachedConfig;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    cachedConfig = {
      projectId: String(raw.projectId || '').trim(),
      firestoreDatabaseId: String(raw.firestoreDatabaseId || '(default)').trim() || '(default)',
    };
  } catch {
    cachedConfig = { projectId: '', firestoreDatabaseId: '(default)' };
  }
  return cachedConfig;
}

interface GoogleJwk {
  kid: string;
  kty: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
  [key: string]: unknown;
}

let cachedFirebaseJwks: { keys: GoogleJwk[]; expiresAtMs: number } = {
  keys: [],
  expiresAtMs: 0,
};

async function fetchFirebaseJwks(): Promise<GoogleJwk[]> {
  if (cachedFirebaseJwks.keys.length > 0 && Date.now() < cachedFirebaseJwks.expiresAtMs) {
    return cachedFirebaseJwks.keys;
  }
  const resp = await fetch(FIREBASE_JWK_URL);
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase public signing keys.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
  const data = (await resp.json()) as { keys?: GoogleJwk[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  cachedFirebaseJwks = { keys, expiresAtMs: Date.now() + ttlSec * 1000 };
  return keys;
}

export interface VerifiedFirebaseClaims {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  exp: number;
}

export async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseClaims> {
  const { projectId } = getFirebaseAppletConfig();
  if (!projectId) {
    throw new Error('Firebase project configuration is missing on server.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  const [encodedHeader, encodedPayload, encodedSig] = parts;
  const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase token algorithm or missing key ID.');
  }

  let keys = await fetchFirebaseJwks();
  let matched = keys.find((k) => k.kid === header.kid);
  if (!matched) {
    cachedFirebaseJwks.expiresAtMs = 0;
    keys = await fetchFirebaseJwks();
    matched = keys.find((k) => k.kid === header.kid);
  }
  if (!matched) {
    throw new Error('Matching Firebase signing key not found.');
  }

  const publicKey = crypto.createPublicKey({ key: matched as crypto.JsonWebKey, format: 'jwk' });
  const sigBuf = Buffer.from(encodedSig, 'base64url');
  const validSig = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${encodedHeader}.${encodedPayload}`),
    publicKey,
    sigBuf
  );
  if (!validSig) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const claims = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Invalid Firebase token issuer.');
  }
  if (claims.aud !== projectId) {
    throw new Error('Invalid Firebase token audience.');
  }
  if (!claims.sub || typeof claims.exp !== 'number' || claims.exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }

  return {
    sub: claims.sub,
    email: String(claims.email || '').trim().toLowerCase(),
    email_verified: claims.email_verified === true,
    name: typeof claims.name === 'string' ? claims.name.trim() : undefined,
    exp: claims.exp,
  };
}

interface FirestoreFieldValue {
  stringValue?: string;
  arrayValue?: { values?: FirestoreFieldValue[] };
}

const VALID_STAFF_ROLES = new Set<StaffRole>([
  'admin',
  'manager',
  'catalogue_manager',
  'auction_manager',
  'accounts_manager',
  'support_staff',
]);

export async function resolveFirebaseStaffClaims(
  idToken: string,
  claims: VerifiedFirebaseClaims
): Promise<{ role: UserRole; permissions: StaffPermission[] }> {
  if (
    claims.email === BOOTSTRAPPED_FIREBASE_ADMIN_EMAIL &&
    claims.email_verified === true
  ) {
    return {
      role: 'admin',
      permissions: [
        'manage_auctions',
        'manage_catalogues',
        'verify_emd',
        'manage_accounts',
        'moderate_listings',
        'manage_enquiries',
        'manage_users',
        'manage_content',
        'view_reports',
      ],
    };
  }

  const { projectId, firestoreDatabaseId } = getFirebaseAppletConfig();
  if (!projectId) {
    return { role: 'buyer', permissions: [] };
  }

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(
      firestoreDatabaseId
    )}/documents/admins/${encodeURIComponent(claims.sub)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!resp.ok) {
      return { role: 'buyer', permissions: [] };
    }
    const docData = (await resp.json()) as {
      fields?: Record<string, FirestoreFieldValue>;
    };
    const rawRole = docData.fields?.role?.stringValue as StaffRole | undefined;
    if (rawRole && VALID_STAFF_ROLES.has(rawRole)) {
      const perms = (docData.fields?.permissions?.arrayValue?.values || [])
        .map((v) => v.stringValue)
        .filter((v): v is StaffPermission => Boolean(v));
      return { role: rawRole, permissions: perms };
    }
  } catch {
    // Non-staff user or unreadable admin doc
  }

  return { role: 'buyer', permissions: [] };
}
