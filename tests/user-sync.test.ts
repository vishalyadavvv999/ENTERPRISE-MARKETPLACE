import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import {
  isStaffRole,
  normalizeAccountStatus,
  normalizeSelfSelectableRole,
  normalizeUserRole,
} from '../src/utils/rbac';
import {
  __resetAuthSyncCoordinatorForTests,
  buildOwnerPrivateContactBackfill,
  buildOwnerProfileBackfill,
  findMissingUserProfiles,
  firstNonEmptyString,
  isAuthFlowActive,
  resolveNewUserProfileDefaults,
  runInAuthFlow,
  serializeByUid,
  waitForActiveAuthFlow,
} from '../src/utils/authSyncCoordinator';

const ROOT = process.cwd();

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function sha256(relPath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, relPath))).digest('hex');
}

test('normalizeUserRole & normalizeSelfSelectableRole map dual-trade and legacy labels safely', () => {
  for (const alias of [
    'both',
    'BOTH',
    'Buyer + Seller',
    'buyer+seller',
    'buyer_seller',
    'buyer-seller',
    'buyer/seller',
    'Buyer and Seller',
    'buyer & seller',
    'dual',
    'Dual Trade',
  ]) {
    assert.equal(normalizeUserRole(alias), 'both', `Expected "${alias}" -> "both"`);
    assert.equal(normalizeSelfSelectableRole(alias), 'both');
  }

  assert.equal(normalizeUserRole(' Seller '), 'seller');
  assert.equal(normalizeUserRole('BUYER'), 'buyer');
  assert.equal(normalizeUserRole('Super Admin'), 'admin');
  assert.equal(normalizeUserRole('super_admin'), 'admin');
  assert.equal(normalizeUserRole('Catalogue Manager'), 'catalogue_manager');
  assert.equal(normalizeUserRole('unknown_role'), 'buyer');
  assert.equal(normalizeUserRole(null), 'buyer');

  // Self-selectable roles can never return staff/admin roles
  for (const privileged of ['admin', 'Super Admin', 'manager', 'support_staff', 'auction_manager']) {
    assert.equal(normalizeSelfSelectableRole(privileged), 'buyer');
  }

  assert.equal(normalizeAccountStatus('active'), 'verified');
  assert.equal(normalizeAccountStatus('approved'), 'verified');
  assert.equal(normalizeAccountStatus('verified'), 'verified');
  assert.equal(normalizeAccountStatus('disabled'), 'suspended');
  assert.equal(normalizeAccountStatus('suspended'), 'suspended');
  assert.equal(normalizeAccountStatus('pending'), 'pending');
  assert.equal(normalizeAccountStatus(undefined, 'pending'), 'pending');
});

test('firstNonEmptyString skips empty and whitespace-only strings', () => {
  assert.equal(firstNonEmptyString('', '   ', null, undefined, '  BHAL  ', 'Fallback'), 'BHAL');
  assert.equal(firstNonEmptyString('', '   '), '');
});

test('resolveNewUserProfileDefaults guarantees non-empty displayName, companyName, and email', () => {
  // Google Sign-In regression: input has role only (no companyName)
  const googleUser = resolveNewUserProfileDefaults({
    uid: 'uid_vishal_google',
    fbEmail: 'vishal@bhal.in',
    fbDisplayName: 'Vishal Singh',
    input: { role: 'both' },
    isAuthorizedAdmin: false,
    isAuthorizedStaff: false,
  });
  assert.equal(googleUser.role, 'both');
  assert.equal(googleUser.displayName, 'Vishal Singh');
  assert.equal(googleUser.companyName, 'Vishal Singh Enterprises');
  assert.ok(googleUser.companyName.length >= 1);
  assert.equal(googleUser.businessType, 'Integrated Industrial Buyer & Seller');

  // Blank displayName and empty-string companyName (previously tripped firestore.rules size() >= 1)
  const blankGoogleUser = resolveNewUserProfileDefaults({
    uid: 'uid_blank',
    fbEmail: 'vishal@bhal.in',
    fbDisplayName: '   ',
    input: { role: 'both', name: '', companyName: '   ' },
    isAuthorizedAdmin: false,
    isAuthorizedStaff: false,
  });
  assert.equal(blankGoogleUser.displayName, 'vishal');
  assert.equal(blankGoogleUser.companyName, 'vishal Enterprises');
  assert.ok(blankGoogleUser.displayName.length >= 1);
  assert.ok(blankGoogleUser.companyName.length >= 1);

  // Full email/password registration
  const fullReg = resolveNewUserProfileDefaults({
    uid: 'uid_bhal_full',
    fbEmail: 'Vishal@BHAL.IN',
    fbDisplayName: '',
    input: {
      name: 'Vishal Singh',
      companyName: 'BHAL',
      role: 'both',
      city: 'Noida',
      state: 'Uttar Pradesh',
    },
    isAuthorizedAdmin: false,
    isAuthorizedStaff: false,
  });
  assert.equal(fullReg.email, 'vishal@bhal.in');
  assert.equal(fullReg.displayName, 'Vishal Singh');
  assert.equal(fullReg.companyName, 'BHAL');
  assert.equal(fullReg.role, 'both');
  assert.equal(fullReg.city, 'Noida');
  assert.equal(fullReg.state, 'Uttar Pradesh');

  // Untrusted caller cannot self-assign admin
  const spoof = resolveNewUserProfileDefaults({
    uid: 'uid_spoof',
    fbEmail: 'attacker@example.com',
    input: { role: 'admin', companyName: 'Spoof Corp' },
    isAuthorizedAdmin: false,
    isAuthorizedStaff: false,
  });
  assert.equal(spoof.role, 'buyer');
  assert.equal(isStaffRole(spoof.role), false);

  // UID-authorized admin gets admin defaults
  const admin = resolveNewUserProfileDefaults({
    uid: 'uid_admin',
    fbEmail: 'admin@company.com',
    input: { role: 'buyer' },
    isAuthorizedAdmin: true,
    isAuthorizedStaff: true,
  });
  assert.equal(admin.role, 'admin');
  assert.equal(admin.companyName, 'GLOBAL E-AUCTION PRIVATE LIMITED');
});

test('runInAuthFlow blocks onAuthStateChanged until register finishes writing Buyer + Seller profile', async () => {
  __resetAuthSyncCoordinatorForTests();
  const events: string[] = [];
  let storedDoc: Record<string, unknown> | null = null;
  let listenerPromise: Promise<void> | null = null;

  const ensureDoc = async (uid: string, input?: { role?: string; companyName?: string; name?: string }, insideAuthFlow = false) => {
    if (!insideAuthFlow) {
      await waitForActiveAuthFlow();
    }
    return serializeByUid(uid, async () => {
      if (!storedDoc) {
        events.push(`create:${input?.role || 'buyer'}:${input?.companyName || 'default'}`);
        storedDoc = {
          uid,
          role: input?.role || 'buyer',
          companyName: input?.companyName || 'vishal Enterprises',
          displayName: input?.name || 'vishal',
        };
      } else {
        events.push(`read-existing:${String(storedDoc.role)}`);
      }
      return storedDoc;
    });
  };

  await runInAuthFlow(async () => {
    assert.equal(isAuthFlowActive(), true);
    events.push('auth:createUser');
    // Simulate Firebase emitting onAuthStateChanged immediately before updateProfile finishes
    listenerPromise = (async () => {
      events.push('listener:fired');
      await waitForActiveAuthFlow();
      events.push('listener:resumed');
      await ensureDoc('uid_bhal', undefined, false);
    })();

    // Yield multiple ticks like await updateProfile(...)
    await new Promise((r) => setTimeout(r, 25));
    await ensureDoc('uid_bhal', { role: 'both', companyName: 'BHAL', name: 'Vishal Singh' }, true);
  });

  assert.equal(isAuthFlowActive(), false);
  await listenerPromise;

  assert.deepEqual(storedDoc, {
    uid: 'uid_bhal',
    role: 'both',
    companyName: 'BHAL',
    displayName: 'Vishal Singh',
  });
  assert.ok(
    events.indexOf('create:both:BHAL') < events.indexOf('listener:resumed'),
    `Expected register create before listener resume, got: ${events.join(' -> ')}`
  );
  assert.equal(events.includes('create:buyer:default'), false);
});

test('runInAuthFlow and serializeByUid release cleanly when a task rejects', async () => {
  __resetAuthSyncCoordinatorForTests();
  await assert.rejects(
    runInAuthFlow(async () => {
      throw new Error('popup-closed-by-user');
    }),
    /popup-closed-by-user/
  );
  assert.equal(isAuthFlowActive(), false);
  await waitForActiveAuthFlow();

  const order: string[] = [];
  const p1 = serializeByUid('u1', async () => {
    order.push('start-1');
    await new Promise((r) => setTimeout(r, 15));
    order.push('fail-1');
    throw new Error('transient');
  });
  const p2 = serializeByUid('u1', async () => {
    order.push('start-2');
    order.push('done-2');
    return 'ok';
  });

  await assert.rejects(p1, /transient/);
  assert.equal(await p2, 'ok');
  assert.deepEqual(order, ['start-1', 'fail-1', 'start-2', 'done-2']);
});

test('buildOwnerProfileBackfill stays inside Firestore owner-update allowlist and preserves real values', () => {
  const OWNER_ALLOWED_KEYS = new Set([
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
    'lastLoginAt',
    'lastActiveAt',
    'updatedAt',
  ]);

  const patch = buildOwnerProfileBackfill(
    {
      displayName: 'vishal',
      companyName: 'vishal Enterprises',
      city: '',
      state: '',
      country: 'India',
      role: 'buyer',
    },
    {
      name: 'Vishal Singh',
      companyName: 'BHAL',
      city: 'Noida',
      state: 'Uttar Pradesh',
      role: 'both',
      email: 'vishal@bhal.in',
      phone: '+91 98111 22233',
      gstin: '09aabcb1234a1z5',
    },
    'vishal@bhal.in'
  );

  assert.equal(patch.displayName, 'Vishal Singh');
  assert.equal(patch.companyName, 'BHAL');
  assert.equal(patch.city, 'Noida');
  assert.equal(patch.state, 'Uttar Pradesh');
  for (const key of Object.keys(patch)) {
    assert.ok(OWNER_ALLOWED_KEYS.has(key), `Forbidden owner-update key in backfill: ${key}`);
  }
  assert.equal('role' in patch, false);
  assert.equal('email' in patch, false);

  // Already-real company/name must NOT be overwritten
  const noopPatch = buildOwnerProfileBackfill(
    { displayName: 'Vishal Singh', companyName: 'BHAL', city: 'Noida' },
    { name: 'Other Name', companyName: 'Other Corp', city: 'Delhi' },
    'vishal@bhal.in'
  );
  assert.deepEqual(noopPatch, {});

  const privatePatch = buildOwnerPrivateContactBackfill(
    { uid: 'u1', email: '', phone: '', gstin: '09EXISTING', pan: '' },
    { phone: '+91 98111 22233', gstin: '09NEW', pan: 'aabcb1234a' },
    'Vishal@BHAL.in'
  );
  assert.deepEqual(privatePatch, {
    email: 'vishal@bhal.in',
    phone: '+91 98111 22233',
    pan: 'AABCB1234A',
  });
});

test('findMissingUserProfiles detects orphaned UIDs and ignores seeded/existing records', () => {
  const existing = new Set(['uid_admin_1', 'uid_buyer_1']);
  const ignored = new Set(['seller-1', 'both-1']);
  const missing = findMissingUserProfiles(
    existing,
    [
      { uid: 'uid_admin_1', source: 'admins', email: 'admin@x.com' },
      { uid: 'both-1', source: 'publicSellers', name: 'Seeded Dual' },
      { uid: 'system', source: 'activityLogs' },
      { uid: 'actor_123', source: 'activityLogs' },
      {
        uid: 'uid_bhal_orphan',
        source: 'sessions',
        name: 'Vishal Singh',
        companyName: 'BHAL',
        email: 'vishal@bhal.in',
        role: 'both',
        seenAt: '2026-12-18T10:00:00.000Z',
      },
      {
        uid: 'uid_bhal_orphan',
        source: 'publicSellers',
        seenAt: '2026-12-18T11:30:00.000Z',
      },
      {
        uid: 'uid_older_orphan',
        source: 'verifications',
        companyName: 'Older Co',
        seenAt: '2026-12-17T08:00:00.000Z',
      },
    ],
    ignored
  );

  assert.equal(missing.length, 2);
  assert.equal(missing[0].uid, 'uid_bhal_orphan');
  assert.equal(missing[0].companyName, 'BHAL');
  assert.equal(missing[0].name, 'Vishal Singh');
  assert.equal(missing[0].email, 'vishal@bhal.in');
  assert.equal(missing[0].role, 'both');
  assert.deepEqual(missing[0].sources, ['sessions', 'publicSellers']);
  assert.equal(missing[0].lastSeenAt, '2026-12-18T11:30:00.000Z');
  assert.equal(missing[1].uid, 'uid_older_orphan');
});

test('Preserved Firebase config, security rules, and branding remain completely untouched', () => {
  const cfg = JSON.parse(readText('firebase-applet-config.json'));
  assert.equal(cfg.projectId, 'formidable-signal-mr7h4');
  assert.equal(
    cfg.firestoreDatabaseId,
    'ai-studio-globaleauctionen-fd4161e6-5624-4369-96f6-ab4574e84139'
  );

  assert.equal(
    sha256('firestore.rules'),
    '515beb152c821576bb9b047ddda6b1f4d9430824f82f6aeee7ebe56b5e1c9b33'
  );
  assert.equal(
    sha256('firestore.phase2.rules'),
    'df3eacf24eb8da2f3f4201cb7c70344303ca10059c0afd959a125b77ed34d1c2'
  );
  assert.equal(
    sha256('firebase-applet-config.json'),
    'd5ac43b5c09ac837563421b48fafbfa8d243239757293b4a9ea32c9735520cd4'
  );
  assert.equal(
    sha256('metadata.json'),
    '4cd183ed8e0429fc4bf814696a7bef68e9174f99656eda51ab54663e0abc9dda'
  );
  assert.equal(
    sha256('src/components/common/BrandLogo.tsx'),
    '6fbf918bad591d20dbf00f4be6dd6502f76fc2ec5892a921f94a5f05965b83de'
  );

  const firebaseTs = readText('src/firebase.ts');
  assert.match(firebaseTs, /getFirestore\s*\(\s*app\s*,\s*firebaseConfig\.firestoreDatabaseId\s*\)/);

  const authService = readText('src/services/authService.ts');
  assert.equal(authService.includes('/api/auth/'), false);
  assert.ok(authService.includes('runInAuthFlow'));

  const core = readText('src/services/firestoreCore.ts');
  assert.ok(core.includes('allowCreateIfMissing: false'));
  assert.ok(core.includes('serializeByUid'));

  const adminSvc = readText('src/services/adminService.ts');
  assert.ok(adminSvc.includes('orderBy(documentId())'));
  assert.ok(adminSvc.includes('startAfter(cursor)'));
  assert.ok(adminSvc.includes('listMissingUserProfiles'));
});
