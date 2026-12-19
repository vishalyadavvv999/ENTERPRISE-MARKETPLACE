import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const UPLOADS_DIR = path.resolve(__dirname, '..', '..', 'uploads');

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB

function detectImageExtension(buf: Buffer): '.jpg' | '.png' | '.webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return '.jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return '.png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

export const uploadRouter = express.Router();

uploadRouter.post('/upload', requireAuth, (req: AuthenticatedRequest, res) => {
  const dataUrl = String(req.body?.dataUrl || '');
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({
      message: 'Unsupported image format. Please upload a JPEG, PNG, or WebP file.',
    });
    return;
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    res.status(400).json({ message: 'Image exceeds the 5 MB upload limit.' });
    return;
  }

  const ext = detectImageExtension(buffer);
  if (!ext) {
    res.status(400).json({ message: 'Invalid image file signature.' });
    return;
  }

  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  const filename = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ message: 'Invalid upload destination.' });
    return;
  }

  fs.writeFileSync(targetPath, buffer);
  res.status(201).json({ url: `/uploads/${filename}` });
});

const DOCS_DIR = path.resolve(UPLOADS_DIR, 'docs');
const MAX_DOC_BYTES = 10 * 1024 * 1024; // 10MB

function detectAttachmentExt(
  mimeHint: string,
  buf: Buffer
): '.pdf' | '.jpg' | '.png' | '.webp' | '.docx' | null {
  const imgExt = detectImageExtension(buf);
  if (imgExt) return imgExt;
  // PDF: %PDF-
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return '.pdf';
  }
  // ZIP-based DOCX: PK\x03\x04 and contains word/ internal package entry
  if (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    buf[2] === 0x03 &&
    buf[3] === 0x04 &&
    mimeHint.includes('wordprocessingml') &&
    buf.includes(Buffer.from('word/', 'ascii'))
  ) {
    return '.docx';
  }
  return null;
}

const attachmentRateWindowMs = 10 * 60 * 1000;
const attachmentRateMax = 25;
const attachmentIpHits = new Map<string, number[]>();

function isAttachmentRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (attachmentIpHits.get(ip) || []).filter((ts) => now - ts < attachmentRateWindowMs);
  if (recent.length >= attachmentRateMax) {
    attachmentIpHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  attachmentIpHits.set(ip, recent);
  return false;
}

uploadRouter.post('/upload-attachment', requireAuth, (req: AuthenticatedRequest, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (isAttachmentRateLimited(clientIp)) {
    res.status(429).json({
      message: 'Too many file uploads from this network. Please retry after a few minutes.',
    });
    return;
  }

  const dataUrl = String(req.body?.dataUrl || '');
  const rawName = String(req.body?.fileName || 'document')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);

  const match = dataUrl.match(
    /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) {
    res.status(400).json({
      message: 'Unsupported file format. Please upload PDF, DOCX, JPEG, PNG, or WebP.',
    });
    return;
  }

  const mimeHint = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_DOC_BYTES) {
    res.status(400).json({ message: 'Attachment exceeds the 10 MB upload limit.' });
    return;
  }

  const ext = detectAttachmentExt(mimeHint, buffer);
  if (!ext) {
    res.status(400).json({
      message: 'Unrecognized file signature. Allowed formats: PDF, DOCX, JPEG, PNG, WebP.',
    });
    return;
  }

  if (!fs.existsSync(DOCS_DIR)) {
    fs.mkdirSync(DOCS_DIR, { recursive: true });
  }

  const filename = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(DOCS_DIR, filename);
  if (!targetPath.startsWith(DOCS_DIR + path.sep)) {
    res.status(400).json({ message: 'Invalid upload destination.' });
    return;
  }

  fs.writeFileSync(targetPath, buffer);
  res.status(201).json({
    name: rawName || filename,
    url: `/uploads/docs/${filename}`,
  });
});

