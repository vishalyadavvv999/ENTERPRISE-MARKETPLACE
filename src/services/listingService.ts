import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { INDUSTRIAL_CATEGORIES } from '../data/categories';
import { INITIAL_LISTINGS } from '../data/mockListings';
import type {
  AttachmentFile,
  Category,
  ListingCondition,
  ListingReport,
  ListingType,
  MarketplaceListing,
  SpecificationItem,
} from '../types';
import {
  clampStr,
  hydrateUserFromFirestore,
  isBootstrappedAdminFbUser,
  logActivityToFirestore,
  makeRecordId,
  requireCurrentFirebaseUser,
  stripUndefined,
  toSafeId,
} from './firestoreCore';

export interface ListingFilterParams {
  q?: string;
  productName?: string;
  category?: string;
  subcategory?: string;
  materialType?: string;
  manufacturer?: string;
  supplierType?: string;
  city?: string;
  state?: string;
  country?: string;
  currency?: string;
  tradeTerms?: string;
  exporterOnly?: boolean;
  listingType?: string;
  condition?: string;
  conditionGroup?: 'new' | 'used' | 'scrap' | string;
  sellerId?: string;
  featured?: boolean;
  sponsored?: boolean;
  verified?: boolean;
  status?: 'active' | 'sold' | 'paused' | 'draft' | 'all';
  moderationStatus?: 'approved' | 'pending' | 'rejected' | 'all';
  minPrice?: number;
  maxPrice?: number;
  minQuantity?: number;
  maxMoq?: number;
  recentDays?: number;
  sort?: 'relevance' | 'latest' | 'price_asc' | 'price_desc' | 'most_viewed';
}

export interface CreateListingPayload {
  title: string;
  categorySlug: string;
  subcategory?: string;
  materialType?: string;
  manufacturer?: string;
  supplierType?: string;
  listingType?: ListingType;
  condition: ListingCondition;
  price: number;
  priceUnit: string;
  negotiable: boolean;
  quantity: number;
  unit: string;
  city: string;
  state: string;
  country?: string;
  countryOfOrigin?: string;
  location: string;
  hsnCode?: string;
  hsCode?: string;
  moq?: number;
  deliveryLeadTime?: string;
  currency?: string;
  tradeTerms?: MarketplaceListing['tradeTerms'];
  gstNumber?: string;
  gstApplicable?: boolean;
  showPhonePublicly?: boolean;
  showEmailPublicly?: boolean;
  allowWhatsappContact?: boolean;
  description: string;
  specifications: SpecificationItem[];
  images: string[];
  documents?: AttachmentFile[];
  sku?: string;
  minStockAlert?: number;
  status?: 'active' | 'draft';
}

export type UpdateListingPayload = Partial<
  Pick<
    MarketplaceListing,
    | 'title'
    | 'categorySlug'
    | 'subcategory'
    | 'materialType'
    | 'manufacturer'
    | 'supplierType'
    | 'condition'
    | 'description'
    | 'price'
    | 'priceUnit'
    | 'quantity'
    | 'unit'
    | 'city'
    | 'state'
    | 'country'
    | 'countryOfOrigin'
    | 'location'
    | 'hsnCode'
    | 'hsCode'
    | 'moq'
    | 'deliveryLeadTime'
    | 'currency'
    | 'tradeTerms'
    | 'gstApplicable'
    | 'negotiable'
    | 'showPhonePublicly'
    | 'showEmailPublicly'
    | 'allowWhatsappContact'
    | 'specifications'
    | 'images'
    | 'documents'
    | 'sku'
    | 'minStockAlert'
    | 'status'
    | 'featured'
    | 'isSponsored'
    | 'isHomepagePromoted'
    | 'moderationStatus'
    | 'moderationNote'
    | 'expiresAt'
  >
>;

const ALLOWED_LISTING_FIELDS: (keyof MarketplaceListing | 'updatedAt' | 'auctionLeadId' | 'catalogueImportId')[] = [
  'id',
  'listingCode',
  'title',
  'categoryId',
  'categorySlug',
  'categoryName',
  'subcategory',
  'materialType',
  'manufacturer',
  'supplierType',
  'listingType',
  'condition',
  'price',
  'priceUnit',
  'negotiable',
  'quantity',
  'unit',
  'city',
  'state',
  'country',
  'countryOfOrigin',
  'location',
  'hsnCode',
  'hsCode',
  'moq',
  'deliveryLeadTime',
  'currency',
  'tradeTerms',
  'gstNumber',
  'gstApplicable',
  'description',
  'specifications',
  'images',
  'documents',
  'sku',
  'minStockAlert',
  'visualMotif',
  'sellerId',
  'sellerName',
  'sellerCompany',
  'sellerCity',
  'sellerPhone',
  'sellerEmail',
  'sellerVerified',
  'featured',
  'boostedUntil',
  'isSponsored',
  'isHomepagePromoted',
  'moderationStatus',
  'moderationNote',
  'status',
  'views',
  'inquiriesCount',
  'isFreeListing',
  'showPhonePublicly',
  'showEmailPublicly',
  'allowWhatsappContact',
  'expiresAt',
  'auctionSubmissionStatus',
  'auctionLeadId',
  'catalogueImportId',
  'linkedAuctionId',
  'isDeleted',
  'deletedAt',
  'deletedBy',
  'createdAt',
  'updatedAt',
];

export function pickAllowedListingFields(raw: Record<string, unknown>): Record<string, unknown> {
  const allowedSet = new Set<string>(ALLOWED_LISTING_FIELDS as string[]);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (allowedSet.has(k) && v !== undefined) {
      out[k] = v;
    }
  }
  return stripUndefined(out);
}

async function isCurrentUserStaff(): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser) return false;
  if (isBootstrappedAdminFbUser(fbUser)) return true;
  const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid)).catch(() => null);
  return Boolean(adminSnap?.exists());
}

async function resolveCategoryMeta(slug: string): Promise<Category> {
  const cleanSlug = clampStr(slug, 80, 'machinery');
  const catsSnap = await getDocs(query(collection(db, 'categories'), limit(80))).catch(() => null);
  const categories: Category[] =
    catsSnap && !catsSnap.empty
      ? catsSnap.docs.map((d) => d.data() as Category)
      : INDUSTRIAL_CATEGORIES;
  return (
    categories.find((c) => c.slug === cleanSlug) ||
    categories[0] || {
      id: 'cat-machinery',
      slug: cleanSlug,
      name: cleanSlug,
      shortDesc: 'Industrial category',
      hsnChapter: '84',
      lotCount: 0,
      motif: 'machinery',
      listingType: 'machinery',
      featuredSubcategories: [],
    }
  );
}

function applyListingFilters(
  source: MarketplaceListing[],
  params: ListingFilterParams = {},
  viewerUid: string | null,
  viewerIsStaff: boolean
): MarketplaceListing[] {
  const nowMs = Date.now();
  let items = source.filter((item) => !item.isDeleted);

  const isOwner = Boolean(viewerUid && params.sellerId && params.sellerId === viewerUid);

  const statusFilter = params.status || (viewerIsStaff ? 'all' : 'active');
  if (statusFilter !== 'all') {
    items = items.filter((item) => item.status === statusFilter);
  }

  const modFilter = params.moderationStatus || (viewerIsStaff || isOwner ? 'all' : 'approved');
  if (modFilter !== 'all') {
    items = items.filter((item) => (item.moderationStatus || 'approved') === modFilter);
  }

  if (!viewerIsStaff && !isOwner && statusFilter === 'active') {
    items = items.filter((item) => !item.expiresAt || Date.parse(item.expiresAt) >= nowMs);
  }

  if (params.sellerId) {
    items = items.filter((item) => item.sellerId === params.sellerId);
  }
  if (params.category && params.category !== 'all') {
    items = items.filter((item) => item.categorySlug === params.category);
  }
  if (params.subcategory && params.subcategory !== 'all') {
    const sub = params.subcategory.toLowerCase();
    items = items.filter((item) => (item.subcategory || '').toLowerCase().includes(sub));
  }
  if (params.materialType && params.materialType !== 'all') {
    const mt = params.materialType.toLowerCase();
    items = items.filter(
      (item) =>
        (item.materialType || '').toLowerCase().includes(mt) ||
        item.title.toLowerCase().includes(mt)
    );
  }
  if (params.manufacturer) {
    const mfg = params.manufacturer.toLowerCase();
    items = items.filter(
      (item) =>
        (item.manufacturer || '').toLowerCase().includes(mfg) ||
        item.sellerCompany.toLowerCase().includes(mfg)
    );
  }
  if (params.supplierType && params.supplierType !== 'all') {
    const st = params.supplierType.toLowerCase();
    items = items.filter((item) => (item.supplierType || '').toLowerCase().includes(st));
  }
  if (params.city && params.city !== 'all') {
    const cityLower = params.city.toLowerCase();
    items = items.filter(
      (item) =>
        item.city.toLowerCase().includes(cityLower) ||
        item.location.toLowerCase().includes(cityLower)
    );
  }
  if (params.state && params.state !== 'all') {
    const stateLower = params.state.toLowerCase();
    items = items.filter((item) => item.state.toLowerCase().includes(stateLower));
  }
  if (params.country && params.country !== 'all') {
    const cLower = params.country.toLowerCase();
    items = items.filter((item) => (item.country || 'India').toLowerCase().includes(cLower));
  }
  if (params.currency && params.currency !== 'all') {
    items = items.filter((item) => (item.currency || 'INR') === params.currency);
  }
  if (params.tradeTerms && params.tradeTerms !== 'all') {
    items = items.filter((item) => item.tradeTerms === params.tradeTerms);
  }
  if (params.exporterOnly) {
    items = items.filter(
      (item) => Boolean(item.tradeTerms && item.tradeTerms !== 'Local') || (item.country && item.country !== 'India')
    );
  }
  if (params.listingType && params.listingType !== 'all') {
    items = items.filter((item) => item.listingType === params.listingType);
  }
  if (params.condition && params.condition !== 'all') {
    items = items.filter((item) => item.condition === params.condition);
  }
  if (params.conditionGroup && params.conditionGroup !== 'all') {
    if (params.conditionGroup === 'new') {
      items = items.filter((item) => item.condition === 'New / Unused');
    } else if (params.conditionGroup === 'used') {
      items = items.filter(
        (item) => item.condition === 'Used Operational' || item.condition === 'Refurbished'
      );
    } else if (params.conditionGroup === 'scrap') {
      items = items.filter(
        (item) => item.condition === 'Industrial Scrap / Arising' || item.listingType === 'scrap'
      );
    }
  }
  if (params.featured) {
    items = items.filter((item) => Boolean(item.featured));
  }
  if (params.sponsored) {
    items = items.filter((item) => Boolean(item.isSponsored));
  }
  if (params.verified) {
    items = items.filter((item) => Boolean(item.sellerVerified));
  }
  if (typeof params.minPrice === 'number' && Number.isFinite(params.minPrice)) {
    items = items.filter((item) => item.price >= params.minPrice!);
  }
  if (typeof params.maxPrice === 'number' && Number.isFinite(params.maxPrice)) {
    items = items.filter((item) => item.price <= params.maxPrice!);
  }
  if (typeof params.minQuantity === 'number' && Number.isFinite(params.minQuantity)) {
    items = items.filter((item) => item.quantity >= params.minQuantity!);
  }
  if (typeof params.maxMoq === 'number' && Number.isFinite(params.maxMoq)) {
    items = items.filter((item) => (item.moq ?? 1) <= params.maxMoq!);
  }
  if (typeof params.recentDays === 'number' && params.recentDays > 0) {
    const cutoff = nowMs - params.recentDays * 24 * 3600 * 1000;
    items = items.filter((item) => Date.parse(item.createdAt) >= cutoff);
  }

  const searchTerms = [params.q, params.productName]
    .filter(Boolean)
    .map((s) => String(s).trim().toLowerCase())
    .filter(Boolean);
  if (searchTerms.length > 0) {
    items = items.filter((item) => {
      const hay = [
        item.title,
        item.listingCode,
        item.categoryName,
        item.categorySlug,
        item.subcategory,
        item.materialType,
        item.manufacturer,
        item.description,
        item.city,
        item.state,
        item.country,
        item.sellerCompany,
        item.hsnCode,
        item.hsCode,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return searchTerms.every((term) => hay.includes(term));
    });
  }

  const sort = params.sort || 'latest';
  items.sort((a, b) => {
    if (sort === 'price_asc') return a.price - b.price;
    if (sort === 'price_desc') return b.price - a.price;
    if (sort === 'most_viewed') return (b.views || 0) - (a.views || 0);
    if (sort === 'relevance') {
      const promoScoreA = (a.isSponsored ? 3 : 0) + (a.featured ? 2 : 0) + (a.sellerVerified ? 1 : 0);
      const promoScoreB = (b.isSponsored ? 3 : 0) + (b.featured ? 2 : 0) + (b.sellerVerified ? 1 : 0);
      if (promoScoreB !== promoScoreA) return promoScoreB - promoScoreA;
    }
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });

  return items;
}

export const listingService = {
  async list(params?: ListingFilterParams): Promise<MarketplaceListing[]> {
    const fbUser = auth.currentUser;
    const isStaff = await isCurrentUserStaff();

    try {
      let raw: MarketplaceListing[] = [];
      if (isStaff) {
        const snap = await getDocs(query(collection(db, 'listings'), limit(300)));
        raw = snap.docs.map((d) => d.data() as MarketplaceListing);
      } else {
        const queries = [
          getDocs(
            query(
              collection(db, 'listings'),
              where('isDeleted', '==', false),
              where('status', '==', 'active'),
              where('moderationStatus', '==', 'approved'),
              limit(250)
            )
          ),
        ];
        if (fbUser) {
          queries.push(
            getDocs(
              query(collection(db, 'listings'), where('sellerId', '==', fbUser.uid), limit(150))
            )
          );
        }
        const snaps = await Promise.all(queries);
        const merged = new Map<string, MarketplaceListing>();
        for (const snap of snaps) {
          snap.docs.forEach((d) => {
            const data = d.data() as MarketplaceListing;
            merged.set(data.id || d.id, data);
          });
        }
        raw = Array.from(merged.values());
      }

      if (raw.length === 0) {
        const seedSnap = await getDoc(doc(db, 'siteConfig', '_seedMeta')).catch(() => null);
        if (!seedSnap?.exists()) {
          raw = [...INITIAL_LISTINGS];
        }
      }

      return applyListingFilters(raw, params, fbUser?.uid || null, isStaff);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'listings');
    }
  },

  async getById(id: string, trackView = true): Promise<MarketplaceListing> {
    const safeId = toSafeId(id, 'lst');
    const ref = doc(db, 'listings', safeId);
    let item: MarketplaceListing | null = null;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        item = snap.data() as MarketplaceListing;
      } else {
        const seedSnap = await getDoc(doc(db, 'siteConfig', '_seedMeta')).catch(() => null);
        if (!seedSnap?.exists()) {
          item = INITIAL_LISTINGS.find((l) => l.id === safeId) || null;
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `listings/${safeId}`);
    }

    if (!item || item.isDeleted) {
      throw new Error('Product listing not found.');
    }

    if (trackView && auth.currentUser && typeof item.views === 'number') {
      try {
        await updateDoc(ref, { views: item.views + 1 });
        item = { ...item, views: item.views + 1 };
      } catch {
        // Ignore view counter failures cleanly
      }
    }

    return item;
  },

  async create(payload: CreateListingPayload): Promise<MarketplaceListing> {
    const fbUser = requireCurrentFirebaseUser();
    const user = await hydrateUserFromFirestore(fbUser.uid, fbUser);
    if (!user) throw new Error('User profile not found.');

    const isStaff = await isCurrentUserStaff();
    const cat = await resolveCategoryMeta(payload.categorySlug);
    const id = makeRecordId('lst');
    const listingCode = `GEM-${String(Date.now()).slice(-6)}`;
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + 45 * 24 * 3600 * 1000).toISOString();

    const record: MarketplaceListing = {
      id,
      listingCode,
      title: clampStr(payload.title, 240),
      categoryId: cat.id,
      categorySlug: cat.slug,
      categoryName: cat.name,
      subcategory: clampStr(payload.subcategory, 80) || undefined,
      materialType: clampStr(payload.materialType, 80) || undefined,
      manufacturer: clampStr(payload.manufacturer, 120) || undefined,
      supplierType: clampStr(payload.supplierType, 80) || undefined,
      listingType: payload.listingType || cat.listingType || 'machinery',
      condition: payload.condition,
      price: Math.max(0, Number(payload.price) || 0),
      priceUnit: clampStr(payload.priceUnit, 40, 'per Unit'),
      negotiable: Boolean(payload.negotiable),
      quantity: Math.max(0, Number(payload.quantity) || 1),
      unit: clampStr(payload.unit, 40, 'Unit'),
      city: clampStr(payload.city, 80, user.city || 'Mumbai'),
      state: clampStr(payload.state, 80, user.state || 'Maharashtra'),
      country: clampStr(payload.country, 80, user.country || 'India') || 'India',
      countryOfOrigin: clampStr(payload.countryOfOrigin, 80, payload.country || 'India'),
      location: clampStr(
        payload.location,
        160,
        `${payload.city || user.city || 'India'}, ${payload.state || user.state || ''}`
      ),
      hsnCode: clampStr(payload.hsnCode, 32) || undefined,
      hsCode: clampStr(payload.hsCode, 32) || undefined,
      moq: typeof payload.moq === 'number' ? payload.moq : 1,
      deliveryLeadTime: clampStr(payload.deliveryLeadTime, 80) || undefined,
      currency: clampStr(payload.currency, 8, 'INR') || 'INR',
      tradeTerms: payload.tradeTerms || 'Local',
      gstNumber: clampStr(payload.gstNumber || user.gstin, 20) || undefined,
      gstApplicable: payload.gstApplicable !== false,
      description: clampStr(payload.description, 4000, ''),
      specifications: Array.isArray(payload.specifications) ? payload.specifications.slice(0, 25) : [],
      images: Array.isArray(payload.images) ? payload.images.slice(0, 8) : [],
      documents: Array.isArray(payload.documents) ? payload.documents.slice(0, 6) : [],
      sku: clampStr(payload.sku, 64) || undefined,
      minStockAlert: typeof payload.minStockAlert === 'number' ? payload.minStockAlert : undefined,
      visualMotif: cat.motif || 'machinery',
      sellerId: fbUser.uid,
      sellerName: clampStr(user.name, 120, 'Seller'),
      sellerCompany: clampStr(user.companyName, 160, 'Verified Supplier'),
      sellerCity: clampStr(payload.city || user.city, 80, 'Mumbai'),
      sellerPhone: payload.showPhonePublicly === false ? '' : clampStr(user.phone, 32, ''),
      sellerEmail: payload.showEmailPublicly === false ? '' : clampStr(user.email, 160, ''),
      sellerVerified: isStaff || user.status === 'verified' || user.verificationStatus === 'approved',
      featured: false,
      isSponsored: false,
      isHomepagePromoted: false,
      moderationStatus: isStaff ? 'approved' : 'pending',
      status: payload.status === 'draft' ? 'draft' : 'active',
      views: 0,
      inquiriesCount: 0,
      isFreeListing: true,
      showPhonePublicly: payload.showPhonePublicly !== false,
      showEmailPublicly: payload.showEmailPublicly !== false,
      allowWhatsappContact: payload.allowWhatsappContact !== false,
      expiresAt: expiresIso,
      isDeleted: false,
      createdAt: nowIso,
    };

    if (record.title.length < 3) {
      throw new Error('Product title must be at least 3 characters.');
    }

    const sanitized = pickAllowedListingFields({
      ...record,
      updatedAt: nowIso,
    } as unknown as Record<string, unknown>);

    try {
      await setDoc(doc(db, 'listings', id), sanitized);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `listings/${id}`);
    }

    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: user.name,
      actorRole: user.role,
      userId: fbUser.uid,
      companyName: user.companyName,
      activityType: record.status === 'draft' ? 'LISTING_DRAFTED' : 'LISTING_CREATED',
      recordId: id,
      status: 'success',
      action: record.status === 'draft' ? 'LISTING_DRAFTED' : 'LISTING_CREATED',
      entityType: 'listing',
      entityId: id,
      details: `Posted "${record.title}" (${record.listingCode}) · ${record.quantity} ${record.unit} @ ₹${record.price.toLocaleString('en-IN')}.`,
    });

    const notifId = makeRecordId('notif-lst');
    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: fbUser.uid,
      title:
        record.moderationStatus === 'pending'
          ? `Listing Submitted · ${record.listingCode}`
          : `Listing Live · ${record.listingCode}`,
      message:
        record.moderationStatus === 'pending'
          ? `"${record.title}" was saved to Firestore and is queued for Admin moderation.`
          : `"${record.title}" is now published live on GLOBAL E-MARKETPLACE.`,
      timestamp: nowIso,
      read: false,
      type: 'system',
      targetRoute: `/listing/${id}`,
    }).catch(() => {});

    return record;
  },

  async createBulk(rows: CreateListingPayload[]): Promise<{
    created: MarketplaceListing[];
    errors: { rowIndex: number; message: string }[];
    createdCount: number;
    errorCount: number;
  }> {
    const created: MarketplaceListing[] = [];
    const errors: { rowIndex: number; message: string }[] = [];

    for (let i = 0; i < rows.length; i++) {
      try {
        const item = await this.create(rows[i]);
        created.push(item);
      } catch (err) {
        errors.push({
          rowIndex: i + 1,
          message: err instanceof Error ? err.message : 'Unable to save row.',
        });
      }
    }

    return {
      created,
      errors,
      createdCount: created.length,
      errorCount: errors.length,
    };
  },

  async update(id: string, updates: UpdateListingPayload): Promise<MarketplaceListing> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'lst');
    const ref = doc(db, 'listings', safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error('Listing not found in Firestore.');
    }

    const existing = snap.data() as MarketplaceListing;
    const isStaff = await isCurrentUserStaff();
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    const nowIso = new Date().toISOString();

    let nextCategoryPatch: Partial<MarketplaceListing> = {};
    if (updates.categorySlug && updates.categorySlug !== existing.categorySlug) {
      const cat = await resolveCategoryMeta(updates.categorySlug);
      nextCategoryPatch = {
        categoryId: cat.id,
        categorySlug: cat.slug,
        categoryName: cat.name,
        visualMotif: cat.motif,
      };
    }

    const safeUpdates: Record<string, unknown> = { ...updates, ...nextCategoryPatch };
    if (!isStaff) {
      delete safeUpdates.moderationStatus;
      delete safeUpdates.moderationNote;
      delete safeUpdates.featured;
      delete safeUpdates.isSponsored;
      delete safeUpdates.isHomepagePromoted;
    }

    const merged = pickAllowedListingFields({
      ...existing,
      ...safeUpdates,
      id: existing.id,
      sellerId: existing.sellerId,
      createdAt: existing.createdAt,
      updatedAt: nowIso,
    });

    try {
      await setDoc(ref, merged);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `listings/${safeId}`);
    }

    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || fbUser.displayName || 'User',
      actorRole: actor?.role || (isStaff ? 'admin' : 'seller'),
      activityType:
        updates.moderationStatus === 'approved'
          ? 'LISTING_APPROVED'
          : updates.moderationStatus === 'rejected'
          ? 'LISTING_REJECTED'
          : 'LISTING_UPDATED',
      recordId: safeId,
      status: 'success',
      action:
        updates.moderationStatus === 'approved'
          ? 'LISTING_APPROVED'
          : updates.moderationStatus === 'rejected'
          ? 'LISTING_REJECTED'
          : 'LISTING_UPDATED',
      entityType: 'listing',
      entityId: safeId,
      details: `Updated listing "${existing.title}" (${existing.listingCode})${updates.moderationStatus ? ` -> moderation: ${updates.moderationStatus}` : ''}.`,
    });

    if (updates.moderationStatus && existing.sellerId) {
      const modNotifId = makeRecordId('notif-mod');
      await setDoc(doc(db, 'notifications', modNotifId), {
        id: modNotifId,
        userId: existing.sellerId,
        title: `Listing ${updates.moderationStatus === 'approved' ? 'Approved' : 'Moderation Update'} · ${existing.listingCode}`,
        message:
          updates.moderationStatus === 'approved'
            ? `"${existing.title}" has been approved and is now live on the marketplace.`
            : `"${existing.title}" moderation status changed to ${updates.moderationStatus}.${updates.moderationNote ? ` Note: ${updates.moderationNote}` : ''}`,
        timestamp: nowIso,
        read: false,
        type: 'approval',
        targetRoute: `/listing/${safeId}`,
      }).catch(() => {});
    }

    return merged as unknown as MarketplaceListing;
  },

  async renew(id: string): Promise<MarketplaceListing> {
    const expiresAt = new Date(Date.now() + 45 * 24 * 3600 * 1000).toISOString();
    return this.update(id, { expiresAt, status: 'active' });
  },

  async report(
    id: string,
    payload: {
      reason: string;
      details: string;
      reporterName?: string;
      reporterEmail?: string;
    }
  ): Promise<ListingReport> {
    const safeId = toSafeId(id, 'lst');
    const listingSnap = await getDoc(doc(db, 'listings', safeId)).catch(() => null);
    const listing = listingSnap?.exists() ? (listingSnap.data() as MarketplaceListing) : null;
    const reportId = makeRecordId('rep');
    const fbUser = auth.currentUser;
    const report: ListingReport = stripUndefined({
      id: reportId,
      listingId: safeId,
      listingCode: listing?.listingCode || safeId,
      listingTitle: listing?.title || 'Marketplace Listing',
      sellerId: listing?.sellerId || '',
      sellerCompany: listing?.sellerCompany || '',
      reporterId: fbUser?.uid,
      reporterName: clampStr(payload.reporterName || fbUser?.displayName, 120, 'Marketplace User'),
      reporterEmail: clampStr(payload.reporterEmail || fbUser?.email, 160, ''),
      reason: clampStr(payload.reason, 160, 'Suspicious or inaccurate listing'),
      details: clampStr(payload.details, 1500, ''),
      status: 'open',
      createdAt: new Date().toISOString(),
    });

    try {
      await setDoc(doc(db, 'listingReports', reportId), report);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `listingReports/${reportId}`);
    }
    return report;
  },

  async remove(id: string, permanent = false): Promise<void> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'lst');
    const ref = doc(db, 'listings', safeId);
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    try {
      if (permanent) {
        await deleteDoc(ref);
      } else {
        const snap = await getDoc(ref);
        if (!snap.exists()) return;
        const existing = snap.data() as MarketplaceListing;
        const merged = pickAllowedListingFields({
          ...existing,
          isDeleted: true,
          status: 'paused',
          deletedAt: new Date().toISOString(),
          deletedBy: fbUser.uid,
          updatedAt: new Date().toISOString(),
        });
        await setDoc(ref, merged);
      }
      await logActivityToFirestore({
        actorId: fbUser.uid,
        actorName: actor?.name || 'User',
        actorRole: actor?.role || 'seller',
        activityType: permanent ? 'LISTING_PURGED' : 'LISTING_DELETED',
        recordId: safeId,
        status: 'success',
        action: permanent ? 'LISTING_PURGED' : 'LISTING_DELETED',
        entityType: 'listing',
        entityId: safeId,
        details: `${permanent ? 'Permanently purged' : 'Moved to recycle bin'} listing ${safeId}.`,
      });
    } catch (error) {
      handleFirestoreError(
        error,
        permanent ? OperationType.DELETE : OperationType.UPDATE,
        `listings/${safeId}`
      );
    }
  },
};
