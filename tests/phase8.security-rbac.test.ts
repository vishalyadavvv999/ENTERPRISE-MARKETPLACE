import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { INDUSTRIAL_CATEGORIES, MISCELLANEOUS_CATEGORY } from '../src/data/categories.ts';
import { ALLOWED_LISTING_FIELDS, sanitizeListingUpdatesForActor } from '../src/utils/listingUtils.ts';
import { QUOTATION_ALLOWED_FIELDS, buildCompliantQuotationUpdate } from '../src/utils/quotationUtils.ts';
import { PRODUCT_INQUIRY_ALLOWED_FIELDS } from '../src/utils/inquiryUtils.ts';
import { NOTIFICATION_ALLOWED_FIELDS } from '../src/utils/notificationUtils.ts';
import {
  DEFAULT_BRAND_TAGLINES,
  DEFAULT_MISSION_POINTS,
  DEFAULT_VISION_STATEMENT,
  EXTENDED_BRANDING_KEYS,
  LEGACY_SITE_CONFIG_KEYS,
} from '../src/utils/brandingUtils.ts';
import {
  STAFF_ROLES,
  getDashboardPath,
  hasPermission,
  isStaffRole,
} from '../src/utils/rbac.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function extractHasOnlyFields(rulesSource: string, fnName: string): string[] {
  const idx = rulesSource.indexOf(`function ${fnName}`);
  assert.ok(idx !== -1, `Expected helper ${fnName} in rules`);
  const slice = rulesSource.slice(idx, idx + 2800);
  const match = slice.match(/hasOnly\(\[([\s\S]*?)\]\)/);
  assert.ok(match, `Expected hasOnly([...]) inside ${fnName}`);
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

function walkFiles(dir: string, exts: Set<string>, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, exts, out);
    } else if (exts.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

test('Protected Firebase config and metadata remain unchanged', () => {
  const fbCfg = JSON.parse(readText('firebase-applet-config.json'));
  assert.equal(fbCfg.projectId, 'formidable-signal-mr7h4');
  assert.equal(
    fbCfg.firestoreDatabaseId,
    'ai-studio-globaleauctionen-fd4161e6-5624-4369-96f6-ab4574e84139'
  );
});

test('All 29 categories and exact miscellaneous category are preserved', () => {
  assert.equal(INDUSTRIAL_CATEGORIES.length, 29);
  const misc = INDUSTRIAL_CATEGORIES.find((c) => c.id === 'cat-miscellaneous-products');
  assert.ok(misc, 'cat-miscellaneous-products must exist');
  assert.equal(misc.slug, 'miscellaneous-products');
  assert.equal(misc.name, 'Other Products / Miscellaneous Products');
  assert.equal(MISCELLANEOUS_CATEGORY.id, 'cat-miscellaneous-products');
  const otherInd = INDUSTRIAL_CATEGORIES.find((c) => c.name === 'Other Industrial Products');
  assert.ok(otherInd, 'Other Industrial Products must remain preserved');
  assert.equal(new Set(INDUSTRIAL_CATEGORIES.map((c) => c.id)).size, 29);
  assert.equal(new Set(INDUSTRIAL_CATEGORIES.map((c) => c.slug)).size, 29);
});

test('Director-approved taglines, Vision, and Mission remain exact', () => {
  assert.equal(DEFAULT_BRAND_TAGLINES.hero, 'One Marketplace. Endless Business Opportunities.');
  assert.equal(DEFAULT_BRAND_TAGLINES.international, 'Connecting Buyers and Sellers Worldwide.');
  assert.equal(DEFAULT_BRAND_TAGLINES.marketplace, 'Where Businesses Meet Opportunities.');
  assert.equal(
    DEFAULT_BRAND_TAGLINES.registration,
    'Discover Products. Connect Businesses. Grow Globally.'
  );
  assert.equal(DEFAULT_BRAND_TAGLINES.footer, 'Your Gateway to a World of Trade.');
  assert.match(DEFAULT_VISION_STATEMENT, /^To develop a dynamic and inclusive global marketplace/);
  assert.equal(DEFAULT_MISSION_POINTS.length, 4);
});

test('RBAC dashboard routes and staff permission guards enforce least privilege', () => {
  assert.equal(getDashboardPath('buyer'), '/dashboard/buyer');
  assert.equal(getDashboardPath('seller'), '/dashboard/seller');
  assert.equal(getDashboardPath('both'), '/dashboard/both');
  for (const staffRole of STAFF_ROLES) {
    assert.equal(isStaffRole(staffRole), true);
    assert.equal(getDashboardPath(staffRole), '/dashboard/admin');
  }
  assert.equal(isStaffRole('buyer'), false);
  assert.equal(isStaffRole('seller'), false);
  assert.equal(isStaffRole('both'), false);

  const buyer = { id: 'b1', role: 'buyer' as const };
  const seller = { id: 's1', role: 'seller' as const };
  const both = { id: 'bs1', role: 'both' as const };
  const admin = { id: 'a1', role: 'admin' as const };
  assert.equal(hasPermission(buyer, 'moderate_listings'), false);
  assert.equal(hasPermission(seller, 'manage_users'), false);
  assert.equal(hasPermission(both, 'view_reports'), false);
  assert.equal(hasPermission(admin, 'manage_users'), true);
});

test('Client service field allowlists match candidate firestore.phase2.rules 100%', () => {
  const phase2 = readText('firestore.phase2.rules');
  const live = readText('firestore.rules');

  const ruleListing = new Set(extractHasOnlyFields(phase2, 'isValidListing'));
  for (const f of ALLOWED_LISTING_FIELDS) {
    assert.ok(ruleListing.has(f), `Listing field "${f}" missing in phase2 isValidListing`);
  }
  const liveListing = new Set(extractHasOnlyFields(live, 'isValidListing'));
  for (const f of ALLOWED_LISTING_FIELDS) {
    assert.ok(liveListing.has(f), `Listing field "${f}" missing in live isValidListing`);
  }

  const ruleQuotation = new Set(extractHasOnlyFields(phase2, 'isValidQuotation'));
  for (const f of QUOTATION_ALLOWED_FIELDS) {
    assert.ok(ruleQuotation.has(f), `Quotation field "${f}" missing in phase2 isValidQuotation`);
  }

  const ruleInquiry = new Set(extractHasOnlyFields(phase2, 'isValidProductInquiry'));
  for (const f of PRODUCT_INQUIRY_ALLOWED_FIELDS) {
    assert.ok(ruleInquiry.has(f), `Inquiry field "${f}" missing in phase2 isValidProductInquiry`);
  }

  const ruleNotif = new Set(extractHasOnlyFields(phase2, 'isValidNotification'));
  for (const f of NOTIFICATION_ALLOWED_FIELDS) {
    assert.ok(ruleNotif.has(f), `Notification field "${f}" missing in phase2 isValidNotification`);
  }

  const ruleSiteConfig = new Set(extractHasOnlyFields(phase2, 'isValidSiteConfigDoc'));
  for (const k of [...LEGACY_SITE_CONFIG_KEYS, ...EXTENDED_BRANDING_KEYS]) {
    assert.ok(ruleSiteConfig.has(k), `siteConfig/main key "${k}" missing in phase2 rules`);
  }

  // Verify live vs phase2 pre-deploy compatibility delta is explicitly present
  const liveInquiry = new Set(extractHasOnlyFields(live, 'isValidProductInquiry'));
  assert.equal(liveInquiry.has('updatedAt'), false, 'Live rules omit updatedAt on productInquiries');
  assert.equal(ruleInquiry.has('updatedAt'), true, 'Candidate rules allow updatedAt on productInquiries');

  const liveMedia = new Set(extractHasOnlyFields(live, 'isValidMedia'));
  const phase2Media = new Set(extractHasOnlyFields(phase2, 'isValidMedia'));
  assert.equal(liveMedia.has('visibility'), false);
  assert.equal(phase2Media.has('visibility'), true);
  assert.equal(phase2Media.has('purpose'), true);
});

test('Non-staff listing update sanitizer strips privileged fields and quotation update stays compliant', () => {
  const cleaned = sanitizeListingUpdatesForActor(
    {
      title: 'Updated Lathe',
      price: 0,
      moderationStatus: 'approved',
      moderationNote: 'Self-approved',
      featured: true,
      isSponsored: true,
      isHomepagePromoted: true,
    },
    false
  );
  assert.equal(cleaned.title, 'Updated Lathe');
  assert.equal(cleaned.price, 0);
  assert.equal('moderationStatus' in cleaned, false);
  assert.equal('moderationNote' in cleaned, false);
  assert.equal('featured' in cleaned, false);
  assert.equal('isSponsored' in cleaned, false);
  assert.equal('isHomepagePromoted' in cleaned, false);

  const qt = buildCompliantQuotationUpdate(
    {
      id: 'qt-1',
      listingId: 'lst-1',
      buyerId: 'buyer-1',
      sellerId: 'seller-1',
      status: 'requested',
      createdAt: '2026-01-01T00:00:00.000Z',
      legacyExtraField: 'drop-me',
    },
    { quotedUnitPrice: 125000, gstPercent: 18, status: 'quoted' },
    '2026-01-02T00:00:00.000Z'
  );
  assert.equal('legacyExtraField' in qt, false);
  assert.equal(qt.status, 'quoted');
  assert.equal(qt.quotedUnitPrice, 125000);
});

test('Express backend protects upload-attachment, export-zip, management-review, and rate-limits reset-password', () => {
  const uploadSrc = readText('server/routes/uploadRoutes.ts');
  assert.match(
    uploadSrc,
    /uploadRouter\.post\(\s*['"]\/upload-attachment['"]\s*,\s*requireAuth\b/,
    '/upload-attachment must require authentication'
  );

  const authSrc = readText('server/routes/authRoutes.ts');
  assert.match(authSrc, /RESET_MAX_FAILED_ATTEMPTS/, 'reset-password must enforce attempt cap');
  assert.match(authSrc, /res\.status\(429\)/, 'reset-password must return 429 on brute force');
  assert.match(authSrc, /status\(410\)/, 'demo-role route must remain permanently disabled');

  const serverSrc = readText('server.ts');
  assert.match(
    serverSrc,
    /app\.get\(['"]\/api\/export-zip['"],\s*requireAuth,\s*requireRole\(['"]admin['"]\)/
  );
  assert.match(serverSrc, /Content-Disposition['"],\s*['"]attachment['"]/);
  assert.match(serverSrc, /app\.use\(['"]\/management-review['"]/);

  const listingSvc = readText('src/services/listingService.ts');
  assert.match(listingSvc, /appliedModerationStatus/, 'listingService must log/notify using sanitized moderationStatus');

  const syncSvc = readText('src/services/firebaseSyncService.ts');
  assert.match(
    syncSvc,
    /existingSearchSnap\.exists\(\)/,
    'saveCloudSearchQuery must avoid updating an immutable savedSearches doc'
  );

  const postPage = readText('src/pages/public/PostListingPage.tsx');
  assert.match(postPage, /\/dashboard\/both\?mode=seller&tab=my_listings/);
});

test('App routes wrap all four dashboards in ProtectedRoute with strict allowedRoles', () => {
  const appSrc = readText('src/App.tsx');
  assert.match(appSrc, /path="\/dashboard\/buyer"[\s\S]*?allowedRoles=\{\['buyer'\]\}/);
  assert.match(appSrc, /path="\/dashboard\/seller"[\s\S]*?allowedRoles=\{\['seller'\]\}/);
  assert.match(appSrc, /path="\/dashboard\/both"[\s\S]*?allowedRoles=\{\['both'\]\}/);
  assert.match(appSrc, /path="\/dashboard\/admin"[\s\S]*?allowedRoles=\{STAFF_ROLES\}/);
});

test('Static scan finds zero unsafe DOM sinks or hardcoded private secrets in src/ and server/', () => {
  const exts = new Set(['.ts', '.tsx', '.js', '.mjs']);
  const files = [
    ...walkFiles(path.join(ROOT, 'src'), exts),
    ...walkFiles(path.join(ROOT, 'server'), exts),
    path.join(ROOT, 'server.ts'),
  ];
  const forbidden = [
    /dangerouslySetInnerHTML/,
    /\.innerHTML\s*=/,
    /\.outerHTML\s*=/,
    /\beval\s*\(/,
    /\bnew Function\s*\(/,
    /BEGIN (RSA |EC )?PRIVATE KEY/,
    /\bsk-(ant|proj)-[A-Za-z0-9_-]{10,}/,
    /\bghp_[A-Za-z0-9]{20,}/,
  ];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const re of forbidden) {
      assert.equal(
        re.test(content),
        false,
        `Forbidden pattern ${re} found in ${path.relative(ROOT, file)}`
      );
    }
  }
});
