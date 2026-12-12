import express from 'express';
import {
  type AuthenticatedRequest,
  isStaffRole,
  optionalAuth,
  requireAuth,
  requirePermission,
} from '../middleware/auth.ts';
import { sanitizeUser, store } from '../db/store.ts';
import { INDUSTRIAL_CATEGORIES } from '../../src/data/categories.ts';
import { ENV } from '../config/env.ts';
import type {
  AuctionLead,
  AuctionLeadStatus,
  LogisticsRequest,
  LogisticsRequestStatus,
  LogisticsServiceType,
  PlanCategory,
  PlanRequest,
  PurchaseRequirement,
  Quotation,
  RevenueTransaction,
  RevenueType,
  VerificationRequest,
} from '../../src/types/index.ts';

export const enterpriseRouter = express.Router();

const LEAD_STATUSES = new Set<AuctionLeadStatus>([
  'New',
  'Contacted',
  'Under Discussion',
  'Inspection Required',
  'Proposal Sent',
  'Converted',
  'Closed',
]);

const LOGISTICS_SERVICES = new Set<LogisticsServiceType>([
  'Material Inspection',
  'Transportation',
  'Loading & Unloading',
  'Warehousing',
  'Industrial Logistics',
]);

const LOGISTICS_STATUSES = new Set<LogisticsRequestStatus>([
  'New',
  'Assigned',
  'In Progress',
  'Completed',
  'Closed',
]);

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

// ---------- AUCTION LEADS ("SELL THROUGH GLOBAL E-AUCTION") ----------

enterpriseRouter.post('/auction-leads', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (String(req.body?.website || '').trim()) {
      res.status(400).json({ message: 'Invalid submission.' });
      return;
    }

    const companyName = String(req.body?.companyName || '').trim();
    const contactPerson = String(req.body?.contactPerson || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const gstNumber = String(req.body?.gstNumber || '').trim().toUpperCase();
    const materialCategory = String(req.body?.materialCategory || '').trim();
    const materialDescription = String(req.body?.materialDescription || '').trim();
    const estimatedQuantity = String(req.body?.estimatedQuantity || '').trim();
    const unit = String(req.body?.unit || 'MT').trim();
    const location = String(req.body?.location || '').trim();
    const expectedValue = String(req.body?.expectedValue || '').trim();
    const remarks = String(req.body?.remarks || '').trim();

    if (companyName.length < 2 || contactPerson.length < 2) {
      res.status(400).json({ message: 'Company name and contact person are required.' });
      return;
    }
    if (!isValidPhone(phone)) {
      res.status(400).json({ message: 'Please provide a valid 10+ digit contact number.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ message: 'Please provide a valid corporate email address.' });
      return;
    }
    if (!materialCategory || materialDescription.length < 10 || !estimatedQuantity || !location) {
      res.status(400).json({
        message: 'Material category, description, estimated quantity, and location are required.',
      });
      return;
    }

    const rawAttachments = Array.isArray(req.body?.attachments) ? req.body.attachments : [];
    const attachments = rawAttachments
      .filter(
        (a: unknown) =>
          a &&
          typeof a === 'object' &&
          typeof (a as { url?: unknown }).url === 'string' &&
          String((a as { url: string }).url).startsWith('/uploads/')
      )
      .map((a: { name?: unknown; url: string }) => ({
        name: String(a.name || 'Attachment').slice(0, 80),
        url: a.url,
      }))
      .slice(0, 6);

    const existingCount = (await store.listAuctionLeads()).length;
    const settings = await store.getSettings();
    const rawAuctionType = String(req.body?.auctionTypeRequested || 'Forward Auction (FA)');
    const auctionTypeRequested = (
      [
        'Forward Auction (FA)',
        'Reverse Auction (RA)',
        'Industrial Scrap Auction',
        'Machinery Auction',
      ].includes(rawAuctionType)
        ? rawAuctionType
        : 'Forward Auction (FA)'
    ) as NonNullable<AuctionLead['auctionTypeRequested']>;

    const serviceFeePercent =
      auctionTypeRequested === 'Reverse Auction (RA)'
        ? settings.reverseAuctionFeePercent ?? 2.0
        : auctionTypeRequested === 'Industrial Scrap Auction'
        ? settings.scrapAuctionFeePercent ?? 2.5
        : auctionTypeRequested === 'Machinery Auction'
        ? settings.machineryAuctionFeePercent ?? 2.0
        : settings.forwardAuctionFeePercent ?? 2.5;

    const numericExpected = Number(expectedValue.replace(/[^\d.]/g, '')) || 0;
    const setupFee = settings.auctionListingSetupFeeINR ?? 4999;
    const estimatedServiceFeeINR =
      numericExpected > 0
        ? Math.round((numericExpected * serviceFeePercent) / 100 + setupFee)
        : setupFee;

    const now = new Date().toISOString();
    const lead: AuctionLead = {
      id: `lead-${Date.now()}`,
      leadCode: `GEA-LEAD-${1001 + existingCount}`,
      companyName: companyName.slice(0, 140),
      contactPerson: contactPerson.slice(0, 100),
      phone: phone.slice(0, 30),
      email: email.slice(0, 120),
      gstNumber: gstNumber.slice(0, 20),
      materialCategory: materialCategory.slice(0, 100),
      materialDescription: materialDescription.slice(0, 1500),
      estimatedQuantity: estimatedQuantity.slice(0, 40),
      unit: unit.slice(0, 30),
      location: location.slice(0, 160),
      expectedValue: expectedValue.slice(0, 60),
      attachments,
      remarks: remarks.slice(0, 800),
      auctionTypeRequested,
      serviceFeePercent,
      estimatedServiceFeeINR,
      status: 'New',
      assignedTo: '',
      adminNotes: '',
      userId: req.authUser?.sub || '',
      createdAt: now,
      updatedAt: now,
    };

    await store.createAuctionLead(lead);
    await store.createNotification({
      recipientRoles: ['admin', 'auction_manager', 'support_staff'],
      title: `New E-Auction Mandate Lead: ${lead.leadCode}`,
      message: `${lead.companyName} requested ${lead.auctionTypeRequested} for ${lead.materialCategory} (${lead.estimatedQuantity} ${lead.unit}).`,
      type: 'inquiry',
      targetRoute: '/dashboard/admin?tab=auction_leads',
      entityType: 'enquiry',
      entityId: lead.id,
    });
    res.status(201).json({ lead });
  } catch {
    res.status(500).json({ message: 'Unable to submit auction lead right now.' });
  }
});

enterpriseRouter.get('/my/auction-leads', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const all = await store.listAuctionLeads();
  const user = await store.findUserById(req.authUser.sub);
  const mine = all.filter(
    (l) =>
      l.userId === req.authUser?.sub ||
      (user?.email && l.email.toLowerCase() === user.email.toLowerCase())
  );
  res.json({ leads: mine });
});

enterpriseRouter.get(
  '/admin/auction-leads',
  requireAuth,
  requirePermission('manage_auctions', 'manage_enquiries'),
  async (_req, res) => {
    const leads = await store.listAuctionLeads();
    res.json({ leads });
  }
);

enterpriseRouter.patch(
  '/admin/auction-leads/:id',
  requireAuth,
  requirePermission('manage_auctions', 'manage_enquiries'),
  async (req, res) => {
    const id = String(req.params.id || '').trim();
    const updates: Partial<AuctionLead> = {};
    if (typeof req.body?.status === 'string' && LEAD_STATUSES.has(req.body.status as AuctionLeadStatus)) {
      updates.status = req.body.status as AuctionLeadStatus;
    }
    if (typeof req.body?.assignedTo === 'string') {
      updates.assignedTo = req.body.assignedTo.trim().slice(0, 100);
    }
    if (typeof req.body?.adminNotes === 'string') {
      updates.adminNotes = req.body.adminNotes.trim().slice(0, 1000);
    }
    const updated = await store.updateAuctionLead(id, updates);
    if (!updated) {
      res.status(404).json({ message: 'Auction lead not found.' });
      return;
    }
    res.json({ lead: updated });
  }
);

// ---------- LOGISTICS & INSPECTION SERVICE REQUESTS ----------

enterpriseRouter.post('/logistics-requests', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (String(req.body?.website || '').trim()) {
      res.status(400).json({ message: 'Invalid submission.' });
      return;
    }
    const serviceType = String(req.body?.serviceType || 'Material Inspection') as LogisticsServiceType;
    if (!LOGISTICS_SERVICES.has(serviceType)) {
      res.status(400).json({ message: 'Invalid logistics or inspection service type.' });
      return;
    }
    const companyName = String(req.body?.companyName || '').trim();
    const contactPerson = String(req.body?.contactPerson || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const materialDetails = String(req.body?.materialDetails || '').trim();
    const pickupLocation = String(req.body?.pickupLocation || '').trim();

    if (!companyName || !contactPerson || !isValidPhone(phone) || !isValidEmail(email)) {
      res.status(400).json({ message: 'Valid company, contact person, phone, and email are required.' });
      return;
    }
    if (!materialDetails || !pickupLocation) {
      res.status(400).json({ message: 'Material details and pickup/inspection location are required.' });
      return;
    }

    const existingCount = (await store.listLogisticsRequests()).length;
    const item: LogisticsRequest = {
      id: `log-${Date.now()}`,
      requestCode: `GEA-LOG-${501 + existingCount}`,
      serviceType,
      companyName: companyName.slice(0, 140),
      contactPerson: contactPerson.slice(0, 100),
      phone: phone.slice(0, 30),
      email: email.slice(0, 120),
      materialDetails: materialDetails.slice(0, 1000),
      pickupLocation: pickupLocation.slice(0, 160),
      deliveryLocation: String(req.body?.deliveryLocation || '').trim().slice(0, 160),
      preferredDate: String(req.body?.preferredDate || '').trim().slice(0, 30),
      listingCode: String(req.body?.listingCode || '').trim().slice(0, 40),
      auctionCode: String(req.body?.auctionCode || '').trim().slice(0, 40),
      notes: String(req.body?.notes || '').trim().slice(0, 600),
      status: 'New',
      assignedTo: '',
      adminNotes: '',
      userId: req.authUser?.sub || '',
      createdAt: new Date().toISOString(),
    };

    await store.createLogisticsRequest(item);
    res.status(201).json({ request: item });
  } catch {
    res.status(500).json({ message: 'Unable to submit logistics request.' });
  }
});

enterpriseRouter.get(
  '/admin/logistics-requests',
  requireAuth,
  requirePermission('manage_enquiries', 'manage_auctions'),
  async (_req, res) => {
    const requests = await store.listLogisticsRequests();
    res.json({ requests });
  }
);

enterpriseRouter.patch(
  '/admin/logistics-requests/:id',
  requireAuth,
  requirePermission('manage_enquiries', 'manage_auctions'),
  async (req, res) => {
    const id = String(req.params.id || '').trim();
    const updates: Partial<LogisticsRequest> = {};
    if (
      typeof req.body?.status === 'string' &&
      LOGISTICS_STATUSES.has(req.body.status as LogisticsRequestStatus)
    ) {
      updates.status = req.body.status as LogisticsRequestStatus;
    }
    if (typeof req.body?.assignedTo === 'string') {
      updates.assignedTo = req.body.assignedTo.trim().slice(0, 100);
    }
    if (typeof req.body?.adminNotes === 'string') {
      updates.adminNotes = req.body.adminNotes.trim().slice(0, 1000);
    }
    const updated = await store.updateLogisticsRequest(id, updates);
    if (!updated) {
      res.status(404).json({ message: 'Logistics request not found.' });
      return;
    }
    res.json({ request: updated });
  }
);

// ---------- BUSINESS VERIFICATION (STRICT ADMIN APPROVAL) ----------

enterpriseRouter.get('/verification/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const [user, allReqs] = await Promise.all([
    store.findUserById(req.authUser.sub),
    store.listVerificationRequests(),
  ]);
  const myReqs = allReqs.filter((v) => v.userId === req.authUser?.sub);
  res.json({
    verificationStatus: user?.verificationStatus || (user?.status === 'verified' ? 'approved' : 'unverified'),
    requests: myReqs,
  });
});

enterpriseRouter.post(
  '/verification/request',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const user = await store.findUserById(req.authUser.sub);
    if (!user) {
      res.status(404).json({ message: 'Account not found.' });
      return;
    }

    const companyName = String(req.body?.companyName || user.companyName).trim();
    const gstin = String(req.body?.gstin || user.gstin).trim().toUpperCase();
    const address = String(req.body?.address || `${user.city}, ${user.state}`).trim();

    if (!companyName || gstin.length < 10 || address.length < 6) {
      res.status(400).json({
        message: 'Company name, valid GSTIN/registration ID, and business address are required.',
      });
      return;
    }

    const rawDocs = Array.isArray(req.body?.documentUrls) ? req.body.documentUrls : [];
    const documentUrls = rawDocs
      .filter(
        (d: unknown) =>
          d &&
          typeof d === 'object' &&
          typeof (d as { url?: unknown }).url === 'string' &&
          String((d as { url: string }).url).startsWith('/uploads/')
      )
      .map((d: { label?: unknown; url: string }) => ({
        label: String(d.label || 'KYC Document').slice(0, 80),
        url: d.url,
      }))
      .slice(0, 5);

    const requestItem: VerificationRequest = {
      id: `ver-${Date.now()}`,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      companyName: companyName.slice(0, 140),
      gstin: gstin.slice(0, 20),
      address: address.slice(0, 260),
      documentUrls,
      status: 'pending',
      reviewNotes: '',
      submittedAt: new Date().toISOString(),
    };

    await store.createVerificationRequest(requestItem);
    const updatedUser = await store.updateUser(user.id, {
      companyName: requestItem.companyName,
      gstin: requestItem.gstin,
      verificationStatus: 'pending',
    });

    await store.logActivity({
      actorId: user.id,
      actorName: requestItem.companyName,
      actorRole: user.role,
      userId: user.id,
      userRole: user.role,
      companyName: requestItem.companyName,
      activityType: 'VERIFICATION_SUBMITTED',
      recordId: requestItem.id,
      status: 'pending',
      action: 'VERIFICATION_SUBMITTED',
      entityType: 'verification',
      entityId: requestItem.id,
      details: `${requestItem.companyName} submitted business KYC verification documents (GSTIN ${requestItem.gstin}).`,
    });

    res.status(201).json({
      request: requestItem,
      user: updatedUser ? sanitizeUser(updatedUser) : undefined,
    });
  }
);

enterpriseRouter.get(
  '/admin/verifications',
  requireAuth,
  requirePermission('manage_users', 'manage_accounts'),
  async (_req, res) => {
    const verifications = await store.listVerificationRequests();
    res.json({ verifications });
  }
);

enterpriseRouter.patch(
  '/admin/verifications/:id',
  requireAuth,
  requirePermission('manage_users', 'manage_accounts'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const status = String(req.body?.status || '') as 'approved' | 'rejected';
    const reviewNotes = String(req.body?.reviewNotes || '').trim().slice(0, 500);
    if (status !== 'approved' && status !== 'rejected') {
      res.status(400).json({ message: 'Status must be approved or rejected.' });
      return;
    }

    const updated = await store.updateVerificationRequest(id, {
      status,
      reviewNotes,
      reviewedAt: new Date().toISOString(),
    });
    if (!updated) {
      res.status(404).json({ message: 'Verification request not found.' });
      return;
    }

    const isApproved = status === 'approved';
    await store.updateUser(updated.userId, {
      status: isApproved ? 'verified' : 'pending',
      verificationStatus: status,
    });
    await store.syncSellerVerifiedOnListings(updated.userId, isApproved);

    await store.logActivity({
      actorId: req.authUser?.sub || 'admin',
      actorName: req.authUser?.email || 'Admin',
      actorRole: req.authUser?.role || 'admin',
      userId: updated.userId,
      userRole: req.authUser?.role || 'admin',
      companyName: updated.companyName,
      activityType: 'VERIFICATION_REVIEWED',
      recordId: updated.id,
      status: isApproved ? 'approved' : 'rejected',
      action: `VERIFICATION_${status.toUpperCase()}`,
      entityType: 'verification',
      entityId: updated.id,
      details: `${isApproved ? 'Approved' : 'Rejected'} KYC verification for ${updated.companyName}.${reviewNotes ? ` Note: ${reviewNotes}` : ''}`,
    });

    await store.createNotification({
      recipientUserId: updated.userId,
      title: `Business KYC ${isApproved ? 'Verified' : 'Update Required'}`,
      message: isApproved
        ? `Congratulations! ${updated.companyName} is now a Verified Business Partner on GLOBAL E-MARKETPLACE.`
        : `Your KYC verification for ${updated.companyName} requires attention.${reviewNotes ? ` Note: ${reviewNotes}` : ''}`,
      type: 'approval',
      targetRoute: '/dashboard/seller',
      entityType: 'user',
      entityId: updated.userId,
    });

    res.json({ verification: updated });
  }
);

// ---------- B2B QUOTATION ENGINE ----------

enterpriseRouter.get('/quotations/mine', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const all = await store.listQuotations();
  const mine = isStaffRole(req.authUser.role)
    ? all
    : all.filter(
        (q) => q.buyerId === req.authUser?.sub || q.sellerId === req.authUser?.sub
      );
  res.json({ quotations: mine });
});

enterpriseRouter.post('/quotations', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const buyer = await store.findUserById(req.authUser.sub);
  if (!buyer) {
    res.status(404).json({ message: 'Account not found.' });
    return;
  }
  if (buyer.role !== 'buyer' && buyer.role !== 'both') {
    res.status(403).json({
      message: isStaffRole(buyer.role)
        ? 'Admin and departmental staff accounts cannot submit buyer quotation requests.'
        : 'Seller-only accounts cannot request buyer quotations. Use a Buyer or Buyer + Seller account.',
    });
    return;
  }

  const listingId = String(req.body?.listingId || '').trim();
  const listing = await store.findListingById(listingId);
  if (!listing) {
    res.status(404).json({ message: 'Listing not found.' });
    return;
  }

  const quantity = String(req.body?.quantity || `${listing.quantity} ${listing.unit}`).trim();
  const requestedPrice = Number(req.body?.requestedPrice || 0) || undefined;
  const buyerNotes = String(req.body?.buyerNotes || '').trim().slice(0, 800);

  const count = (await store.listQuotations()).length;
  const now = new Date().toISOString();
  const quotation: Quotation = {
    id: `qt-${Date.now()}`,
    quoteCode: `GEA-QT-${2001 + count}`,
    listingId: listing.id,
    listingCode: listing.listingCode,
    listingTitle: listing.title,
    buyerId: buyer.id,
    buyerName: buyer.name,
    buyerCompany: buyer.companyName,
    buyerEmail: buyer.email,
    buyerPhone: buyer.phone,
    sellerId: listing.sellerId,
    sellerCompany: listing.sellerCompany,
    quantity,
    requestedPrice,
    buyerNotes,
    status: 'requested',
    createdAt: now,
    updatedAt: now,
  };

  await store.createQuotation(quotation);
  await store.logActivity({
    actorId: buyer.id,
    actorName: buyer.companyName,
    actorRole: buyer.role,
    userId: buyer.id,
    userRole: buyer.role,
    companyName: buyer.companyName,
    activityType: 'QUOTATION_REQUESTED',
    recordId: quotation.quoteCode,
    status: 'requested',
    action: 'QUOTATION_REQUESTED',
    entityType: 'quotation',
    entityId: quotation.quoteCode,
    details: `${buyer.companyName} requested quotation ${quotation.quoteCode} for "${listing.title}" (${quantity}).`,
  });
  await store.createNotification({
    recipientUserId: listing.sellerId,
    title: `New Quotation Request: ${quotation.quoteCode}`,
    message: `${buyer.companyName} requested a formal quote for "${listing.title}" (${quantity}).`,
    type: 'inquiry',
    targetRoute: '/dashboard/seller?tab=quotations',
    listingId: listing.id,
    entityType: 'quotation',
    entityId: quotation.id,
  });
  res.status(201).json({ quotation });
});

enterpriseRouter.patch('/quotations/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const id = String(req.params.id || '').trim();
  const existing = await store.findQuotationById(id);
  if (!existing) {
    res.status(404).json({ message: 'Quotation not found.' });
    return;
  }

  const isSeller = existing.sellerId === req.authUser.sub;
  const isBuyer = existing.buyerId === req.authUser.sub;
  const isAdmin = isStaffRole(req.authUser.role);
  if (!isSeller && !isBuyer && !isAdmin) {
    res.status(403).json({ message: 'Access denied for this quotation.' });
    return;
  }

  const updates: Partial<Quotation> = {};
  if (isSeller || isAdmin) {
    if (typeof req.body?.quotedUnitPrice === 'number' && req.body.quotedUnitPrice > 0) {
      updates.quotedUnitPrice = Math.round(req.body.quotedUnitPrice);
    }
    if (typeof req.body?.gstPercent === 'number' && req.body.gstPercent >= 0) {
      updates.gstPercent = req.body.gstPercent;
    }
    if (typeof req.body?.validityDays === 'number' && req.body.validityDays >= 1) {
      updates.validityDays = req.body.validityDays;
    }
    if (typeof req.body?.deliveryTerms === 'string') {
      updates.deliveryTerms = req.body.deliveryTerms.trim().slice(0, 300);
    }
    if (typeof req.body?.sellerNotes === 'string') {
      updates.sellerNotes = req.body.sellerNotes.trim().slice(0, 800);
    }
    if (req.body?.status === 'quoted' || req.body?.status === 'declined') {
      updates.status = req.body.status;
    }
  }
  if (isBuyer || isAdmin) {
    if (req.body?.status === 'accepted' || req.body?.status === 'declined') {
      updates.status = req.body.status;
    }
  }

  const wasAlreadyQuoted = existing.status === 'quoted';
  const updated = await store.updateQuotation(id, updates);

  if (updated && (isSeller || isAdmin) && updates.status === 'quoted') {
    const actionName = wasAlreadyQuoted ? 'QUOTATION_REVISED' : 'QUOTATION_SENT';
    await store.logActivity({
      actorId: req.authUser.sub,
      actorName: existing.sellerCompany,
      actorRole: req.authUser.role,
      action: actionName,
      entityType: 'enquiry',
      entityId: existing.quoteCode,
      details: `${wasAlreadyQuoted ? 'Revised' : 'Sent'} formal quotation ${existing.quoteCode} for "${existing.listingTitle}" @ ₹${(updated.quotedUnitPrice || 0).toLocaleString('en-IN')} + ${updated.gstPercent ?? 18}% GST.`,
    });
    await store.createNotification({
      recipientUserId: existing.buyerId,
      title: `${wasAlreadyQuoted ? 'Revised' : 'Official'} Quotation ${existing.quoteCode}`,
      message: `${existing.sellerCompany} ${wasAlreadyQuoted ? 'revised' : 'issued'} a formal quote at ₹${(updated.quotedUnitPrice || 0).toLocaleString('en-IN')} (+${updated.gstPercent ?? 18}% GST) for "${existing.listingTitle}".`,
      type: 'seller_response',
      targetRoute: '/dashboard/buyer?tab=quotations',
      listingId: existing.listingId,
      entityType: 'quotation',
      entityId: existing.id,
    });
  } else if (updated && isBuyer && (updates.status === 'accepted' || updates.status === 'declined')) {
    await store.logActivity({
      actorId: req.authUser.sub,
      actorName: existing.buyerCompany,
      actorRole: req.authUser.role,
      userId: req.authUser.sub,
      userRole: req.authUser.role,
      companyName: existing.buyerCompany,
      activityType: `QUOTATION_${updates.status.toUpperCase()}`,
      recordId: existing.quoteCode,
      status: updates.status,
      action: `QUOTATION_${updates.status.toUpperCase()}`,
      entityType: 'quotation',
      entityId: existing.quoteCode,
      details: `${existing.buyerCompany} ${updates.status} quotation ${existing.quoteCode} from ${existing.sellerCompany}.`,
    });
    await store.createNotification({
      recipientUserId: existing.sellerId,
      title: `Quotation ${updates.status.toUpperCase()}: ${existing.quoteCode}`,
      message: `${existing.buyerCompany} ${updates.status} your quotation for "${existing.listingTitle}".`,
      type: 'seller_response',
      targetRoute: '/dashboard/seller?tab=quotations',
      listingId: existing.listingId,
      entityType: 'quotation',
      entityId: existing.id,
    });
  }

  res.json({ quotation: updated });
});

// ---------- BUYER PURCHASE REQUIREMENTS (RFQs) ----------

enterpriseRouter.get('/requirements', async (_req, res) => {
  const all = await store.listPurchaseRequirements();
  res.json({ requirements: all.filter((r) => r.status === 'open') });
});

enterpriseRouter.get('/requirements/mine', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const all = await store.listPurchaseRequirements();
  res.json({
    requirements: all.filter((r) => r.buyerId === req.authUser?.sub),
  });
});

enterpriseRouter.post('/requirements', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const buyer = await store.findUserById(req.authUser.sub);
  if (!buyer) {
    res.status(404).json({ message: 'Account not found.' });
    return;
  }
  if (buyer.role !== 'buyer' && buyer.role !== 'both') {
    res.status(403).json({
      message: isStaffRole(buyer.role)
        ? 'Admin and departmental staff accounts cannot post buyer RFQs.'
        : 'Seller-only accounts cannot post buyer purchase requirements. Use a Buyer or Buyer + Seller account.',
    });
    return;
  }

  const title = String(req.body?.title || '').trim();
  const categorySlug = String(req.body?.categorySlug || 'ms-scrap').trim();
  const matchedCat =
    INDUSTRIAL_CATEGORIES.find((c) => c.slug === categorySlug) || INDUSTRIAL_CATEGORIES[0];
  const quantity = String(req.body?.quantity || '').trim();
  const unit = String(req.body?.unit || 'MT').trim();
  const targetBudget = String(req.body?.targetBudget || '').trim();
  const city = String(req.body?.city || buyer.city).trim();
  const state = String(req.body?.state || buyer.state).trim();
  const description = String(req.body?.description || '').trim();

  if (title.length < 5 || !quantity || description.length < 10) {
    res.status(400).json({
      message: 'Requirement title, quantity, and technical specifications are required.',
    });
    return;
  }

  const count = (await store.listPurchaseRequirements()).length;
  const item: PurchaseRequirement = {
    id: `req-${Date.now()}`,
    reqCode: `GEA-RFQ-${301 + count}`,
    buyerId: buyer.id,
    buyerName: buyer.name,
    buyerCompany: buyer.companyName,
    title: title.slice(0, 140),
    categorySlug: matchedCat.slug,
    categoryName: matchedCat.name,
    quantity: quantity.slice(0, 40),
    unit: unit.slice(0, 20),
    targetBudget: targetBudget.slice(0, 60),
    city: city.slice(0, 80),
    state: state.slice(0, 80),
    description: description.slice(0, 1000),
    isBulkOrder: Boolean(req.body?.isBulkOrder),
    isPriorityBuyer: Boolean(buyer.isPriorityBuyer),
    deliveryTimeline: String(req.body?.deliveryTimeline || '').trim().slice(0, 80),
    status: 'open',
    createdAt: new Date().toISOString(),
  };

  await store.createPurchaseRequirement(item);
  await store.logActivity({
    actorId: buyer.id,
    actorName: buyer.companyName,
    actorRole: buyer.role,
    userId: buyer.id,
    userRole: buyer.role,
    companyName: buyer.companyName,
    activityType: 'REQUIREMENT_CREATED',
    recordId: item.reqCode,
    status: 'open',
    action: 'REQUIREMENT_CREATED',
    entityType: 'requirement',
    entityId: item.reqCode,
    details: `${buyer.companyName} posted buying requirement ${item.reqCode}: "${item.title}" (${item.quantity} ${item.unit}).`,
  });
  res.status(201).json({ requirement: item });
});

enterpriseRouter.patch(
  '/requirements/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const existing = await store.findPurchaseRequirementById(id);
    if (!existing) {
      res.status(404).json({ message: 'Requirement not found.' });
      return;
    }
    if (existing.buyerId !== req.authUser.sub && !isStaffRole(req.authUser.role)) {
      res.status(403).json({ message: 'Access denied.' });
      return;
    }
    const status = String(req.body?.status || '') as PurchaseRequirement['status'];
    if (!['open', 'fulfilled', 'closed'].includes(status)) {
      res.status(400).json({ message: 'Invalid status.' });
      return;
    }
    const updated = await store.updatePurchaseRequirement(id, { status });
    await store.logActivity({
      actorId: req.authUser.sub,
      actorName: req.authUser.email,
      actorRole: req.authUser.role,
      userId: req.authUser.sub,
      userRole: req.authUser.role,
      companyName: existing.buyerCompany,
      activityType: 'REQUIREMENT_UPDATED',
      recordId: existing.reqCode,
      status,
      action: `REQUIREMENT_${status.toUpperCase()}`,
      entityType: 'requirement',
      entityId: existing.reqCode,
      details: `Updated buying requirement ${existing.reqCode} ("${existing.title}") status to ${status}.`,
    });
    res.json({ requirement: updated });
  }
);

// ---------- SUBSCRIPTION PLANS, REQUESTS & PAYMENT GATEWAY CONFIG ----------

enterpriseRouter.get('/plans', async (_req, res) => {
  const plans = await store.listPlans();
  res.json({ plans });
});

enterpriseRouter.put(
  '/admin/plans/:id',
  requireAuth,
  requirePermission('manage_accounts'),
  async (req, res) => {
    const id = String(req.params.id || '').trim();
    const updates: Record<string, unknown> = {};
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      updates.name = req.body.name.trim().slice(0, 90);
    }
    if (typeof req.body?.code === 'string' && req.body.code.trim()) {
      updates.code = req.body.code.trim().slice(0, 40);
    }
    if (typeof req.body?.targetAudience === 'string' && req.body.targetAudience.trim()) {
      updates.targetAudience = req.body.targetAudience.trim().slice(0, 100);
    }
    if (typeof req.body?.planCategory === 'string') {
      updates.planCategory = req.body.planCategory.trim() as PlanCategory;
    }
    if (typeof req.body?.revenueType === 'string') {
      updates.revenueType = req.body.revenueType.trim() as RevenueType;
    }
    if (typeof req.body?.priceMonthlyINR === 'number' && req.body.priceMonthlyINR >= 0) {
      updates.priceMonthlyINR = Math.round(req.body.priceMonthlyINR);
    }
    if (typeof req.body?.durationDays === 'number' && req.body.durationDays >= 1) {
      updates.durationDays = Math.round(req.body.durationDays);
    }
    if (typeof req.body?.maxActiveListings === 'number' && req.body.maxActiveListings >= 0) {
      updates.maxActiveListings = Math.round(req.body.maxActiveListings);
    }
    if (typeof req.body?.featuredSlots === 'number' && req.body.featuredSlots >= 0) {
      updates.featuredSlots = Math.round(req.body.featuredSlots);
    }
    if (typeof req.body?.extraListingCredits === 'number' && req.body.extraListingCredits >= 0) {
      updates.extraListingCredits = Math.round(req.body.extraListingCredits);
    }
    if (typeof req.body?.billingLabel === 'string') {
      updates.billingLabel = req.body.billingLabel.trim().slice(0, 80);
    }
    if (typeof req.body?.tagline === 'string') {
      updates.tagline = req.body.tagline.trim().slice(0, 180);
    }
    if (typeof req.body?.priorityInquiryAccess === 'boolean') {
      updates.priorityInquiryAccess = req.body.priorityInquiryAccess;
    }
    if (typeof req.body?.verifiedBadgeIncluded === 'boolean') {
      updates.verifiedBadgeIncluded = req.body.verifiedBadgeIncluded;
    }
    if (typeof req.body?.isActive === 'boolean') {
      updates.isActive = req.body.isActive;
    }
    if (typeof req.body?.isPopular === 'boolean') {
      updates.isPopular = req.body.isPopular;
    }
    if (Array.isArray(req.body?.features)) {
      updates.features = req.body.features
        .map((f: unknown) => String(f).trim())
        .filter(Boolean)
        .slice(0, 12);
    }
    const updated = await store.updatePlan(id, updates);
    if (!updated) {
      res.status(404).json({ message: 'Plan not found.' });
      return;
    }
    res.json({ plan: updated });
  }
);

enterpriseRouter.post('/plans/request', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const user = await store.findUserById(req.authUser.sub);
  if (!user) {
    res.status(404).json({ message: 'Account not found.' });
    return;
  }
  const planId = String(req.body?.planId || '').trim();
  const plans = await store.listPlans();
  const plan = plans.find((p) => p.id === planId);
  if (!plan) {
    res.status(404).json({ message: 'Subscription plan not found.' });
    return;
  }

  if (plan.priceMonthlyINR > 0) {
    const [settings, siteCfg] = await Promise.all([
      store.getSettings(),
      store.getSiteConfig(),
    ]);
    if (
      settings.freeLaunchPhase !== false ||
      (!siteCfg.financialModulesEnabled && !settings.financialModulesEnabled)
    ) {
      res.status(403).json({
        code: 'FINANCIAL_MODULE_DISABLED',
        message: 'Paid membership upgrades are disabled during the free launch phase.',
      });
      return;
    }
  }

  const now = new Date();
  const durationDays = Math.max(1, plan.durationDays || 30);
  const expiresAt = new Date(now.getTime() + durationDays * 86400 * 1000).toISOString();
  const autoRenew = Boolean(req.body?.autoRenew);
  let revenueTransactionId: string | undefined;

  if (plan.priceMonthlyINR > 0) {
    const existingCount = (await store.listRevenueTransactions()).length;
    const gstAmountINR = Math.round(plan.priceMonthlyINR * 0.18);
    const tx: RevenueTransaction = {
      id: `rev-${Date.now()}`,
      invoiceNo: `GEA-INV-${now.getFullYear()}-${String(101 + existingCount).padStart(4, '0')}`,
      userId: user.id,
      customerCompany: user.companyName,
      customerEmail: user.email,
      revenueType: plan.revenueType || 'seller_subscription',
      referenceCode: plan.code,
      referenceEntityId: plan.id,
      description: `${plan.name} (${plan.billingLabel})`,
      baseAmountINR: plan.priceMonthlyINR,
      gstAmountINR,
      totalAmountINR: plan.priceMonthlyINR + gstAmountINR,
      paymentMethod: 'NEFT_RTGS',
      paymentStatus: 'pending',
      expiresAt,
      autoRenew,
      createdAt: now.toISOString(),
    };
    await store.createRevenueTransaction(tx);
    revenueTransactionId = tx.id;
  }

  const reqItem: PlanRequest = {
    id: `planreq-${Date.now()}`,
    userId: user.id,
    companyName: user.companyName,
    email: user.email,
    phone: user.phone,
    planId: plan.id,
    planName: plan.name,
    amountINR: plan.priceMonthlyINR,
    revenueTransactionId,
    expiresAt,
    autoRenew,
    status: plan.priceMonthlyINR === 0 ? 'active' : 'awaiting_payment',
    notes: String(req.body?.notes || '').trim().slice(0, 400),
    createdAt: now.toISOString(),
  };

  await store.createPlanRequest(reqItem);
  if (plan.priceMonthlyINR === 0) {
    await store.updateUser(user.id, {
      subscriptionPlanId: plan.id,
      subscriptionPlanName: plan.name,
      membershipExpiresAt: expiresAt,
    });
  }
  res.status(201).json({ planRequest: reqItem });
});

enterpriseRouter.get('/plans/my-requests', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const all = await store.listPlanRequests();
  res.json({
    planRequests: all.filter((r) => r.userId === req.authUser?.sub),
  });
});

enterpriseRouter.get(
  '/admin/plan-requests',
  requireAuth,
  requirePermission('manage_accounts'),
  async (_req, res) => {
    const planRequests = await store.listPlanRequests();
    res.json({ planRequests });
  }
);

enterpriseRouter.patch(
  '/admin/plan-requests/:id',
  requireAuth,
  requirePermission('manage_accounts'),
  async (req, res) => {
    const id = String(req.params.id || '').trim();
    const status = String(req.body?.status || '') as PlanRequest['status'];
    if (!['awaiting_payment', 'active', 'cancelled'].includes(status)) {
      res.status(400).json({ message: 'Invalid plan request status.' });
      return;
    }
    const updated = await store.updatePlanRequest(id, {
      status,
      notes: typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : undefined,
    });
    if (!updated) {
      res.status(404).json({ message: 'Plan request not found.' });
      return;
    }
    if (status === 'active') {
      await store.updateUser(updated.userId, {
        subscriptionPlanId: updated.planId,
        subscriptionPlanName: updated.planName,
      });
    }
    res.json({ planRequest: updated });
  }
);

enterpriseRouter.get('/payment-settings', async (_req, res) => {
  const cfg = await store.getPaymentConfig();
  res.json({
    paymentConfig: {
      provider: cfg.provider,
      enabled: cfg.enabled,
      upiId: cfg.upiId,
      bankDetails: cfg.bankDetails,
      gstBillingNote: cfg.gstBillingNote,
      razorpayConfigured: Boolean(ENV.razorpayKeyId && ENV.razorpayKeySecret),
      razorpayKeyId: ENV.razorpayKeyId || '',
      updatedAt: cfg.updatedAt,
    },
  });
});

enterpriseRouter.get(
  '/admin/payment-settings',
  requireAuth,
  requirePermission('manage_accounts'),
  async (_req, res) => {
    const paymentConfig = await store.getPaymentConfig();
    res.json({ paymentConfig });
  }
);

enterpriseRouter.put(
  '/admin/payment-settings',
  requireAuth,
  requirePermission('manage_accounts'),
  async (req, res) => {
    const updated = await store.updatePaymentConfig(req.body || {});
    res.json({ paymentConfig: updated });
  }
);
