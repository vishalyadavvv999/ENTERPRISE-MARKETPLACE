import express from 'express';
import { requireAuth, requirePermission, requireRole } from '../middleware/auth.ts';
import { store } from '../db/store.ts';
import type { BusinessInquiry } from '../../src/types/index.ts';

export const contactRouter = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_MAX_SUBMISSIONS = 5;
const DUPLICATE_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

const ipSubmissionLog = new Map<string, number[]>();
const recentInquiryFingerprints = new Map<string, number>();

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const timestamps = (ipSubmissionLog.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_SUBMISSIONS) {
    ipSubmissionLog.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  ipSubmissionLog.set(ip, timestamps);
  return true;
}

function isDuplicateInquiry(email: string, phoneDigits: string, message: string): boolean {
  const now = Date.now();
  for (const [key, ts] of recentInquiryFingerprints.entries()) {
    if (now - ts > DUPLICATE_COOLDOWN_MS) {
      recentInquiryFingerprints.delete(key);
    }
  }
  const fingerprint = `${email.toLowerCase()}|${phoneDigits}|${message.toLowerCase()}`;
  const prev = recentInquiryFingerprints.get(fingerprint);
  if (prev && now - prev < DUPLICATE_COOLDOWN_MS) {
    return true;
  }
  recentInquiryFingerprints.set(fingerprint, now);
  return false;
}

contactRouter.get('/contact-info', async (_req, res) => {
  const info = await store.getContactInfo();
  if (!info.isApproved) {
    res.json({
      contactInfo: {
        contactPersonName: info.contactPersonName,
        phone: '',
        whatsappNumber: '',
        email: '',
        address: info.address,
        operatingHours: info.operatingHours,
        enablePhone: false,
        enableWhatsapp: false,
        enableEmail: false,
        isApproved: false,
        updatedAt: info.updatedAt,
      },
    });
    return;
  }
  res.json({
    contactInfo: {
      contactPersonName: info.contactPersonName,
      phone: info.enablePhone ? info.phone : '',
      whatsappNumber: info.enableWhatsapp ? info.whatsappNumber : '',
      email: info.enableEmail ? info.email : '',
      address: info.address,
      operatingHours: info.operatingHours,
      enablePhone: info.enablePhone,
      enableWhatsapp: info.enableWhatsapp,
      enableEmail: info.enableEmail,
      isApproved: info.isApproved,
      updatedAt: info.updatedAt,
    },
  });
});

contactRouter.get(
  '/admin/contact-info',
  requireAuth,
  requirePermission('manage_content', 'manage_enquiries'),
  async (_req, res) => {
    const contactInfo = await store.getContactInfo();
    res.json({ contactInfo });
  }
);

contactRouter.put(
  '/admin/contact-info',
  requireAuth,
  requireRole('admin'),
  async (req, res) => {
    const phone = cleanText(req.body?.phone, 40);
    const whatsappNumber = cleanText(req.body?.whatsappNumber, 40);
    const email = cleanText(req.body?.email, 120).toLowerCase();
    const address = cleanText(req.body?.address, 320);
    const contactPersonName = cleanText(req.body?.contactPersonName, 120);
    const operatingHours = cleanText(req.body?.operatingHours, 120);

    if (!phone || !whatsappNumber || !email || !address || !contactPersonName) {
      res.status(400).json({
        message: 'Phone, WhatsApp, email, address, and contact person name are all required.',
      });
      return;
    }

    if (contactPersonName.length < 2) {
      res.status(400).json({ message: 'Contact person name must be at least 2 characters.' });
      return;
    }
    if (address.length < 5) {
      res.status(400).json({ message: 'Company address must be at least 5 characters.' });
      return;
    }

    const phoneDigits = phone.replace(/\D/g, '');
    const waDigits = whatsappNumber.replace(/\D/g, '');
    if (phoneDigits.length < 8 || phoneDigits.length > 15 || !/^[+\d\s()-]{8,40}$/.test(phone)) {
      res.status(400).json({ message: 'Please enter a valid business phone number (8–15 digits).' });
      return;
    }
    if (
      waDigits.length < 10 ||
      waDigits.length > 15 ||
      !/^[+\d\s()-]{10,40}$/.test(whatsappNumber)
    ) {
      res.status(400).json({
        message: 'Please enter a valid WhatsApp number with country code (10–15 digits).',
      });
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ message: 'Please enter a valid business email address.' });
      return;
    }

    const updated = await store.updateContactInfo({
      contactPersonName,
      phone,
      whatsappNumber,
      email,
      address,
      operatingHours,
      enablePhone:
        typeof req.body?.enablePhone === 'boolean' ? req.body.enablePhone : undefined,
      enableWhatsapp:
        typeof req.body?.enableWhatsapp === 'boolean' ? req.body.enableWhatsapp : undefined,
      enableEmail:
        typeof req.body?.enableEmail === 'boolean' ? req.body.enableEmail : undefined,
      isApproved:
        typeof req.body?.isApproved === 'boolean' ? req.body.isApproved : undefined,
    });
    res.json({ contactInfo: updated });
  }
);

contactRouter.post('/business-inquiries', async (req, res) => {
  // Honeypot anti-spam trap: bots typically populate hidden website fields
  if (typeof req.body?.website === 'string' && req.body.website.trim().length > 0) {
    res.status(400).json({ message: 'Spam submission rejected.' });
    return;
  }

  const name = cleanText(req.body?.name, 100);
  const companyName = cleanText(req.body?.companyName, 120);
  const phone = cleanText(req.body?.phone, 24);
  const email = cleanText(req.body?.email, 120).toLowerCase();
  const interestedMaterial = cleanText(req.body?.interestedMaterial, 160);
  const inquiryMessage = cleanText(req.body?.inquiryMessage, 2000);
  const sourcePage = cleanText(req.body?.sourcePage, 80) || 'Website';
  const auctionCode = cleanText(req.body?.auctionCode, 60);
  const listingCode = cleanText(req.body?.listingCode, 60);

  if (!name || !companyName || !phone || !email || !interestedMaterial || !inquiryMessage) {
    res.status(400).json({
      message:
        'Please provide your name, company name, phone number, email, interested material, and message.',
    });
    return;
  }

  if (name.length < 2) {
    res.status(400).json({ message: 'Please enter your full name (at least 2 characters).' });
    return;
  }
  if (companyName.length < 2) {
    res.status(400).json({ message: 'Please enter a valid company name.' });
    return;
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 8 || phoneDigits.length > 15 || !/^[+\d\s()-]{8,24}$/.test(phone)) {
    res.status(400).json({ message: 'Please enter a valid phone number (8 to 15 digits).' });
    return;
  }
  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({ message: 'Please enter a valid email address.' });
    return;
  }
  if (interestedMaterial.length < 2) {
    res.status(400).json({ message: 'Please specify the material or service of interest.' });
    return;
  }
  if (inquiryMessage.length < 10) {
    res.status(400).json({
      message: 'Please provide at least 10 characters in your inquiry message.',
    });
    return;
  }

  const clientIp = getClientIp(req);
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({
      message: 'Too many inquiries submitted from your connection. Please wait 15 minutes and try again.',
    });
    return;
  }
  if (isDuplicateInquiry(email, phoneDigits, inquiryMessage)) {
    res.status(429).json({
      message: 'This inquiry was already received recently. Our team will respond shortly.',
    });
    return;
  }

  const created: BusinessInquiry = {
    id: `binq-${Date.now()}`,
    name,
    companyName,
    phone,
    email,
    interestedMaterial,
    inquiryMessage,
    sourcePage,
    sourceModule: auctionCode ? 'auction' : listingCode ? 'marketplace' : 'contact_us',
    auctionCode: auctionCode || undefined,
    listingCode: listingCode || undefined,
    status: 'new',
    followUps: [],
    createdAt: new Date().toISOString(),
  };

  await store.createBusinessInquiry(created);

  await store.createNotification({
    recipientRoles: ['admin', 'support_staff', 'auction_manager'],
    title: `New Business Enquiry: ${interestedMaterial}`,
    message: `${companyName} (${name}) submitted an enquiry via ${sourcePage}: ${inquiryMessage.slice(0, 120)}`,
    type: 'inquiry',
    targetRoute: '/dashboard/admin?tab=enquiries_hub',
    entityType: 'enquiry',
    entityId: created.id,
  });

  res.status(201).json({
    inquiry: {
      id: created.id,
      status: created.status,
      interestedMaterial: created.interestedMaterial,
      createdAt: created.createdAt,
    },
  });
});

contactRouter.get(
  '/admin/business-inquiries',
  requireAuth,
  requirePermission('manage_enquiries', 'manage_content'),
  async (_req, res) => {
    const inquiries = await store.listBusinessInquiries();
    res.json({ inquiries });
  }
);

contactRouter.patch(
  '/admin/business-inquiries/:id',
  requireAuth,
  requirePermission('manage_enquiries', 'manage_content'),
  async (req, res) => {
    const id = cleanText(req.params.id, 80);
    const status = String(req.body?.status || '') as BusinessInquiry['status'];
    const adminNotes =
      typeof req.body?.adminNotes === 'string' ? cleanText(req.body.adminNotes, 400) : undefined;

    const updates: Partial<Pick<BusinessInquiry, 'status' | 'adminNotes'>> = {};
    if (['new', 'reviewed', 'resolved'].includes(status)) {
      updates.status = status;
    }
    if (adminNotes !== undefined) {
      updates.adminNotes = adminNotes;
    }

    const updated = await store.updateBusinessInquiry(id, updates);
    if (!updated) {
      res.status(404).json({ message: 'Business inquiry not found.' });
      return;
    }
    res.json({ inquiry: updated });
  }
);
