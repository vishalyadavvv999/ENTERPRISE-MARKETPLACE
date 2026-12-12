import express from 'express';
import {
  type AuthenticatedRequest,
  ROLE_DEFAULT_PERMISSIONS,
  isStaffRole,
  optionalAuth,
  requireAuth,
} from '../middleware/auth.ts';
import { store } from '../db/store.ts';
import { computeUserEntitlements } from './monetizationRoutes.ts';
import { INDUSTRIAL_CATEGORIES } from '../../src/data/categories.ts';
import type {
  Category,
  ListingCondition,
  ListingReport,
  ListingType,
  MarketplaceListing,
} from '../../src/types/index.ts';

export const listingRouter = express.Router();

const VALID_TYPES = new Set<ListingType>(['scrap', 'machinery', 'equipment', 'surplus']);
const VALID_CONDITIONS = new Set<ListingCondition>([
  'New / Unused',
  'Used Operational',
  'Refurbished',
  'Industrial Scrap / Arising',
]);

const REPORT_RATE_BUCKET = new Map<string, number[]>();

function isListingExpired(listing: MarketplaceListing): boolean {
  if (!listing.expiresAt) return false;
  const expMs = Date.parse(listing.expiresAt);
  return Number.isFinite(expMs) && expMs < Date.now();
}

function redactListingPrivacy(
  listing: MarketplaceListing,
  viewer?: AuthenticatedRequest['authUser']
): MarketplaceListing {
  const isOwnerOrAdmin =
    Boolean(viewer) && (isStaffRole(viewer!.role) || viewer!.sub === listing.sellerId);
  if (isOwnerOrAdmin) return listing;
  return {
    ...listing,
    sellerPhone: listing.showPhonePublicly === false ? '' : listing.sellerPhone,
    sellerEmail: listing.showEmailPublicly === false ? '' : listing.sellerEmail,
  };
}

listingRouter.get('/listings', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const viewer = req.authUser;
  const q = String(req.query.q || '').trim().toLowerCase();
  const productName = String(req.query.productName || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim().toLowerCase();
  const subcategory = String(req.query.subcategory || '').trim().toLowerCase();
  const materialType = String(req.query.materialType || '').trim().toLowerCase();
  const manufacturer = String(req.query.manufacturer || '').trim().toLowerCase();
  const supplierType = String(req.query.supplierType || '').trim().toLowerCase();
  const city = String(req.query.city || '').trim().toLowerCase();
  const state = String(req.query.state || '').trim().toLowerCase();
  const country = String(req.query.country || '').trim().toLowerCase();
  const currency = String(req.query.currency || '').trim().toUpperCase();
  const tradeTerms = String(req.query.tradeTerms || '').trim().toUpperCase();
  const exporterOnly = String(req.query.exporterOnly || '').trim() === 'true';
  const listingType = String(req.query.listingType || '').trim().toLowerCase();
  const condition = String(req.query.condition || '').trim();
  const conditionGroup = String(req.query.conditionGroup || '').trim().toLowerCase();
  const sellerId = String(req.query.sellerId || '').trim();
  const featured = String(req.query.featured || '').trim();
  const sponsored = String(req.query.sponsored || '').trim();
  const verified = String(req.query.verified || '').trim();
  const status = String(req.query.status || 'active').trim().toLowerCase();
  const moderationStatus = String(req.query.moderationStatus || 'approved').trim().toLowerCase();
  const includeExpired = String(req.query.includeExpired || '').trim() === 'true';
  const minPrice = Number(req.query.minPrice || 0);
  const maxPrice = Number(req.query.maxPrice || 0);
  const minQuantity = Number(req.query.minQuantity || 0);
  const maxMoq = Number(req.query.maxMoq || 0);
  const recentDays = Number(req.query.recentDays || 0);
  const sort = String(req.query.sort || 'latest').trim();

  const needUsers = exporterOnly || Boolean(supplierType && supplierType !== 'all');
  let [items, allUsers] = await Promise.all([
    store.listListings(),
    needUsers ? store.listUsers() : Promise.resolve([]),
  ]);
  const exporterSellerIds = exporterOnly
    ? new Set(allUsers.filter((u) => Boolean(u.isExporter)).map((u) => u.id))
    : null;
  const userBusinessTypeMap = needUsers
    ? new Map(allUsers.map((u) => [u.id, (u.businessType || '').toLowerCase()]))
    : null;

  // Enforce moderation boundary: only authorized staff see all pending/rejected ads; owners see their own
  const viewerIsStaff = Boolean(viewer && isStaffRole(viewer.role));
  if (moderationStatus === 'all') {
    if (viewerIsStaff) {
      // staff see all moderation states
    } else if (viewer?.sub) {
      items = items.filter(
        (l) => (l.moderationStatus || 'approved') === 'approved' || l.sellerId === viewer.sub
      );
    } else {
      items = items.filter((l) => (l.moderationStatus || 'approved') === 'approved');
    }
  } else if (moderationStatus === 'pending' || moderationStatus === 'rejected') {
    if (viewerIsStaff) {
      items = items.filter((l) => (l.moderationStatus || 'approved') === moderationStatus);
    } else if (viewer?.sub) {
      items = items.filter(
        (l) =>
          (l.moderationStatus || 'approved') === moderationStatus && l.sellerId === viewer.sub
      );
    } else {
      items = [];
    }
  } else {
    items = items.filter((l) => (l.moderationStatus || 'approved') === moderationStatus);
  }

  if (status === 'expired') {
    items = items.filter((l) => isListingExpired(l));
  } else if (status === 'draft' || status === 'paused') {
    if (viewerIsStaff) {
      items = items.filter((l) => l.status === status);
    } else if (viewer?.sub) {
      items = items.filter((l) => l.status === status && l.sellerId === viewer.sub);
    } else {
      items = [];
    }
  } else if (status === 'all') {
    if (!viewerIsStaff) {
      items = items.filter(
        (l) =>
          l.status === 'active' ||
          l.status === 'sold' ||
          (Boolean(viewer?.sub) && l.sellerId === viewer!.sub)
      );
    }
  } else if (status) {
    items = items.filter((l) => l.status === status);
    if (status === 'active' && !includeExpired) {
      items = items.filter(
        (l) => !isListingExpired(l) || (viewer && (viewerIsStaff || viewer.sub === l.sellerId))
      );
    }
  }

  if (q) {
    items = items.filter(
      (l) =>
        l.title.toLowerCase().includes(q) ||
        l.categoryName.toLowerCase().includes(q) ||
        (l.subcategory || '').toLowerCase().includes(q) ||
        (l.materialType || '').toLowerCase().includes(q) ||
        (l.manufacturer || '').toLowerCase().includes(q) ||
        l.listingCode.toLowerCase().includes(q) ||
        l.city.toLowerCase().includes(q) ||
        l.state.toLowerCase().includes(q) ||
        (l.country || '').toLowerCase().includes(q) ||
        (l.countryOfOrigin || '').toLowerCase().includes(q) ||
        (l.hsCode || l.hsnCode || '').toLowerCase().includes(q) ||
        l.sellerCompany.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q)
    );
  }
  if (productName) {
    items = items.filter(
      (l) =>
        l.title.toLowerCase().includes(productName) ||
        (l.subcategory || '').toLowerCase().includes(productName) ||
        (l.materialType || '').toLowerCase().includes(productName)
    );
  }
  if (category && category !== 'all') {
    items = items.filter((l) => l.categorySlug.toLowerCase() === category);
  }
  if (subcategory && subcategory !== 'all') {
    items = items.filter((l) => (l.subcategory || '').toLowerCase().includes(subcategory));
  }
  if (materialType && materialType !== 'all') {
    items = items.filter((l) => (l.materialType || '').toLowerCase().includes(materialType));
  }
  if (manufacturer && manufacturer !== 'all') {
    items = items.filter((l) => {
      const specMake = (l.specifications || [])
        .filter((s) => /make|brand|manufacturer/i.test(s.label))
        .map((s) => s.value.toLowerCase())
        .join(' ');
      return (
        (l.manufacturer || '').toLowerCase().includes(manufacturer) ||
        specMake.includes(manufacturer) ||
        l.sellerCompany.toLowerCase().includes(manufacturer)
      );
    });
  }
  if (supplierType && supplierType !== 'all') {
    items = items.filter((l) => {
      const direct = (l.supplierType || '').toLowerCase();
      const sellerBiz = userBusinessTypeMap?.get(l.sellerId) || '';
      return direct.includes(supplierType) || sellerBiz.includes(supplierType);
    });
  }
  if (city && city !== 'all') {
    items = items.filter(
      (l) => l.city.toLowerCase().includes(city) || l.location.toLowerCase().includes(city)
    );
  }
  if (state && state !== 'all') {
    items = items.filter((l) => l.state.toLowerCase() === state);
  }
  if (country && country !== 'all') {
    items = items.filter(
      (l) =>
        (l.country || 'India').toLowerCase() === country ||
        (l.countryOfOrigin || '').toLowerCase() === country
    );
  }
  if (currency && currency !== 'ALL') {
    items = items.filter((l) => (l.currency || 'INR').toUpperCase() === currency);
  }
  if (tradeTerms && tradeTerms !== 'ALL') {
    items = items.filter((l) => (l.tradeTerms || 'Local').toUpperCase() === tradeTerms);
  }
  if (exporterOnly && exporterSellerIds) {
    items = items.filter(
      (l) =>
        exporterSellerIds.has(l.sellerId) ||
        Boolean(l.tradeTerms && l.tradeTerms !== 'Local') ||
        Boolean(l.country && l.country.toLowerCase() !== 'india')
    );
  }
  if (listingType && listingType !== 'all') {
    items = items.filter((l) => l.listingType === listingType);
  }
  if (condition && condition !== 'all') {
    items = items.filter((l) => l.condition === condition);
  }
  if (conditionGroup === 'new') {
    items = items.filter((l) => l.condition === 'New / Unused');
  } else if (conditionGroup === 'used') {
    items = items.filter(
      (l) => l.condition === 'Used Operational' || l.condition === 'Refurbished'
    );
  } else if (conditionGroup === 'scrap') {
    items = items.filter((l) => l.condition === 'Industrial Scrap / Arising');
  }
  if (sellerId) {
    items = items.filter((l) => l.sellerId === sellerId);
  }
  if (featured === 'true') {
    items = items.filter((l) => Boolean(l.featured));
  }
  if (sponsored === 'true') {
    items = items.filter((l) => Boolean(l.isSponsored));
  }
  if (verified === 'true') {
    items = items.filter((l) => Boolean(l.sellerVerified));
  }
  if (minPrice > 0) {
    items = items.filter((l) => l.price >= minPrice);
  }
  if (maxPrice > 0) {
    items = items.filter((l) => l.price <= maxPrice);
  }
  if (minQuantity > 0) {
    items = items.filter((l) => l.quantity >= minQuantity);
  }
  if (maxMoq > 0) {
    items = items.filter((l) => (l.moq ?? 1) <= maxMoq);
  }
  if (recentDays > 0) {
    const cutoff = Date.now() - recentDays * 86400 * 1000;
    items = items.filter((l) => Date.parse(l.createdAt) >= cutoff);
  }

  const nowMs = Date.now();
  const promoRank = (l: MarketplaceListing) => {
    const isBoosted = Boolean(l.boostedUntil && new Date(l.boostedUntil).getTime() > nowMs);
    const isActiveSponsored =
      Boolean(l.isSponsored) &&
      (!l.sponsoredUntil || new Date(l.sponsoredUntil).getTime() > nowMs);
    const isActiveFeatured =
      Boolean(l.featured) &&
      (!l.featuredUntil || new Date(l.featuredUntil).getTime() > nowMs);
    return (isActiveSponsored ? 4 : 0) + (isBoosted ? 3 : 0) + (isActiveFeatured ? 1 : 0);
  };

  if (sort === 'price_asc') {
    items.sort((a, b) => a.price - b.price);
  } else if (sort === 'price_desc') {
    items.sort((a, b) => b.price - a.price);
  } else if (sort === 'most_viewed') {
    items.sort((a, b) => (b.views || 0) - (a.views || 0));
  } else if (sort === 'relevance') {
    const kw = productName || q;
    const relevanceScore = (l: MarketplaceListing) => {
      let score = promoRank(l) * 4 + (l.sellerVerified ? 8 : 0) + (l.featured ? 5 : 0);
      if (kw) {
        const t = l.title.toLowerCase();
        if (t === kw) score += 60;
        else if (t.startsWith(kw)) score += 40;
        else if (t.includes(kw)) score += 25;
        if (l.categoryName.toLowerCase().includes(kw)) score += 15;
        if ((l.manufacturer || '').toLowerCase().includes(kw)) score += 12;
      }
      return score;
    };
    items.sort((a, b) => {
      const diff = relevanceScore(b) - relevanceScore(a);
      if (diff !== 0) return diff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  } else {
    items.sort((a, b) => {
      const rankDiff = promoRank(b) - promoRank(a);
      if (rankDiff !== 0) return rankDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  const redacted = items.map((item) => redactListingPrivacy(item, viewer));
  res.json({ listings: redacted, total: redacted.length });
});

listingRouter.get('/listings/:id', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const viewer = req.authUser;
  const id = String(req.params.id || '').trim();
  const existing = await store.findListingById(id);

  if (!existing || existing.isDeleted) {
    res.status(404).json({ message: 'Product listing not found.' });
    return;
  }

  const isOwnerOrAdmin =
    Boolean(viewer) && (isStaffRole(viewer!.role) || viewer!.sub === existing.sellerId);
  if ((existing.status === 'draft' || existing.status === 'paused') && !isOwnerOrAdmin) {
    res.status(404).json({ message: 'Product listing not found.' });
    return;
  }
  if ((existing.moderationStatus || 'approved') !== 'approved' && !isOwnerOrAdmin) {
    res.status(404).json({ message: 'Product listing is awaiting moderation review.' });
    return;
  }

  const trackView =
    String(req.query.trackView || 'true') !== 'false' &&
    existing.status === 'active' &&
    (existing.moderationStatus || 'approved') === 'approved';
  const listing = trackView ? (await store.incrementListingViews(id)) || existing : existing;

  res.json({ listing: redactListingPrivacy(listing, viewer) });
});

function buildValidatedListing(
  rawBody: Record<string, unknown>,
  user: {
    id: string;
    name: string;
    companyName: string;
    city: string;
    state: string;
    country?: string;
    phone: string;
    email: string;
    gstin: string;
    status: string;
    role: string;
    verificationStatus?: string;
    showPhonePublicly?: boolean;
    showEmailPublicly?: boolean;
    allowWhatsappContact?: boolean;
  },
  categories: Category[],
  isFree: boolean,
  seq: number
): { listing?: MarketplaceListing; error?: string } {
  const title = String(rawBody?.title || '').trim();
  const categorySlug = String(rawBody?.categorySlug || 'machinery').trim().toLowerCase();
  const availableCategories = categories.length > 0 ? categories : INDUSTRIAL_CATEGORIES;
  const matchedCat =
    availableCategories.find(
      (c) =>
        c.slug === categorySlug ||
        c.name.toLowerCase() === categorySlug ||
        (c.primaryGroup || '').toLowerCase() === categorySlug
    ) || availableCategories[0];

  const rawType = String(rawBody?.listingType || matchedCat.listingType) as ListingType;
  const listingType: ListingType = VALID_TYPES.has(rawType) ? rawType : matchedCat.listingType;

  const rawCond = String(rawBody?.condition || 'Used Operational') as ListingCondition;
  const condition: ListingCondition = VALID_CONDITIONS.has(rawCond)
    ? rawCond
    : 'Used Operational';

  const rawStatus = String(rawBody?.status || 'active').trim().toLowerCase();
  const initialStatus: MarketplaceListing['status'] = rawStatus === 'draft' ? 'draft' : 'active';
  const price = Number(rawBody?.price || 0);
  const quantity = Math.max(0, Number(rawBody?.quantity ?? 1));
  const minStockAlert = Math.max(0, Math.round(Number(rawBody?.minStockAlert ?? 2)));
  const sku = String(rawBody?.sku || '').trim().toUpperCase().slice(0, 40);
  const priceUnit = String(rawBody?.priceUnit || 'Total Lot').trim();
  const unit = String(rawBody?.unit || 'Unit').trim();
  const negotiable = rawBody?.negotiable !== false;
  const city = String(rawBody?.city || user.city || 'Pune').trim();
  const state = String(rawBody?.state || user.state || 'Maharashtra').trim();
  const country = String(rawBody?.country || user.country || 'India').trim() || 'India';
  const countryOfOrigin = String(rawBody?.countryOfOrigin || country).trim() || country;
  const location = String(rawBody?.location || '').trim() || `${city}, ${state}`;
  const hsnCode = String(
    rawBody?.hsCode || rawBody?.hsnCode || matchedCat.hsnChapter.slice(0, 4)
  ).trim();
  const moq = Math.max(1, Number(rawBody?.moq ?? 1) || 1);
  const deliveryLeadTime = String(rawBody?.deliveryLeadTime || '7-14 Days').trim().slice(0, 80);
  const rawCurrency = String(rawBody?.currency || 'INR').trim().toUpperCase();
  const currency = ['INR', 'USD', 'EUR', 'GBP', 'AED'].includes(rawCurrency) ? rawCurrency : 'INR';
  const rawTerms = String(rawBody?.tradeTerms || 'Local').trim();
  const tradeTerms = (['FOB', 'CIF', 'EXW', 'CFR', 'DDP', 'Local'].includes(rawTerms)
    ? rawTerms
    : 'Local') as MarketplaceListing['tradeTerms'];
  const subcategory = String(rawBody?.subcategory || '').trim();
  const materialType = String(rawBody?.materialType || '').trim();
  const manufacturer = String(rawBody?.manufacturer || '').trim().slice(0, 100);
  const supplierType = String(rawBody?.supplierType || '').trim().slice(0, 80);
  const gstNumber = String(rawBody?.gstNumber || user.gstin || '').trim().toUpperCase();
  const gstApplicable = rawBody?.gstApplicable !== false;
  const description = String(rawBody?.description || '').trim();

  if (!title || title.length < 5) {
    return { error: 'Product title must be at least 5 characters.' };
  }
  if (initialStatus !== 'draft' && (!Number.isFinite(price) || price <= 0)) {
    return { error: 'Asking price must be a positive number.' };
  }
  if (initialStatus === 'draft' && (!Number.isFinite(price) || price < 0)) {
    return { error: 'Draft asking price cannot be negative.' };
  }
  if (initialStatus !== 'draft' && (!description || description.length < 10)) {
    return { error: 'Product description must be at least 10 characters.' };
  }

  const rawSpecs = Array.isArray(rawBody?.specifications) ? rawBody.specifications : [];
  const specifications = rawSpecs
    .filter(
      (s: unknown) =>
        s &&
        typeof s === 'object' &&
        typeof (s as { label?: unknown }).label === 'string' &&
        typeof (s as { value?: unknown }).value === 'string'
    )
    .map((s: { label: string; value: string }) => ({
      label: s.label.trim().slice(0, 60),
      value: s.value.trim().slice(0, 120),
    }))
    .filter((s: { label: string; value: string }) => s.label && s.value)
    .slice(0, 12);

  const rawImages = Array.isArray(rawBody?.images) ? rawBody.images : [];
  const images = rawImages
    .map((img: unknown) => String(img).trim())
    .filter(
      (img: string) =>
        img.startsWith('/uploads/') || img.startsWith('/src/assets/images/')
    )
    .slice(0, 6);

  const rawDocuments = Array.isArray(rawBody?.documents) ? rawBody.documents : [];
  const documents = rawDocuments
    .filter(
      (d: unknown) =>
        d &&
        typeof d === 'object' &&
        typeof (d as { url?: unknown }).url === 'string' &&
        String((d as { url: string }).url).startsWith('/uploads/')
    )
    .map((d: { name?: unknown; url: string }) => ({
      name: String(d.name || 'Specification Document').trim().slice(0, 100),
      url: d.url,
    }))
    .slice(0, 6);

  const isUserVerified =
    user.verificationStatus === 'approved' || user.status === 'verified';
  const showPhonePublicly =
    typeof rawBody?.showPhonePublicly === 'boolean'
      ? rawBody.showPhonePublicly
      : user.showPhonePublicly !== false;
  const showEmailPublicly =
    typeof rawBody?.showEmailPublicly === 'boolean'
      ? rawBody.showEmailPublicly
      : user.showEmailPublicly !== false;
  const allowWhatsappContact =
    typeof rawBody?.allowWhatsappContact === 'boolean'
      ? rawBody.allowWhatsappContact
      : user.allowWhatsappContact !== false;

  const now = Date.now();
  const listing: MarketplaceListing = {
    id: `lst-${now}-${seq}`,
    listingCode: `GEA-MKT-${seq}`,
    title,
    categoryId: matchedCat.id,
    categorySlug: matchedCat.slug,
    categoryName: matchedCat.name,
    subcategory,
    materialType,
    ...(manufacturer ? { manufacturer } : {}),
    ...(supplierType ? { supplierType } : {}),
    listingType,
    condition,
    price: Math.round(Math.max(0, price)),
    priceUnit,
    negotiable,
    quantity,
    unit,
    city,
    state,
    country,
    countryOfOrigin,
    location,
    hsnCode,
    hsCode: hsnCode,
    moq,
    deliveryLeadTime,
    currency,
    tradeTerms,
    gstNumber,
    gstApplicable,
    description: description || `${title} — draft inventory specification`,
    specifications,
    images,
    documents,
    sku: sku || `SKU-${seq}`,
    minStockAlert,
    visualMotif: matchedCat.motif,
    sellerId: user.id,
    sellerName: user.name,
    sellerCompany: user.companyName,
    sellerCity: user.city,
    sellerPhone: user.phone,
    sellerEmail: user.email,
    sellerVerified: isUserVerified,
    featured: false,
    isSponsored: false,
    isHomepagePromoted: false,
    moderationStatus: isStaffRole(user.role) ? 'approved' : 'pending',
    status: initialStatus,
    views: 0,
    inquiriesCount: 0,
    isFreeListing: isFree,
    showPhonePublicly,
    showEmailPublicly,
    allowWhatsappContact,
    expiresAt: new Date(now + 30 * 86400 * 1000).toISOString(),
    auctionSubmissionStatus: 'none',
    isDeleted: false,
    createdAt: new Date(now).toISOString(),
  };

  return { listing };
}

listingRouter.post('/listings', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const user = await store.findUserById(req.authUser.sub);
  if (!user) {
    res.status(401).json({ message: 'Account not found.' });
    return;
  }
  const staffPerms = isStaffRole(user.role)
    ? Array.isArray(user.permissions) && user.permissions.length > 0
      ? user.permissions
      : ROLE_DEFAULT_PERMISSIONS[user.role] || []
    : [];
  const canCreateListing =
    user.role === 'seller' ||
    user.role === 'both' ||
    user.role === 'admin' ||
    staffPerms.includes('moderate_listings');
  if (!canCreateListing) {
    res.status(403).json({
      message:
        user.role === 'buyer'
          ? 'Buyer-only accounts cannot post seller product ads. Register or use a Seller or Buyer + Seller account.'
          : 'Your departmental staff role does not have permission to post marketplace ads.',
    });
    return;
  }

  const [settings, entitlements, categories, allListings] = await Promise.all([
    store.getSettings(),
    computeUserEntitlements(user),
    store.listCategories(),
    store.listListings({ includeDeleted: true }),
  ]);
  if (
    !settings.freeLaunchPhase &&
    !isStaffRole(user.role) &&
    entitlements.activeListingsCount + 1 > entitlements.totalAllowedListings
  ) {
    res.status(402).json({
      code: 'LISTING_LIMIT_REACHED',
      activeCount: entitlements.activeListingsCount,
      allowedLimit: entitlements.totalAllowedListings,
      message: `Active listing quota reached (${entitlements.activeListingsCount}/${entitlements.totalAllowedListings}). Upgrade your Seller Membership or purchase an Extra Listing Package to post more inventory.`,
    });
    return;
  }

  const isFree =
    settings.freeLaunchPhase || entitlements.activeListingsCount < entitlements.freeListingLimit;
  const seq = 101 + allListings.length + Math.floor(Math.random() * 50);

  const result = buildValidatedListing(
    (req.body || {}) as Record<string, unknown>,
    user,
    categories,
    isFree,
    seq
  );

  if (result.error || !result.listing) {
    res.status(400).json({ message: result.error || 'Invalid listing details.' });
    return;
  }

  await store.createListing(result.listing);
  await store.logActivity({
    actorId: user.id,
    actorName: user.companyName,
    actorRole: user.role,
    action: result.listing.status === 'draft' ? 'LISTING_DRAFTED' : 'LISTING_CREATED',
    entityType: 'listing',
    entityId: result.listing.listingCode,
    details: `${result.listing.status === 'draft' ? 'Saved draft' : 'Published'} ${result.listing.listingType} listing "${result.listing.title}" (${result.listing.listingCode}) · moderation=${result.listing.moderationStatus}.`,
  });
  if (result.listing.status === 'active' && result.listing.moderationStatus === 'pending') {
    await store.createNotification({
      recipientRoles: ['admin', 'support_staff', 'auction_manager'],
      title: `New Listing Pending Moderation: ${result.listing.listingCode}`,
      message: `${user.companyName} posted "${result.listing.title}" for free marketplace moderation.`,
      type: 'approval',
      targetRoute: '/dashboard/admin?tab=listings',
      listingId: result.listing.id,
      entityType: 'listing',
      entityId: result.listing.id,
    });
  }
  res.status(201).json({ listing: result.listing });
});

listingRouter.post('/listings/bulk', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const user = await store.findUserById(req.authUser.sub);
  if (!user) {
    res.status(401).json({ message: 'Account not found.' });
    return;
  }
  const bulkPerms = isStaffRole(user.role)
    ? Array.isArray(user.permissions) && user.permissions.length > 0
      ? user.permissions
      : ROLE_DEFAULT_PERMISSIONS[user.role] || []
    : [];
  const canBulkUpload =
    user.role === 'seller' ||
    user.role === 'both' ||
    user.role === 'admin' ||
    bulkPerms.includes('moderate_listings');
  if (!canBulkUpload) {
    res.status(403).json({
      message:
        user.role === 'buyer'
          ? 'Buyer-only accounts cannot bulk-upload seller listings. Use a Seller or Buyer + Seller account.'
          : 'Your departmental staff role does not have permission to bulk-upload listings.',
    });
    return;
  }

  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (rows.length === 0 || rows.length > 100) {
    res.status(400).json({ message: 'Provide between 1 and 100 rows for bulk upload.' });
    return;
  }

  const [settings, entitlements, categories, allListings] = await Promise.all([
    store.getSettings(),
    computeUserEntitlements(user),
    store.listCategories(),
    store.listListings({ includeDeleted: true }),
  ]);
  if (
    !settings.freeLaunchPhase &&
    !isStaffRole(user.role) &&
    entitlements.activeListingsCount + rows.length > entitlements.totalAllowedListings
  ) {
    res.status(402).json({
      code: 'LISTING_LIMIT_REACHED',
      activeCount: entitlements.activeListingsCount,
      allowedLimit: entitlements.totalAllowedListings,
      message: `Bulk upload exceeds active listing quota (${entitlements.activeListingsCount} active + ${rows.length} new > ${entitlements.totalAllowedListings} allowed). Activate a Bulk Listing Package or upgrade your Seller Membership.`,
    });
    return;
  }

  const isFree =
    settings.freeLaunchPhase || entitlements.activeListingsCount < entitlements.freeListingLimit;
  const baseCount = allListings.length;

  const created: MarketplaceListing[] = [];
  const errors: { rowIndex: number; message: string }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const seq = 1000 + baseCount + i;
    const result = buildValidatedListing(
      (rows[i] || {}) as Record<string, unknown>,
      user,
      categories,
      isFree,
      seq
    );
    if (result.error || !result.listing) {
      errors.push({ rowIndex: i + 1, message: result.error || 'Invalid row data.' });
      continue;
    }
    await store.createListing(result.listing);
    created.push(result.listing);
  }

  if (created.length > 0) {
    await store.logActivity({
      actorId: user.id,
      actorName: user.companyName,
      actorRole: user.role,
      action: 'LISTINGS_BULK_IMPORTED',
      entityType: 'listing',
      entityId: `${created.length} items`,
      details: `Bulk uploaded ${created.length} industrial marketplace ad(s).`,
    });
  }

  res.status(created.length > 0 ? 201 : 400).json({
    created,
    errors,
    createdCount: created.length,
    errorCount: errors.length,
  });
});

listingRouter.patch('/listings/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const id = String(req.params.id || '').trim();
  const existing = await store.findListingById(id);
  if (!existing || existing.isDeleted) {
    res.status(404).json({ message: 'Listing not found.' });
    return;
  }

  const dbActor = isStaffRole(req.authUser.role) ? await store.findUserById(req.authUser.sub) : null;
  const effectivePerms = dbActor
    ? Array.isArray(dbActor.permissions) && dbActor.permissions.length > 0
      ? dbActor.permissions
      : ROLE_DEFAULT_PERMISSIONS[dbActor.role] || []
    : [];
  const canModerate =
    req.authUser.role === 'admin' ||
    (Boolean(dbActor && dbActor.status !== 'suspended') &&
      effectivePerms.includes('moderate_listings'));

  if (existing.sellerId !== req.authUser.sub && !canModerate) {
    res.status(403).json({ message: 'You can only modify your own listings.' });
    return;
  }

  const updates: Partial<MarketplaceListing> = {};
  if (typeof req.body?.title === 'string' && req.body.title.trim()) {
    updates.title = req.body.title.trim();
  }
  if (typeof req.body?.categorySlug === 'string' && req.body.categorySlug.trim()) {
    const categories = await store.listCategories();
    const matched = categories.find((c) => c.slug === req.body.categorySlug.trim());
    if (matched) {
      updates.categoryId = matched.id;
      updates.categorySlug = matched.slug;
      updates.categoryName = matched.name;
      updates.listingType = matched.listingType;
      updates.visualMotif = matched.motif;
    }
  }
  if (typeof req.body?.subcategory === 'string') {
    updates.subcategory = req.body.subcategory.trim();
  }
  if (typeof req.body?.materialType === 'string') {
    updates.materialType = req.body.materialType.trim();
  }
  if (typeof req.body?.manufacturer === 'string') {
    updates.manufacturer = req.body.manufacturer.trim().slice(0, 100);
  }
  if (typeof req.body?.supplierType === 'string') {
    updates.supplierType = req.body.supplierType.trim().slice(0, 80);
  }
  if (typeof req.body?.condition === 'string' && VALID_CONDITIONS.has(req.body.condition as ListingCondition)) {
    updates.condition = req.body.condition as ListingCondition;
  }
  if (typeof req.body?.description === 'string' && req.body.description.trim()) {
    updates.description = req.body.description.trim();
  }
  if (typeof req.body?.price === 'number' && Number.isFinite(req.body.price) && req.body.price >= 0) {
    updates.price = Math.round(req.body.price);
  }
  if (typeof req.body?.priceUnit === 'string' && req.body.priceUnit.trim()) {
    updates.priceUnit = req.body.priceUnit.trim();
  }
  if (typeof req.body?.quantity === 'number' && Number.isFinite(req.body.quantity) && req.body.quantity >= 0) {
    updates.quantity = req.body.quantity;
  }
  if (typeof req.body?.minStockAlert === 'number' && Number.isFinite(req.body.minStockAlert) && req.body.minStockAlert >= 0) {
    updates.minStockAlert = Math.round(req.body.minStockAlert);
  }
  if (typeof req.body?.sku === 'string') {
    updates.sku = req.body.sku.trim().toUpperCase().slice(0, 40);
  }
  if (typeof req.body?.unit === 'string' && req.body.unit.trim()) {
    updates.unit = req.body.unit.trim();
  }
  if (typeof req.body?.city === 'string' && req.body.city.trim()) {
    updates.city = req.body.city.trim();
  }
  if (typeof req.body?.state === 'string' && req.body.state.trim()) {
    updates.state = req.body.state.trim();
  }
  if (typeof req.body?.country === 'string' && req.body.country.trim()) {
    updates.country = req.body.country.trim();
  }
  if (typeof req.body?.countryOfOrigin === 'string' && req.body.countryOfOrigin.trim()) {
    updates.countryOfOrigin = req.body.countryOfOrigin.trim();
  }
  if (typeof req.body?.location === 'string' && req.body.location.trim()) {
    updates.location = req.body.location.trim();
  }
  if (typeof req.body?.hsnCode === 'string') {
    updates.hsnCode = req.body.hsnCode.trim();
    updates.hsCode = req.body.hsnCode.trim();
  }
  if (typeof req.body?.hsCode === 'string') {
    updates.hsCode = req.body.hsCode.trim();
    updates.hsnCode = req.body.hsCode.trim();
  }
  if (typeof req.body?.moq === 'number' && Number.isFinite(req.body.moq) && req.body.moq >= 1) {
    updates.moq = Math.round(req.body.moq);
  }
  if (typeof req.body?.deliveryLeadTime === 'string') {
    updates.deliveryLeadTime = req.body.deliveryLeadTime.trim().slice(0, 80);
  }
  if (typeof req.body?.currency === 'string') {
    const cur = req.body.currency.trim().toUpperCase();
    if (['INR', 'USD', 'EUR', 'GBP', 'AED'].includes(cur)) {
      updates.currency = cur;
    }
  }
  if (typeof req.body?.tradeTerms === 'string') {
    const terms = req.body.tradeTerms.trim();
    if (['FOB', 'CIF', 'EXW', 'CFR', 'DDP', 'Local'].includes(terms)) {
      updates.tradeTerms = terms as MarketplaceListing['tradeTerms'];
    }
  }
  if (typeof req.body?.gstApplicable === 'boolean') {
    updates.gstApplicable = req.body.gstApplicable;
  }
  if (typeof req.body?.negotiable === 'boolean') {
    updates.negotiable = req.body.negotiable;
  }
  if (typeof req.body?.showPhonePublicly === 'boolean') {
    updates.showPhonePublicly = req.body.showPhonePublicly;
  }
  if (typeof req.body?.showEmailPublicly === 'boolean') {
    updates.showEmailPublicly = req.body.showEmailPublicly;
  }
  if (typeof req.body?.allowWhatsappContact === 'boolean') {
    updates.allowWhatsappContact = req.body.allowWhatsappContact;
  }
  if (Array.isArray(req.body?.specifications)) {
    updates.specifications = req.body.specifications
      .filter((s: { label?: unknown; value?: unknown }) => s && typeof s.label === 'string' && typeof s.value === 'string')
      .map((s: { label: string; value: string }) => ({
        label: s.label.trim().slice(0, 60),
        value: s.value.trim().slice(0, 120),
      }))
      .filter((s: { label: string; value: string }) => s.label && s.value)
      .slice(0, 12);
  }
  if (Array.isArray(req.body?.images)) {
    updates.images = req.body.images
      .map((img: unknown) => String(img).trim())
      .filter((img: string) => img.startsWith('/uploads/') || img.startsWith('/src/assets/images/'))
      .slice(0, 6);
  }
  if (Array.isArray(req.body?.documents)) {
    updates.documents = req.body.documents
      .filter(
        (d: unknown) =>
          d &&
          typeof d === 'object' &&
          typeof (d as { url?: unknown }).url === 'string' &&
          String((d as { url: string }).url).startsWith('/uploads/')
      )
      .map((d: { name?: unknown; url: string }) => ({
        name: String(d.name || 'Specification Document').trim().slice(0, 100),
        url: d.url,
      }))
      .slice(0, 6);
  }
  if (
    req.body?.status === 'active' ||
    req.body?.status === 'sold' ||
    req.body?.status === 'paused' ||
    req.body?.status === 'draft'
  ) {
    if (req.body.status === 'active') {
      const nextPrice = updates.price ?? existing.price;
      const nextDesc = updates.description ?? existing.description;
      if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
        res.status(400).json({ message: 'Asking price must be greater than zero before publishing.' });
        return;
      }
      if (!nextDesc || nextDesc.length < 10) {
        res.status(400).json({ message: 'Description must be at least 10 characters before publishing.' });
        return;
      }
    }
    updates.status = req.body.status;
  }
  if (canModerate) {
    if (typeof req.body?.featured === 'boolean') {
      updates.featured = req.body.featured;
    }
    if (typeof req.body?.isSponsored === 'boolean') {
      updates.isSponsored = req.body.isSponsored;
    }
    if (typeof req.body?.isHomepagePromoted === 'boolean') {
      updates.isHomepagePromoted = req.body.isHomepagePromoted;
    }
    if (
      req.body?.moderationStatus === 'approved' ||
      req.body?.moderationStatus === 'pending' ||
      req.body?.moderationStatus === 'rejected'
    ) {
      updates.moderationStatus = req.body.moderationStatus;
    }
    if (typeof req.body?.moderationNote === 'string') {
      updates.moderationNote = req.body.moderationNote.trim().slice(0, 300);
    }
  }

  const updated = await store.updateListing(id, updates);

  if (existing.status === 'draft' && updates.status === 'active') {
    await store.logActivity({
      actorId: req.authUser.sub,
      actorName: existing.sellerCompany || req.authUser.email,
      actorRole: req.authUser.role,
      action: 'LISTING_PUBLISHED',
      entityType: 'listing',
      entityId: existing.listingCode,
      details: `Published draft listing "${existing.title}" (${existing.listingCode}) to marketplace.`,
    });
    if ((updated?.moderationStatus || existing.moderationStatus) === 'pending') {
      await store.createNotification({
        recipientRoles: ['admin', 'support_staff', 'auction_manager'],
        title: `Draft Listing Published: ${existing.listingCode}`,
        message: `${existing.sellerCompany} published "${existing.title}" for moderation review.`,
        type: 'approval',
        targetRoute: '/dashboard/admin?tab=marketplace',
        listingId: existing.id,
        entityType: 'listing',
        entityId: existing.id,
      });
    }
  } else if (typeof updates.quantity === 'number' && updates.quantity !== existing.quantity) {
    await store.logActivity({
      actorId: req.authUser.sub,
      actorName: existing.sellerCompany || req.authUser.email,
      actorRole: req.authUser.role,
      action: 'STOCK_UPDATED',
      entityType: 'listing',
      entityId: existing.listingCode,
      details: `Updated stock quantity for "${existing.title}" from ${existing.quantity} to ${updates.quantity} ${updates.unit || existing.unit}.`,
    });
  } else if (!(canModerate && updates.moderationStatus) && Object.keys(updates).length > 0) {
    await store.logActivity({
      actorId: req.authUser.sub,
      actorName: existing.sellerCompany || req.authUser.email,
      actorRole: req.authUser.role,
      userId: req.authUser.sub,
      userRole: req.authUser.role,
      companyName: existing.sellerCompany,
      activityType: 'LISTING_UPDATED',
      recordId: existing.listingCode,
      status: 'success',
      action: 'LISTING_UPDATED',
      entityType: 'listing',
      entityId: existing.listingCode,
      details: `Updated product listing "${updated?.title || existing.title}" (${existing.listingCode}).`,
    });
  }

  if (canModerate && updates.moderationStatus) {
    await store.logActivity({
      actorId: req.authUser.sub,
      actorName: req.authUser.email,
      actorRole: req.authUser.role,
      action: `LISTING_MODERATION_${updates.moderationStatus.toUpperCase()}`,
      entityType: 'listing',
      entityId: existing.listingCode,
      details: `Set ${existing.listingCode} moderation status to ${updates.moderationStatus}.`,
    });
    await store.createNotification({
      recipientUserId: existing.sellerId,
      title: `Listing ${updates.moderationStatus.toUpperCase()}: ${existing.listingCode}`,
      message: `Your product "${existing.title}" has been marked "${updates.moderationStatus}".${updates.moderationNote ? ` Note: ${updates.moderationNote}` : ''}`,
      type: 'approval',
      targetRoute: `/listing/${existing.id}`,
      listingId: existing.id,
      entityType: 'listing',
      entityId: existing.id,
    });
  }
  res.json({ listing: updated });
});

listingRouter.post('/listings/:id/renew', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const id = String(req.params.id || '').trim();
  const existing = await store.findListingById(id);
  if (!existing || existing.isDeleted) {
    res.status(404).json({ message: 'Listing not found.' });
    return;
  }
  if (existing.sellerId !== req.authUser.sub && !isStaffRole(req.authUser.role)) {
    res.status(403).json({ message: 'You can only renew your own listings.' });
    return;
  }

  const nextExpiry = new Date(Date.now() + 30 * 86400 * 1000).toISOString();
  const updated = await store.updateListing(id, {
    status: 'active',
    expiresAt: nextExpiry,
  });

  await store.logActivity({
    actorId: req.authUser.sub,
    actorName: req.authUser.email,
    actorRole: req.authUser.role,
    action: 'LISTING_RENEWED',
    entityType: 'listing',
    entityId: existing.listingCode,
    details: `Renewed "${existing.title}" (${existing.listingCode}) for 30 days until ${nextExpiry.slice(0, 10)}.`,
  });

  res.json({ listing: updated });
});

listingRouter.post('/listings/:id/report', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const listing = await store.findListingById(id);
  if (!listing || listing.isDeleted) {
    res.status(404).json({ message: 'Product listing not found.' });
    return;
  }

  const ipKey = req.ip || 'unknown';
  const now = Date.now();
  const recent = (REPORT_RATE_BUCKET.get(ipKey) || []).filter((ts) => now - ts < 10 * 60 * 1000);
  if (recent.length >= 5) {
    res.status(429).json({ message: 'Too many report submissions. Please wait a few minutes.' });
    return;
  }

  const reason = String(req.body?.reason || '').trim().slice(0, 120);
  const details = String(req.body?.details || '').trim().slice(0, 1000);
  let reporterName = String(req.body?.reporterName || '').trim().slice(0, 100);
  let reporterEmail = String(req.body?.reporterEmail || '').trim().toLowerCase().slice(0, 120);

  if (req.authUser?.sub) {
    const authAccount = await store.findUserById(req.authUser.sub);
    if (authAccount) {
      if (!reporterName) reporterName = authAccount.name;
      if (!reporterEmail) reporterEmail = authAccount.email;
    }
  }

  if (!reason || reason.length < 3) {
    res.status(400).json({ message: 'Please choose or enter a valid report reason.' });
    return;
  }
  if (!reporterName || reporterName.length < 2) {
    res.status(400).json({ message: 'Please provide your name.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterEmail)) {
    res.status(400).json({ message: 'Please provide a valid email address.' });
    return;
  }

  const existingReports = await store.listListingReports();
  const duplicateOpen = existingReports.find(
    (r) =>
      r.listingId === listing.id &&
      r.status === 'open' &&
      r.reporterEmail.toLowerCase() === reporterEmail
  );
  if (duplicateOpen) {
    res.status(409).json({ message: 'You already have an open report under review for this listing.' });
    return;
  }

  recent.push(now);
  REPORT_RATE_BUCKET.set(ipKey, recent);

  const report: ListingReport = {
    id: `rep-${now}-${Math.floor(100 + Math.random() * 900)}`,
    listingId: listing.id,
    listingCode: listing.listingCode,
    listingTitle: listing.title,
    sellerId: listing.sellerId,
    sellerCompany: listing.sellerCompany,
    reporterId: req.authUser?.sub || '',
    reporterName,
    reporterEmail,
    reason,
    details,
    status: 'open',
    createdAt: new Date(now).toISOString(),
  };

  await store.createListingReport(report);
  await store.logActivity({
    actorId: req.authUser?.sub || 'guest',
    actorName: reporterName,
    actorRole: req.authUser?.role || 'buyer',
    action: 'LISTING_REPORTED',
    entityType: 'report',
    entityId: listing.listingCode,
    details: `Reported ${listing.listingCode} (${listing.title}) for: ${reason}.`,
  });
  await store.createNotification({
    recipientRoles: ['admin', 'support_staff'],
    title: `Listing Flagged for Review: ${listing.listingCode}`,
    message: `${reporterName} reported "${listing.title}" (${reason}).`,
    type: 'approval',
    targetRoute: '/dashboard/admin?tab=reports',
    listingId: listing.id,
    entityType: 'report',
    entityId: report.id,
  });

  res.status(201).json({ report });
});

listingRouter.delete('/listings/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const id = String(req.params.id || '').trim();
  const existing = await store.findListingById(id);
  if (!existing) {
    res.status(404).json({ message: 'Listing not found.' });
    return;
  }
  const dbDelActor = isStaffRole(req.authUser.role)
    ? await store.findUserById(req.authUser.sub)
    : null;
  const delPerms = dbDelActor
    ? Array.isArray(dbDelActor.permissions) && dbDelActor.permissions.length > 0
      ? dbDelActor.permissions
      : ROLE_DEFAULT_PERMISSIONS[dbDelActor.role] || []
    : [];
  const canModerateDel =
    req.authUser.role === 'admin' ||
    (Boolean(dbDelActor && dbDelActor.status !== 'suspended') &&
      delPerms.includes('moderate_listings'));

  if (existing.sellerId !== req.authUser.sub && !canModerateDel) {
    res.status(403).json({ message: 'You can only delete your own listings.' });
    return;
  }

  const permanent = String(req.query.permanent || '') === 'true' && canModerateDel;
  if (permanent) {
    await store.deleteListing(id);
  } else {
    await store.softDeleteListing(id, req.authUser.sub);
  }

  await store.logActivity({
    actorId: req.authUser.sub,
    actorName: req.authUser.email,
    actorRole: req.authUser.role,
    action: permanent ? 'LISTING_PERMANENTLY_DELETED' : 'LISTING_MOVED_TO_RECYCLE_BIN',
    entityType: 'listing',
    entityId: existing.listingCode,
    details: `${permanent ? 'Permanently deleted' : 'Moved to Recycle Bin'} listing "${existing.title}" (${existing.listingCode}).`,
  });
  res.json({ ok: true, softDeleted: !permanent });
});
