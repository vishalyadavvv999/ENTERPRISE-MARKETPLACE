import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  INDUSTRIAL_CATEGORIES,
  mergeSystemCategories,
  resolveCategoryFromList,
} from '../data/categories';
import {
  QUOTATION_ALLOWED_FIELDS,
  buildCompliantQuotationUpdate,
  normalizeQuotationRecord,
  pickAllowedQuotationFields,
} from '../utils/quotationUtils';
import type {
  AttachmentFile,
  AuctionLead,
  AuctionLeadStatus,
  Category,
  LogisticsRequest,
  LogisticsRequestStatus,
  LogisticsServiceType,
  MarketplaceListing,
  PaymentGatewayConfig,
  PlanRequest,
  PurchaseRequirement,
  Quotation,
  QuotationStatus,
  SubscriptionPlan,
  VerificationRequest,
} from '../types';
import {
  DEFAULT_PAYMENT_CONFIG_DOC,
  DEFAULT_SUBSCRIPTION_PLANS,
  clampStr,
  dispatchValidatedNotification,
  hydrateUserFromFirestore,
  logActivityToFirestore,
  makeRecordId,
  requireCurrentFirebaseUser,
  stripUndefined,
  syncPublicSellerProfile,
  toSafeId,
} from './firestoreCore';
import {
  buildQuotationEventNotification,
  buildValidatedNotificationRecord,
} from '../utils/notificationUtils';

export interface CreateAuctionLeadPayload {
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  gstNumber?: string;
  materialCategory: string;
  materialDescription: string;
  estimatedQuantity: string;
  unit: string;
  location: string;
  expectedValue?: string;
  attachments?: AttachmentFile[];
  remarks?: string;
  auctionTypeRequested?:
    | 'Forward Auction (FA)'
    | 'Reverse Auction (RA)'
    | 'Industrial Scrap Auction'
    | 'Machinery Auction';
  website?: string;
}

export interface CreateLogisticsRequestPayload {
  serviceType: LogisticsServiceType;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  materialDetails: string;
  pickupLocation: string;
  deliveryLocation?: string;
  preferredDate?: string;
  listingCode?: string;
  auctionCode?: string;
  notes?: string;
  website?: string;
}

function normalizeLead(raw: Record<string, unknown>): AuctionLead {
  const statusRaw = String(raw.status || 'New');
  return {
    ...(raw as unknown as AuctionLead),
    status: (statusRaw === 'new' ? 'New' : statusRaw) as AuctionLeadStatus,
  };
}

function normalizeLogistics(raw: Record<string, unknown>): LogisticsRequest {
  const statusRaw = String(raw.status || 'New');
  return {
    ...(raw as unknown as LogisticsRequest),
    status: (statusRaw === 'new' ? 'New' : statusRaw) as LogisticsRequestStatus,
  };
}

function normalizeRequirement(raw: Record<string, unknown>): PurchaseRequirement {
  return {
    ...(raw as unknown as PurchaseRequirement),
    reqCode: String(raw.reqCode || raw.requirementCode || raw.id || ''),
    status: (raw.status as PurchaseRequirement['status']) || 'open',
  };
}

export {
  QUOTATION_ALLOWED_FIELDS,
  buildCompliantQuotationUpdate,
  pickAllowedQuotationFields,
};

function normalizeQuotation(raw: Record<string, unknown>): Quotation {
  return normalizeQuotationRecord(raw);
}

async function isCurrentUserStaff(): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser) return false;
  const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid)).catch(() => null);
  return Boolean(adminSnap?.exists());
}

export const enterpriseService = {
  // Auction Leads ("Sell Through Global E-Auction")
  async submitAuctionLead(payload: CreateAuctionLeadPayload): Promise<AuctionLead> {
    if (payload.website && payload.website.trim()) {
      throw new Error('Invalid submission detected.');
    }
    const id = makeRecordId('lead');
    const nowIso = new Date().toISOString();
    const fbUser = auth.currentUser;
    const record: Record<string, unknown> = stripUndefined({
      id,
      leadCode: `GEA-L-${String(Date.now()).slice(-6)}`,
      companyName: clampStr(payload.companyName, 160),
      contactPerson: clampStr(payload.contactPerson, 120),
      phone: clampStr(payload.phone, 32),
      email: clampStr(payload.email, 160),
      gstNumber: clampStr(payload.gstNumber, 20) || undefined,
      materialCategory: clampStr(payload.materialCategory, 120),
      materialDescription: clampStr(payload.materialDescription, 2000),
      estimatedQuantity: clampStr(payload.estimatedQuantity, 80),
      unit: clampStr(payload.unit, 40),
      location: clampStr(payload.location, 160),
      expectedValue: clampStr(payload.expectedValue, 80) || undefined,
      attachments: Array.isArray(payload.attachments) ? payload.attachments.slice(0, 6) : [],
      remarks: clampStr(payload.remarks, 1000) || undefined,
      auctionTypeRequested: payload.auctionTypeRequested || 'Forward Auction (FA)',
      status: 'new', // Firestore rule requires incoming().status == 'new'
      userId: fbUser?.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, 'auctionLeads', id), record);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `auctionLeads/${id}`);
    }

    if (fbUser) {
      await logActivityToFirestore({
        actorId: fbUser.uid,
        actorName: String(record.contactPerson || 'Seller'),
        actorRole: 'seller',
        userId: fbUser.uid,
        companyName: String(record.companyName || ''),
        activityType: 'AUCTION_LEAD_SUBMITTED',
        recordId: id,
        status: 'success',
        action: 'AUCTION_LEAD_SUBMITTED',
        entityType: 'auction',
        entityId: id,
        details: `Submitted auction lead ${String(record.leadCode)} for ${String(record.materialCategory)}.`,
      });
    }

    return normalizeLead(record);
  },

  async listMyAuctionLeads(): Promise<AuctionLead[]> {
    const fbUser = requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(
        query(collection(db, 'auctionLeads'), where('userId', '==', fbUser.uid), limit(100))
      );
      return snap.docs
        .map((d) => normalizeLead(d.data()))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'auctionLeads');
    }
  },

  async listAdminAuctionLeads(): Promise<AuctionLead[]> {
    requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(query(collection(db, 'auctionLeads'), limit(200)));
      return snap.docs
        .map((d) => normalizeLead(d.data()))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'auctionLeads');
    }
  },

  async updateAdminAuctionLead(
    id: string,
    payload: { status?: AuctionLeadStatus; assignedTo?: string; adminNotes?: string }
  ): Promise<AuctionLead> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'lead');
    const ref = doc(db, 'auctionLeads', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Auction lead not found.');
      const existing = normalizeLead(snap.data());
      const updates = stripUndefined({
        status: payload.status || existing.status,
        assignedTo: payload.assignedTo ?? existing.assignedTo,
        adminNotes: payload.adminNotes ?? existing.adminNotes,
        updatedAt: new Date().toISOString(),
      });
      await updateDoc(ref, updates);
      return normalizeLead({ ...existing, ...updates });
    } catch (error) {
      if (error instanceof Error && error.message === 'Auction lead not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `auctionLeads/${safeId}`);
    }
  },

  // Logistics & Inspection Requests
  async submitLogisticsRequest(
    payload: CreateLogisticsRequestPayload
  ): Promise<LogisticsRequest> {
    if (payload.website && payload.website.trim()) {
      throw new Error('Invalid submission detected.');
    }
    const id = makeRecordId('logreq');
    const fbUser = auth.currentUser;
    const record: Record<string, unknown> = stripUndefined({
      id,
      requestCode: `LOG-${String(Date.now()).slice(-6)}`,
      serviceType: payload.serviceType,
      companyName: clampStr(payload.companyName, 160),
      contactPerson: clampStr(payload.contactPerson, 120),
      phone: clampStr(payload.phone, 32),
      email: clampStr(payload.email, 160),
      materialDetails: clampStr(payload.materialDetails, 1500),
      pickupLocation: clampStr(payload.pickupLocation, 200),
      deliveryLocation: clampStr(payload.deliveryLocation, 200) || undefined,
      preferredDate: clampStr(payload.preferredDate, 40) || undefined,
      listingCode: clampStr(payload.listingCode, 64) || undefined,
      auctionCode: clampStr(payload.auctionCode, 64) || undefined,
      notes: clampStr(payload.notes, 1000) || undefined,
      status: 'new', // Firestore rule requires incoming().status == 'new'
      userId: fbUser?.uid,
      createdAt: new Date().toISOString(),
    });

    try {
      await setDoc(doc(db, 'logisticsRequests', id), record);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `logisticsRequests/${id}`);
    }
    return normalizeLogistics(record);
  },

  async listAdminLogisticsRequests(): Promise<LogisticsRequest[]> {
    requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(query(collection(db, 'logisticsRequests'), limit(200)));
      return snap.docs
        .map((d) => normalizeLogistics(d.data()))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'logisticsRequests');
    }
  },

  async updateAdminLogisticsRequest(
    id: string,
    payload: { status?: LogisticsRequestStatus; assignedTo?: string; adminNotes?: string }
  ): Promise<LogisticsRequest> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'logreq');
    const ref = doc(db, 'logisticsRequests', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Logistics request not found.');
      const existing = normalizeLogistics(snap.data());
      const updates = stripUndefined({
        status: payload.status || existing.status,
        assignedTo: payload.assignedTo ?? existing.assignedTo,
        adminNotes: payload.adminNotes ?? existing.adminNotes,
      });
      await updateDoc(ref, updates);
      return normalizeLogistics({ ...existing, ...updates });
    } catch (error) {
      if (error instanceof Error && error.message === 'Logistics request not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `logisticsRequests/${safeId}`);
    }
  },

  // Business Verification
  async getMyVerification(): Promise<{
    verificationStatus: string;
    requests: VerificationRequest[];
  }> {
    const fbUser = requireCurrentFirebaseUser();
    const [user, snap] = await Promise.all([
      hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null),
      getDocs(query(collection(db, 'verifications'), where('userId', '==', fbUser.uid), limit(25))),
    ]);
    const requests = snap.docs
      .map((d) => d.data() as VerificationRequest)
      .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
    return {
      verificationStatus:
        user?.verificationStatus ||
        (requests[0]?.status === 'approved'
          ? 'approved'
          : requests[0]?.status === 'pending'
          ? 'pending'
          : 'unverified'),
      requests,
    };
  },

  async submitVerification(payload: {
    companyName: string;
    gstin: string;
    address: string;
    documentUrls: { label: string; url: string }[];
  }): Promise<{ request: VerificationRequest }> {
    const fbUser = requireCurrentFirebaseUser();
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    const id = makeRecordId('ver');
    const record: VerificationRequest = stripUndefined({
      id,
      userId: fbUser.uid,
      userName: actor?.name || fbUser.displayName || 'Applicant',
      userEmail: actor?.email || fbUser.email || '',
      companyName: clampStr(payload.companyName, 160),
      gstin: clampStr(payload.gstin, 20).toUpperCase(),
      address: clampStr(payload.address, 400),
      documentUrls: Array.isArray(payload.documentUrls) ? payload.documentUrls.slice(0, 6) : [],
      status: 'pending',
      submittedAt: new Date().toISOString(),
    });

    try {
      await setDoc(doc(db, 'verifications', id), record);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `verifications/${id}`);
    }

    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: record.userName || 'User',
      actorRole: actor?.role || 'seller',
      userId: fbUser.uid,
      companyName: record.companyName,
      activityType: 'KYC_SUBMITTED',
      recordId: id,
      status: 'success',
      action: 'KYC_SUBMITTED',
      entityType: 'verification',
      entityId: id,
      details: `Submitted KYC business verification packet (${record.gstin}).`,
    });

    return { request: record };
  },

  async listAdminVerifications(): Promise<VerificationRequest[]> {
    requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(query(collection(db, 'verifications'), limit(200)));
      return snap.docs
        .map((d) => d.data() as VerificationRequest)
        .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'verifications');
    }
  },

  async reviewAdminVerification(
    id: string,
    payload: { status: 'approved' | 'rejected'; reviewNotes?: string }
  ): Promise<VerificationRequest> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'ver');
    const ref = doc(db, 'verifications', safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Verification request not found.');
    const existing = snap.data() as VerificationRequest;
    const nowIso = new Date().toISOString();

    const updated: VerificationRequest = {
      ...existing,
      status: payload.status,
      reviewNotes: clampStr(payload.reviewNotes, 1000) || existing.reviewNotes,
      reviewedAt: nowIso,
    };

    try {
      await setDoc(ref, stripUndefined(updated));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `verifications/${safeId}`);
    }

    const userSnap = await getDoc(doc(db, 'users', existing.userId)).catch(() => null);
    if (userSnap?.exists()) {
      const nextAccountStatus = payload.status === 'approved' ? 'verified' : userSnap.data().status || 'pending';
      try {
        await updateDoc(doc(db, 'users', existing.userId), {
          verificationStatus: payload.status,
          status: nextAccountStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${existing.userId}`);
      }

      const hydratedTarget = await hydrateUserFromFirestore(existing.userId).catch(() => null);
      if (hydratedTarget) {
        await syncPublicSellerProfile(hydratedTarget).catch(() => {});
      }

      if (payload.status === 'approved') {
        const listingsSnap = await getDocs(
          query(collection(db, 'listings'), where('sellerId', '==', existing.userId), limit(150))
        ).catch(() => null);
        if (listingsSnap) {
          await Promise.all(
            listingsSnap.docs.map((ld) => updateDoc(ld.ref, { sellerVerified: true }).catch(() => {}))
          );
        }
      }
    }

    if (existing.userId) {
      await dispatchValidatedNotification(
        buildValidatedNotificationRecord({
          id: makeRecordId('notif-kyc'),
          userId: existing.userId,
          senderUid: fbUser.uid,
          eventType: 'kyc_review',
          relatedCollection: 'verifications',
          relatedId: safeId,
          title: `KYC Verification ${payload.status === 'approved' ? 'Approved' : 'Reviewed'}`,
          message:
            payload.status === 'approved'
              ? `Congratulations! ${existing.companyName} is now a Verified Business on GLOBAL E-MARKETPLACE.`
              : `KYC review note for ${existing.companyName}: ${payload.reviewNotes || 'Please update documents and resubmit.'}`,
          timestamp: nowIso,
          type: 'approval',
          targetRoute: '/dashboard/seller',
          entityType: 'verification',
          entityId: safeId,
        })
      );
    }

    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || 'Admin',
      actorRole: actor?.role || 'admin',
      activityType: `KYC_${payload.status.toUpperCase()}`,
      recordId: safeId,
      status: 'success',
      action: `KYC_${payload.status.toUpperCase()}`,
      entityType: 'verification',
      entityId: safeId,
      details: `${payload.status === 'approved' ? 'Approved' : 'Rejected'} KYC for ${existing.companyName}.`,
    });

    return updated;
  },

  // Quotations
  async listMyQuotations(): Promise<Quotation[]> {
    const fbUser = requireCurrentFirebaseUser();
    const isStaff = await isCurrentUserStaff();
    try {
      if (isStaff) {
        const snap = await getDocs(query(collection(db, 'quotations'), limit(200)));
        return snap.docs
          .map((d) => normalizeQuotation(d.data()))
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      }
      const [buyerSnap, sellerSnap] = await Promise.all([
        getDocs(query(collection(db, 'quotations'), where('buyerId', '==', fbUser.uid), limit(150))),
        getDocs(query(collection(db, 'quotations'), where('sellerId', '==', fbUser.uid), limit(150))),
      ]);
      const map = new Map<string, Quotation>();
      for (const snap of [buyerSnap, sellerSnap]) {
        snap.docs.forEach((d) => {
          const item = normalizeQuotation(d.data());
          map.set(item.id || d.id, item);
        });
      }
      return Array.from(map.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'quotations');
    }
  },

  async requestQuotation(payload: {
    listingId: string;
    quantity: string;
    requestedPrice?: number;
    buyerNotes?: string;
  }): Promise<Quotation> {
    const fbUser = requireCurrentFirebaseUser();
    const safeListingId = toSafeId(payload.listingId, 'lst');
    const listingSnap = await getDoc(doc(db, 'listings', safeListingId));
    if (!listingSnap.exists()) {
      throw new Error('Listing not found for quotation request.');
    }
    const listing = listingSnap.data() as MarketplaceListing;
    const buyer = await hydrateUserFromFirestore(fbUser.uid, fbUser);
    const id = makeRecordId('qt');
    const quotationCode = `RFQ-Q-${String(Date.now()).slice(-6)}`;
    const nowIso = new Date().toISOString();

    // Strict adherence to Firestore rules isValidQuotation hasOnly whitelist
    const firestoreRecord = stripUndefined({
      id,
      quotationCode,
      listingId: listing.id,
      listingTitle: clampStr(listing.title, 200),
      buyerId: fbUser.uid,
      buyerName: clampStr(buyer?.name || fbUser.displayName, 120, 'Buyer'),
      buyerCompany: clampStr(buyer?.companyName, 160, 'Enterprise Buyer'),
      sellerId: toSafeId(listing.sellerId, 'seller'),
      sellerCompany: clampStr(listing.sellerCompany, 160, 'Supplier'),
      quantity: clampStr(payload.quantity, 80, '1 Lot'),
      requestedPrice:
        typeof payload.requestedPrice === 'number' && Number.isFinite(payload.requestedPrice)
          ? payload.requestedPrice
          : undefined,
      buyerNotes: clampStr(payload.buyerNotes, 1000) || undefined,
      status: 'requested' as QuotationStatus,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, 'quotations', id), firestoreRecord);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `quotations/${id}`);
    }

    const targetSellerId = String(firestoreRecord.sellerId || '');
    if (targetSellerId && targetSellerId !== fbUser.uid) {
      await dispatchValidatedNotification(
        buildQuotationEventNotification({
          id: makeRecordId('notif-qt'),
          quotationId: id,
          quotationCode,
          listingId: listing.id,
          listingTitle: listing.title,
          senderUid: fbUser.uid,
          recipientUid: targetSellerId,
          actorLabel: String(firestoreRecord.buyerCompany || 'Buyer'),
          status: 'requested',
          timestamp: nowIso,
        })
      );
    }

    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: firestoreRecord.buyerName,
      actorRole: buyer?.role || 'buyer',
      userId: fbUser.uid,
      companyName: firestoreRecord.buyerCompany,
      activityType: 'QUOTATION_REQUESTED',
      recordId: id,
      status: 'success',
      action: 'QUOTATION_REQUESTED',
      entityType: 'quotation',
      entityId: id,
      details: `Requested formal quotation ${quotationCode} for "${listing.title}".`,
    });

    return normalizeQuotation({
      ...firestoreRecord,
      listingCode: listing.listingCode,
      buyerEmail: buyer?.email || fbUser.email || '',
      buyerPhone: buyer?.phone || '',
    });
  },

  async updateQuotation(
    id: string,
    payload: {
      quotedUnitPrice?: number;
      gstPercent?: number;
      validityDays?: number;
      deliveryTerms?: string;
      sellerNotes?: string;
      status?: QuotationStatus;
    }
  ): Promise<Quotation> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'qt');
    const ref = doc(db, 'quotations', safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Quotation not found.');
    const existing = snap.data();
    const nowIso = new Date().toISOString();

    const merged = buildCompliantQuotationUpdate(existing, payload, nowIso);

    try {
      await setDoc(ref, merged);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `quotations/${safeId}`);
    }

    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);

    const nextStatus = String(merged.status || '');
    const quotationCode = String(existing.quotationCode || safeId);
    const listingTitle = String(existing.listingTitle || 'Industrial Product');
    const listingId = String(existing.listingId || '');
    const buyerId = String(existing.buyerId || '');
    const sellerId = String(existing.sellerId || '');

    if (nextStatus === 'quoted' && buyerId && buyerId !== fbUser.uid) {
      await dispatchValidatedNotification(
        buildQuotationEventNotification({
          id: makeRecordId('notif-qt-rep'),
          quotationId: safeId,
          quotationCode,
          listingId,
          listingTitle,
          senderUid: fbUser.uid,
          recipientUid: buyerId,
          actorLabel: String(existing.sellerCompany || actor?.companyName || 'Seller'),
          status: 'quoted',
          timestamp: nowIso,
        })
      );
    } else if (
      (nextStatus === 'accepted' || nextStatus === 'declined') &&
      sellerId &&
      sellerId !== fbUser.uid
    ) {
      await dispatchValidatedNotification(
        buildQuotationEventNotification({
          id: makeRecordId('notif-qt-dec'),
          quotationId: safeId,
          quotationCode,
          listingId,
          listingTitle,
          senderUid: fbUser.uid,
          recipientUid: sellerId,
          actorLabel: String(existing.buyerCompany || actor?.companyName || 'Buyer'),
          status: nextStatus,
          timestamp: nowIso,
        })
      );
    }

    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || 'User',
      actorRole: actor?.role || 'seller',
      activityType: `QUOTATION_${String(merged.status).toUpperCase()}`,
      recordId: safeId,
      status: 'success',
      action: `QUOTATION_${String(merged.status).toUpperCase()}`,
      entityType: 'quotation',
      entityId: safeId,
      details: `Updated quotation ${String(existing.quotationCode || safeId)} to ${merged.status}.`,
    });

    return normalizeQuotation(merged);
  },

  // Purchase Requirements (RFQs)
  async listOpenRequirements(): Promise<PurchaseRequirement[]> {
    try {
      const snap = await getDocs(
        query(collection(db, 'requirements'), where('status', 'in', ['open', 'quoted']), limit(150))
      );
      return snap.docs
        .map((d) => normalizeRequirement(d.data()))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'requirements');
    }
  },

  async listMyRequirements(): Promise<PurchaseRequirement[]> {
    const fbUser = requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(
        query(collection(db, 'requirements'), where('buyerId', '==', fbUser.uid), limit(150))
      );
      return snap.docs
        .map((d) => normalizeRequirement(d.data()))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'requirements');
    }
  },

  async createRequirement(payload: {
    title: string;
    categorySlug: string;
    quantity: string;
    unit: string;
    targetBudget?: string;
    city: string;
    state: string;
    description: string;
    isBulkOrder?: boolean;
    deliveryTimeline?: string;
  }): Promise<PurchaseRequirement> {
    const fbUser = requireCurrentFirebaseUser();
    const buyer = await hydrateUserFromFirestore(fbUser.uid, fbUser);
    const catsSnap = await getDocs(query(collection(db, 'categories'), limit(80))).catch(() => null);
    const cats: Category[] = mergeSystemCategories(
      catsSnap && !catsSnap.empty
        ? catsSnap.docs.map((d) => d.data() as Category)
        : INDUSTRIAL_CATEGORIES
    );
    const cat = resolveCategoryFromList(payload.categorySlug, cats);

    const id = makeRecordId('req');
    const requirementCode = `RFQ-${String(Date.now()).slice(-6)}`;
    const nowIso = new Date().toISOString();

    // Strict adherence to Firestore rules isValidRequirement hasOnly whitelist
    const firestoreRecord = stripUndefined({
      id,
      requirementCode,
      buyerId: fbUser.uid,
      buyerName: clampStr(buyer?.name || fbUser.displayName, 120, 'Buyer'),
      buyerCompany: clampStr(buyer?.companyName, 160, 'Industrial Buyer'),
      buyerEmail: clampStr(buyer?.email || fbUser.email, 160, ''),
      buyerPhone: clampStr(buyer?.phone, 32, ''),
      title: clampStr(payload.title, 220),
      categorySlug: clampStr(payload.categorySlug, 80, 'machinery'),
      categoryName: cat?.name || payload.categorySlug,
      quantity: clampStr(payload.quantity, 80),
      unit: clampStr(payload.unit, 40),
      targetBudget: clampStr(payload.targetBudget, 80) || undefined,
      city: clampStr(payload.city, 80),
      state: clampStr(payload.state, 80),
      description: clampStr(payload.description, 2000),
      isBulkOrder: Boolean(payload.isBulkOrder),
      deliveryTimeline: clampStr(payload.deliveryTimeline, 100) || undefined,
      status: 'open' as const,
      createdAt: nowIso,
    });

    if (String(firestoreRecord.title).length < 3) {
      throw new Error('Requirement title must be at least 3 characters.');
    }

    try {
      await setDoc(doc(db, 'requirements', id), firestoreRecord);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `requirements/${id}`);
    }

    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: String(firestoreRecord.buyerName),
      actorRole: buyer?.role || 'buyer',
      userId: fbUser.uid,
      companyName: String(firestoreRecord.buyerCompany),
      activityType: 'REQUIREMENT_POSTED',
      recordId: id,
      status: 'success',
      action: 'REQUIREMENT_POSTED',
      entityType: 'requirement',
      entityId: id,
      details: `Posted RFQ ${requirementCode}: "${String(firestoreRecord.title)}" (${payload.quantity} ${payload.unit}).`,
    });

    return normalizeRequirement(firestoreRecord);
  },

  async updateRequirementStatus(
    id: string,
    status: PurchaseRequirement['status']
  ): Promise<PurchaseRequirement> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'req');
    const ref = doc(db, 'requirements', safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Requirement not found.');
    const existing = snap.data();
    await updateDoc(ref, { status });
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || 'User',
      actorRole: actor?.role || 'buyer',
      activityType: 'REQUIREMENT_STATUS_UPDATED',
      recordId: safeId,
      status: 'success',
      action: 'REQUIREMENT_STATUS_UPDATED',
      entityType: 'requirement',
      entityId: safeId,
      details: `Updated RFQ ${safeId} status to ${status}.`,
    });
    return normalizeRequirement({ ...existing, status });
  },

  // Subscription Plans & Payment Config
  async listPlans(): Promise<SubscriptionPlan[]> {
    try {
      const snap = await getDocs(query(collection(db, 'subscriptionPlans'), limit(50)));
      if (!snap.empty) {
        return snap.docs.map((d) => d.data() as SubscriptionPlan);
      }
      const seedSnap = await getDoc(doc(db, 'siteConfig', '_seedMeta')).catch(() => null);
      if (!seedSnap?.exists()) {
        return [...DEFAULT_SUBSCRIPTION_PLANS];
      }
      return [];
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'subscriptionPlans');
    }
  },

  async updateAdminPlan(
    id: string,
    payload: Partial<SubscriptionPlan>
  ): Promise<SubscriptionPlan> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'plan');
    const ref = doc(db, 'subscriptionPlans', safeId);
    try {
      const snap = await getDoc(ref);
      const base = snap.exists()
        ? (snap.data() as SubscriptionPlan)
        : DEFAULT_SUBSCRIPTION_PLANS.find((p) => p.id === safeId);
      if (!base) throw new Error('Plan not found.');
      const merged: SubscriptionPlan = stripUndefined({ ...base, ...payload, id: safeId });
      await setDoc(ref, merged);
      return merged;
    } catch (error) {
      if (error instanceof Error && error.message === 'Plan not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `subscriptionPlans/${safeId}`);
    }
  },

  async requestPlanActivation(
    planId: string,
    notes?: string,
    autoRenew?: boolean
  ): Promise<PlanRequest> {
    const fbUser = requireCurrentFirebaseUser();
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser);
    const plans = await this.listPlans();
    const plan = plans.find((p) => p.id === planId);
    if (!plan) throw new Error('Subscription plan not found.');
    const id = makeRecordId('preq');
    const reqRecord: PlanRequest = stripUndefined({
      id,
      userId: fbUser.uid,
      companyName: actor?.companyName || 'Enterprise',
      email: actor?.email || fbUser.email || '',
      phone: actor?.phone || '',
      planId: plan.id,
      planName: plan.name,
      amountINR: plan.priceMonthlyINR,
      autoRenew: Boolean(autoRenew),
      status: plan.priceMonthlyINR === 0 ? 'active' : 'awaiting_payment',
      notes: clampStr(notes, 500) || undefined,
      createdAt: new Date().toISOString(),
    });
    try {
      await setDoc(doc(db, 'planRequests', id), reqRecord);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `planRequests/${id}`);
    }
    return reqRecord;
  },

  async listMyPlanRequests(): Promise<PlanRequest[]> {
    const fbUser = requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(
        query(collection(db, 'planRequests'), where('userId', '==', fbUser.uid), limit(50))
      );
      return snap.docs
        .map((d) => d.data() as PlanRequest)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'planRequests');
    }
  },

  async listAdminPlanRequests(): Promise<PlanRequest[]> {
    requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(query(collection(db, 'planRequests'), limit(200)));
      return snap.docs
        .map((d) => d.data() as PlanRequest)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'planRequests');
    }
  },

  async updateAdminPlanRequest(
    id: string,
    payload: { status: PlanRequest['status']; notes?: string }
  ): Promise<PlanRequest> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'preq');
    const ref = doc(db, 'planRequests', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Plan request not found.');
      const existing = snap.data() as PlanRequest;
      const updated: PlanRequest = stripUndefined({
        ...existing,
        status: payload.status,
        notes: payload.notes ?? existing.notes,
      });
      await setDoc(ref, updated);
      if (payload.status === 'active') {
        try {
          await updateDoc(doc(db, 'users', existing.userId), {
            subscriptionPlanId: existing.planId,
            subscriptionPlanName: existing.planName,
            updatedAt: serverTimestamp(),
          });
        } catch (userError) {
          handleFirestoreError(userError, OperationType.UPDATE, `users/${existing.userId}`);
        }
      }
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Plan request not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `planRequests/${safeId}`);
    }
  },

  async getPublicPaymentConfig(): Promise<PaymentGatewayConfig> {
    return this.getAdminPaymentConfig();
  },

  async getAdminPaymentConfig(): Promise<PaymentGatewayConfig> {
    try {
      const snap = await getDoc(doc(db, 'siteConfig', 'paymentConfig'));
      if (!snap.exists()) return { ...DEFAULT_PAYMENT_CONFIG_DOC };
      return { ...DEFAULT_PAYMENT_CONFIG_DOC, ...(snap.data() as Partial<PaymentGatewayConfig>) };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'siteConfig/paymentConfig');
    }
  },

  async updateAdminPaymentConfig(
    payload: Partial<PaymentGatewayConfig>
  ): Promise<PaymentGatewayConfig> {
    requireCurrentFirebaseUser();
    const current = await this.getAdminPaymentConfig();
    const next: PaymentGatewayConfig = stripUndefined({
      ...current,
      ...payload,
      updatedAt: new Date().toISOString(),
    });
    try {
      await setDoc(doc(db, 'siteConfig', 'paymentConfig'), next);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'siteConfig/paymentConfig');
    }
    return next;
  },
};
