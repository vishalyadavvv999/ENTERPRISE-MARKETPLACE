import type { UserRole } from '../types';
import { normalizeSelfSelectableRole } from './rbac';

export interface UserProfileSeedInput {
  name?: string;
  email?: string;
  phone?: string;
  companyName?: string;
  gstin?: string;
  pan?: string;
  city?: string;
  state?: string;
  country?: string;
  isExporter?: boolean;
  iecCode?: string;
  exportMarkets?: string[];
  role?: UserRole;
  businessType?: string;
}

const DEFAULT_BUSINESS_TYPES = new Set([
  'Industrial Raw Material & Machinery Buyer',
  'Industrial Machinery & Scrap Supplier',
  'Integrated Industrial Buyer & Seller',
]);

let activeAuthFlowCount = 0;
let authFlowWaiters: Array<() => void> = [];
const uidQueues = new Map<string, Promise<unknown>>();

function releaseAuthFlowWaiters(): void {
  if (activeAuthFlowCount > 0 || authFlowWaiters.length === 0) return;
  const waiters = authFlowWaiters;
  authFlowWaiters = [];
  for (const resolve of waiters) {
    resolve();
  }
}

/**
 * Serializes explicit auth flows (register, login, Google sign-in) ahead of
 * Firebase's onAuthStateChanged listener so the listener never hydrates or
 * creates a bare default buyer profile before the full registration payload
 * is written to Firestore.
 */
export async function runInAuthFlow<T>(fn: () => Promise<T>): Promise<T> {
  activeAuthFlowCount += 1;
  try {
    return await fn();
  } finally {
    activeAuthFlowCount = Math.max(0, activeAuthFlowCount - 1);
    releaseAuthFlowWaiters();
  }
}

export function isAuthFlowActive(): boolean {
  return activeAuthFlowCount > 0;
}

export async function waitForActiveAuthFlow(): Promise<void> {
  while (activeAuthFlowCount > 0) {
    await new Promise<void>((resolve) => {
      authFlowWaiters.push(resolve);
    });
  }
}

/**
 * Ensures concurrent Firestore user-document bootstrap operations for the same
 * UID execute strictly one after another without dropping subsequent inputs.
 */
export async function serializeByUid<T>(uid: string, task: () => Promise<T>): Promise<T> {
  const previous = uidQueues.get(uid) || Promise.resolve();
  let releaseCurrent: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    releaseCurrent = resolve;
  });
  const tail = previous.then(
    () => gate,
    () => gate
  );
  uidQueues.set(uid, tail);

  await previous.catch(() => {});
  try {
    return await task();
  } finally {
    releaseCurrent();
    if (uidQueues.get(uid) === tail) {
      uidQueues.delete(uid);
    }
  }
}

/**
 * Returns the first non-empty trimmed string candidate, ignoring empty/whitespace
 * strings so callers never overwrite required Firestore fields with "".
 */
export function firstNonEmptyString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed.length > 0) return trimmed;
    }
  }
  return '';
}

export function clampNonEmpty(value: unknown, maxLen: number, fallback: string): string {
  const chosen = firstNonEmptyString(value, fallback);
  return chosen.slice(0, maxLen);
}

export function getEmailLocalPart(email: string): string {
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf('@');
  const local = atIdx > 0 ? trimmed.slice(0, atIdx).trim() : trimmed;
  return local || 'Enterprise Member';
}

export function isPlaceholderDisplayName(value: unknown, email: string): boolean {
  const current = firstNonEmptyString(value);
  if (!current) return true;
  const lower = current.toLowerCase();
  if (lower === 'enterprise member' || lower === 'user' || lower === 'member') return true;
  const localPart = getEmailLocalPart(email).toLowerCase();
  return localPart.length > 0 && lower === localPart;
}

export function isPlaceholderCompanyName(
  value: unknown,
  email: string,
  displayName: string
): boolean {
  const current = firstNonEmptyString(value);
  if (!current) return true;
  const lower = current.toLowerCase();
  if (lower === 'enterprise business' || lower === 'industrial enterprise' || lower === 'enterprises') {
    return true;
  }
  const localPart = getEmailLocalPart(email).toLowerCase();
  const nameLower = firstNonEmptyString(displayName).toLowerCase();
  if (localPart && (lower === `${localPart} enterprises` || lower === localPart)) return true;
  if (nameLower && lower === `${nameLower} enterprises`) return true;
  return false;
}

export function resolveNewUserProfileDefaults(params: {
  uid: string;
  fbEmail?: string | null;
  fbDisplayName?: string | null;
  input?: UserProfileSeedInput;
  isAuthorizedAdmin: boolean;
  isAuthorizedStaff: boolean;
}): {
  email: string;
  role: UserRole;
  displayName: string;
  companyName: string;
  city: string;
  state: string;
  country: string;
  businessType: string;
} {
  const { uid, fbEmail, fbDisplayName, input, isAuthorizedAdmin } = params;
  const email = firstNonEmptyString(fbEmail, input?.email, `${uid}@users.globaleauctions.in`)
    .slice(0, 160)
    .toLowerCase();

  const requestedRole = normalizeSelfSelectableRole(input?.role);
  const role: UserRole = isAuthorizedAdmin ? 'admin' : requestedRole;

  const displayName = firstNonEmptyString(
    input?.name,
    fbDisplayName,
    getEmailLocalPart(email),
    'Enterprise Member'
  ).slice(0, 120);

  const companyFallback = isAuthorizedAdmin
    ? 'GLOBAL E-AUCTION PRIVATE LIMITED'
    : `${displayName} Enterprises`;

  const companyName = firstNonEmptyString(
    input?.companyName,
    isAuthorizedAdmin ? 'GLOBAL E-AUCTION PRIVATE LIMITED' : undefined,
    companyFallback,
    'Enterprise Business'
  ).slice(0, 160);

  const defaultBusinessType = isAuthorizedAdmin
    ? 'Official E-Auction & Industrial Marketplace Platform'
    : role === 'both'
    ? 'Integrated Industrial Buyer & Seller'
    : role === 'seller'
    ? 'Industrial Machinery & Scrap Supplier'
    : 'Industrial Raw Material & Machinery Buyer';

  return {
    email,
    role,
    displayName,
    companyName,
    city: firstNonEmptyString(input?.city, isAuthorizedAdmin ? 'New Delhi' : undefined).slice(0, 80),
    state: firstNonEmptyString(input?.state, isAuthorizedAdmin ? 'Delhi NCR' : undefined).slice(0, 80),
    country: firstNonEmptyString(input?.country, 'India').slice(0, 80),
    businessType: firstNonEmptyString(input?.businessType, defaultBusinessType).slice(0, 160),
  };
}

/**
 * Builds an owner-safe backfill patch restricted strictly to non-privileged
 * profile fields permitted by Firestore security rules. Never touches role,
 * status, verificationStatus, permissions, emdBalance, uid, or createdAt.
 */
export function buildOwnerProfileBackfill(
  existingData: Record<string, unknown>,
  input: UserProfileSeedInput,
  email: string
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  const existingDisplayName = firstNonEmptyString(existingData.displayName, existingData.name);
  const existingCompany = firstNonEmptyString(existingData.companyName, existingData.company);
  const hadPlaceholderCompany = isPlaceholderCompanyName(existingCompany, email, existingDisplayName);

  const nextName = firstNonEmptyString(input.name).slice(0, 120);
  if (nextName && isPlaceholderDisplayName(existingDisplayName, email)) {
    patch.displayName = nextName;
  }

  const nextCompany = firstNonEmptyString(input.companyName).slice(0, 160);
  if (nextCompany && hadPlaceholderCompany) {
    patch.companyName = nextCompany;
  }

  const nextCity = firstNonEmptyString(input.city).slice(0, 80);
  if (nextCity && !firstNonEmptyString(existingData.city)) {
    patch.city = nextCity;
  }

  const nextState = firstNonEmptyString(input.state).slice(0, 80);
  if (nextState && !firstNonEmptyString(existingData.state)) {
    patch.state = nextState;
  }

  const nextCountry = firstNonEmptyString(input.country).slice(0, 80);
  const existingCountry = firstNonEmptyString(existingData.country);
  if (nextCountry && (!existingCountry || (hadPlaceholderCompany && existingCountry !== nextCountry))) {
    patch.country = nextCountry;
  }

  const nextBusinessType = firstNonEmptyString(input.businessType).slice(0, 160);
  const existingBusinessType = firstNonEmptyString(existingData.businessType);
  if (
    nextBusinessType &&
    (!existingBusinessType ||
      (DEFAULT_BUSINESS_TYPES.has(existingBusinessType) && existingBusinessType !== nextBusinessType))
  ) {
    patch.businessType = nextBusinessType;
  }

  if (input.isExporter === true && !existingData.isExporter) {
    patch.isExporter = true;
  }

  const nextIec = firstNonEmptyString(input.iecCode).toUpperCase().slice(0, 32);
  if (nextIec && !firstNonEmptyString(existingData.iecCode)) {
    patch.iecCode = nextIec;
  }

  if (
    Array.isArray(input.exportMarkets) &&
    input.exportMarkets.length > 0 &&
    (!Array.isArray(existingData.exportMarkets) || existingData.exportMarkets.length === 0)
  ) {
    patch.exportMarkets = input.exportMarkets.slice(0, 20);
  }

  return patch;
}

export function buildOwnerPrivateContactBackfill(
  existingPrivate: Record<string, unknown>,
  input: UserProfileSeedInput | undefined,
  email: string
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  const existingEmail = firstNonEmptyString(existingPrivate.email);
  if (!existingEmail && email.length >= 3) {
    patch.email = email.slice(0, 160).toLowerCase();
  }
  if (!input) return patch;

  const nextPhone = firstNonEmptyString(input.phone).slice(0, 32);
  if (nextPhone && !firstNonEmptyString(existingPrivate.phone)) {
    patch.phone = nextPhone;
  }

  const nextGstin = firstNonEmptyString(input.gstin).toUpperCase().slice(0, 20);
  if (nextGstin && !firstNonEmptyString(existingPrivate.gstin)) {
    patch.gstin = nextGstin;
  }

  const nextPan = firstNonEmptyString(input.pan).toUpperCase().slice(0, 16);
  if (nextPan && !firstNonEmptyString(existingPrivate.pan)) {
    patch.pan = nextPan;
  }

  return patch;
}

export type MissingProfileSource =
  | 'admins'
  | 'sessions'
  | 'verifications'
  | 'publicSellers'
  | 'activityLogs';

export interface MissingUserProfileSignal {
  uid: string;
  name?: string;
  companyName?: string;
  email?: string;
  role?: UserRole;
  sources: MissingProfileSource[];
  lastSeenAt?: string;
}

export interface MissingProfileCandidate {
  uid: string;
  source: MissingProfileSource;
  name?: string;
  companyName?: string;
  email?: string;
  role?: UserRole;
  seenAt?: string;
}

const SAFE_UID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

/**
 * Identifies non-seeded Firebase UIDs referenced by auxiliary Firestore
 * collections that do not have a matching users/{uid} profile document.
 */
export function findMissingUserProfiles(
  existingUserIds: ReadonlySet<string>,
  candidates: readonly MissingProfileCandidate[],
  ignoredIds: ReadonlySet<string> = new Set()
): MissingUserProfileSignal[] {
  const byUid = new Map<string, MissingUserProfileSignal>();

  for (const c of candidates) {
    const uid = firstNonEmptyString(c.uid);
    if (!uid || !SAFE_UID_PATTERN.test(uid)) continue;
    if (uid === 'system' || uid.startsWith('actor_') || ignoredIds.has(uid) || existingUserIds.has(uid)) {
      continue;
    }

    let entry = byUid.get(uid);
    if (!entry) {
      entry = { uid, sources: [] };
      byUid.set(uid, entry);
    }
    if (!entry.sources.includes(c.source)) {
      entry.sources.push(c.source);
    }

    const name = firstNonEmptyString(c.name);
    if (name && (!entry.name || entry.name.toLowerCase() === 'user')) {
      entry.name = name;
    }

    const companyName = firstNonEmptyString(c.companyName);
    if (companyName && !entry.companyName) {
      entry.companyName = companyName;
    }

    const email = firstNonEmptyString(c.email).toLowerCase();
    if (email && !entry.email) {
      entry.email = email;
    }

    if (c.role && !entry.role) {
      entry.role = c.role;
    }

    const seenAt = firstNonEmptyString(c.seenAt);
    if (seenAt) {
      const nextMs = Date.parse(seenAt);
      const prevMs = entry.lastSeenAt ? Date.parse(entry.lastSeenAt) : NaN;
      if (!entry.lastSeenAt || (Number.isFinite(nextMs) && (!Number.isFinite(prevMs) || nextMs > prevMs))) {
        entry.lastSeenAt = seenAt;
      }
    }
  }

  return Array.from(byUid.values()).sort(
    (a, b) => (Date.parse(b.lastSeenAt || '') || 0) - (Date.parse(a.lastSeenAt || '') || 0)
  );
}

export const ADMIN_USER_PROFILE_UPDATE_KEYS = new Set<string>([
  'uid',
  'displayName',
  'companyName',
  'city',
  'state',
  'country',
  'businessType',
  'yearEstablished',
  'aboutCompany',
  'categoriesHandled',
  'isExporter',
  'iecCode',
  'exportMarkets',
]);

export const USER_PRIVATE_CONTACT_KEYS = new Set<string>([
  'uid',
  'email',
  'phone',
  'gstin',
  'pan',
  'bankAccount',
  'updatedAt',
]);

export function isValidFirebaseUid(uid: unknown): uid is string {
  return typeof uid === 'string' && SAFE_UID_PATTERN.test(uid.trim());
}

export interface AdminProfileRecoveryInput {
  name?: string;
  companyName?: string;
  email?: string;
  phone?: string;
  city?: string;
  state?: string;
  country?: string;
  businessType?: string;
  yearEstablished?: string;
  aboutCompany?: string;
  gstin?: string;
  pan?: string;
  isExporter?: boolean;
  iecCode?: string;
  exportMarkets?: string[];
  role?: UserRole;
  permissions?: string[];
}

/**
 * Builds a staff-safe, non-privileged in-place update patch for users/{uid}.
 * Strictly matches isValidStaffUserUpdate in both firestore.rules and
 * firestore.phase2.rules. Role, permissions, and status are intentionally
 * excluded here so they always pass through dedicated RBAC guards.
 */
export function buildAdminProfileRecoveryPatch(
  uid: string,
  input: AdminProfileRecoveryInput
): Record<string, unknown> {
  const cleanUid = firstNonEmptyString(uid);
  if (!SAFE_UID_PATTERN.test(cleanUid)) {
    throw new Error('Invalid Firebase UID.');
  }

  const patch: Record<string, unknown> = {};

  if (input.name !== undefined) {
    const nextName = input.name.trim().slice(0, 120);
    if (!nextName) {
      throw new Error('Contact name cannot be blank.');
    }
    patch.displayName = nextName;
  }

  if (input.companyName !== undefined) {
    const nextCompany = input.companyName.trim().slice(0, 160);
    if (!nextCompany) {
      throw new Error('Company name cannot be blank.');
    }
    patch.companyName = nextCompany;
  }

  if (input.city !== undefined) {
    patch.city = input.city.trim().slice(0, 80);
  }
  if (input.state !== undefined) {
    patch.state = input.state.trim().slice(0, 80);
  }
  if (input.country !== undefined) {
    patch.country = input.country.trim().slice(0, 80);
  }
  if (input.businessType !== undefined) {
    patch.businessType = input.businessType.trim().slice(0, 160);
  }
  if (input.yearEstablished !== undefined) {
    patch.yearEstablished = input.yearEstablished.trim().slice(0, 10);
  }
  if (input.aboutCompany !== undefined) {
    patch.aboutCompany = input.aboutCompany.trim().slice(0, 1500);
  }
  if (typeof input.isExporter === 'boolean') {
    patch.isExporter = input.isExporter;
  }
  if (input.iecCode !== undefined) {
    patch.iecCode = input.iecCode.trim().toUpperCase().slice(0, 32);
  }
  if (Array.isArray(input.exportMarkets)) {
    patch.exportMarkets = input.exportMarkets
      .map((m) => (typeof m === 'string' ? m.trim() : ''))
      .filter(Boolean)
      .slice(0, 30);
  }

  if (Object.keys(patch).length > 0) {
    patch.uid = cleanUid;
  }

  return patch;
}

/**
 * Builds a rule-compliant create or update patch for users/{uid}/private/contact.
 * Enforces isValidUserPrivateInfo (required uid, email >= 3 chars, allowed keys only)
 * and preserves existing uid on update and untouched fields such as bankAccount.
 */
export function buildAdminPrivateContactPatch(params: {
  uid: string;
  existingPrivate?: Record<string, unknown> | null;
  input: AdminProfileRecoveryInput;
  fallbackEmail?: string;
}): { mode: 'create' | 'update'; payload: Record<string, unknown> } | null {
  const cleanUid = firstNonEmptyString(params.uid);
  if (!SAFE_UID_PATTERN.test(cleanUid)) {
    throw new Error('Invalid Firebase UID.');
  }

  const hasPrivateInput =
    params.input.email !== undefined ||
    params.input.phone !== undefined ||
    params.input.gstin !== undefined ||
    params.input.pan !== undefined;

  const exists = Boolean(params.existingPrivate);
  const existingEmail = firstNonEmptyString(params.existingPrivate?.email);

  if (!hasPrivateInput && exists && existingEmail.length >= 3) {
    return null;
  }

  const candidateEmail =
    params.input.email !== undefined
      ? params.input.email.trim().toLowerCase().slice(0, 160)
      : firstNonEmptyString(existingEmail, params.fallbackEmail).toLowerCase().slice(0, 160);

  if (candidateEmail.length < 3) {
    if (!exists && !hasPrivateInput) {
      return null;
    }
    throw new Error('A valid email address (at least 3 characters) is required to save contact details.');
  }

  if (!exists) {
    return {
      mode: 'create',
      payload: {
        uid: cleanUid,
        email: candidateEmail,
        phone: typeof params.input.phone === 'string' ? params.input.phone.trim().slice(0, 32) : '',
        gstin:
          typeof params.input.gstin === 'string'
            ? params.input.gstin.trim().toUpperCase().slice(0, 20)
            : '',
        pan:
          typeof params.input.pan === 'string'
            ? params.input.pan.trim().toUpperCase().slice(0, 16)
            : '',
      },
    };
  }

  const payload: Record<string, unknown> = {};
  if (params.input.email !== undefined || existingEmail.length < 3) {
    payload.email = candidateEmail;
  }
  if (params.input.phone !== undefined) {
    payload.phone = params.input.phone.trim().slice(0, 32);
  }
  if (params.input.gstin !== undefined) {
    payload.gstin = params.input.gstin.trim().toUpperCase().slice(0, 20);
  }
  if (params.input.pan !== undefined) {
    payload.pan = params.input.pan.trim().toUpperCase().slice(0, 16);
  }

  if (Object.keys(payload).length === 0) {
    return null;
  }

  return { mode: 'update', payload };
}

export type UidInspectionStatus =
  | 'synced'
  | 'missing_private_contact'
  | 'missing_profile_with_signals'
  | 'not_found';

export function classifyUidInspection(params: {
  hasUserDoc: boolean;
  hasPrivateContactDoc: boolean;
  signalSourcesCount: number;
}): UidInspectionStatus {
  if (params.hasUserDoc) {
    return params.hasPrivateContactDoc ? 'synced' : 'missing_private_contact';
  }
  return params.signalSourcesCount > 0 ? 'missing_profile_with_signals' : 'not_found';
}

export function isAuthActivityEvent(log: {
  entityType?: string;
  activityType?: string;
  action?: string;
}): boolean {
  if (log.entityType === 'auth') return true;
  const token = String(log.activityType || log.action || '').toLowerCase();
  return (
    token.includes('login') ||
    token.includes('logout') ||
    token.includes('register') ||
    token.includes('sign_in') ||
    token.includes('auth')
  );
}

export function sortUsersNewestFirst<
  T extends { id: string; joinedDate?: string; lastLoginAt?: string; lastActiveAt?: string }
>(users: readonly T[]): T[] {
  return [...users].sort((a, b) => {
    const joinedDiff = (Date.parse(b.joinedDate || '') || 0) - (Date.parse(a.joinedDate || '') || 0);
    if (joinedDiff !== 0) return joinedDiff;
    const loginDiff =
      (Date.parse(b.lastLoginAt || '') || 0) - (Date.parse(a.lastLoginAt || '') || 0);
    if (loginDiff !== 0) return loginDiff;
    const activeDiff =
      (Date.parse(b.lastActiveAt || '') || 0) - (Date.parse(a.lastActiveAt || '') || 0);
    if (activeDiff !== 0) return activeDiff;
    return b.id.localeCompare(a.id);
  });
}

export function __resetAuthSyncCoordinatorForTests(): void {
  activeAuthFlowCount = 0;
  releaseAuthFlowWaiters();
  uidQueues.clear();
}
