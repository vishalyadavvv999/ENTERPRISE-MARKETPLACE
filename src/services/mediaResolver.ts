import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  MEDIA_REF_PREFIX,
  dataUrlToBlob,
  extractMediaId,
  isMediaPermissionDeniedError,
  isMediaRef,
  toMediaRef,
} from '../utils/mediaUtils';

export {
  MEDIA_REF_PREFIX,
  dataUrlToBlob,
  extractMediaId,
  isMediaPermissionDeniedError,
  isMediaRef,
  toMediaRef,
};

export type MediaResolveStatus =
  | 'ok'
  | 'empty'
  | 'invalid'
  | 'not_found'
  | 'permission_denied'
  | 'error';

export interface MediaResolveResult {
  url: string;
  status: MediaResolveStatus;
  errorMessage?: string;
}

const MAX_CACHE_ENTRIES = 250;
const resolvedCache = new Map<string, string>();
const pendingRequests = new Map<string, Promise<MediaResolveResult>>();
const cacheResetListeners = new Set<() => void>();
let cacheEpoch = 0;

function setCacheEntry(mediaId: string, dataUrl: string): void {
  if (resolvedCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = resolvedCache.keys().next().value;
    if (oldestKey) {
      resolvedCache.delete(oldestKey);
    }
  }
  resolvedCache.set(mediaId, dataUrl);
}

/**
 * Clears in-memory media cache and notifies mounted media hooks.
 * Called on logout and Firebase UID changes so private KYC/media docs never leak across sessions.
 */
export function clearMediaResolverCache(): void {
  cacheEpoch += 1;
  resolvedCache.clear();
  pendingRequests.clear();
  cacheResetListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  });
}

export function getMediaResolverCacheSize(): number {
  return resolvedCache.size;
}

export async function resolveMediaUrlWithStatus(
  src?: string | null
): Promise<MediaResolveResult> {
  if (!src) return { url: '', status: 'empty' };
  if (!isMediaRef(src)) return { url: src, status: 'ok' };

  const mediaId = extractMediaId(src);
  if (!mediaId) {
    return { url: '', status: 'invalid', errorMessage: 'Invalid media reference.' };
  }

  const cached = resolvedCache.get(mediaId);
  if (cached) return { url: cached, status: 'ok' };

  const existingPromise = pendingRequests.get(mediaId);
  if (existingPromise) return existingPromise;

  const requestEpoch = cacheEpoch;
  const loadPromise = (async (): Promise<MediaResolveResult> => {
    try {
      const snap = await getDoc(doc(db, 'media', mediaId));
      if (cacheEpoch !== requestEpoch) {
        return { url: '', status: 'error', errorMessage: 'Session changed while loading media.' };
      }
      if (!snap.exists()) {
        return {
          url: '',
          status: 'not_found',
          errorMessage: 'Attachment could not be found in cloud storage.',
        };
      }
      const dataUrl = typeof snap.data()?.dataUrl === 'string' ? snap.data().dataUrl : '';
      if (!dataUrl) {
        return {
          url: '',
          status: 'not_found',
          errorMessage: 'Attachment data is empty or unavailable.',
        };
      }
      setCacheEntry(mediaId, dataUrl);
      return { url: dataUrl, status: 'ok' };
    } catch (error) {
      if (isMediaPermissionDeniedError(error)) {
        return {
          url: '',
          status: 'permission_denied',
          errorMessage:
            'Access denied: this private document is restricted to its owner or authorized administrators.',
        };
      }
      return {
        url: '',
        status: 'error',
        errorMessage: 'Attachment could not be loaded from cloud storage.',
      };
    } finally {
      pendingRequests.delete(mediaId);
    }
  })();

  pendingRequests.set(mediaId, loadPromise);
  return loadPromise;
}

export async function resolveMediaUrl(src?: string | null): Promise<string> {
  const result = await resolveMediaUrlWithStatus(src);
  return result.url;
}

export function useResolvedMediaUrl(src?: string | null): {
  resolvedUrl: string;
  loading: boolean;
  permissionDenied: boolean;
} {
  const [epoch, setEpoch] = useState(cacheEpoch);
  const [state, setState] = useState<{
    resolvedUrl: string;
    loading: boolean;
    permissionDenied: boolean;
  }>(() => {
    if (!src) return { resolvedUrl: '', loading: false, permissionDenied: false };
    if (!isMediaRef(src)) return { resolvedUrl: src, loading: false, permissionDenied: false };
    const mediaId = extractMediaId(src);
    const cached = mediaId ? resolvedCache.get(mediaId) : undefined;
    return cached
      ? { resolvedUrl: cached, loading: false, permissionDenied: false }
      : { resolvedUrl: '', loading: true, permissionDenied: false };
  });

  useEffect(() => {
    const onReset = () => setEpoch(cacheEpoch);
    cacheResetListeners.add(onReset);
    return () => {
      cacheResetListeners.delete(onReset);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!src) {
      setState({ resolvedUrl: '', loading: false, permissionDenied: false });
      return () => {
        active = false;
      };
    }
    if (!isMediaRef(src)) {
      setState({ resolvedUrl: src, loading: false, permissionDenied: false });
      return () => {
        active = false;
      };
    }

    const mediaId = extractMediaId(src);
    if (!mediaId) {
      setState({ resolvedUrl: '', loading: false, permissionDenied: false });
      return () => {
        active = false;
      };
    }

    const cached = resolvedCache.get(mediaId);
    if (cached) {
      setState({ resolvedUrl: cached, loading: false, permissionDenied: false });
      return () => {
        active = false;
      };
    }

    setState({ resolvedUrl: '', loading: true, permissionDenied: false });
    void resolveMediaUrlWithStatus(src).then((res) => {
      if (active) {
        setState({
          resolvedUrl: res.url,
          loading: false,
          permissionDenied: res.status === 'permission_denied',
        });
      }
    });

    return () => {
      active = false;
    };
  }, [src, epoch]);

  return state;
}

export async function openOrDownloadMedia(url: string, filename?: string): Promise<void> {
  const res = await resolveMediaUrlWithStatus(url);
  if (!res.url) {
    throw new Error(res.errorMessage || 'Attachment could not be loaded from cloud storage.');
  }

  const resolved = res.url;
  if (resolved.startsWith('data:')) {
    const blob = dataUrlToBlob(resolved);
    if (!blob) {
      throw new Error('Unable to decode stored attachment data.');
    }
    const blobUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.rel = 'noopener noreferrer';
    if (filename) {
      anchor.download = filename;
    } else {
      anchor.target = '_blank';
    }
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 60_000);
    return;
  }

  const anchor = document.createElement('a');
  anchor.href = resolved;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  if (filename) {
    anchor.download = filename;
  }
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
