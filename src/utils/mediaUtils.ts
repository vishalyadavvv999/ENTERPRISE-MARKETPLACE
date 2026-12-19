export const MEDIA_REF_PREFIX = 'media://';
export const MAX_MEDIA_DATA_URL_LENGTH = 740_000;

export type MediaVisibility = 'public' | 'private';

export type MediaPurpose =
  | 'listing_public'
  | 'listing_doc_public'
  | 'banner_public'
  | 'catalogue_public'
  | 'kyc_private'
  | 'auction_lead_private'
  | 'general_private';

export const PUBLIC_MEDIA_PURPOSES: readonly MediaPurpose[] = [
  'listing_public',
  'listing_doc_public',
  'banner_public',
  'catalogue_public',
];

export const PRIVATE_MEDIA_PURPOSES: readonly MediaPurpose[] = [
  'kyc_private',
  'auction_lead_private',
  'general_private',
];

export const STAFF_ONLY_MEDIA_PURPOSES: readonly MediaPurpose[] = [
  'banner_public',
  'catalogue_public',
];

export interface MediaUploadOptions {
  visibility?: MediaVisibility;
  purpose?: MediaPurpose;
}

export function isPrivateMediaPurpose(purpose?: MediaPurpose): boolean {
  return Boolean(purpose && (PRIVATE_MEDIA_PURPOSES as readonly string[]).includes(purpose));
}

export function isPublicMediaPurpose(purpose?: MediaPurpose): boolean {
  return Boolean(purpose && (PUBLIC_MEDIA_PURPOSES as readonly string[]).includes(purpose));
}

/**
 * Normalizes upload visibility & purpose conservatively:
 * - Private purposes always force visibility = 'private'.
 * - Unknown / omitted defaults fall back safely (never exposing private uploads as public).
 */
export function normalizeMediaUploadOptions(
  options?: MediaUploadOptions,
  defaults: { visibility: MediaVisibility; purpose: MediaPurpose } = {
    visibility: 'private',
    purpose: 'general_private',
  }
): { visibility: MediaVisibility; purpose: MediaPurpose } {
  const requestedPurpose = options?.purpose;
  const requestedVisibility = options?.visibility;

  if (requestedPurpose && isPrivateMediaPurpose(requestedPurpose)) {
    return { visibility: 'private', purpose: requestedPurpose };
  }

  if (requestedPurpose && isPublicMediaPurpose(requestedPurpose)) {
    if (requestedVisibility === 'private') {
      return { visibility: 'private', purpose: 'general_private' };
    }
    return { visibility: 'public', purpose: requestedPurpose };
  }

  if (requestedVisibility === 'private') {
    return {
      visibility: 'private',
      purpose: isPrivateMediaPurpose(defaults.purpose) ? defaults.purpose : 'general_private',
    };
  }

  if (requestedVisibility === 'public') {
    return {
      visibility: 'public',
      purpose: isPublicMediaPurpose(defaults.purpose) ? defaults.purpose : 'listing_public',
    };
  }

  if (isPrivateMediaPurpose(defaults.purpose) || defaults.visibility === 'private') {
    return {
      visibility: 'private',
      purpose: isPrivateMediaPurpose(defaults.purpose) ? defaults.purpose : 'general_private',
    };
  }

  return defaults;
}

export function isMediaRef(value?: string | null): boolean {
  return typeof value === 'string' && value.startsWith(MEDIA_REF_PREFIX);
}

export function extractMediaId(value?: string | null): string | null {
  if (!isMediaRef(value)) return null;
  const rawId = String(value).slice(MEDIA_REF_PREFIX.length).trim();
  if (!rawId || !/^[a-zA-Z0-9_-]{1,128}$/.test(rawId)) {
    return null;
  }
  return rawId;
}

export function toMediaRef(mediaId: string): string {
  const clean = String(mediaId || '').trim();
  if (!clean) {
    throw new Error('Cannot construct media reference from an empty media ID.');
  }
  return `${MEDIA_REF_PREFIX}${clean}`;
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const mimeType = header.split(';')[0] || 'application/octet-stream';
  const isBase64 = header.includes(';base64');

  try {
    if (isBase64) {
      const binary = atob(payload);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mimeType });
    }
    return new Blob([decodeURIComponent(payload)], { type: mimeType });
  } catch {
    return null;
  }
}

export function isMediaPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code || '') : '';
  const msg =
    'message' in error
      ? String((error as { message?: unknown }).message || '').toLowerCase()
      : '';
  return (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission-denied')
  );
}
