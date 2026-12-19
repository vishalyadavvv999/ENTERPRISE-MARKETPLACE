import type { MarketplaceListing } from '../types/index.ts';

export const MAX_LISTING_PAYLOAD_BYTES = 900_000;

export const ALLOWED_LISTING_FIELDS: (
  | keyof MarketplaceListing
  | 'updatedAt'
  | 'auctionLeadId'
  | 'catalogueImportId'
)[] = [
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

const ALLOWED_LISTING_SET = new Set<string>(ALLOWED_LISTING_FIELDS as string[]);

export function pickAllowedListingFields(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (ALLOWED_LISTING_SET.has(k) && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function sanitizeListingUpdatesForActor(
  updates: Record<string, unknown>,
  isStaff: boolean
): Record<string, unknown> {
  const safeUpdates: Record<string, unknown> = { ...updates };
  if (!isStaff) {
    delete safeUpdates.moderationStatus;
    delete safeUpdates.moderationNote;
    delete safeUpdates.featured;
    delete safeUpdates.isSponsored;
    delete safeUpdates.isHomepagePromoted;
  }
  return safeUpdates;
}

export function estimateJsonPayloadBytes(data: unknown): number {
  const serialized = JSON.stringify(data);
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(serialized).length;
  }
  return serialized.length * 2;
}

export function validateListingPayloadSize(record: Record<string, unknown>): void {
  const sizeBytes = estimateJsonPayloadBytes(record);
  if (sizeBytes > MAX_LISTING_PAYLOAD_BYTES) {
    throw new Error(
      `Listing record payload is too large (${Math.round(
        sizeBytes / 1024
      )} KB). Re-upload large images or attachments so they save as lightweight media references.`
    );
  }
}

export interface SharedListingSearchCriteria {
  q?: string;
  productName?: string;
  category?: string;
  subcategory?: string;
  groupSlugs?: ReadonlySet<string> | null;
  manufacturer?: string;
  specification?: string;
  supplierType?: string;
  country?: string;
  state?: string;
  city?: string;
  currency?: string;
  tradeTerms?: string;
  exporterOnly?: boolean;
  listingType?: string;
  condition?: string;
  conditionGroup?: string;
  verified?: boolean;
  minPrice?: number | null;
  maxPrice?: number | null;
  minQuantity?: number | null;
  maxMoq?: number | null;
  recentCutoffMs?: number | null;
}

export function isPublicApprovedListing(
  item: Pick<MarketplaceListing, 'isDeleted' | 'status' | 'moderationStatus' | 'expiresAt'>,
  nowMs: number = Date.now()
): boolean {
  if (item.isDeleted) return false;
  if (item.status !== 'active') return false;
  if ((item.moderationStatus || 'approved') !== 'approved') return false;
  if (item.expiresAt && Date.parse(item.expiresAt) < nowMs) return false;
  return true;
}

export function buildListingSpecificationText(item: Pick<MarketplaceListing, 'specifications' | 'materialType' | 'hsnCode' | 'hsCode'>): string {
  const specs = Array.isArray(item.specifications)
    ? item.specifications.map((s) => `${s.label || ''} ${s.value || ''}`).join(' ')
    : '';
  return [specs, item.materialType || '', item.hsnCode || '', item.hsCode || '']
    .join(' ')
    .toLowerCase();
}

export function matchesListingSearchFilters(
  item: MarketplaceListing,
  criteria: SharedListingSearchCriteria
): boolean {
  if (criteria.groupSlugs && !criteria.groupSlugs.has(item.categorySlug)) {
    return false;
  }
  if (criteria.category && criteria.category !== 'all' && item.categorySlug !== criteria.category) {
    return false;
  }
  if (criteria.subcategory && criteria.subcategory !== 'all') {
    const subNeedle = criteria.subcategory.trim().toLowerCase();
    if (subNeedle && !(item.subcategory || '').toLowerCase().includes(subNeedle)) {
      return false;
    }
  }
  if (criteria.country && criteria.country !== 'all') {
    const countryNeedle = criteria.country.trim().toLowerCase();
    const itemCountry = (item.country || 'India').trim().toLowerCase();
    const itemOrigin = (item.countryOfOrigin || '').trim().toLowerCase();
    if (itemCountry !== countryNeedle && itemOrigin !== countryNeedle) {
      return false;
    }
  }
  if (criteria.state && criteria.state !== 'all') {
    const stateNeedle = criteria.state.trim().toLowerCase();
    if (stateNeedle && !(item.state || '').toLowerCase().includes(stateNeedle)) {
      return false;
    }
  }
  if (criteria.city && criteria.city !== 'all') {
    const cityNeedle = criteria.city.trim().toLowerCase();
    const locHay = `${item.city || ''} ${item.state || ''} ${item.location || ''}`.toLowerCase();
    if (cityNeedle && !locHay.includes(cityNeedle)) {
      return false;
    }
  }
  if (criteria.currency && criteria.currency !== 'all') {
    if ((item.currency || 'INR').toUpperCase() !== criteria.currency.toUpperCase()) {
      return false;
    }
  }
  if (criteria.tradeTerms && criteria.tradeTerms !== 'all') {
    if ((item.tradeTerms || 'Local').toLowerCase() !== criteria.tradeTerms.toLowerCase()) {
      return false;
    }
  }
  if (criteria.exporterOnly) {
    const terms = (item.tradeTerms || '').trim().toLowerCase();
    const curr = (item.currency || '').trim().toUpperCase();
    const country = (item.country || '').trim().toLowerCase();
    const exportCapable =
      (terms.length > 0 && terms !== 'local') ||
      (curr.length > 0 && curr !== 'INR') ||
      (country.length > 0 && country !== 'india');
    if (!exportCapable) return false;
  }
  if (criteria.listingType && criteria.listingType !== 'all' && item.listingType !== criteria.listingType) {
    return false;
  }
  if (criteria.condition && criteria.condition !== 'all' && item.condition !== criteria.condition) {
    return false;
  }
  if (criteria.conditionGroup && criteria.conditionGroup !== 'all') {
    const condLower = (item.condition || '').toLowerCase();
    if (criteria.conditionGroup === 'new' && !condLower.includes('new') && !condLower.includes('unused')) {
      return false;
    }
    if (criteria.conditionGroup === 'used' && !condLower.includes('used') && !condLower.includes('refurb')) {
      return false;
    }
    if (criteria.conditionGroup === 'scrap' && !condLower.includes('scrap') && item.listingType !== 'scrap') {
      return false;
    }
  }
  if (criteria.supplierType && criteria.supplierType !== 'all') {
    if ((item.supplierType || '').toLowerCase() !== criteria.supplierType.toLowerCase()) {
      return false;
    }
  }
  if (criteria.verified && !item.sellerVerified) {
    return false;
  }
  if (typeof criteria.minPrice === 'number' && Number.isFinite(criteria.minPrice) && item.price < criteria.minPrice) {
    return false;
  }
  if (typeof criteria.maxPrice === 'number' && Number.isFinite(criteria.maxPrice) && item.price > criteria.maxPrice) {
    return false;
  }
  if (typeof criteria.minQuantity === 'number' && Number.isFinite(criteria.minQuantity) && item.quantity < criteria.minQuantity) {
    return false;
  }
  if (typeof criteria.maxMoq === 'number' && Number.isFinite(criteria.maxMoq)) {
    if (typeof item.moq === 'number' && item.moq > criteria.maxMoq) return false;
  }
  if (typeof criteria.recentCutoffMs === 'number' && Number.isFinite(criteria.recentCutoffMs)) {
    if (Date.parse(item.createdAt) < criteria.recentCutoffMs) return false;
  }

  const productNameNeedle = (criteria.productName || '').trim().toLowerCase();
  if (productNameNeedle) {
    const nameHay = `${item.title || ''} ${item.subcategory || ''} ${item.materialType || ''}`.toLowerCase();
    if (!nameHay.includes(productNameNeedle)) return false;
  }

  const mfgNeedle = (criteria.manufacturer || '').trim().toLowerCase();
  if (mfgNeedle) {
    const mfgHay = `${item.manufacturer || ''} ${item.sellerCompany || ''} ${item.title || ''}`.toLowerCase();
    if (!mfgHay.includes(mfgNeedle)) return false;
  }

  const specText = buildListingSpecificationText(item);
  const specNeedle = (criteria.specification || '').trim().toLowerCase();
  if (specNeedle) {
    const tokens = specNeedle.split(/[\s,]+/).filter(Boolean);
    const fullSpecHay = `${specText} ${item.title || ''} ${item.description || ''}`.toLowerCase();
    if (!tokens.every((tok) => fullSpecHay.includes(tok))) return false;
  }

  const qNeedle = (criteria.q || '').trim().toLowerCase();
  if (qNeedle) {
    const hay = [
      item.title,
      item.description,
      item.categoryName,
      item.categorySlug,
      item.subcategory || '',
      item.manufacturer || '',
      item.supplierType || '',
      item.city,
      item.state,
      item.country || '',
      item.countryOfOrigin || '',
      item.location || '',
      item.listingCode,
      item.sellerCompany,
      item.tradeTerms || '',
      specText,
    ]
      .join(' ')
      .toLowerCase();
    if (!hay.includes(qNeedle)) return false;
  }

  return true;
}
