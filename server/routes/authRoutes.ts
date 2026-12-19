import crypto from 'crypto';
import express from 'express';
import { ENV } from '../config/env.ts';
import {
  type AuthenticatedRequest,
  ROLE_DEFAULT_PERMISSIONS,
  clearSessionCookie,
  extractTokenFromRequest,
  hashPassword,
  isStaffRole,
  optionalAuth,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../middleware/auth.ts';
import {
  resolveFirebaseStaffClaims,
  verifyFirebaseIdToken,
} from '../middleware/firebaseJwt.ts';
import { sanitizeUser, store } from '../db/store.ts';
import type { ActivityLog, SellerPublicProfile, UserRole } from '../../src/types/index.ts';

export const authRouter = express.Router();

authRouter.post('/auth/register', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').trim();
    const companyName = String(req.body?.companyName || '').trim();
    const gstin = String(req.body?.gstin || '').trim().toUpperCase();
    const pan = String(req.body?.pan || '').trim().toUpperCase();
    const city = String(req.body?.city || '').trim();
    const state = String(req.body?.state || '').trim();
    const password = String(req.body?.password || '');
    const rawRole = String(req.body?.role || 'buyer').toLowerCase();
    const role: 'buyer' | 'seller' | 'both' =
      rawRole === 'seller' ? 'seller' : rawRole === 'both' ? 'both' : 'buyer';
    const businessType = String(
      req.body?.businessType ||
        (role === 'both'
          ? 'Integrated Industrial Buyer & Seller'
          : role === 'seller'
          ? 'Industrial Machinery & Scrap Supplier'
          : 'Industrial Raw Material & Machinery Buyer')
    ).trim();

    if (!name || !email || !phone || !companyName || !city || !state) {
      res.status(400).json({ message: 'All required business registration fields must be provided.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ message: 'Please enter a valid corporate email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ message: 'Password must be at least 6 characters.' });
      return;
    }

    const existing = await store.findUserByEmail(email);
    if (existing) {
      res.status(409).json({ message: 'An account with this email address already exists.' });
      return;
    }

    const country = String(req.body?.country || 'India').trim() || 'India';
    const isExporter = Boolean(req.body?.isExporter);
    const iecCode = String(req.body?.iecCode || '').trim().toUpperCase();
    const exportMarkets = Array.isArray(req.body?.exportMarkets)
      ? req.body.exportMarkets.map((m: unknown) => String(m).trim()).filter(Boolean).slice(0, 20)
      : [];
    const nowIso = new Date().toISOString();

    const { hash, salt } = hashPassword(password);
    const created = await store.createUser({
      id: `${role}-${Date.now()}`,
      name,
      email,
      phone,
      companyName,
      gstin,
      pan,
      city,
      state,
      country,
      isExporter,
      iecCode,
      exportMarkets,
      wishlist: [],
      role,
      status: 'pending',
      verificationStatus: 'unverified',
      subscriptionPlanId: 'plan-free',
      subscriptionPlanName: 'Free Marketplace Plan',
      joinedDate: nowIso.slice(0, 10),
      lastLoginAt: nowIso,
      lastActiveAt: nowIso,
      emdBalance: 0,
      businessType,
      yearEstablished: String(new Date().getFullYear()),
      aboutCompany: `${companyName} based in ${city}, ${state}, ${country}. Registered on GLOBAL E-MARKETPLACE.`,
      categoriesHandled: [],
      passwordHash: hash,
      passwordSalt: salt,
    });

    const session = signSessionToken(created);
    await store.createSession({
      userId: created.id,
      userName: created.name,
      userEmail: created.email,
      userRole: created.role,
      companyName: created.companyName,
      tokenId: session.tokenId,
      status: 'active',
      createdAt: nowIso,
      lastActiveAt: nowIso,
      expiresAt: session.expiresAt,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
    });

    await store.logActivity({
      actorId: created.id,
      actorName: created.companyName,
      actorRole: created.role,
      userId: created.id,
      userRole: created.role,
      companyName: created.companyName,
      activityType: 'USER_REGISTERED',
      recordId: created.id,
      status: 'success',
      action: 'USER_REGISTERED',
      entityType: 'user',
      entityId: created.id,
      details: `Registered ${created.role} account for ${created.companyName} (${created.city}, ${created.state}, ${country}).`,
    });

    setSessionCookie(req, res, session.token);
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: sanitizeUser(created),
    });
  } catch (err) {
    res.status(500).json({ message: 'Registration failed. Please try again.' });
  }
});

authRouter.post('/auth/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      res.status(400).json({ message: 'Email and password are required.' });
      return;
    }

    const user = await store.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ message: 'Invalid email or password.' });
      return;
    }

    if (user.status === 'suspended') {
      res.status(403).json({ message: 'This corporate account has been suspended by administration.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const updatedUser =
      (await store.updateUser(user.id, { lastLoginAt: nowIso, lastActiveAt: nowIso })) || user;
    const session = signSessionToken(updatedUser);
    await store.createSession({
      userId: updatedUser.id,
      userName: updatedUser.name,
      userEmail: updatedUser.email,
      userRole: updatedUser.role,
      companyName: updatedUser.companyName,
      tokenId: session.tokenId,
      status: 'active',
      createdAt: nowIso,
      lastActiveAt: nowIso,
      expiresAt: session.expiresAt,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
    });

    await store.logActivity({
      actorId: updatedUser.id,
      actorName: updatedUser.companyName || updatedUser.name,
      actorRole: updatedUser.role,
      userId: updatedUser.id,
      userRole: updatedUser.role,
      companyName: updatedUser.companyName,
      activityType: 'LOGIN_SUCCESS',
      recordId: session.tokenId,
      status: 'success',
      action: 'LOGIN_SUCCESS',
      entityType: 'auth',
      entityId: updatedUser.id,
      details: `${updatedUser.companyName} (${updatedUser.email}) signed in.`,
    });

    setSessionCookie(req, res, session.token);
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: sanitizeUser(updatedUser),
    });
  } catch {
    res.status(500).json({ message: 'Unable to sign in right now.' });
  }
});

authRouter.post('/auth/firebase-google', async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || '').trim();
    if (!idToken) {
      res.status(400).json({ message: 'Firebase ID token is required.' });
      return;
    }

    const claims = await verifyFirebaseIdToken(idToken);
    if (!claims.email || !claims.email_verified) {
      res.status(401).json({ message: 'Verified Google email is required.' });
      return;
    }
    const rawRole = String(req.body?.preferredRole || 'buyer').toLowerCase();
    const safePreferredRole: 'buyer' | 'seller' | 'both' =
      rawRole === 'seller' ? 'seller' : rawRole === 'both' ? 'both' : 'buyer';

    const nowIso = new Date().toISOString();
    let account = await store.findUserByEmail(claims.email);

    if (account) {
      if (account.status === 'suspended') {
        res.status(403).json({
          message: 'This corporate account has been suspended by administration.',
        });
        return;
      }
      account =
        (await store.updateUser(account.id, {
          lastLoginAt: nowIso,
          lastActiveAt: nowIso,
        })) || account;
    } else {
      const staffClaims = await resolveFirebaseStaffClaims(idToken, claims);
      const isAuthorizedStaff = isStaffRole(staffClaims.role);
      const role: UserRole = isAuthorizedStaff ? staffClaims.role : safePreferredRole;
      const displayName = claims.name || claims.email.split('@')[0] || 'Enterprise Member';
      const companyName = isAuthorizedStaff
        ? 'GLOBAL E-AUCTION PRIVATE LIMITED'
        : `${displayName} Enterprises`;
      const { hash, salt } = hashPassword(crypto.randomBytes(24).toString('hex'));

      account = await store.createUser({
        id: `fb-${claims.sub.slice(0, 24)}-${Date.now().toString(36)}`,
        name: displayName,
        email: claims.email,
        phone: '',
        companyName,
        gstin: '',
        pan: '',
        city: isAuthorizedStaff ? 'New Delhi' : 'Mumbai',
        state: isAuthorizedStaff ? 'Delhi NCR' : 'Maharashtra',
        country: 'India',
        isExporter: false,
        exportMarkets: [],
        wishlist: [],
        role,
        status: 'verified',
        verificationStatus: 'approved',
        subscriptionPlanId: 'plan-free',
        subscriptionPlanName: 'Free Marketplace Plan',
        joinedDate: nowIso.slice(0, 10),
        lastLoginAt: nowIso,
        lastActiveAt: nowIso,
        emdBalance: 0,
        businessType:
          role === 'admin'
            ? 'Platform Administration'
            : role === 'both'
            ? 'Integrated Industrial Buyer & Seller'
            : role === 'seller'
            ? 'Industrial Machinery & Scrap Supplier'
            : 'Industrial Raw Material & Machinery Buyer',
        yearEstablished: String(new Date().getFullYear()),
        aboutCompany: `${companyName} verified via Google Workspace Sign-In on GLOBAL E-MARKETPLACE.`,
        categoriesHandled: [],
        permissions: isAuthorizedStaff
          ? staffClaims.permissions.length > 0
            ? staffClaims.permissions
            : ROLE_DEFAULT_PERMISSIONS[role]
          : undefined,
        passwordHash: hash,
        passwordSalt: salt,
      });

      await store.logActivity({
        actorId: account.id,
        actorName: account.companyName,
        actorRole: account.role,
        userId: account.id,
        userRole: account.role,
        companyName: account.companyName,
        activityType: 'USER_REGISTERED',
        recordId: account.id,
        status: 'success',
        action: 'USER_REGISTERED',
        entityType: 'user',
        entityId: account.id,
        details: `Registered ${account.role} account via Google Sign-In (${account.email}).`,
      });
    }

    const session = signSessionToken(account);
    await store.createSession({
      userId: account.id,
      userName: account.name,
      userEmail: account.email,
      userRole: account.role,
      companyName: account.companyName,
      tokenId: session.tokenId,
      status: 'active',
      createdAt: nowIso,
      lastActiveAt: nowIso,
      expiresAt: session.expiresAt,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
    });

    await store.logActivity({
      actorId: account.id,
      actorName: account.companyName || account.name,
      actorRole: account.role,
      userId: account.id,
      userRole: account.role,
      companyName: account.companyName,
      activityType: 'LOGIN_SUCCESS',
      recordId: session.tokenId,
      status: 'success',
      action: 'LOGIN_SUCCESS',
      entityType: 'auth',
      entityId: account.id,
      details: `${account.companyName} (${account.email}) signed in with Google.`,
    });

    setSessionCookie(req, res, session.token);
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: sanitizeUser(account),
    });
  } catch (err) {
    res.status(401).json({
      message: (err as Error).message || 'Google Sign-In verification failed.',
    });
  }
});

const RESET_RATE_WINDOW_MS = 15 * 60 * 1000;
const RESET_MAX_FAILED_ATTEMPTS = 5;
const resetFailedAttempts = new Map<string, number[]>();

authRouter.post('/auth/forgot-password', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ message: 'Please enter a valid registered corporate email address.' });
      return;
    }

    const user = await store.findUserByEmail(email);
    if (!user) {
      res.json({
        ok: true,
        message: 'If an account matches this email address, a verification code has been issued.',
        expiresInMinutes: 15,
      });
      return;
    }
    if (user.status === 'suspended') {
      res.status(403).json({
        message: 'This corporate account is suspended. Please contact administration.',
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    const resetHash = crypto
      .createHmac('sha256', ENV.jwtSecret)
      .update(`${user.id}:${code}`)
      .digest('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await store.updateUser(user.id, {
      passwordResetHash: resetHash,
      passwordResetExpiresAt: expiresAt,
    });

    await store.logActivity({
      actorId: user.id,
      actorName: user.companyName || user.name,
      actorRole: user.role,
      userId: user.id,
      userRole: user.role,
      companyName: user.companyName,
      activityType: 'PASSWORD_RESET_REQUESTED',
      recordId: user.id,
      status: 'success',
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'auth',
      entityId: user.id,
      details: `Password reset verification code generated for ${user.email}.`,
    });

    res.json({
      ok: true,
      message: 'If an account matches this email address, a verification code has been issued.',
      expiresInMinutes: 15,
    });
  } catch {
    res.status(500).json({ message: 'Unable to initiate password reset right now.' });
  }
});

authRouter.post('/auth/reset-password', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const resetCode = String(req.body?.resetCode || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ message: 'Valid registered email address is required.' });
      return;
    }
    if (!/^\d{6}$/.test(resetCode)) {
      res.status(400).json({ message: 'Please enter the 6-digit verification code.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ message: 'New password must be at least 6 characters.' });
      return;
    }

    const resetKey = `${email}|${req.ip || req.socket.remoteAddress || 'unknown'}`;
    const nowMs = Date.now();
    const recentFails = (resetFailedAttempts.get(resetKey) || []).filter(
      (ts) => nowMs - ts < RESET_RATE_WINDOW_MS
    );
    if (recentFails.length >= RESET_MAX_FAILED_ATTEMPTS) {
      resetFailedAttempts.set(resetKey, recentFails);
      res.status(429).json({
        message: 'Too many invalid verification attempts. Please wait 15 minutes and request a new code.',
      });
      return;
    }

    const user = await store.findUserByEmail(email);
    if (!user || !user.passwordResetHash || !user.passwordResetExpiresAt) {
      recentFails.push(nowMs);
      resetFailedAttempts.set(resetKey, recentFails);
      res.status(400).json({ message: 'Invalid or expired verification code. Please check and try again.' });
      return;
    }
    if (user.status === 'suspended') {
      res.status(403).json({ message: 'Suspended accounts cannot reset passwords.' });
      return;
    }

    const expMs = Date.parse(user.passwordResetExpiresAt);
    if (!Number.isFinite(expMs) || expMs < Date.now()) {
      recentFails.push(nowMs);
      resetFailedAttempts.set(resetKey, recentFails);
      res.status(400).json({ message: 'Verification code has expired. Please request a new code.' });
      return;
    }

    const expectedHash = crypto
      .createHmac('sha256', ENV.jwtSecret)
      .update(`${user.id}:${resetCode}`)
      .digest('hex');
    const a = Buffer.from(expectedHash, 'hex');
    const b = Buffer.from(user.passwordResetHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      recentFails.push(nowMs);
      resetFailedAttempts.set(resetKey, recentFails);
      if (recentFails.length >= RESET_MAX_FAILED_ATTEMPTS) {
        await store.updateUser(user.id, { passwordResetHash: '', passwordResetExpiresAt: '' });
      }
      res.status(400).json({ message: 'Invalid verification code. Please check and try again.' });
      return;
    }
    resetFailedAttempts.delete(resetKey);

    const { hash, salt } = hashPassword(newPassword);
    await store.updateUser(user.id, {
      passwordHash: hash,
      passwordSalt: salt,
      passwordResetHash: '',
      passwordResetExpiresAt: '',
    });

    await store.logActivity({
      actorId: user.id,
      actorName: user.companyName || user.name,
      actorRole: user.role,
      userId: user.id,
      userRole: user.role,
      companyName: user.companyName,
      activityType: 'PASSWORD_RESET_COMPLETED',
      recordId: user.id,
      status: 'success',
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'auth',
      entityId: user.id,
      details: `Completed password reset for ${user.email}.`,
    });

    res.json({
      ok: true,
      message: 'Password updated successfully. Sign in with your new password.',
    });
  } catch {
    res.status(500).json({ message: 'Unable to reset password right now.' });
  }
});

authRouter.post('/auth/demo-role', (_req, res) => {
  res.status(410).json({
    message: 'Demo quick sign-in has been permanently disabled. Use Firebase Authentication.',
  });
});

authRouter.post('/auth/logout', async (req, res) => {
  try {
    const token = extractTokenFromRequest(req);
    if (token) {
      const payload = verifySessionToken(token);
      if (payload?.jti) {
        await store.logoutSession(payload.jti);
      }
      if (payload?.sub) {
        const u = await store.findUserById(payload.sub);
        await store.logActivity({
          actorId: payload.sub,
          actorName: u?.companyName || u?.name || payload.email,
          actorRole: payload.role,
          userId: payload.sub,
          userRole: payload.role,
          companyName: u?.companyName || '',
          activityType: 'LOGOUT',
          recordId: payload.jti || payload.sub,
          status: 'success',
          action: 'LOGOUT',
          entityType: 'auth',
          entityId: payload.sub,
          details: `${u?.companyName || payload.email} signed out and ended session.`,
        });
      }
    }
  } catch {
    // Always clear session cookie on logout
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

authRouter.get('/auth/session', optionalAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.json({ authenticated: false, user: null });
    return;
  }
  const user = await store.findUserById(req.authUser.sub);
  if (!user) {
    clearSessionCookie(req, res);
    res.json({ authenticated: false, user: null });
    return;
  }
  res.json({ authenticated: true, user: sanitizeUser(user) });
});

authRouter.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Not authenticated.' });
    return;
  }
  const user = await store.findUserById(req.authUser.sub);
  if (!user) {
    res.status(401).json({ message: 'Account no longer exists.' });
    return;
  }
  res.json({ user: sanitizeUser(user) });
});

authRouter.put('/users/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const allowedUpdates: Record<string, unknown> = {};
  const stringFields = [
    'name',
    'phone',
    'companyName',
    'city',
    'state',
    'country',
    'gstin',
    'pan',
    'iecCode',
    'businessType',
    'yearEstablished',
    'aboutCompany',
  ] as const;

  for (const field of stringFields) {
    if (typeof req.body?.[field] === 'string') {
      const cleaned = req.body[field].trim();
      allowedUpdates[field] =
        field === 'gstin' || field === 'pan' || field === 'iecCode'
          ? cleaned.toUpperCase()
          : cleaned;
    }
  }
  if (typeof req.body?.isExporter === 'boolean') {
    allowedUpdates.isExporter = req.body.isExporter;
  }
  if (Array.isArray(req.body?.exportMarkets)) {
    allowedUpdates.exportMarkets = req.body.exportMarkets
      .map((c: unknown) => String(c).trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  if (Array.isArray(req.body?.categoriesHandled)) {
    allowedUpdates.categoriesHandled = req.body.categoriesHandled
      .map((c: unknown) => String(c).trim())
      .filter(Boolean)
      .slice(0, 16);
  }
  const privacyUpdates: {
    showPhonePublicly?: boolean;
    showEmailPublicly?: boolean;
    allowWhatsappContact?: boolean;
  } = {};
  if (typeof req.body?.showPhonePublicly === 'boolean') {
    allowedUpdates.showPhonePublicly = req.body.showPhonePublicly;
    privacyUpdates.showPhonePublicly = req.body.showPhonePublicly;
  }
  if (typeof req.body?.showEmailPublicly === 'boolean') {
    allowedUpdates.showEmailPublicly = req.body.showEmailPublicly;
    privacyUpdates.showEmailPublicly = req.body.showEmailPublicly;
  }
  if (typeof req.body?.allowWhatsappContact === 'boolean') {
    allowedUpdates.allowWhatsappContact = req.body.allowWhatsappContact;
    privacyUpdates.allowWhatsappContact = req.body.allowWhatsappContact;
  }

  const currentAccount = await store.findUserById(req.authUser.sub);
  if (!currentAccount) {
    res.status(404).json({ message: 'User profile not found.' });
    return;
  }

  // Roles are strictly governed by registration or Super Admin assignment; reject self-escalation attempts
  if (typeof req.body?.role === 'string' && req.body.role !== currentAccount.role) {
    res.status(403).json({
      message: 'Account role cannot be changed from profile settings. Contact Super Admin for role updates.',
    });
    return;
  }

  const updated = await store.updateUser(req.authUser.sub, allowedUpdates);
  if (!updated) {
    res.status(404).json({ message: 'User profile not found.' });
    return;
  }

  if (Object.keys(privacyUpdates).length > 0) {
    await store.syncSellerPrivacyOnListings(req.authUser.sub, privacyUpdates);
  }

  await store.logActivity({
    actorId: updated.id,
    actorName: updated.companyName || updated.name,
    actorRole: updated.role,
    action: 'USER_PROFILE_UPDATED',
    entityType: 'user',
    entityId: updated.id,
    details: `Updated business profile & compliance details${updated.gstin ? ` (GSTIN: ${updated.gstin})` : ''}${updated.pan ? ` (PAN: ${updated.pan})` : ''}.`,
  });

  res.json({ user: sanitizeUser(updated) });
});

authRouter.put('/users/bank-account', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const user = await store.findUserById(req.authUser.sub);
  if (!user) {
    res.status(404).json({ message: 'Account not found.' });
    return;
  }
  if (user.role !== 'seller' && user.role !== 'both' && user.role !== 'admin') {
    res.status(403).json({
      message: 'Bank payout accounts can only be configured by Seller or Buyer + Seller accounts.',
    });
    return;
  }

  const accountHolderName = String(req.body?.accountHolderName || '').trim().slice(0, 120);
  const bankName = String(req.body?.bankName || '').trim().slice(0, 120);
  const rawAcct = String(req.body?.accountNumber || '').replace(/\s+/g, '');
  const ifscCode = String(req.body?.ifscCode || '').trim().toUpperCase().slice(0, 16);
  const branchName = String(req.body?.branchName || '').trim().slice(0, 120);
  const accountType = req.body?.accountType === 'savings' ? 'savings' : 'current';
  const upiId = String(req.body?.upiId || '').trim().slice(0, 80);

  if (accountHolderName.length < 3 || bankName.length < 3) {
    res.status(400).json({ message: 'Valid account holder name and bank name are required.' });
    return;
  }
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode)) {
    res.status(400).json({
      message: 'Please enter a valid 11-character Indian IFSC code (e.g., HDFC0001234).',
    });
    return;
  }

  let finalAccountNumber = rawAcct || user.bankAccount?.accountNumber || '';
  if (!finalAccountNumber || !/^\d{9,18}$/.test(finalAccountNumber)) {
    res.status(400).json({ message: 'Bank account number must be 9 to 18 digits.' });
    return;
  }

  const bankAccount = {
    accountHolderName,
    bankName,
    accountNumber: finalAccountNumber,
    accountNumberMasked: `••••${finalAccountNumber.slice(-4)}`,
    ifscCode,
    branchName,
    accountType,
    upiId,
    verified: Boolean(user.verificationStatus === 'approved' || user.status === 'verified'),
    updatedAt: new Date().toISOString(),
  } as const;

  const updated = await store.updateUser(user.id, { bankAccount: { ...bankAccount } });
  if (!updated) {
    res.status(404).json({ message: 'Account not found.' });
    return;
  }

  await store.logActivity({
    actorId: updated.id,
    actorName: updated.companyName || updated.name,
    actorRole: updated.role,
    action: 'BANK_ACCOUNT_UPDATED',
    entityType: 'user',
    entityId: updated.id,
    details: `Updated settlement bank account (${bankName} · ${bankAccount.accountNumberMasked} · IFSC ${ifscCode}).`,
  });

  res.json({ user: sanitizeUser(updated) });
});

authRouter.get('/auth/activity', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const userId = req.authUser.sub;
  const user = await store.findUserById(userId);
  if (!user) {
    res.status(404).json({ message: 'Account not found.' });
    return;
  }

  const [
    rawLogs,
    listings,
    inquiries,
    quotations,
    orders,
    auctions,
    emdRecords,
    verifications,
    invoices,
    payouts,
  ] = await Promise.all([
    store.listActivityLogs(500),
    store.listListings(),
    store.listInquiries(),
    store.listQuotations(),
    store.listOrders(),
    store.listAuctions(),
    store.listEmdRecords(),
    store.listVerificationRequests(),
    store.listRevenueTransactions(),
    store.listSellerPayouts(userId),
  ]);

  const directLogs = rawLogs.filter((log) => log.actorId === userId);
  const existingKeys = new Set(
    directLogs.map((l) => `${l.entityType}:${l.entityId}:${l.action}`)
  );
  const synthesized: ActivityLog[] = [];

  for (const lst of listings) {
    if (
      lst.sellerId === userId &&
      !existingKeys.has(`listing:${lst.listingCode}:LISTING_CREATED`) &&
      !existingKeys.has(`listing:${lst.listingCode}:LISTING_DRAFTED`)
    ) {
      synthesized.push({
        id: `act-lst-${lst.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: lst.status === 'draft' ? 'LISTING_DRAFTED' : 'LISTING_ACTIVE',
        entityType: 'listing',
        entityId: lst.listingCode,
        details: `${lst.status === 'draft' ? 'Draft' : 'Listed'} "${lst.title}" (${lst.quantity} ${lst.unit}) · ₹${lst.price.toLocaleString('en-IN')}.`,
        createdAt: lst.createdAt,
      });
    }
  }

  for (const inq of inquiries) {
    if (inq.buyerId === userId && !existingKeys.has(`enquiry:${inq.id}:INQUIRY_SENT`)) {
      synthesized.push({
        id: `act-inq-${inq.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: 'INQUIRY_SENT',
        entityType: 'enquiry',
        entityId: inq.listingCode,
        details: `Sent inquiry for "${inq.listingTitle}" to ${inq.sellerCompany}.`,
        createdAt: inq.createdAt,
      });
    }
    if (inq.sellerId === userId) {
      synthesized.push({
        id: `act-sinq-${inq.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: inq.status === 'new' ? 'INQUIRY_RECEIVED' : `INQUIRY_${inq.status.toUpperCase()}`,
        entityType: 'enquiry',
        entityId: inq.listingCode,
        details: `${inq.buyerCompany} enquired on "${inq.listingTitle}"${inq.replyMessage ? ' — replied' : ''}.`,
        createdAt: inq.createdAt,
      });
    }
  }

  for (const qt of quotations) {
    if (qt.buyerId === userId && !existingKeys.has(`enquiry:${qt.quoteCode}:QUOTATION_REQUESTED`)) {
      synthesized.push({
        id: `act-qt-${qt.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: 'QUOTATION_REQUESTED',
        entityType: 'enquiry',
        entityId: qt.quoteCode,
        details: `Requested B2B quotation for "${qt.listingTitle}" (${qt.quantity}) · Status: ${qt.status}.`,
        createdAt: qt.updatedAt || qt.createdAt,
      });
    }
    if (qt.sellerId === userId) {
      synthesized.push({
        id: `act-sqt-${qt.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: `QUOTATION_${qt.status.toUpperCase()}`,
        entityType: 'enquiry',
        entityId: qt.quoteCode,
        details: `Quote ${qt.quoteCode} for ${qt.buyerCompany} ("${qt.listingTitle}") — ${qt.status}${qt.quotedUnitPrice ? ` @ ₹${qt.quotedUnitPrice.toLocaleString('en-IN')}` : ''}.`,
        createdAt: qt.updatedAt || qt.createdAt,
      });
    }
  }

  for (const ord of orders) {
    if (ord.buyerId === userId && !existingKeys.has(`listing:${ord.orderCode}:ORDER_PLACED`)) {
      synthesized.push({
        id: `act-ord-${ord.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: `ORDER_${ord.orderStatus.toUpperCase()}`,
        entityType: 'listing',
        entityId: ord.orderCode,
        details: `Order ${ord.orderCode} for "${ord.listingTitle}" (₹${ord.grandTotalINR.toLocaleString('en-IN')}) — ${ord.orderStatus.replace(/_/g, ' ')}.`,
        createdAt: ord.updatedAt || ord.createdAt,
      });
    }
    if (ord.sellerId === userId) {
      synthesized.push({
        id: `act-sord-${ord.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: `SALE_ORDER_${ord.orderStatus.toUpperCase()}`,
        entityType: 'listing',
        entityId: ord.orderCode,
        details: `Sale Order ${ord.orderCode} from ${ord.buyerCompany} for "${ord.listingTitle}" (₹${ord.grandTotalINR.toLocaleString('en-IN')}) — Payment: ${ord.paymentStatus}.`,
        createdAt: ord.updatedAt || ord.createdAt,
      });
    }
  }

  for (const auc of auctions) {
    if (auc.sellerId === userId) {
      synthesized.push({
        id: `act-auc-${auc.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: `AUCTION_LOT_${auc.status.toUpperCase()}`,
        entityType: 'auction',
        entityId: auc.auctionCode,
        details: `Auction Lot ${auc.auctionCode}: "${auc.title}" · Current Bid ₹${auc.currentBid.toLocaleString('en-IN')} (${auc.totalBids} bids).`,
        createdAt: auc.startDate,
      });
    }
  }

  for (const emd of emdRecords) {
    if (emd.userId === userId && !existingKeys.has(`emd:${emd.referenceNo}:AUCTION_EMD_REGISTERED`)) {
      synthesized.push({
        id: `act-emd-${emd.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: `EMD_${emd.status.toUpperCase()}`,
        entityType: 'emd',
        entityId: emd.referenceNo,
        details: `Pre-Bid EMD ₹${emd.amount.toLocaleString('en-IN')} (${emd.paymentMode}) for ${emd.auctionCode} — ${emd.status}.`,
        createdAt: emd.date,
      });
    }
  }

  for (const pay of payouts) {
    if (!existingKeys.has(`emd:${pay.payoutCode}:PAYOUT_REQUESTED`)) {
      synthesized.push({
        id: `act-pay-${pay.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: `PAYOUT_${pay.status.toUpperCase()}`,
        entityType: 'emd',
        entityId: pay.payoutCode,
        details: `Settlement Payout ${pay.payoutCode}: ₹${pay.amountINR.toLocaleString('en-IN')} to ${pay.bankName} (${pay.accountNumberMasked}) — ${pay.status}.`,
        createdAt: pay.settledAt || pay.requestedAt,
      });
    }
  }

  for (const ver of verifications) {
    if (ver.userId === userId) {
      synthesized.push({
        id: `act-ver-${ver.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: `KYC_${ver.status.toUpperCase()}`,
        entityType: 'user',
        entityId: ver.gstin,
        details: `Submitted KYC verification packet for ${ver.companyName} (${ver.status}).`,
        createdAt: ver.reviewedAt || ver.submittedAt,
      });
    }
  }

  for (const inv of invoices) {
    if (inv.userId === userId) {
      synthesized.push({
        id: `act-inv-${inv.id}`,
        actorId: userId,
        actorName: user.companyName,
        actorRole: user.role,
        action: `INVOICE_${inv.paymentStatus.toUpperCase()}`,
        entityType: 'emd',
        entityId: inv.invoiceNo,
        details: `${inv.description} · ₹${inv.totalAmountINR.toLocaleString('en-IN')} (${inv.paymentStatus}).`,
        createdAt: inv.verifiedAt || inv.createdAt,
      });
    }
  }

  const combined = [...directLogs, ...synthesized]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 120);

  res.json({ activity: combined });
});

authRouter.get('/sellers/:id', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const sellerId = String(req.params.id || '').trim();
  const user = await store.findUserById(sellerId);
  if (!user) {
    res.status(404).json({ message: 'Seller profile not found.' });
    return;
  }

  const viewer = req.authUser;
  const isOwnerOrAdmin =
    Boolean(viewer) && (isStaffRole(viewer!.role) || viewer!.sub === sellerId);

  const allListings = await store.listListings();
  const sellerListings = allListings
    .filter((l) => {
      if (l.sellerId !== sellerId || l.isDeleted) return false;
      if (!isOwnerOrAdmin) {
        if (l.status !== 'active') return false;
        if ((l.moderationStatus || 'approved') !== 'approved') return false;
        if (l.expiresAt && Date.parse(l.expiresAt) < Date.now()) return false;
      }
      return true;
    })
    .map((l) =>
      isOwnerOrAdmin
        ? l
        : {
            ...l,
            sellerPhone: l.showPhonePublicly === false ? '' : l.sellerPhone,
            sellerEmail: l.showEmailPublicly === false ? '' : l.sellerEmail,
          }
    );

  const profile: SellerPublicProfile = {
    id: user.id,
    name: user.name,
    companyName: user.companyName,
    city: user.city,
    state: user.state,
    country: user.country || 'India',
    isExporter: Boolean(user.isExporter),
    exportMarkets: user.exportMarkets || [],
    iecCode: user.iecCode || '',
    phone: isOwnerOrAdmin || user.showPhonePublicly !== false ? user.phone : '',
    email: isOwnerOrAdmin || user.showEmailPublicly !== false ? user.email : '',
    gstin: user.gstin,
    status: user.status,
    verificationStatus:
      user.verificationStatus || (user.status === 'verified' ? 'approved' : 'unverified'),
    isFeaturedProfile: Boolean(user.isFeaturedProfile),
    subscriptionPlanName: user.subscriptionPlanName || 'Free Seller Account',
    joinedDate: user.joinedDate,
    businessType: user.businessType || 'Verified Industrial Supplier',
    yearEstablished: user.yearEstablished || '2016',
    aboutCompany:
      user.aboutCompany ||
      `${user.companyName} offers industrial machinery, scrap lots, and surplus materials from ${user.city}, ${user.state}.`,
    categoriesHandled: user.categoriesHandled || [],
    showPhonePublicly: user.showPhonePublicly !== false,
    showEmailPublicly: user.showEmailPublicly !== false,
    allowWhatsappContact: user.allowWhatsappContact !== false,
  };

  res.json({ seller: profile, listings: sellerListings });
});

authRouter.get('/sellers', async (_req, res) => {
  const [users, allListings] = await Promise.all([store.listUsers(), store.listListings()]);
  const verifiedSellers = users
    .filter((u) => (u.role === 'seller' || u.role === 'both') && u.status === 'verified')
    .sort((a, b) => Number(Boolean(b.isFeaturedProfile)) - Number(Boolean(a.isFeaturedProfile)));

  const sellers = verifiedSellers.map((user) => {
    const activeCount = allListings.filter(
      (l) => l.sellerId === user.id && l.status === 'active'
    ).length;
    return {
      id: user.id,
      name: user.name,
      companyName: user.companyName,
      city: user.city,
      state: user.state,
      country: user.country || 'India',
      isExporter: Boolean(user.isExporter),
      exportMarkets: user.exportMarkets || [],
      iecCode: user.iecCode || '',
      gstin: user.gstin ? `${user.gstin.slice(0, 4)}••••${user.gstin.slice(-3)}` : '',
      status: user.status,
      role: user.role,
      isFeaturedProfile: Boolean(user.isFeaturedProfile),
      subscriptionPlanName: user.subscriptionPlanName || 'Free Seller Account',
      joinedDate: user.joinedDate,
      businessType: user.businessType || 'Verified Industrial Supplier',
      yearEstablished: user.yearEstablished || '2016',
      aboutCompany:
        user.aboutCompany ||
        `${user.companyName} offers industrial machinery, scrap lots, and surplus materials from ${user.city}, ${user.state}.`,
      categoriesHandled: user.categoriesHandled || [],
      activeListingsCount: activeCount,
    };
  });

  res.json({ sellers });
});

// ---------- DB-BACKED WISHLIST (SAVED PRODUCTS) ----------
authRouter.get('/wishlist', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const wishlist = await store.getUserWishlist(req.authUser.sub);
  res.json({ wishlist });
});

authRouter.post('/wishlist/toggle', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const listingId = String(req.body?.listingId || '').trim();
  if (!listingId) {
    res.status(400).json({ message: 'listingId is required.' });
    return;
  }
  const current = await store.getUserWishlist(req.authUser.sub);
  if (!current.includes(listingId)) {
    const listing = await store.findListingById(listingId);
    if (!listing || listing.isDeleted) {
      res.status(404).json({ message: 'Product listing not found.' });
      return;
    }
  }
  const wishlist = await store.toggleUserWishlist(req.authUser.sub, listingId);
  res.json({ wishlist });
});

authRouter.put('/wishlist/sync', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const incoming = Array.isArray(req.body?.listingIds)
    ? req.body.listingIds.map((id: unknown) => String(id).trim()).filter(Boolean)
    : [];
  const existing = await store.getUserWishlist(req.authUser.sub);
  const merged = Array.from(new Set([...existing, ...incoming]));
  const wishlist = await store.setUserWishlist(req.authUser.sub, merged);
  res.json({ wishlist });
});
