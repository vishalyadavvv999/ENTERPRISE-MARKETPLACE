import type { EnquiryFollowUp, ProductInquiry } from '../types';

export const MAX_PRODUCT_FOLLOWUPS = 50;
export const MIN_FOLLOWUP_NOTE_LENGTH = 2;
export const MAX_FOLLOWUP_NOTE_LENGTH = 1000;

export const PRODUCT_INQUIRY_ALLOWED_FIELDS = [
  'id',
  'listingId',
  'listingTitle',
  'listingCode',
  'buyerId',
  'buyerName',
  'buyerCompany',
  'buyerPhone',
  'buyerEmail',
  'sellerId',
  'sellerCompany',
  'quantityRequired',
  'offerPrice',
  'message',
  'status',
  'replyMessage',
  'repliedAt',
  'assignedTo',
  'followUps',
  'createdAt',
  'updatedAt',
] as const;

export function validateFollowUpNote(rawNote: string): string {
  const clean = typeof rawNote === 'string' ? rawNote.trim().slice(0, MAX_FOLLOWUP_NOTE_LENGTH) : '';
  if (clean.length < MIN_FOLLOWUP_NOTE_LENGTH) {
    throw new Error(
      `Follow-up message must be at least ${MIN_FOLLOWUP_NOTE_LENGTH} characters.`
    );
  }
  return clean;
}

export function buildEnquiryFollowUpEntry(params: {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  note: string;
  statusAfter?: string;
  createdAt?: string;
}): EnquiryFollowUp {
  const cleanNote = validateFollowUpNote(params.note);
  const entry: EnquiryFollowUp = {
    id: params.id.trim().slice(0, 128),
    actorId: params.actorId.trim().slice(0, 128),
    actorName: (params.actorName || 'User').trim().slice(0, 120),
    actorRole: (params.actorRole || 'buyer').trim().slice(0, 40),
    note: cleanNote,
    createdAt: params.createdAt || new Date().toISOString(),
  };
  if (params.statusAfter) {
    entry.statusAfter = params.statusAfter.trim().slice(0, 32);
  }
  return entry;
}

/**
 * Constructs a strictly rule-compliant append-only follow-up update for a buyer on
 * `productInquiries/{inquiryId}`:
 * - Only `followUps` and `updatedAt` are modified.
 * - Closed inquiries cannot receive buyer follow-ups.
 * - Existing follow-up entries remain intact and total length is capped at 50.
 */
export function buildBuyerProductFollowUpUpdate(
  existing: Pick<ProductInquiry, 'status' | 'followUps'>,
  followUp: EnquiryFollowUp,
  nowIso = new Date().toISOString()
): { followUps: EnquiryFollowUp[]; updatedAt: string } {
  if (existing.status === 'closed') {
    throw new Error('This enquiry has been closed and can no longer receive buyer follow-ups.');
  }
  const previousFollowUps = Array.isArray(existing.followUps) ? existing.followUps : [];
  if (previousFollowUps.length >= MAX_PRODUCT_FOLLOWUPS) {
    throw new Error(`Maximum follow-up limit (${MAX_PRODUCT_FOLLOWUPS}) reached for this enquiry.`);
  }
  return {
    followUps: [...previousFollowUps, followUp],
    updatedAt: nowIso,
  };
}
