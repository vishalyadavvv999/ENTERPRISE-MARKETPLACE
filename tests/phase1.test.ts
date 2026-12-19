import test from 'node:test';
import assert from 'node:assert/strict';

import {
  INDUSTRIAL_CATEGORIES,
  MISCELLANEOUS_CATEGORY,
  mergeSystemCategories,
  resolveCategoryFromList,
} from '../src/data/categories.ts';
import {
  MAX_MEDIA_DATA_URL_LENGTH,
  dataUrlToBlob,
  extractMediaId,
  isMediaRef,
  toMediaRef,
} from '../src/utils/mediaUtils.ts';
import {
  QUOTATION_ALLOWED_FIELDS,
  buildCompliantQuotationUpdate,
  normalizeQuotationRecord,
} from '../src/utils/quotationUtils.ts';
import {
  MAX_LISTING_PAYLOAD_BYTES,
  sanitizeListingUpdatesForActor,
  validateListingPayloadSize,
} from '../src/utils/listingUtils.ts';

test('Category Catalogue preserves all 28 originals + adds exact 29th category', () => {
  assert.equal(INDUSTRIAL_CATEGORIES.length, 29);

  const otherIndustrial = INDUSTRIAL_CATEGORIES.find((c) => c.id === 'cat-19');
  assert.ok(otherIndustrial, 'cat-19 must be preserved');
  assert.equal(otherIndustrial.slug, 'other-industrial');
  assert.equal(otherIndustrial.name, 'Other Industrial Products');

  const misc = INDUSTRIAL_CATEGORIES.find((c) => c.id === 'cat-miscellaneous-products');
  assert.ok(misc, 'cat-miscellaneous-products must exist');
  assert.equal(misc.slug, 'miscellaneous-products');
  assert.equal(misc.name, 'Other Products / Miscellaneous Products');
  assert.equal(MISCELLANEOUS_CATEGORY.id, 'cat-miscellaneous-products');

  // Idempotent merge on stale 28-item array and on already-29 array
  const legacy28 = INDUSTRIAL_CATEGORIES.filter((c) => c.id !== 'cat-miscellaneous-products');
  const mergedFrom28 = mergeSystemCategories(legacy28);
  assert.equal(mergedFrom28.length, 29);
  assert.equal(
    mergedFrom28.filter((c) => c.slug === 'miscellaneous-products').length,
    1
  );

  const mergedTwice = mergeSystemCategories(mergedFrom28);
  assert.equal(mergedTwice.length, 29);
});

test('resolveCategoryFromList resolves exact/alias miscellaneous inputs and preserves cat-19', () => {
  assert.equal(
    resolveCategoryFromList('miscellaneous-products', INDUSTRIAL_CATEGORIES)?.id,
    'cat-miscellaneous-products'
  );
  assert.equal(
    resolveCategoryFromList('Other Products / Miscellaneous Products', INDUSTRIAL_CATEGORIES)?.id,
    'cat-miscellaneous-products'
  );
  assert.equal(
    resolveCategoryFromList('misc', INDUSTRIAL_CATEGORIES)?.id,
    'cat-miscellaneous-products'
  );
  assert.equal(
    resolveCategoryFromList('other products', INDUSTRIAL_CATEGORIES)?.id,
    'cat-miscellaneous-products'
  );
  assert.equal(
    resolveCategoryFromList('other-industrial', INDUSTRIAL_CATEGORIES)?.id,
    'cat-19'
  );
  assert.equal(
    resolveCategoryFromList('Other Industrial Products', INDUSTRIAL_CATEGORIES)?.id,
    'cat-19'
  );
});

test('Quotation builder enforces firestore.rules 20-field allowlist while preserving UI aliases', () => {
  const legacyDoc = {
    id: 'quote-100',
    quoteCode: 'QT-100',
    listingId: 'lst-1',
    listingCode: 'LST-001',
    listingTitle: 'CNC Turning Center',
    buyerId: 'buyer-1',
    buyerName: 'Arun Mehta',
    buyerCompany: 'Mehta Precision',
    buyerEmail: 'buyer@example.com',
    buyerPhone: '+919999999999',
    sellerId: 'seller-1',
    sellerCompany: 'Apex Machine Tools',
    quantity: '1 Unit',
    requestedPrice: 500000,
    buyerNotes: 'Need GST invoice',
    status: 'requested',
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-01-10T10:00:00.000Z',
  };

  const payload = buildCompliantQuotationUpdate(
    legacyDoc,
    {
      quotedUnitPrice: 485000,
      gstPercent: 18,
      validityDays: 14,
      deliveryTerms: 'Ex-Works Pune',
      sellerNotes: 'Ready for inspection',
      status: 'quoted',
    },
    '2026-01-11T12:00:00.000Z'
  );

  const allowedSet = new Set<string>(QUOTATION_ALLOWED_FIELDS);
  for (const key of Object.keys(payload)) {
    assert.ok(allowedSet.has(key), `Disallowed key leaked into quotation update: ${key}`);
  }
  assert.equal('quoteCode' in payload, false);
  assert.equal('listingCode' in payload, false);
  assert.equal('buyerEmail' in payload, false);
  assert.equal('buyerPhone' in payload, false);
  assert.equal(payload.quotationCode, 'QT-100');
  assert.equal(payload.quotedUnitPrice, 485000);
  assert.equal(payload.status, 'quoted');

  const hydrated = normalizeQuotationRecord(payload);
  assert.equal(hydrated.quoteCode, 'QT-100');
  assert.equal(hydrated.listingCode, 'lst-1');
  assert.equal(hydrated.buyerEmail, '');
  assert.equal(hydrated.buyerPhone, '');
});

test('Media utilities handle media:// refs, ID validation, data URL caps, and Blob conversion', () => {
  assert.equal(MAX_MEDIA_DATA_URL_LENGTH, 740_000);
  const ref = toMediaRef('media_12345-abc');
  assert.equal(ref, 'media://media_12345-abc');
  assert.equal(isMediaRef(ref), true);
  assert.equal(extractMediaId(ref), 'media_12345-abc');

  assert.equal(isMediaRef('https://example.com/photo.jpg'), false);
  assert.equal(extractMediaId('media://../bad/path'), null);
  assert.equal(extractMediaId('media://'), null);

  const blob = dataUrlToBlob('data:text/plain;base64,SGVsbG8=');
  assert.ok(blob instanceof Blob);
  assert.equal(blob.type, 'text/plain');
  assert.equal(blob.size, 5);
});

test('Listing utilities reject oversized inline payloads and sanitize actor updates', () => {
  const safeRecord = {
    id: 'lst-misc-1',
    title: 'Custom Alloy Gaskets',
    categoryId: 'cat-miscellaneous-products',
    categorySlug: 'miscellaneous-products',
    categoryName: 'Other Products / Miscellaneous Products',
    images: ['media://img-1', 'media://img-2', 'media://img-3'],
    documents: [{ name: 'datasheet.pdf', url: 'media://doc-1' }],
  };
  assert.doesNotThrow(() => validateListingPayloadSize(safeRecord));

  const oversizedInlineRecord = {
    id: 'lst-big-1',
    images: ['data:image/jpeg;base64,' + 'A'.repeat(MAX_LISTING_PAYLOAD_BYTES)],
  };
  assert.throws(() => validateListingPayloadSize(oversizedInlineRecord), /too large/i);

  const nonStaffUpdates = sanitizeListingUpdatesForActor(
    {
      title: 'Updated Title',
      price: 1200,
      moderationStatus: 'approved',
      moderationNote: 'Bypass attempt',
      featured: true,
      isSponsored: true,
      isHomepagePromoted: true,
    },
    false
  );
  assert.equal(nonStaffUpdates.title, 'Updated Title');
  assert.equal('moderationStatus' in nonStaffUpdates, false);
  assert.equal('moderationNote' in nonStaffUpdates, false);
  assert.equal('featured' in nonStaffUpdates, false);
  assert.equal('isSponsored' in nonStaffUpdates, false);
  assert.equal('isHomepagePromoted' in nonStaffUpdates, false);

  const staffUpdates = sanitizeListingUpdatesForActor(
    {
      title: 'Admin Approved',
      moderationStatus: 'approved',
      featured: true,
    },
    true
  );
  assert.equal(staffUpdates.moderationStatus, 'approved');
  assert.equal(staffUpdates.featured, true);
});
