import express from 'express';
import {
  type AuthenticatedRequest,
  ROLE_DEFAULT_PERMISSIONS,
  isStaffRole,
  optionalAuth,
  requireAuth,
  requireFinancialEnabled,
  requirePermission,
} from '../middleware/auth.ts';
import { store } from '../db/store.ts';
import { INDUSTRIAL_CATEGORIES } from '../../src/data/categories.ts';
import type { AuctionFormat, AuctionLot, AuctionStatus } from '../../src/types/index.ts';

export const auctionRouter = express.Router();

const OFFICIAL_FORMATS = new Set<AuctionFormat>([
  'Forward Auction (FA)',
  'Reverse Auction (RA)',
  'Rank Auction',
  'Sealed E-Tender',
  'E-Property / SARFAESI',
]);

auctionRouter.get('/auctions', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const [rawAuctions, catalogues, allEmdRecords, allTransactions] = await Promise.all([
    store.listAuctions(),
    store.listCatalogues(),
    store.listEmdRecords(),
    store.listTransactions(),
  ]);
  const catalogueDocsMap = new Map(
    catalogues
      .filter((c) => !c.isDeleted)
      .map((c) => [c.id, c.supportingDocuments || []])
  );
  const auctions = rawAuctions.map((lot) =>
    lot.catalogueImportId && catalogueDocsMap.has(lot.catalogueImportId)
      ? {
          ...lot,
          supportingDocuments: catalogueDocsMap.get(lot.catalogueImportId) || [],
        }
      : lot
  );

  const authUser = req.authUser;
  const emdRecords = !authUser
    ? []
    : isStaffRole(authUser.role)
    ? allEmdRecords
    : authUser.role === 'buyer' || authUser.role === 'both'
    ? allEmdRecords.filter((e) => e.userId === authUser.sub)
    : [];

  const transactions = !authUser
    ? []
    : isStaffRole(authUser.role)
    ? allTransactions
    : authUser.role === 'buyer' || authUser.role === 'both'
    ? allTransactions.filter((t) => t.userId === authUser.sub)
    : [];

  res.json({ auctions, emdRecords, transactions });
});

auctionRouter.post('/auctions', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const user = await store.findUserById(req.authUser.sub);
  if (!user) {
    res.status(401).json({ message: 'Account not found.' });
    return;
  }
  const staffPerms = isStaffRole(user.role)
    ? Array.isArray(user.permissions) && user.permissions.length > 0
      ? user.permissions
      : ROLE_DEFAULT_PERMISSIONS[user.role] || []
    : [];
  const canCreateAuction =
    user.role === 'seller' ||
    user.role === 'both' ||
    user.role === 'admin' ||
    staffPerms.includes('manage_auctions') ||
    staffPerms.includes('manage_catalogues');
  if (!canCreateAuction) {
    res.status(403).json({
      message: 'Only Seller, Buyer + Seller, or authorized Auction/Catalogue staff can create auction lots.',
    });
    return;
  }

  const title = String(req.body?.title || '').trim();
  const categorySlug = String(req.body?.categorySlug || 'machinery').trim().toLowerCase();
  const categories = await store.listCategories();
  const availableCategories = categories.length > 0 ? categories : INDUSTRIAL_CATEGORIES;
  const matchedCat =
    availableCategories.find((c) => c.slug === categorySlug) || availableCategories[0];
  const rawFormat = String(req.body?.auctionFormat || 'Forward Auction (FA)') as AuctionFormat;
  const auctionFormat: AuctionFormat = OFFICIAL_FORMATS.has(rawFormat)
    ? rawFormat
    : 'Forward Auction (FA)';

  const startingPrice = Math.max(1000, Number(req.body?.startingPrice || 0));
  const minIncrement = Math.max(500, Number(req.body?.minIncrement || 5000));
  const preBidEmd = Math.max(1000, Number(req.body?.preBidEmd || 25000));
  const quantity = Math.max(1, Number(req.body?.quantity || 1));
  const unit = String(req.body?.unit || 'Lot').trim();
  const location = String(req.body?.location || `${user.city}, ${user.state}`).trim();
  const inspectionDetails = String(
    req.body?.inspectionDetails || 'Mon–Fri 10:00 AM – 4:30 PM with prior confirmation.'
  ).trim();
  const description = String(req.body?.description || '').trim();
  const hsnCode = String(req.body?.hsnCode || '8458').trim();
  const startDate = String(req.body?.startDate || new Date(Date.now() + 48 * 3600 * 1000).toISOString());
  const closingDate = String(
    req.body?.closingDate || new Date(Date.now() + 72 * 3600 * 1000).toISOString()
  );

  if (!title || !description) {
    res.status(400).json({ message: 'Auction title and material description are required.' });
    return;
  }

  const existing = await store.listAuctions();
  const seq = 210 + existing.length;
  const status: AuctionStatus =
    isStaffRole(req.authUser.role) && req.body?.status === 'upcoming'
      ? 'upcoming'
      : 'pending_approval';

  const created: AuctionLot = {
    id: `lot-${Date.now()}`,
    auctionCode: `GEA-AUC-2026-${seq}`,
    title,
    categoryId: matchedCat.id,
    categorySlug: matchedCat.slug,
    categoryName: matchedCat.name,
    auctionFormat,
    sellerId: user.id,
    sellerName: user.companyName,
    sellerVerified: user.status === 'verified',
    description,
    specifications: Array.isArray(req.body?.specifications) ? req.body.specifications : [],
    quantity,
    unit,
    location,
    inspectionDetails,
    startingPrice,
    currentBid: startingPrice,
    minIncrement,
    preBidEmd,
    gstPercent: Number(req.body?.gstPercent ?? 18),
    tcsPercent: Number(req.body?.tcsPercent ?? 1),
    hsnCode,
    startDate,
    closingDate,
    status,
    featured: false,
    imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : '',
    visualMotif: matchedCat.motif,
    bidHistory: [],
    terms: [
      'Official Global E-Auction Private Limited event governed by auction-specific Special Terms & Conditions (STC).',
      'Pre-bid EMD deposit and auction registration required prior to participation.',
    ],
    totalBids: 0,
    registeredBidders: 0,
    isSampleData: false,
  };

  await store.createAuction(created);
  res.status(201).json({ auction: created });
});

auctionRouter.patch(
  '/auctions/:id/status',
  requireAuth,
  requirePermission('manage_auctions'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const nextStatus = String(req.body?.status || '') as AuctionStatus;
    if (!['live', 'upcoming', 'completed', 'pending_approval'].includes(nextStatus)) {
      res.status(400).json({ message: 'Invalid auction status.' });
      return;
    }
    const rejectionReason =
      typeof req.body?.rejectionReason === 'string'
        ? req.body.rejectionReason.trim().slice(0, 400)
        : '';

    const updated = await store.updateAuction(id, {
      status: nextStatus,
      rejectionReason: nextStatus === 'pending_approval' ? rejectionReason : '',
    });
    if (!updated) {
      res.status(404).json({ message: 'Auction lot not found.' });
      return;
    }

    if (updated.sourceListingId && (nextStatus === 'live' || nextStatus === 'upcoming')) {
      await store.updateListing(updated.sourceListingId, {
        auctionSubmissionStatus: 'published',
        linkedAuctionId: updated.id,
        linkedAuctionCode: updated.auctionCode,
      });
    }

    await store.logActivity({
      actorId: req.authUser?.sub || 'admin',
      actorName: req.authUser?.email || 'Admin',
      actorRole: req.authUser?.role || 'admin',
      action: `AUCTION_STATUS_${nextStatus.toUpperCase()}`,
      entityType: 'auction',
      entityId: updated.auctionCode,
      details: rejectionReason
        ? `Auction ${updated.auctionCode} moved to ${nextStatus} (${rejectionReason}).`
        : `Auction ${updated.auctionCode} moved to ${nextStatus}.`,
    });

    if (nextStatus === 'live' || nextStatus === 'upcoming' || nextStatus === 'completed') {
      await store.createNotification({
        recipientUserId: updated.sellerId,
        title: `Auction ${nextStatus.toUpperCase()}: ${updated.auctionCode}`,
        message: `"${updated.title}" is now ${nextStatus}.`,
        type: 'auction_published',
        targetRoute: `/auction/${updated.id}`,
        auctionId: updated.id,
        auctionCode: updated.auctionCode,
        entityType: 'auction',
        entityId: updated.id,
      });
    }

    res.json({ auction: updated });
  }
);

auctionRouter.delete(
  '/auctions/:id',
  requireAuth,
  requirePermission('manage_auctions'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await store.findAuctionById(id);
    if (!existing) {
      res.status(404).json({ message: 'Auction lot not found.' });
      return;
    }
    const permanent = String(req.query.permanent || '') === 'true';
    if (permanent) {
      await store.deleteAuction(id);
    } else {
      await store.softDeleteAuction(id, req.authUser?.sub || 'admin');
    }
    await store.logActivity({
      actorId: req.authUser?.sub || 'admin',
      actorName: req.authUser?.email || 'Admin',
      actorRole: req.authUser?.role || 'admin',
      action: permanent ? 'AUCTION_PERMANENTLY_DELETED' : 'AUCTION_MOVED_TO_RECYCLE_BIN',
      entityType: 'auction',
      entityId: existing.auctionCode || id,
      details: `${permanent ? 'Permanently deleted' : 'Moved to Recycle Bin'} official auction lot ${existing.title || id}.`,
    });
    res.json({ ok: true, softDeleted: !permanent });
  }
);

auctionRouter.post(
  '/auctions/:id/register',
  requireAuth,
  requireFinancialEnabled,
  async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const user = await store.findUserById(req.authUser.sub);
  if (!user) {
    res.status(401).json({ message: 'User account not found.' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({ message: 'Suspended accounts cannot register for official auctions.' });
    return;
  }
  if (user.role !== 'buyer' && user.role !== 'both') {
    res.status(403).json({
      message: isStaffRole(user.role)
        ? 'Admin and departmental staff accounts cannot register as auction bidders.'
        : 'Seller-only accounts cannot register as auction bidders. Use a Buyer or Buyer + Seller account.',
    });
    return;
  }

  const id = String(req.params.id || '').trim();
  const lot = await store.findAuctionById(id);
  if (!lot) {
    res.status(404).json({ message: 'Auction lot not found.' });
    return;
  }
  if (lot.status === 'completed' || lot.status === 'pending_approval') {
    res.status(400).json({
      message: 'EMD registration is only open for upcoming or live official auctions.',
    });
    return;
  }
  if (lot.sellerId === user.id) {
    res.status(400).json({ message: 'Auction sellers cannot register as bidders on their own lot.' });
    return;
  }

  const allEmd = await store.listEmdRecords();
  const existingRegistration = allEmd.find(
    (e) => e.userId === user.id && e.auctionId === lot.id && e.status !== 'Refunded'
  );
  if (existingRegistration) {
    res.status(409).json({
      message: `You are already registered for this lot (${existingRegistration.referenceNo} · ${existingRegistration.status}).`,
    });
    return;
  }

  const rawPaymentMode = String(req.body?.paymentMode || 'NEFT / RTGS');
  const allowedModes = new Set(['NEFT / RTGS', 'Virtual Account', 'Bank Guarantee']);
  const paymentMode = allowedModes.has(rawPaymentMode)
    ? (rawPaymentMode as 'NEFT / RTGS' | 'Virtual Account' | 'Bank Guarantee')
    : 'NEFT / RTGS';

  const updated = await store.updateAuction(id, {
    registeredBidders: (lot.registeredBidders || 0) + 1,
  });

  const emdRecord = await store.addEmdRecord({
    id: `emd-${Date.now()}`,
    referenceNo: `GEA-EMD-${Math.floor(1000 + Math.random() * 9000)}`,
    userId: user.id,
    companyName: user.companyName,
    auctionId: lot.id,
    auctionCode: lot.auctionCode,
    auctionTitle: lot.title,
    amount: lot.preBidEmd,
    paymentMode,
    status: 'Pending',
    date: new Date().toISOString(),
    isDemo: false,
  });

  await store.logActivity({
    actorId: user.id,
    actorName: user.companyName,
    actorRole: user.role,
    action: 'AUCTION_EMD_REGISTERED',
    entityType: 'emd',
    entityId: emdRecord.referenceNo,
    details: `${user.companyName} submitted ₹${lot.preBidEmd.toLocaleString('en-IN')} Pre-Bid EMD (${paymentMode}) for ${lot.auctionCode}.`,
  });

  await store.createNotification({
    recipientRoles: ['admin', 'accounts_manager', 'auction_manager'],
    title: `Pre-Bid EMD Verification Pending: ${emdRecord.referenceNo}`,
    message: `${user.companyName} registered ₹${lot.preBidEmd.toLocaleString('en-IN')} (${paymentMode}) for ${lot.auctionCode}.`,
    type: 'emd',
    targetRoute: '/dashboard/admin?tab=emd',
    auctionId: lot.id,
    auctionCode: lot.auctionCode,
    entityType: 'emd',
    entityId: emdRecord.id,
  });

  res.status(201).json({ auction: updated, emdRecord });
});

auctionRouter.post(
  '/auctions/:id/bids',
  requireAuth,
  requireFinancialEnabled,
  async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const user = await store.findUserById(req.authUser.sub);
  if (!user) {
    res.status(401).json({ message: 'User account not found.' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({ message: 'Suspended accounts cannot place official bids.' });
    return;
  }
  if (user.role !== 'buyer' && user.role !== 'both') {
    res.status(403).json({
      message: isStaffRole(user.role)
        ? 'Admin and departmental staff accounts cannot participate in live bidding.'
        : 'Seller-only accounts cannot place bids. Use a Buyer or Buyer + Seller account.',
    });
    return;
  }

  const id = String(req.params.id || '').trim();
  const amount = Number(req.body?.amount || 0);
  const lot = await store.findAuctionById(id);
  if (!lot) {
    res.status(404).json({ message: 'Auction lot not found.' });
    return;
  }
  if (lot.sellerId === user.id) {
    res.status(403).json({ message: 'Sellers cannot bid on their own auction lot.' });
    return;
  }
  if (lot.status !== 'live') {
    res.status(400).json({ message: 'Bidding is only open on verified live official auctions.' });
    return;
  }
  const closingMs = Date.parse(lot.closingDate);
  if (Number.isFinite(closingMs) && Date.now() > closingMs) {
    res.status(400).json({ message: 'This auction lot has passed its scheduled closing time.' });
    return;
  }

  const allEmd = await store.listEmdRecords();
  const emd = allEmd.find(
    (e) => e.userId === user.id && e.auctionId === lot.id && e.status !== 'Refunded'
  );
  if (!emd) {
    res.status(403).json({
      message: 'Register and verify Pre-Bid EMD for this lot before submitting bids.',
    });
    return;
  }
  if (emd.status !== 'Verified') {
    res.status(403).json({
      message: `Pre-Bid EMD (${emd.referenceNo}) is currently ${emd.status} and awaiting Admin verification.`,
    });
    return;
  }

  const minRequired = lot.currentBid + lot.minIncrement;
  if (!Number.isFinite(amount) || amount < minRequired) {
    res.status(400).json({
      message: `Minimum required bid is ₹${minRequired.toLocaleString('en-IN')}.`,
    });
    return;
  }

  const previousTopBid = [...(lot.bidHistory || [])].sort((a, b) => b.amount - a.amount)[0];

  const entry = {
    id: `bid-${Date.now()}`,
    auctionId: lot.id,
    bidderId: user.id,
    bidderCompany: user.companyName,
    bidderCode: `BID-${user.id.slice(-4).toUpperCase()}`,
    amount: Math.round(amount),
    timestamp: new Date().toISOString(),
    isDemo: false,
  };

  const updated = await store.updateAuction(id, {
    currentBid: entry.amount,
    totalBids: (lot.totalBids || 0) + 1,
    bidHistory: [entry, ...(lot.bidHistory || [])],
  });

  await store.logActivity({
    actorId: user.id,
    actorName: user.companyName,
    actorRole: user.role,
    action: 'AUCTION_BID_PLACED',
    entityType: 'bid',
    entityId: lot.auctionCode,
    details: `${user.companyName} placed ₹${entry.amount.toLocaleString('en-IN')} on ${lot.auctionCode}.`,
  });

  if (previousTopBid && previousTopBid.bidderId !== user.id) {
    await store.createNotification({
      recipientUserId: previousTopBid.bidderId,
      title: `Outbid Alert on ${lot.auctionCode}`,
      message: `Your bid of ₹${previousTopBid.amount.toLocaleString('en-IN')} on "${lot.title}" has been surpassed (New highest bid: ₹${entry.amount.toLocaleString('en-IN')}).`,
      type: 'outbid',
      targetRoute: `/auction/${lot.id}`,
      auctionId: lot.id,
      auctionCode: lot.auctionCode,
      newBidAmount: entry.amount,
      previousBidAmount: previousTopBid.amount,
      entityType: 'bid',
      entityId: entry.id,
    });
  }

  if (lot.sellerId && lot.sellerId !== user.id && lot.sellerId !== 'admin-1') {
    await store.createNotification({
      recipientUserId: lot.sellerId,
      title: `New Bid on ${lot.auctionCode}`,
      message: `A verified bidder placed ₹${entry.amount.toLocaleString('en-IN')} on your lot "${lot.title}".`,
      type: 'bid',
      targetRoute: `/auction/${lot.id}`,
      auctionId: lot.id,
      auctionCode: lot.auctionCode,
      newBidAmount: entry.amount,
      entityType: 'bid',
      entityId: entry.id,
    });
  }

  res.status(201).json({ auction: updated, bid: entry });
});
