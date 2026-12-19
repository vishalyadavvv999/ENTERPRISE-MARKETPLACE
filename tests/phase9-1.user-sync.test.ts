import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import {
  ROLE_LABELS,
  canAccessDashboardPath,
  getDashboardPath,
  normalizeSelfSelectableRole,
  normalizeUserRole,
} from '../src/utils/rbac';
import {
  ADMIN_USER_PROFILE_UPDATE_KEYS,
  USER_PRIVATE_CONTACT_KEYS,
  __resetAuthSyncCoordinatorForTests,
  buildAdminPrivateContactPatch,
  buildAdminProfileRecoveryPatch,
  buildOwnerPrivateContactBackfill,
  buildOwnerProfileBackfill,
  classifyUidInspection,
  isAuthActivityEvent,
  isValidFirebaseUid,
  resolveNewUserProfileDefaults,
  runInAuthFlow,
  sortUsersNewestFirst,
  waitForActiveAuthFlow,
} from '../src/utils/authSyncCoordinator';

const ROOT = process.cwd();

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function sha256(relPath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, relPath))).digest('hex');
}

function extractRuleKeyList(rulesText: string, functionName: string, methodPattern: string): Set<string> {
  const fnRe = new RegExp(`function\\s+${functionName}\\s*\\([^)]*\\)\\s*\\{[\\s\\S]*?\\n    \\}`);
  const fnMatch = rulesText.match(fnRe);
  assert.ok(fnMatch, `Could not find function ${functionName} in rules`);
  const listRe = new RegExp(`${methodPattern}\\(\\s*\\[([\\s\\S]*?)\\]\\s*\\)`);
  const listMatch = fnMatch[0].match(listRe);
  assert.ok(listMatch, `Could not find ${methodPattern}([...]) in ${functionName}`);
  const keys = Array.from(listMatch[1].matchAll(/'([^']+)'/g), (m) => m[1]);
  assert.ok(keys.length > 0, `Expected non-empty allowlist in ${functionName}`);
  return new Set(keys);
}

test('Phase 9.1: registration and Google sign-in defaults cover buyer, seller, and both with auth-flow serialization', async () => {
  __resetAuthSyncCoordinatorForTests();

  const roles: Array<{ role: 'buyer' | 'seller' | 'both'; expectedType: string }> = [
    { role: 'buyer', expectedType: 'Industrial Raw Material & Machinery Buyer' },
    { role: 'seller', expectedType: 'Industrial Machinery & Scrap Supplier' },
    { role: 'both', expectedType: 'Integrated Industrial Buyer & Seller' },
  ];

  for (const { role, expectedType } of roles) {
    const emailReg = resolveNewUserProfileDefaults({
      uid: `uid_${role}_email`,
      fbEmail: `  User.${role}@Example.IN `,
      fbDisplayName: '',
      input: {
        role,
        name: `Test ${role}`,
        companyName: `Acme ${role} Pvt Ltd`,
        city: 'Pune',
        state: 'Maharashtra',
        country: 'India',
      },
      isAuthorizedAdmin: false,
      isAuthorizedStaff: false,
    });
    assert.equal(emailReg.role, role);
    assert.equal(emailReg.email, `user.${role}@example.in`);
    assert.equal(emailReg.displayName, `Test ${role}`);
    assert.equal(emailReg.companyName, `Acme ${role} Pvt Ltd`);
    assert.equal(emailReg.businessType, expectedType);

    const googleReg = resolveNewUserProfileDefaults({
      uid: `uid_${role}_google`,
      fbEmail: `${role}@company.in`,
      fbDisplayName: `Google ${role}`,
      input: { role },
      isAuthorizedAdmin: false,
      isAuthorizedStaff: false,
    });
    assert.equal(googleReg.role, role);
    assert.equal(googleReg.displayName, `Google ${role}`);
    assert.equal(googleReg.companyName, `Google ${role} Enterprises`);
    assert.equal(googleReg.country, 'India');

    // Verify onAuthStateChanged listener waiter cannot preempt explicit registration/login flow
    const order: string[] = [];
    const flowPromise = runInAuthFlow(async () => {
      order.push(`${role}:flow-start`);
      await new Promise((r) => setTimeout(r, 10));
      order.push(`${role}:flow-write-complete`);
    });
    const listenerPromise = waitForActiveAuthFlow().then(() => {
      order.push(`${role}:listener-hydrate`);
    });
    await Promise.all([flowPromise, listenerPromise]);
    assert.deepEqual(order, [
      `${role}:flow-start`,
      `${role}:flow-write-complete`,
      `${role}:listener-hydrate`,
    ]);
  }
});

test('Phase 9.1: BHAL – Vishal Singh in-place recovery patch obeys Firestore rules allowlists in both rule files', () => {
  const prodRules = readText('firestore.rules');
  const phase2Rules = readText('firestore.phase2.rules');

  for (const [label, rulesText] of [
    ['firestore.rules', prodRules],
    ['firestore.phase2.rules', phase2Rules],
  ] as const) {
    const staffAllowed = extractRuleKeyList(rulesText, 'isValidStaffUserUpdate', 'affectedKeys\\(\\)\\.hasOnly');
    const privateAllowed = extractRuleKeyList(rulesText, 'isValidUserPrivateInfo', 'keys\\(\\)\\.hasOnly');

    for (const key of ADMIN_USER_PROFILE_UPDATE_KEYS) {
      assert.ok(staffAllowed.has(key), `${label}: ADMIN_USER_PROFILE_UPDATE_KEYS contains disallowed key "${key}"`);
    }
    for (const key of USER_PRIVATE_CONTACT_KEYS) {
      assert.ok(privateAllowed.has(key), `${label}: USER_PRIVATE_CONTACT_KEYS contains disallowed key "${key}"`);
    }

    const bhalUid = 'UidVishalSinghBhal001';
    const profilePatch = buildAdminProfileRecoveryPatch(bhalUid, {
      name: '  Vishal Singh  ',
      companyName: '  BHAL  ',
      email: 'vishal@bhal.example',
      phone: '+91 98111 00000',
      city: 'Noida',
      state: 'Uttar Pradesh',
      country: 'India',
      businessType: 'Integrated Industrial Buyer & Seller',
      yearEstablished: '2018',
      aboutCompany: 'Industrial machinery and materials trading enterprise.',
      gstin: '09aaacb1234a1z5',
      pan: 'aaacb1234a',
      isExporter: true,
      iecCode: '0518001234',
      exportMarkets: ['UAE', '  ', 'Germany'],
      role: 'both',
      permissions: ['manage_users'],
    });

    assert.equal(profilePatch.uid, bhalUid);
    assert.equal(profilePatch.displayName, 'Vishal Singh');
    assert.equal(profilePatch.companyName, 'BHAL');
    assert.equal(profilePatch.iecCode, '0518001234');
    assert.deepEqual(profilePatch.exportMarkets, ['UAE', 'Germany']);

    // Privileged / immutable / PII keys must never leak into users/{uid} recovery patch
    for (const forbidden of ['role', 'permissions', 'status', 'verificationStatus', 'createdAt', 'email', 'phone', 'gstin', 'pan', 'name']) {
      assert.equal(forbidden in profilePatch, false, `profilePatch must not contain "${forbidden}"`);
    }

    for (const key of Object.keys(profilePatch)) {
      assert.ok(staffAllowed.has(key), `${label}: profilePatch emitted disallowed key "${key}"`);
    }

    // Create mode when users/{uid}/private/contact is missing
    const createdPrivate = buildAdminPrivateContactPatch({
      uid: bhalUid,
      existingPrivate: null,
      input: {
        email: '  Vishal@BHAL.Example ',
        phone: ' +91 98111 00000 ',
        gstin: '09aaacb1234a1z5',
        pan: 'aaacb1234a',
      },
    });
    assert.ok(createdPrivate);
    assert.equal(createdPrivate.mode, 'create');
    assert.equal(createdPrivate.payload.uid, bhalUid);
    assert.equal(createdPrivate.payload.email, 'vishal@bhal.example');
    assert.equal(createdPrivate.payload.gstin, '09AAACB1234A1Z5');
    assert.equal(createdPrivate.payload.pan, 'AAACB1234A');
    for (const key of Object.keys(createdPrivate.payload)) {
      assert.ok(privateAllowed.has(key), `${label}: private create emitted disallowed key "${key}"`);
    }

    // Update mode when users/{uid}/private/contact already exists (preserves uid & bankAccount)
    const updatedPrivate = buildAdminPrivateContactPatch({
      uid: bhalUid,
      existingPrivate: {
        uid: bhalUid,
        email: 'old@bhal.example',
        bankAccount: { accountHolder: 'BHAL', ifsc: 'SBIN0000001' },
      },
      input: {
        phone: '9811100000',
        gstin: '09aaacb1234a1z5',
      },
    });
    assert.ok(updatedPrivate);
    assert.equal(updatedPrivate.mode, 'update');
    assert.equal('uid' in updatedPrivate.payload, false, 'update must preserve existing uid without rewriting');
    assert.equal('bankAccount' in updatedPrivate.payload, false, 'update must leave bankAccount untouched');
    assert.equal(updatedPrivate.payload.phone, '9811100000');
    assert.equal(updatedPrivate.payload.gstin, '09AAACB1234A1Z5');
    for (const key of Object.keys(updatedPrivate.payload)) {
      assert.ok(privateAllowed.has(key), `${label}: private update emitted disallowed key "${key}"`);
    }
  }
});

test('Phase 9.1: recovery patch validation rejects blank names, invalid UIDs, and short emails', () => {
  assert.throws(() => buildAdminProfileRecoveryPatch('bad/uid', { name: 'Vishal' }), /Invalid Firebase UID/);
  assert.throws(() => buildAdminProfileRecoveryPatch('', { name: 'Vishal' }), /Invalid Firebase UID/);
  assert.throws(() => buildAdminProfileRecoveryPatch('validUid123', { name: '   ' }), /Contact name cannot be blank/);
  assert.throws(() => buildAdminProfileRecoveryPatch('validUid123', { companyName: '' }), /Company name cannot be blank/);
  assert.deepEqual(buildAdminProfileRecoveryPatch('validUid123', { role: 'both' }), {});

  assert.throws(
    () => buildAdminPrivateContactPatch({ uid: 'bad uid', existingPrivate: null, input: { email: 'a@b.in' } }),
    /Invalid Firebase UID/
  );
  assert.throws(
    () => buildAdminPrivateContactPatch({ uid: 'validUid123', existingPrivate: null, input: { email: 'ab' } }),
    /at least 3 characters/
  );
  assert.throws(
    () => buildAdminPrivateContactPatch({ uid: 'validUid123', existingPrivate: { uid: 'validUid123', email: 'a@b.in' }, input: { email: '  ' } }),
    /at least 3 characters/
  );

  // No-op when private doc already exists with valid email and no private fields supplied
  assert.equal(
    buildAdminPrivateContactPatch({
      uid: 'validUid123',
      existingPrivate: { uid: 'validUid123', email: 'vishal@bhal.in' },
      input: { companyName: 'BHAL' },
    }),
    null
  );

  // Missing private doc with no private input and valid fallbackEmail triggers create
  const repaired = buildAdminPrivateContactPatch({
    uid: 'validUid123',
    existingPrivate: null,
    input: { companyName: 'BHAL' },
    fallbackEmail: 'vishal@bhal.in',
  });
  assert.ok(repaired);
  assert.equal(repaired.mode, 'create');
  assert.equal(repaired.payload.email, 'vishal@bhal.in');
});

test('Phase 9.1: approved role change persists across logout, default-buyer login, and refresh routing', () => {
  // Existing doc after Super Admin upgrades buyer -> both
  const existingAfterApproval = {
    uid: 'uid_vishal',
    displayName: 'Vishal Singh',
    companyName: 'BHAL',
    role: 'both',
    status: 'verified',
    city: 'Noida',
    country: 'India',
  };

  // Simulated re-login from LoginPage where the role selector defaults to 'buyer'
  const backfill = buildOwnerProfileBackfill(
    existingAfterApproval,
    { role: 'buyer', name: 'Vishal Singh' },
    'vishal@bhal.in'
  );
  assert.deepEqual(backfill, {});
  assert.equal('role' in backfill, false);
  assert.equal('status' in backfill, false);

  // Private contact backfill also leaves role untouched and fills only missing fields
  const privBackfill = buildOwnerPrivateContactBackfill(
    { uid: 'uid_vishal', email: 'vishal@bhal.in', phone: '+91 98111 00000' },
    { role: 'buyer', phone: '0000000000' },
    'vishal@bhal.in'
  );
  assert.deepEqual(privBackfill, {});

  // Dashboard routing on login and page refresh
  assert.equal(getDashboardPath('both'), '/dashboard/both');
  assert.equal(canAccessDashboardPath('both', '/dashboard/both'), true);
  assert.equal(canAccessDashboardPath('both', '/dashboard/buyer'), false);
  assert.equal(canAccessDashboardPath('both', '/dashboard/seller'), false);
  assert.equal(canAccessDashboardPath('both', '/dashboard/admin'), false);
  assert.equal(getDashboardPath('seller'), '/dashboard/seller');
  assert.equal(getDashboardPath('buyer'), '/dashboard/buyer');
  assert.equal(ROLE_LABELS.both, 'Buyer + Seller');
  assert.equal(normalizeUserRole('Buyer + Seller'), 'both');
});

test('Phase 9.1: classifyUidInspection and isValidFirebaseUid cover all diagnostic states', () => {
  assert.equal(
    classifyUidInspection({ hasUserDoc: true, hasPrivateContactDoc: true, signalSourcesCount: 0 }),
    'synced'
  );
  assert.equal(
    classifyUidInspection({ hasUserDoc: true, hasPrivateContactDoc: false, signalSourcesCount: 2 }),
    'missing_private_contact'
  );
  assert.equal(
    classifyUidInspection({ hasUserDoc: false, hasPrivateContactDoc: false, signalSourcesCount: 1 }),
    'missing_profile_with_signals'
  );
  assert.equal(
    classifyUidInspection({ hasUserDoc: false, hasPrivateContactDoc: false, signalSourcesCount: 0 }),
    'not_found'
  );

  assert.equal(isValidFirebaseUid('ECs18Ciz0xPsNoI5izCbvmNRkLn1'), true);
  assert.equal(isValidFirebaseUid('user_123-abc'), true);
  assert.equal(isValidFirebaseUid('  user_123  '), true);
  assert.equal(isValidFirebaseUid(''), false);
  assert.equal(isValidFirebaseUid('   '), false);
  assert.equal(isValidFirebaseUid('../users/admin'), false);
  assert.equal(isValidFirebaseUid('user@example.com'), false);
  assert.equal(isValidFirebaseUid('a'.repeat(129)), false);
});

test('Phase 9.1: sortUsersNewestFirst orders by joinedDate, lastLoginAt, lastActiveAt, then id desc', () => {
  const sorted = sortUsersNewestFirst([
    { id: 'u_old', joinedDate: '2026-12-10', lastLoginAt: '2026-12-18T10:00:00Z' },
    { id: 'u_same_a', joinedDate: '2026-12-18', lastLoginAt: '2026-12-18T08:00:00Z', lastActiveAt: '2026-12-18T09:00:00Z' },
    { id: 'u_same_b', joinedDate: '2026-12-18', lastLoginAt: '2026-12-18T08:00:00Z', lastActiveAt: '2026-12-18T09:00:00Z' },
    { id: 'u_same_active', joinedDate: '2026-12-18', lastLoginAt: '2026-12-18T08:00:00Z', lastActiveAt: '2026-12-18T11:00:00Z' },
    { id: 'u_same_login', joinedDate: '2026-12-18', lastLoginAt: '2026-12-18T09:30:00Z', lastActiveAt: '2026-12-18T09:35:00Z' },
  ]);

  assert.deepEqual(
    sorted.map((u) => u.id),
    ['u_same_login', 'u_same_active', 'u_same_b', 'u_same_a', 'u_old']
  );
});

test('Phase 9.1: isAuthActivityEvent detects login/logout/registration events even with entityType user', () => {
  assert.equal(isAuthActivityEvent({ entityType: 'user', activityType: 'LOGIN_SUCCESS' }), true);
  assert.equal(isAuthActivityEvent({ entityType: 'user', activityType: 'LOGOUT' }), true);
  assert.equal(isAuthActivityEvent({ entityType: 'user', activityType: 'USER_REGISTERED' }), true);
  assert.equal(isAuthActivityEvent({ entityType: 'auth', action: 'CUSTOM_EVENT' }), true);
  assert.equal(isAuthActivityEvent({ entityType: 'user', action: 'GOOGLE_SIGN_IN' }), true);

  assert.equal(isAuthActivityEvent({ entityType: 'listing', activityType: 'LISTING_CREATED' }), false);
  assert.equal(isAuthActivityEvent({ entityType: 'settings', activityType: 'SETTINGS_UPDATED' }), false);
  assert.equal(isAuthActivityEvent({ entityType: 'user', activityType: 'USER_PROFILE_UPDATED' }), false);
  assert.equal(isAuthActivityEvent({ entityType: 'user', activityType: 'ROLE_UPDATED' }), false);
});

test('Phase 9.1: zero automatic admin or staff privilege escalation', () => {
  for (const attempt of ['admin', 'ADMIN', 'Super Admin', 'manager', 'catalogue_manager', 'auction_manager', 'accounts_manager', 'support_staff']) {
    assert.equal(normalizeSelfSelectableRole(attempt), 'buyer');
    const resolved = resolveNewUserProfileDefaults({
      uid: 'uid_attacker',
      fbEmail: 'globaleauction47@gmail.com',
      fbDisplayName: 'Attacker',
      input: { role: attempt as 'admin', name: 'Attacker', companyName: 'Test Co' },
      isAuthorizedAdmin: false,
      isAuthorizedStaff: false,
    });
    assert.equal(resolved.role, 'buyer', `Unauthorized sign-up with "${attempt}" must never get admin/staff role`);
  }

  const patch = buildAdminProfileRecoveryPatch('uid_target', {
    companyName: 'BHAL',
    role: 'admin',
    permissions: ['manage_users', 'manage_accounts'],
  });
  assert.equal('role' in patch, false);
  assert.equal('permissions' in patch, false);
  assert.equal('status' in patch, false);
});

test('Phase 9.1: source guards confirm sync, recovery, ordering, reporting, and audit wiring', () => {
  const adminService = readText('src/services/adminService.ts');
  assert.match(adminService, /orderBy\('timestamp',\s*'desc'\)/);
  assert.match(adminService, /orderBy\('createdAt',\s*'desc'\)/);
  assert.match(adminService, /async inspectUserByUid\(/);
  assert.match(adminService, /async updateUserProfileByAdmin\(/);
  assert.match(adminService, /if \(!userSnap\.exists\(\)\)[\s\S]{0,300}throw new Error\(/);
  assert.match(adminService, /doc\(db,\s*'admins',\s*fbUser\.uid\)/);
  assert.match(adminService, /role !== 'admin'/);
  assert.match(adminService, /where\('entityId',\s*'==',\s*safeId\)/);
  assert.match(adminService, /pendingUsersCount:/);
  assert.match(adminService, /86_?400_?000/);

  const authService = readText('src/services/authService.ts');
  assert.match(authService, /USER_REGISTERED/);
  assert.match(authService, /onCreated:/);
  assert.match(authService, /ROLE_LABELS/);
  assert.equal(/actorRole:\s*'buyer'/.test(authService), false, 'authService must not hardcode actorRole: buyer on logout');

  const authContext = readText('src/context/AuthContext.tsx');
  assert.match(authContext, /authService\.logout\(hydrated\)/);
  assert.match(authContext, /authService\.logout\(user\)/);

  const firestoreCore = readText('src/services/firestoreCore.ts');
  assert.match(firestoreCore, /repairedPrivateContactUids/);
  assert.match(firestoreCore, /onCreated\?: \(\) => void/);
  const syncSellerMatch = firestoreCore.match(/syncPublicSellerProfile[\s\S]{0,1800}/);
  assert.ok(syncSellerMatch, 'syncPublicSellerProfile missing');
  assert.match(syncSellerMatch[0], /clampNonEmpty/);

  const overview = readText('src/components/admin/AdminOverviewSection.tsx');
  assert.match(overview, /pendingUsersCount/);
  assert.match(overview, /ROLE_LABELS/);

  const adminDash = readText('src/pages/admin/AdminDashboard.tsx');
  assert.match(adminDash, /pendingUsersCount/);
  assert.match(adminDash, /refreshAuditRef/);
  assert.match(adminDash, /onRefreshUsers=\{loadOverviewAndUsers\}/);

  const webSettings = readText('src/components/admin/AdminWebsiteSettingsSection.tsx');
  assert.match(webSettings, /ROLE_LABELS/);
  assert.match(webSettings, /onRefreshUsers\?: \(\) => Promise<void>/);

  const activityTab = readText('src/components/admin/AdminActivityLogsTab.tsx');
  assert.match(activityTab, /isAuthActivityEvent/);
  assert.match(activityTab, /onErrorRef/);
  assert.match(activityTab, /ROLE_LABELS/);

  const permsTab = readText('src/components/admin/AdminUsersPermissionsTab.tsx');
  assert.match(permsTab, /formatAppErrorMessage/);
  assert.match(permsTab, /verificationStatus === 'pending'/);

  const usersSection = readText('src/components/admin/AdminUsersSection.tsx');
  assert.match(usersSection, /adminService\.inspectUserByUid/);
  assert.match(usersSection, /adminService\.updateUserProfileByAdmin/);
  assert.match(usersSection, /isSuperAdmin \? \{ role: profileDraft\.role \} : \{\}/);

  assert.match(readText('src/pages/buyer/BuyerDashboard.tsx'), /formatAppErrorMessage/);
  assert.match(readText('src/pages/seller/SellerDashboard.tsx'), /formatAppErrorMessage/);

  const marketplaceCtx = readText('src/context/MarketplaceContext.tsx');
  const refreshAuditMatch = marketplaceCtx.match(/const refreshAdminAuditData\s*=[\s\S]{0,800}/);
  assert.ok(refreshAuditMatch, 'refreshAdminAuditData missing');
  assert.match(refreshAuditMatch[0], /Promise\.allSettled/);
});

test('Phase 9.1: Firebase config parity and protected baseline checksums remain unchanged', () => {
  const cfg = JSON.parse(readText('firebase-applet-config.json')) as Record<string, string>;
  assert.equal(cfg.projectId, 'formidable-signal-mr7h4');
  assert.equal(
    cfg.firestoreDatabaseId,
    'ai-studio-globaleauctionen-fd4161e6-5624-4369-96f6-ab4574e84139'
  );
  assert.equal(cfg.authDomain, 'formidable-signal-mr7h4.firebaseapp.com');
  assert.equal(cfg.storageBucket, 'formidable-signal-mr7h4.firebasestorage.app');
  assert.equal(cfg.appId, '1:155107568248:web:f1a0151a102e2926849b8d');

  const firebaseTs = readText('src/firebase.ts');
  assert.match(firebaseTs, /firebase-applet-config\.json/);
  assert.equal(firebaseTs.includes("'(default)'"), false);
  assert.equal(firebaseTs.includes('"(default)"'), false);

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

  const storeStat = fs.statSync(path.join(ROOT, 'server/data/store.json'));
  assert.equal(storeStat.size, 222924);
});
