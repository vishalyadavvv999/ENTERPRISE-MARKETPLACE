import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import type { SiteConfig } from '../src/types/index.ts';
import {
  BRANDING_LIMITS,
  DEFAULT_BRANDING_CONTENT,
  DEFAULT_BRAND_TAGLINES,
  DEFAULT_MISSION_POINTS,
  DEFAULT_MISSION_TITLE,
  DEFAULT_VISION_STATEMENT,
  DEFAULT_VISION_TITLE,
  EXTENDED_BRANDING_KEYS,
  LEGACY_DEFAULT_SITE_TAGLINE,
  LEGACY_SITE_CONFIG_KEYS,
  areBrandingFieldsEqual,
  buildSiteConfigWritePayload,
  getResolvedBrandTaglines,
  getResolvedVisionMission,
  hasCustomExtendedBranding,
  hasExtendedBrandingKeys,
  isFirestorePermissionDeniedError,
  mergeSiteConfigWithDefaults,
  pickLegacySiteConfigFields,
  sanitizeBrandingFields,
} from '../src/utils/brandingUtils.ts';

const BASE_DEFAULTS: SiteConfig = {
  banners: [
    {
      id: 'b1',
      imageUrl: '/src/assets/images/hero_slide_factory_1796888078330.jpg',
      alt: 'Factory',
      themeLabel: 'Manufacturing',
      headline: 'Global Industrial Marketplace',
      description: 'Direct B2B trade.',
      ctaLabel: 'Browse',
      ctaTo: '/marketplace',
      active: true,
    },
  ],
  featuredListingIds: ['lst-101'],
  featuredCategorySlugs: ['machinery'],
  siteTitle: 'GLOBAL E-MARKETPLACE',
  siteTagline: DEFAULT_BRAND_TAGLINES.hero,
  aboutContent: 'Default about text.',
  marketplacePolicy: 'Default policy text.',
  logoText: 'GLOBAL E-MARKETPLACE',
  idleTimeoutMinutes: 45,
  financialModulesEnabled: false,
  externalAuctionUrl: 'https://www.globaleauctions.in',
  updatedAt: '2026-12-16T00:00:00.000Z',
  brandTaglines: { ...DEFAULT_BRANDING_CONTENT.brandTaglines },
  visionTitle: DEFAULT_BRANDING_CONTENT.visionTitle,
  visionStatement: DEFAULT_BRANDING_CONTENT.visionStatement,
  missionTitle: DEFAULT_BRANDING_CONTENT.missionTitle,
  missionPoints: [...DEFAULT_BRANDING_CONTENT.missionPoints],
};

test('All five official website taglines match Director-approved copy verbatim', () => {
  assert.deepEqual(Object.keys(DEFAULT_BRAND_TAGLINES), [
    'hero',
    'international',
    'marketplace',
    'registration',
    'footer',
  ]);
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
});

test('Our Vision and Our Mission match Director-approved copy verbatim (no Oxford commas)', () => {
  assert.equal(DEFAULT_VISION_TITLE, 'Our Vision');
  assert.equal(
    DEFAULT_VISION_STATEMENT,
    'To develop a dynamic and inclusive global marketplace that connects businesses, facilitates trade and creates opportunities for buyers and sellers across the world.'
  );
  assert.equal(DEFAULT_VISION_STATEMENT.includes('trade, and'), false);

  assert.equal(DEFAULT_MISSION_TITLE, 'Our Mission');
  assert.deepEqual(
    [...DEFAULT_MISSION_POINTS],
    [
      'To provide a common digital platform for buyers and sellers.',
      'To encourage manufacturers, MSMEs, startups and traders to showcase their products.',
      'To make product discovery and supplier identification easier.',
      'To facilitate business connections across geographical boundaries.',
    ]
  );
  assert.equal(DEFAULT_MISSION_POINTS[1].includes('startups, and'), false);
});

test('LEGACY_SITE_CONFIG_KEYS matches the exact 12-key allowlist enforced by live firestore.rules', () => {
  assert.deepEqual(
    [...LEGACY_SITE_CONFIG_KEYS],
    [
      'banners',
      'featuredListingIds',
      'featuredCategorySlugs',
      'siteTitle',
      'siteTagline',
      'aboutContent',
      'marketplacePolicy',
      'logoText',
      'idleTimeoutMinutes',
      'financialModulesEnabled',
      'externalAuctionUrl',
      'updatedAt',
    ]
  );
  assert.equal(LEGACY_SITE_CONFIG_KEYS.length, 12);
  assert.equal(EXTENDED_BRANDING_KEYS.length, 5);
});

test('mergeSiteConfigWithDefaults preserves legacy live fields while filling missing/blank extended defaults', () => {
  const legacyRemote = {
    banners: [{ ...BASE_DEFAULTS.banners[0], id: 'live-1', headline: 'Live Banner' }],
    featuredListingIds: ['lst-live-1'],
    featuredCategorySlugs: ['copper'],
    siteTitle: 'GLOBAL E-MARKETPLACE',
    siteTagline: LEGACY_DEFAULT_SITE_TAGLINE,
    aboutContent: 'Existing custom live about text.',
    marketplacePolicy: 'Existing policy.',
    logoText: 'GLOBAL E-MARKETPLACE',
    idleTimeoutMinutes: 60,
    financialModulesEnabled: false,
    externalAuctionUrl: 'https://www.globaleauctions.in',
    updatedAt: '2026-10-01T00:00:00.000Z',
  };

  const merged = mergeSiteConfigWithDefaults(legacyRemote, BASE_DEFAULTS);
  assert.equal(merged.banners[0].id, 'live-1');
  assert.equal(merged.siteTagline, LEGACY_DEFAULT_SITE_TAGLINE);
  assert.equal(merged.aboutContent, 'Existing custom live about text.');
  assert.equal(merged.idleTimeoutMinutes, 60);
  assert.deepEqual(merged.brandTaglines, { ...DEFAULT_BRAND_TAGLINES });
  assert.equal(merged.visionTitle, DEFAULT_VISION_TITLE);
  assert.equal(merged.visionStatement, DEFAULT_VISION_STATEMENT);
  assert.equal(merged.missionTitle, DEFAULT_MISSION_TITLE);
  assert.deepEqual(merged.missionPoints, [...DEFAULT_MISSION_POINTS]);

  // Partial override and blank values fall back slot-by-slot
  const partial = mergeSiteConfigWithDefaults(
    {
      ...legacyRemote,
      brandTaglines: {
        hero: 'Custom Hero Line.',
        international: '   ',
      },
      visionStatement: '',
      missionPoints: ['   ', ''],
    },
    BASE_DEFAULTS
  );
  assert.equal(getResolvedBrandTaglines(partial).hero, 'Custom Hero Line.');
  assert.equal(
    getResolvedBrandTaglines(partial).international,
    DEFAULT_BRAND_TAGLINES.international
  );
  assert.equal(getResolvedVisionMission(partial).visionStatement, DEFAULT_VISION_STATEMENT);
  assert.deepEqual(getResolvedVisionMission(partial).missionPoints, [...DEFAULT_MISSION_POINTS]);
});

test('pickLegacySiteConfigFields strictly emits the 12 legacy keys and clamps field bounds', () => {
  const picked = pickLegacySiteConfigFields(
    {
      ...BASE_DEFAULTS,
      siteTitle: '   ',
      idleTimeoutMinutes: 9999,
      unknownExtraKey: 'must-strip',
    } as SiteConfig & { unknownExtraKey: string },
    BASE_DEFAULTS
  );

  assert.deepEqual(Object.keys(picked).sort(), [...LEGACY_SITE_CONFIG_KEYS].sort());
  assert.equal(picked.siteTitle, 'GLOBAL E-MARKETPLACE');
  assert.equal(picked.idleTimeoutMinutes, 1440);
  assert.equal(hasExtendedBrandingKeys(picked), false);
});

test('buildSiteConfigWritePayload keeps non-branding writes legacy-safe and prepares fallback for branding writes', () => {
  const legacyRemote = {
    banners: BASE_DEFAULTS.banners,
    featuredListingIds: ['lst-101'],
    featuredCategorySlugs: ['machinery'],
    siteTitle: 'GLOBAL E-MARKETPLACE',
    siteTagline: 'Custom Live Tagline',
    aboutContent: 'Live about.',
    marketplacePolicy: 'Live policy.',
    logoText: 'GLOBAL E-MARKETPLACE',
    idleTimeoutMinutes: 45,
    financialModulesEnabled: false,
    externalAuctionUrl: 'https://www.globaleauctions.in',
    updatedAt: '2026-10-01T00:00:00.000Z',
  };

  // 1. Banners update against legacy remote stays strictly 12 keys and preserves live siteTagline
  const bannerPlan = buildSiteConfigWritePayload({
    baseDefaults: BASE_DEFAULTS,
    rawRemote: legacyRemote,
    updates: { banners: [{ ...BASE_DEFAULTS.banners[0], headline: 'Updated Slide' }] },
    nowIso: '2026-12-16T12:00:00.000Z',
  });
  assert.equal(bannerPlan.includeExtended, false);
  assert.deepEqual(Object.keys(bannerPlan.fullPayload).sort(), [...LEGACY_SITE_CONFIG_KEYS].sort());
  assert.equal(bannerPlan.fullPayload.siteTagline, 'Custom Live Tagline');
  assert.equal(bannerPlan.fullPayload.banners[0].headline, 'Updated Slide');

  // 2. Branding update against legacy remote includes extended in fullPayload and keeps legacyPayload strictly 12 keys
  const brandingPlan = buildSiteConfigWritePayload({
    baseDefaults: BASE_DEFAULTS,
    rawRemote: legacyRemote,
    updates: {
      aboutContent: 'Updated about.',
      visionStatement: 'Updated vision statement.',
      missionPoints: ['First point.', 'Second point.'],
    },
    nowIso: '2026-12-16T12:05:00.000Z',
  });
  assert.equal(brandingPlan.remoteHasExtended, false);
  assert.equal(brandingPlan.updatesHasExtended, true);
  assert.equal(brandingPlan.includeExtended, true);
  assert.deepEqual(
    Object.keys(brandingPlan.legacyPayload).sort(),
    [...LEGACY_SITE_CONFIG_KEYS].sort()
  );
  assert.equal(brandingPlan.legacyPayload.aboutContent, 'Updated about.');
  assert.equal(brandingPlan.fullPayload.visionStatement, 'Updated vision statement.');
  assert.deepEqual(brandingPlan.fullPayload.missionPoints, ['First point.', 'Second point.']);

  // 3. Banners update against remote doc that already stores extended fields preserves them
  const remoteWithExtended = {
    ...legacyRemote,
    brandTaglines: { ...DEFAULT_BRAND_TAGLINES, hero: 'Persisted Custom Hero.' },
    visionTitle: 'Our Vision',
    visionStatement: 'Persisted Vision.',
    missionTitle: 'Our Mission',
    missionPoints: ['Persisted Mission 1.'],
  };
  const preservePlan = buildSiteConfigWritePayload({
    baseDefaults: BASE_DEFAULTS,
    rawRemote: remoteWithExtended,
    updates: { idleTimeoutMinutes: 90 },
  });
  assert.equal(preservePlan.remoteHasExtended, true);
  assert.equal(preservePlan.includeExtended, true);
  assert.equal(preservePlan.fullPayload.brandTaglines?.hero, 'Persisted Custom Hero.');
  assert.equal(preservePlan.fullPayload.visionStatement, 'Persisted Vision.');
  assert.equal(preservePlan.fullPayload.idleTimeoutMinutes, 90);
});

test('sanitizeBrandingFields clamps lengths, filters blanks, and bounds missionPoints to 1..10', () => {
  const sanitized = sanitizeBrandingFields({
    brandTaglines: {
      hero: 'A'.repeat(250),
      international: '  Trimmed  ',
      marketplace: 'Valid',
      registration: 'Valid',
      footer: 'Valid',
    },
    visionTitle: 'V'.repeat(150),
    visionStatement: 'S'.repeat(1500),
    missionTitle: 'M'.repeat(150),
    missionPoints: Array.from({ length: 14 }, (_, i) => `  ${'P'.repeat(400)}-${i}  `),
  });

  assert.equal(sanitized.brandTaglines.hero.length, BRANDING_LIMITS.taglineMax);
  assert.equal(sanitized.brandTaglines.international, 'Trimmed');
  assert.equal(sanitized.visionTitle.length, BRANDING_LIMITS.titleMax);
  assert.equal(sanitized.visionStatement.length, BRANDING_LIMITS.visionMax);
  assert.equal(sanitized.missionTitle.length, BRANDING_LIMITS.titleMax);
  assert.equal(sanitized.missionPoints.length, BRANDING_LIMITS.missionPointsMax);
  assert.equal(sanitized.missionPoints[0].length, BRANDING_LIMITS.missionPointMax);

  const restored = sanitizeBrandingFields({ missionPoints: [] });
  assert.equal(areBrandingFieldsEqual(restored, DEFAULT_BRANDING_CONTENT), true);
});

test('hasCustomExtendedBranding and isFirestorePermissionDeniedError behave accurately', () => {
  assert.equal(hasCustomExtendedBranding({}), false);
  assert.equal(
    hasCustomExtendedBranding({
      brandTaglines: { ...DEFAULT_BRAND_TAGLINES },
      visionTitle: DEFAULT_VISION_TITLE,
      visionStatement: DEFAULT_VISION_STATEMENT,
      missionTitle: DEFAULT_MISSION_TITLE,
      missionPoints: [...DEFAULT_MISSION_POINTS],
    }),
    false
  );
  assert.equal(
    hasCustomExtendedBranding({
      brandTaglines: { hero: 'Edited Hero.' },
    }),
    true
  );
  assert.equal(hasCustomExtendedBranding({ visionStatement: 'Edited Vision.' }), true);
  assert.equal(hasCustomExtendedBranding({ missionPoints: ['Only one.'] }), true);

  assert.equal(isFirestorePermissionDeniedError({ code: 'permission-denied' }), true);
  assert.equal(isFirestorePermissionDeniedError({ code: 'firestore/permission-denied' }), true);
  assert.equal(
    isFirestorePermissionDeniedError(new Error('Missing or insufficient permissions.')),
    true
  );
  assert.equal(isFirestorePermissionDeniedError(new Error('Network offline')), false);
  assert.equal(isFirestorePermissionDeniedError(null), false);
});

test('Candidate firestore.phase2.rules permits the 5 branding fields while live firestore.rules remains untouched', () => {
  const root = process.cwd();
  const liveRules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const phase2Rules = fs.readFileSync(path.join(root, 'firestore.phase2.rules'), 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8'));

  for (const key of EXTENDED_BRANDING_KEYS) {
    assert.equal(liveRules.includes(`'${key}'`), false, `Live firestore.rules must not contain ${key}`);
    assert.equal(
      phase2Rules.includes(`'${key}'`),
      true,
      `Candidate firestore.phase2.rules must allow ${key}`
    );
    assert.ok(
      blueprint.entities?.SiteConfigDoc?.properties?.[key],
      `firebase-blueprint.json SiteConfigDoc must define ${key}`
    );
  }
  assert.equal(phase2Rules.includes('function isValidBrandTaglinesMap'), true);
  assert.equal(phase2Rules.includes('function isValidMissionPointList'), true);
});
