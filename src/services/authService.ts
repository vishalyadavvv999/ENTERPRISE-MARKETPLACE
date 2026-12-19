import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile as firebaseUpdateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type { ActivityLog, AuthResponse, MarketplaceListing, SellerPublicProfile, User, UserRole } from '../types';
import {
  clampStr,
  closeUserActiveSessions,
  createSessionRecord,
  dispatchValidatedNotification,
  ensureUserDocsInFirestore,
  type EnsureUserProfileInput,
  hydrateUserFromFirestore,
  logActivityToFirestore,
  makeRecordId,
  requireCurrentFirebaseUser,
  seedMarketplaceDefaultsIfNeeded,
  stripUndefined,
  syncPublicSellerProfile,
  toSafeId,
} from './firestoreCore';
import { buildValidatedNotificationRecord } from '../utils/notificationUtils';
import { ROLE_LABELS, isStaffRole, normalizeSelfSelectableRole } from '../utils/rbac';
import {
  firstNonEmptyString,
  runInAuthFlow,
  waitForActiveAuthFlow,
} from '../utils/authSyncCoordinator';

export interface LoginPayload {
  email: string;
  password: string;
  role?: UserRole;
}

export interface RegisterPayload {
  name: string;
  email: string;
  phone: string;
  companyName: string;
  gstin: string;
  pan: string;
  city: string;
  state: string;
  country?: string;
  isExporter?: boolean;
  exportMarkets?: string[];
  iecCode?: string;
  role: 'buyer' | 'seller' | 'both';
  password: string;
  businessType?: string;
}

export interface VerifiedSellerSummary {
  id: string;
  name: string;
  companyName: string;
  city: string;
  state: string;
  country?: string;
  isExporter?: boolean;
  exportMarkets?: string[];
  iecCode?: string;
  gstin: string;
  status: string;
  role: UserRole;
  isFeaturedProfile?: boolean;
  subscriptionPlanName?: string;
  joinedDate: string;
  businessType: string;
  yearEstablished: string;
  aboutCompany: string;
  categoriesHandled: string[];
  activeListingsCount: number;
}

function mapFirebaseAuthError(err: unknown): Error {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: string }).code) : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new Error('Invalid email address or password. Please verify your credentials or reset your password.');
    case 'auth/email-already-in-use':
      return new Error('An account with this email address is already registered. Please sign in instead.');
    case 'auth/weak-password':
      return new Error('Password is too weak. Please enter at least 6 characters.');
    case 'auth/invalid-email':
      return new Error('Please enter a valid corporate email address.');
    case 'auth/too-many-requests':
      return new Error('Too many failed attempts. Please wait a few minutes or reset your password.');
    case 'auth/user-disabled':
      return new Error('This Firebase account has been disabled by the administrator.');
    case 'auth/popup-blocked':
      return new Error('Popup was blocked by your browser. Please allow popups for Google Sign-In.');
    default:
      return err instanceof Error ? err : new Error('Authentication failed. Please try again.');
  }
}

export const authService = {
  async login(payload: LoginPayload): Promise<AuthResponse> {
    const cleanEmail = payload.email.trim().toLowerCase();
    const fallbackRole = payload.role ? normalizeSelfSelectableRole(payload.role) : undefined;

    const { fbUser, user } = await runInAuthFlow(async () => {
      let credential;
      try {
        credential = await signInWithEmailAndPassword(auth, cleanEmail, payload.password);
      } catch (err) {
        throw mapFirebaseAuthError(err);
      }

      const signedInUser = credential.user;
      // Role is used strictly if users/{uid} does not exist yet; existing roles are never overwritten.
      const ensured = await ensureUserDocsInFirestore(
        signedInUser,
        fallbackRole ? { role: fallbackRole } : undefined,
        { insideAuthFlow: true }
      );
      return { fbUser: signedInUser, user: ensured };
    });

    if (user.status === 'suspended') {
      await firebaseSignOut(auth);
      throw new Error('This business account is currently suspended. Contact platform administration.');
    }

    const token = await fbUser.getIdToken(true);
    await createSessionRecord(user);
    await logActivityToFirestore({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      userId: user.id,
      userRole: user.role,
      companyName: user.companyName,
      activityType: 'LOGIN_SUCCESS',
      recordId: user.id,
      status: 'success',
      action: 'LOGIN_SUCCESS',
      entityType: 'user',
      entityId: user.id,
      details: `${user.name} (${ROLE_LABELS[user.role] || user.role}) signed in via Firebase Email/Password.`,
    });

    if (isStaffRole(user.role)) {
      await seedMarketplaceDefaultsIfNeeded().catch(() => {});
    }

    return {
      token,
      user,
      expiresAt: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
    };
  },

  async register(payload: RegisterPayload): Promise<AuthResponse> {
    const cleanEmail = payload.email.trim().toLowerCase();
    const safeRole = normalizeSelfSelectableRole(payload.role);

    const { fbUser, user } = await runInAuthFlow(async () => {
      let credential;
      try {
        credential = await createUserWithEmailAndPassword(auth, cleanEmail, payload.password);
      } catch (err) {
        throw mapFirebaseAuthError(err);
      }

      const createdFbUser = credential.user;
      await firebaseUpdateProfile(createdFbUser, { displayName: payload.name.trim() }).catch(
        () => {}
      );
      void sendEmailVerification(createdFbUser).catch(() => {});

      const ensured = await ensureUserDocsInFirestore(
        createdFbUser,
        {
          name: payload.name,
          email: cleanEmail,
          phone: payload.phone,
          companyName: payload.companyName,
          gstin: payload.gstin,
          pan: payload.pan,
          city: payload.city,
          state: payload.state,
          country: payload.country,
          isExporter: payload.isExporter,
          iecCode: payload.iecCode,
          exportMarkets: payload.exportMarkets,
          role: safeRole,
          businessType: payload.businessType,
        },
        { insideAuthFlow: true }
      );
      return { fbUser: createdFbUser, user: ensured };
    });

    const token = await fbUser.getIdToken();
    await createSessionRecord(user);
    await logActivityToFirestore({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      userId: user.id,
      userRole: user.role,
      companyName: user.companyName,
      activityType: 'USER_REGISTERED',
      recordId: user.id,
      status: 'success',
      action: 'USER_REGISTERED',
      entityType: 'user',
      entityId: user.id,
      details: `New ${ROLE_LABELS[user.role] || user.role} account registered: ${user.companyName}${
        user.city || user.state ? ` (${[user.city, user.state].filter(Boolean).join(', ')})` : ''
      }.`,
    });

    await dispatchValidatedNotification(
      buildValidatedNotificationRecord({
        id: makeRecordId('notif-reg'),
        userId: user.id,
        senderUid: user.id,
        eventType: 'welcome',
        title: 'Welcome to GLOBAL E-MARKETPLACE',
        message: `Your ${user.role === 'both' ? 'Buyer + Seller' : user.role} account for ${user.companyName} is active. Complete corporate KYC in your dashboard to earn the Verified Business badge.`,
        timestamp: new Date().toISOString(),
        type: 'system',
        targetRoute: `/dashboard/${user.role}`,
        entityType: 'user',
        entityId: user.id,
      })
    );

    return {
      token,
      user,
      expiresAt: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
    };
  },

  async loginWithGoogle(
    preferredRole: 'buyer' | 'seller' | 'both' = 'buyer',
    optionalProfile?: Partial<EnsureUserProfileInput>
  ): Promise<AuthResponse> {
    const safeRole = normalizeSelfSelectableRole(preferredRole);

    let createdNewAccount = false;
    const { fbUser, user } = await runInAuthFlow(async () => {
      let credential;
      try {
        credential = await signInWithPopup(auth, googleProvider);
      } catch (err) {
        throw mapFirebaseAuthError(err);
      }

      const signedInUser = credential.user;
      const ensured = await ensureUserDocsInFirestore(
        signedInUser,
        {
          ...optionalProfile,
          role: safeRole,
        },
        {
          insideAuthFlow: true,
          onCreated: () => {
            createdNewAccount = true;
          },
        }
      );
      return { fbUser: signedInUser, user: ensured };
    });

    if (user.status === 'suspended') {
      await firebaseSignOut(auth);
      throw new Error('This business account is currently suspended. Contact platform administration.');
    }

    const token = await fbUser.getIdToken(true);
    await createSessionRecord(user);
    const roleLabel = ROLE_LABELS[user.role] || user.role;
    const authEventType = createdNewAccount ? 'USER_REGISTERED' : 'LOGIN_SUCCESS';
    await logActivityToFirestore({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      userId: user.id,
      userRole: user.role,
      companyName: user.companyName,
      activityType: authEventType,
      recordId: user.id,
      status: 'success',
      action: authEventType,
      entityType: 'user',
      entityId: user.id,
      details: createdNewAccount
        ? `New ${roleLabel} account registered via Google Authentication: ${user.companyName}.`
        : `${user.name} (${roleLabel}) signed in via Google Authentication.`,
    });

    if (isStaffRole(user.role)) {
      await seedMarketplaceDefaultsIfNeeded().catch(() => {});
    }

    return {
      token,
      user,
      expiresAt: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
    };
  },

  async forgotPassword(email: string): Promise<{ ok: boolean; message: string }> {
    const cleanEmail = email.trim().toLowerCase();
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return {
        ok: true,
        message: `Password reset email sent to ${cleanEmail}. Check your inbox and spam folder to set a new password.`,
      };
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },

  async getCurrentSession(): Promise<User | null> {
    try {
      if (typeof auth.authStateReady === 'function') {
        await auth.authStateReady();
      }
      await waitForActiveAuthFlow();
      const fbUser = auth.currentUser;
      if (!fbUser) return null;
      const hydrated = await hydrateUserFromFirestore(fbUser.uid, fbUser);
      if (hydrated?.status === 'suspended') {
        await firebaseSignOut(auth);
        return null;
      }
      if (hydrated && isStaffRole(hydrated.role)) {
        await seedMarketplaceDefaultsIfNeeded().catch(() => {});
      }
      return hydrated;
    } catch {
      return null;
    }
  },

  async updateProfile(updates: Partial<User>): Promise<User> {
    const fbUser = requireCurrentFirebaseUser();
    const uid = fbUser.uid;
    const userRef = doc(db, 'users', uid);
    const privateRef = doc(db, 'users', uid, 'private', 'contact');

    const existingUserSnap = await getDoc(userRef).catch(() => null);
    if (existingUserSnap && !existingUserSnap.exists()) {
      await ensureUserDocsInFirestore(fbUser, updates);
    }

    const nextDisplayName = firstNonEmptyString(updates.name).slice(0, 120);
    const nextCompanyName = firstNonEmptyString(updates.companyName).slice(0, 160);

    const profileUpdates = stripUndefined({
      displayName: nextDisplayName || undefined,
      companyName: nextCompanyName || undefined,
      city: updates.city !== undefined ? clampStr(updates.city, 80) : undefined,
      state: updates.state !== undefined ? clampStr(updates.state, 80) : undefined,
      country: updates.country !== undefined ? clampStr(updates.country, 80) : undefined,
      businessType: updates.businessType !== undefined ? clampStr(updates.businessType, 160) : undefined,
      yearEstablished: updates.yearEstablished !== undefined ? clampStr(updates.yearEstablished, 10) : undefined,
      aboutCompany: updates.aboutCompany !== undefined ? clampStr(updates.aboutCompany, 1500) : undefined,
      categoriesHandled: Array.isArray(updates.categoriesHandled)
        ? updates.categoriesHandled.slice(0, 30)
        : undefined,
      isExporter: typeof updates.isExporter === 'boolean' ? updates.isExporter : undefined,
      iecCode: updates.iecCode !== undefined ? clampStr(updates.iecCode, 32).toUpperCase() : undefined,
      exportMarkets: Array.isArray(updates.exportMarkets)
        ? updates.exportMarkets.slice(0, 30)
        : undefined,
      updatedAt: serverTimestamp(),
    });

    if (Object.keys(profileUpdates).length > 1) {
      try {
        await setDoc(userRef, profileUpdates, { merge: true });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      }
    }

    const privateUpdates = stripUndefined({
      phone: updates.phone !== undefined ? clampStr(updates.phone, 32) : undefined,
      gstin: updates.gstin !== undefined ? clampStr(updates.gstin, 20).toUpperCase() : undefined,
      pan: updates.pan !== undefined ? clampStr(updates.pan, 16).toUpperCase() : undefined,
      updatedAt: serverTimestamp(),
    });
    if (Object.keys(privateUpdates).length > 1) {
      const privateSnap = await getDoc(privateRef).catch(() => null);
      const createRequiredFields =
        privateSnap && !privateSnap.exists()
          ? {
              uid,
              email: firstNonEmptyString(
                fbUser.email,
                updates.email,
                `${uid}@users.globaleauctions.in`
              )
                .slice(0, 160)
                .toLowerCase(),
            }
          : {};
      try {
        await setDoc(privateRef, { ...createRequiredFields, ...privateUpdates }, { merge: true });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/contact`);
      }
    }

    const updated = await hydrateUserFromFirestore(uid, fbUser);
    if (!updated) throw new Error('Unable to reload updated user profile.');
    if (
      (updated.role === 'seller' || updated.role === 'both') &&
      (updated.status === 'pending' || isStaffRole(updated.role))
    ) {
      await syncPublicSellerProfile(updated).catch(() => {});
    }
    return updated;
  },

  async updateBankAccount(payload: {
    accountHolderName: string;
    bankName: string;
    accountNumber?: string;
    ifscCode: string;
    branchName?: string;
    accountType: 'current' | 'savings';
    upiId?: string;
  }): Promise<User> {
    const fbUser = requireCurrentFirebaseUser();
    const uid = fbUser.uid;
    const userRef = doc(db, 'users', uid);
    const privateRef = doc(db, 'users', uid, 'private', 'contact');

    const [existingUserSnap, existingPrivateSnap] = await Promise.all([
      getDoc(userRef).catch(() => null),
      getDoc(privateRef).catch(() => null),
    ]);
    if (existingUserSnap && !existingUserSnap.exists()) {
      await ensureUserDocsInFirestore(fbUser);
    }

    const digits = String(payload.accountNumber || '').replace(/\D/g, '');
    const masked = digits.length >= 4 ? `XXXXXX${digits.slice(-4)}` : 'XXXXXX';
    const bankAccount = stripUndefined({
      accountHolderName: clampStr(payload.accountHolderName, 120),
      bankName: clampStr(payload.bankName, 120),
      accountNumberMasked: masked,
      ifscCode: clampStr(payload.ifscCode, 20).toUpperCase(),
      branchName: clampStr(payload.branchName, 120) || undefined,
      accountType: payload.accountType,
      upiId: clampStr(payload.upiId, 100) || undefined,
      updatedAt: new Date().toISOString(),
    });

    const createRequiredFields =
      existingPrivateSnap && !existingPrivateSnap.exists()
        ? {
            uid,
            email: firstNonEmptyString(fbUser.email, `${uid}@users.globaleauctions.in`)
              .slice(0, 160)
              .toLowerCase(),
          }
        : {};

    try {
      await setDoc(
        privateRef,
        { ...createRequiredFields, bankAccount, updatedAt: serverTimestamp() },
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/contact`);
    }

    const updated = await hydrateUserFromFirestore(uid, fbUser);
    if (!updated) throw new Error('Unable to load user profile after bank update.');
    return updated;
  },

  async getMyActivity(): Promise<ActivityLog[]> {
    const fbUser = requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(
        query(collection(db, 'activityLogs'), where('actorId', '==', fbUser.uid), limit(100))
      );
      return snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as ActivityLog),
            id: d.id,
            createdAt: String(data.createdAt || data.timestamp || ''),
          };
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'activityLogs');
    }
  },

  async getSellerPublicProfile(
    sellerId: string
  ): Promise<{ seller: SellerPublicProfile; listings: MarketplaceListing[] }> {
    const cleanId = toSafeId(sellerId, 'seller');
    const [sellerSnap, listingsSnap] = await Promise.all([
      getDoc(doc(db, 'publicSellers', cleanId)),
      getDocs(
        query(
          collection(db, 'listings'),
          where('sellerId', '==', cleanId),
          where('isDeleted', '==', false),
          where('status', '==', 'active'),
          where('moderationStatus', '==', 'approved'),
          limit(50)
        )
      ),
    ]);

    const sellerListings = listingsSnap.docs.map((d) => d.data() as MarketplaceListing);

    if (sellerSnap.exists()) {
      const s = sellerSnap.data();
      const firstListing = sellerListings[0];
      return {
        seller: {
          id: cleanId,
          name: clampStr(s.name, 120, 'Verified Seller'),
          companyName: clampStr(s.companyName, 160, 'Verified Enterprise'),
          city: clampStr(s.city, 80, ''),
          state: clampStr(s.state, 80, ''),
          country: clampStr(s.country, 80, 'India'),
          isExporter: Boolean(s.isExporter),
          exportMarkets: Array.isArray(s.exportMarkets) ? (s.exportMarkets as string[]) : [],
          gstin: '',
          phone: firstListing?.showPhonePublicly !== false ? firstListing?.sellerPhone || '' : '',
          email: firstListing?.showEmailPublicly !== false ? firstListing?.sellerEmail || '' : '',
          status: (s.status as SellerPublicProfile['status']) || 'verified',
          isFeaturedProfile: Boolean(s.isFeaturedProfile),
          subscriptionPlanName: clampStr(s.subscriptionPlanName, 120, 'Free Marketplace Plan'),
          joinedDate: clampStr(s.joinedDate, 32, ''),
          businessType: clampStr(s.businessType, 160, 'Industrial Supplier'),
          yearEstablished: clampStr(s.yearEstablished, 10, ''),
          aboutCompany: clampStr(s.aboutCompany, 1500, ''),
          categoriesHandled: Array.isArray(s.categoriesHandled)
            ? (s.categoriesHandled as string[])
            : [],
        },
        listings: sellerListings,
      };
    }

    if (sellerListings.length > 0) {
      const sample = sellerListings[0];
      return {
        seller: {
          id: cleanId,
          name: sample.sellerName,
          companyName: sample.sellerCompany,
          city: sample.sellerCity || sample.city,
          state: sample.state,
          country: sample.country || 'India',
          gstin: '',
          phone: sample.showPhonePublicly !== false ? sample.sellerPhone : '',
          email: sample.showEmailPublicly !== false ? sample.sellerEmail : '',
          status: sample.sellerVerified ? 'verified' : 'pending',
          joinedDate: sample.createdAt.slice(0, 10),
          businessType: sample.supplierType || 'Verified Industrial Supplier',
          yearEstablished: '',
          aboutCompany: `${sample.sellerCompany} supplying verified industrial assets on GLOBAL E-MARKETPLACE.`,
          categoriesHandled: [sample.categoryName],
        },
        listings: sellerListings,
      };
    }

    throw new Error('Seller profile not found.');
  },

  async listVerifiedSellers(): Promise<VerifiedSellerSummary[]> {
    try {
      const snap = await getDocs(
        query(collection(db, 'publicSellers'), where('status', '==', 'verified'), limit(60))
      );
      return snap.docs.map((d) => {
        const s = d.data();
        return {
          id: String(s.sellerId || d.id),
          name: clampStr(s.name, 120, 'Verified Supplier'),
          companyName: clampStr(s.companyName, 160, 'Enterprise'),
          city: clampStr(s.city, 80, ''),
          state: clampStr(s.state, 80, ''),
          country: clampStr(s.country, 80, 'India'),
          isExporter: Boolean(s.isExporter),
          exportMarkets: Array.isArray(s.exportMarkets) ? (s.exportMarkets as string[]) : [],
          gstin: '',
          status: clampStr(s.status, 32, 'verified'),
          role: (s.role as UserRole) || 'seller',
          isFeaturedProfile: Boolean(s.isFeaturedProfile),
          subscriptionPlanName: clampStr(s.subscriptionPlanName, 120, 'Free Marketplace Plan'),
          joinedDate: clampStr(s.joinedDate, 32, ''),
          businessType: clampStr(s.businessType, 160, 'Industrial Supplier'),
          yearEstablished: clampStr(s.yearEstablished, 10, ''),
          aboutCompany: clampStr(s.aboutCompany, 1500, ''),
          categoriesHandled: Array.isArray(s.categoriesHandled)
            ? (s.categoriesHandled as string[])
            : [],
          activeListingsCount: 0,
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'publicSellers');
    }
  },

  async getWishlist(): Promise<string[]> {
    const fbUser = auth.currentUser;
    if (!fbUser) return [];
    const snap = await getDocs(query(collection(db, 'users', fbUser.uid, 'wishlist'), limit(100)));
    return snap.docs.map((d) => String(d.data()?.listingId || d.id)).filter(Boolean);
  },

  async addToWishlist(listingId: string): Promise<string[]> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(listingId, 'lst');
    const ref = doc(db, 'users', fbUser.uid, 'wishlist', safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: fbUser.uid,
        listingId: safeId,
        title: 'Saved Industrial Product',
        savedAt: serverTimestamp(),
      });
    }
    return this.getWishlist();
  },

  async toggleWishlist(listingId: string): Promise<string[]> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(listingId, 'lst');
    const ref = doc(db, 'users', fbUser.uid, 'wishlist', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        uid: fbUser.uid,
        listingId: safeId,
        title: 'Saved Industrial Product',
        savedAt: serverTimestamp(),
      });
    }
    return this.getWishlist();
  },

  async syncWishlist(listingIds: string[]): Promise<string[]> {
    const fbUser = requireCurrentFirebaseUser();
    const current = await this.getWishlist();
    const set = new Set(current);
    for (const rawId of listingIds.slice(0, 50)) {
      const safeId = toSafeId(rawId, 'lst');
      if (!set.has(safeId)) {
        await setDoc(doc(db, 'users', fbUser.uid, 'wishlist', safeId), {
          uid: fbUser.uid,
          listingId: safeId,
          title: 'Saved Industrial Product',
          savedAt: serverTimestamp(),
        });
      }
    }
    return this.getWishlist();
  },

  async logout(
    actor?: { name?: string; role?: UserRole; companyName?: string } | null
  ): Promise<void> {
    const fbUser = auth.currentUser;
    if (fbUser) {
      const actorRole: UserRole = actor?.role || 'buyer';
      const actorName = firstNonEmptyString(actor?.name, fbUser.displayName, fbUser.email, 'User');
      await logActivityToFirestore({
        actorId: fbUser.uid,
        actorName,
        actorRole,
        userId: fbUser.uid,
        userRole: actorRole,
        companyName: firstNonEmptyString(actor?.companyName) || undefined,
        activityType: 'LOGOUT',
        recordId: fbUser.uid,
        status: 'success',
        action: 'LOGOUT',
        entityType: 'user',
        entityId: fbUser.uid,
        details: `${actorName} (${ROLE_LABELS[actorRole] || actorRole}) signed out cleanly.`,
      }).catch(() => {});
      await closeUserActiveSessions(fbUser.uid).catch(() => {});
    }
    await firebaseSignOut(auth);
  },
};
