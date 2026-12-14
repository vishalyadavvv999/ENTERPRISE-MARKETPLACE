import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { AdminContactInfo, BusinessInquiry } from '../types';
import {
  DEFAULT_CONTACT_INFO_DOC,
  clampStr,
  hydrateUserFromFirestore,
  logActivityToFirestore,
  makeRecordId,
  requireCurrentFirebaseUser,
  stripUndefined,
  toSafeId,
} from './firestoreCore';

export interface SubmitBusinessInquiryPayload {
  name: string;
  companyName: string;
  phone: string;
  email: string;
  interestedMaterial: string;
  inquiryMessage: string;
  sourcePage?: string;
  auctionCode?: string;
  listingCode?: string;
  website?: string;
}

function maskPublicContact(info: AdminContactInfo): AdminContactInfo {
  if (!info.isApproved) {
    return {
      ...info,
      phone: '',
      whatsappNumber: '',
      email: '',
      enablePhone: false,
      enableWhatsapp: false,
      enableEmail: false,
    };
  }
  return {
    ...info,
    phone: info.enablePhone ? info.phone : '',
    whatsappNumber: info.enableWhatsapp ? info.whatsappNumber : '',
    email: info.enableEmail ? info.email : '',
  };
}

export const contactService = {
  async getContactInfo(): Promise<AdminContactInfo> {
    const info = await this.getAdminContactInfo();
    return maskPublicContact(info);
  },

  async getAdminContactInfo(): Promise<AdminContactInfo> {
    try {
      const snap = await getDoc(doc(db, 'siteConfig', 'contactInfo'));
      if (!snap.exists()) {
        return { ...DEFAULT_CONTACT_INFO_DOC };
      }
      return { ...DEFAULT_CONTACT_INFO_DOC, ...(snap.data() as Partial<AdminContactInfo>) };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'siteConfig/contactInfo');
    }
  },

  async updateContactInfo(
    updates: Partial<AdminContactInfo>
  ): Promise<AdminContactInfo> {
    const fbUser = requireCurrentFirebaseUser();
    const current = await this.getAdminContactInfo();
    const next: AdminContactInfo = stripUndefined({
      ...current,
      ...updates,
      contactPersonName: clampStr(updates.contactPersonName ?? current.contactPersonName, 120),
      phone: clampStr(updates.phone ?? current.phone, 32),
      whatsappNumber: clampStr(updates.whatsappNumber ?? current.whatsappNumber, 32),
      email: clampStr(updates.email ?? current.email, 160),
      address: clampStr(updates.address ?? current.address, 400),
      operatingHours: clampStr(updates.operatingHours ?? current.operatingHours, 160),
      updatedAt: new Date().toISOString(),
    });
    try {
      await setDoc(doc(db, 'siteConfig', 'contactInfo'), next);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'siteConfig/contactInfo');
    }
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || fbUser.displayName || 'Admin',
      actorRole: actor?.role || 'admin',
      activityType: 'CONTACT_INFO_UPDATED',
      recordId: 'contactInfo',
      status: 'success',
      action: 'CONTACT_INFO_UPDATED',
      entityType: 'settings',
      entityId: 'contactInfo',
      details: 'Updated platform contact information & support desk settings.',
    });
    return next;
  },

  async submitBusinessInquiry(
    payload: SubmitBusinessInquiryPayload
  ): Promise<BusinessInquiry> {
    if (payload.website && payload.website.trim()) {
      throw new Error('Invalid form submission detected.');
    }
    const id = makeRecordId('binq');
    const record: BusinessInquiry = stripUndefined({
      id,
      name: clampStr(payload.name, 120, 'Buyer'),
      companyName: clampStr(payload.companyName, 160, 'Enterprise'),
      phone: clampStr(payload.phone, 32, '0000000000'),
      email: clampStr(payload.email, 160, 'inquiry@example.com'),
      interestedMaterial: clampStr(payload.interestedMaterial, 200, 'Industrial Materials'),
      inquiryMessage: clampStr(payload.inquiryMessage, 2500, ''),
      sourcePage: clampStr(payload.sourcePage, 120, '/') || '/',
      sourceModule: payload.auctionCode
        ? 'auction'
        : payload.sourcePage?.includes('contact')
        ? 'contact_us'
        : 'marketplace',
      auctionCode: clampStr(payload.auctionCode, 64, '') || undefined,
      listingCode: clampStr(payload.listingCode, 64, '') || undefined,
      status: 'new',
      followUps: [],
      createdAt: new Date().toISOString(),
    });

    if (record.name.length < 2 || record.companyName.length < 2 || record.inquiryMessage.length < 5) {
      throw new Error('Please fill in your name, company name, and detailed requirement message.');
    }

    try {
      await setDoc(doc(db, 'businessInquiries', id), record);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `businessInquiries/${id}`);
    }

    if (auth.currentUser) {
      await logActivityToFirestore({
        actorId: auth.currentUser.uid,
        actorName: record.companyName,
        actorRole: 'buyer',
        activityType: 'BUSINESS_INQUIRY_SUBMITTED',
        recordId: id,
        status: 'success',
        action: 'BUSINESS_INQUIRY_SUBMITTED',
        entityType: 'enquiry',
        entityId: id,
        details: `${record.companyName} submitted inquiry for ${record.interestedMaterial}.`,
      });
    }
    return record;
  },

  async listBusinessInquiries(): Promise<BusinessInquiry[]> {
    requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(query(collection(db, 'businessInquiries'), limit(200)));
      return snap.docs
        .map((d) => d.data() as BusinessInquiry)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'businessInquiries');
    }
  },

  async updateBusinessInquiry(
    id: string,
    payload: { status?: BusinessInquiry['status']; adminNotes?: string }
  ): Promise<BusinessInquiry> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'binq');
    const ref = doc(db, 'businessInquiries', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        throw new Error('Business inquiry not found.');
      }
      const existing = snap.data() as BusinessInquiry;
      const updates = stripUndefined({
        status: payload.status || existing.status,
        adminNotes:
          payload.adminNotes !== undefined ? clampStr(payload.adminNotes, 1000) : existing.adminNotes,
      });
      await updateDoc(ref, updates);
      const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
      await logActivityToFirestore({
        actorId: fbUser.uid,
        actorName: actor?.name || 'Admin',
        actorRole: actor?.role || 'admin',
        activityType: 'BUSINESS_INQUIRY_UPDATED',
        recordId: safeId,
        status: 'success',
        action: 'BUSINESS_INQUIRY_UPDATED',
        entityType: 'enquiry',
        entityId: safeId,
        details: `Updated business inquiry ${safeId} status to ${updates.status}.`,
      });
      return { ...existing, ...updates };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `businessInquiries/${safeId}`);
    }
  },
};
