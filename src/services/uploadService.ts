import { apiClient } from './apiClient';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

export const uploadService = {
  async uploadImage(file: File): Promise<string> {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw new Error('Only JPEG, PNG, or WebP images are supported.');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('Each image must be 5 MB or smaller.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    const { data } = await apiClient.post<{ url: string }>('/upload', {
      fileName: file.name,
      dataUrl,
    });
    return data.url;
  },

  async uploadAttachment(file: File): Promise<{ name: string; url: string }> {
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
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('Each attachment must be 10 MB or smaller.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    const { data } = await apiClient.post<{ name: string; url: string }>(
      '/upload-attachment',
      {
        fileName: file.name,
        dataUrl,
      }
    );
    return data;
  },
};
