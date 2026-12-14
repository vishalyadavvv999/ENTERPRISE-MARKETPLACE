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
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { INDUSTRIAL_CATEGORIES } from '../data/categories';
import type {
  AccountStatus,
  ActivityLog,
  AdminBidEntry,
  AuctionLead,
  AuctionLot,
  BusinessInquiry,
  CatalogueImport,
  Category,
  EmdRecord,
  ListingReport,
  LogisticsRequest,
  MarketplaceListing,
  MonetizationSettings,
  NotificationItem,
  ProductInquiry,
  PurchaseRequirement,
  Quotation,
  RevenueTransaction,
  SiteConfig,
  User,
  UserRole,
  UserSession,
  VerificationRequest,
} from '../types';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_MONETIZATION_DOC,
  DEFAULT_SITE_CONFIG_DOC,
  clampStr,
  combineFirestoreUser,
  hydrateUserFromFirestore,
  logActivityToFirestore,
  makeRecordId,
  requireCurrentFirebaseUser,
  stripUndefined,
  syncPublicSellerProfile,
  toIsoString,
  toSafeId,
} from './firestoreCore';
import { ecosystemService } from './ecosystemService';
import { pickAllowedListingFields } from './listingService';
import { ROLE_DEFAULT_PERMISSIONS, isStaffRole } from '../utils/rbac';

export interface AdminOverviewStats {
  totalUsers: number;
  buyersCount: number;
  buyersOnlyCount?: number;
  sellersCount: number;
  sellersOnlyCount?: number;
  bothCount?: number;
  currentlyActiveUsers?: number;
  todaysLogins?: number;
  newRegistrationsToday?: number;
  suspendedUsersCount?: number;
  verifiedBusinesses: number;
  activeListings: number;
  pendingListingApprovals?: number;
  rejectedListingsCount?: number;
  totalListings: number;
  totalInquiries: number;
  productInquiriesCount?: number;
  businessInquiriesCount?: number;
  buyingRequirementsCount?: number;
  openRequirementsCount?: number;
  reportedListingsOpen?: number;
  reportedListingsTotal?: number;
  totalQuotations: number;
  upcomingAuctions: number;
  liveAuctions: number;
  completedAuctions: number;
  pendingApprovalAuctions?: number;
  pendingCatalogueApprovals?: number;
  auctionLeadsTotal: number;
  auctionLeadsNew: number;
  pendingVerifications: number;
  logisticsPending: number;
  premiumMembers: number;
  emdPendingCount?: number;
  emdVerifiedCount?: number;
  emdRefundedCount?: number;
  emdTotalVerifiedINR?: number;
  verifiedRevenueINR?: number;
  pendingSettlementINR?: number;
}

export interface AdminTrendPoint {
  date: string;
  label: string;
  count: number;
}

export interface AdminOverviewResponse {
  stats: AdminOverviewStats;
  activeSessionUserIds?: string[];
  categoryDistribution: { category: string; count: number }[];
  recentRegistrations?: User[];
  recentActivity?: ActivityLog[];
  registrationTrends?: AdminTrendPoint[];
  listingTrends?: AdminTrendPoint[];
  settings?: MonetizationSettings;
  siteConfig?: SiteConfig;
}

export interface AdminEnrichedUser extends User {
  productsPosted?: number;
  enquiriesSent?: number;
  enquiriesReceived?: number;
  businessActivityCount?: number;
  isCurrentlyActive?: boolean;
  activeSessionsCount?: number;
}

export interface AdminUserDetailProfile {
  user: AdminEnrichedUser;
  listings: MarketplaceListing[];
  sentInquiries: ProductInquiry[];
  receivedInquiries: ProductInquiry[];
  requirements: PurchaseRequirement[];
  quotations: Quotation[];
  verifications: VerificationRequest[];
  sessions: UserSession[];
  activityLogs: ActivityLog[];
}

export interface AdminMarketplaceOverview {
  listings: MarketplaceListing[];
  categories: Category[];
  requirements: PurchaseRequirement[];
  productInquiries: ProductInquiry[];
  businessInquiries: BusinessInquiry[];
  quotations: Quotation[];
  reports: ListingReport[];
}

export interface ActivityLogFilterParams {
  limit?: number;
  userId?: string;
  company?: string;
  activityType?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
}

export interface RecycleBinBundle {
  catalogues: CatalogueImport[];
  auctions: AuctionLot[];
  listings: MarketplaceListing[];
}

const ALLOWED_CATEGORY_FIELDS = new Set<string>([
  'id',
  'slug',
  'name',
  'primaryGroup',
  'shortDesc',
  'hsnChapter',
  'lotCount',
  'motif',
  'listingType',
  'imageUrl',
  'featuredSubcategories',
]);

function sanitizeCategoryDoc(cat: Partial<Category> & { id: string }): Category {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(cat)) {
    if (ALLOWED_CATEGORY_FIELDS.has(k) && v !== undefined) {
      out[k] = v;
    }
  }
  return stripUndefined(out) as unknown as Category;
}

function normalizeActivityLog(raw: Record<string, unknown>): ActivityLog {
  const ts = toIsoString(raw.createdAt || raw.timestamp);
  return {
    ...(raw as unknown as ActivityLog),
    entityId: String(raw.entityId || raw.recordId || ''),
    createdAt: ts,
  };
}

function build7DayTrend(dates: string[]): AdminTrendPoint[] {
  const result: AdminTrendPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400 * 1000);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    const count = dates.filter((dt) => dt.startsWith(iso)).length;
    result.push({ date: iso, label, count });
  }
  return result;
}

export const adminService = {
  async getSettings(): Promise<MonetizationSettings> {
    try {
      const snap = await getDoc(doc(db, 'siteConfig', 'settings'));
      if (!snap.exists()) return { ...DEFAULT_MONETIZATION_DOC };
      return { ...DEFAULT_MONETIZATION_DOC, ...(snap.data() as Partial<MonetizationSettings>) };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'siteConfig/settings');
    }
  },

  async updateSettings(updates: Partial<MonetizationSettings>): Promise<MonetizationSettings> {
    const fbUser = requireCurrentFirebaseUser();
    const current = await this.getSettings();
    const next: MonetizationSettings = stripUndefined({
      ...current,
      ...updates,
      // Keep payment/bidding modules disabled when freeLaunchPhase is enabled
      financialModulesEnabled:
        updates.freeLaunchPhase === false ? Boolean(updates.financialModulesEnabled) : false,
    });
    try {
      await setDoc(doc(db, 'siteConfig', 'settings'), next);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'siteConfig/settings');
    }
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || 'Admin',
      actorRole: actor?.role || 'admin',
      activityType: 'SETTINGS_UPDATED',
      recordId: 'settings',
      status: 'success',
      action: 'SETTINGS_UPDATED',
      entityType: 'settings',
      entityId: 'settings',
      details: 'Updated marketplace banner & launch settings.',
    });
    return next;
  },

  async getSiteConfig(): Promise<SiteConfig> {
    try {
      const snap = await getDoc(doc(db, 'siteConfig', 'main'));
      if (!snap.exists()) return { ...DEFAULT_SITE_CONFIG_DOC };
      return { ...DEFAULT_SITE_CONFIG_DOC, ...(snap.data() as Partial<SiteConfig>) };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'siteConfig/main');
    }
  },

  async updateSiteConfig(updates: Partial<SiteConfig>): Promise<SiteConfig> {
    const fbUser = requireCurrentFirebaseUser();
    const current = await this.getSiteConfig();
    const next: SiteConfig = stripUndefined({
      ...current,
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    try {
      await setDoc(doc(db, 'siteConfig', 'main'), next);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'siteConfig/main');
    }
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || 'Admin',
      actorRole: actor?.role || 'admin',
      activityType: 'SITE_CONFIG_UPDATED',
      recordId: 'main',
      status: 'success',
      action: 'SITE_CONFIG_UPDATED',
      entityType: 'settings',
      entityId: 'main',
      details: `Updated website configuration (${next.siteTitle}).`,
    });
    return next;
  },

  async listUsers(): Promise<AdminEnrichedUser[]> {
    requireCurrentFirebaseUser();
    try {
      const [usersSnap, adminsSnap, listingsSnap, prodInqSnap, sessionsSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(250))),
        getDocs(query(collection(db, 'admins'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'listings'), limit(300))),
        getDocs(query(collection(db, 'productInquiries'), limit(300))),
        getDocs(query(collection(db, 'sessions'), limit(250))),
      ]);

      const adminMap = new Map<string, Record<string, unknown>>();
      adminsSnap?.docs.forEach((d) => adminMap.set(d.id, d.data()));

      const listings = listingsSnap.docs
        .map((d) => d.data() as MarketplaceListing)
        .filter((l) => !l.isDeleted);
      const inquiries = prodInqSnap.docs.map((d) => d.data() as ProductInquiry);
      const sessions = sessionsSnap.docs.map((d) => d.data() as UserSession);

      // Hydrate PII private subcollections for staff panel visibility
      const enriched = await Promise.all(
        usersSnap.docs.map(async (uDoc) => {
          const uid = uDoc.id;
          const privateSnap = await getDoc(doc(db, 'users', uid, 'private', 'contact')).catch(
            () => null
          );
          const base = combineFirestoreUser(
            uid,
            uDoc.data(),
            privateSnap?.exists() ? privateSnap.data() : undefined,
            adminMap.get(uid)
          );
          const productsPosted = listings.filter((l) => l.sellerId === uid).length;
          const enquiriesSent = inquiries.filter((i) => i.buyerId === uid).length;
          const enquiriesReceived = inquiries.filter((i) => i.sellerId === uid).length;
          const activeSessionsCount = sessions.filter(
            (s) => s.userId === uid && s.status === 'active'
          ).length;
          return {
            ...base,
            productsPosted,
            enquiriesSent,
            enquiriesReceived,
            businessActivityCount: productsPosted + enquiriesSent + enquiriesReceived,
            isCurrentlyActive: activeSessionsCount > 0,
            activeSessionsCount,
          } as AdminEnrichedUser;
        })
      );

      return enriched.sort((a, b) => Date.parse(b.joinedDate) - Date.parse(a.joinedDate));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  },

  async getOverview(): Promise<AdminOverviewResponse> {
    requireCurrentFirebaseUser();
    try {
      const [
        users,
        listingsSnap,
        catsSnap,
        reqSnap,
        prodInqSnap,
        bizInqSnap,
        quoteSnap,
        aucSnap,
        catLogSnap,
        leadSnap,
        verSnap,
        logiSnap,
        emdSnap,
        revSnap,
        repSnap,
        sessSnap,
        actSnap,
        settings,
        siteConfig,
      ] = await Promise.all([
        this.listUsers(),
        getDocs(query(collection(db, 'listings'), limit(300))),
        getDocs(query(collection(db, 'categories'), limit(80))),
        getDocs(query(collection(db, 'requirements'), limit(200))),
        getDocs(query(collection(db, 'productInquiries'), limit(300))),
        getDocs(query(collection(db, 'businessInquiries'), limit(200))),
        getDocs(query(collection(db, 'quotations'), limit(200))),
        getDocs(query(collection(db, 'auctions'), limit(200))),
        getDocs(query(collection(db, 'catalogues'), limit(150))),
        getDocs(query(collection(db, 'auctionLeads'), limit(200))),
        getDocs(query(collection(db, 'verifications'), limit(200))),
        getDocs(query(collection(db, 'logisticsRequests'), limit(200))),
        getDocs(query(collection(db, 'emdRecords'), limit(200))),
        getDocs(query(collection(db, 'revenueTransactions'), limit(200))),
        getDocs(query(collection(db, 'listingReports'), limit(150))),
        getDocs(query(collection(db, 'sessions'), limit(250))),
        getDocs(query(collection(db, 'activityLogs'), limit(100))),
        this.getSettings(),
        this.getSiteConfig(),
      ]);

      const todayPrefix = new Date().toISOString().slice(0, 10);
      const listings = listingsSnap.docs
        .map((d) => d.data() as MarketplaceListing)
        .filter((l) => !l.isDeleted);
      const categories = catsSnap.docs.map((d) => d.data() as Category);
      const prodInqs = prodInqSnap.docs.map((d) => d.data() as ProductInquiry);
      const bizInqs = bizInqSnap.docs.map((d) => d.data() as BusinessInquiry);
      const reqs = reqSnap.docs.map((d) => d.data() as PurchaseRequirement);
      const quotes = quoteSnap.docs.map((d) => d.data() as Quotation);
      const auctions = aucSnap.docs.map((d) => d.data() as AuctionLot).filter((a) => !a.isDeleted);
      const catalogues = catLogSnap.docs
        .map((d) => d.data() as CatalogueImport)
        .filter((c) => !c.isDeleted);
      const leads = leadSnap.docs.map((d) => d.data() as AuctionLead);
      const vers = verSnap.docs.map((d) => d.data() as VerificationRequest);
      const logis = logiSnap.docs.map((d) => d.data() as LogisticsRequest);
      const emds = emdSnap.docs.map((d) => d.data() as EmdRecord);
      const revTxs = revSnap.docs.map((d) => d.data() as RevenueTransaction);
      const reports = repSnap.docs.map((d) => d.data() as ListingReport);
      const sessions = sessSnap.docs.map((d) => d.data() as UserSession);
      const activityLogs = actSnap.docs
        .map((d) => normalizeActivityLog(d.data()))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

      const activeSessionUserIds = Array.from(
        new Set(sessions.filter((s) => s.status === 'active').map((s) => s.userId))
      );

      const categoryMap = new Map<string, number>();
      listings.forEach((l) => {
        const name = l.categoryName || l.categorySlug || 'Other';
        categoryMap.set(name, (categoryMap.get(name) || 0) + 1);
      });
      if (categoryMap.size === 0 && categories.length > 0) {
        categories.slice(0, 6).forEach((c) => categoryMap.set(c.name, c.lotCount || 0));
      }
      const categoryDistribution = Array.from(categoryMap.entries())
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

      const stats: AdminOverviewStats = {
        totalUsers: users.length,
        buyersCount: users.filter((u) => u.role === 'buyer' || u.role === 'both').length,
        buyersOnlyCount: users.filter((u) => u.role === 'buyer').length,
        sellersCount: users.filter((u) => u.role === 'seller' || u.role === 'both').length,
        sellersOnlyCount: users.filter((u) => u.role === 'seller').length,
        bothCount: users.filter((u) => u.role === 'both').length,
        currentlyActiveUsers: activeSessionUserIds.length,
        todaysLogins: users.filter((u) => (u.lastLoginAt || '').startsWith(todayPrefix)).length,
        newRegistrationsToday: users.filter((u) => u.joinedDate.startsWith(todayPrefix)).length,
        suspendedUsersCount: users.filter((u) => u.status === 'suspended').length,
        verifiedBusinesses: users.filter(
          (u) => u.status === 'verified' || u.verificationStatus === 'approved'
        ).length,
        activeListings: listings.filter(
          (l) => l.status === 'active' && (l.moderationStatus || 'approved') === 'approved'
        ).length,
        pendingListingApprovals: listings.filter((l) => l.moderationStatus === 'pending').length,
        rejectedListingsCount: listings.filter((l) => l.moderationStatus === 'rejected').length,
        totalListings: listings.length,
        totalInquiries: prodInqs.length + bizInqs.length,
        productInquiriesCount: prodInqs.length,
        businessInquiriesCount: bizInqs.length,
        buyingRequirementsCount: reqs.length,
        openRequirementsCount: reqs.filter((r) => r.status === 'open').length,
        reportedListingsOpen: reports.filter((r) => r.status === 'open').length,
        reportedListingsTotal: reports.length,
        totalQuotations: quotes.length,
        upcomingAuctions: auctions.filter((a) => a.status === 'upcoming').length,
        liveAuctions: auctions.filter((a) => a.status === 'live').length,
        completedAuctions: auctions.filter((a) => a.status === 'completed').length,
        pendingApprovalAuctions: auctions.filter((a) => a.status === 'pending_approval').length,
        pendingCatalogueApprovals: catalogues.filter((c) => c.status === 'draft_review').length,
        auctionLeadsTotal: leads.length,
        auctionLeadsNew: leads.filter((l) => String(l.status).toLowerCase() === 'new').length,
        pendingVerifications: vers.filter((v) => v.status === 'pending').length,
        logisticsPending: logis.filter((l) => String(l.status).toLowerCase() === 'new').length,
        premiumMembers: users.filter((u) => u.subscriptionPlanId && u.subscriptionPlanId !== 'plan-free')
          .length,
        emdPendingCount: emds.filter((e) => e.status === 'Pending').length,
        emdVerifiedCount: emds.filter((e) => e.status === 'Verified').length,
        emdRefundedCount: emds.filter((e) => e.status === 'Refunded').length,
        emdTotalVerifiedINR: emds
          .filter((e) => e.status === 'Verified')
          .reduce((s, e) => s + (e.amount || 0), 0),
        verifiedRevenueINR: revTxs
          .filter((t) => t.paymentStatus === 'verified')
          .reduce((s, t) => s + (t.totalAmountINR || 0), 0),
        pendingSettlementINR: revTxs
          .filter((t) => t.paymentStatus === 'pending')
          .reduce((s, t) => s + (t.totalAmountINR || 0), 0),
      };

      return {
        stats,
        activeSessionUserIds,
        categoryDistribution,
        recentRegistrations: users.slice(0, 8),
        recentActivity: activityLogs.slice(0, 20),
        registrationTrends: build7DayTrend(users.map((u) => u.joinedDate)),
        listingTrends: build7DayTrend(listings.map((l) => l.createdAt)),
        settings,
        siteConfig,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'adminOverview');
    }
  },

  async getUserProfile(userId: string): Promise<AdminUserDetailProfile> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(userId, 'usr');
    const user = await hydrateUserFromFirestore(safeId);
    if (!user) throw new Error('User profile not found.');

    const [
      listingsSnap,
      sentSnap,
      recSnap,
      reqSnap,
      quoteBuyerSnap,
      quoteSellerSnap,
      verSnap,
      sessSnap,
      actSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'listings'), where('sellerId', '==', safeId), limit(100))),
      getDocs(query(collection(db, 'productInquiries'), where('buyerId', '==', safeId), limit(100))),
      getDocs(query(collection(db, 'productInquiries'), where('sellerId', '==', safeId), limit(100))),
      getDocs(query(collection(db, 'requirements'), where('buyerId', '==', safeId), limit(100))),
      getDocs(query(collection(db, 'quotations'), where('buyerId', '==', safeId), limit(100))),
      getDocs(query(collection(db, 'quotations'), where('sellerId', '==', safeId), limit(100))),
      getDocs(query(collection(db, 'verifications'), where('userId', '==', safeId), limit(25))),
      getDocs(query(collection(db, 'sessions'), where('userId', '==', safeId), limit(50))),
      getDocs(query(collection(db, 'activityLogs'), where('actorId', '==', safeId), limit(100))),
    ]);

    const listings = listingsSnap.docs.map((d) => d.data() as MarketplaceListing).filter((l) => !l.isDeleted);
    const sentInquiries = sentSnap.docs.map((d) => d.data() as ProductInquiry);
    const receivedInquiries = recSnap.docs.map((d) => d.data() as ProductInquiry);
    const quoteMap = new Map<string, Quotation>();
    [quoteBuyerSnap, quoteSellerSnap].forEach((snap) =>
      snap.docs.forEach((d) => {
        const q = d.data() as Quotation;
        quoteMap.set(q.id || d.id, q);
      })
    );
    const sessions = sessSnap.docs.map((d) => d.data() as UserSession);

    return {
      user: {
        ...user,
        productsPosted: listings.length,
        enquiriesSent: sentInquiries.length,
        enquiriesReceived: receivedInquiries.length,
        businessActivityCount: listings.length + sentInquiries.length + receivedInquiries.length,
        isCurrentlyActive: sessions.some((s) => s.status === 'active'),
        activeSessionsCount: sessions.filter((s) => s.status === 'active').length,
      },
      listings,
      sentInquiries,
      receivedInquiries,
      requirements: reqSnap.docs.map((d) => d.data() as PurchaseRequirement),
      quotations: Array.from(quoteMap.values()),
      verifications: verSnap.docs.map((d) => d.data() as VerificationRequest),
      sessions,
      activityLogs: actSnap.docs
        .map((d) => normalizeActivityLog(d.data()))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    };
  },

  async updateUserStatus(userId: string, status: AccountStatus): Promise<User> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(userId, 'usr');
    const userRef = doc(db, 'users', safeId);
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) throw new Error('User not found.');

      const updates: Record<string, unknown> = {
        status,
        updatedAt: serverTimestamp(),
      };
      if (status === 'verified') {
        updates.verificationStatus = 'approved';
      }
      await updateDoc(userRef, updates);

      const hydrated = await hydrateUserFromFirestore(safeId);
      if (!hydrated) throw new Error('Unable to load updated user.');
      await syncPublicSellerProfile(hydrated).catch(() => {});

      const listingsSnap = await getDocs(
        query(collection(db, 'listings'), where('sellerId', '==', safeId), limit(150))
      ).catch(() => null);
      if (listingsSnap) {
        await Promise.all(
          listingsSnap.docs.map((d) =>
            updateDoc(d.ref, { sellerVerified: status === 'verified' }).catch(() => {})
          )
        );
      }

      const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
      await logActivityToFirestore({
        actorId: fbUser.uid,
        actorName: actor?.name || 'Admin',
        actorRole: actor?.role || 'admin',
        activityType: `USER_STATUS_${status.toUpperCase()}`,
        recordId: safeId,
        status: 'success',
        action: `USER_STATUS_${status.toUpperCase()}`,
        entityType: 'user',
        entityId: safeId,
        details: `Set account status of ${hydrated.companyName} (${hydrated.email}) to ${status}.`,
      });

      return hydrated;
    } catch (error) {
      if (error instanceof Error && error.message === 'User not found.') {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `users/${safeId}`);
    }
  },

  async restoreUser(userId: string): Promise<User> {
    return this.updateUserStatus(userId, 'verified');
  },

  async updateUserRoleAndPermissions(
    userId: string,
    role: UserRole,
    permissions: string[]
  ): Promise<User> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(userId, 'usr');
    const target = await hydrateUserFromFirestore(safeId);
    if (!target) throw new Error('Target user not found.');
    if (target.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL && role !== 'admin') {
      throw new Error('The primary Super Admin account role cannot be downgraded.');
    }

    const effectivePerms =
      Array.isArray(permissions) && permissions.length > 0
        ? permissions.slice(0, 20)
        : ROLE_DEFAULT_PERMISSIONS[role] || [];

    const userRef = doc(db, 'users', safeId);
    const adminRef = doc(db, 'admins', safeId);

    try {
      await updateDoc(userRef, {
        role,
        permissions: effectivePerms,
        ...(isStaffRole(role) ? { status: 'verified', verificationStatus: 'approved' } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${safeId}`);
    }

    if (isStaffRole(role)) {
      try {
        await setDoc(adminRef, {
          uid: safeId,
          role,
          email: clampStr(target.email, 160, ''),
          permissions: effectivePerms,
          grantedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `admins/${safeId}`);
      }
    } else {
      try {
        const existingAdmin = await getDoc(adminRef);
        if (existingAdmin.exists()) {
          await deleteDoc(adminRef);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `admins/${safeId}`);
      }
    }

    const updated = await hydrateUserFromFirestore(safeId);
    if (!updated) throw new Error('Unable to reload updated user.');

    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || 'Admin',
      actorRole: actor?.role || 'admin',
      activityType: 'USER_ROLE_UPDATED',
      recordId: safeId,
      status: 'success',
      action: 'USER_ROLE_UPDATED',
      entityType: 'user',
      entityId: safeId,
      details: `Updated ${updated.companyName} role to ${role} (${effectivePerms.length} permissions).`,
    });

    return updated;
  },

  async listSessions(): Promise<UserSession[]> {
    requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(query(collection(db, 'sessions'), limit(250)));
      return snap.docs
        .map((d) => d.data() as UserSession)
        .sort((a, b) => Date.parse(b.lastActiveAt || b.createdAt) - Date.parse(a.lastActiveAt || a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'sessions');
    }
  },

  async updateEmdStatus(
    emdId: string,
    status: EmdRecord['status'],
    notes?: string
  ): Promise<EmdRecord> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(emdId, 'emd');
    const ref = doc(db, 'emdRecords', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('EMD record not found.');
      const existing = snap.data() as EmdRecord;
      const updated: EmdRecord = stripUndefined({
        ...existing,
        status,
        notes: notes ?? existing.notes,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'EMD record not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `emdRecords/${safeId}`);
    }
  },

  async listBids(): Promise<AdminBidEntry[]> {
    requireCurrentFirebaseUser();
    try {
      const aucSnap = await getDocs(query(collection(db, 'auctions'), limit(200)));
      const entries: AdminBidEntry[] = [];
      aucSnap.docs.forEach((d) => {
        const lot = d.data() as AuctionLot;
        if (lot.isDeleted) return;
        const bids = Array.isArray(lot.bidHistory) ? lot.bidHistory : [];
        const maxAmount = bids.reduce((m, b) => Math.max(m, b.amount), 0);
        bids.forEach((b) => {
          entries.push({
            ...b,
            auctionCode: lot.auctionCode,
            auctionTitle: lot.title,
            auctionStatus: lot.status,
            isHighest: b.amount === maxAmount && maxAmount > 0,
          });
        });
      });
      return entries.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'auctions');
    }
  },

  async listActivityLogs(limitCount = 200): Promise<ActivityLog[]> {
    requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(query(collection(db, 'activityLogs'), limit(limitCount)));
      return snap.docs
        .map((d) => normalizeActivityLog(d.data()))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'activityLogs');
    }
  },

  async listFilteredActivityLogs(filters: ActivityLogFilterParams): Promise<ActivityLog[]> {
    let logs = await this.listActivityLogs(filters.limit || 250);
    if (filters.userId) {
      logs = logs.filter((l) => l.actorId === filters.userId || l.userId === filters.userId);
    }
    if (filters.company) {
      const q = filters.company.toLowerCase();
      logs = logs.filter(
        (l) =>
          (l.companyName || '').toLowerCase().includes(q) ||
          l.actorName.toLowerCase().includes(q)
      );
    }
    if (filters.activityType && filters.activityType !== 'all') {
      logs = logs.filter(
        (l) => l.activityType === filters.activityType || l.action === filters.activityType
      );
    }
    if (filters.status && filters.status !== 'all') {
      logs = logs.filter((l) => l.status === filters.status);
    }
    if (filters.startDate) {
      const startMs = Date.parse(filters.startDate);
      if (Number.isFinite(startMs)) {
        logs = logs.filter((l) => Date.parse(l.createdAt) >= startMs);
      }
    }
    if (filters.endDate) {
      const endMs = Date.parse(filters.endDate);
      if (Number.isFinite(endMs)) {
        logs = logs.filter((l) => Date.parse(l.createdAt) <= endMs);
      }
    }
    return logs;
  },

  async getMarketplaceOverview(): Promise<AdminMarketplaceOverview> {
    requireCurrentFirebaseUser();
    try {
      const [lstSnap, catSnap, reqSnap, prodInqSnap, bizInqSnap, quoteSnap, repSnap] =
        await Promise.all([
          getDocs(query(collection(db, 'listings'), limit(300))),
          getDocs(query(collection(db, 'categories'), limit(80))),
          getDocs(query(collection(db, 'requirements'), limit(200))),
          getDocs(query(collection(db, 'productInquiries'), limit(200))),
          getDocs(query(collection(db, 'businessInquiries'), limit(200))),
          getDocs(query(collection(db, 'quotations'), limit(200))),
          getDocs(query(collection(db, 'listingReports'), limit(150))),
        ]);
      return {
        listings: lstSnap.docs
          .map((d) => d.data() as MarketplaceListing)
          .filter((l) => !l.isDeleted),
        categories: catSnap.docs.map((d) => d.data() as Category),
        requirements: reqSnap.docs.map((d) => d.data() as PurchaseRequirement),
        productInquiries: prodInqSnap.docs.map((d) => d.data() as ProductInquiry),
        businessInquiries: bizInqSnap.docs.map((d) => d.data() as BusinessInquiry),
        quotations: quoteSnap.docs.map((d) => d.data() as Quotation),
        reports: repSnap.docs.map((d) => d.data() as ListingReport),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'marketplaceOverview');
    }
  },

  async updateRequirementStatus(
    id: string,
    status: PurchaseRequirement['status']
  ): Promise<PurchaseRequirement> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'req');
    const ref = doc(db, 'requirements', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Requirement not found.');
      await updateDoc(ref, { status });
      return { ...(snap.data() as PurchaseRequirement), status };
    } catch (error) {
      if (error instanceof Error && error.message === 'Requirement not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `requirements/${safeId}`);
    }
  },

  async deleteRequirement(id: string): Promise<void> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'req');
    try {
      await deleteDoc(doc(db, 'requirements', safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `requirements/${safeId}`);
    }
  },

  async broadcastNotification(payload: {
    title: string;
    message: string;
    targetRoute?: string;
    recipientRoles?: UserRole[];
  }): Promise<NotificationItem> {
    return ecosystemService.broadcastNotification(payload);
  },

  async listCategories(): Promise<Category[]> {
    try {
      const snap = await getDocs(query(collection(db, 'categories'), limit(100)));
      if (!snap.empty) {
        return snap.docs.map((d) => d.data() as Category);
      }
      const seedSnap = await getDoc(doc(db, 'siteConfig', '_seedMeta')).catch(() => null);
      if (!seedSnap?.exists()) {
        return [...INDUSTRIAL_CATEGORIES];
      }
      return [];
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'categories');
    }
  },

  async createCategory(
    payload: Omit<Category, 'id' | 'lotCount'> & { lotCount?: number }
  ): Promise<Category> {
    requireCurrentFirebaseUser();
    const id = makeRecordId('cat');
    const record = sanitizeCategoryDoc({
      ...payload,
      id,
      slug: clampStr(payload.slug, 80, `cat-${String(Date.now()).slice(-4)}`),
      name: clampStr(payload.name, 120),
      shortDesc: clampStr(payload.shortDesc, 320, 'Industrial materials category'),
      hsnChapter: clampStr(payload.hsnChapter, 20, '84'),
      lotCount: payload.lotCount ?? 0,
    });
    try {
      await setDoc(doc(db, 'categories', id), record);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `categories/${id}`);
    }
    return record;
  },

  async updateCategory(id: string, updates: Partial<Category>): Promise<Category> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'cat');
    const ref = doc(db, 'categories', safeId);
    try {
      const snap = await getDoc(ref);
      const base = snap.exists()
        ? (snap.data() as Category)
        : INDUSTRIAL_CATEGORIES.find((c) => c.id === safeId);
      if (!base) throw new Error('Category not found.');
      const next = sanitizeCategoryDoc({ ...base, ...updates, id: safeId });
      await setDoc(ref, next);
      return next;
    } catch (error) {
      if (error instanceof Error && error.message === 'Category not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `categories/${safeId}`);
    }
  },

  async deleteCategory(id: string): Promise<void> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'cat');
    try {
      await deleteDoc(doc(db, 'categories', safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `categories/${safeId}`);
    }
  },

  async listListingReports(): Promise<ListingReport[]> {
    requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(query(collection(db, 'listingReports'), limit(150)));
      return snap.docs
        .map((d) => d.data() as ListingReport)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'listingReports');
    }
  },

  async updateListingReport(
    id: string,
    payload: {
      status: ListingReport['status'];
      adminNotes?: string;
      rejectListing?: boolean;
      pauseListing?: boolean;
    }
  ): Promise<ListingReport> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'rep');
    const ref = doc(db, 'listingReports', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Listing report not found.');
      const existing = snap.data() as ListingReport;
      const updated: ListingReport = stripUndefined({
        ...existing,
        status: payload.status,
        adminNotes: payload.adminNotes ?? existing.adminNotes,
        reviewedAt: new Date().toISOString(),
      });
      await setDoc(ref, updated);

      if ((payload.rejectListing || payload.pauseListing) && existing.listingId) {
        const lstRef = doc(db, 'listings', existing.listingId);
        const lstSnap = await getDoc(lstRef).catch(() => null);
        if (lstSnap?.exists()) {
          const lst = lstSnap.data() as MarketplaceListing;
          const nextLst = pickAllowedListingFields({
            ...lst,
            moderationStatus: payload.rejectListing ? 'rejected' : lst.moderationStatus,
            status: payload.pauseListing ? 'paused' : lst.status,
            moderationNote: payload.adminNotes || lst.moderationNote,
            updatedAt: new Date().toISOString(),
          });
          await setDoc(lstRef, nextLst);
        }
      }

      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Listing report not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `listingReports/${safeId}`);
    }
  },

  async getRecycleBin(): Promise<RecycleBinBundle> {
    requireCurrentFirebaseUser();
    try {
      const [catSnap, aucSnap, lstSnap] = await Promise.all([
        getDocs(query(collection(db, 'catalogues'), where('isDeleted', '==', true), limit(100))),
        getDocs(query(collection(db, 'auctions'), where('isDeleted', '==', true), limit(100))),
        getDocs(query(collection(db, 'listings'), where('isDeleted', '==', true), limit(100))),
      ]);
      return {
        catalogues: catSnap.docs.map((d) => d.data() as CatalogueImport),
        auctions: aucSnap.docs.map((d) => d.data() as AuctionLot),
        listings: lstSnap.docs.map((d) => d.data() as MarketplaceListing),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'recycleBin');
    }
  },

  async restoreFromRecycleBin(
    type: 'catalogue' | 'auction' | 'listing',
    id: string
  ): Promise<void> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, type);
    const col = type === 'catalogue' ? 'catalogues' : type === 'auction' ? 'auctions' : 'listings';
    const ref = doc(db, col, safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      if (type === 'listing') {
        const sanitized = pickAllowedListingFields({
          ...snap.data(),
          isDeleted: false,
          status: 'active',
          updatedAt: new Date().toISOString(),
        });
        await setDoc(ref, sanitized);
      } else {
        await updateDoc(ref, { isDeleted: false });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${col}/${safeId}`);
    }
  },

  async purgeFromRecycleBin(
    type: 'catalogue' | 'auction' | 'listing',
    id: string
  ): Promise<void> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, type);
    const col = type === 'catalogue' ? 'catalogues' : type === 'auction' ? 'auctions' : 'listings';
    try {
      await deleteDoc(doc(db, col, safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${col}/${safeId}`);
    }
  },
};
