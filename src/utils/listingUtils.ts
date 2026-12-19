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
