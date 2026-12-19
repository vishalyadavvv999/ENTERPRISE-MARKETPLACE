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
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { MarketplaceListing, ProductInquiry } from '../types';
import {
  clampStr,
  dispatchValidatedNotification,
  hydrateUserFromFirestore,
  logActivityToFirestore,
  makeRecordId,
  requireCurrentFirebaseUser,
  stripUndefined,
  toSafeId,
} from './firestoreCore';
import {
  buildInquiryReplyNotification,
  buildProductInquiryNotification,
} from '../utils/notificationUtils';

export interface CreateInquiryPayload {
  listingId: string;
  buyerName?: string;
  buyerCompany?: string;
  buyerPhone?: string;
  buyerEmail?: string;
  quantityRequired?: string;
  offerPrice?: number;
  message: string;
}

export const inquiryService = {
  async send(payload: CreateInquiryPayload): Promise<ProductInquiry> {
    const fbUser = requireCurrentFirebaseUser();
    const safeListingId = toSafeId(payload.listingId, 'lst');
    const listingRef = doc(db, 'listings', safeListingId);
    const listingSnap = await getDoc(listingRef).catch(() => null);
    const listing = listingSnap?.exists() ? (listingSnap.data() as MarketplaceListing) : null;

    if (!listing) {
      throw new Error('Listing not found in Firestore. Please refresh and try again.');
    }

    const buyer = await hydrateUserFromFirestore(fbUser.uid, fbUser);
    const id = makeRecordId('inq');
    const nowIso = new Date().toISOString();

    // Keep strictly within Firestore security rule hasOnly whitelist for productInquiries
    const record: ProductInquiry = stripUndefined({
      id,
      listingId: listing.id,
      listingTitle: clampStr(listing.title, 200, 'Industrial Product'),
      listingCode: clampStr(listing.listingCode, 64, listing.id),
      buyerId: fbUser.uid,
      buyerName: clampStr(payload.buyerName || buyer?.name || fbUser.displayName, 120, 'Buyer'),
      buyerCompany: clampStr(payload.buyerCompany || buyer?.companyName, 160, 'Enterprise Buyer'),
      buyerPhone: clampStr(payload.buyerPhone || buyer?.phone, 32, ''),
      buyerEmail: clampStr(payload.buyerEmail || buyer?.email || fbUser.email, 160, ''),
      sellerId: toSafeId(listing.sellerId, 'seller'),
      sellerCompany: clampStr(listing.sellerCompany, 160, 'Verified Supplier'),
      quantityRequired: clampStr(payload.quantityRequired, 80, '') || undefined,
      offerPrice:
        typeof payload.offerPrice === 'number' && Number.isFinite(payload.offerPrice)
          ? payload.offerPrice
          : undefined,
      message: clampStr(payload.message, 2000, ''),
      status: 'new',
      followUps: [],
      createdAt: nowIso,
    });

    if (record.message.length < 2) {
      throw new Error('Please enter your product inquiry message.');
    }

    try {
      await setDoc(doc(db, 'productInquiries', id), record);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `productInquiries/${id}`);
    }

    // Increment inquiriesCount on listing (+1 matches security rule diff guard)
    try {
      const currentCount = typeof listing.inquiriesCount === 'number' ? listing.inquiriesCount : 0;
      await updateDoc(listingRef, { inquiriesCount: currentCount + 1 });
    } catch {
      // Non-fatal if listing has legacy fields
    }

    if (record.sellerId && record.sellerId !== fbUser.uid) {
      await dispatchValidatedNotification(
        buildProductInquiryNotification({
          id: makeRecordId('notif-inq'),
          inquiryId: id,
          sellerId: record.sellerId,
          buyerId: fbUser.uid,
          buyerCompany: record.buyerCompany,
          listingId: record.listingId,
          listingCode: record.listingCode,
          listingTitle: record.listingTitle,
          timestamp: nowIso,
        })
      );
    }

    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: record.buyerName,
      actorRole: buyer?.role || 'buyer',
      userId: fbUser.uid,
      companyName: record.buyerCompany,
      activityType: 'INQUIRY_SENT',
      recordId: id,
      status: 'success',
      action: 'INQUIRY_SENT',
      entityType: 'enquiry',
      entityId: id,
      details: `Sent direct inquiry on "${record.listingTitle}" (${record.listingCode}) to ${record.sellerCompany}.`,
    });

    return record;
  },

  async listSent(): Promise<ProductInquiry[]> {
    const fbUser = requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(
        query(collection(db, 'productInquiries'), where('buyerId', '==', fbUser.uid), limit(150))
      );
      return snap.docs
        .map((d) => d.data() as ProductInquiry)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'productInquiries');
    }
  },

  async listReceived(): Promise<ProductInquiry[]> {
    const fbUser = requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(
        query(collection(db, 'productInquiries'), where('sellerId', '==', fbUser.uid), limit(150))
      );
      return snap.docs
        .map((d) => d.data() as ProductInquiry)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'productInquiries');
    }
  },

  async reply(
    id: string,
    payload: { replyMessage: string; status?: 'replied' | 'closed' }
  ): Promise<ProductInquiry> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'inq');
    const ref = doc(db, 'productInquiries', safeId);
    const nowIso = new Date().toISOString();
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        throw new Error('Inquiry not found.');
      }
      const existing = snap.data() as ProductInquiry;
      const nextStatus = payload.status || 'replied';
      const replyMessage = clampStr(payload.replyMessage, 2000, existing.replyMessage || '');
      try {
        await updateDoc(ref, {
          replyMessage,
          status: nextStatus,
          repliedAt: nowIso,
          updatedAt: nowIso,
        });
      } catch (writeErr) {
        const code = String((writeErr as { code?: string })?.code || '');
        const msg = String((writeErr as { message?: string })?.message || '').toLowerCase();
        if (code.includes('permission-denied') || msg.includes('missing or insufficient permissions')) {
          await updateDoc(ref, {
            replyMessage,
            status: nextStatus,
            repliedAt: nowIso,
          });
        } else {
          throw writeErr;
        }
      }

      const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
      if (existing.buyerId && existing.buyerId !== fbUser.uid) {
        await dispatchValidatedNotification(
          buildInquiryReplyNotification({
            id: makeRecordId('notif-rep'),
            inquiryId: safeId,
            buyerId: existing.buyerId,
            sellerId: fbUser.uid,
            sellerCompany: existing.sellerCompany,
            listingId: existing.listingId,
            listingCode: existing.listingCode,
            listingTitle: existing.listingTitle,
            timestamp: nowIso,
          })
        );
      }

      await logActivityToFirestore({
        actorId: fbUser.uid,
        actorName: actor?.name || 'Seller',
        actorRole: actor?.role || 'seller',
        activityType: 'INQUIRY_REPLIED',
        recordId: safeId,
        status: 'success',
        action: 'INQUIRY_REPLIED',
        entityType: 'enquiry',
        entityId: safeId,
        details: `Replied to buyer inquiry ${safeId} (${existing.buyerCompany}) — status: ${nextStatus}.`,
      });

      return { ...existing, replyMessage, status: nextStatus, updatedAt: nowIso };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `productInquiries/${safeId}`);
    }
  },
};
