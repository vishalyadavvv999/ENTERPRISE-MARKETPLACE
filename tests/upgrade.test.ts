import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  INDUSTRIAL_CATEGORIES,
  MISCELLANEOUS_CATEGORY,
} from '../src/data/categories';
import {
  CORE_DISCOVERY_COUNTRIES,
  CURRENCY_META,
  FREE_LAUNCH_DURATION_LABEL,
  INCOTERMS_OPTIONS,
  TRADE_COUNTRIES,
  TRADE_CURRENCIES,
  getCountryCounts,
  getPricePresets,
  getSpecTemplatesForCategory,
  isExportListing,
} from '../src/utils/tradeUtils';
import {
  buildDailyTrend,
  filterByDateRange,
  getRangeCutoffMs,
  rowsToCsv,
  sanitizeRowForExport,
  sanitizeSpreadsheetCell,
  summarizeAdminReports,
} from '../src/utils/adminReportUtils';
import { DEFAULT_SEO, getSeoForRoute } from '../src/utils/seo';
import {
  DEFAULT_BRAND_TAGLINES,
  DEFAULT_MISSION_POINTS,
  DEFAULT_VISION_STATEMENT,
} from '../src/utils/brandingUtils';

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('preserves all 29 industrial categories including Other Products / Miscellaneous Products', () => {
  assert.equal(INDUSTRIAL_CATEGORIES.length, 29);
  assert.equal(MISCELLANEOUS_CATEGORY.id, 'cat-miscellaneous-products');
  assert.equal(MISCELLANEOUS_CATEGORY.slug, 'miscellaneous-products');
  assert.equal(MISCELLANEOUS_CATEGORY.name, 'Other Products / Miscellaneous Products');
  const found = INDUSTRIAL_CATEGORIES.find((c) => c.id === 'cat-miscellaneous-products');
  assert.ok(found, '29th miscellaneous category must exist in INDUSTRIAL_CATEGORIES');
  assert.equal(found.slug, 'miscellaneous-products');
});

test('preserves Director-approved 5 taglines, Vision, and Mission', () => {
  assert.equal(
    DEFAULT_BRAND_TAGLINES.hero,
    'One Marketplace. Endless Business Opportunities.'
  );
  assert.equal(
    DEFAULT_BRAND_TAGLINES.international,
    'Connecting Buyers and Sellers Worldwide.'
  );
  assert.equal(
    DEFAULT_BRAND_TAGLINES.marketplace,
    'Where Businesses Meet Opportunities.'
  );
  assert.equal(
    DEFAULT_BRAND_TAGLINES.registration,
    'Discover Products. Connect Businesses. Grow Globally.'
  );
  assert.equal(
    DEFAULT_BRAND_TAGLINES.footer,
    'Your Gateway to a World of Trade.'
  );
  assert.ok(DEFAULT_VISION_STATEMENT.length > 40);
  assert.ok(DEFAULT_MISSION_POINTS.length >= 4);
});

test('tradeUtils provides countries, currencies, incoterms, price presets, and export classification', () => {
  assert.match(FREE_LAUNCH_DURATION_LABEL, /2–3 months/);
  assert.ok(TRADE_COUNTRIES.length >= 10);
  assert.ok(CORE_DISCOVERY_COUNTRIES.length >= 6);
  assert.deepEqual([...TRADE_CURRENCIES], ['INR', 'USD', 'EUR', 'AED', 'GBP']);
  for (const code of TRADE_CURRENCIES) {
    assert.ok(CURRENCY_META[code], `Missing currency meta for ${code}`);
    const presets = getPricePresets(code);
    assert.equal(presets.length, 4, `Expected 4 presets for ${code}`);
  }
  assert.ok(getPricePresets('USD')[0].label.includes('$'));
  assert.ok(getPricePresets('EUR')[0].label.includes('€'));
  assert.ok(getPricePresets('GBP')[0].label.includes('£'));
  assert.ok(getPricePresets('AED')[0].label.includes('AED'));
  assert.ok(getPricePresets('INR')[0].label.includes('₹'));
  assert.deepEqual(getPricePresets('all'), getPricePresets('INR'));

  assert.ok(INCOTERMS_OPTIONS.length >= 6);
  assert.ok(INCOTERMS_OPTIONS.some((o) => o.code === 'FOB'));

  // Export classification
  assert.equal(isExportListing({ country: 'India', currency: 'INR', tradeTerms: 'Local' }), false);
  assert.equal(isExportListing({}), false);
  assert.equal(isExportListing({ country: 'Germany', currency: 'INR', tradeTerms: 'Local' }), true);
  assert.equal(isExportListing({ country: 'India', currency: 'USD', tradeTerms: 'Local' }), true);
  assert.equal(isExportListing({ country: 'India', currency: 'INR', tradeTerms: 'FOB' }), true);

  // Country counts (only actual listing counts)
  const counts = getCountryCounts(
    [
      { country: 'India' },
      { country: 'India' },
      { country: 'Germany' },
      { country: 'Japan' },
    ],
    ['India', 'Germany', 'UAE']
  );
  assert.equal(counts[0].country, 'India');
  assert.equal(counts[0].count, 2);
  const uae = counts.find((c) => c.country === 'UAE');
  assert.equal(uae?.count, 0);
  const japan = counts.find((c) => c.country === 'Japan');
  assert.equal(japan?.count, 1);

  // Spec templates
  assert.ok(getSpecTemplatesForCategory('metal-scrap').length >= 1);
  assert.ok(getSpecTemplatesForCategory('electrical-equipment').length >= 1);
  assert.ok(getSpecTemplatesForCategory('miscellaneous-products').length >= 1);
});

test('adminReportUtils computes 14-day trends and date-range filtering accurately', () => {
  const nowMs = Date.parse('2026-12-17T12:00:00Z');
  assert.equal(getRangeCutoffMs('all', nowMs), null);
  assert.equal(getRangeCutoffMs('7d', nowMs), nowMs - 7 * 86_400_000);

  const items = [
    { id: '1', at: '2026-12-16T08:00:00Z' },
    { id: '2', at: '2026-12-01T08:00:00Z' },
    { id: '3', at: '2026-08-01T08:00:00Z' },
    { id: '4', at: undefined },
  ];
  assert.equal(filterByDateRange(items, (i) => i.at, 'all', nowMs).length, 4);
  assert.equal(filterByDateRange(items, (i) => i.at, '7d', nowMs).length, 1);
  assert.equal(filterByDateRange(items, (i) => i.at, '30d', nowMs).length, 2);
  assert.equal(filterByDateRange(items, (i) => i.at, '90d', nowMs).length, 2);

  const trend = buildDailyTrend(
    ['2026-12-17T01:00:00Z', '2026-12-17T09:30:00Z', '2026-12-04T05:00:00Z', null],
    14,
    nowMs
  );
  assert.equal(trend.length, 14);
  assert.equal(trend[0].date, '2026-12-04');
  assert.equal(trend[0].count, 1);
  assert.equal(trend[13].date, '2026-12-17');
  assert.equal(trend[13].count, 2);
  assert.equal(
    trend.reduce((acc, pt) => acc + pt.count, 0),
    3
  );
});

test('adminReportUtils summarizes empty and populated databases without fabrication', () => {
  const empty = summarizeAdminReports({
    users: [],
    sessions: [],
    listings: [],
    productInquiries: [],
    requirements: [],
    quotations: [],
    businessInquiries: [],
    auctionLeads: [],
    activityLogs: [],
  });
  assert.equal(empty.registrations.total, 0);
  assert.equal(empty.loginActivity.totalSessions, 0);
  assert.equal(empty.products.approvedActive, 0);
  assert.equal(empty.enquiries.total, 0);
  assert.equal(empty.businessLeads.total, 0);

  const nowMs = Date.parse('2026-12-17T12:00:00Z');
  const populated = summarizeAdminReports({
    users: [
      { id: 'u1', role: 'buyer', status: 'verified', joinedDate: '2026-12-15T00:00:00Z' },
      { id: 'u2', role: 'seller', status: 'pending', isExporter: true, joinedDate: '2026-12-16T00:00:00Z' },
      { id: 'u3', role: 'both', status: 'suspended', joinedDate: '2026-01-10T00:00:00Z' },
    ],
    sessions: [
      { userId: 'u1', status: 'active', createdAt: '2026-12-17T08:00:00Z' },
      { userId: 'u1', status: 'logged_out', createdAt: '2026-12-16T08:00:00Z' },
      { userId: 'u2', status: 'expired', createdAt: '2026-12-14T08:00:00Z' },
    ],
    listings: [
      { status: 'active', moderationStatus: 'approved', country: 'India', currency: 'INR', createdAt: '2026-12-16T00:00:00Z' },
      { status: 'active', moderationStatus: 'approved', country: 'India', currency: 'USD', tradeTerms: 'FOB', createdAt: '2026-12-16T00:00:00Z' },
      { status: 'active', moderationStatus: 'pending', createdAt: '2026-12-16T00:00:00Z' },
      { status: 'active', moderationStatus: 'rejected', createdAt: '2026-12-16T00:00:00Z' },
      { status: 'active', moderationStatus: 'approved', isDeleted: true, createdAt: '2026-12-16T00:00:00Z' },
    ],
    productInquiries: [{ createdAt: '2026-12-16T00:00:00Z' }],
    requirements: [
      { status: 'open', createdAt: '2026-12-16T00:00:00Z' },
      { status: 'closed', createdAt: '2026-12-16T00:00:00Z' },
    ],
    quotations: [{ createdAt: '2026-12-16T00:00:00Z' }],
    businessInquiries: [{ createdAt: '2026-12-16T00:00:00Z' }],
    auctionLeads: [{ createdAt: '2026-12-16T00:00:00Z' }, { createdAt: '2026-01-01T00:00:00Z' }],
    activityLogs: [{ activityType: 'USER_LOGIN', createdAt: '2026-12-17T08:00:00Z' }],
    range: '30d',
    nowMs,
  });

  assert.equal(populated.registrations.total, 2);
  assert.equal(populated.registrations.buyers, 1);
  assert.equal(populated.registrations.sellers, 1);
  assert.equal(populated.registrations.exporters, 1);
  assert.equal(populated.loginActivity.totalSessions, 3);
  assert.equal(populated.loginActivity.activeSessions, 1);
  assert.equal(populated.loginActivity.uniqueUsers, 2);
  assert.equal(populated.loginActivity.authLogEvents, 1);
  assert.equal(populated.products.total, 4);
  assert.equal(populated.products.approvedActive, 2);
  assert.equal(populated.products.pending, 1);
  assert.equal(populated.products.rejected, 1);
  assert.equal(populated.products.exportReady, 1);
  assert.equal(populated.enquiries.total, 4);
  assert.equal(populated.enquiries.openRequirements, 1);
  assert.equal(populated.businessLeads.total, 2);
  assert.equal(populated.businessLeads.businessInquiries, 1);
  assert.equal(populated.businessLeads.auctionLeads, 1);
});

test('adminReportUtils sanitizes CSV/spreadsheet formula injection and encodes UTF-8 BOM', () => {
  assert.equal(sanitizeSpreadsheetCell('=CMD()'), "'=CMD()");
  assert.equal(sanitizeSpreadsheetCell('+1+2'), "'+1+2");
  assert.equal(sanitizeSpreadsheetCell('-10'), "'-10");
  assert.equal(sanitizeSpreadsheetCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(sanitizeSpreadsheetCell('\tsecret'), "'\tsecret");
  assert.equal(sanitizeSpreadsheetCell('\rsecret'), "'\rsecret");
  assert.equal(sanitizeSpreadsheetCell(-42), -42);
  assert.equal(sanitizeSpreadsheetCell(true), 'Yes');
  assert.equal(sanitizeSpreadsheetCell(null), '');

  const safeRow = sanitizeRowForExport({ Name: '=HYPERLINK("x")', Price: 5000 });
  assert.equal(safeRow.Name, '\'=HYPERLINK("x")');
  assert.equal(safeRow.Price, 5000);

  const csv = rowsToCsv(
    [{ Company: 'Acme, "Steel"', Note: '=2+2', Price: 1200 }],
    ['Company', 'Note', 'Price']
  );
  assert.ok(csv.startsWith('\uFEFFCompany,Note,Price\r\n'));
  assert.ok(csv.includes('"Acme, ""Steel"""'));
  assert.ok(csv.includes("'=2+2"));

  const emptyCsv = rowsToCsv([], ['ColA', 'ColB']);
  assert.equal(emptyCsv, '\uFEFFColA,ColB');
});

test('seo route helper returns unique public titles and noindex on private dashboards', () => {
  assert.equal(getSeoForRoute('/').title, DEFAULT_SEO.title);
  assert.equal(getSeoForRoute('/marketplace').robots, 'index, follow');
  assert.equal(getSeoForRoute('/categories').robots, 'index, follow');
  assert.equal(getSeoForRoute('/pricing').robots, 'index, follow');
  assert.equal(getSeoForRoute('/listing/lst-1').ogType, 'product');
  assert.equal(getSeoForRoute('/seller/sel-1').ogType, 'profile');
  assert.equal(getSeoForRoute('/dashboard/admin').robots, 'noindex, nofollow');
  assert.equal(getSeoForRoute('/dashboard/buyer').robots, 'noindex, nofollow');
  assert.equal(getSeoForRoute('/management-review').robots, 'noindex, nofollow');
});

test('source regression guards verify fixes and preservation constraints', () => {
  const home = readSrc('src/pages/public/HomePage.tsx');
  assert.equal(home.includes("yearEstablished: '2016'"), false);
  assert.equal(home.includes("gstin: 'Verified Business'"), false);
  assert.ok(home.includes('totalOpenRfqsCount'));

  const adminSvc = readSrc('src/services/adminService.ts');
  assert.equal(adminSvc.includes('c.lotCount || 0'), false);
  assert.equal(adminSvc.includes('build7DayTrend'), false);
  assert.ok(adminSvc.includes('buildDailyTrend'));

  const mkt = readSrc('src/pages/public/MarketplacePage.tsx');
  assert.equal(mkt.includes("'Apply Filters' : 'Apply Filters'"), false);

  const cats = readSrc('src/pages/public/CategoriesPage.tsx');
  assert.equal(cats.includes('other-products-miscellaneous-products'), false);
  assert.ok(cats.includes('miscellaneous-products'));

  const adminDash = readSrc('src/pages/admin/AdminDashboard.tsx');
  assert.ok(adminDash.includes("label: 'Overview & Analytics'"));
  assert.ok(adminDash.includes("label: 'User Management'"));
  assert.ok(adminDash.includes("label: 'Marketplace Management'"));
  assert.ok(adminDash.includes("label: 'Website & Settings'"));

  const adminSettings = readSrc('src/components/admin/AdminWebsiteSettingsSection.tsx');
  assert.equal(adminSettings.includes("import * as XLSX from 'xlsx'"), false);
  assert.equal(adminSettings.includes("import('xlsx')"), false);
  assert.ok(adminSettings.includes("import('../../utils/spreadsheetUtils')"));
  assert.ok(adminSettings.includes('Pre-Migration Firestore Backup'));
  assert.ok(adminSettings.includes('AdminManagementReviewCard'));
  assert.match(adminSettings, /Initial 2–3 Months/i);

  const pricing = readSrc('src/pages/public/PricingPlansPage.tsx');
  assert.match(pricing, /2–3 months/i);

  const robots = readSrc('public/robots.txt');
  assert.ok(robots.includes('Disallow: /dashboard/'));
  assert.ok(robots.includes('Disallow: /api/'));
});
