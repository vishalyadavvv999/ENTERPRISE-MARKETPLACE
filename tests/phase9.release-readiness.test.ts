import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import writeXlsxFile from 'write-excel-file/node';
import readXlsxFile from 'read-excel-file/node';

import {
  LEGACY_XLS_ERROR_MESSAGE,
  matrixToCsv,
  matrixToSafeObjects,
  parseCsvToMatrix,
  sanitizeSheetName,
} from '../src/utils/csvUtils.ts';
import { sanitizeSpreadsheetCell } from '../src/utils/adminReportUtils.ts';
import { buildSanitizedSheetRows } from '../src/utils/spreadsheetUtils.ts';
import { parseAuctionCatalogueDocument } from '../server/services/catalogueParser.ts';
import { auditBackupBundle, formatAuditMarkdown } from '../scripts/audit-legacy-media.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('xlsx dependency is fully removed and zero-vuln replacements are configured', () => {
  const pkg = JSON.parse(readText('package.json')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  assert.equal(pkg.dependencies?.xlsx, undefined, 'xlsx must be removed from dependencies');
  assert.equal(pkg.devDependencies?.xlsx, undefined, 'xlsx must not be in devDependencies');
  assert.ok(pkg.dependencies?.['read-excel-file'], 'read-excel-file must be installed');
  assert.ok(pkg.dependencies?.['write-excel-file'], 'write-excel-file must be installed');

  const filesToCheck = [
    'src/components/admin/AdminUsersSection.tsx',
    'src/components/admin/AdminWebsiteSettingsSection.tsx',
    'src/components/seller/BulkUploadTool.tsx',
    'server/services/catalogueParser.ts',
    'server/routes/catalogueRoutes.ts',
  ];
  for (const rel of filesToCheck) {
    const src = readText(rel);
    assert.equal(/\bfrom\s+['"]xlsx['"]/.test(src), false, `Found static xlsx import in ${rel}`);
    assert.equal(/\bimport\(\s*['"]xlsx['"]\s*\)/.test(src), false, `Found dynamic xlsx import in ${rel}`);
  }
});

test('CSV parser, serializer, safe object mapper, and sheet-name sanitizer behave safely', () => {
  const bomCsv = '\uFEFFTitle,City,Note\r\n"CNC Lathe, 250mm",Pune,"Said ""ready""\nfor pickup"\r\n\r\n';
  const matrix = parseCsvToMatrix(bomCsv);
  assert.equal(matrix[0][0], 'Title');
  assert.equal(matrix[1][0], 'CNC Lathe, 250mm');
  assert.equal(matrix[1][2], 'Said "ready"\nfor pickup');

  const roundTripCsv = matrixToCsv([
    ['Name', 'Date'],
    ['', '   '],
    ['Lot A, 1', new Date('2026-12-17T00:00:00.000Z')],
  ]);
  assert.equal(roundTripCsv, 'Name,Date\n"Lot A, 1",2026-12-17');

  // Prototype pollution guard
  const objs = matrixToSafeObjects([
    ['__proto__', 'constructor', 'prototype', 'Title'],
    ['{"polluted":true}', 'bad', 'bad', 'Safe Product'],
  ]);
  assert.equal(objs.length, 1);
  assert.equal(objs[0].Title, 'Safe Product');
  assert.equal(Object.prototype.hasOwnProperty.call(objs[0], '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(objs[0], 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(objs[0], 'prototype'), false);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);

  // Sheet name sanitization + 31-char limit + dedup
  const used = new Set<string>();
  const n1 = sanitizeSheetName('Sales: 2026/Q4 [All*Approved?Lots]', used, 1);
  const n2 = sanitizeSheetName('Sales: 2026/Q4 [All*Approved?Lots]', used, 2);
  assert.ok(n1.length <= 31);
  assert.ok(n2.length <= 31);
  assert.equal(/[:\\/?*[\]]/.test(n1), false);
  assert.notEqual(n1.toLowerCase(), n2.toLowerCase());
});

test('Formula-injection neutralization applies to Excel sheet rows while preserving numbers', () => {
  assert.equal(sanitizeSpreadsheetCell('=CMD|calc'), "'=CMD|calc");
  assert.equal(sanitizeSpreadsheetCell('+1+1'), "'+1+1");
  assert.equal(sanitizeSpreadsheetCell('-2+3'), "'-2+3");
  assert.equal(sanitizeSpreadsheetCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(sanitizeSpreadsheetCell('\t=1'), "'\t=1");
  assert.equal(sanitizeSpreadsheetCell(-42), -42);

  const sheetRows = buildSanitizedSheetRows(
    ['Company', 'Price'],
    [{ Company: '=HYPERLINK("http://evil")', Price: 125000 }]
  );
  assert.equal(sheetRows.length, 2);
  assert.deepEqual(sheetRows[1][0], { value: '\'=HYPERLINK("http://evil")', type: String });
  assert.deepEqual(sheetRows[1][1], { value: 125000, type: Number });

  // Empty rows still preserve header row
  const emptyRows = buildSanitizedSheetRows(['ID', 'Name'], []);
  assert.equal(emptyRows.length, 1);
});

test('XLSX write/read round-trip, catalogueParser CSV/XLSX support, and legacy .xls rejection', async () => {
  const buf = await writeXlsxFile([
    {
      sheet: 'Lots',
      data: [
        [
          { value: 'Lot No', type: String },
          { value: 'Material Description', type: String },
          { value: 'Quantity', type: String },
          { value: 'Unit', type: String },
          { value: 'HSN Code', type: String },
        ],
        [
          { value: 'L-01', type: String },
          { value: 'Bright Copper Millberry Wire Scrap', type: String },
          { value: 5, type: Number },
          { value: 'MT', type: String },
          { value: '74040012', type: String },
        ],
      ],
    },
  ]).toBuffer();

  const sheets = await readXlsxFile(buf);
  assert.equal(sheets.length, 1);
  assert.equal(sheets[0].sheet, 'Lots');
  assert.equal(sheets[0].data[1][0], 'L-01');
  assert.equal(sheets[0].data[1][2], 5);

  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const parsedXlsx = await parseAuctionCatalogueDocument({
      buffer: buf,
      fileName: 'copper-lots.xlsx',
      ext: '.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    assert.equal(parsedXlsx.extractionMethod, 'structured-parser');
    assert.equal(parsedXlsx.lots.length, 1);
    assert.equal(parsedXlsx.lots[0].lotNumber, 'L-01');
    assert.equal(parsedXlsx.lots[0].quantity, 5);

    const csvBuf = Buffer.from(
      'Lot No,Material Description,Quantity,Unit,HSN Code\nL-02,CNC Turning Machine,1,Unit,8458\n',
      'utf8'
    );
    const parsedCsv = await parseAuctionCatalogueDocument({
      buffer: csvBuf,
      fileName: 'machinery.csv',
      ext: '.csv',
      mimeType: 'text/csv',
    });
    assert.equal(parsedCsv.lots.length, 1);
    assert.equal(parsedCsv.lots[0].lotNumber, 'L-02');

    await assert.rejects(
      () =>
        parseAuctionCatalogueDocument({
          buffer: Buffer.from('legacy'),
          fileName: 'old.xls',
          ext: '.xls',
          mimeType: 'application/vnd.ms-excel',
        }),
      (err: unknown) => err instanceof Error && err.message === LEGACY_XLS_ERROR_MESSAGE
    );
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test('Strictly UID-based Super Admin RBAC — zero automatic email-based escalation across rules, server, and client', () => {
  const forbiddenPatterns = [
    /\bisBootstrappedAdmin\b/,
    /\bisBootstrappedAdminFbUser\b/,
    /\bBOOTSTRAPPED_ADMIN_EMAIL\b/,
    /\bBOOTSTRAPPED_FIREBASE_ADMIN_EMAIL\b/,
    /\brefreshBootstrapAdminClaimsIfNeeded\b/,
    /token\.email\s*==\s*['"]globaleauction47@gmail\.com['"]/,
  ];

  const authFiles = [
    'firestore.phase2.rules',
    'server/middleware/firebaseJwt.ts',
    'server/routes/authRoutes.ts',
    'src/services/firestoreCore.ts',
    'src/services/authService.ts',
    'src/services/adminService.ts',
    'src/services/enterpriseService.ts',
    'src/services/auctionService.ts',
    'src/services/listingService.ts',
    'src/services/ecosystemService.ts',
    'src/services/monetizationService.ts',
  ];

  for (const rel of authFiles) {
    const src = readText(rel);
    for (const re of forbiddenPatterns) {
      assert.equal(re.test(src), false, `Email-based escalation pattern ${re} found in ${rel}`);
    }
  }

  const loginPage = readText('src/pages/auth/LoginPage.tsx');
  assert.equal(
    loginPage.includes('globaleauction47@gmail.com'),
    false,
    'LoginPage should not publicly advertise the Super Admin email address'
  );

  const rules = readText('firestore.phase2.rules');
  assert.match(rules, /match \/media\/\{mediaId\}[\s\S]*?allow update:\s*if false;/);
  assert.match(rules, /existing\(\)\.get\('visibility',\s*'private'\)\s*==\s*'public'/);
});

test('Legacy media audit script is strictly offline/read-only and enforces fail-closed classification', () => {
  const scriptSrc = readText('scripts/audit-legacy-media.mjs');
  for (const forbidden of [
    /from\s+['"]firebase/,
    /from\s+['"](?:node:)?https?['"]/,
    /\bfetch\s*\(/,
    /\bXMLHttpRequest\b/,
  ]) {
    assert.equal(forbidden.test(scriptSrc), false, `Audit script must not contain ${forbidden}`);
  }

  const SECRET_SENTINEL = 'SUPER_SECRET_BASE64_KYC_PAYLOAD_DO_NOT_LEAK_9911';
  const syntheticBundle = {
    metadata: {
      exportedAt: '2026-12-17T10:00:00.000Z',
      mode: 'genuine_only',
      sourceProjectId: 'formidable-signal-mr7h4',
      sourceDatabaseId: 'ai-studio-globaleauctionen-fd4161e6-5624-4369-96f6-ab4574e84139',
    },
    collections: {
      admins: [],
      users: [
        {
          id: 'orphan-staff-1',
          data: { uid: 'orphan-staff-1', displayName: 'Old Staff', role: 'manager' },
          subcollections: {
            private: [{ id: 'contact', data: { attachment: 'media://med-private-sub' } }],
          },
        },
      ],
      listings: [
        {
          id: 'lst-approved',
          data: {
            status: 'active',
            moderationStatus: 'approved',
            isDeleted: false,
            images: [
              'media://med-cand-img',
              'media://med-conflict',
              'media://med-gst-name',
              'media://med-svg',
            ],
            documents: [{ name: 'brochure.pdf', url: 'media://med-cand-doc' }],
          },
        },
        {
          id: 'lst-draft',
          data: {
            status: 'draft',
            moderationStatus: 'pending',
            isDeleted: false,
            images: ['media://med-draft-only'],
          },
        },
      ],
      siteConfig: [
        {
          id: 'main',
          data: { banners: [{ imageUrl: 'media://med-cand-banner' }] },
        },
      ],
      verifications: [
        {
          id: 'ver-1',
          data: {
            userId: 'u1',
            documents: ['media://med-kyc-only', 'media://med-conflict', 'media://med-anomaly'],
          },
        },
      ],
      media: [
        { id: 'med-anomaly', data: { id: 'med-anomaly', name: 'pan.jpg', mimeType: 'image/jpeg', visibility: 'public', dataUrl: `data:image/jpeg;base64,${SECRET_SENTINEL}` } },
        { id: 'med-already-pub', data: { id: 'med-already-pub', name: 'lathe.jpg', mimeType: 'image/jpeg', visibility: 'public', purpose: 'listing_public', dataUrl: 'data:image/jpeg;base64,AA==' } },
        { id: 'med-already-priv', data: { id: 'med-already-priv', name: 'id.pdf', mimeType: 'application/pdf', visibility: 'private', purpose: 'kyc_private', dataUrl: `data:application/pdf;base64,${SECRET_SENTINEL}` } },
        { id: 'med-conflict', data: { id: 'med-conflict', name: 'photo.jpg', mimeType: 'image/jpeg', dataUrl: `data:image/jpeg;base64,${SECRET_SENTINEL}` } },
        { id: 'med-kyc-only', data: { id: 'med-kyc-only', name: 'scan001.jpg', mimeType: 'image/jpeg', dataUrl: `data:image/jpeg;base64,${SECRET_SENTINEL}` } },
        { id: 'med-private-sub', data: { id: 'med-private-sub', name: 'file1.png', mimeType: 'image/png', dataUrl: `data:image/png;base64,${SECRET_SENTINEL}` } },
        { id: 'med-gst-name', data: { id: 'med-gst-name', name: 'company_gst_certificate.pdf', mimeType: 'application/pdf', dataUrl: `data:application/pdf;base64,${SECRET_SENTINEL}` } },
        { id: 'med-svg', data: { id: 'med-svg', name: 'diagram.svg', mimeType: 'image/svg+xml', dataUrl: 'data:image/svg+xml;base64,AA==' } },
        { id: 'med-draft-only', data: { id: 'med-draft-only', name: 'draft-pump.jpg', mimeType: 'image/jpeg', dataUrl: 'data:image/jpeg;base64,AA==' } },
        { id: 'med-orphan', data: { id: 'med-orphan', name: 'unknown.jpg', mimeType: 'image/jpeg', dataUrl: 'data:image/jpeg;base64,AA==' } },
        { id: 'med-cand-img', data: { id: 'med-cand-img', name: 'cnc-front.jpg', mimeType: 'image/jpeg', dataUrl: 'data:image/jpeg;base64,AA==' } },
        { id: 'med-cand-doc', data: { id: 'med-cand-doc', name: 'spec-sheet.pdf', mimeType: 'application/pdf', dataUrl: 'data:application/pdf;base64,AA==' } },
        { id: 'med-cand-banner', data: { id: 'med-cand-banner', name: 'hero-factory.webp', mimeType: 'image/webp', dataUrl: 'data:image/webp;base64,AA==' } },
      ],
    },
  };

  const report = auditBackupBundle(syntheticBundle);

  // Admin gate fails when /admins is empty
  assert.equal(report.adminGate.passed, false);
  assert.equal(report.adminGate.orphanStaffProfiles.length, 1);
  assert.ok(report.warnings.some((w: string) => w.includes('genuine_only')));

  // Exact bucket placement
  assert.equal(report.mediaSummary.counts.ANOMALY_PUBLIC_CONFIDENTIAL_LOCK, 1);
  assert.equal(report.mediaSummary.counts.ALREADY_PUBLIC, 1);
  assert.equal(report.mediaSummary.counts.ALREADY_PRIVATE, 1);
  assert.equal(report.mediaSummary.counts.CONFLICT_LOCK_PRIVATE, 1);
  assert.equal(report.mediaSummary.counts.CONFIDENTIAL_LOCK_PRIVATE, 3); // kyc-only, private-sub, gst-name
  assert.equal(report.mediaSummary.counts.DISALLOWED_MIME_DEFAULT_PRIVATE, 1);
  assert.equal(report.mediaSummary.counts.DRAFT_OR_UNAPPROVED_DEFAULT_PRIVATE, 1);
  assert.equal(report.mediaSummary.counts.UNREFERENCED_DEFAULT_PRIVATE, 1);
  assert.equal(report.mediaSummary.counts.CANDIDATE_PUBLIC_BACKFILL, 3);

  const planByPath = new Map(
    report.dryRunPlan.map((p: { documentPath: string; additiveFields: { visibility: string; purpose: string } }) => [
      p.documentPath,
      p.additiveFields,
    ])
  );
  assert.deepEqual(planByPath.get('media/med-cand-img'), { visibility: 'public', purpose: 'listing_public' });
  assert.deepEqual(planByPath.get('media/med-cand-doc'), { visibility: 'public', purpose: 'listing_doc_public' });
  assert.deepEqual(planByPath.get('media/med-cand-banner'), { visibility: 'public', purpose: 'banner_public' });
  assert.equal(planByPath.has('media/med-conflict'), false);
  assert.equal(planByPath.has('media/med-gst-name'), false);
  assert.equal(planByPath.has('media/med-svg'), false);
  assert.equal(planByPath.has('media/med-draft-only'), false);
  assert.equal(planByPath.has('media/med-orphan'), false);

  // Raw base64 dataUrl must never leak into JSON or Markdown output
  const md = formatAuditMarkdown(report);
  assert.equal(JSON.stringify(report).includes(SECRET_SENTINEL), false);
  assert.equal(md.includes(SECRET_SENTINEL), false);
  assert.ok(md.includes('BLOCKER'));

  // Admin gate passes when valid Super Admin UID exists
  const passingReport = auditBackupBundle({
    ...syntheticBundle,
    metadata: { ...syntheticBundle.metadata, mode: 'full' },
    collections: {
      ...syntheticBundle.collections,
      admins: [
        { id: 'uid-admin-1', data: { uid: 'uid-admin-1', role: 'admin', email: 'globaleauction47@gmail.com' } },
      ],
    },
  });
  assert.equal(passingReport.adminGate.passed, true);
  assert.equal(passingReport.adminGate.validSuperAdminCount, 1);
});
