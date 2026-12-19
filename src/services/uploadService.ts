import { doc, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  MAX_MEDIA_DATA_URL_LENGTH,
  type MediaUploadOptions,
  normalizeMediaUploadOptions,
  toMediaRef,
} from '../utils/mediaUtils';
import { clampStr, makeRecordId } from './firestoreCore';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image for optimization.'));
    img.src = src;
  });
}

async function compressImageDataUrl(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  const rawDataUrl = await readFileAsDataUrl(file);
  if (typeof document === 'undefined') {
    return { dataUrl: rawDataUrl, mimeType: file.type || 'image/jpeg' };
  }

  const img = await loadImageElement(rawDataUrl);
  const attempts: { maxDim: number; quality: number }[] = [
    { maxDim: 1200, quality: 0.82 },
    { maxDim: 1000, quality: 0.72 },
    { maxDim: 840, quality: 0.62 },
    { maxDim: 720, quality: 0.52 },
  ];

  const outMime = 'image/jpeg';
  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || 800) * scale));
    const height = Math.max(1, Math.round((img.height || 600) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) break;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const compressed = canvas.toDataURL(outMime, quality);
    if (compressed.length <= 220_000) {
      return { dataUrl: compressed, mimeType: outMime };
    }
  }

  // Final strict size fallback under Firestore rule ceiling
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 640 / Math.max(img.width || 1, img.height || 1));
  canvas.width = Math.max(1, Math.round((img.width || 640) * scale));
  canvas.height = Math.max(1, Math.round((img.height || 480) * scale));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const lastTry = canvas.toDataURL(outMime, 0.45);
    if (lastTry.length <= 740_000) {
      return { dataUrl: lastTry, mimeType: outMime };
    }
  }

  throw new Error('Image dimensions are too large to optimize cleanly. Please choose a smaller photo.');
}

export const uploadService = {
  async uploadImage(file: File, options?: MediaUploadOptions): Promise<string> {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw new Error('Only JPEG, PNG, or WebP images are supported.');
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('Each image must be 10 MB or smaller.');
    }
    const { visibility, purpose } = normalizeMediaUploadOptions(options, {
      visibility: 'public',
      purpose: 'listing_public',
    });
    const { dataUrl, mimeType } = await compressImageDataUrl(file);
    if (dataUrl.length > MAX_MEDIA_DATA_URL_LENGTH) {
      throw new Error('Optimized image still exceeds cloud limit (740 KB). Please select a smaller file.');
    }
    const fbUser = auth.currentUser;
    if (!fbUser) {
      throw new Error('Please sign in before uploading product images.');
    }
    const mediaId = makeRecordId('med');
    try {
      await setDoc(doc(db, 'media', mediaId), {
        id: mediaId,
        ownerUid: fbUser.uid,
        name: clampStr(file.name, 200, 'product-image.jpg'),
        mimeType: clampStr(mimeType, 120, 'image/jpeg'),
        dataUrl,
        sizeBytes: dataUrl.length,
        visibility,
        purpose,
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `media/${mediaId}`);
    }
    return toMediaRef(mediaId);
  },

  async uploadAttachment(
    file: File,
    options?: MediaUploadOptions
  ): Promise<{ name: string; url: string }> {
    const allowed = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (!allowed.includes(file.type) && !/\.(pdf|jpe?g|png|webp|docx)$/i.test(file.name)) {
      throw new Error('Allowed formats: PDF, DOCX, JPEG, PNG, or WebP.');
    }
    const fbUser = auth.currentUser;
    if (!fbUser) {
      throw new Error('Please sign in before uploading attachments.');
    }

    const { visibility, purpose } = normalizeMediaUploadOptions(options, {
      visibility: 'private',
      purpose: 'general_private',
    });

    let dataUrl: string;
    let mimeType = file.type || 'application/octet-stream';
    if (file.type.startsWith('image/')) {
      const optimized = await compressImageDataUrl(file);
      dataUrl = optimized.dataUrl;
      mimeType = optimized.mimeType;
    } else {
      if (file.size > 520 * 1024) {
        throw new Error(
          'PDF/DOCX attachments must be 500 KB or smaller for secure cloud storage.'
        );
      }
      dataUrl = await readFileAsDataUrl(file);
    }

    if (dataUrl.length > MAX_MEDIA_DATA_URL_LENGTH) {
      throw new Error('Encoded attachment exceeds cloud size limit (740 KB). Please upload a compressed file under 500 KB.');
    }

    const mediaId = makeRecordId('med');
    try {
      await setDoc(doc(db, 'media', mediaId), {
        id: mediaId,
        ownerUid: fbUser.uid,
        name: clampStr(file.name, 200, 'attachment'),
        mimeType: clampStr(mimeType, 120, 'application/pdf'),
        dataUrl,
        sizeBytes: dataUrl.length,
        visibility,
        purpose,
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `media/${mediaId}`);
    }
    return { name: file.name, url: toMediaRef(mediaId) };
  },
};
