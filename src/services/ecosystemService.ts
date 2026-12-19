import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { INDUSTRIAL_CATEGORIES, resolveCategoryFromList } from '../data/categories';
import type {
  ActivityLog,
  AuctionFormat,
  AuctionLead,
  AuctionLot,
  BusinessInquiry,
  CatalogueImport,
  Category,
  EcosystemOverviewData,
  EmdRecord,
  EnquiryFollowUp,
  ListingOrder,
  ListingReport,
  MarketplaceListing,
  MonetizationSettings,
  NotificationItem,
  ProductInquiry,
  Quotation,
  RevenueTransaction,
  UserRole,
} from '../types';
import {
  DEFAULT_MONETIZATION_DOC,
  clampStr,
  dispatchValidatedNotification,
  hydrateUserFromFirestore,
  logActivityToFirestore,
  makeRecordId,
  requireCurrentFirebaseUser,
  stripUndefined,
  toSafeId,
} from './firestoreCore';
import { pickAllowedListingFields } from './listingService';
import {
  MAX_PRODUCT_FOLLOWUPS,
  buildBuyerProductFollowUpUpdate,
  buildEnquiryFollowUpEntry,
  validateFollowUpNote,
} from '../utils/inquiryUtils';
import { buildInquiryFollowUpNotification } from '../utils/notificationUtils';

export interface AuctionSubmissionBundle {
  listing: MarketplaceListing;
  lead: AuctionLead | null;
  catalogue: CatalogueImport | null;
  auction: AuctionLot | null;
}

export interface UnifiedEnquiryItem {
  kind: 'product' | 'business';
  id: string;
  code: string;
  subjectTitle: string;
  sourceModule: string;
  customerName: string;
  customerCompany: string;
  customerPhone: string;
  customerEmail: string;
  targetOwner: string;
  message: string;
  replyMessage: string;
  status: string;
  assignedTo: string;
  followUps: EnquiryFollowUp[];
  createdAt: string;
  raw: ProductInquiry | BusinessInquiry;
}

export interface EnquiriesHubResponse {
  enquiries: UnifiedEnquiryItem[];
  summary: {
    total: number;
    productCount: number;
    businessCount: number;
    openCount: number;
    inProgressCount: number;
    resolvedCount: number;
    totalFollowUps: number;
  };
}

async function isCurrentUserStaff(): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser) return false;
  const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid)).catch(() => null);
  return Boolean(adminSnap?.exists());
}

export const ecosystemService = {
  async listNotifications(): Promise<NotificationItem[]> {
    const fbUser = requireCurrentFirebaseUser();
    const isStaff = await isCurrentUserStaff();
    try {
      if (isStaff) {
        const snap = await getDocs(query(collection(db, 'notifications'), limit(150)));
        return snap.docs
          .map((d) => d.data() as NotificationItem)
          .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
      }
      const user = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
      const [mineSnap, broadcastSnap] = await Promise.all([
        getDocs(query(collection(db, 'notifications'), where('userId', '==', fbUser.uid), limit(80))),
        getDocs(
          query(collection(db, 'notifications'), where('isPublicBroadcast', '==', true), limit(40))
        ),
      ]);
      const map = new Map<string, NotificationItem>();
      for (const snap of [mineSnap, broadcastSnap]) {
        snap.docs.forEach((d) => {
          const data = d.data() as NotificationItem & { recipientRoles?: UserRole[] };
          if (
            Array.isArray(data.recipientRoles) &&
            data.recipientRoles.length > 0 &&
            user &&
            !data.recipientRoles.includes(user.role)
          ) {
            return;
          }
          map.set(data.id || d.id, data);
        });
      }
      return Array.from(map.values()).sort(
        (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
    }
  },

  async markNotificationRead(id: string): Promise<void> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'notif');
    try {
      await updateDoc(doc(db, 'notifications', safeId), { read: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notifications/${safeId}`);
    }
  },

  async markAllNotificationsRead(): Promise<void> {
    const fbUser = requireCurrentFirebaseUser();
    const isStaff = await isCurrentUserStaff();
    const batch = writeBatch(db);
    let count = 0;

    try {
      if (isStaff) {
        const snap = await getDocs(query(collection(db, 'notifications'), limit(150)));
        snap.docs.forEach((d) => {
          if (!d.data().read) {
            batch.update(d.ref, { read: true });
            count++;
          }
        });
      } else {
        const snap = await getDocs(
          query(collection(db, 'notifications'), where('userId', '==', fbUser.uid), limit(80))
        );
        snap.docs.forEach((d) => {
          if (!d.data().read) {
            batch.update(d.ref, { read: true });
            count++;
          }
        });
      }
      if (count > 0) {
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'notifications');
    }
  },

  async broadcastNotification(payload: {
    title: string;
    message: string;
    targetRoute?: string;
    recipientRoles?: UserRole[];
  }): Promise<NotificationItem> {
    const fbUser = requireCurrentFirebaseUser();
    const staff = await isCurrentUserStaff();
    if (!staff) {
      throw new Error('Only authorized administrators or staff can broadcast platform announcements.');
    }
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    const id = makeRecordId('notif-bc');
    const nowIso = new Date().toISOString();
    const record: NotificationItem & {
      isPublicBroadcast: boolean;
      recipientRoles?: UserRole[];
    } = stripUndefined({
      id,
      title: clampStr(payload.title, 160),
      message: clampStr(payload.message, 1000),
      timestamp: nowIso,
      read: false,
      type: 'system',
      targetRoute: clampStr(payload.targetRoute, 160) || undefined,
      isPublicBroadcast: true,
      recipientRoles: payload.recipientRoles,
    });
    try {
      await setDoc(doc(db, 'notifications', id), record);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
    }
    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || 'Admin',
      actorRole: actor?.role || 'admin',
      activityType: 'NOTIFICATION_BROADCAST',
      recordId: id,
      status: 'success',
      action: 'NOTIFICATION_BROADCAST',
      entityType: 'notification',
      entityId: id,
      details: `Broadcast announcement "${record.title}".`,
    });
    return record;
  },

  async submitListingForAuction(
    listingId: string,
    payload: {
      auctionTypeRequested?: string;
      expectedValue?: string;
      note?: string;
    }
  ): Promise<{ listing: MarketplaceListing; lead: AuctionLead }> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(listingId, 'lst');
    const listingRef = doc(db, 'listings', safeId);
    const snap = await getDoc(listingRef);
    if (!snap.exists()) throw new Error('Listing not found.');
    const existing = snap.data() as MarketplaceListing;
    const user = await hydrateUserFromFirestore(fbUser.uid, fbUser);
    const leadId = makeRecordId('lead');
    const nowIso = new Date().toISOString();

    const leadDoc = stripUndefined({
      id: leadId,
      leadCode: `GEA-L-${String(Date.now()).slice(-6)}`,
      companyName: user?.companyName || existing.sellerCompany,
      contactPerson: user?.name || existing.sellerName,
      phone: user?.phone || existing.sellerPhone || '',
      email: user?.email || existing.sellerEmail || fbUser.email || '',
      gstNumber: existing.gstNumber || user?.gstin || undefined,
      materialCategory: existing.categoryName,
      materialDescription: `${existing.title} — ${existing.description}`,
      estimatedQuantity: String(existing.quantity),
      unit: existing.unit,
      location: existing.location,
      expectedValue: payload.expectedValue || `₹${existing.price.toLocaleString('en-IN')}`,
      attachments: [],
      remarks: payload.note || '',
      auctionTypeRequested:
        (payload.auctionTypeRequested as AuctionLead['auctionTypeRequested']) ||
        'Forward Auction (FA)',
      status: 'new',
      userId: fbUser.uid,
      sourceListingId: existing.id,
      sourceListingCode: existing.listingCode,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    try {
      await setDoc(doc(db, 'auctionLeads', leadId), leadDoc);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `auctionLeads/${leadId}`);
    }

    const updatedListingData = pickAllowedListingFields({
      ...existing,
      auctionSubmissionStatus: 'submitted',
      auctionLeadId: leadId,
      updatedAt: nowIso,
    });
    try {
      await setDoc(listingRef, updatedListingData);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `listings/${safeId}`);
    }

    const updatedListing: MarketplaceListing = {
      ...existing,
      auctionSubmissionStatus: 'submitted',
      linkedAuctionLeadId: leadId,
    };

    return {
      listing: updatedListing,
      lead: { ...(leadDoc as unknown as AuctionLead), status: 'New' },
    };
  },

  async listAuctionSubmissions(): Promise<AuctionSubmissionBundle[]> {
    requireCurrentFirebaseUser();
    try {
      const [listingsSnap, leadsSnap, catsSnap, aucsSnap] = await Promise.all([
        getDocs(query(collection(db, 'listings'), limit(250))),
        getDocs(query(collection(db, 'auctionLeads'), limit(200))),
        getDocs(query(collection(db, 'catalogues'), limit(150))),
        getDocs(query(collection(db, 'auctions'), limit(200))),
      ]);

      const leads = leadsSnap.docs.map((d) => d.data() as AuctionLead);
      const catalogues = catsSnap.docs.map((d) => d.data() as CatalogueImport);
      const auctions = aucsSnap.docs.map((d) => d.data() as AuctionLot);

      return listingsSnap.docs
        .map((d) => d.data() as MarketplaceListing & { auctionLeadId?: string; catalogueImportId?: string })
        .filter((l) => !l.isDeleted && l.auctionSubmissionStatus && l.auctionSubmissionStatus !== 'none')
        .map((listing) => ({
          listing,
          lead:
            leads.find(
              (ld) => ld.id === (listing.linkedAuctionLeadId || listing.auctionLeadId) || ld.sourceListingId === listing.id
            ) || null,
          catalogue:
            catalogues.find(
              (c) => c.id === (listing.linkedCatalogueId || listing.catalogueImportId) || c.linkedListingId === listing.id
            ) || null,
          auction:
            auctions.find((a) => a.id === listing.linkedAuctionId || a.sourceListingId === listing.id) ||
            null,
        }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'auctionSubmissions');
    }
  },

  async reviewAuctionSubmission(
    listingId: string,
    payload: { action: 'under_review' | 'approved' | 'rejected'; note?: string }
  ): Promise<MarketplaceListing> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(listingId, 'lst');
    const ref = doc(db, 'listings', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Listing not found.');
      const existing = snap.data() as MarketplaceListing;
      const sanitized = pickAllowedListingFields({
        ...existing,
        auctionSubmissionStatus: payload.action,
        moderationNote: payload.note ?? existing.moderationNote,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, sanitized);
      return { ...existing, auctionSubmissionStatus: payload.action };
    } catch (error) {
      if (error instanceof Error && error.message === 'Listing not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `listings/${safeId}`);
    }
  },

  async approveSubmissionToCatalogue(
    listingId: string,
    payload: {
      auctionTitle?: string;
      auctionFormat?: AuctionFormat;
      startingPrice?: number;
      minIncrement?: number;
      preBidEmd?: number;
      startDate?: string;
      closingDate?: string;
      publishImmediately?: boolean;
      publishStatus?: 'upcoming' | 'live';
      note?: string;
    }
  ): Promise<{
    listing: MarketplaceListing;
    catalogue: CatalogueImport;
    auction: AuctionLot | null;
  }> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(listingId, 'lst');
    const listingRef = doc(db, 'listings', safeId);
    const snap = await getDoc(listingRef);
    if (!snap.exists()) throw new Error('Listing not found.');
    const existing = snap.data() as MarketplaceListing;
    const nowIso = new Date().toISOString();
    const catId = makeRecordId('catimp');
    const startDate = payload.startDate || nowIso;
    const closingDate =
      payload.closingDate || new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

    const catalogue: CatalogueImport = stripUndefined({
      id: catId,
      originalFileName: `${existing.listingCode}-auction-submission.json`,
      storedFileName: '',
      fileUrl: '',
      fileSize: 0,
      mimeType: 'application/json',
      auctionTitle: payload.auctionTitle || `${existing.title} — Official E-Auction`,
      companyName: existing.sellerCompany,
      auctionReferenceNo: `GEA-${existing.listingCode}`,
      auctionDate: startDate,
      closingDate,
      location: existing.location,
      extractionMethod: 'structured-parser',
      lots: [
        {
          tempId: makeRecordId('lot'),
          lotNumber: 'LOT-01',
          title: existing.title,
          materialDescription: existing.description,
          categorySlug: existing.categorySlug,
          quantity: existing.quantity,
          unit: existing.unit,
          hsnCode: existing.hsnCode || '84',
          gstPercent: 18,
          tcsPercent: 1,
          emdAmount: payload.preBidEmd ?? Math.round((payload.startingPrice ?? existing.price) * 0.1),
          startingPrice: payload.startingPrice ?? existing.price,
          minIncrement: payload.minIncrement ?? 5000,
          location: existing.location,
          auctionDate: startDate,
          closingDate,
          imageUrl: existing.images[0] || '',
          uncertainFields: [],
          include: true,
        },
      ],
      status: payload.publishImmediately ? 'approved' : 'draft_review',
      publishedLotIds: [],
      version: 1,
      versions: [],
      supportingDocuments: [],
      linkedListingId: existing.id,
      uploadedBy: fbUser.uid,
      createdAt: nowIso,
      isDeleted: false,
    });

    let auction: AuctionLot | null = null;
    if (payload.publishImmediately) {
      const aucId = makeRecordId('auc');
      const cat =
        resolveCategoryFromList(existing.categorySlug, INDUSTRIAL_CATEGORIES) ||
        INDUSTRIAL_CATEGORIES[0];
      auction = stripUndefined({
        id: aucId,
        auctionCode: `GEA-${existing.listingCode}`,
        title: payload.auctionTitle || existing.title,
        categoryId: cat.id,
        categorySlug: existing.categorySlug,
        categoryName: existing.categoryName,
        auctionFormat: payload.auctionFormat || 'Forward Auction (FA)',
        sellerId: existing.sellerId,
        sellerName: existing.sellerCompany,
        sellerVerified: existing.sellerVerified,
        description: existing.description,
        specifications: existing.specifications || [],
        quantity: existing.quantity,
        unit: existing.unit,
        location: existing.location,
        inspectionDetails: 'Scheduled through GLOBAL E-AUCTION operations desk.',
        startingPrice: payload.startingPrice ?? existing.price,
        currentBid: payload.startingPrice ?? existing.price,
        minIncrement: payload.minIncrement ?? 5000,
        preBidEmd: payload.preBidEmd ?? 50000,
        gstPercent: 18,
        tcsPercent: 1,
        hsnCode: existing.hsnCode || '84',
        startDate,
        closingDate,
        status: payload.publishStatus || 'upcoming',
        visualMotif: existing.visualMotif || cat.motif,
        bidHistory: [],
        terms: ['Official auction conducted via www.globaleauctions.in'],
        totalBids: 0,
        registeredBidders: 0,
        isSampleData: false,
        lotNumber: 'LOT-01',
        catalogueImportId: catId,
        sourceListingId: existing.id,
        sourceListingCode: existing.listingCode,
        isDeleted: false,
      });
      try {
        await setDoc(doc(db, 'auctions', aucId), auction);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `auctions/${aucId}`);
      }
      catalogue.publishedLotIds = [aucId];
      catalogue.approvedAt = nowIso;
    }

    try {
      await setDoc(doc(db, 'catalogues', catId), catalogue);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `catalogues/${catId}`);
    }

    const sanitizedListing = pickAllowedListingFields({
      ...existing,
      auctionSubmissionStatus: payload.publishImmediately ? 'published' : 'catalogue_created',
      catalogueImportId: catId,
      linkedAuctionId: auction?.id,
      updatedAt: nowIso,
    });
    try {
      await setDoc(listingRef, sanitizedListing);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `listings/${safeId}`);
    }

    return {
      listing: {
        ...existing,
        auctionSubmissionStatus: payload.publishImmediately ? 'published' : 'catalogue_created',
        linkedCatalogueId: catId,
        linkedAuctionId: auction?.id,
      },
      catalogue,
      auction,
    };
  },

  async fetchEnquiriesHub(): Promise<EnquiriesHubResponse> {
    requireCurrentFirebaseUser();
    let prodSnap;
    let bizSnap;
    try {
      [prodSnap, bizSnap] = await Promise.all([
        getDocs(query(collection(db, 'productInquiries'), limit(200))),
        getDocs(query(collection(db, 'businessInquiries'), limit(200))),
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'enquiriesHub');
    }

    const productItems: UnifiedEnquiryItem[] = prodSnap.docs.map((d) => {
      const p = d.data() as ProductInquiry;
      return {
        kind: 'product',
        id: p.id,
        code: p.listingCode || p.id,
        subjectTitle: p.listingTitle || 'Product Listing Inquiry',
        sourceModule: 'Marketplace Product',
        customerName: p.buyerName || '',
        customerCompany: p.buyerCompany || '',
        customerPhone: p.buyerPhone || '',
        customerEmail: p.buyerEmail || '',
        targetOwner: p.sellerCompany || 'Seller',
        message: p.message,
        replyMessage: p.replyMessage || '',
        status: p.status,
        assignedTo: p.assignedTo || '',
        followUps: p.followUps || [],
        createdAt: p.createdAt,
        raw: p,
      };
    });

    const businessItems: UnifiedEnquiryItem[] = bizSnap.docs.map((d) => {
      const b = d.data() as BusinessInquiry;
      return {
        kind: 'business',
        id: b.id,
        code: b.auctionCode || b.listingCode || b.id,
        subjectTitle: b.interestedMaterial || 'Business Enquiry',
        sourceModule: b.sourceModule || b.sourcePage || 'Website Desk',
        customerName: b.name,
        customerCompany: b.companyName,
        customerPhone: b.phone,
        customerEmail: b.email,
        targetOwner: 'Platform Support Desk',
        message: b.inquiryMessage,
        replyMessage: b.adminNotes || '',
        status: b.status,
        assignedTo: b.assignedTo || '',
        followUps: b.followUps || [],
        createdAt: b.createdAt,
        raw: b,
      };
    });

    const enquiries = [...productItems, ...businessItems].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );

    const openCount = enquiries.filter((e) => e.status === 'new').length;
    const inProgressCount = enquiries.filter(
      (e) => e.status === 'reviewed' || e.status === 'replied'
    ).length;
    const resolvedCount = enquiries.filter(
      (e) => e.status === 'resolved' || e.status === 'closed'
    ).length;
    const totalFollowUps = enquiries.reduce((s, e) => s + e.followUps.length, 0);

    return {
      enquiries,
      summary: {
        total: enquiries.length,
        productCount: productItems.length,
        businessCount: businessItems.length,
        openCount,
        inProgressCount,
        resolvedCount,
        totalFollowUps,
      },
    };
  },

  async addEnquiryFollowUp(
    kind: 'product' | 'business',
    id: string,
    payload: { note: string; status?: string; assignedTo?: string }
  ): Promise<{ inquiry: ProductInquiry | BusinessInquiry; followUp: EnquiryFollowUp }> {
    const fbUser = requireCurrentFirebaseUser();
    const cleanNote = validateFollowUpNote(payload.note);
    const isStaff = await isCurrentUserStaff();
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    const colName = kind === 'product' ? 'productInquiries' : 'businessInquiries';
    const safeId = toSafeId(id, 'inq');
    const ref = doc(db, colName, safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Enquiry record not found.');

    const nowIso = new Date().toISOString();

    if (kind === 'product') {
      const existing = snap.data() as ProductInquiry;
      const isSeller = existing.sellerId === fbUser.uid;
      const isBuyer = existing.buyerId === fbUser.uid;

      if (!isStaff && !isSeller && !isBuyer) {
        throw new Error('You do not have permission to post a follow-up on this enquiry.');
      }

      if (!isStaff && !isSeller) {
        const followUp = buildEnquiryFollowUpEntry({
          id: makeRecordId('fup'),
          actorId: fbUser.uid,
          actorName: actor?.name || existing.buyerName || 'Buyer',
          actorRole: 'buyer',
          note: cleanNote,
          createdAt: nowIso,
        });
        const buyerUpdates = buildBuyerProductFollowUpUpdate(existing, followUp, nowIso);
        try {
          await updateDoc(ref, buyerUpdates);
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `${colName}/${safeId}`);
        }

        if (existing.sellerId && existing.sellerId !== fbUser.uid) {
          await dispatchValidatedNotification(
            buildInquiryFollowUpNotification({
              id: makeRecordId('notif-fup'),
              inquiryId: safeId,
              recipientUid: existing.sellerId,
              senderUid: fbUser.uid,
              senderLabel: existing.buyerCompany || actor?.companyName || 'Buyer',
              senderRole: 'buyer',
              listingId: existing.listingId,
              listingCode: existing.listingCode,
              listingTitle: existing.listingTitle,
              notePreview: cleanNote,
              timestamp: nowIso,
            })
          );
        }

        return {
          inquiry: { ...existing, ...buyerUpdates } as ProductInquiry,
          followUp,
        };
      }

      const previousFollowUps = Array.isArray(existing.followUps) ? existing.followUps : [];
      if (previousFollowUps.length >= MAX_PRODUCT_FOLLOWUPS) {
        throw new Error(`Maximum follow-up limit (${MAX_PRODUCT_FOLLOWUPS}) reached for this enquiry.`);
      }

      const followUp = buildEnquiryFollowUpEntry({
        id: makeRecordId('fup'),
        actorId: fbUser.uid,
        actorName: actor?.name || (isStaff ? 'Admin' : existing.sellerCompany || 'Seller'),
        actorRole: isStaff ? actor?.role || 'admin' : 'seller',
        note: cleanNote,
        statusAfter: payload.status,
        createdAt: nowIso,
      });

      const sellerUpdates = stripUndefined({
        followUps: [...previousFollowUps, followUp],
        status: (payload.status as ProductInquiry['status']) || existing.status,
        assignedTo: payload.assignedTo ?? existing.assignedTo,
        updatedAt: nowIso,
      });
      try {
        await updateDoc(ref, sellerUpdates);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${colName}/${safeId}`);
      }

      if (existing.buyerId && existing.buyerId !== fbUser.uid) {
        await dispatchValidatedNotification(
          buildInquiryFollowUpNotification({
            id: makeRecordId('notif-fup'),
            inquiryId: safeId,
            recipientUid: existing.buyerId,
            senderUid: fbUser.uid,
            senderLabel: isStaff
              ? 'Platform Support Desk'
              : existing.sellerCompany || actor?.companyName || 'Seller',
            senderRole: isStaff ? 'staff' : 'seller',
            listingId: existing.listingId,
            listingCode: existing.listingCode,
            listingTitle: existing.listingTitle,
            notePreview: cleanNote,
            timestamp: nowIso,
          })
        );
      }

      return {
        inquiry: { ...existing, ...sellerUpdates } as ProductInquiry,
        followUp,
      };
    }

    const existing = snap.data() as BusinessInquiry;
    const followUp = buildEnquiryFollowUpEntry({
      id: makeRecordId('fup'),
      actorId: fbUser.uid,
      actorName: actor?.name || 'Admin',
      actorRole: actor?.role || 'admin',
      note: cleanNote,
      statusAfter: payload.status,
      createdAt: nowIso,
    });

    const nextFollowUps = [...(existing.followUps || []), followUp];
    const updates = stripUndefined({
      followUps: nextFollowUps,
      status: payload.status || existing.status,
      assignedTo: payload.assignedTo ?? existing.assignedTo,
    });
    try {
      await updateDoc(ref, updates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${colName}/${safeId}`);
    }

    return {
      inquiry: { ...existing, ...updates } as BusinessInquiry,
      followUp,
    };
  },

  async fetchEcosystemOverview(): Promise<EcosystemOverviewData> {
    requireCurrentFirebaseUser();
    let usersSnap;
    let listingsSnap;
    let catsSnap;
    let catLogsSnap;
    let aucsSnap;
    let emdSnap;
    let prodInqSnap;
    let bizInqSnap;
    let ordersSnap;
    let quotesSnap;
    let revSnap;
    let notifsSnap;
    let actSnap;
    let repSnap;
    let settingsSnap;
    try {
      [
        usersSnap,
        listingsSnap,
        catsSnap,
        catLogsSnap,
        aucsSnap,
        emdSnap,
        prodInqSnap,
        bizInqSnap,
        ordersSnap,
        quotesSnap,
        revSnap,
        notifsSnap,
        actSnap,
        repSnap,
        settingsSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(300))),
        getDocs(query(collection(db, 'listings'), limit(300))),
        getDocs(query(collection(db, 'categories'), limit(100))),
        getDocs(query(collection(db, 'catalogues'), limit(150))),
        getDocs(query(collection(db, 'auctions'), limit(200))),
        getDocs(query(collection(db, 'emdRecords'), limit(200))),
        getDocs(query(collection(db, 'productInquiries'), limit(200))),
        getDocs(query(collection(db, 'businessInquiries'), limit(200))),
        getDocs(query(collection(db, 'listingOrders'), limit(200))),
        getDocs(query(collection(db, 'quotations'), limit(200))),
        getDocs(query(collection(db, 'revenueTransactions'), limit(200))),
        getDocs(query(collection(db, 'notifications'), limit(150))),
        getDocs(query(collection(db, 'activityLogs'), limit(200))),
        getDocs(query(collection(db, 'listingReports'), limit(150))),
        getDoc(doc(db, 'siteConfig', 'settings')).catch(() => null),
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'ecosystemOverview');
    }

    const users = usersSnap.docs.map((d) => d.data());
    const listings = listingsSnap.docs
      .map((d) => d.data() as MarketplaceListing)
      .filter((l) => !l.isDeleted);
    const categories = catsSnap.docs.map((d) => d.data() as Category);
    const catalogues = catLogsSnap.docs
      .map((d) => d.data() as CatalogueImport)
      .filter((c) => !c.isDeleted);
    const auctions = aucsSnap.docs.map((d) => d.data() as AuctionLot).filter((a) => !a.isDeleted);
    const emds = emdSnap.docs.map((d) => d.data() as EmdRecord);
    const prodInqs = prodInqSnap.docs.map((d) => d.data() as ProductInquiry);
    const bizInqs = bizInqSnap.docs.map((d) => d.data() as BusinessInquiry);
    const orders = ordersSnap.docs.map((d) => d.data() as ListingOrder);
    const quotes = quotesSnap.docs.map((d) => d.data() as Quotation);
    const revTxs = revSnap.docs.map((d) => d.data() as RevenueTransaction);
    const notifications = notifsSnap.docs.map((d) => d.data() as NotificationItem);
    const activityLogs = actSnap.docs.map((d) => d.data() as ActivityLog);
    const reports = repSnap.docs.map((d) => d.data() as ListingReport);
    const settings = (settingsSnap?.exists()
      ? settingsSnap.data()
      : DEFAULT_MONETIZATION_DOC) as MonetizationSettings;

    const staffByRole: Record<string, number> = {};
    users.forEach((u) => {
      const r = String(u.role || 'buyer');
      if (!['buyer', 'seller', 'both'].includes(r)) {
        staffByRole[r] = (staffByRole[r] || 0) + 1;
      }
    });

    return {
      generatedAt: new Date().toISOString(),
      freeLaunchPhase: settings.freeLaunchPhase !== false,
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
        activeListings: listings.filter(
          (l) => l.status === 'active' && (l.moderationStatus || 'approved') === 'approved'
        ).length,
        scrapListings: listings.filter((l) => l.listingType === 'scrap').length,
        machineryListings: listings.filter((l) => l.listingType === 'machinery').length,
        pendingModeration: listings.filter((l) => l.moderationStatus === 'pending').length,
        submittedForAuction: listings.filter(
          (l) => l.auctionSubmissionStatus && l.auctionSubmissionStatus !== 'none'
        ).length,
        convertedToAuction: listings.filter((l) => Boolean(l.linkedAuctionId)).length,
      },
      catalogues: {
        total: catalogues.length,
        draftReview: catalogues.filter((c) => c.status === 'draft_review').length,
        published: catalogues.filter((c) => c.status === 'approved').length,
        totalVersions: catalogues.reduce((s, c) => s + (c.versions?.length || c.version || 1), 0),
        supportingDocuments: catalogues.reduce(
          (s, c) => s + (c.supportingDocuments?.length || 0),
          0
        ),
      },
      auctions: {
        total: auctions.length,
        live: auctions.filter((a) => a.status === 'live').length,
        upcoming: auctions.filter((a) => a.status === 'upcoming').length,
        pendingApproval: auctions.filter((a) => a.status === 'pending_approval').length,
        completed: auctions.filter((a) => a.status === 'completed').length,
        totalBids: auctions.reduce((s, a) => s + (a.totalBids || 0), 0),
        emdVerifiedCount: emds.filter((e) => e.status === 'Verified').length,
        emdPendingCount: emds.filter((e) => e.status === 'Pending').length,
      },
      enquiries: {
        productInquiries: prodInqs.length,
        businessInquiries: bizInqs.length,
        totalCombined: prodInqs.length + bizInqs.length,
        openOrNew:
          prodInqs.filter((i) => i.status === 'new').length +
          bizInqs.filter((i) => i.status === 'new').length,
        repliedOrReviewed:
          prodInqs.filter((i) => i.status === 'replied').length +
          bizInqs.filter((i) => i.status === 'reviewed').length,
        closedOrResolved:
          prodInqs.filter((i) => i.status === 'closed').length +
          bizInqs.filter((i) => i.status === 'resolved').length,
        totalFollowUpsLogged:
          prodInqs.reduce((s, i) => s + (i.followUps?.length || 0), 0) +
          bizInqs.reduce((s, i) => s + (i.followUps?.length || 0), 0),
      },
      accounts: {
        verifiedRevenueINR: revTxs
          .filter((t) => t.paymentStatus === 'verified')
          .reduce((s, t) => s + (t.totalAmountINR || 0), 0),
        pendingSettlementINR: revTxs
          .filter((t) => t.paymentStatus === 'pending')
          .reduce((s, t) => s + (t.totalAmountINR || 0), 0),
        totalOrders: orders.length,
        totalQuotations: quotes.length,
        totalInvoices: revTxs.length,
      },
      governance: {
        notificationsCount: notifications.length,
        auditLogsCount: activityLogs.length,
        openReportsCount: reports.filter((r) => r.status === 'open').length,
        categoriesCount: categories.length,
      },
    };
  },
};
