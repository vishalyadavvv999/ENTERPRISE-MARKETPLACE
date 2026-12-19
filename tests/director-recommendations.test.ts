import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  ALL_MARKETPLACE_CATEGORIES,
  INDUSTRIAL_CATEGORIES,
  MAIN_CATEGORY_DEFINITIONS,
  PRESERVED_CORE_CATEGORY_IDS,
  PRIMARY_CATEGORY_GROUPS,
  mergeMarketplaceCategories,
  mergeSystemCategories,
  normalizePrimaryCategoryGroup,
  resolveCategoryFromList,
} from '../src/data/categories';
import {
  DEFAULT_BRAND_TAGLINES,
  DEFAULT_MISSION_POINTS,
  DEFAULT_MISSION_TITLE,
  DEFAULT_VISION_STATEMENT,
  DEFAULT_VISION_TITLE,
} from '../src/utils/brandingUtils';
import {
  buildListingSpecificationText,
  isPublicApprovedListing,
  matchesListingSearchFilters,
} from '../src/utils/listingUtils';
import type { MarketplaceListing } from '../src/types';

const ROOT = process.cwd();
const readText = (relPath: string): string => fs.readFileSync(path.join(ROOT, relPath), 'utf8');
const readNormalizedJsx = (relPath: string): string => readText(relPath).replace(/&amp;/g, '&');
const sha256 = (relPath: string): string =>
  crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, relPath))).digest('hex');

function walkFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, acc);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

function makeListing(overrides: Partial<MarketplaceListing> = {}): MarketplaceListing {
  return {
    id: 'lst-test-1',
    listingCode: 'GEM-100001',
    title: 'Haas VF-2 CNC Vertical Machining Center',
    categoryId: 'cat-1',
    categorySlug: 'machinery',
    categoryName: 'Industrial Machinery',
    subcategory: 'CNC Machining Centers',
    materialType: 'Cast Iron',
    manufacturer: 'Haas',
    supplierType: 'Manufacturer',
    listingType: 'machinery',
    condition: 'Used Operational',
    price: 2450000,
    priceUnit: 'per Unit',
    negotiable: true,
    quantity: 1,
    unit: 'Unit',
    moq: 1,
    city: 'Pune',
    state: 'Maharashtra',
    country: 'India',
    countryOfOrigin: 'United States',
    location: 'Chakan MIDC, Pune, Maharashtra',
    hsnCode: '8457',
    hsCode: '845710',
    currency: 'INR',
    tradeTerms: 'FOB',
    deliveryLeadTime: '14-21 Days',
    gstApplicable: true,
    description: 'Well-maintained 3-axis vertical machining center with 8100 RPM spindle.',
    specifications: [
      { label: 'Power Supply', value: '415V 3-Phase' },
      { label: 'Control System', value: 'Haas NGC / Fanuc compatible' },
      { label: 'Body Grade', value: 'SS 316L enclosure panels' },
    ],
    images: [],
    documents: [],
    visualMotif: 'machinery',
    sellerId: 'uid-seller-1',
    sellerName: 'Rajesh Sharma',
    sellerCompany: 'Precision Machines India Pvt. Ltd.',
    sellerCity: 'Pune',
    sellerPhone: '+91 98200 12345',
    sellerEmail: 'sales@precision-machines.example',
    sellerVerified: true,
    featured: false,
    moderationStatus: 'approved',
    status: 'active',
    views: 0,
    inquiriesCount: 0,
    isFreeListing: true,
    isDeleted: false,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
    ...overrides,
  };
}

describe("Director's Recommendations & Preservation Verification", () => {
  it('1. Preserves required Hero Banner copy, 4 CTAs, 5 official taglines, Vision and Mission verbatim', () => {
    const heroSrc = readText('src/components/home/HeroCarousel.tsx');
    for (const expected of [
      'GLOBAL E-MARKETPLACE',
      'Connecting Buyers and Sellers Across the World.',
      'An Initiative of Global E-Auction Pvt. Ltd.',
      'Explore Products',
      'Sell Products',
      'Buy Products',
      'Register Free',
    ]) {
      assert.ok(heroSrc.includes(expected), `HeroCarousel.tsx missing "${expected}"`);
    }

    assert.equal(DEFAULT_BRAND_TAGLINES.hero, 'One Marketplace. Endless Business Opportunities.');
    assert.equal(DEFAULT_BRAND_TAGLINES.international, 'Connecting Buyers and Sellers Worldwide.');
    assert.equal(DEFAULT_BRAND_TAGLINES.marketplace, 'Where Businesses Meet Opportunities.');
    assert.equal(
      DEFAULT_BRAND_TAGLINES.registration,
      'Discover Products. Connect Businesses. Grow Globally.'
    );
    assert.equal(DEFAULT_BRAND_TAGLINES.footer, 'Your Gateway to a World of Trade.');

    assert.equal(DEFAULT_VISION_TITLE, 'Our Vision');
    assert.equal(
      DEFAULT_VISION_STATEMENT,
      'To develop a dynamic and inclusive global marketplace that connects businesses, facilitates trade and creates opportunities for buyers and sellers across the world.'
    );
    assert.equal(DEFAULT_MISSION_TITLE, 'Our Mission');
    assert.deepEqual([...DEFAULT_MISSION_POINTS], [
      'To provide a common digital platform for buyers and sellers.',
      'To encourage manufacturers, MSMEs, startups and traders to showcase their products.',
      'To make product discovery and supplier identification easier.',
      'To facilitate business connections across geographical boundaries.',
    ]);
  });

  it('2. Defines the exact 12 main categories, preserves all 29 core categories, merges 37 total, and normalizes legacy groups', () => {
    const expected12 = [
      'Industrial Machinery & Equipment',
      'Steel, Metals & Minerals',
      'Electrical & Electronics',
      'Automotive & Auto Components',
      'Chemicals & Paints',
      'Construction Materials',
      'Engineering Products',
      'Agriculture & Food Products',
      'Consumer Products',
      'Scrap & Surplus Materials',
      'IT & Technology',
      'Any Other Products',
    ];
    assert.deepEqual([...PRIMARY_CATEGORY_GROUPS], expected12);
    assert.equal(MAIN_CATEGORY_DEFINITIONS.length, 12);

    // 29 preserved categories intact
    assert.equal(INDUSTRIAL_CATEGORIES.length, 29);
    assert.equal(PRESERVED_CORE_CATEGORY_IDS.length, 29);
    assert.equal(mergeSystemCategories(INDUSTRIAL_CATEGORIES).length, 29);
    const misc = INDUSTRIAL_CATEGORIES.find((c) => c.id === 'cat-miscellaneous-products');
    assert.ok(misc, '29th category cat-miscellaneous-products must exist');
    assert.equal(misc.name, 'Other Products / Miscellaneous Products');
    assert.equal(misc.slug, 'miscellaneous-products');

    // Expanded 37-category hierarchy
    assert.equal(ALL_MARKETPLACE_CATEGORIES.length, 37);
    const merged = mergeMarketplaceCategories([]);
    assert.equal(merged.length, 37);
    for (const coreId of PRESERVED_CORE_CATEGORY_IDS) {
      assert.ok(
        merged.some((c) => c.id === coreId),
        `Preserved core category ${coreId} missing after mergeMarketplaceCategories`
      );
    }
    for (const group of expected12) {
      const count = merged.filter((c) => c.primaryGroup === group).length;
      assert.ok(count > 0, `Main category "${group}" must contain at least one category`);
    }

    // Legacy Firestore primaryGroup normalization (without mutating live DB)
    assert.equal(normalizePrimaryCategoryGroup('Ferrous Scrap', 'ms-scrap'), 'Scrap & Surplus Materials');
    assert.equal(
      normalizePrimaryCategoryGroup('Industrial Machinery', 'machinery'),
      'Industrial Machinery & Equipment'
    );
    assert.equal(
      normalizePrimaryCategoryGroup('Miscellaneous', 'miscellaneous-products'),
      'Any Other Products'
    );

    // Alias resolution for Any Other Products
    const resolvedAlias1 = resolveCategoryFromList('Any Other Products', merged);
    const resolvedAlias2 = resolveCategoryFromList('any other', merged);
    assert.equal(resolvedAlias1?.slug, 'miscellaneous-products');
    assert.equal(resolvedAlias2?.slug, 'miscellaneous-products');

    // All 6 newly generated sector images exist on disk
    for (const img of [
      'cat_chemicals_paints_1797665845135.jpg',
      'cat_agriculture_food_1797665844558.jpg',
      'cat_consumer_products_1797665846356.jpg',
      'cat_it_technology_1797665846117.jpg',
      'cat_auto_components_1797665847806.jpg',
      'cat_construction_materials_1797665846149.jpg',
    ]) {
      const full = path.join(ROOT, 'src/assets/images', img);
      assert.ok(fs.existsSync(full), `Missing generated sector image ${img}`);
    }
  });

  it('3. Does not render fabricated static cat.lotCount anywhere in src/', () => {
    const files = walkFiles(path.join(ROOT, 'src'));
    const offenders: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      if (/\bcat\.lotCount\b|\bcategory\.lotCount\b/.test(content)) {
        offenders.push(path.relative(ROOT, file));
      }
    }
    assert.deepEqual(offenders, [], `Found static lotCount references in: ${offenders.join(', ')}`);
  });

  it('4. Simplified international-friendly seller and buyer registration fields exist in RegisterPage', () => {
    const regSrc = readText('src/pages/auth/RegisterPage.tsx');
    for (const token of [
      'useSearchParams',
      'role',
      'GST or Tax Registration',
      'Business Category',
      'TRADE_COUNTRIES',
      'maxLength={20}',
      'PRIMARY_CATEGORY_GROUPS',
    ]) {
      assert.ok(regSrc.includes(token), `RegisterPage.tsx missing "${token}"`);
    }
  });

  it('5. Product listing wizard uses 12 optgroups with custom Any Other Products support and detail page surfaces MOQ, delivery and PDFs', () => {
    const wizardSrc = readText('src/components/seller/ProductPostingWizard.tsx');
    assert.ok(wizardSrc.includes('<optgroup'), 'ProductPostingWizard should group categories with <optgroup>');
    assert.ok(wizardSrc.includes('PRIMARY_CATEGORY_GROUPS'), 'ProductPostingWizard should use PRIMARY_CATEGORY_GROUPS');
    assert.ok(wizardSrc.includes('Custom Subcategory'), 'ProductPostingWizard should allow custom subcategory');
    assert.ok(wizardSrc.includes('Any Other Products'), 'ProductPostingWizard should highlight Any Other Products');

    const detailSrc = readNormalizedJsx('src/pages/public/ListingDetailPage.tsx');
    assert.ok(detailSrc.includes('>= 1'), 'ListingDetailPage should display MOQ when >= 1');
    assert.ok(detailSrc.includes('Delivery Details'), 'ListingDetailPage should surface Delivery Details');
    assert.ok(
      detailSrc.includes('Product Catalogues, PDFs & Technical Datasheets'),
      'ListingDetailPage should clearly label PDF catalogues section'
    );
  });

  it('6. Search filters support product name, category, group, manufacturer, country/origin, city/location and specifications, excluding non-approved listings', () => {
    const now = Date.now();
    const approved = makeListing();
    const pending = makeListing({ id: 'lst-p', moderationStatus: 'pending' });
    const rejected = makeListing({ id: 'lst-r', moderationStatus: 'rejected' });
    const draft = makeListing({ id: 'lst-d', status: 'draft' });
    const sold = makeListing({ id: 'lst-s', status: 'sold' });
    const deleted = makeListing({ id: 'lst-del', isDeleted: true });
    const expired = makeListing({
      id: 'lst-exp',
      expiresAt: new Date(now - 60_000).toISOString(),
    });

    assert.equal(isPublicApprovedListing(approved, now), true);
    for (const bad of [pending, rejected, draft, sold, deleted, expired]) {
      assert.equal(isPublicApprovedListing(bad, now), false, `Listing ${bad.id} must be excluded`);
    }

    assert.ok(buildListingSpecificationText(approved).includes('415v'));
    assert.ok(matchesListingSearchFilters(approved, { productName: 'VF-2' }));
    assert.ok(matchesListingSearchFilters(approved, { category: 'machinery' }));
    assert.ok(matchesListingSearchFilters(approved, { groupSlugs: new Set(['machinery']) }));
    assert.ok(matchesListingSearchFilters(approved, { manufacturer: 'Haas' }));
    assert.ok(matchesListingSearchFilters(approved, { manufacturer: 'Precision Machines' }));
    assert.ok(matchesListingSearchFilters(approved, { country: 'India' }));
    assert.ok(matchesListingSearchFilters(approved, { country: 'United States' }));
    assert.ok(matchesListingSearchFilters(approved, { city: 'Chakan MIDC' }));
    assert.ok(matchesListingSearchFilters(approved, { specification: '415V, SS 316L' }));
    assert.ok(matchesListingSearchFilters(approved, { specification: 'Power Supply Fanuc' }));
    assert.equal(matchesListingSearchFilters(approved, { specification: '220V' }), false);
    assert.ok(matchesListingSearchFilters(approved, { conditionGroup: 'used' }));
    assert.equal(matchesListingSearchFilters(approved, { conditionGroup: 'new' }), false);
    assert.ok(matchesListingSearchFilters(approved, { exporterOnly: true }));

    const marketSrc = readText('src/pages/public/MarketplacePage.tsx');
    assert.ok(marketSrc.includes("status: 'active'"), 'MarketplacePage must pass status: active');
    assert.ok(
      marketSrc.includes("moderationStatus: 'approved'"),
      'MarketplacePage must pass moderationStatus: approved'
    );
    assert.ok(marketSrc.includes('isPublicApprovedListing'), 'MarketplacePage must guard with isPublicApprovedListing');
    assert.ok(marketSrc.includes('Product Specifications / Grade'), 'MarketplacePage must show specification filter');
    assert.ok(marketSrc.includes('marketplace-city-options'), 'MarketplacePage must allow free-text city/location with datalist');
  });

  it('7. Protects private contact info on listing updates and retains legacy inquiry reply fallback', () => {
    const listingSvc = readText('src/services/listingService.ts');
    assert.ok(
      listingSvc.includes("if (safeUpdates.showPhonePublicly === false) safeUpdates.sellerPhone = ''"),
      'listingService.update must scrub sellerPhone when showPhonePublicly is false'
    );
    assert.ok(
      listingSvc.includes("if (safeUpdates.showEmailPublicly === false) safeUpdates.sellerEmail = ''"),
      'listingService.update must scrub sellerEmail when showEmailPublicly is false'
    );

    const inquirySvc = readText('src/services/inquiryService.ts');
    assert.ok(
      inquirySvc.includes('permission-denied'),
      'inquiryService.reply should include legacy permission-denied fallback without updatedAt'
    );
  });

  it('8. Future E-Auction Integration Roadmap covers globaleauctions.in and all 5 exact formats (inactive)', () => {
    const auctionsSrc = readText('src/pages/public/AuctionsHubPage.tsx');
    for (const expected of [
      'globaleauctions.in',
      'id="roadmap"',
      'Forward Auctions',
      'Reverse Auctions',
      'Scrap Auctions',
      'Industrial Surplus Auctions',
      'Tendering and other auction formats',
      'without explicit management approval',
    ]) {
      assert.ok(auctionsSrc.includes(expected), `AuctionsHubPage.tsx missing "${expected}"`);
    }
  });

  it('9. Revenue Model shows 2–3 month free launch, all 5 exact streams (inactive), and footer link', () => {
    const pricingSrc = readText('src/pages/public/PricingPlansPage.tsx');
    for (const expected of [
      '2–3 months',
      'financialModulesEnabled === false',
      'Premium product listings',
      'Advertisements',
      'Business subscriptions',
      'Lead generation services',
      'Auction services',
      'No charges are activated without management approval',
    ]) {
      assert.ok(pricingSrc.includes(expected), `PricingPlansPage.tsx missing "${expected}"`);
    }

    const footerSrc = readNormalizedJsx('src/components/layout/Footer.tsx');
    assert.ok(footerSrc.includes('/pricing'), 'Footer.tsx must link to /pricing');
    assert.ok(footerSrc.includes('Free Launch & Pricing'), 'Footer.tsx should label Free Launch & Pricing');
  });

  it('10. Protected baseline files and store.json remain strictly unmodified', () => {
    const expectedChecksums: Record<string, string> = {
      'firestore.rules': '515beb152c821576bb9b047ddda6b1f4d9430824f82f6aeee7ebe56b5e1c9b33',
      'firestore.phase2.rules': 'df3eacf24eb8da2f3f4201cb7c70344303ca10059c0afd959a125b77ed34d1c2',
      'firebase-applet-config.json': 'd5ac43b5c09ac837563421b48fafbfa8d243239757293b4a9ea32c9735520cd4',
      'metadata.json': '4cd183ed8e0429fc4bf814696a7bef68e9174f99656eda51ab54663e0abc9dda',
      'src/components/common/BrandLogo.tsx':
        '6fbf918bad591d20dbf00f4be6dd6502f76fc2ec5892a921f94a5f05965b83de',
    };
    for (const [rel, expected] of Object.entries(expectedChecksums)) {
      assert.equal(sha256(rel), expected, `Protected baseline file modified: ${rel}`);
    }
    const storeStat = fs.statSync(path.join(ROOT, 'server/data/store.json'));
    assert.equal(storeStat.size, 222924, 'server/data/store.json size must remain 222924 bytes');
  });
});
