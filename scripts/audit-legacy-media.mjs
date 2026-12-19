#!/usr/bin/env node
/**
 * GLOBAL E-MARKETPLACE — Read-Only Legacy Media Visibility Auditor & Super Admin UID Gate
 *
 * Strictly offline & read-only:
 *   - Uses ONLY Node.js built-in filesystem/path/url modules (zero Firebase/network imports).
 *   - Never modifies the input backup JSON file or connects to Firestore/Auth.
 *   - Never copies raw `dataUrl` base64 payloads into generated reports.
 *   - Fail-closed by default: KYC, confidential, conflicting, unreferenced, draft/unapproved,
 *     and disallowed-MIME documents are NEVER recommended for public visibility.
 *
 * Usage:
 *   node scripts/audit-legacy-media.mjs --input <full-backup.json> \
 *     [--out-md legacy-media-audit.md] [--out-json legacy-media-dry-run.json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXPECTED_PROJECT_ID = 'formidable-signal-mr7h4';
export const EXPECTED_DATABASE_ID =
  'ai-studio-globaleauctionen-fd4161e6-5624-4369-96f6-ab4574e84139';

export const SAFE_PUBLIC_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

export const PRIVATE_MEDIA_PURPOSES = new Set([
  'kyc_private',
  'auction_lead_private',
  'general_private',
]);

export const PUBLIC_MEDIA_PURPOSES = new Set([
  'listing_public',
  'listing_doc_public',
  'banner_public',
  'catalogue_public',
]);

export const CONFIDENTIAL_COLLECTIONS = new Set([
  'admins',
  'users',
  'verifications',
  'auctionLeads',
  'emdRecords',
  'transactions',
  'revenueTransactions',
  'inquiries',
  'productInquiries',
  'quotations',
  'requirements',
  'logisticsRequests',
  'listingReports',
  'planRequests',
  'listingOrders',
  'businessInquiries',
  'notifications',
  'activityLogs',
  'sessions',
  'catalogues',
]);

export const STAFF_ROLES = new Set([
  'admin',
  'manager',
  'catalogue_manager',
  'auction_manager',
  'accounts_manager',
  'support_staff',
]);

const SENSITIVE_FILENAME_RE =
  /(?:^|[^a-z0-9])(kyc|pan|gst|gstin|aadhaa?r|uidai|passport|voter|driving|dl|licen[cs]e|bank|cheque|check|cancel(?:led)?|ifsc|passbook|statement|invoice|itr|tax|balance.?sheet|affidavit|agreement|contract|nda|sign(?:ature)?|id.?proof|address.?proof|confidential|private|secret|cin|msme|udyam|incorporation|coi|moa|aoa|board.?res(?:olution)?|emd|utr|receipt|neft|rtgs|imps|iec|tan|din|selfie|photo.?id)(?:[^a-z0-9]|$)/i;

const MEDIA_REF_GLOBAL_RE = /media:\/\/([a-zA-Z0-9_-]{1,128})/g;

const BARE_ID_HINT_KEYS = new Set([
  'mediaid',
  'fileid',
  'documentid',
  'attachmentid',
  'imageid',
  'url',
  'image',
  'imageurl',
  'dataurl',
  'documenturl',
  'attachmenturl',
  'fileurl',
  'bannerurl',
  'images',
  'documents',
  'attachments',
  'gallery',
  'supportingdocuments',
  'files',
  'kycdocuments',
  'banners',
]);

function normalizeEntries(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => ({
      id: String(entry.id || '').trim(),
      path: String(entry.path || '').trim(),
      classification: typeof entry.classification === 'string' ? entry.classification : undefined,
      data: entry.data && typeof entry.data === 'object' ? entry.data : {},
      subcollections:
        entry.subcollections && typeof entry.subcollections === 'object'
          ? entry.subcollections
          : undefined,
    }));
}

function collectMediaRefs(value, keyPath, knownMediaIds, hits, danglingRefs, lastKey = '') {
  if (typeof value === 'string') {
    let matchedMediaPrefix = false;
    MEDIA_REF_GLOBAL_RE.lastIndex = 0;
    let m;
    while ((m = MEDIA_REF_GLOBAL_RE.exec(value)) !== null) {
      matchedMediaPrefix = true;
      const mediaId = m[1];
      if (knownMediaIds.has(mediaId)) {
        hits.push({ mediaId, fieldPath: keyPath, matchKind: 'media_uri' });
      } else {
        danglingRefs.push({ mediaId, fieldPath: keyPath });
      }
    }
    if (!matchedMediaPrefix) {
      const trimmed = value.trim();
      const lowerKey = lastKey.toLowerCase();
      if (
        trimmed &&
        !trimmed.startsWith('data:') &&
        BARE_ID_HINT_KEYS.has(lowerKey) &&
        knownMediaIds.has(trimmed)
      ) {
        hits.push({ mediaId: trimmed, fieldPath: keyPath, matchKind: 'bare_id' });
      }
    }
    return;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      collectMediaRefs(
        value[i],
        `${keyPath}[${i}]`,
        knownMediaIds,
        hits,
        danglingRefs,
        lastKey
      );
    }
    return;
  }

  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const nextPath = keyPath ? `${keyPath}.${k}` : k;
      collectMediaRefs(v, nextPath, knownMediaIds, hits, danglingRefs, k);
    }
  }
}

function classifyReferenceSource(collectionName, docId, docData, fieldPath) {
  if (collectionName.includes('/') || CONFIDENTIAL_COLLECTIONS.has(collectionName)) {
    return { tier: 'confidential', reason: `Referenced in confidential collection "${collectionName}"` };
  }

  if (collectionName === 'listings') {
    const isDeleted = docData.isDeleted === true;
    const isActive = docData.status === 'active';
    const isApproved = docData.moderationStatus === 'approved';
    if (!isDeleted && isActive && isApproved) {
      const lowerField = fieldPath.toLowerCase();
      const proposedPurpose =
        lowerField.startsWith('documents') || lowerField.includes('.documents')
          ? 'listing_doc_public'
          : 'listing_public';
      return {
        tier: 'public',
        proposedPurpose,
        reason: `Referenced by approved active listing "${docId}" (${fieldPath})`,
      };
    }
    return {
      tier: 'unapproved',
      reason: `Referenced by non-public listing "${docId}" (status=${String(
        docData.status ?? 'missing'
      )}, moderationStatus=${String(docData.moderationStatus ?? 'missing')}, isDeleted=${String(
        isDeleted
      )})`,
    };
  }

  if (collectionName === 'siteConfig') {
    if (docId === 'main') {
      return {
        tier: 'public',
        proposedPurpose: 'banner_public',
        reason: `Referenced by public siteConfig/main (${fieldPath})`,
      };
    }
    if (docId === 'contactInfo' || docId === 'settings') {
      return {
        tier: 'public',
        proposedPurpose: 'catalogue_public',
        reason: `Referenced by public siteConfig/${docId} (${fieldPath})`,
      };
    }
    return {
      tier: 'confidential',
      reason: `Referenced by restricted siteConfig/${docId} (${fieldPath})`,
    };
  }

  if (collectionName === 'categories') {
    return {
      tier: 'public',
      proposedPurpose: 'catalogue_public',
      reason: `Referenced by public category "${docId}" (${fieldPath})`,
    };
  }

  if (collectionName === 'auctions') {
    const isDeleted = docData.isDeleted === true;
    const isPublicStatus =
      docData.status === 'upcoming' ||
      docData.status === 'live' ||
      docData.status === 'completed';
    if (!isDeleted && isPublicStatus) {
      return {
        tier: 'public',
        proposedPurpose: 'catalogue_public',
        reason: `Referenced by published auction "${docId}" (${fieldPath})`,
      };
    }
    return {
      tier: 'unapproved',
      reason: `Referenced by draft/deleted auction "${docId}" (status=${String(
        docData.status ?? 'missing'
      )}, isDeleted=${String(isDeleted)})`,
    };
  }

  if (collectionName === 'adCampaigns') {
    if (docData.status === 'active') {
      return {
        tier: 'public',
        proposedPurpose: 'catalogue_public',
        reason: `Referenced by active adCampaign "${docId}" (${fieldPath})`,
      };
    }
    return {
      tier: 'unapproved',
      reason: `Referenced by non-active adCampaign "${docId}" (status=${String(
        docData.status ?? 'missing'
      )})`,
    };
  }

  if (collectionName === 'publicSellers') {
    if (docData.status === 'verified') {
      return {
        tier: 'public',
        proposedPurpose: 'catalogue_public',
        reason: `Referenced by verified publicSellers/"${docId}" (${fieldPath})`,
      };
    }
    return {
      tier: 'unapproved',
      reason: `Referenced by unverified publicSellers/"${docId}" (status=${String(
        docData.status ?? 'missing'
      )})`,
    };
  }

  if (collectionName === 'subscriptionPlans') {
    return {
      tier: 'public',
      proposedPurpose: 'catalogue_public',
      reason: `Referenced by public subscriptionPlans/"${docId}" (${fieldPath})`,
    };
  }

  // Unknown collection defaults fail-closed to confidential
  return {
    tier: 'confidential',
    reason: `Referenced in unrecognized collection "${collectionName}" (fail-closed)`,
  };
}

function pickBestPublicPurpose(publicRefs) {
  const priority = ['banner_public', 'listing_public', 'listing_doc_public', 'catalogue_public'];
  const present = new Set(publicRefs.map((r) => r.proposedPurpose).filter(Boolean));
  for (const p of priority) {
    if (present.has(p)) return p;
  }
  return 'listing_public';
}

function isSensitiveFilename(name) {
  if (!name || typeof name !== 'string') return false;
  return SENSITIVE_FILENAME_RE.test(name);
}

export function auditBackupBundle(bundle) {
  if (!bundle || typeof bundle !== 'object' || !bundle.collections || typeof bundle.collections !== 'object') {
    throw new Error(
      'Invalid Firestore backup JSON: expected a top-level "collections" object exported by Admin Backup Service.'
    );
  }

  const metadata = bundle.metadata && typeof bundle.metadata === 'object' ? bundle.metadata : {};
  const collections = bundle.collections;
  const warnings = [];

  if (metadata.mode && metadata.mode !== 'full') {
    warnings.push(
      `Backup mode is "${metadata.mode}" (not "full"). Re-run on the Full Lossless Backup JSON so baseline/seed media documents are not missed.`
    );
  }
  if (metadata.sourceProjectId && metadata.sourceProjectId !== EXPECTED_PROJECT_ID) {
    warnings.push(
      `Backup sourceProjectId is "${metadata.sourceProjectId}" (expected "${EXPECTED_PROJECT_ID}").`
    );
  }
  if (metadata.sourceDatabaseId && metadata.sourceDatabaseId !== EXPECTED_DATABASE_ID) {
    warnings.push(
      `Backup sourceDatabaseId is "${metadata.sourceDatabaseId}" (expected "${EXPECTED_DATABASE_ID}").`
    );
  }

  // ---------- 1. Super Admin UID Gate ----------
  const adminEntries = normalizeEntries(collections.admins);
  const userEntries = normalizeEntries(collections.users);
  const userMap = new Map(userEntries.map((u) => [u.id, u.data]));
  const adminMap = new Map(adminEntries.map((a) => [a.id, a.data]));

  const uidRelMap = new Map();
  if (Array.isArray(bundle.uidRelationships)) {
    for (const rel of bundle.uidRelationships) {
      if (rel && typeof rel === 'object' && rel.uid) {
        uidRelMap.set(String(rel.uid), rel);
      }
    }
  }

  const adminRecords = adminEntries.map((entry) => {
    const data = entry.data;
    const role = String(data.role || '').trim();
    const uidField = String(data.uid || '').trim();
    const uidMatchesDocId = Boolean(entry.id && uidField === entry.id);
    const hasUserProfile = userMap.has(entry.id);
    const userProfileRole = hasUserProfile ? String(userMap.get(entry.id)?.role || '') : null;
    const rel = uidRelMap.get(entry.id);
    return {
      docId: entry.id,
      uid: uidField || null,
      uidMatchesDocId,
      role,
      email: String(data.email || rel?.email || '').trim() || null,
      permissionsCount: Array.isArray(data.permissions) ? data.permissions.length : 0,
      hasUserProfile,
      userProfileRole,
      validSuperAdmin: role === 'admin' && uidMatchesDocId,
    };
  });

  const validSuperAdmins = adminRecords.filter((a) => a.validSuperAdmin);
  const mismatchedAdminIds = adminRecords.filter((a) => !a.uidMatchesDocId);
  const orphanStaffProfiles = userEntries
    .filter((u) => STAFF_ROLES.has(String(u.data.role || '')) && !adminMap.has(u.id))
    .map((u) => ({
      uid: u.id,
      role: String(u.data.role || ''),
      displayName: String(u.data.displayName || '').trim() || null,
    }));

  const adminGate = {
    passed: validSuperAdmins.length > 0,
    totalAdminCollectionDocs: adminRecords.length,
    validSuperAdminCount: validSuperAdmins.length,
    validSuperAdmins: validSuperAdmins.map((a) => ({
      uid: a.docId,
      email: a.email,
      permissionsCount: a.permissionsCount,
      hasUserProfile: a.hasUserProfile,
    })),
    staffDocs: adminRecords.filter((a) => a.role !== 'admin'),
    mismatchedAdminIds,
    orphanStaffProfiles,
    blockerMessage:
      validSuperAdmins.length === 0
        ? 'BLOCKER — DO NOT DEPLOY: Zero valid /admins/{uid} documents with role == "admin" and matching uid field were found. Create /admins/<SUPER_ADMIN_UID> in Firebase Console before deploying UID-only rules.'
        : null,
  };

  if (mismatchedAdminIds.length > 0) {
    warnings.push(
      `${mismatchedAdminIds.length} /admins document(s) have a "uid" field that does not match their document ID.`
    );
  }
  if (orphanStaffProfiles.length > 0) {
    warnings.push(
      `${orphanStaffProfiles.length} /users document(s) have a staff role without a matching /admins/{uid} record; they will be treated as standard buyers until granted in /admins/{uid}.`
    );
  }

  // ---------- 2. Legacy Media Reference Indexing ----------
  const mediaEntries = normalizeEntries(collections.media);
  const knownMediaIds = new Set(mediaEntries.map((m) => m.id).filter(Boolean));
  const refsByMediaId = new Map();
  for (const id of knownMediaIds) {
    refsByMediaId.set(id, []);
  }
  const danglingRefs = [];

  for (const [colName, rawEntries] of Object.entries(collections)) {
    if (colName === 'media') continue;
    const entries = normalizeEntries(rawEntries);
    for (const entry of entries) {
      const hits = [];
      collectMediaRefs(entry.data, '', knownMediaIds, hits, danglingRefs, '');
      for (const hit of hits) {
        const refInfo = classifyReferenceSource(colName, entry.id, entry.data, hit.fieldPath);
        refsByMediaId.get(hit.mediaId)?.push({
          collection: colName,
          docId: entry.id,
          fieldPath: hit.fieldPath,
          matchKind: hit.matchKind,
          ...refInfo,
        });
      }

      if (entry.subcollections) {
        for (const [subName, rawSubEntries] of Object.entries(entry.subcollections)) {
          const subColPath = `${colName}/${entry.id}/${subName}`;
          const subEntries = normalizeEntries(rawSubEntries);
          for (const sub of subEntries) {
            const subHits = [];
            collectMediaRefs(sub.data, '', knownMediaIds, subHits, danglingRefs, '');
            for (const hit of subHits) {
              refsByMediaId.get(hit.mediaId)?.push({
                collection: `${colName}/*/${subName}`,
                docId: `${entry.id}/${sub.id}`,
                fieldPath: hit.fieldPath,
                matchKind: hit.matchKind,
                tier: 'confidential',
                reason: `Referenced in private subcollection "${subColPath}/${sub.id}"`,
              });
            }
          }
        }
      }
    }
  }

  // ---------- 3. Fail-Closed Classification ----------
  const buckets = {
    ANOMALY_PUBLIC_CONFIDENTIAL_LOCK: [],
    ALREADY_PUBLIC: [],
    ALREADY_PRIVATE: [],
    CONFLICT_LOCK_PRIVATE: [],
    CONFIDENTIAL_LOCK_PRIVATE: [],
    DRAFT_OR_UNAPPROVED_DEFAULT_PRIVATE: [],
    DISALLOWED_MIME_DEFAULT_PRIVATE: [],
    UNREFERENCED_DEFAULT_PRIVATE: [],
    CANDIDATE_PUBLIC_BACKFILL: [],
  };

  for (const entry of mediaEntries) {
    const data = entry.data;
    const id = entry.id || String(data.id || '');
    const name = String(data.name || '').trim();
    const mimeType = String(data.mimeType || '').trim().toLowerCase();
    const ownerUid = String(data.ownerUid || '').trim() || null;
    const createdAt = String(data.createdAt || '').trim() || null;
    const rawVisibility = data.visibility;
    const rawPurpose = data.purpose;
    const visibility = typeof rawVisibility === 'string' ? rawVisibility.trim() : null;
    const purpose = typeof rawPurpose === 'string' ? rawPurpose.trim() : null;
    const sizeBytes =
      typeof data.sizeBytes === 'number' && Number.isFinite(data.sizeBytes)
        ? data.sizeBytes
        : typeof data.dataUrl === 'string'
        ? data.dataUrl.length
        : null;

    const refs = refsByMediaId.get(id) || [];
    const publicRefs = refs.filter((r) => r.tier === 'public');
    const confidentialRefs = refs.filter((r) => r.tier === 'confidential');
    const unapprovedRefs = refs.filter((r) => r.tier === 'unapproved');
    const hasPrivatePurpose = Boolean(purpose && PRIVATE_MEDIA_PURPOSES.has(purpose));
    const sensitiveName = isSensitiveFilename(name);
    const allowedMime = SAFE_PUBLIC_MIME_TYPES.has(mimeType);

    const record = {
      id,
      ownerUid,
      name: name || '(unnamed)',
      mimeType: mimeType || '(unknown)',
      sizeBytes,
      createdAt,
      currentVisibility: visibility,
      currentPurpose: purpose,
      referenceSummary: refs.map((r) => ({
        tier: r.tier,
        source: `${r.collection}/${r.docId}`,
        fieldPath: r.fieldPath,
      })),
      sensitiveFilenameFlag: sensitiveName,
      allowedPublicMime: allowedMime,
    };

    // Case A: Already marked visibility === 'public'
    if (visibility === 'public') {
      if (hasPrivatePurpose || confidentialRefs.length > 0 || sensitiveName) {
        const reasons = [];
        if (hasPrivatePurpose) reasons.push(`purpose is "${purpose}"`);
        if (confidentialRefs.length > 0)
          reasons.push(`referenced by ${confidentialRefs.length} confidential record(s)`);
        if (sensitiveName) reasons.push('filename matches sensitive/KYC keyword');
        buckets.ANOMALY_PUBLIC_CONFIDENTIAL_LOCK.push({
          ...record,
          bucket: 'ANOMALY_PUBLIC_CONFIDENTIAL_LOCK',
          action: 'URGENT_REMEDIATION_SET_PRIVATE',
          reason: `Currently visibility="public" but ${reasons.join('; ')}.`,
          recommendedPatch: { visibility: 'private', purpose: purpose || 'general_private' },
          requiresManualApproval: true,
        });
      } else {
        buckets.ALREADY_PUBLIC.push({
          ...record,
          bucket: 'ALREADY_PUBLIC',
          action: 'NO_CHANGE',
          reason: 'Explicitly marked visibility="public" with no confidential signals.',
        });
      }
      continue;
    }

    // Case B: Already marked visibility === 'private'
    if (visibility === 'private') {
      buckets.ALREADY_PRIVATE.push({
        ...record,
        bucket: 'ALREADY_PRIVATE',
        action: 'NO_CHANGE',
        reason: 'Explicitly marked visibility="private".',
      });
      continue;
    }

    // Case C: Unexpected non-empty visibility value -> fail-closed
    if (visibility !== null && visibility !== '') {
      buckets.CONFIDENTIAL_LOCK_PRIVATE.push({
        ...record,
        bucket: 'CONFIDENTIAL_LOCK_PRIVATE',
        action: 'KEEP_PRIVATE',
        reason: `Unrecognized visibility value "${visibility}" (fail-closed; treated as private).`,
      });
      continue;
    }

    // Case D: Legacy document (missing visibility)
    if (hasPrivatePurpose) {
      buckets.CONFIDENTIAL_LOCK_PRIVATE.push({
        ...record,
        bucket: 'CONFIDENTIAL_LOCK_PRIVATE',
        action: 'KEEP_PRIVATE',
        reason: `Legacy media carries private purpose "${purpose}".`,
      });
      continue;
    }

    if (confidentialRefs.length > 0 && publicRefs.length > 0) {
      buckets.CONFLICT_LOCK_PRIVATE.push({
        ...record,
        bucket: 'CONFLICT_LOCK_PRIVATE',
        action: 'KEEP_PRIVATE_MANUAL_INVESTIGATION',
        reason: `Referenced by BOTH ${publicRefs.length} public source(s) and ${confidentialRefs.length} confidential record(s); locked private to prevent leakage.`,
      });
      continue;
    }

    if (confidentialRefs.length > 0) {
      buckets.CONFIDENTIAL_LOCK_PRIVATE.push({
        ...record,
        bucket: 'CONFIDENTIAL_LOCK_PRIVATE',
        action: 'KEEP_PRIVATE',
        reason: `Referenced by ${confidentialRefs.length} confidential record(s) (e.g., ${confidentialRefs[0].collection}/${confidentialRefs[0].docId}).`,
      });
      continue;
    }

    if (sensitiveName) {
      buckets.CONFIDENTIAL_LOCK_PRIVATE.push({
        ...record,
        bucket: 'CONFIDENTIAL_LOCK_PRIVATE',
        action: 'KEEP_PRIVATE',
        reason: 'Filename matches a sensitive/KYC keyword (fail-closed even if referenced on a listing).',
      });
      continue;
    }

    if (publicRefs.length > 0) {
      if (!allowedMime) {
        buckets.DISALLOWED_MIME_DEFAULT_PRIVATE.push({
          ...record,
          bucket: 'DISALLOWED_MIME_DEFAULT_PRIVATE',
          action: 'KEEP_PRIVATE',
          reason: `MIME type "${mimeType || 'unknown'}" is outside the safe public allowlist (JPEG/PNG/WebP/GIF/PDF).`,
        });
        continue;
      }

      const proposedPurpose =
        purpose && PUBLIC_MEDIA_PURPOSES.has(purpose)
          ? purpose
          : pickBestPublicPurpose(publicRefs);

      const reviewNotes = [];
      if (unapprovedRefs.length > 0) {
        reviewNotes.push(
          `Also referenced by ${unapprovedRefs.length} draft/unapproved record(s) — confirm visually before approving.`
        );
      }
      if (mimeType === 'application/pdf') {
        reviewNotes.push('PDF document — confirm it is a public datasheet/brochure and not KYC/invoice.');
      }

      buckets.CANDIDATE_PUBLIC_BACKFILL.push({
        ...record,
        bucket: 'CANDIDATE_PUBLIC_BACKFILL',
        action: 'DRY_RUN_ONLY',
        requiresManualApproval: true,
        reason: `Referenced strictly by ${publicRefs.length} approved public source(s) with safe MIME type and no confidential flags.`,
        proposedPatch: {
          visibility: 'public',
          purpose: proposedPurpose,
        },
        reviewNotes,
      });
      continue;
    }

    if (unapprovedRefs.length > 0) {
      buckets.DRAFT_OR_UNAPPROVED_DEFAULT_PRIVATE.push({
        ...record,
        bucket: 'DRAFT_OR_UNAPPROVED_DEFAULT_PRIVATE',
        action: 'KEEP_PRIVATE',
        reason: `Referenced only by ${unapprovedRefs.length} draft, pending, rejected, or deleted record(s).`,
      });
      continue;
    }

    buckets.UNREFERENCED_DEFAULT_PRIVATE.push({
      ...record,
      bucket: 'UNREFERENCED_DEFAULT_PRIVATE',
      action: 'KEEP_PRIVATE',
      reason: 'Not referenced by any document in this backup; remains private by default.',
    });
  }

  const counts = Object.fromEntries(Object.entries(buckets).map(([k, v]) => [k, v.length]));
  const totalMedia = mediaEntries.length;
  const totalLegacyMissingVisibility =
    counts.CONFLICT_LOCK_PRIVATE +
    counts.CONFIDENTIAL_LOCK_PRIVATE +
    counts.DRAFT_OR_UNAPPROVED_DEFAULT_PRIVATE +
    counts.DISALLOWED_MIME_DEFAULT_PRIVATE +
    counts.UNREFERENCED_DEFAULT_PRIVATE +
    counts.CANDIDATE_PUBLIC_BACKFILL;

  if (counts.ANOMALY_PUBLIC_CONFIDENTIAL_LOCK > 0) {
    warnings.push(
      `URGENT: ${counts.ANOMALY_PUBLIC_CONFIDENTIAL_LOCK} media doc(s) are currently marked visibility="public" despite confidential signals. Review immediately before deploying.`
    );
  }

  const dryRunPlan = buckets.CANDIDATE_PUBLIC_BACKFILL.map((item) => ({
    documentPath: `media/${item.id}`,
    ownerUid: item.ownerUid,
    name: item.name,
    mimeType: item.mimeType,
    additiveFields: item.proposedPatch,
    status: 'DRY_RUN_ONLY',
    requiresManualApproval: true,
    sources: item.referenceSummary.map((r) => `${r.source} (${r.fieldPath})`),
    reviewNotes: item.reviewNotes,
  }));

  return {
    generatedAt: new Date().toISOString(),
    mode: 'READ_ONLY_DRY_RUN',
    backupMetadata: {
      exportedAt: metadata.exportedAt || null,
      mode: metadata.mode || null,
      sourceProjectId: metadata.sourceProjectId || null,
      sourceDatabaseId: metadata.sourceDatabaseId || null,
      exportedByUid: metadata.exportedByUid || null,
      totalDocumentsExported: metadata.totalDocumentsExported ?? null,
    },
    warnings,
    adminGate,
    mediaSummary: {
      totalMedia,
      totalLegacyMissingVisibility,
      danglingMediaReferenceCount: danglingRefs.length,
      counts,
    },
    buckets,
    dryRunPlan,
    danglingReferences: danglingRefs.slice(0, 200),
  };
}

function escapeMd(val) {
  return String(val ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

export function formatAuditMarkdown(report) {
  const lines = [
    '# Legacy Media Visibility Audit & Dry-Run Migration Report',
    '',
    `- **Generated At**: ${report.generatedAt}`,
    `- **Execution Mode**: \`${report.mode}\` (no database or file writes performed)`,
    `- **Backup Project**: \`${report.backupMetadata.sourceProjectId || 'unknown'}\``,
    `- **Backup Database**: \`${report.backupMetadata.sourceDatabaseId || 'unknown'}\``,
    `- **Backup Mode**: \`${report.backupMetadata.mode || 'unknown'}\``,
    `- **Backup Exported At**: ${report.backupMetadata.exportedAt || 'unknown'}`,
    '',
  ];

  if (report.warnings.length > 0) {
    lines.push('## Warnings', '');
    for (const w of report.warnings) {
      lines.push(`- ${w}`);
    }
    lines.push('');
  }

  lines.push('## 1. Super Admin UID Gate', '');
  lines.push(`- **Status**: **${report.adminGate.passed ? 'PASS' : 'BLOCKER — DO NOT DEPLOY'}**`);
  lines.push(`- **Total \`/admins\` documents**: ${report.adminGate.totalAdminCollectionDocs}`);
  lines.push(`- **Valid Super Admins (\`role == "admin"\` & matching \`uid\`)**: ${report.adminGate.validSuperAdminCount}`);
  if (report.adminGate.blockerMessage) {
    lines.push(`- **Action Required**: ${report.adminGate.blockerMessage}`);
  }
  lines.push('');

  if (report.adminGate.validSuperAdmins.length > 0) {
    lines.push('| Super Admin UID | Email | Permissions | Has `/users/{uid}` |');
    lines.push('|---|---|---:|---|');
    for (const a of report.adminGate.validSuperAdmins) {
      lines.push(
        `| \`${escapeMd(a.uid)}\` | ${escapeMd(a.email || '—')} | ${a.permissionsCount} | ${
          a.hasUserProfile ? 'Yes' : 'No'
        } |`
      );
    }
    lines.push('');
  }

  lines.push('## 2. Media Classification Summary (Fail-Closed)', '');
  lines.push(`- **Total \`/media\` documents**: ${report.mediaSummary.totalMedia}`);
  lines.push(
    `- **Legacy documents missing \`visibility\`**: ${report.mediaSummary.totalLegacyMissingVisibility}`
  );
  lines.push(
    `- **Dangling \`media://\` references**: ${report.mediaSummary.danglingMediaReferenceCount}`
  );
  lines.push('');
  lines.push('| Classification Bucket | Count | Default Disposition |');
  lines.push('|---|---:|---|');
  const descriptions = {
    ANOMALY_PUBLIC_CONFIDENTIAL_LOCK: 'Urgent — flip to `private` manually',
    ALREADY_PUBLIC: 'No change required',
    ALREADY_PRIVATE: 'No change required',
    CONFLICT_LOCK_PRIVATE: 'Keep private (dual public + confidential reference)',
    CONFIDENTIAL_LOCK_PRIVATE: 'Keep private (KYC / confidential / sensitive name)',
    DRAFT_OR_UNAPPROVED_DEFAULT_PRIVATE: 'Keep private (draft / pending / deleted only)',
    DISALLOWED_MIME_DEFAULT_PRIVATE: 'Keep private (MIME outside allowlist)',
    UNREFERENCED_DEFAULT_PRIVATE: 'Keep private (unreferenced)',
    CANDIDATE_PUBLIC_BACKFILL: 'Dry-run candidate — requires manual approval',
  };
  for (const [bucket, desc] of Object.entries(descriptions)) {
    lines.push(`| \`${bucket}\` | ${report.mediaSummary.counts[bucket] || 0} | ${desc} |`);
  }
  lines.push('');

  if (report.buckets.ANOMALY_PUBLIC_CONFIDENTIAL_LOCK.length > 0) {
    lines.push('## 3. Urgent Anomalies (Currently Public With Confidential Signals)', '');
    lines.push('| Media ID | Name | MIME | Owner UID | Reason |');
    lines.push('|---|---|---|---|---|');
    for (const item of report.buckets.ANOMALY_PUBLIC_CONFIDENTIAL_LOCK) {
      lines.push(
        `| \`${escapeMd(item.id)}\` | ${escapeMd(item.name)} | \`${escapeMd(
          item.mimeType
        )}\` | \`${escapeMd(item.ownerUid || '—')}\` | ${escapeMd(item.reason)} |`
      );
    }
    lines.push('');
  }

  lines.push('## 4. Dry-Run Public Backfill Candidates (Requires Manual Approval)', '');
  if (report.dryRunPlan.length === 0) {
    lines.push(
      'No legacy media documents require public backfill. All existing media either already has `visibility` set or remains safely private by default.'
    );
    lines.push('');
  } else {
    lines.push(
      '| Document Path | File Name | MIME | Proposed `visibility` | Proposed `purpose` | Sources | Notes |'
    );
    lines.push('|---|---|---|---|---|---|---|');
    for (const item of report.dryRunPlan) {
      lines.push(
        `| \`${escapeMd(item.documentPath)}\` | ${escapeMd(item.name)} | \`${escapeMd(
          item.mimeType
        )}\` | \`${item.additiveFields.visibility}\` | \`${
          item.additiveFields.purpose
        }\` | ${escapeMd(item.sources.join(', '))} | ${escapeMd(
          item.reviewNotes.join(' ') || '—'
        )} |`
      );
    }
    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}

function parseCliArgs(argv) {
  const args = { input: '', outMd: '', outJson: '' };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--input' && argv[i + 1]) args.input = argv[++i];
    else if (token === '--out-md' && argv[i + 1]) args.outMd = argv[++i];
    else if (token === '--out-json' && argv[i + 1]) args.outJson = argv[++i];
    else if (token === '--help' || token === '-h') args.help = true;
  }
  return args;
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help || !args.input) {
    console.log(
      'Usage: node scripts/audit-legacy-media.mjs --input <full-backup.json> [--out-md report.md] [--out-json dry-run.json]'
    );
    process.exit(args.help ? 0 : 1);
  }

  const inputPath = path.resolve(args.input);
  const raw = fs.readFileSync(inputPath, 'utf8');
  const parsed = JSON.parse(raw);
  const report = auditBackupBundle(parsed);

  if (args.outJson) {
    fs.writeFileSync(path.resolve(args.outJson), JSON.stringify(report, null, 2), 'utf8');
  }
  if (args.outMd) {
    fs.writeFileSync(path.resolve(args.outMd), formatAuditMarkdown(report), 'utf8');
  }

  console.log(formatAuditMarkdown(report));
  if (!report.adminGate.passed || report.mediaSummary.counts.ANOMALY_PUBLIC_CONFIDENTIAL_LOCK > 0) {
    process.exitCode = 2;
  }
}
