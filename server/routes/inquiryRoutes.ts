import express from 'express';
import {
  type AuthenticatedRequest,
  isStaffRole,
  optionalAuth,
  requireAuth,
} from '../middleware/auth.ts';
import { store } from '../db/store.ts';
import type { EnquiryFollowUp, ProductInquiry } from '../../src/types/index.ts';

export const inquiryRouter = express.Router();

inquiryRouter.post('/inquiries', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const listingId = String(req.body?.listingId || '').trim();
  const listing = await store.findListingById(listingId);
  if (!listing) {
    res.status(404).json({ message: 'Listing not found for inquiry.' });
    return;
  }

  const senderUser = req.authUser ? await store.findUserById(req.authUser.sub) : null;
  if (senderUser && (isStaffRole(senderUser.role) || senderUser.role === 'seller')) {
    res.status(403).json({
      message: isStaffRole(senderUser.role)
        ? 'Admin and departmental staff accounts cannot submit buyer inquiries.'
        : 'Seller-only accounts cannot submit buyer inquiries. Use a Buyer or Buyer + Seller account.',
    });
    return;
  }

  const buyerName = String(req.body?.buyerName || senderUser?.name || '').trim();
  const buyerCompany = String(
    req.body?.buyerCompany || senderUser?.companyName || 'Direct Industrial Buyer'
  ).trim();
  const buyerPhone = String(req.body?.buyerPhone || senderUser?.phone || '').trim();
  const buyerEmail = String(req.body?.buyerEmail || senderUser?.email || '').trim();
  const quantityRequired = String(req.body?.quantityRequired || '').trim();
  const offerPrice = req.body?.offerPrice ? Number(req.body.offerPrice) : undefined;
  const message = String(req.body?.message || '').trim();

  if (!buyerName || !buyerPhone || !buyerEmail || !message) {
    res.status(400).json({
      message: 'Please include your name, phone, email, and inquiry message.',
    });
    return;
  }

  const inquiry: ProductInquiry = {
    id: `inq-${Date.now()}`,
    listingId: listing.id,
    listingCode: listing.listingCode,
    listingTitle: listing.title,
    sellerId: listing.sellerId,
    sellerCompany: listing.sellerCompany,
    buyerId: senderUser?.id || `guest-${Date.now()}`,
    buyerName,
    buyerCompany,
    buyerPhone,
    buyerEmail,
    quantityRequired: quantityRequired || undefined,
    offerPrice: offerPrice && Number.isFinite(offerPrice) ? offerPrice : undefined,
    message,
    status: 'new',
    sourceModule:
      listing.listingType === 'scrap'
        ? 'scrap'
        : listing.listingType === 'machinery'
        ? 'machinery'
        : 'marketplace',
    followUps: [],
    createdAt: new Date().toISOString(),
  };

  await store.createInquiry(inquiry);
  await store.logActivity({
    actorId: senderUser?.id || inquiry.buyerId,
    actorName: buyerCompany || buyerName,
    actorRole: senderUser?.role || 'buyer',
    userId: senderUser?.id || inquiry.buyerId,
    userRole: senderUser?.role || 'buyer',
    companyName: buyerCompany,
    activityType: 'ENQUIRY_SENT',
    recordId: inquiry.id,
    status: 'success',
    action: 'ENQUIRY_SENT',
    entityType: 'enquiry',
    entityId: inquiry.id,
    details: `${buyerCompany} sent product enquiry for "${listing.title}" (${listing.listingCode}) to ${listing.sellerCompany}.`,
  });

  await store.createNotification({
    recipientUserId: listing.sellerId,
    title: `New Buyer Enquiry: ${listing.listingCode}`,
    message: `${buyerCompany} (${buyerName}) enquired about "${listing.title}": ${message.slice(0, 120)}`,
    type: 'inquiry',
    targetRoute: '/dashboard/seller?tab=inquiries',
    listingId: listing.id,
    entityType: 'enquiry',
    entityId: inquiry.id,
  });

  await store.createNotification({
    recipientRoles: ['admin', 'support_staff'],
    title: `Marketplace Enquiry Received (${listing.listingCode})`,
    message: `${buyerCompany} -> ${listing.sellerCompany} for "${listing.title}".`,
    type: 'inquiry',
    targetRoute: '/dashboard/admin?tab=marketplace',
    listingId: listing.id,
    entityType: 'enquiry',
    entityId: inquiry.id,
  });

  res.status(201).json({ inquiry });
});

inquiryRouter.get('/inquiries/sent', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const all = await store.listInquiries();
  const mine = all.filter(
    (inq) =>
      inq.buyerId === req.authUser!.sub ||
      inq.buyerEmail.toLowerCase() === req.authUser!.email.toLowerCase()
  );
  res.json({ inquiries: mine });
});

inquiryRouter.get('/inquiries/received', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const all = await store.listInquiries();
  const received = isStaffRole(req.authUser.role)
    ? all
    : all.filter((inq) => inq.sellerId === req.authUser!.sub);
  res.json({ inquiries: received });
});

inquiryRouter.patch('/inquiries/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const id = String(req.params.id || '').trim();
  const existing = await store.findInquiryById(id);
  if (!existing) {
    res.status(404).json({ message: 'Inquiry not found.' });
    return;
  }

  const staff = isStaffRole(req.authUser.role);
  if (existing.sellerId !== req.authUser.sub && !staff) {
    res.status(403).json({ message: 'Only the seller or authorized staff can respond to this inquiry.' });
    return;
  }

  const replyMessage =
    typeof req.body?.replyMessage === 'string' ? req.body.replyMessage.trim() : existing.replyMessage;
  const status =
    req.body?.status === 'new' ||
    req.body?.status === 'replied' ||
    req.body?.status === 'closed'
      ? req.body.status
      : replyMessage
      ? 'replied'
      : existing.status;

  let followUps = existing.followUps || [];
  if (typeof req.body?.replyMessage === 'string' && req.body.replyMessage.trim()) {
    const actor = await store.findUserById(req.authUser.sub);
    const fup: EnquiryFollowUp = {
      id: `fup-${Date.now()}`,
      actorId: req.authUser.sub,
      actorName: actor?.name || req.authUser.email,
      actorRole: req.authUser.role,
      note: req.body.replyMessage.trim().slice(0, 1200),
      statusAfter: status,
      createdAt: new Date().toISOString(),
    };
    followUps = [...followUps, fup];
  }

  const updated = await store.updateInquiry(id, { replyMessage, status, followUps });

  await store.logActivity({
    actorId: req.authUser.sub,
    actorName: existing.sellerCompany || req.authUser.email,
    actorRole: req.authUser.role,
    userId: req.authUser.sub,
    userRole: req.authUser.role,
    companyName: existing.sellerCompany,
    activityType: status === 'replied' ? 'ENQUIRY_REPLIED' : 'ENQUIRY_STATUS_UPDATED',
    recordId: existing.id,
    status: 'success',
    action: `ENQUIRY_${status.toUpperCase()}`,
    entityType: 'enquiry',
    entityId: existing.id,
    details: `${existing.sellerCompany} updated enquiry for "${existing.listingTitle}" (${existing.listingCode}) to ${status}.`,
  });

  if (
    existing.buyerId &&
    !existing.buyerId.startsWith('guest-') &&
    typeof req.body?.replyMessage === 'string' &&
    req.body.replyMessage.trim()
  ) {
    await store.createNotification({
      recipientUserId: existing.buyerId,
      title: `Seller Reply: ${existing.listingCode}`,
      message: `${existing.sellerCompany} replied to your enquiry for "${existing.listingTitle}": ${req.body.replyMessage.trim().slice(0, 120)}`,
      type: 'seller_response',
      targetRoute: '/dashboard/buyer?tab=my_enquiries',
      listingId: existing.listingId,
      entityType: 'enquiry',
      entityId: existing.id,
    });
  }

  res.json({ inquiry: updated });
});
