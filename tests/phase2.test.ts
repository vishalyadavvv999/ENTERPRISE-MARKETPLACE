import test from 'node:test';
import assert from 'node:assert/strict';

import {
  INDUSTRIAL_CATEGORIES,
  mergeSystemCategories,
  resolveCategoryFromList,
} from '../src/data/categories.ts';
import {
  isMediaPermissionDeniedError,
  isPrivateMediaPurpose,
  isPublicMediaPurpose,
  normalizeMediaUploadOptions,
} from '../src/utils/mediaUtils.ts';
import {
  NOTIFICATION_ALLOWED_FIELDS,
  buildInquiryFollowUpNotification,
  buildInquiryReplyNotification,
  buildProductInquiryNotification,
  buildQuotationEventNotification,
  buildRfqResponseNotification,
  buildValidatedNotificationRecord,
} from '../src/utils/notificationUtils.ts';
import {
  MAX_PRODUCT_FOLLOWUPS,
  PRODUCT_INQUIRY_ALLOWED_FIELDS,
  buildBuyerProductFollowUpUpdate,
  buildEnquiryFollowUpEntry,
  validateFollowUpNote,
} from '../src/utils/inquiryUtils.ts';
import {
  ALLOWED_LISTING_FIELDS,
  sanitizeListingUpdatesForActor,
} from '../src/utils/listingUtils.ts';

test('normalizeMediaUploadOptions forces private visibility for KYC, auction lead, and unknown defaults', () => {
  assert.deepEqual(
    normalizeMediaUploadOptions({ visibility: 'public', purpose: 'kyc_private' }),
    { visibility: 'private', purpose: 'kyc_private' }
  );
  assert.deepEqual(
    normalizeMediaUploadOptions({ visibility: 'public', purpose: 'auction_lead_private' }),
    { visibility: 'private', purpose: 'auction_lead_private' }
  );
  assert.deepEqual(
    normalizeMediaUploadOptions({ visibility: 'public', purpose: 'general_private' }),
    { visibility: 'private', purpose: 'general_private' }
  );

  // Default with no options falls back conservatively to private
  assert.deepEqual(normalizeMediaUploadOptions(), {
    visibility: 'private',
    purpose: 'general_private',
  });

  // Public listing/banner uploads preserve public classification unless explicitly downgraded
  assert.deepEqual(
    normalizeMediaUploadOptions({ visibility: 'public', purpose: 'listing_public' }),
    { visibility: 'public', purpose: 'listing_public' }
  );
  assert.deepEqual(
    normalizeMediaUploadOptions({ visibility: 'private', purpose: 'listing_public' }),
    { visibility: 'private', purpose: 'general_private' }
  );

  assert.equal(isPrivateMediaPurpose('kyc_private'), true);
  assert.equal(isPrivateMediaPurpose('listing_public'), false);
  assert.equal(isPublicMediaPurpose('banner_public'), true);
  assert.equal(isPublicMediaPurpose('kyc_private'), false);
});

test('isMediaPermissionDeniedError distinguishes permission-denied from unrelated errors', () => {
  assert.equal(isMediaPermissionDeniedError({ code: 'permission-denied' }), true);
  assert.equal(isMediaPermissionDeniedError({ code: 'firestore/permission-denied' }), true);
  assert.equal(
    isMediaPermissionDeniedError(new Error('FirebaseError: Missing or insufficient permissions.')),
    true
  );
  assert.equal(isMediaPermissionDeniedError(new Error('Network timeout')), false);
  assert.equal(isMediaPermissionDeniedError(null), false);
});

test('Validated notification builders stay strictly within firestore.phase2.rules allowlist', () => {
  const allowed = new Set<string>(NOTIFICATION_ALLOWED_FIELDS);

  const records = [
    buildProductInquiryNotification({
      id: 'notif-inq-1',
      inquiryId: 'inq-1',
      sellerId: 'seller-uid-1',
      buyerId: 'buyer-uid-1',
      buyerCompany: 'Mehta Precision Works',
      listingId: 'lst-101',
      listingCode: 'LST-101',
      listingTitle: 'CNC Turning Lathe',
      timestamp: '2026-12-16T09:00:00.000Z',
    }),
    buildInquiryReplyNotification({
      id: 'notif-rep-1',
      inquiryId: 'inq-1',
      buyerId: 'buyer-uid-1',
      sellerId: 'seller-uid-1',
      sellerCompany: 'Apex Industrial',
      listingId: 'lst-101',
      listingCode: 'LST-101',
      listingTitle: 'CNC Turning Lathe',
      timestamp: '2026-12-16T09:05:00.000Z',
    }),
    buildInquiryFollowUpNotification({
      id: 'notif-fu-1',
      inquiryId: 'inq-1',
      recipientUid: 'seller-uid-1',
      senderUid: 'buyer-uid-1',
      senderLabel: 'Mehta Precision Works',
      senderRole: 'buyer',
      listingId: 'lst-101',
      listingCode: 'LST-101',
      listingTitle: 'CNC Turning Lathe',
      notePreview: 'Please share inspection video before Friday.',
      timestamp: '2026-12-16T09:10:00.000Z',
    }),
    buildQuotationEventNotification({
      id: 'notif-qt-1',
      quotationId: 'qt-1',
      quotationCode: 'RFQ-Q-001',
      listingId: 'lst-101',
      listingTitle: 'CNC Turning Lathe',
      senderUid: 'buyer-uid-1',
      recipientUid: 'seller-uid-1',
      actorLabel: 'Mehta Precision Works',
      status: 'requested',
    }),
    buildQuotationEventNotification({
      id: 'notif-qt-2',
      quotationId: 'qt-1',
      quotationCode: 'RFQ-Q-001',
      listingId: 'lst-101',
      listingTitle: 'CNC Turning Lathe',
      senderUid: 'seller-uid-1',
      recipientUid: 'buyer-uid-1',
      actorLabel: 'Apex Industrial',
      status: 'quoted',
    }),
    buildQuotationEventNotification({
      id: 'notif-qt-3',
      quotationId: 'qt-1',
      quotationCode: 'RFQ-Q-001',
      listingId: 'lst-101',
      listingTitle: 'CNC Turning Lathe',
      senderUid: 'buyer-uid-1',
      recipientUid: 'seller-uid-1',
      actorLabel: 'Mehta Precision Works',
      status: 'accepted',
    }),
    buildQuotationEventNotification({
      id: 'notif-qt-4',
      quotationId: 'qt-1',
      quotationCode: 'RFQ-Q-001',
      listingId: 'lst-101',
      listingTitle: 'CNC Turning Lathe',
      senderUid: 'buyer-uid-1',
      recipientUid: 'seller-uid-1',
      actorLabel: 'Mehta Precision Works',
      status: 'declined',
    }),
    buildRfqResponseNotification({
      id: 'notif-rfq-1',
      requirementId: 'req-1',
      requirementCode: 'RFQ-001',
      requirementTitle: 'Need 50 MT HMS Scrap',
      buyerId: 'buyer-uid-1',
      sellerId: 'seller-uid-2',
      sellerCompany: 'Bharat Alloys',
    }),
  ];

  for (const rec of records) {
    assert.equal(rec.read, false);
    assert.ok(rec.senderUid);
    assert.ok(rec.relatedCollection);
    assert.ok(rec.relatedId);
    for (const key of Object.keys(rec)) {
      assert.ok(allowed.has(key), `Unexpected field in notification record: ${key}`);
    }
  }

  assert.throws(() =>
    buildValidatedNotificationRecord({
      id: 'bad id with spaces!',
      userId: 'user-1',
      eventType: 'system',
      title: 'Test',
      message: 'Test',
      type: 'system',
    })
  );
});

test('Buyer product inquiry follow-up enforces note bounds, append-only fields, closed lock, and 50 cap', () => {
  assert.throws(() => validateFollowUpNote('a'));
  assert.equal(validateFollowUpNote('  Confirm GST billing details  '), 'Confirm GST billing details');

  const priorEntry = buildEnquiryFollowUpEntry({
    id: 'fu-1',
    actorId: 'seller-1',
    actorName: 'Apex Industrial',
    actorRole: 'seller',
    note: 'Shared ex-works pricing.',
    statusAfter: 'replied',
    createdAt: '2026-12-16T08:00:00.000Z',
  });

  const buyerEntry = buildEnquiryFollowUpEntry({
    id: 'fu-2',
    actorId: 'buyer-1',
    actorName: 'Mehta Precision',
    actorRole: 'buyer',
    note: 'Can you include 12 months warranty in the quote?',
    createdAt: '2026-12-16T09:00:00.000Z',
  });

  const update = buildBuyerProductFollowUpUpdate(
    { status: 'replied', followUps: [priorEntry] },
    buyerEntry,
    '2026-12-16T09:00:00.000Z'
  );

  assert.deepEqual(Object.keys(update).sort(), ['followUps', 'updatedAt']);
  assert.equal(update.followUps.length, 2);
  assert.deepEqual(update.followUps[0], priorEntry);
  assert.deepEqual(update.followUps[1], buyerEntry);

  assert.ok(PRODUCT_INQUIRY_ALLOWED_FIELDS.includes('updatedAt'));

  // Closed enquiry rejects buyer follow-ups
  assert.throws(() =>
    buildBuyerProductFollowUpUpdate({ status: 'closed', followUps: [priorEntry] }, buyerEntry)
  );

  // Max 50 cap enforcement
  const fiftyEntries = Array.from({ length: MAX_PRODUCT_FOLLOWUPS }, (_, idx) => ({
    ...priorEntry,
    id: `fu-${idx + 1}`,
  }));
  assert.throws(() =>
    buildBuyerProductFollowUpUpdate({ status: 'replied', followUps: fiftyEntries }, buyerEntry)
  );
});

test('Phase 1 regression check: 29th category resolves listingType accurately for listing edits', () => {
  const categories = mergeSystemCategories(INDUSTRIAL_CATEGORIES);
  assert.equal(categories.length, 29);

  const misc = resolveCategoryFromList('miscellaneous-products', categories);
  assert.ok(misc);
  assert.equal(misc.id, 'cat-miscellaneous-products');
  assert.equal(misc.name, 'Other Products / Miscellaneous Products');
  assert.equal(misc.listingType, 'surplus');

  const safeUpdate = sanitizeListingUpdatesForActor(
    {
      categoryId: misc.id,
      categorySlug: misc.slug,
      categoryName: misc.name,
      listingType: misc.listingType,
      moderationStatus: 'approved', // should be stripped for non-staff
    },
    false
  );

  assert.equal(safeUpdate.listingType, 'surplus');
  assert.equal(safeUpdate.moderationStatus, undefined);
  assert.ok(ALLOWED_LISTING_FIELDS.includes('listingType'));
});
