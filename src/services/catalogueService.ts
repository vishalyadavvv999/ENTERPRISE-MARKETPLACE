import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { INDUSTRIAL_CATEGORIES } from '../data/categories';
import type {
  AuctionLot,
  CatalogueDocument,
  CatalogueImport,
  CatalogueVersionSnapshot,
  ExtractedCatalogueLot,
} from '../types';
import { apiClient } from './apiClient';
import {
  clampStr,
  hydrateUserFromFirestore,
  logActivityToFirestore,
  makeRecordId,
  requireCurrentFirebaseUser,
  stripUndefined,
  toSafeId,
} from './firestoreCore';

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read catalogue file.'));
    reader.readAsDataURL(file);
  });
}

function sanitizeCatalogueForFirestore(cat: CatalogueImport): CatalogueImport {
  return stripUndefined({
    ...cat,
    // Keep doc well within Firestore 1 MiB ceiling if parsed binary produced large strings
    lots: (cat.lots || []).slice(0, 120),
    versions: (cat.versions || []).slice(0, 12),
    supportingDocuments: (cat.supportingDocuments || []).slice(0, 15),
    isDeleted: Boolean(cat.isDeleted),
  });
}

export interface CreateManualCataloguePayload {
  auctionTitle: string;
  companyName: string;
  auctionReferenceNo?: string;
  auctionDate?: string;
  closingDate?: string;
  location: string;
  lots?: ExtractedCatalogueLot[];
  file?: File;
}

export const catalogueService = {
  async list(): Promise<CatalogueImport[]> {
    requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(query(collection(db, 'catalogues'), limit(150)));
      return snap.docs
        .map((d) => d.data() as CatalogueImport)
        .filter((c) => !c.isDeleted)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'catalogues');
    }
  },

  async createManual(payload: CreateManualCataloguePayload): Promise<CatalogueImport> {
    const fbUser = requireCurrentFirebaseUser();
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    const id = makeRecordId('catimp');
    const nowIso = new Date().toISOString();
    const lots: ExtractedCatalogueLot[] =
      Array.isArray(payload.lots) && payload.lots.length > 0
        ? payload.lots
        : [
            {
              tempId: makeRecordId('lot'),
              lotNumber: 'LOT-01',
              title: `${payload.auctionTitle} — Lot 01`,
              materialDescription: 'Industrial asset or scrap lot specifications.',
              categorySlug: 'hms-scrap',
              quantity: 1,
              unit: 'Lot',
              hsnCode: '7204',
              gstPercent: 18,
              tcsPercent: 1,
              emdAmount: 50000,
              startingPrice: 250000,
              minIncrement: 5000,
              location: payload.location || 'India',
              auctionDate: payload.auctionDate || nowIso,
              closingDate:
                payload.closingDate || new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
              imageUrl: '',
              uncertainFields: [],
              include: true,
            },
          ];

    const initialSnapshot: CatalogueVersionSnapshot = {
      version: 1,
      updatedAt: nowIso,
      updatedBy: actor?.email || fbUser.email || 'Catalogue Manager',
      note: 'Initial manual catalogue draft',
      auctionTitle: payload.auctionTitle,
      companyName: payload.companyName || 'GLOBAL E-AUCTION Client Mandate',
      auctionReferenceNo:
        payload.auctionReferenceNo || `GEA-CAT-${String(Date.now()).slice(-6)}`,
      auctionDate: payload.auctionDate || nowIso,
      closingDate:
        payload.closingDate || new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
      location: payload.location || 'Pan-India',
      lots,
    };

    const record: CatalogueImport = sanitizeCatalogueForFirestore({
      id,
      originalFileName: payload.file?.name || 'manual-catalogue-entry.txt',
      storedFileName: payload.file?.name || '',
      fileUrl: '',
      fileSize: payload.file?.size || 0,
      mimeType: payload.file?.type || 'text/plain',
      auctionTitle: clampStr(payload.auctionTitle, 200),
      companyName: clampStr(payload.companyName, 160, 'GLOBAL E-AUCTION Client Mandate'),
      auctionReferenceNo: initialSnapshot.auctionReferenceNo,
      auctionDate: initialSnapshot.auctionDate,
      closingDate: initialSnapshot.closingDate,
      location: initialSnapshot.location,
      extractionMethod: 'structured-parser',
      lots,
      status: 'draft_review',
      publishedLotIds: [],
      version: 1,
      versions: [initialSnapshot],
      supportingDocuments: [],
      uploadedBy: fbUser.uid,
      createdAt: nowIso,
      isDeleted: false,
    });

    try {
      await setDoc(doc(db, 'catalogues', id), record);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `catalogues/${id}`);
    }

    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || 'Admin',
      actorRole: actor?.role || 'catalogue_manager',
      activityType: 'CATALOGUE_CREATED',
      recordId: id,
      status: 'success',
      action: 'CATALOGUE_CREATED',
      entityType: 'catalogue',
      entityId: id,
      details: `Created auction catalogue "${record.auctionTitle}" (${record.lots.length} lots).`,
    });

    return record;
  },

  async uploadAndParse(file: File): Promise<CatalogueImport> {
    const fbUser = requireCurrentFirebaseUser();
    if (file.size > 12 * 1024 * 1024) {
      throw new Error('Catalogue file must be 12 MB or smaller.');
    }
    const dataBase64 = await readFileAsBase64(file);
    const { data } = await apiClient.post<{ catalogue: CatalogueImport }>(
      '/admin/catalogues/parse',
      {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        dataBase64,
      },
      { timeout: 60000 }
    );
    const parsed = sanitizeCatalogueForFirestore({
      ...data.catalogue,
      uploadedBy: fbUser.uid,
      isDeleted: false,
    });
    try {
      await setDoc(doc(db, 'catalogues', parsed.id), parsed);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `catalogues/${parsed.id}`);
    }
    return parsed;
  },

  async updateDraft(
    id: string,
    payload: {
      auctionTitle: string;
      companyName: string;
      auctionReferenceNo: string;
      auctionDate: string;
      closingDate: string;
      location: string;
      lots: ExtractedCatalogueLot[];
      versionNote?: string;
      file?: File;
    }
  ): Promise<CatalogueImport> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'catimp');
    const ref = doc(db, 'catalogues', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Catalogue draft not found.');
      const existing = snap.data() as CatalogueImport;
      const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
      const nowIso = new Date().toISOString();
      const nextVersion = (existing.version || 1) + 1;

      const snapshot: CatalogueVersionSnapshot = {
        version: nextVersion,
        updatedAt: nowIso,
        updatedBy: actor?.email || fbUser.email || 'Catalogue Manager',
        note: payload.versionNote || `Revision v${nextVersion}`,
        auctionTitle: payload.auctionTitle,
        companyName: payload.companyName,
        auctionReferenceNo: payload.auctionReferenceNo,
        auctionDate: payload.auctionDate,
        closingDate: payload.closingDate,
        location: payload.location,
        lots: payload.lots,
      };

      const updated = sanitizeCatalogueForFirestore({
        ...existing,
        auctionTitle: payload.auctionTitle,
        companyName: payload.companyName,
        auctionReferenceNo: payload.auctionReferenceNo,
        auctionDate: payload.auctionDate,
        closingDate: payload.closingDate,
        location: payload.location,
        lots: payload.lots,
        version: nextVersion,
        versions: [snapshot, ...(existing.versions || [])].slice(0, 12),
      });

      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Catalogue draft not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `catalogues/${safeId}`);
    }
  },

  async restoreVersion(id: string, version: number): Promise<CatalogueImport> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'catimp');
    const ref = doc(db, 'catalogues', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Catalogue not found.');
      const existing = snap.data() as CatalogueImport;
      const target = (existing.versions || []).find((v) => v.version === version);
      if (!target) throw new Error('Requested version snapshot not found.');

      const nextVersion = (existing.version || 1) + 1;
      const restoredSnapshot: CatalogueVersionSnapshot = {
        ...target,
        version: nextVersion,
        updatedAt: new Date().toISOString(),
        updatedBy: fbUser.email || 'Admin',
        note: `Restored from v${version}`,
      };

      const updated = sanitizeCatalogueForFirestore({
        ...existing,
        auctionTitle: target.auctionTitle,
        companyName: target.companyName,
        auctionReferenceNo: target.auctionReferenceNo,
        auctionDate: target.auctionDate,
        closingDate: target.closingDate,
        location: target.location,
        lots: target.lots,
        version: nextVersion,
        versions: [restoredSnapshot, ...(existing.versions || [])].slice(0, 12),
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === 'Catalogue not found.' || error.message === 'Requested version snapshot not found.')
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `catalogues/${safeId}`);
    }
  },

  async addDocument(
    id: string,
    payload: {
      name: string;
      url: string;
      docType: 'catalogue_pdf' | 'excel_sheet' | 'auction_stc' | 'inspection_report' | 'image';
    }
  ): Promise<CatalogueImport> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'catimp');
    const ref = doc(db, 'catalogues', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Catalogue not found.');
      const existing = snap.data() as CatalogueImport;
      const docEntry: CatalogueDocument = {
        id: makeRecordId('cdoc'),
        name: payload.name,
        url: payload.url,
        docType: payload.docType,
        uploadedBy: fbUser.email || fbUser.uid,
        uploadedAt: new Date().toISOString(),
      };
      const updated = sanitizeCatalogueForFirestore({
        ...existing,
        supportingDocuments: [...(existing.supportingDocuments || []), docEntry],
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Catalogue not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `catalogues/${safeId}`);
    }
  },

  async deleteDocument(id: string, docId: string): Promise<CatalogueImport> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'catimp');
    const ref = doc(db, 'catalogues', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Catalogue not found.');
      const existing = snap.data() as CatalogueImport;
      const updated = sanitizeCatalogueForFirestore({
        ...existing,
        supportingDocuments: (existing.supportingDocuments || []).filter((d) => d.id !== docId),
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Catalogue not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `catalogues/${safeId}`);
    }
  },

  async approveAndPublish(
    id: string,
    payload: {
      auctionTitle: string;
      companyName: string;
      auctionReferenceNo: string;
      auctionDate: string;
      closingDate: string;
      location: string;
      lots: ExtractedCatalogueLot[];
      publishStatus: 'upcoming' | 'live';
    }
  ): Promise<{ catalogue: CatalogueImport; publishedLots: AuctionLot[] }> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'catimp');
    const ref = doc(db, 'catalogues', safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Catalogue not found.');
    const existing = snap.data() as CatalogueImport;
    const nowIso = new Date().toISOString();

    const publishedLots: AuctionLot[] = [];
    const included = (payload.lots || []).filter((l) => l.include !== false);

    for (let idx = 0; idx < included.length; idx++) {
      const lot = included[idx];
      const cat =
        INDUSTRIAL_CATEGORIES.find((c) => c.slug === lot.categorySlug) || INDUSTRIAL_CATEGORIES[0];
      const aucId = makeRecordId(`auc-${idx + 1}`);
      const auctionLot: AuctionLot = stripUndefined({
        id: aucId,
        auctionCode: `${payload.auctionReferenceNo || 'GEA'}-${lot.lotNumber || `L${idx + 1}`}`,
        title: clampStr(lot.title, 220, `${payload.auctionTitle} Lot ${idx + 1}`),
        categoryId: cat.id,
        categorySlug: cat.slug,
        categoryName: cat.name,
        auctionFormat: 'Forward Auction (FA)',
        sellerId: existing.uploadedBy || fbUser.uid,
        sellerName: payload.companyName || 'GLOBAL E-AUCTION Mandate',
        sellerVerified: true,
        description: clampStr(lot.materialDescription, 3000, payload.auctionTitle),
        specifications: [
          { label: 'Lot Number', value: lot.lotNumber || `LOT-${idx + 1}` },
          { label: 'HSN Code', value: lot.hsnCode || cat.hsnChapter },
        ],
        quantity: Math.max(1, Number(lot.quantity) || 1),
        unit: lot.unit || 'Lot',
        location: lot.location || payload.location || 'India',
        inspectionDetails: 'Contact GLOBAL E-AUCTION desk for site inspection schedule.',
        startingPrice: Math.max(0, Number(lot.startingPrice) || 100000),
        currentBid: Math.max(0, Number(lot.startingPrice) || 100000),
        minIncrement: Math.max(500, Number(lot.minIncrement) || 5000),
        preBidEmd: Math.max(0, Number(lot.emdAmount) || 25000),
        gstPercent: Number(lot.gstPercent ?? 18),
        tcsPercent: Number(lot.tcsPercent ?? 1),
        hsnCode: lot.hsnCode || cat.hsnChapter,
        startDate: lot.auctionDate || payload.auctionDate || nowIso,
        closingDate:
          lot.closingDate ||
          payload.closingDate ||
          new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
        status: payload.publishStatus,
        featured: idx === 0,
        imageUrl: lot.imageUrl || undefined,
        gallery: lot.gallery || undefined,
        visualMotif: cat.motif,
        bidHistory: [],
        terms: ['Official e-auction governed on www.globaleauctions.in'],
        totalBids: 0,
        registeredBidders: 0,
        isSampleData: false,
        lotNumber: lot.lotNumber,
        catalogueImportId: safeId,
        supportingDocuments: existing.supportingDocuments || [],
        isDeleted: false,
      });
      try {
        await setDoc(doc(db, 'auctions', aucId), auctionLot);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `auctions/${aucId}`);
      }
      publishedLots.push(auctionLot);
    }

    const updated = sanitizeCatalogueForFirestore({
      ...existing,
      auctionTitle: payload.auctionTitle,
      companyName: payload.companyName,
      auctionReferenceNo: payload.auctionReferenceNo,
      auctionDate: payload.auctionDate,
      closingDate: payload.closingDate,
      location: payload.location,
      lots: payload.lots,
      status: 'approved',
      approvedAt: nowIso,
      publishedLotIds: publishedLots.map((l) => l.id),
    });

    try {
      await setDoc(ref, updated);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `catalogues/${safeId}`);
    }
    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: 'Admin',
      actorRole: 'admin',
      activityType: 'CATALOGUE_PUBLISHED',
      recordId: safeId,
      status: 'success',
      action: 'CATALOGUE_PUBLISHED',
      entityType: 'catalogue',
      entityId: safeId,
      details: `Published catalogue "${payload.auctionTitle}" with ${publishedLots.length} official lot(s).`,
    });

    return { catalogue: updated, publishedLots };
  },

  async unpublish(id: string): Promise<CatalogueImport> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'catimp');
    const ref = doc(db, 'catalogues', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Catalogue not found.');
      const existing = snap.data() as CatalogueImport;
      for (const lotId of existing.publishedLotIds || []) {
        await updateDoc(doc(db, 'auctions', lotId), { status: 'pending_approval' }).catch(() => {});
      }
      const updated = sanitizeCatalogueForFirestore({
        ...existing,
        status: 'draft_review',
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Catalogue not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `catalogues/${safeId}`);
    }
  },

  async remove(id: string, permanent = false): Promise<void> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'catimp');
    const ref = doc(db, 'catalogues', safeId);
    try {
      if (permanent) {
        await deleteDoc(ref);
        return;
      }
      await updateDoc(ref, {
        isDeleted: true,
        deletedAt: new Date().toISOString(),
        deletedBy: fbUser.uid,
      });
    } catch (error) {
      handleFirestoreError(
        error,
        permanent ? OperationType.DELETE : OperationType.UPDATE,
        `catalogues/${safeId}`
      );
    }
  },
};
