import type { NotificationItem } from '../types';

export type NotificationEventType =
  | 'product_inquiry'
  | 'inquiry_reply'
  | 'inquiry_followup'
  | 'quotation_request'
  | 'quotation_response'
  | 'quotation_accept'
  | 'quotation_reject'
  | 'rfq_response'
  | 'kyc_review'
  | 'listing_moderation'
  | 'listing_submitted'
  | 'welcome'
  | 'price_alert'
  | 'system';

export type NotificationRelatedCollection =
  | 'productInquiries'
  | 'quotations'
  | 'requirements'
  | 'verifications'
  | 'listings';

export const NOTIFICATION_ALLOWED_FIELDS = [
  'id',
  'userId',
  'senderUid',
  'eventType',
  'relatedCollection',
  'relatedId',
  'title',
  'message',
  'timestamp',
  'read',
  'type',
  'targetRoute',
  'auctionId',
  'auctionCode',
  'listingId',
  'catalogueId',
  'categorySlug',
  'targetPrice',
  'newBidAmount',
  'previousBidAmount',
  'entityType',
  'entityId',
  'isPublicBroadcast',
  'recipientRoles',
] as const;

export const VALID_NOTIFICATION_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function clampText(value: unknown, maxLen: number, fallback = ''): string {
  const raw = typeof value === 'string' ? value.trim() : fallback;
  return raw.slice(0, maxLen);
}

export interface BuildNotificationInput {
  id: string;
  userId: string;
  senderUid?: string;
  eventType: NotificationEventType;
  relatedCollection?: NotificationRelatedCollection;
  relatedId?: string;
  title: string;
  message: string;
  timestamp?: string;
  type: NotificationItem['type'];
  targetRoute?: string;
  listingId?: string;
  entityType?: string;
  entityId?: string;
}

export function buildValidatedNotificationRecord(
  input: BuildNotificationInput
): NotificationItem & {
  userId: string;
  senderUid?: string;
  eventType: NotificationEventType;
  relatedCollection?: NotificationRelatedCollection;
  relatedId?: string;
} {
  const cleanId = clampText(input.id, 128);
  const cleanUserId = clampText(input.userId, 128);
  const cleanSenderUid = clampText(input.senderUid, 128);
  const cleanRelatedId = clampText(input.relatedId, 128);

  if (!VALID_NOTIFICATION_ID_REGEX.test(cleanId)) {
    throw new Error('Invalid notification ID.');
  }
  if (!VALID_NOTIFICATION_ID_REGEX.test(cleanUserId)) {
    throw new Error('Invalid notification recipient UID.');
  }

  const out: Record<string, unknown> = {
    id: cleanId,
    userId: cleanUserId,
    eventType: input.eventType,
    title: clampText(input.title, 200, 'Platform Notification'),
    message: clampText(input.message, 1200, 'New activity recorded.'),
    timestamp: input.timestamp || new Date().toISOString(),
    read: false,
    type: input.type,
  };

  if (cleanSenderUid && VALID_NOTIFICATION_ID_REGEX.test(cleanSenderUid)) {
    out.senderUid = cleanSenderUid;
  }
  if (input.relatedCollection) {
    out.relatedCollection = input.relatedCollection;
  }
  if (cleanRelatedId && VALID_NOTIFICATION_ID_REGEX.test(cleanRelatedId)) {
    out.relatedId = cleanRelatedId;
  }
  if (input.targetRoute) {
    out.targetRoute = clampText(input.targetRoute, 200);
  }
  if (input.listingId && VALID_NOTIFICATION_ID_REGEX.test(input.listingId)) {
    out.listingId = input.listingId;
  }
  if (input.entityType) {
    out.entityType = clampText(input.entityType, 64);
  }
  if (input.entityId) {
    out.entityId = clampText(input.entityId, 128);
  }

  return out as unknown as NotificationItem & {
    userId: string;
    senderUid?: string;
    eventType: NotificationEventType;
    relatedCollection?: NotificationRelatedCollection;
    relatedId?: string;
  };
}

export function buildProductInquiryNotification(params: {
  id: string;
  inquiryId: string;
  sellerId: string;
  buyerId: string;
  buyerCompany: string;
  listingId: string;
  listingCode: string;
  listingTitle: string;
  timestamp?: string;
}) {
  return buildValidatedNotificationRecord({
    id: params.id,
    userId: params.sellerId,
    senderUid: params.buyerId,
    eventType: 'product_inquiry',
    relatedCollection: 'productInquiries',
    relatedId: params.inquiryId,
    title: `New Buyer Enquiry · ${params.listingCode}`,
    message: `${params.buyerCompany} enquired about "${params.listingTitle}".`,
    timestamp: params.timestamp,
    type: 'inquiry',
    targetRoute: '/dashboard/seller',
    listingId: params.listingId,
    entityType: 'enquiry',
    entityId: params.inquiryId,
  });
}

export function buildInquiryReplyNotification(params: {
  id: string;
  inquiryId: string;
  buyerId: string;
  sellerId: string;
  sellerCompany: string;
  listingId: string;
  listingCode: string;
  listingTitle: string;
  timestamp?: string;
}) {
  return buildValidatedNotificationRecord({
    id: params.id,
    userId: params.buyerId,
    senderUid: params.sellerId,
    eventType: 'inquiry_reply',
    relatedCollection: 'productInquiries',
    relatedId: params.inquiryId,
    title: `Seller Replied · ${params.listingCode}`,
    message: `${params.sellerCompany} responded to your inquiry on "${params.listingTitle}".`,
    timestamp: params.timestamp,
    type: 'seller_response',
    targetRoute: '/dashboard/buyer',
    listingId: params.listingId,
    entityType: 'enquiry',
    entityId: params.inquiryId,
  });
}

export function buildInquiryFollowUpNotification(params: {
  id: string;
  inquiryId: string;
  recipientUid: string;
  senderUid: string;
  senderLabel: string;
  senderRole: 'buyer' | 'seller' | 'staff';
  listingId: string;
  listingCode: string;
  listingTitle: string;
  notePreview: string;
  timestamp?: string;
}) {
  const isFromBuyer = params.senderRole === 'buyer';
  return buildValidatedNotificationRecord({
    id: params.id,
    userId: params.recipientUid,
    senderUid: params.senderUid,
    eventType: 'inquiry_followup',
    relatedCollection: 'productInquiries',
    relatedId: params.inquiryId,
    title: `${isFromBuyer ? 'Buyer Follow-Up' : 'Seller Follow-Up'} · ${params.listingCode}`,
    message: `${params.senderLabel} on "${params.listingTitle}": ${clampText(params.notePreview, 180)}`,
    timestamp: params.timestamp,
    type: isFromBuyer ? 'inquiry' : 'seller_response',
    targetRoute: isFromBuyer ? '/dashboard/seller' : '/dashboard/buyer',
    listingId: params.listingId,
    entityType: 'enquiry',
    entityId: params.inquiryId,
  });
}

export function buildQuotationEventNotification(params: {
  id: string;
  quotationId: string;
  quotationCode: string;
  listingId: string;
  listingTitle: string;
  senderUid: string;
  recipientUid: string;
  actorLabel: string;
  status: 'requested' | 'quoted' | 'accepted' | 'declined';
  timestamp?: string;
}) {
  const eventMap = {
    requested: {
      eventType: 'quotation_request' as const,
      type: 'inquiry' as const,
      title: `Quotation Requested · ${params.quotationCode}`,
      message: `${params.actorLabel} requested a quote for "${params.listingTitle}".`,
      targetRoute: '/dashboard/seller',
    },
    quoted: {
      eventType: 'quotation_response' as const,
      type: 'seller_response' as const,
      title: `Quotation Issued · ${params.quotationCode}`,
      message: `${params.actorLabel} submitted a formal price quote for "${params.listingTitle}".`,
      targetRoute: '/dashboard/buyer',
    },
    accepted: {
      eventType: 'quotation_accept' as const,
      type: 'approval' as const,
      title: `Quotation Accepted · ${params.quotationCode}`,
      message: `${params.actorLabel} accepted your quotation for "${params.listingTitle}".`,
      targetRoute: '/dashboard/seller',
    },
    declined: {
      eventType: 'quotation_reject' as const,
      type: 'inquiry' as const,
      title: `Quotation Declined · ${params.quotationCode}`,
      message: `${params.actorLabel} declined quotation ${params.quotationCode} for "${params.listingTitle}".`,
      targetRoute: '/dashboard/seller',
    },
  };

  const cfg = eventMap[params.status];
  return buildValidatedNotificationRecord({
    id: params.id,
    userId: params.recipientUid,
    senderUid: params.senderUid,
    eventType: cfg.eventType,
    relatedCollection: 'quotations',
    relatedId: params.quotationId,
    title: cfg.title,
    message: cfg.message,
    timestamp: params.timestamp,
    type: cfg.type,
    targetRoute: cfg.targetRoute,
    listingId: params.listingId,
    entityType: 'quotation',
    entityId: params.quotationId,
  });
}

export function buildRfqResponseNotification(params: {
  id: string;
  requirementId: string;
  requirementCode: string;
  requirementTitle: string;
  buyerId: string;
  sellerId: string;
  sellerCompany: string;
  timestamp?: string;
}) {
  return buildValidatedNotificationRecord({
    id: params.id,
    userId: params.buyerId,
    senderUid: params.sellerId,
    eventType: 'rfq_response',
    relatedCollection: 'requirements',
    relatedId: params.requirementId,
    title: `Supplier Response · ${params.requirementCode}`,
    message: `${params.sellerCompany} responded to your buying requirement "${params.requirementTitle}".`,
    timestamp: params.timestamp,
    type: 'seller_response',
    targetRoute: '/dashboard/buyer',
    entityType: 'requirement',
    entityId: params.requirementId,
  });
}
