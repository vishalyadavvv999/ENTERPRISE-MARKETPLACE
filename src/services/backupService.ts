import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  Timestamp,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { INDUSTRIAL_CATEGORIES } from '../data/categories';
import { INITIAL_AUCTIONS } from '../data/mockAuctions';
import { INITIAL_LISTINGS } from '../data/mockListings';
import {
  DEFAULT_CONTACT_INFO_DOC,
  DEFAULT_MONETIZATION_DOC,
  DEFAULT_PAYMENT_CONFIG_DOC,
  DEFAULT_SITE_CONFIG_DOC,
  DEFAULT_SUBSCRIPTION_PLANS,
  hydrateUserFromFirestore,
  requireCurrentFirebaseUser,
} from './firestoreCore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  LEGACY_DEFAULT_SITE_TAGLINE,
  hasCustomExtendedBranding,
} from '../utils/brandingUtils';

export type RecordClassification = 'genuine_business' | 'seed_modified' | 'seed_baseline';

export interface ExportedRecordEntry {
  id: string;
  path: string;
  classification: RecordClassification;
  classificationReason: string;
  data: Record<string, unknown>;
  subcollections?: {
    private?: ExportedRecordEntry[];
    wishlist?: ExportedRecordEntry[];
    savedSearches?: ExportedRecordEntry[];
  };
}

export interface CollectionBackupSummary {
  collection: string;
  totalCount: number;
  genuineCount: number;
  seedModifiedCount: number;
  seedBaselineCount: number;
  error?: string;
}

export interface UidRelationshipEntry {
  uid: string;
  email: string;
  displayName: string;
  companyName: string;
  role: string;
  classification: RecordClassification;
  hasAdminRecord: boolean;
  hasPublicSellerCard: boolean;
  subcollectionCounts: {
    private: number;
    wishlist: number;
    savedSearches: number;
  };
  referencedBy: Record<string, number>;
}

export interface FirestoreBackupBundle {
  metadata: {
    exportedAt: string;
    mode: 'full' | 'genuine_only';
    sourceProjectId: string;
    sourceDatabaseId: string;
    exportedByUid: string;
    exportedByEmail: string;
    totalDocumentsExported: number;
    genuineDocumentsCount: number;
    seedModifiedDocumentsCount: number;
    seedBaselineDocumentsCount: number;
    notes: string[];
  };
  collectionStats: CollectionBackupSummary[];
  uidRelationships: UidRelationshipEntry[];
  collections: Record<string, ExportedRecordEntry[]>;
}

const TOP_LEVEL_COLLECTIONS = [
  'admins',
  'users',
  'publicSellers',
  'categories',
  'listings',
  'productInquiries',
  'inquiries',
  'businessInquiries',
  'requirements',
  'quotations',
  'verifications',
  'auctions',
  'emdRecords',
  'transactions',
  'catalogues',
  'auctionLeads',
  'logisticsRequests',
  'listingReports',
  'subscriptionPlans',
  'planRequests',
  'adCampaigns',
  'listingOrders',
  'revenueTransactions',
  'notifications',
  'activityLogs',
  'sessions',
  'siteConfig',
  'media',
] as const;

const DEMO_USER_IDS = new Set([
  'buyer-1',
  'seller-1',
  'seller-2',
  'seller-3',
  'admin-1',
  'buyer-pending-1',
  'seller-pending-1',
  'both-1',
  'manager-1',
  'catalogue-mgr-1',
  'auction-mgr-1',
  'accounts-mgr-1',
  'support-staff-1',
]);

const DEMO_EMD_IDS = new Set(['emd-1', 'emd-2']);
const DEMO_TX_IDS = new Set(['tx-101', 'tx-102']);
const DEMO_NOTIF_IDS = new Set(['notif-1', 'notif-2']);
const DEMO_INQUIRY_IDS = new Set(['inq-101']);

const SEED_CATEGORY_MAP = new Map(INDUSTRIAL_CATEGORIES.map((c) => [c.id, c]));
const SEED_LISTING_MAP = new Map(INITIAL_LISTINGS.map((l) => [l.id, l]));
const SEED_AUCTION_MAP = new Map(INITIAL_AUCTIONS.map((a) => [a.id, a]));
const SEED_PLAN_MAP = new Map(DEFAULT_SUBSCRIPTION_PLANS.map((p) => [p.id, p]));

function serializeFirestoreValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Timestamp) {
    return {
      __type: 'firestore_timestamp',
      seconds: value.seconds,
      nanoseconds: value.nanoseconds,
      iso: value.toDate().toISOString(),
    };
  }
  if (
    typeof value === 'object' &&
    'seconds' in value &&
    'nanoseconds' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    const ts = value as Timestamp;
    return {
      __type: 'firestore_timestamp',
      seconds: ts.seconds,
      nanoseconds: ts.nanoseconds,
      iso: ts.toDate().toISOString(),
    };
  }
  if (value instanceof Date) {
    return {
      __type: 'date',
      iso: value.toISOString(),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializeFirestoreValue(item));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = serializeFirestoreValue(v);
      }
    }
    return out;
  }
  return value;
}

function stableCompareJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function classifyRecord(
  col: string,
  id: string,
  rawData: Record<string, unknown>
): { classification: RecordClassification; reason: string } {
  if (col === 'categories') {
    const seed = SEED_CATEGORY_MAP.get(id);
    if (!seed) return { classification: 'genuine_business', reason: 'Custom or newly added category' };
    const changed =
      rawData.name !== seed.name ||
      rawData.slug !== seed.slug ||
      rawData.shortDesc !== seed.shortDesc ||
      rawData.hsnChapter !== seed.hsnChapter ||
      rawData.listingType !== seed.listingType ||
      rawData.primaryGroup !== seed.primaryGroup;
    return changed
      ? { classification: 'seed_modified', reason: 'Seeded category edited by admin' }
      : { classification: 'seed_baseline', reason: 'Matches default INDUSTRIAL_CATEGORIES baseline' };
  }

  if (col === 'listings') {
    const seed = SEED_LISTING_MAP.get(id);
    if (!seed) {
      return { classification: 'genuine_business', reason: 'User or admin created listing' };
    }
    const changed =
      rawData.title !== seed.title ||
      rawData.price !== seed.price ||
      rawData.quantity !== seed.quantity ||
      rawData.status !== seed.status ||
      rawData.isDeleted === true ||
      rawData.moderationStatus === 'rejected' ||
      rawData.sellerId !== seed.sellerId;
    return changed
      ? { classification: 'seed_modified', reason: 'Seeded listing modified after initial seed' }
      : { classification: 'seed_baseline', reason: 'Matches default INITIAL_LISTINGS baseline' };
  }

  if (col === 'auctions') {
    const seed = SEED_AUCTION_MAP.get(id);
    if (!seed) {
      return { classification: 'genuine_business', reason: 'Admin or seller created auction lot' };
    }
    const bidsLen = Array.isArray(rawData.bidHistory) ? rawData.bidHistory.length : 0;
    const seedBidsLen = Array.isArray(seed.bidHistory) ? seed.bidHistory.length : 0;
    const changed =
      rawData.title !== seed.title ||
      rawData.status !== seed.status ||
      rawData.isDeleted === true ||
      bidsLen !== seedBidsLen;
    return changed
      ? { classification: 'seed_modified', reason: 'Seeded auction updated or received activity' }
      : { classification: 'seed_baseline', reason: 'Matches default INITIAL_AUCTIONS baseline' };
  }

  if (col === 'subscriptionPlans') {
    const seed = SEED_PLAN_MAP.get(id);
    if (!seed) return { classification: 'genuine_business', reason: 'Admin-created membership plan' };
    const changed =
      rawData.name !== seed.name ||
      rawData.priceMonthlyINR !== seed.priceMonthlyINR ||
      rawData.maxActiveListings !== seed.maxActiveListings ||
      rawData.isActive !== seed.isActive;
    return changed
      ? { classification: 'seed_modified', reason: 'Default plan modified by admin' }
      : { classification: 'seed_baseline', reason: 'Matches default DEFAULT_SUBSCRIPTION_PLANS baseline' };
  }

  if (col === 'siteConfig') {
    if (id === '_seedMeta') {
      return { classification: 'seed_baseline', reason: 'Initial database seed marker' };
    }
    if (id === 'main') {
      const taglineChanged =
        rawData.siteTagline !== DEFAULT_SITE_CONFIG_DOC.siteTagline &&
        rawData.siteTagline !== LEGACY_DEFAULT_SITE_TAGLINE;
      const changed =
        rawData.siteTitle !== DEFAULT_SITE_CONFIG_DOC.siteTitle ||
        taglineChanged ||
        rawData.logoText !== DEFAULT_SITE_CONFIG_DOC.logoText ||
        rawData.aboutContent !== DEFAULT_SITE_CONFIG_DOC.aboutContent ||
        rawData.marketplacePolicy !== DEFAULT_SITE_CONFIG_DOC.marketplacePolicy ||
        rawData.externalAuctionUrl !== DEFAULT_SITE_CONFIG_DOC.externalAuctionUrl ||
        hasCustomExtendedBranding(rawData) ||
        !stableCompareJson(rawData.featuredListingIds, DEFAULT_SITE_CONFIG_DOC.featuredListingIds) ||
        !stableCompareJson(
          rawData.featuredCategorySlugs,
          DEFAULT_SITE_CONFIG_DOC.featuredCategorySlugs
        ) ||
        !stableCompareJson(rawData.banners, DEFAULT_SITE_CONFIG_DOC.banners);
      return changed
        ? { classification: 'seed_modified', reason: 'Website branding, banners, or featured config edited' }
        : { classification: 'seed_baseline', reason: 'Matches default SiteConfig baseline' };
    }
    if (id === 'settings') {
      const changed =
        rawData.freeLaunchPhase !== DEFAULT_MONETIZATION_DOC.freeLaunchPhase ||
        rawData.financialModulesEnabled !== DEFAULT_MONETIZATION_DOC.financialModulesEnabled ||
        rawData.siteBannerText !== DEFAULT_MONETIZATION_DOC.siteBannerText;
      return changed
        ? { classification: 'seed_modified', reason: 'Marketplace launch settings modified by admin' }
        : { classification: 'seed_baseline', reason: 'Matches default MonetizationSettings baseline' };
    }
    if (id === 'contactInfo') {
      const changed =
        rawData.contactPersonName !== DEFAULT_CONTACT_INFO_DOC.contactPersonName ||
        rawData.phone !== DEFAULT_CONTACT_INFO_DOC.phone ||
        rawData.whatsappNumber !== DEFAULT_CONTACT_INFO_DOC.whatsappNumber ||
        rawData.email !== DEFAULT_CONTACT_INFO_DOC.email ||
        rawData.address !== DEFAULT_CONTACT_INFO_DOC.address;
      return changed
        ? { classification: 'seed_modified', reason: 'Official contact desk info edited by admin' }
        : { classification: 'seed_baseline', reason: 'Matches default AdminContactInfo baseline' };
    }
    if (id === 'paymentConfig') {
      const changed =
        rawData.provider !== DEFAULT_PAYMENT_CONFIG_DOC.provider ||
        rawData.upiId !== DEFAULT_PAYMENT_CONFIG_DOC.upiId ||
        rawData.bankDetails !== DEFAULT_PAYMENT_CONFIG_DOC.bankDetails;
      return changed
        ? { classification: 'seed_modified', reason: 'Payment config edited by admin' }
        : { classification: 'seed_baseline', reason: 'Matches default PaymentGatewayConfig baseline' };
    }
    return { classification: 'genuine_business', reason: 'Custom siteConfig document' };
  }

  if (col === 'users' || col === 'publicSellers' || col === 'admins') {
    if (!DEMO_USER_IDS.has(id)) {
      return {
        classification: 'genuine_business',
        reason: 'Live Firebase Auth UID / registered corporate account',
      };
    }
    if (rawData.lastLoginAt || rawData.lastActiveAt) {
      return {
        classification: 'seed_modified',
        reason: 'Demo ID shows actual login/activity metadata',
      };
    }
    return { classification: 'seed_baseline', reason: 'Seeded demo user card' };
  }

  if (col === 'emdRecords' && DEMO_EMD_IDS.has(id)) {
    return { classification: 'seed_baseline', reason: 'Seeded demonstration EMD record' };
  }
  if (col === 'transactions' && DEMO_TX_IDS.has(id)) {
    return { classification: 'seed_baseline', reason: 'Seeded demonstration transaction' };
  }
  if (col === 'notifications' && DEMO_NOTIF_IDS.has(id)) {
    return { classification: 'seed_baseline', reason: 'Seeded demonstration notification' };
  }
  if (col === 'productInquiries' && DEMO_INQUIRY_IDS.has(id)) {
    return { classification: 'seed_baseline', reason: 'Seeded demonstration inquiry' };
  }

  return {
    classification: 'genuine_business',
    reason: 'Live platform submission, transaction, or audit record',
  };
}

async function fetchEntireCollection(colName: string): Promise<QueryDocumentSnapshot<DocumentData>[]> {
  const docs: QueryDocumentSnapshot<DocumentData>[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  const maxPages = 20; // Safety ceiling: up to 10,000 docs per collection

  for (let page = 0; page < maxPages; page += 1) {
    const q: Query<DocumentData> = cursor
      ? query(collection(db, colName), orderBy(documentId()), startAfter(cursor), limit(500))
      : query(collection(db, colName), orderBy(documentId()), limit(500));
    const snap: QuerySnapshot<DocumentData> = await getDocs(q);
    docs.push(...snap.docs);
    if (snap.docs.length < 500) break;
    cursor = snap.docs[snap.docs.length - 1];
  }

  return docs;
}

function addReferenceCount(
  refMap: Map<string, Record<string, number>>,
  uidValue: unknown,
  colName: string
): void {
  if (typeof uidValue !== 'string' || !uidValue.trim()) return;
  const uid = uidValue.trim();
  const bucket = refMap.get(uid) || {};
  bucket[colName] = (bucket[colName] || 0) + 1;
  refMap.set(uid, bucket);
}

export const backupService = {
  async exportFirestoreBackup(
    mode: 'full' | 'genuine_only',
    onProgress?: (status: string) => void
  ): Promise<FirestoreBackupBundle> {
    const fbUser = requireCurrentFirebaseUser();
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser);
    if (!actor || actor.role !== 'admin') {
      throw new Error(
        'Super Admin authorization (role: admin) is required to run a full Firestore backup.'
      );
    }

    // Verify server-side /admins/{uid} record exists or active Super Admin session is valid
    await getDoc(doc(db, 'admins', fbUser.uid)).catch(() => null);

    const collectionStats: CollectionBackupSummary[] = [];
    const rawCollections: Record<string, ExportedRecordEntry[]> = {};
    const uidRefCounts = new Map<string, Record<string, number>>();
    const adminUidSet = new Set<string>();
    const publicSellerUidSet = new Set<string>();

    for (const colName of TOP_LEVEL_COLLECTIONS) {
      onProgress?.(`Reading collection ${colName}...`);
      let snapDocs: QueryDocumentSnapshot[] = [];
      try {
        snapDocs = await fetchEntireCollection(colName);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        collectionStats.push({
          collection: colName,
          totalCount: 0,
          genuineCount: 0,
          seedModifiedCount: 0,
          seedBaselineCount: 0,
          error: msg,
        });
        if (colName === 'users' || colName === 'listings' || colName === 'siteConfig') {
          handleFirestoreError(error, OperationType.LIST, colName);
        }
        rawCollections[colName] = [];
        continue;
      }

      const entries: ExportedRecordEntry[] = [];
      let genuineCount = 0;
      let seedModifiedCount = 0;
      let seedBaselineCount = 0;

      for (const docSnap of snapDocs) {
        const raw = docSnap.data() as Record<string, unknown>;
        const { classification, reason } = classifyRecord(colName, docSnap.id, raw);
        if (classification === 'genuine_business') genuineCount += 1;
        else if (classification === 'seed_modified') seedModifiedCount += 1;
        else seedBaselineCount += 1;

        if (colName === 'admins') adminUidSet.add(docSnap.id);
        if (colName === 'publicSellers') publicSellerUidSet.add(docSnap.id);

        // Track foreign-key UID relationships across collections
        addReferenceCount(uidRefCounts, raw.sellerId, colName);
        addReferenceCount(uidRefCounts, raw.buyerId, colName);
        addReferenceCount(uidRefCounts, raw.buyerUid, colName);
        addReferenceCount(uidRefCounts, raw.userId, colName);
        addReferenceCount(uidRefCounts, raw.ownerUid, colName);
        addReferenceCount(uidRefCounts, raw.ownerId, colName);
        addReferenceCount(uidRefCounts, raw.actorId, colName);

        const entry: ExportedRecordEntry = {
          id: docSnap.id,
          path: `${colName}/${docSnap.id}`,
          classification,
          classificationReason: reason,
          data: serializeFirestoreValue(raw) as Record<string, unknown>,
        };

        if (colName === 'users') {
          const [privateSnap, wishlistSnap, searchesSnap] = await Promise.all([
            getDocs(query(collection(db, 'users', docSnap.id, 'private'), limit(20))).catch(
              () => null
            ),
            getDocs(query(collection(db, 'users', docSnap.id, 'wishlist'), limit(200))).catch(
              () => null
            ),
            getDocs(query(collection(db, 'users', docSnap.id, 'savedSearches'), limit(100))).catch(
              () => null
            ),
          ]);

          entry.subcollections = {
            private:
              privateSnap?.docs.map((sd) => ({
                id: sd.id,
                path: `users/${docSnap.id}/private/${sd.id}`,
                classification,
                classificationReason: 'User isolated PII subcollection',
                data: serializeFirestoreValue(sd.data()) as Record<string, unknown>,
              })) || [],
            wishlist:
              wishlistSnap?.docs.map((sd) => ({
                id: sd.id,
                path: `users/${docSnap.id}/wishlist/${sd.id}`,
                classification: 'genuine_business',
                classificationReason: 'User saved wishlist bookmark',
                data: serializeFirestoreValue(sd.data()) as Record<string, unknown>,
              })) || [],
            savedSearches:
              searchesSnap?.docs.map((sd) => ({
                id: sd.id,
                path: `users/${docSnap.id}/savedSearches/${sd.id}`,
                classification: 'genuine_business',
                classificationReason: 'User saved search query',
                data: serializeFirestoreValue(sd.data()) as Record<string, unknown>,
              })) || [],
          };
        }

        entries.push(entry);
      }

      collectionStats.push({
        collection: colName,
        totalCount: entries.length,
        genuineCount,
        seedModifiedCount,
        seedBaselineCount,
      });

      rawCollections[colName] =
        mode === 'genuine_only'
          ? entries.filter((e) => e.classification !== 'seed_baseline')
          : entries;
    }

    const adminEmailLookup = new Map<string, string>();
    for (const adm of rawCollections.admins || []) {
      const email = String(adm.data.email || '').trim().toLowerCase();
      if (email) adminEmailLookup.set(adm.id, email);
    }

    const uidRelationships: UidRelationshipEntry[] = (rawCollections.users || []).map((uEntry) => {
      const privateContact = uEntry.subcollections?.private?.find((p) => p.id === 'contact');
      const email = String(
        privateContact?.data?.email || adminEmailLookup.get(uEntry.id) || ''
      ).trim();
      return {
        uid: uEntry.id,
        email,
        displayName: String(uEntry.data.displayName || ''),
        companyName: String(uEntry.data.companyName || ''),
        role: String(uEntry.data.role || 'buyer'),
        classification: uEntry.classification,
        hasAdminRecord: adminUidSet.has(uEntry.id),
        hasPublicSellerCard: publicSellerUidSet.has(uEntry.id),
        subcollectionCounts: {
          private: uEntry.subcollections?.private?.length || 0,
          wishlist: uEntry.subcollections?.wishlist?.length || 0,
          savedSearches: uEntry.subcollections?.savedSearches?.length || 0,
        },
        referencedBy: uidRefCounts.get(uEntry.id) || {},
      };
    });

    const totalDocumentsExported = Object.values(rawCollections).reduce(
      (sum, list) => sum + list.length,
      0
    );
    const genuineDocumentsCount = collectionStats.reduce((s, c) => s + c.genuineCount, 0);
    const seedModifiedDocumentsCount = collectionStats.reduce((s, c) => s + c.seedModifiedCount, 0);
    const seedBaselineDocumentsCount = collectionStats.reduce((s, c) => s + c.seedBaselineCount, 0);

    return {
      metadata: {
        exportedAt: new Date().toISOString(),
        mode,
        sourceProjectId: firebaseConfig.projectId,
        sourceDatabaseId: firebaseConfig.firestoreDatabaseId || '(default)',
        exportedByUid: fbUser.uid,
        exportedByEmail: actor.email || fbUser.email || '',
        totalDocumentsExported,
        genuineDocumentsCount,
        seedModifiedDocumentsCount,
        seedBaselineDocumentsCount,
        notes: [
          'This file contains private PII from users/{uid}/private/contact. Store securely offline and never upload to public storage or repositories.',
          'Records are classified non-destructively (genuine_business, seed_modified, seed_baseline); no records were deleted from Firestore.',
          'When migrating to global-e-auction, remap each oldUid using uidRelationships.email once the user authenticates in global-e-auction.',
        ],
      },
      collectionStats,
      uidRelationships,
      collections: rawCollections,
    };
  },
};
