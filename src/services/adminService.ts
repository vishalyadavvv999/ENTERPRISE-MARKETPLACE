import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  INDUSTRIAL_CATEGORIES,
  MISCELLANEOUS_CATEGORY,
  mergeSystemCategories,
} from '../data/categories';
import { INITIAL_USERS } from '../data/mockUsers';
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
import { ROLE_DEFAULT_PERMISSIONS, ROLE_LABELS, isStaffRole, normalizeUserRole } from '../utils/rbac';
import {
  buildAdminPrivateContactPatch,
  buildAdminProfileRecoveryPatch,
  classifyUidInspection,
  findMissingUserProfiles,
  firstNonEmptyString,
  isValidFirebaseUid,
  sortUsersNewestFirst,
  type AdminProfileRecoveryInput,
  type MissingProfileCandidate,
  type MissingUserProfileSignal,
  type UidInspectionStatus,
} from '../utils/authSyncCoordinator';
import {
  buildSiteConfigWritePayload,
  isFirestorePermissionDeniedError,
  mergeSiteConfigWithDefaults,
} from '../utils/brandingUtils';
import { buildDailyTrend } from '../utils/adminReportUtils';

export type { AdminProfileRecoveryInput, MissingUserProfileSignal, UidInspectionStatus };

const SEEDED_USER_IDS = new Set<string>(INITIAL_USERS.map((u) => u.id));

const CANONICAL_USER_ROLES = new Set<string>([
  'buyer',
  'seller',
  'both',
  'admin',
  'manager',
  'catalogue_manager',
  'auction_manager',
  'accounts_manager',
  'support_staff',
]);

async function fetchLatestSessions(limitCount = 250): Promise<QuerySnapshot<DocumentData>> {
  try {
    return await getDocs(
      query(collection(db, 'sessions'), orderBy('createdAt', 'desc'), limit(limitCount))
    );
  } catch {
    return getDocs(query(collection(db, 'sessions'), limit(limitCount)));
  }
}

async function fetchLatestActivityLogs(limitCount = 200): Promise<QuerySnapshot<DocumentData>> {
  try {
    return await getDocs(
      query(collection(db, 'activityLogs'), orderBy('timestamp', 'desc'), limit(limitCount))
    );
  } catch {
    return getDocs(query(collection(db, 'activityLogs'), limit(limitCount)));
  }
}

async function fetchAllUserSnapshots(
  maxDocs = 1000
): Promise<QueryDocumentSnapshot<DocumentData>[]> {
  const pageSize = 250;
  const collected: QueryDocumentSnapshot<DocumentData>[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;

  while (collected.length < maxDocs) {
    const batchLimit = Math.min(pageSize, maxDocs - collected.length);
    const q: Query<DocumentData> = cursor
      ? query(collection(db, 'users'), orderBy(documentId()), startAfter(cursor), limit(batchLimit))
      : query(collection(db, 'users'), orderBy(documentId()), limit(batchLimit));
    const snap: QuerySnapshot<DocumentData> = await getDocs(q);
    collected.push(...snap.docs);
    if (snap.docs.length < batchLimit) break;
    cursor = snap.docs[snap.docs.length - 1];
  }
  return collected;
}

function buildMissingProfilesFromSnapshots(params: {
  existingUserIds: ReadonlySet<string>;
  adminsSnap?: QuerySnapshot<DocumentData> | null;
  sessionsSnap?: QuerySnapshot<DocumentData> | null;
  verificationsSnap?: QuerySnapshot<DocumentData> | null;
  publicSellersSnap?: QuerySnapshot<DocumentData> | null;
  activitySnap?: QuerySnapshot<DocumentData> | null;
}): MissingUserProfileSignal[] {
  const candidates: MissingProfileCandidate[] = [];

  params.adminsSnap?.docs.forEach((d) => {
    const data = d.data();
    candidates.push({
      uid: firstNonEmptyString(data.uid, d.id),
      source: 'admins',
      email: firstNonEmptyString(data.email) || undefined,
      role: typeof data.role === 'string' && data.role.trim() ? normalizeUserRole(data.role) : undefined,
      seenAt: data.grantedAt ? toIsoString(data.grantedAt, '') : undefined,
    });
  });

  params.publicSellersSnap?.docs.forEach((d) => {
    const data = d.data();
    candidates.push({
      uid: firstNonEmptyString(data.sellerId, d.id),
      source: 'publicSellers',
      name: firstNonEmptyString(data.name) || undefined,
      companyName: firstNonEmptyString(data.companyName) || undefined,
      role: typeof data.role === 'string' && data.role.trim() ? normalizeUserRole(data.role) : undefined,
      seenAt: data.updatedAt ? toIsoString(data.updatedAt, '') : undefined,
    });
  });

  params.verificationsSnap?.docs.forEach((d) => {
    const data = d.data();
    candidates.push({
      uid: firstNonEmptyString(data.userId),
      source: 'verifications',
      name: firstNonEmptyString(data.userName) || undefined,
      companyName: firstNonEmptyString(data.companyName) || undefined,
      email: firstNonEmptyString(data.userEmail) || undefined,
      seenAt: data.submittedAt ? toIsoString(data.submittedAt, '') : undefined,
    });
  });

  params.sessionsSnap?.docs.forEach((d) => {
    const data = d.data();
    candidates.push({
      uid: firstNonEmptyString(data.userId),
      source: 'sessions',
      name: firstNonEmptyString(data.userName) || undefined,
      companyName: firstNonEmptyString(data.companyName) || undefined,
      email: firstNonEmptyString(data.userEmail) || undefined,
      role:
        typeof data.userRole === 'string' && data.userRole.trim()
          ? normalizeUserRole(data.userRole)
          : undefined,
      seenAt: firstNonEmptyString(data.lastActiveAt, data.createdAt) || undefined,
    });
  });

  params.activitySnap?.docs.forEach((d) => {
    const data = d.data();
    candidates.push({
      uid: firstNonEmptyString(data.userId, data.actorId),
      source: 'activityLogs',
      name: firstNonEmptyString(data.actorName) || undefined,
      companyName: firstNonEmptyString(data.companyName) || undefined,
      role:
        typeof data.userRole === 'string' && data.userRole.trim()
          ? normalizeUserRole(data.userRole)
          : typeof data.actorRole === 'string' && data.actorRole.trim()
          ? normalizeUserRole(data.actorRole)
          : undefined,
      seenAt: firstNonEmptyString(data.createdAt, data.timestamp) || undefined,
    });
  });

  return findMissingUserProfiles(params.existingUserIds, candidates, SEEDED_USER_IDS);
}

export interface SiteConfigSaveResult {
  config: SiteConfig;
  extendedFieldsPendingRules: boolean;
}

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
  pendingUsersCount?: number;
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
  users?: AdminEnrichedUser[];
  missingUserProfiles?: MissingUserProfileSignal[];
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

export interface AdminUidInspectionResult {
  uid: string;
  status: UidInspectionStatus;
  hasUserDoc: boolean;
  hasPrivateContactDoc: boolean;
  hasAdminDoc: boolean;
  hasPublicSellerDoc: boolean;
  user: User | null;
  rawRole?: string;
  signal: MissingUserProfileSignal | null;
  sessionsCount: number;
  verificationsCount: number;
  activityLogsCount: number;
}

export interface AdminMarketplaceOverview {
  listings: MarketplaceListing[];
  categories: Category[];
  requirements: PurchaseRequirement[];
  productInquiries: ProductInquiry[];
  businessInquiries: BusinessInquiry[];
  auctionLeads?: AuctionLead[];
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
      if (!snap.exists()) {
        return mergeSiteConfigWithDefaults(undefined, DEFAULT_SITE_CONFIG_DOC);
      }
      return mergeSiteConfigWithDefaults(
        snap.data() as Record<string, unknown>,
        DEFAULT_SITE_CONFIG_DOC
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'siteConfig/main');
    }
  },

  async updateSiteConfigWithStatus(
    updates: Partial<SiteConfig>
  ): Promise<SiteConfigSaveResult> {
    const fbUser = requireCurrentFirebaseUser();
    const configRef = doc(db, 'siteConfig', 'main');

    let rawRemote: Record<string, unknown> = {};
    try {
      const snap = await getDoc(configRef);
      if (snap.exists()) {
        rawRemote = snap.data() as Record<string, unknown>;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'siteConfig/main');
    }

    const plan = buildSiteConfigWritePayload({
      baseDefaults: DEFAULT_SITE_CONFIG_DOC,
      rawRemote,
      updates,
    });

    let extendedFieldsPendingRules = false;
    let persistedPayload: Record<string, unknown> = plan.includeExtended
      ? (plan.fullPayload as unknown as Record<string, unknown>)
      : (plan.legacyPayload as unknown as Record<string, unknown>);

    try {
      await setDoc(configRef, stripUndefined(persistedPayload));
    } catch (error) {
      if (
        plan.includeExtended &&
        !plan.remoteHasExtended &&
        isFirestorePermissionDeniedError(error)
      ) {
        try {
          persistedPayload = plan.legacyPayload as unknown as Record<string, unknown>;
          await setDoc(configRef, stripUndefined(persistedPayload));
          extendedFieldsPendingRules = true;
        } catch (fallbackError) {
          handleFirestoreError(fallbackError, OperationType.WRITE, 'siteConfig/main');
        }
      } else {
        handleFirestoreError(error, OperationType.WRITE, 'siteConfig/main');
      }
    }

    const resolvedConfig = mergeSiteConfigWithDefaults(persistedPayload, DEFAULT_SITE_CONFIG_DOC);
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
      details: extendedFieldsPendingRules
        ? `Updated core website configuration (${resolvedConfig.siteTitle}). Extended branding fields (taglines, vision, mission) await candidate Firestore rules deployment.`
        : `Updated website configuration (${resolvedConfig.siteTitle}).`,
    });

    return {
      config: resolvedConfig,
      extendedFieldsPendingRules,
    };
  },

  async updateSiteConfig(updates: Partial<SiteConfig>): Promise<SiteConfig> {
    const result = await this.updateSiteConfigWithStatus(updates);
    return result.config;
  },

  async listUsers(): Promise<AdminEnrichedUser[]> {
    requireCurrentFirebaseUser();
    try {
      const [userDocs, adminsSnap, listingsSnap, prodInqSnap, sessionsSnap] = await Promise.all([
        fetchAllUserSnapshots(1000),
        getDocs(query(collection(db, 'admins'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'listings'), limit(300))).catch(() => null),
        getDocs(query(collection(db, 'productInquiries'), limit(300))).catch(() => null),
        fetchLatestSessions(250).catch(() => null),
      ]);

      const adminMap = new Map<string, Record<string, unknown>>();
      adminsSnap?.docs.forEach((d) => adminMap.set(d.id, d.data()));

      const listings = (listingsSnap?.docs || [])
        .map((d) => d.data() as MarketplaceListing)
        .filter((l) => !l.isDeleted);
      const inquiries = (prodInqSnap?.docs || []).map((d) => d.data() as ProductInquiry);
      const sessions = (sessionsSnap?.docs || [])
        .map((d) => d.data() as UserSession)
        .sort(
          (a, b) =>
            (Date.parse(b.lastActiveAt || b.createdAt || '') || 0) -
            (Date.parse(a.lastActiveAt || a.createdAt || '') || 0)
        );

      // Hydrate PII private subcollections for staff panel visibility
      const enriched = await Promise.all(
        userDocs.map(async (uDoc) => {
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
          const userSessions = sessions.filter((s) => s.userId === uid);
          const sessionEmail = !base.email
            ? userSessions.find((s) => firstNonEmptyString(s.userEmail))?.userEmail?.trim().toLowerCase()
            : undefined;
          const sessionLastLogin = !base.lastLoginAt
            ? firstNonEmptyString(userSessions[0]?.createdAt, userSessions[0]?.lastActiveAt) || undefined
            : undefined;
          const productsPosted = listings.filter((l) => l.sellerId === uid).length;
          const enquiriesSent = inquiries.filter((i) => i.buyerId === uid).length;
          const enquiriesReceived = inquiries.filter((i) => i.sellerId === uid).length;
          const activeSessionsCount = userSessions.filter((s) => s.status === 'active').length;
          return {
            ...base,
            email: base.email || sessionEmail || '',
            lastLoginAt: base.lastLoginAt || sessionLastLogin,
            productsPosted,
            enquiriesSent,
            enquiriesReceived,
            businessActivityCount: productsPosted + enquiriesSent + enquiriesReceived,
            isCurrentlyActive: activeSessionsCount > 0,
            activeSessionsCount,
          } as AdminEnrichedUser;
        })
      );

      return sortUsersNewestFirst(enriched);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  },

  async listMissingUserProfiles(
    knownUserIds?: ReadonlySet<string>
  ): Promise<MissingUserProfileSignal[]> {
    requireCurrentFirebaseUser();
    const existingIds = knownUserIds
      ? new Set(knownUserIds)
      : new Set((await fetchAllUserSnapshots(1000)).map((d) => d.id));
    const [adminsSnap, sessionsSnap, verificationsSnap, publicSellersSnap, activitySnap] =
      await Promise.all([
        getDocs(query(collection(db, 'admins'), limit(100))).catch(() => null),
        fetchLatestSessions(250).catch(() => null),
        getDocs(query(collection(db, 'verifications'), limit(200))).catch(() => null),
        getDocs(query(collection(db, 'publicSellers'), limit(250))).catch(() => null),
        fetchLatestActivityLogs(200).catch(() => null),
      ]);
    return buildMissingProfilesFromSnapshots({
      existingUserIds: existingIds,
      adminsSnap,
      sessionsSnap,
      verificationsSnap,
      publicSellersSnap,
      activitySnap,
    });
  },

  async getOverview(): Promise<AdminOverviewResponse> {
    requireCurrentFirebaseUser();
    try {
      const [
        users,
        listingsSnap,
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
        adminsSnap,
        publicSellersSnap,
        settings,
        siteConfig,
      ] = await Promise.all([
        this.listUsers(),
        getDocs(query(collection(db, 'listings'), limit(300))),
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
        fetchLatestSessions(250),
        fetchLatestActivityLogs(200),
        getDocs(query(collection(db, 'admins'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'publicSellers'), limit(250))).catch(() => null),
        this.getSettings(),
        this.getSiteConfig(),
      ]);

      const todayPrefix = new Date().toISOString().slice(0, 10);
      const listings = listingsSnap.docs
        .map((d) => d.data() as MarketplaceListing)
        .filter((l) => !l.isDeleted);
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
        pendingUsersCount: users.filter(
          (u) => u.status === 'pending' || u.verificationStatus === 'pending'
        ).length,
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

      const missingUserProfiles = buildMissingProfilesFromSnapshots({
        existingUserIds: new Set(users.map((u) => u.id)),
        adminsSnap,
        sessionsSnap: sessSnap,
        verificationsSnap: verSnap,
        publicSellersSnap,
        activitySnap: actSnap,
      });

      return {
        stats,
        users,
        missingUserProfiles,
        activeSessionUserIds,
        categoryDistribution,
        recentRegistrations: users.slice(0, 8),
        recentActivity: activityLogs.slice(0, 20),
        registrationTrends: buildDailyTrend(
          users.map((u) => u.joinedDate),
          14
        ),
        listingTrends: buildDailyTrend(
          listings.map((l) => l.createdAt),
          14
        ),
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
      actActorSnap,
      actEntitySnap,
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
      getDocs(query(collection(db, 'activityLogs'), where('entityId', '==', safeId), limit(50))).catch(
        () => null
      ),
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
    const sessions = sessSnap.docs
      .map((d) => d.data() as UserSession)
      .sort(
        (a, b) =>
          (Date.parse(b.lastActiveAt || b.createdAt || '') || 0) -
          (Date.parse(a.lastActiveAt || a.createdAt || '') || 0)
      );

    const logMap = new Map<string, ActivityLog>();
    [actActorSnap, actEntitySnap].forEach((snap) =>
      snap?.docs.forEach((d) => {
        const normalized = normalizeActivityLog(d.data());
        logMap.set(normalized.id || d.id, normalized);
      })
    );

    const sessionEmail = !user.email
      ? sessions.find((s) => firstNonEmptyString(s.userEmail))?.userEmail?.trim().toLowerCase()
      : undefined;
    const sessionLastLogin = !user.lastLoginAt
      ? firstNonEmptyString(sessions[0]?.createdAt, sessions[0]?.lastActiveAt) || undefined
      : undefined;

    return {
      user: {
        ...user,
        email: user.email || sessionEmail || '',
        lastLoginAt: user.lastLoginAt || sessionLastLogin,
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
      activityLogs: Array.from(logMap.values()).sort(
        (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
      ),
    };
  },

  /**
   * Read-only diagnostic lookup for an exact Firebase Auth UID across users,
   * private/contact, admins, publicSellers, sessions, verifications, and activityLogs.
   * Performs zero writes and never creates a duplicate account.
   */
  async inspectUserByUid(rawUid: string): Promise<AdminUidInspectionResult> {
    requireCurrentFirebaseUser();
    const uid = rawUid.trim();
    if (!isValidFirebaseUid(uid)) {
      throw new Error('Enter a valid Firebase UID (letters, numbers, hyphens, or underscores only).');
    }

    const [
      userSnap,
      privateSnap,
      adminSnap,
      publicSellerSnap,
      sessSnap,
      verSnap,
      actActorSnap,
      actEntitySnap,
    ] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDoc(doc(db, 'users', uid, 'private', 'contact')).catch(() => null),
      getDoc(doc(db, 'admins', uid)).catch(() => null),
      getDoc(doc(db, 'publicSellers', uid)).catch(() => null),
      getDocs(query(collection(db, 'sessions'), where('userId', '==', uid), limit(50))).catch(
        () => null
      ),
      getDocs(query(collection(db, 'verifications'), where('userId', '==', uid), limit(25))).catch(
        () => null
      ),
      getDocs(query(collection(db, 'activityLogs'), where('actorId', '==', uid), limit(50))).catch(
        () => null
      ),
      getDocs(query(collection(db, 'activityLogs'), where('entityId', '==', uid), limit(50))).catch(
        () => null
      ),
    ]);

    const candidates: MissingProfileCandidate[] = [];
    if (adminSnap?.exists()) {
      const data = adminSnap.data();
      candidates.push({
        uid,
        source: 'admins',
        email: firstNonEmptyString(data.email) || undefined,
        role: typeof data.role === 'string' && data.role.trim() ? normalizeUserRole(data.role) : undefined,
        seenAt: data.grantedAt ? toIsoString(data.grantedAt, '') : undefined,
      });
    }
    if (publicSellerSnap?.exists()) {
      const data = publicSellerSnap.data();
      candidates.push({
        uid,
        source: 'publicSellers',
        name: firstNonEmptyString(data.name) || undefined,
        companyName: firstNonEmptyString(data.companyName) || undefined,
        role: typeof data.role === 'string' && data.role.trim() ? normalizeUserRole(data.role) : undefined,
        seenAt: data.updatedAt ? toIsoString(data.updatedAt, '') : undefined,
      });
    }
    verSnap?.docs.forEach((d) => {
      const data = d.data();
      candidates.push({
        uid,
        source: 'verifications',
        name: firstNonEmptyString(data.userName) || undefined,
        companyName: firstNonEmptyString(data.companyName) || undefined,
        email: firstNonEmptyString(data.userEmail) || undefined,
        seenAt: data.submittedAt ? toIsoString(data.submittedAt, '') : undefined,
      });
    });
    sessSnap?.docs.forEach((d) => {
      const data = d.data();
      candidates.push({
        uid,
        source: 'sessions',
        name: firstNonEmptyString(data.userName) || undefined,
        companyName: firstNonEmptyString(data.companyName) || undefined,
        email: firstNonEmptyString(data.userEmail) || undefined,
        role:
          typeof data.userRole === 'string' && data.userRole.trim()
            ? normalizeUserRole(data.userRole)
            : undefined,
        seenAt: firstNonEmptyString(data.lastActiveAt, data.createdAt) || undefined,
      });
    });
    const activityIds = new Set<string>();
    [actActorSnap, actEntitySnap].forEach((snap) =>
      snap?.docs.forEach((d) => {
        if (activityIds.has(d.id)) return;
        activityIds.add(d.id);
        const data = d.data();
        candidates.push({
          uid,
          source: 'activityLogs',
          name: firstNonEmptyString(data.actorName) || undefined,
          companyName: firstNonEmptyString(data.companyName) || undefined,
          role:
            typeof data.userRole === 'string' && data.userRole.trim()
              ? normalizeUserRole(data.userRole)
              : typeof data.actorRole === 'string' && data.actorRole.trim()
              ? normalizeUserRole(data.actorRole)
              : undefined,
          seenAt: firstNonEmptyString(data.createdAt, data.timestamp) || undefined,
        });
      })
    );

    const signal = findMissingUserProfiles(new Set(), candidates)[0] || null;
    const hasUserDoc = userSnap.exists();
    const hasPrivateContactDoc = Boolean(privateSnap?.exists());
    const userData = hasUserDoc ? (userSnap.data() as Record<string, unknown>) : undefined;
    const hydrated = userData
      ? combineFirestoreUser(
          uid,
          userData,
          hasPrivateContactDoc ? privateSnap?.data() : undefined,
          adminSnap?.exists() ? adminSnap.data() : undefined
        )
      : null;

    if (hydrated && !hydrated.email && signal?.email) {
      hydrated.email = signal.email;
    }

    return {
      uid,
      status: classifyUidInspection({
        hasUserDoc,
        hasPrivateContactDoc,
        signalSourcesCount: signal?.sources.length || 0,
      }),
      hasUserDoc,
      hasPrivateContactDoc,
      hasAdminDoc: Boolean(adminSnap?.exists()),
      hasPublicSellerDoc: Boolean(publicSellerSnap?.exists()),
      user: hydrated,
      rawRole: typeof userData?.role === 'string' ? userData.role : undefined,
      signal,
      sessionsCount: sessSnap?.size || 0,
      verificationsCount: verSnap?.size || 0,
      activityLogsCount: activityIds.size,
    };
  },

  /**
   * Updates or recovers an existing user's profile and private contact details
   * in place under the same Firebase UID. Never creates a duplicate account or
   * users/{uid} document when absent.
   */
  async updateUserProfileByAdmin(
    userId: string,
    input: AdminProfileRecoveryInput
  ): Promise<User> {
    const fbUser = requireCurrentFirebaseUser();
    const uid = userId.trim();
    if (!isValidFirebaseUid(uid)) {
      throw new Error('Invalid Firebase UID.');
    }

    const userRef = doc(db, 'users', uid);
    const privateRef = doc(db, 'users', uid, 'private', 'contact');

    const [userSnap, privateSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(privateRef).catch(() => null),
    ]);

    if (!userSnap.exists()) {
      throw new Error(
        `No users/${uid} document exists in Firestore. Ask the user to sign in once on the login page to recreate their profile under the same UID (or create users/${uid} in Firebase Console) — do not create a duplicate account.`
      );
    }

    const existingData = userSnap.data() as Record<string, unknown>;
    const existingPrivate = privateSnap?.exists()
      ? (privateSnap.data() as Record<string, unknown>)
      : null;

    const profilePatch = buildAdminProfileRecoveryPatch(uid, input);
    const privatePatch = buildAdminPrivateContactPatch({
      uid,
      existingPrivate,
      input,
      fallbackEmail: firstNonEmptyString(existingData.email),
    });

    const rawRole = typeof existingData.role === 'string' ? existingData.role : '';
    const normalizedExistingRole = normalizeUserRole(rawRole, 'buyer');
    const roleNeedsUpdate =
      input.role !== undefined &&
      (input.role !== normalizedExistingRole || !CANONICAL_USER_ROLES.has(rawRole));

    if (roleNeedsUpdate && input.role) {
      const callerAdminSnap = await getDoc(doc(db, 'admins', fbUser.uid)).catch(() => null);
      if (!callerAdminSnap?.exists() || callerAdminSnap.data()?.role !== 'admin') {
        throw new Error('Only an authorized Super Admin can change an account role.');
      }
      const nextPerms = Array.isArray(input.permissions)
        ? input.permissions
        : ROLE_DEFAULT_PERMISSIONS[input.role] || [];
      await this.updateUserRoleAndPermissions(uid, input.role, nextPerms);
    }

    const updatedFields: string[] = [];
    if (Object.keys(profilePatch).length > 0) {
      try {
        await updateDoc(userRef, {
          ...profilePatch,
          updatedAt: serverTimestamp(),
        });
        updatedFields.push(...Object.keys(profilePatch).filter((k) => k !== 'uid'));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      }
    }

    if (privatePatch) {
      try {
        if (privatePatch.mode === 'create') {
          await setDoc(privateRef, {
            ...privatePatch.payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(
            privateRef,
            {
              ...privatePatch.payload,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
        updatedFields.push(...Object.keys(privatePatch.payload).filter((k) => k !== 'uid'));
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}/private/contact`);
      }
    }

    const updated = await hydrateUserFromFirestore(uid);
    if (!updated) throw new Error('Unable to reload updated user profile.');

    if (updated.role === 'seller' || updated.role === 'both') {
      await syncPublicSellerProfile(updated).catch(() => {});
    }

    if (updatedFields.length > 0) {
      const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
      const uniqueFields = Array.from(new Set(updatedFields));
      await logActivityToFirestore({
        actorId: fbUser.uid,
        actorName: actor?.name || 'Admin',
        actorRole: actor?.role || 'admin',
        companyName: updated.companyName,
        activityType: 'USER_PROFILE_UPDATED',
        recordId: uid,
        status: 'success',
        action: 'USER_PROFILE_UPDATED',
        entityType: 'user',
        entityId: uid,
        details: `Updated profile fields (${uniqueFields.join(', ')}) in place for ${updated.companyName} (${ROLE_LABELS[updated.role] || updated.role}).`,
      });
    }

    return updated;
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
    if (safeId === fbUser.uid && role !== 'admin') {
      throw new Error('You cannot downgrade your own Super Admin account role.');
    }
    if (target.role === 'admin' && role !== 'admin') {
      const adminsSnap = await getDocs(
        query(collection(db, 'admins'), where('role', '==', 'admin'), limit(2))
      ).catch(() => null);
      if (adminsSnap && adminsSnap.size <= 1) {
        throw new Error('At least one authorized Super Admin UID must remain active.');
      }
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
    if (updated.role === 'seller' || updated.role === 'both') {
      await syncPublicSellerProfile(updated).catch(() => {});
    }

    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || 'Admin',
      actorRole: actor?.role || 'admin',
      companyName: updated.companyName,
      activityType: 'USER_ROLE_UPDATED',
      recordId: safeId,
      status: 'success',
      action: 'USER_ROLE_UPDATED',
      entityType: 'user',
      entityId: safeId,
      details: `Updated ${updated.companyName} role to ${ROLE_LABELS[role] || role} (${effectivePerms.length} permissions).`,
    });

    return updated;
  },

  async listSessions(): Promise<UserSession[]> {
    requireCurrentFirebaseUser();
    try {
      const snap = await fetchLatestSessions(250);
      return snap.docs
        .map((d) => d.data() as UserSession)
        .sort(
          (a, b) =>
            (Date.parse(b.lastActiveAt || b.createdAt || '') || 0) -
            (Date.parse(a.lastActiveAt || a.createdAt || '') || 0)
        );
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
      const snap = await fetchLatestActivityLogs(limitCount);
      return snap.docs
        .map((d) => normalizeActivityLog(d.data()))
        .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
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
      const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(filters.endDate.trim());
      const parsedEnd = Date.parse(filters.endDate);
      const endMs = isDateOnly && Number.isFinite(parsedEnd) ? parsedEnd + 86_400_000 - 1 : parsedEnd;
      if (Number.isFinite(endMs)) {
        logs = logs.filter((l) => Date.parse(l.createdAt) <= endMs);
      }
    }
    return logs;
  },

  async getMarketplaceOverview(): Promise<AdminMarketplaceOverview> {
    requireCurrentFirebaseUser();
    try {
      const [lstSnap, catSnap, reqSnap, prodInqSnap, bizInqSnap, quoteSnap, repSnap, leadsSnap] =
        await Promise.all([
          getDocs(query(collection(db, 'listings'), limit(300))),
          getDocs(query(collection(db, 'categories'), limit(80))),
          getDocs(query(collection(db, 'requirements'), limit(200))),
          getDocs(query(collection(db, 'productInquiries'), limit(200))),
          getDocs(query(collection(db, 'businessInquiries'), limit(200))),
          getDocs(query(collection(db, 'quotations'), limit(200))),
          getDocs(query(collection(db, 'listingReports'), limit(150))),
          getDocs(query(collection(db, 'auctionLeads'), limit(200))).catch(() => null),
        ]);
      return {
        listings: lstSnap.docs
          .map((d) => d.data() as MarketplaceListing)
          .filter((l) => !l.isDeleted),
        categories: mergeSystemCategories(catSnap.docs.map((d) => d.data() as Category)),
        requirements: reqSnap.docs.map((d) => d.data() as PurchaseRequirement),
        productInquiries: prodInqSnap.docs.map((d) => d.data() as ProductInquiry),
        businessInquiries: bizInqSnap.docs.map((d) => d.data() as BusinessInquiry),
        auctionLeads: leadsSnap ? leadsSnap.docs.map((d) => d.data() as AuctionLead) : [],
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
        return mergeSystemCategories(snap.docs.map((d) => d.data() as Category));
      }
      return [...INDUSTRIAL_CATEGORIES];
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'categories');
    }
  },

  async initializeMiscellaneousCategoryInFirestore(): Promise<{
    created: boolean;
    alreadyExists: boolean;
    category: Category;
  }> {
    const fbUser = requireCurrentFirebaseUser();
    const isStaff = Boolean(
      (await getDoc(doc(db, 'admins', fbUser.uid)).catch(() => null))?.exists()
    );
    if (!isStaff) {
      throw new Error('Only authorized Admin accounts can initialize system categories.');
    }

    const catRef = doc(db, 'categories', MISCELLANEOUS_CATEGORY.id);
    try {
      const [idSnap, slugSnap] = await Promise.all([
        getDoc(catRef),
        getDocs(
          query(
            collection(db, 'categories'),
            where('slug', '==', MISCELLANEOUS_CATEGORY.slug),
            limit(1)
          )
        ),
      ]);

      if (idSnap.exists()) {
        return {
          created: false,
          alreadyExists: true,
          category: idSnap.data() as Category,
        };
      }
      if (!slugSnap.empty) {
        return {
          created: false,
          alreadyExists: true,
          category: slugSnap.docs[0].data() as Category,
        };
      }

      const record = sanitizeCategoryDoc(MISCELLANEOUS_CATEGORY);
      await setDoc(catRef, record);

      const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
      await logActivityToFirestore({
        actorId: fbUser.uid,
        actorName: actor?.name || fbUser.displayName || 'Admin',
        actorRole: actor?.role || 'admin',
        activityType: 'CATEGORY_INITIALIZED',
        recordId: MISCELLANEOUS_CATEGORY.id,
        status: 'success',
        action: 'CATEGORY_INITIALIZED',
        entityType: 'category',
        entityId: MISCELLANEOUS_CATEGORY.id,
        details: `Initialized 29th system category "${record.name}" (${record.slug}).`,
      });

      return {
        created: true,
        alreadyExists: false,
        category: record,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `categories/${MISCELLANEOUS_CATEGORY.id}`);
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
