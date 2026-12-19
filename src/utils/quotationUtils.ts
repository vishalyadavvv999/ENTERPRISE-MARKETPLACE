import type { Quotation, QuotationStatus } from '../types/index.ts';

export const QUOTATION_ALLOWED_FIELDS = [
  'id',
  'quotationCode',
  'listingId',
  'listingTitle',
  'buyerId',
  'buyerName',
  'buyerCompany',
  'sellerId',
  'sellerCompany',
  'quantity',
  'requestedPrice',
  'quotedUnitPrice',
  'gstPercent',
  'validityDays',
  'deliveryTerms',
  'buyerNotes',
  'sellerNotes',
  'status',
  'createdAt',
  'updatedAt',
] as const;

const QUOTATION_ALLOWED_SET = new Set<string>(QUOTATION_ALLOWED_FIELDS);

function stripUndefinedFields<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean as T;
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export function pickAllowedQuotationFields(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (QUOTATION_ALLOWED_SET.has(k) && v !== undefined) {
      out[k] = v;
    }
  }
  if (!out.quotationCode && typeof raw.quoteCode === 'string' && raw.quoteCode.trim()) {
    out.quotationCode = raw.quoteCode.trim();
  }
  return stripUndefinedFields(out);
}

export function buildCompliantQuotationUpdate(
  existingRaw: Record<string, unknown>,
  payload: {
    quotedUnitPrice?: number;
    gstPercent?: number;
    validityDays?: number;
    deliveryTerms?: string;
    sellerNotes?: string;
    status?: QuotationStatus;
  },
  nowIso: string = new Date().toISOString()
): Record<string, unknown> {
  const nextStatus: QuotationStatus =
    payload.status ||
    (typeof payload.quotedUnitPrice === 'number'
      ? 'quoted'
      : ((existingRaw.status as QuotationStatus) || 'requested'));

  const resolvedQuotationCode = clampString(
    existingRaw.quotationCode || existingRaw.quoteCode || existingRaw.id,
    64
  );

  const merged: Record<string, unknown> = {
    ...pickAllowedQuotationFields(existingRaw),
    id: clampString(existingRaw.id, 128),
    quotationCode: resolvedQuotationCode || undefined,
    listingId: clampString(existingRaw.listingId, 128),
    buyerId: clampString(existingRaw.buyerId, 128),
    sellerId: clampString(existingRaw.sellerId, 128),
    quotedUnitPrice:
      typeof payload.quotedUnitPrice === 'number' && Number.isFinite(payload.quotedUnitPrice)
        ? payload.quotedUnitPrice
        : existingRaw.quotedUnitPrice,
    gstPercent:
      typeof payload.gstPercent === 'number' && Number.isFinite(payload.gstPercent)
        ? payload.gstPercent
        : existingRaw.gstPercent,
    validityDays:
      typeof payload.validityDays === 'number' && Number.isFinite(payload.validityDays)
        ? payload.validityDays
        : existingRaw.validityDays,
    deliveryTerms:
      payload.deliveryTerms !== undefined
        ? clampString(payload.deliveryTerms, 200) || undefined
        : existingRaw.deliveryTerms,
    sellerNotes:
      payload.sellerNotes !== undefined
        ? clampString(payload.sellerNotes, 1000) || undefined
        : existingRaw.sellerNotes,
    status: nextStatus,
    createdAt: clampString(existingRaw.createdAt, 64, nowIso),
    updatedAt: nowIso,
  };

  return pickAllowedQuotationFields(merged);
}

export function normalizeQuotationRecord(raw: Record<string, unknown>): Quotation {
  return {
    ...(raw as unknown as Quotation),
    quoteCode: String(raw.quoteCode || raw.quotationCode || raw.id || ''),
    listingCode: String(raw.listingCode || raw.listingId || ''),
    buyerEmail: String(raw.buyerEmail || ''),
    buyerPhone: String(raw.buyerPhone || ''),
  };
}
