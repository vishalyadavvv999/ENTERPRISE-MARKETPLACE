import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  type AuthenticatedRequest,
  isStaffRole,
  optionalAuth,
  requireAuth,
  requirePermission,
} from '../middleware/auth.ts';
import { store } from '../db/store.ts';
import { INDUSTRIAL_CATEGORIES } from '../../src/data/categories.ts';
import { LEGACY_XLS_ERROR_MESSAGE } from '../../src/utils/csvUtils.ts';
import type {
  AuctionLot,
  CatalogueDocument,
  CatalogueImport,
  CatalogueVersionSnapshot,
  ExtractedCatalogueLot,
} from '../../src/types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const CATALOGUES_DIR = path.resolve(__dirname, '..', '..', 'uploads', 'catalogues');

const MAX_CATALOGUE_BYTES = 12 * 1024 * 1024; // 12 MB
const ALLOWED_EXTS = new Set(['.pdf', '.doc', '.docx', '.xlsx', '.csv']);

function sanitizeOriginalFileName(name: string): string {
  const base = path.basename(name || 'catalogue.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'catalogue.pdf';
}

function normalizeIsoDate(raw: string, fallbackOffsetHours: number): string {
  if (raw && raw.trim()) {
    const parsed = Date.parse(raw.trim());
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return new Date(Date.now() + fallbackOffsetHours * 3600 * 1000).toISOString();
}

function storeUploadedCatalogueFile(rawName: string, dataBase64: string): {
  safeOriginalName: string;
  storedFileName: string;
  fileSize: number;
  ext: string;
  buffer: Buffer;
} {
  const safeOriginalName = sanitizeOriginalFileName(rawName);
  const ext = path.extname(safeOriginalName).toLowerCase();
  if (ext === '.xls') {
    throw new Error(LEGACY_XLS_ERROR_MESSAGE);
  }
  if (!ALLOWED_EXTS.has(ext)) {
    throw new Error('Unsupported file extension. Please upload DOC, DOCX, XLSX, CSV, or PDF.');
  }
  const cleanBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_CATALOGUE_BYTES) {
    throw new Error('Catalogue file must be between 1 byte and 12 MB.');
  }
  if (!fs.existsSync(CATALOGUES_DIR)) {
    fs.mkdirSync(CATALOGUES_DIR, { recursive: true });
  }
  const storedFileName = `${crypto.randomUUID()}-${safeOriginalName}`;
  const targetPath = path.resolve(CATALOGUES_DIR, storedFileName);
  if (!targetPath.startsWith(CATALOGUES_DIR + path.sep)) {
    throw new Error('Invalid storage path.');
  }
  fs.writeFileSync(targetPath, buffer);
  return { safeOriginalName, storedFileName, fileSize: buffer.length, ext, buffer };
}

export const catalogueRouter = express.Router();

catalogueRouter.get(
  '/admin/catalogues',
  requireAuth,
  requirePermission('manage_catalogues', 'manage_auctions'),
  async (_req, res) => {
    const catalogues = await store.listCatalogues();
    res.json({ catalogues });
  }
);

catalogueRouter.post(
  '/admin/catalogues',
  requireAuth,
  requirePermission('manage_catalogues', 'manage_auctions'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const auctionTitle = String(req.body?.auctionTitle || '').trim();
      const companyName = String(req.body?.companyName || '').trim();
      const auctionReferenceNo = String(req.body?.auctionReferenceNo || '').trim();
      const auctionDate = String(req.body?.auctionDate || '').trim();
      const closingDate = String(req.body?.closingDate || '').trim();
      const location = String(req.body?.location || '').trim();

      if (!auctionTitle || auctionTitle.length < 3) {
        res.status(400).json({ message: 'Auction title must be at least 3 characters.' });
        return;
      }

      const id = `catimp-${Date.now()}`;
      let originalFileName = 'manual-catalogue-entry.txt';
      let storedFileName = '';
      let fileSize = 0;
      let mimeType = 'text/plain';

      if (typeof req.body?.fileName === 'string' && typeof req.body?.dataBase64 === 'string' && req.body.dataBase64.trim()) {
        const stored = storeUploadedCatalogueFile(req.body.fileName, req.body.dataBase64);
        originalFileName = stored.safeOriginalName;
        storedFileName = stored.storedFileName;
        fileSize = stored.fileSize;
        mimeType = String(req.body?.mimeType || 'application/octet-stream').trim();
      }

      const inputLots: ExtractedCatalogueLot[] = Array.isArray(req.body?.lots) && req.body.lots.length > 0
        ? req.body.lots
        : [
            {
              tempId: `lot-${Date.now()}-1`,
              lotNumber: 'LOT-01',
              title: `${auctionTitle} — Lot 01`,
              materialDescription: 'Enter industrial asset or scrap lot specifications.',
              categorySlug: 'industrial-scrap',
              quantity: 1,
              unit: 'Lot',
              hsnCode: '7204',
              gstPercent: 18,
              tcsPercent: 1,
              emdAmount: 50000,
              startingPrice: 250000,
              minIncrement: 5000,
              location: location || 'India',
              auctionDate,
              closingDate,
              imageUrl: '',
              uncertainFields: [],
              include: true,
            },
          ];

      const nowIso = new Date().toISOString();
      const actorLabel = req.authUser?.email || 'Catalogue Manager';
      const initialSnapshot: CatalogueVersionSnapshot = {
        version: 1,
        updatedAt: nowIso,
        updatedBy: actorLabel,
        note: 'Initial catalogue created',
        auctionTitle,
        companyName: companyName || 'GLOBAL E-AUCTION Client Mandate',
        auctionReferenceNo: auctionReferenceNo || `GEA-CAT-${String(Date.now()).slice(-6)}`,
        auctionDate,
        closingDate,
        location: location || 'Pan-India',
        lots: inputLots,
      };

      const record: CatalogueImport = {
        id,
        originalFileName,
        storedFileName,
        fileUrl: `/api/catalogues/${id}/download`,
        fileSize,
        mimeType,
        auctionTitle,
        companyName: initialSnapshot.companyName,
        auctionReferenceNo: initialSnapshot.auctionReferenceNo,
        auctionDate,
        closingDate,
        location: initialSnapshot.location,
        extractionMethod: 'structured-parser',
        lots: inputLots,
        status: 'draft_review',
        publishedLotIds: [],
        version: 1,
        versions: [initialSnapshot],
        supportingDocuments: [],
        uploadedBy: actorLabel,
        isDeleted: false,
        createdAt: nowIso,
      };

      await store.createCatalogue(record);
      await store.logActivity({
        actorId: req.authUser?.sub || 'admin',
        actorName: req.authUser?.email || 'Admin',
        actorRole: req.authUser?.role || 'admin',
        action: 'CATALOGUE_CREATED_MANUAL',
        entityType: 'catalogue',
        entityId: record.id,
        details: `Created catalogue "${record.auctionTitle}" (${record.auctionReferenceNo}) with ${record.lots.length} lot(s).`,
      });
      res.status(201).json({ catalogue: record });
    } catch (err) {
      res.status(400).json({
        message: err instanceof Error ? err.message : 'Unable to create catalogue.',
      });
    }
  }
);

catalogueRouter.post(
  '/admin/catalogues/parse',
  requireAuth,
  requirePermission('manage_catalogues', 'manage_auctions'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const originalRawName = String(req.body?.fileName || '').trim();
      const dataBase64 = String(req.body?.dataBase64 || '').trim();
      const mimeType = String(req.body?.mimeType || 'application/octet-stream').trim();

      if (!originalRawName || !dataBase64) {
        res.status(400).json({ message: 'Please attach a Word, Excel, or PDF catalogue file.' });
        return;
      }

      let stored: ReturnType<typeof storeUploadedCatalogueFile>;
      try {
        stored = storeUploadedCatalogueFile(originalRawName, dataBase64);
      } catch (validationErr) {
        res.status(400).json({
          message: validationErr instanceof Error ? validationErr.message : 'Invalid catalogue file.',
        });
        return;
      }

      const id = `catimp-${Date.now()}`;
      const { parseAuctionCatalogueDocument } = await import('../services/catalogueParser.ts');
      const parsed = await parseAuctionCatalogueDocument({
        buffer: stored.buffer,
        fileName: stored.safeOriginalName,
        ext: stored.ext,
        mimeType,
      });

      const nowIso = new Date().toISOString();
      const actorLabel = req.authUser?.email || 'Catalogue Manager';
      const initialSnapshot: CatalogueVersionSnapshot = {
        version: 1,
        updatedAt: nowIso,
        updatedBy: actorLabel,
        note: `Parsed from ${stored.safeOriginalName}`,
        auctionTitle: parsed.auctionTitle,
        companyName: parsed.companyName,
        auctionReferenceNo: parsed.auctionReferenceNo,
        auctionDate: parsed.auctionDate,
        closingDate: parsed.closingDate,
        location: parsed.location,
        lots: parsed.lots,
      };

      const record: CatalogueImport = {
        id,
        originalFileName: stored.safeOriginalName,
        storedFileName: stored.storedFileName,
        fileUrl: `/api/catalogues/${id}/download`,
        fileSize: stored.fileSize,
        mimeType,
        auctionTitle: parsed.auctionTitle,
        companyName: parsed.companyName,
        auctionReferenceNo: parsed.auctionReferenceNo,
        auctionDate: parsed.auctionDate,
        closingDate: parsed.closingDate,
        location: parsed.location,
        extractionMethod: parsed.extractionMethod,
        extractionWarning: parsed.extractionWarning,
        lots: parsed.lots,
        status: 'draft_review',
        publishedLotIds: [],
        version: 1,
        versions: [initialSnapshot],
        supportingDocuments: [],
        uploadedBy: actorLabel,
        isDeleted: false,
        createdAt: nowIso,
      };

      await store.createCatalogue(record);
      await store.logActivity({
        actorId: req.authUser?.sub || 'staff',
        actorName: actorLabel,
        actorRole: req.authUser?.role || 'catalogue_manager',
        action: 'CATALOGUE_PARSED',
        entityType: 'catalogue',
        entityId: record.id,
        details: `Uploaded & parsed catalogue "${record.auctionTitle}" (${record.lots.length} lots).`,
      });
      res.status(201).json({ catalogue: record });
    } catch (err) {
      res.status(500).json({
        message:
          err instanceof Error
            ? `Failed to process catalogue: ${err.message}`
            : 'Unable to parse auction catalogue.',
      });
    }
  }
);

catalogueRouter.put(
  '/admin/catalogues/:id',
  requireAuth,
  requirePermission('manage_catalogues', 'manage_auctions'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await store.findCatalogueById(id);
    if (!existing || existing.isDeleted) {
      res.status(404).json({ message: 'Catalogue draft not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const actorLabel = req.authUser?.email || 'Catalogue Manager';
    const currentVersion = existing.version || 1;
    const prevSnapshot: CatalogueVersionSnapshot = {
      version: currentVersion,
      updatedAt: existing.createdAt || nowIso,
      updatedBy: existing.uploadedBy || actorLabel,
      note: String(req.body?.versionNote || `Saved before v${currentVersion + 1} update`).slice(0, 200),
      auctionTitle: existing.auctionTitle,
      companyName: existing.companyName,
      auctionReferenceNo: existing.auctionReferenceNo,
      auctionDate: existing.auctionDate,
      closingDate: existing.closingDate,
      location: existing.location,
      lots: existing.lots,
    };

    const existingVersions =
      Array.isArray(existing.versions) && existing.versions.length > 0
        ? existing.versions
        : [prevSnapshot];
    const nextVersion = currentVersion + 1;

    const nextAuctionTitle =
      typeof req.body?.auctionTitle === 'string'
        ? req.body.auctionTitle.trim()
        : existing.auctionTitle;
    const nextCompanyName =
      typeof req.body?.companyName === 'string'
        ? req.body.companyName.trim()
        : existing.companyName;
    const nextRefNo =
      typeof req.body?.auctionReferenceNo === 'string'
        ? req.body.auctionReferenceNo.trim()
        : existing.auctionReferenceNo;
    const nextAuctionDate =
      typeof req.body?.auctionDate === 'string'
        ? req.body.auctionDate.trim()
        : existing.auctionDate;
    const nextClosingDate =
      typeof req.body?.closingDate === 'string'
        ? req.body.closingDate.trim()
        : existing.closingDate;
    const nextLocation =
      typeof req.body?.location === 'string' ? req.body.location.trim() : existing.location;
    const nextLots = Array.isArray(req.body?.lots)
      ? (req.body.lots as ExtractedCatalogueLot[])
      : existing.lots;

    const nextSnapshot: CatalogueVersionSnapshot = {
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actorLabel,
      note: String(req.body?.versionNote || `Catalogue updated to v${nextVersion}`).slice(0, 200),
      auctionTitle: nextAuctionTitle,
      companyName: nextCompanyName,
      auctionReferenceNo: nextRefNo,
      auctionDate: nextAuctionDate,
      closingDate: nextClosingDate,
      location: nextLocation,
      lots: nextLots,
    };

    const updates: Partial<CatalogueImport> = {
      auctionTitle: nextAuctionTitle,
      companyName: nextCompanyName,
      auctionReferenceNo: nextRefNo,
      auctionDate: nextAuctionDate,
      closingDate: nextClosingDate,
      location: nextLocation,
      lots: nextLots,
      version: nextVersion,
      versions: [...existingVersions.filter((v) => v.version !== nextVersion), nextSnapshot].slice(-20),
    };

    if (typeof req.body?.fileName === 'string' && typeof req.body?.dataBase64 === 'string' && req.body.dataBase64.trim()) {
      try {
        const stored = storeUploadedCatalogueFile(req.body.fileName, req.body.dataBase64);
        updates.originalFileName = stored.safeOriginalName;
        updates.storedFileName = stored.storedFileName;
        updates.fileSize = stored.fileSize;
        updates.mimeType = String(req.body?.mimeType || 'application/octet-stream').trim();
      } catch (err) {
        res.status(400).json({ message: err instanceof Error ? err.message : 'Invalid attachment.' });
        return;
      }
    }

    const updated = await store.updateCatalogue(id, updates);

    await store.logActivity({
      actorId: req.authUser?.sub || 'staff',
      actorName: actorLabel,
      actorRole: req.authUser?.role || 'catalogue_manager',
      action: 'CATALOGUE_UPDATED_VERSION',
      entityType: 'catalogue',
      entityId: existing.id,
      details: `Updated catalogue "${nextAuctionTitle}" to Version v${nextVersion} (${nextLots.length} lots).`,
    });

    if (existing.status === 'approved' && existing.publishedLotIds?.length) {
      const emdRecords = await store.listEmdRecords();
      const notifiedUsers = new Set<string>();
      for (const emd of emdRecords) {
        if (existing.publishedLotIds.includes(emd.auctionId) && !notifiedUsers.has(emd.userId)) {
          notifiedUsers.add(emd.userId);
          await store.createNotification({
            recipientUserId: emd.userId,
            title: `Catalogue Corrigendum (v${nextVersion}): ${nextRefNo}`,
            message: `Official catalogue "${nextAuctionTitle}" has been updated to v${nextVersion}. Please review revised schedule/lot details.`,
            type: 'catalogue_update',
            targetRoute: `/auction/${emd.auctionId}`,
            auctionId: emd.auctionId,
            catalogueId: existing.id,
            entityType: 'catalogue',
            entityId: existing.id,
          });
        }
      }
    }

    res.json({ catalogue: updated });
  }
);

catalogueRouter.post(
  '/admin/catalogues/:id/restore-version',
  requireAuth,
  requirePermission('manage_catalogues', 'manage_auctions'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const targetVersion = Number(req.body?.version || 0);
    const existing = await store.findCatalogueById(id);
    if (!existing || existing.isDeleted) {
      res.status(404).json({ message: 'Catalogue not found.' });
      return;
    }

    const snapshot = (existing.versions || []).find((v) => v.version === targetVersion);
    if (!snapshot) {
      res.status(404).json({ message: `Version v${targetVersion} snapshot not found.` });
      return;
    }

    const nowIso = new Date().toISOString();
    const actorLabel = req.authUser?.email || 'Catalogue Manager';
    const nextVersion = (existing.version || 1) + 1;
    const restoredSnapshot: CatalogueVersionSnapshot = {
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actorLabel,
      note: `Restored from v${targetVersion}`,
      auctionTitle: snapshot.auctionTitle,
      companyName: snapshot.companyName,
      auctionReferenceNo: snapshot.auctionReferenceNo,
      auctionDate: snapshot.auctionDate,
      closingDate: snapshot.closingDate,
      location: snapshot.location,
      lots: snapshot.lots,
    };

    const updated = await store.updateCatalogue(id, {
      auctionTitle: snapshot.auctionTitle,
      companyName: snapshot.companyName,
      auctionReferenceNo: snapshot.auctionReferenceNo,
      auctionDate: snapshot.auctionDate,
      closingDate: snapshot.closingDate,
      location: snapshot.location,
      lots: snapshot.lots,
      version: nextVersion,
      versions: [...(existing.versions || []), restoredSnapshot].slice(-20),
    });

    await store.logActivity({
      actorId: req.authUser?.sub || 'staff',
      actorName: actorLabel,
      actorRole: req.authUser?.role || 'catalogue_manager',
      action: 'CATALOGUE_VERSION_RESTORED',
      entityType: 'catalogue',
      entityId: existing.id,
      details: `Restored catalogue "${existing.auctionTitle}" from v${targetVersion} as new Version v${nextVersion}.`,
    });

    res.json({ catalogue: updated });
  }
);

catalogueRouter.post(
  '/admin/catalogues/:id/documents',
  requireAuth,
  requirePermission('manage_catalogues', 'manage_auctions'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await store.findCatalogueById(id);
    if (!existing || existing.isDeleted) {
      res.status(404).json({ message: 'Catalogue not found.' });
      return;
    }

    const name = String(req.body?.name || '').trim().slice(0, 120);
    const url = String(req.body?.url || '').trim();
    const rawType = String(req.body?.docType || 'auction_stc');
    const docType = (
      ['catalogue_pdf', 'excel_sheet', 'auction_stc', 'inspection_report', 'image'].includes(
        rawType
      )
        ? rawType
        : 'auction_stc'
    ) as CatalogueDocument['docType'];

    if (!name || (!url.startsWith('/uploads/') && !url.startsWith('/api/catalogues/'))) {
      res.status(400).json({ message: 'Valid document name and uploaded URL are required.' });
      return;
    }

    const doc: CatalogueDocument = {
      id: `doc-${Date.now()}`,
      name,
      url,
      docType,
      uploadedBy: req.authUser?.email || 'Catalogue Manager',
      uploadedAt: new Date().toISOString(),
    };

    const updated = await store.updateCatalogue(id, {
      supportingDocuments: [...(existing.supportingDocuments || []), doc],
    });

    await store.logActivity({
      actorId: req.authUser?.sub || 'staff',
      actorName: req.authUser?.email || 'Staff',
      actorRole: req.authUser?.role || 'catalogue_manager',
      action: 'CATALOGUE_DOCUMENT_ATTACHED',
      entityType: 'catalogue',
      entityId: existing.id,
      details: `Attached supporting document "${doc.name}" (${doc.docType}) to ${existing.auctionReferenceNo}.`,
    });

    res.status(201).json({ catalogue: updated, document: doc });
  }
);

catalogueRouter.delete(
  '/admin/catalogues/:id/documents/:docId',
  requireAuth,
  requirePermission('manage_catalogues', 'manage_auctions'),
  async (req, res) => {
    const id = String(req.params.id || '').trim();
    const docId = String(req.params.docId || '').trim();
    const existing = await store.findCatalogueById(id);
    if (!existing || existing.isDeleted) {
      res.status(404).json({ message: 'Catalogue not found.' });
      return;
    }

    const updated = await store.updateCatalogue(id, {
      supportingDocuments: (existing.supportingDocuments || []).filter((d) => d.id !== docId),
    });

    res.json({ catalogue: updated });
  }
);

async function handleApproveOrPublishCatalogue(req: AuthenticatedRequest, res: express.Response) {
  const id = String(req.params.id || '').trim();
  const existing = await store.findCatalogueById(id);
  if (!existing || existing.isDeleted) {
    res.status(404).json({ message: 'Catalogue import record not found.' });
    return;
  }

  const auctionTitle = String(req.body?.auctionTitle ?? existing.auctionTitle).trim();
  const companyName = String(req.body?.companyName ?? existing.companyName).trim();
  const auctionReferenceNo = String(
    req.body?.auctionReferenceNo ?? existing.auctionReferenceNo
  ).trim();
  const headerAuctionDate = String(req.body?.auctionDate ?? existing.auctionDate).trim();
  const headerClosingDate = String(req.body?.closingDate ?? existing.closingDate).trim();
  const headerLocation = String(req.body?.location ?? existing.location).trim();
  const publishStatus: 'upcoming' | 'live' =
    req.body?.publishStatus === 'live' ? 'live' : 'upcoming';

  const lotsInput: ExtractedCatalogueLot[] = Array.isArray(req.body?.lots)
    ? req.body.lots
    : existing.lots;

  const selectedLots = lotsInput.filter((l) => l.include !== false);
  if (selectedLots.length === 0) {
    res.status(400).json({ message: 'Select at least one lot to approve and publish.' });
    return;
  }

  // If this catalogue was previously published and re-published after unpublishing, clean/replace prior pending draft lots
  if (Array.isArray(existing.publishedLotIds) && existing.publishedLotIds.length > 0) {
    for (const prevLotId of existing.publishedLotIds) {
      const prevLot = await store.findAuctionById(prevLotId);
      if (prevLot && !prevLot.isDeleted && (prevLot.totalBids || 0) === 0) {
        await store.deleteAuction(prevLotId);
      }
    }
  }

  const categories = await store.listCategories();
  const availableCategories = categories.length > 0 ? categories : INDUSTRIAL_CATEGORIES;

  const publishedLots: AuctionLot[] = [];
  for (let idx = 0; idx < selectedLots.length; idx++) {
    const lot = selectedLots[idx];
    const cat =
      availableCategories.find((c) => c.slug === lot.categorySlug) || availableCategories[0];

    const lotNumber = lot.lotNumber?.trim() || `LOT-${idx + 1}`;
    const refPrefix = auctionReferenceNo || existing.id.toUpperCase();
    const lotCode = `${refPrefix}-${lotNumber}`.replace(/\s+/g, '-').slice(0, 36);
    const startPrice =
      lot.startingPrice && lot.startingPrice > 0 ? Math.round(lot.startingPrice) : 0;
    const emdVal = lot.emdAmount && lot.emdAmount >= 0 ? Math.round(lot.emdAmount) : 0;
    const tcsPct =
      lot.tcsPercent !== null && lot.tcsPercent !== undefined && Number.isFinite(Number(lot.tcsPercent))
        ? Number(lot.tcsPercent)
        : 1;
    const lotImage =
      typeof lot.imageUrl === 'string' &&
      (lot.imageUrl.startsWith('/uploads/') || lot.imageUrl.startsWith('/src/assets/images/'))
        ? lot.imageUrl.trim()
        : '';

    const linkedListing = existing.linkedListingId
      ? await store.findListingById(existing.linkedListingId)
      : null;

    const createdLot: AuctionLot = {
      id: `lot-cat-${Date.now()}-${idx}`,
      auctionCode: lotCode,
      title:
        lot.title?.trim() ||
        lot.materialDescription?.trim().slice(0, 90) ||
        `${auctionTitle || 'Official Catalogue'} (${lotNumber})`,
      categoryId: cat.id,
      categorySlug: cat.slug,
      categoryName: cat.name,
      auctionFormat: 'Forward Auction (FA)',
      sellerId: linkedListing?.sellerId || 'admin-1',
      sellerName: companyName || 'GLOBAL E-AUCTION Client Mandate',
      sellerVerified: true,
      description:
        lot.materialDescription?.trim() ||
        `Official lot ${lotNumber} from ${auctionTitle || existing.originalFileName}.`,
      specifications: [
        { label: 'Auction Title', value: auctionTitle || existing.originalFileName },
        { label: 'Catalogue Ref', value: auctionReferenceNo || 'Per Official Catalogue' },
        { label: 'Lot Number', value: lotNumber },
        { label: 'Original Document', value: existing.originalFileName },
      ],
      quantity: lot.quantity && lot.quantity > 0 ? lot.quantity : 1,
      unit: lot.unit?.trim() || 'Lot',
      location: lot.location?.trim() || headerLocation || 'Location per Official Catalogue',
      inspectionDetails: 'As specified in the attached official auction catalogue.',
      startingPrice: startPrice,
      currentBid: startPrice,
      minIncrement: lot.minIncrement && lot.minIncrement > 0 ? lot.minIncrement : 5000,
      preBidEmd: emdVal,
      gstPercent: lot.gstPercent !== null && lot.gstPercent !== undefined ? lot.gstPercent : 18,
      tcsPercent: tcsPct,
      hsnCode: lot.hsnCode?.trim() || 'As per Catalogue',
      startDate: normalizeIsoDate(lot.auctionDate || headerAuctionDate, 48),
      closingDate: normalizeIsoDate(lot.closingDate || headerClosingDate, 72),
      status: publishStatus,
      featured: idx === 0,
      imageUrl: lotImage,
      gallery: Array.isArray(lot.gallery) ? lot.gallery : lotImage ? [lotImage] : [],
      visualMotif: cat.motif,
      bidHistory: [],
      terms: [
        `Governed by official auction catalogue ${existing.originalFileName} (${auctionReferenceNo || 'Official Mandate'}).`,
        'Download the original catalogue file for complete inspection schedules, EMD banking coordinates, and STC clauses.',
      ],
      totalBids: 0,
      registeredBidders: 0,
      isSampleData: false,
      isDeleted: false,
      lotNumber,
      catalogueImportId: existing.id,
      catalogueFileUrl: existing.fileUrl,
      catalogueFileName: existing.originalFileName,
      sourceListingId: linkedListing?.id,
      sourceListingCode: linkedListing?.listingCode,
    };

    await store.createAuction(createdLot);
    publishedLots.push(createdLot);
  }

  const updatedCatalogue = await store.updateCatalogue(id, {
    auctionTitle,
    companyName,
    auctionReferenceNo,
    auctionDate: headerAuctionDate,
    closingDate: headerClosingDate,
    location: headerLocation,
    lots: lotsInput,
    status: 'approved',
    publishedLotIds: publishedLots.map((l) => l.id),
    approvedAt: new Date().toISOString(),
  });

  if (existing.linkedListingId && publishedLots[0]) {
    await store.updateListing(existing.linkedListingId, {
      auctionSubmissionStatus: 'published',
      linkedAuctionId: publishedLots[0].id,
      linkedAuctionCode: publishedLots[0].auctionCode,
    });
  }

  await store.logActivity({
    actorId: req.authUser?.sub || 'admin',
    actorName: req.authUser?.email || 'Admin',
    actorRole: req.authUser?.role || 'admin',
    action: 'CATALOGUE_PUBLISHED',
    entityType: 'catalogue',
    entityId: existing.id,
    details: `Published ${publishedLots.length} auction lot(s) from "${auctionTitle || existing.originalFileName}".`,
  });

  if (publishedLots.length > 0) {
    await store.createNotification({
      broadcast: true,
      title: `Official Auction Catalogue Published: ${auctionTitle}`,
      message: `${publishedLots.length} lot(s) from ${companyName || 'GLOBAL E-AUCTION'} are now ${publishStatus} for EMD registration.`,
      type: 'auction_published',
      targetRoute: `/auction/${publishedLots[0].id}`,
      auctionId: publishedLots[0].id,
      auctionCode: publishedLots[0].auctionCode,
      catalogueId: existing.id,
      entityType: 'catalogue',
      entityId: existing.id,
    });
  }

  res.json({
    catalogue: updatedCatalogue,
    publishedLots,
  });
}

catalogueRouter.post(
  '/admin/catalogues/:id/approve',
  requireAuth,
  requirePermission('manage_catalogues', 'manage_auctions'),
  handleApproveOrPublishCatalogue
);

catalogueRouter.post(
  '/admin/catalogues/:id/publish',
  requireAuth,
  requirePermission('manage_catalogues', 'manage_auctions'),
  handleApproveOrPublishCatalogue
);

catalogueRouter.post(
  '/admin/catalogues/:id/unpublish',
  requireAuth,
  requirePermission('manage_catalogues', 'manage_auctions'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await store.findCatalogueById(id);
    if (!existing || existing.isDeleted) {
      res.status(404).json({ message: 'Catalogue import record not found.' });
      return;
    }

    for (const lotId of existing.publishedLotIds || []) {
      await store.updateAuction(lotId, { status: 'pending_approval' });
    }

    if (existing.linkedListingId) {
      await store.updateListing(existing.linkedListingId, {
        auctionSubmissionStatus: 'catalogue_created',
      });
    }

    const updated = await store.updateCatalogue(id, {
      status: 'draft_review',
    });

    await store.logActivity({
      actorId: req.authUser?.sub || 'admin',
      actorName: req.authUser?.email || 'Admin',
      actorRole: req.authUser?.role || 'admin',
      action: 'CATALOGUE_UNPUBLISHED',
      entityType: 'catalogue',
      entityId: existing.id,
      details: `Unpublished catalogue "${existing.auctionTitle}" and paused ${(existing.publishedLotIds || []).length} linked auction lot(s).`,
    });

    res.json({ catalogue: updated });
  }
);

catalogueRouter.delete(
  '/admin/catalogues/:id',
  requireAuth,
  requirePermission('manage_catalogues', 'manage_auctions'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await store.findCatalogueById(id);
    if (!existing) {
      res.status(404).json({ message: 'Catalogue import record not found.' });
      return;
    }

    const permanent = String(req.query.permanent || '') === 'true';
    const actorId = req.authUser?.sub || 'admin';

    if (permanent) {
      if (existing.storedFileName) {
        const filePath = path.resolve(CATALOGUES_DIR, existing.storedFileName);
        if (filePath.startsWith(CATALOGUES_DIR + path.sep) && fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
      await store.deleteCatalogue(id);
    } else {
      await store.softDeleteCatalogue(id, actorId);
      for (const lotId of existing.publishedLotIds || []) {
        await store.softDeleteAuction(lotId, actorId);
      }
    }

    await store.logActivity({
      actorId,
      actorName: req.authUser?.email || 'Admin',
      actorRole: req.authUser?.role || 'admin',
      action: permanent ? 'CATALOGUE_PERMANENTLY_DELETED' : 'CATALOGUE_MOVED_TO_RECYCLE_BIN',
      entityType: 'catalogue',
      entityId: existing.id,
      details: `${permanent ? 'Permanently deleted' : 'Moved to Recycle Bin'} catalogue "${existing.auctionTitle || existing.originalFileName}".`,
    });

    res.json({ ok: true, softDeleted: !permanent });
  }
);

catalogueRouter.get('/catalogues/:id/download', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const catalogue = await store.findCatalogueById(id);
  if (!catalogue || catalogue.isDeleted) {
    res.status(404).json({ message: 'Original catalogue file not found.' });
    return;
  }

  if (catalogue.status !== 'approved' && !isStaffRole(req.authUser?.role)) {
    res.status(403).json({ message: 'Draft catalogues are restricted to authorized staff.' });
    return;
  }

  if (catalogue.storedFileName) {
    const filePath = path.resolve(CATALOGUES_DIR, catalogue.storedFileName);
    if (filePath.startsWith(CATALOGUES_DIR + path.sep) && fs.existsSync(filePath)) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.download(filePath, catalogue.originalFileName);
      return;
    }
  }

  // Fallback structured summary for manually authored catalogues without binary attachment
  const lines = [
    `GLOBAL E-AUCTION PRIVATE LIMITED — OFFICIAL AUCTION CATALOGUE`,
    `=============================================================`,
    `Title: ${catalogue.auctionTitle}`,
    `Company: ${catalogue.companyName}`,
    `Reference: ${catalogue.auctionReferenceNo}`,
    `Location: ${catalogue.location}`,
    `Auction Date: ${catalogue.auctionDate || 'TBA'}`,
    `Closing Date: ${catalogue.closingDate || 'TBA'}`,
    ``,
    `LOT SCHEDULE (${catalogue.lots.length} LOTS)`,
    `-------------------------------------------------------------`,
    ...catalogue.lots.map(
      (l, i) =>
        `${i + 1}. [${l.lotNumber}] ${l.title} | Qty: ${l.quantity ?? 1} ${l.unit} | HSN: ${l.hsnCode} | Start: ₹${l.startingPrice ?? 0} | EMD: ₹${l.emdAmount ?? 0} | GST: ${l.gstPercent ?? 18}% | TCS: ${l.tcsPercent ?? 1}%\n   ${l.materialDescription}`
    ),
  ];
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${sanitizeOriginalFileName(catalogue.auctionReferenceNo || catalogue.id)}.txt"`
  );
  res.send(lines.join('\n'));
});
