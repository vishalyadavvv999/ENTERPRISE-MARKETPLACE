import express from 'express';
import {
  type AuthenticatedRequest,
  isStaffRole,
  requireAuth,
  requirePermission,
  requireStaff,
} from '../middleware/auth.ts';
import { store } from '../db/store.ts';
import { INDUSTRIAL_CATEGORIES } from '../../src/data/categories.ts';
import type {
  AuctionFormat,
  AuctionLead,
  AuctionLot,
  BusinessInquiry,
  CatalogueImport,
  EcosystemOverviewData,
  EnquiryFollowUp,
  ProductInquiry,
  UserRole,
} from '../../src/types/index.ts';

export const ecosystemRouter = express.Router();

// ---------- 1. CENTRAL NOTIFICATION SYSTEM ----------

ecosystemRouter.get('/notifications', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const notifications = await store.listNotificationsForUser(
    req.authUser.sub,
    req.authUser.role
  );
  res.json({ notifications });
});

ecosystemRouter.patch(
  '/notifications/:id/read',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const ok = await store.markNotificationRead(id, req.authUser.sub);
    if (!ok) {
      res.status(404).json({ message: 'Notification not found.' });
      return;
    }
    res.json({ ok: true });
  }
);

ecosystemRouter.post(
  '/notifications/read-all',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    await store.markAllNotificationsRead(req.authUser.sub, req.authUser.role);
    res.json({ ok: true });
  }
);

ecosystemRouter.post(
  '/admin/notifications/broadcast',
  requireAuth,
  requirePermission('manage_content', 'manage_auctions'),
  async (req: AuthenticatedRequest, res) => {
    const title = String(req.body?.title || '').trim().slice(0, 140);
    const message = String(req.body?.message || '').trim().slice(0, 800);
    const targetRoute = String(req.body?.targetRoute || '/auctions').trim().slice(0, 160);
    const rawRoles = Array.isArray(req.body?.recipientRoles) ? req.body.recipientRoles : [];
    const recipientRoles = rawRoles.filter(Boolean) as UserRole[];

    if (!title || !message) {
      res.status(400).json({ message: 'Notification title and message are required.' });
      return;
    }

    const created = await store.createNotification({
      title,
      message,
      type: 'system',
      targetRoute,
      broadcast: recipientRoles.length === 0,
      recipientRoles: recipientRoles.length > 0 ? recipientRoles : undefined,
      entityType: 'notification',
      entityId: 'broadcast',
    });

    await store.logActivity({
      actorId: req.authUser?.sub || 'admin',
      actorName: req.authUser?.email || 'Staff',
      actorRole: req.authUser?.role || 'admin',
      action: 'NOTIFICATION_BROADCAST',
      entityType: 'notification',
      entityId: created.id,
      details: `Dispatched central notification "${title}".`,
    });

    res.status(201).json({ notification: created });
  }
);

// ---------- 2. MARKETPLACE <-> E-AUCTION PRODUCT PIPELINE ----------

ecosystemRouter.post(
  '/listings/:id/submit-for-auction',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const listing = await store.findListingById(id);
    if (!listing || listing.isDeleted) {
      res.status(404).json({ message: 'Product listing not found.' });
      return;
    }

    const isOwner = listing.sellerId === req.authUser.sub;
    const staff = isStaffRole(req.authUser.role);
    if (!isOwner && !staff) {
      res.status(403).json({ message: 'Only the product owner or staff can submit this product for E-Auction.' });
      return;
    }

    if (
      listing.auctionSubmissionStatus &&
      !['none', 'rejected'].includes(listing.auctionSubmissionStatus)
    ) {
      res.status(409).json({
        message: `This product is already in the E-Auction pipeline (${listing.auctionSubmissionStatus}).`,
      });
      return;
    }

    const user = await store.findUserById(listing.sellerId);
    const auctionTypeRequested = (
      [
        'Forward Auction (FA)',
        'Reverse Auction (RA)',
        'Industrial Scrap Auction',
        'Machinery Auction',
      ].includes(String(req.body?.auctionTypeRequested || ''))
        ? String(req.body.auctionTypeRequested)
        : listing.listingType === 'scrap'
        ? 'Industrial Scrap Auction'
        : listing.listingType === 'machinery'
        ? 'Machinery Auction'
        : 'Forward Auction (FA)'
    ) as NonNullable<AuctionLead['auctionTypeRequested']>;

    const note = String(req.body?.note || '').trim().slice(0, 600);
    const expectedValue = String(req.body?.expectedValue || listing.price || '').trim();
    const now = new Date().toISOString();
    const existingLeads = await store.listAuctionLeads();

    const lead: AuctionLead = {
      id: `lead-sub-${Date.now()}`,
      leadCode: `GEA-LEAD-${1001 + existingLeads.length}`,
      companyName: listing.sellerCompany || user?.companyName || 'Verified Seller',
      contactPerson: listing.sellerName || user?.name || 'Seller Representative',
      phone: listing.sellerPhone || user?.phone || '',
      email: listing.sellerEmail || user?.email || '',
      gstNumber: listing.gstNumber || user?.gstin || '',
      materialCategory: listing.categoryName,
      materialDescription: listing.description,
      estimatedQuantity: String(listing.quantity),
      unit: listing.unit,
      location: listing.location || `${listing.city}, ${listing.state}`,
      expectedValue: String(expectedValue),
      attachments: (listing.images || []).slice(0, 4).map((url, idx) => ({
        name: `${listing.listingCode}-photo-${idx + 1}`,
        url,
      })),
      remarks: note || `Submitted directly from Marketplace Listing ${listing.listingCode}.`,
      auctionTypeRequested,
      status: 'New',
      assignedTo: '',
      adminNotes: `Linked Marketplace Product: ${listing.listingCode}`,
      userId: listing.sellerId,
      sourceListingId: listing.id,
      sourceListingCode: listing.listingCode,
      createdAt: now,
      updatedAt: now,
    };

    await store.createAuctionLead(lead);

    const updatedListing = await store.updateListing(listing.id, {
      auctionSubmissionStatus: 'submitted',
      auctionSubmissionNote: note || 'Submitted by seller for Official E-Auction review.',
      linkedAuctionLeadId: lead.id,
      submittedForAuctionAt: now,
    });

    await store.logActivity({
      actorId: req.authUser.sub,
      actorName: user?.companyName || req.authUser.email,
      actorRole: req.authUser.role,
      action: 'LISTING_SUBMITTED_FOR_AUCTION',
      entityType: 'listing',
      entityId: listing.listingCode,
      details: `${listing.sellerCompany} submitted ${listing.listingCode} ("${listing.title}") for Official E-Auction review (${lead.leadCode}).`,
    });

    await store.createNotification({
      recipientRoles: ['admin', 'auction_manager', 'catalogue_manager'],
      title: `New E-Auction Submission: ${listing.listingCode}`,
      message: `${listing.sellerCompany} submitted "${listing.title}" (${listing.quantity} ${listing.unit}) for Official E-Auction approval.`,
      type: 'approval',
      targetRoute: '/dashboard/admin?tab=ecosystem',
      listingId: listing.id,
      entityType: 'listing',
      entityId: listing.id,
    });

    await store.createNotification({
      recipientUserId: listing.sellerId,
      title: `E-Auction Request Received: ${listing.listingCode}`,
      message: `Your product "${listing.title}" is now queued for Admin & Auction Manager review (${lead.leadCode}).`,
      type: 'approval',
      targetRoute: '/dashboard/seller?tab=my_listings',
      listingId: listing.id,
      entityType: 'listing',
      entityId: listing.id,
    });

    res.status(201).json({ listing: updatedListing, lead });
  }
);

ecosystemRouter.get(
  '/admin/auction-submissions',
  requireAuth,
  requirePermission('manage_auctions', 'manage_catalogues', 'moderate_listings', 'view_reports'),
  async (_req, res) => {
    const [listings, leads, catalogues, auctions] = await Promise.all([
      store.listListings(),
      store.listAuctionLeads(),
      store.listCatalogues(),
      store.listAuctions(),
    ]);

    const submissions = listings
      .filter((l) => l.auctionSubmissionStatus && l.auctionSubmissionStatus !== 'none')
      .map((l) => ({
        listing: l,
        lead: leads.find((ld) => ld.id === l.linkedAuctionLeadId || ld.sourceListingId === l.id) || null,
        catalogue: catalogues.find((c) => c.id === l.linkedCatalogueId || c.linkedListingId === l.id) || null,
        auction: auctions.find((a) => a.id === l.linkedAuctionId || a.sourceListingId === l.id) || null,
      }))
      .sort((a, b) => {
        const ta = Date.parse(a.listing.submittedForAuctionAt || a.listing.createdAt);
        const tb = Date.parse(b.listing.submittedForAuctionAt || b.listing.createdAt);
        return tb - ta;
      });

    res.json({ submissions });
  }
);

ecosystemRouter.patch(
  '/admin/auction-submissions/:listingId/review',
  requireAuth,
  requirePermission('manage_auctions', 'moderate_listings'),
  async (req: AuthenticatedRequest, res) => {
    const listingId = String(req.params.listingId || '').trim();
    const action = String(req.body?.action || '').trim();
    const note = String(req.body?.note || '').trim().slice(0, 600);

    if (!['under_review', 'approved', 'rejected'].includes(action)) {
      res.status(400).json({ message: 'Invalid submission review action.' });
      return;
    }

    const listing = await store.findListingById(listingId);
    if (!listing || listing.isDeleted) {
      res.status(404).json({ message: 'Marketplace product not found.' });
      return;
    }

    const updated = await store.updateListing(listingId, {
      auctionSubmissionStatus: action as 'under_review' | 'approved' | 'rejected',
      auctionSubmissionNote: note || listing.auctionSubmissionNote,
    });

    if (listing.linkedAuctionLeadId) {
      await store.updateAuctionLead(listing.linkedAuctionLeadId, {
        status:
          action === 'rejected'
            ? 'Closed'
            : action === 'approved'
            ? 'Proposal Sent'
            : 'Under Discussion',
        adminNotes: note || `Marked ${action} by ${req.authUser?.email}`,
        assignedTo: req.authUser?.email || 'Auction Desk',
      });
    }

    await store.logActivity({
      actorId: req.authUser?.sub || 'staff',
      actorName: req.authUser?.email || 'Staff',
      actorRole: req.authUser?.role || 'auction_manager',
      action: `AUCTION_SUBMISSION_${action.toUpperCase()}`,
      entityType: 'listing',
      entityId: listing.listingCode,
      details: `Marked ${listing.listingCode} auction submission as ${action}${note ? `: ${note}` : '.'}`,
    });

    await store.createNotification({
      recipientUserId: listing.sellerId,
      title: `Auction Submission ${action === 'rejected' ? 'Declined' : action === 'approved' ? 'Approved' : 'Under Review'}: ${listing.listingCode}`,
      message:
        note ||
        `Your product "${listing.title}" has been updated to "${action.replace('_', ' ')}" by Auction Operations.`,
      type: 'approval',
      targetRoute: '/dashboard/seller?tab=my_listings',
      listingId: listing.id,
      entityType: 'listing',
      entityId: listing.id,
    });

    res.json({ listing: updated });
  }
);

ecosystemRouter.post(
  '/admin/auction-submissions/:listingId/approve-to-catalogue',
  requireAuth,
  requirePermission('manage_auctions', 'manage_catalogues'),
  async (req: AuthenticatedRequest, res) => {
    const listingId = String(req.params.listingId || '').trim();
    const listing = await store.findListingById(listingId);
    if (!listing || listing.isDeleted) {
      res.status(404).json({ message: 'Marketplace product not found.' });
      return;
    }

    const now = new Date().toISOString();
    const categories = await store.listCategories();
    const availableCats = categories.length > 0 ? categories : INDUSTRIAL_CATEGORIES;
    const cat = availableCats.find((c) => c.slug === listing.categorySlug) || availableCats[0];

    const auctionTitle =
      String(req.body?.auctionTitle || '').trim() || `Official E-Auction: ${listing.title}`;
    const auctionFormat = (
      [
        'Forward Auction (FA)',
        'Reverse Auction (RA)',
        'Rank Auction',
        'Sealed E-Tender',
        'E-Property / SARFAESI',
      ].includes(String(req.body?.auctionFormat || ''))
        ? String(req.body.auctionFormat)
        : 'Forward Auction (FA)'
    ) as AuctionFormat;

    const startingPrice = Math.max(
      1000,
      Number(req.body?.startingPrice || listing.price || 100000)
    );
    const minIncrement = Math.max(500, Number(req.body?.minIncrement || 5000));
    const preBidEmd = Math.max(
      1000,
      Number(req.body?.preBidEmd || Math.round(startingPrice * 0.1))
    );
    const startDate =
      String(req.body?.startDate || '').trim() ||
      new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const closingDate =
      String(req.body?.closingDate || '').trim() ||
      new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const publishImmediately = req.body?.publishImmediately !== false;
    const publishStatus: 'upcoming' | 'live' =
      req.body?.publishStatus === 'live' ? 'live' : 'upcoming';

    const catId = `catimp-sub-${Date.now()}`;
    const refNo = `GEA-CAT-${String(Date.now()).slice(-6)}`;
    const lotTempId = `lot-sub-${Date.now()}`;
    const extractedLot = {
      tempId: lotTempId,
      lotNumber: 'LOT-01',
      title: listing.title,
      materialDescription: listing.description,
      categorySlug: cat.slug,
      quantity: listing.quantity,
      unit: listing.unit,
      hsnCode: listing.hsnCode || cat.hsnChapter.split('/')[0]?.trim() || '8479',
      gstPercent: 18,
      tcsPercent: 1,
      emdAmount: preBidEmd,
      startingPrice,
      minIncrement,
      location: listing.location || `${listing.city}, ${listing.state}`,
      auctionDate: startDate,
      closingDate,
      imageUrl: listing.images?.[0] || '',
      gallery: listing.images || [],
      uncertainFields: [],
      include: true,
    };

    let createdAuction: AuctionLot | null = null;
    if (publishImmediately) {
      const allAuctions = await store.listAuctions();
      const seq = 300 + allAuctions.length;
      const auctionId = `lot-eco-${Date.now()}`;
      createdAuction = {
        id: auctionId,
        auctionCode: `GEA-AUC-2026-${seq}`,
        title: auctionTitle,
        categoryId: listing.categoryId || cat.id,
        categorySlug: cat.slug,
        categoryName: cat.name,
        auctionFormat,
        sellerId: listing.sellerId,
        sellerName: listing.sellerCompany,
        sellerVerified: listing.sellerVerified,
        description: listing.description,
        specifications: [
          ...(listing.specifications || []),
          { label: 'Source Marketplace Code', value: listing.listingCode },
          { label: 'Catalogue Ref', value: refNo },
        ],
        quantity: listing.quantity,
        unit: listing.unit,
        location: listing.location || `${listing.city}, ${listing.state}`,
        inspectionDetails: 'Site inspection available by prior appointment via Global E-Auction.',
        startingPrice,
        currentBid: startingPrice,
        minIncrement,
        preBidEmd,
        gstPercent: 18,
        tcsPercent: 1,
        hsnCode: extractedLot.hsnCode,
        startDate,
        closingDate,
        status: publishStatus,
        featured: true,
        imageUrl: listing.images?.[0] || '',
        gallery: listing.images || [],
        visualMotif: listing.visualMotif || cat.motif,
        bidHistory: [],
        terms: [
          `Converted from verified seller listing ${listing.listingCode} under official catalogue ${refNo}.`,
          'Pre-Bid EMD verification required prior to placing live bids.',
        ],
        totalBids: 0,
        registeredBidders: 0,
        isSampleData: false,
        lotNumber: 'LOT-01',
        catalogueImportId: catId,
        catalogueFileUrl: `/api/catalogues/${catId}/download`,
        catalogueFileName: `${refNo}.txt`,
        sourceListingId: listing.id,
        sourceListingCode: listing.listingCode,
      };
      await store.createAuction(createdAuction);
    }

    const catalogue: CatalogueImport = {
      id: catId,
      originalFileName: `${listing.listingCode}-auction-catalogue.txt`,
      storedFileName: '',
      fileUrl: `/api/catalogues/${catId}/download`,
      fileSize: 0,
      mimeType: 'text/plain',
      auctionTitle,
      companyName: listing.sellerCompany,
      auctionReferenceNo: refNo,
      auctionDate: startDate,
      closingDate,
      location: listing.location || `${listing.city}, ${listing.state}`,
      extractionMethod: 'structured-parser',
      lots: [extractedLot],
      status: publishImmediately ? 'approved' : 'draft_review',
      publishedLotIds: createdAuction ? [createdAuction.id] : [],
      version: 1,
      versions: [
        {
          version: 1,
          updatedAt: now,
          updatedBy: req.authUser?.email || 'Auction Manager',
          note: `Initial catalogue created from Marketplace product ${listing.listingCode}.`,
          auctionTitle,
          companyName: listing.sellerCompany,
          auctionReferenceNo: refNo,
          auctionDate: startDate,
          closingDate,
          location: listing.location || `${listing.city}, ${listing.state}`,
          lots: [extractedLot],
        },
      ],
      supportingDocuments: (listing.images || []).slice(0, 4).map((url, idx) => ({
        id: `doc-${Date.now()}-${idx}`,
        name: `${listing.listingCode} Asset Photo ${idx + 1}`,
        url,
        docType: 'image' as const,
        uploadedBy: req.authUser?.email || 'Auction Manager',
        uploadedAt: now,
      })),
      linkedListingId: listing.id,
      uploadedBy: req.authUser?.email || 'Auction Manager',
      createdAt: now,
      approvedAt: publishImmediately ? now : '',
      isDeleted: false,
    };

    await store.createCatalogue(catalogue);

    const updatedListing = await store.updateListing(listing.id, {
      auctionSubmissionStatus: publishImmediately ? 'published' : 'catalogue_created',
      auctionSubmissionNote:
        String(req.body?.note || '').trim() ||
        (createdAuction
          ? `Published as Official Auction ${createdAuction.auctionCode}.`
          : `Converted to Catalogue Draft ${refNo}.`),
      linkedCatalogueId: catalogue.id,
      linkedAuctionId: createdAuction?.id || '',
      linkedAuctionCode: createdAuction?.auctionCode || '',
    });

    if (listing.linkedAuctionLeadId) {
      await store.updateAuctionLead(listing.linkedAuctionLeadId, {
        status: 'Converted',
        linkedCatalogueId: catalogue.id,
        linkedAuctionId: createdAuction?.id || '',
        adminNotes: createdAuction
          ? `Converted to Catalogue ${refNo} and Official Auction ${createdAuction.auctionCode}.`
          : `Converted to Catalogue Draft ${refNo}.`,
      });
    }

    await store.logActivity({
      actorId: req.authUser?.sub || 'staff',
      actorName: req.authUser?.email || 'Staff',
      actorRole: req.authUser?.role || 'auction_manager',
      action: publishImmediately
        ? 'LISTING_CONVERTED_AND_PUBLISHED_AUCTION'
        : 'LISTING_CONVERTED_TO_CATALOGUE',
      entityType: 'catalogue',
      entityId: catalogue.id,
      details: createdAuction
        ? `Converted ${listing.listingCode} -> Catalogue ${refNo} -> Official Auction ${createdAuction.auctionCode} (${publishStatus}).`
        : `Converted ${listing.listingCode} -> Catalogue Draft ${refNo}.`,
    });

    await store.createNotification({
      recipientUserId: listing.sellerId,
      title: createdAuction
        ? `Official Auction Published: ${createdAuction.auctionCode}`
        : `Catalogue Created for ${listing.listingCode}`,
      message: createdAuction
        ? `Your product "${listing.title}" is now published as ${createdAuction.auctionCode} (${publishStatus}).`
        : `Catalogue ${refNo} has been prepared for your product "${listing.title}".`,
      type: 'auction_published',
      targetRoute: createdAuction ? `/auction/${createdAuction.id}` : '/dashboard/seller?tab=my_listings',
      auctionId: createdAuction?.id,
      auctionCode: createdAuction?.auctionCode,
      listingId: listing.id,
      catalogueId: catalogue.id,
      entityType: 'auction',
      entityId: createdAuction?.id || catalogue.id,
    });

    if (createdAuction) {
      await store.createNotification({
        broadcast: true,
        title: `New Official E-Auction Lot: ${createdAuction.auctionCode}`,
        message: `${createdAuction.title} · Starting Bid ₹${createdAuction.startingPrice.toLocaleString('en-IN')} · EMD ₹${createdAuction.preBidEmd.toLocaleString('en-IN')}`,
        type: 'auction_published',
        targetRoute: `/auction/${createdAuction.id}`,
        auctionId: createdAuction.id,
        auctionCode: createdAuction.auctionCode,
        categorySlug: createdAuction.categorySlug,
        entityType: 'auction',
        entityId: createdAuction.id,
      });
    }

    res.status(201).json({
      listing: updatedListing,
      catalogue,
      auction: createdAuction,
    });
  }
);

// ---------- 3. CENTRAL ENQUIRY & FOLLOW-UP HUB ----------

ecosystemRouter.get(
  '/admin/enquiries-hub',
  requireAuth,
  requirePermission('manage_enquiries', 'moderate_listings', 'view_reports'),
  async (_req, res) => {
    const [productInquiries, businessInquiries] = await Promise.all([
      store.listInquiries(),
      store.listBusinessInquiries(),
    ]);

    const normalizedProduct = productInquiries.map((p) => ({
      kind: 'product' as const,
      id: p.id,
      code: p.listingCode,
      subjectTitle: p.listingTitle,
      sourceModule: p.sourceModule || 'marketplace',
      customerName: p.buyerName,
      customerCompany: p.buyerCompany,
      customerPhone: p.buyerPhone,
      customerEmail: p.buyerEmail,
      targetOwner: p.sellerCompany,
      message: p.message,
      replyMessage: p.replyMessage || '',
      status: p.status,
      assignedTo: p.assignedTo || '',
      followUps: p.followUps || [],
      createdAt: p.createdAt,
      raw: p,
    }));

    const normalizedBusiness = businessInquiries.map((b) => ({
      kind: 'business' as const,
      id: b.id,
      code: b.auctionCode || b.listingCode || b.sourcePage || 'CONTACT',
      subjectTitle: b.interestedMaterial,
      sourceModule:
        b.sourceModule || (b.auctionCode ? 'auction' : b.listingCode ? 'marketplace' : 'contact_us'),
      customerName: b.name,
      customerCompany: b.companyName,
      customerPhone: b.phone,
      customerEmail: b.email,
      targetOwner: 'GLOBAL E-AUCTION Desk',
      message: b.inquiryMessage,
      replyMessage: b.adminNotes || '',
      status: b.status,
      assignedTo: b.assignedTo || '',
      followUps: b.followUps || [],
      createdAt: b.createdAt,
      raw: b,
    }));

    const combined = [...normalizedProduct, ...normalizedBusiness].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );

    res.json({
      enquiries: combined,
      summary: {
        total: combined.length,
        productCount: normalizedProduct.length,
        businessCount: normalizedBusiness.length,
        openCount: combined.filter((e) => e.status === 'new').length,
        inProgressCount: combined.filter(
          (e) => e.status === 'replied' || e.status === 'reviewed'
        ).length,
        resolvedCount: combined.filter(
          (e) => e.status === 'closed' || e.status === 'resolved'
        ).length,
        totalFollowUps: combined.reduce((acc, e) => acc + (e.followUps?.length || 0), 0),
      },
    });
  }
);

ecosystemRouter.post(
  '/enquiries/:kind/:id/follow-up',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const kind = req.params.kind === 'business' ? 'business' : req.params.kind === 'product' ? 'product' : '';
    const id = String(req.params.id || '').trim();
    const note = String(req.body?.note || '').trim().slice(0, 1200);
    const nextStatus = String(req.body?.status || '').trim();
    const assignedTo = typeof req.body?.assignedTo === 'string' ? req.body.assignedTo.trim().slice(0, 100) : undefined;

    if (!kind || !id || !note) {
      res.status(400).json({ message: 'Enquiry type, id, and follow-up note are required.' });
      return;
    }

    const actor = await store.findUserById(req.authUser.sub);
    const staff = isStaffRole(req.authUser.role);
    const entry: EnquiryFollowUp = {
      id: `fup-${Date.now()}`,
      actorId: req.authUser.sub,
      actorName: actor?.name || req.authUser.email,
      actorRole: req.authUser.role,
      note,
      statusAfter: nextStatus || undefined,
      createdAt: new Date().toISOString(),
    };

    if (kind === 'product') {
      const existing = await store.findInquiryById(id);
      if (!existing) {
        res.status(404).json({ message: 'Product inquiry not found.' });
        return;
      }
      if (!staff && existing.sellerId !== req.authUser.sub && existing.buyerId !== req.authUser.sub) {
        res.status(403).json({ message: 'You do not have permission to update this inquiry.' });
        return;
      }
      const validStatus = (
        ['new', 'replied', 'closed'].includes(nextStatus)
          ? nextStatus
          : existing.status === 'new'
          ? 'replied'
          : existing.status
      ) as ProductInquiry['status'];

      const updated = await store.updateInquiry(id, {
        status: validStatus,
        assignedTo: assignedTo !== undefined ? assignedTo : existing.assignedTo,
        followUps: [...(existing.followUps || []), entry],
        replyMessage:
          req.authUser.sub === existing.sellerId || staff ? note : existing.replyMessage,
      });

      await store.logActivity({
        actorId: req.authUser.sub,
        actorName: actor?.name || req.authUser.email,
        actorRole: req.authUser.role,
        action: 'PRODUCT_ENQUIRY_FOLLOWUP',
        entityType: 'enquiry',
        entityId: existing.id,
        details: `Follow-up logged on ${existing.listingCode} (${existing.buyerCompany}) — status: ${validStatus}.`,
      });

      if (existing.buyerId && !existing.buyerId.startsWith('guest-')) {
        await store.createNotification({
          recipientUserId: existing.buyerId,
          title: `Enquiry Update: ${existing.listingCode}`,
          message: `${actor?.companyName || 'Seller Desk'} added a response on "${existing.listingTitle}": ${note.slice(0, 120)}`,
          type: 'seller_response',
          targetRoute: '/dashboard/buyer?tab=sent_inquiries',
          listingId: existing.listingId,
          entityType: 'enquiry',
          entityId: existing.id,
        });
      }

      res.json({ inquiry: updated, followUp: entry });
      return;
    }

    if (!staff) {
      res.status(403).json({ message: 'Staff access required for business enquiry follow-ups.' });
      return;
    }

    const existingBiz = await store.findBusinessInquiryById(id);
    if (!existingBiz) {
      res.status(404).json({ message: 'Business inquiry not found.' });
      return;
    }

    const validBizStatus = (
      ['new', 'reviewed', 'resolved'].includes(nextStatus)
        ? nextStatus
        : existingBiz.status === 'new'
        ? 'reviewed'
        : existingBiz.status
    ) as BusinessInquiry['status'];

    const updatedBiz = await store.updateBusinessInquiry(id, {
      status: validBizStatus,
      assignedTo: assignedTo !== undefined ? assignedTo : existingBiz.assignedTo,
      adminNotes: note,
      followUps: [...(existingBiz.followUps || []), entry],
    });

    await store.logActivity({
      actorId: req.authUser.sub,
      actorName: actor?.name || req.authUser.email,
      actorRole: req.authUser.role,
      action: 'BUSINESS_ENQUIRY_FOLLOWUP',
      entityType: 'enquiry',
      entityId: existingBiz.id,
      details: `Follow-up logged for ${existingBiz.companyName} (${existingBiz.interestedMaterial}) — status: ${validBizStatus}.`,
    });

    res.json({ inquiry: updatedBiz, followUp: entry });
  }
);

// ---------- 4. UNIFIED ECOSYSTEM ARCHITECTURE OVERVIEW ----------

ecosystemRouter.get(
  '/admin/ecosystem-overview',
  requireAuth,
  requireStaff,
  async (_req, res) => {
    const [
      users,
      listings,
      catalogues,
      auctions,
      emdRecords,
      productInquiries,
      businessInquiries,
      orders,
      quotations,
      revenue,
      notifications,
      activityLogs,
      reports,
      categories,
      settings,
    ] = await Promise.all([
      store.listUsers(),
      store.listListings(),
      store.listCatalogues(),
      store.listAuctions(),
      store.listEmdRecords(),
      store.listInquiries(),
      store.listBusinessInquiries(),
      store.listOrders(),
      store.listQuotations(),
      store.computeRevenueSummary(),
      store.listNotificationsAll(),
      store.listActivityLogs(500),
      store.listListingReports(),
      store.listCategories(),
      store.getSettings(),
    ]);

    const staffByRole: Record<string, number> = {
      admin: users.filter((u) => u.role === 'admin').length,
      manager: users.filter((u) => u.role === 'manager').length,
      catalogue_manager: users.filter((u) => u.role === 'catalogue_manager').length,
      auction_manager: users.filter((u) => u.role === 'auction_manager').length,
      accounts_manager: users.filter((u) => u.role === 'accounts_manager').length,
      support_staff: users.filter((u) => u.role === 'support_staff').length,
    };

    const overview: EcosystemOverviewData = {
      generatedAt: new Date().toISOString(),
      freeLaunchPhase: settings.freeLaunchPhase,
      users: {
        total: users.length,
        buyers: users.filter((u) => u.role === 'buyer').length,
        sellers: users.filter((u) => u.role === 'seller').length,
        dualTrade: users.filter((u) => u.role === 'both').length,
        verified: users.filter((u) => u.status === 'verified').length,
        pending: users.filter((u) => u.status === 'pending').length,
        staffByRole,
      },
      products: {
        totalListings: listings.length,
        activeListings: listings.filter((l) => l.status === 'active').length,
        scrapListings: listings.filter((l) => l.listingType === 'scrap').length,
        machineryListings: listings.filter(
          (l) => l.listingType === 'machinery' || l.listingType === 'equipment'
        ).length,
        pendingModeration: listings.filter((l) => l.moderationStatus === 'pending').length,
        submittedForAuction: listings.filter(
          (l) =>
            l.auctionSubmissionStatus &&
            ['submitted', 'under_review', 'approved', 'catalogue_created'].includes(
              l.auctionSubmissionStatus
            )
        ).length,
        convertedToAuction: listings.filter(
          (l) => l.auctionSubmissionStatus === 'published'
        ).length,
      },
      catalogues: {
        total: catalogues.length,
        draftReview: catalogues.filter((c) => c.status === 'draft_review').length,
        published: catalogues.filter((c) => c.status === 'approved').length,
        totalVersions: catalogues.reduce((acc, c) => acc + (c.version || 1), 0),
        supportingDocuments: catalogues.reduce(
          (acc, c) => acc + (c.supportingDocuments?.length || 0),
          0
        ),
      },
      auctions: {
        total: auctions.length,
        live: auctions.filter((a) => a.status === 'live').length,
        upcoming: auctions.filter((a) => a.status === 'upcoming').length,
        pendingApproval: auctions.filter((a) => a.status === 'pending_approval').length,
        completed: auctions.filter((a) => a.status === 'completed').length,
        totalBids: auctions.reduce((acc, a) => acc + (a.totalBids || 0), 0),
        emdVerifiedCount: emdRecords.filter((e) => e.status === 'Verified').length,
        emdPendingCount: emdRecords.filter((e) => e.status === 'Pending').length,
      },
      enquiries: {
        productInquiries: productInquiries.length,
        businessInquiries: businessInquiries.length,
        totalCombined: productInquiries.length + businessInquiries.length,
        openOrNew:
          productInquiries.filter((i) => i.status === 'new').length +
          businessInquiries.filter((i) => i.status === 'new').length,
        repliedOrReviewed:
          productInquiries.filter((i) => i.status === 'replied').length +
          businessInquiries.filter((i) => i.status === 'reviewed').length,
        closedOrResolved:
          productInquiries.filter((i) => i.status === 'closed').length +
          businessInquiries.filter((i) => i.status === 'resolved').length,
        totalFollowUpsLogged:
          productInquiries.reduce((acc, i) => acc + (i.followUps?.length || 0), 0) +
          businessInquiries.reduce((acc, i) => acc + (i.followUps?.length || 0), 0),
      },
      accounts: {
        verifiedRevenueINR: revenue.summary.totalRevenue,
        pendingSettlementINR: revenue.summary.pendingSettlementINR,
        totalOrders: orders.length,
        totalQuotations: quotations.length,
        totalInvoices: revenue.transactions.length,
      },
      governance: {
        notificationsCount: notifications.length,
        auditLogsCount: activityLogs.length,
        openReportsCount: reports.filter((r) => r.status === 'open').length,
        categoriesCount: categories.length,
      },
    };

    res.json({ overview });
  }
);
