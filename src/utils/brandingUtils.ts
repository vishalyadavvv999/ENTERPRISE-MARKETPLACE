import type { BrandTaglines, SiteConfig } from '../types';

export type BrandTaglineSlot = keyof BrandTaglines;

export const BRAND_TAGLINE_SLOTS: readonly BrandTaglineSlot[] = [
  'hero',
  'international',
  'marketplace',
  'registration',
  'footer',
] as const;

export const BRAND_TAGLINE_META: readonly {
  key: BrandTaglineSlot;
  number: number;
  label: string;
  placement: string;
}[] = [
  {
    key: 'hero',
    number: 1,
    label: 'Tagline 1 — Main Homepage Hero Banner',
    placement: 'Displayed across the main homepage hero carousel.',
  },
  {
    key: 'international',
    number: 2,
    label: 'Tagline 2 — International Trade & Exporters Section',
    placement: 'Displayed under International Business Opportunities on the homepage.',
  },
  {
    key: 'marketplace',
    number: 3,
    label: 'Tagline 3 — Marketplace & Product Discovery Section',
    placement: 'Displayed under Featured Industrial Products and the Marketplace catalogue header.',
  },
  {
    key: 'registration',
    number: 4,
    label: 'Tagline 4 — Buyer & Seller Registration Section',
    placement: 'Displayed on the Registration page and the homepage onboarding section.',
  },
  {
    key: 'footer',
    number: 5,
    label: 'Tagline 5 — Footer Call-to-Action Strip',
    placement: 'Displayed as the primary headline in the global footer call-to-action strip.',
  },
] as const;

export const DEFAULT_BRAND_TAGLINES: Readonly<BrandTaglines> = Object.freeze({
  hero: 'One Marketplace. Endless Business Opportunities.',
  international: 'Connecting Buyers and Sellers Worldwide.',
  marketplace: 'Where Businesses Meet Opportunities.',
  registration: 'Discover Products. Connect Businesses. Grow Globally.',
  footer: 'Your Gateway to a World of Trade.',
});

export const DEFAULT_VISION_TITLE = 'Our Vision';

export const DEFAULT_VISION_STATEMENT =
  'To develop a dynamic and inclusive global marketplace that connects businesses, facilitates trade and creates opportunities for buyers and sellers across the world.';

export const DEFAULT_MISSION_TITLE = 'Our Mission';

export const DEFAULT_MISSION_POINTS: readonly string[] = Object.freeze([
  'To provide a common digital platform for buyers and sellers.',
  'To encourage manufacturers, MSMEs, startups and traders to showcase their products.',
  'To make product discovery and supplier identification easier.',
  'To facilitate business connections across geographical boundaries.',
]);

export const LEGACY_DEFAULT_SITE_TAGLINE =
  'Free Industrial & International B2B Trade Directory for Buyers, Sellers & Exporters';

export interface BrandingContentFields {
  brandTaglines: BrandTaglines;
  visionTitle: string;
  visionStatement: string;
  missionTitle: string;
  missionPoints: string[];
}

export const DEFAULT_BRANDING_CONTENT: BrandingContentFields = {
  brandTaglines: { ...DEFAULT_BRAND_TAGLINES },
  visionTitle: DEFAULT_VISION_TITLE,
  visionStatement: DEFAULT_VISION_STATEMENT,
  missionTitle: DEFAULT_MISSION_TITLE,
  missionPoints: [...DEFAULT_MISSION_POINTS],
};

export const BRANDING_LIMITS = {
  taglineMax: 160,
  titleMax: 100,
  visionMax: 1200,
  missionPointMax: 320,
  missionPointsMin: 1,
  missionPointsMax: 10,
} as const;

/**
 * Exact 12-key allowlist enforced by the currently deployed live firestore.rules
 * for `siteConfig/main`. Never widen this list until updated rules are deployed.
 */
export const LEGACY_SITE_CONFIG_KEYS = [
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
] as const;

export type LegacySiteConfigKey = (typeof LEGACY_SITE_CONFIG_KEYS)[number];
export type LegacySiteConfigPayload = Pick<SiteConfig, LegacySiteConfigKey>;

export const EXTENDED_BRANDING_KEYS = [
  'brandTaglines',
  'visionTitle',
  'visionStatement',
  'missionTitle',
  'missionPoints',
] as const;

export type ExtendedBrandingKey = (typeof EXTENDED_BRANDING_KEYS)[number];

const EXTENDED_KEY_SET = new Set<string>(EXTENDED_BRANDING_KEYS);

function clampTrimmed(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function clampNonEmpty(value: unknown, maxLen: number, fallback: string): string {
  const cleaned = clampTrimmed(value, maxLen);
  return cleaned.length > 0 ? cleaned : fallback.slice(0, maxLen);
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function hasExtendedBrandingKeys(obj: unknown): boolean {
  if (!isPlainObject(obj)) return false;
  return Object.keys(obj).some((key) => EXTENDED_KEY_SET.has(key) && obj[key] !== undefined);
}

export function getResolvedBrandTaglines(
  source?: Partial<Pick<SiteConfig, 'brandTaglines'>> | Record<string, unknown> | null
): BrandTaglines {
  const rawMap = isPlainObject(source?.brandTaglines)
    ? (source.brandTaglines as Record<string, unknown>)
    : {};

  return {
    hero: clampNonEmpty(rawMap.hero, BRANDING_LIMITS.taglineMax, DEFAULT_BRAND_TAGLINES.hero),
    international: clampNonEmpty(
      rawMap.international,
      BRANDING_LIMITS.taglineMax,
      DEFAULT_BRAND_TAGLINES.international
    ),
    marketplace: clampNonEmpty(
      rawMap.marketplace,
      BRANDING_LIMITS.taglineMax,
      DEFAULT_BRAND_TAGLINES.marketplace
    ),
    registration: clampNonEmpty(
      rawMap.registration,
      BRANDING_LIMITS.taglineMax,
      DEFAULT_BRAND_TAGLINES.registration
    ),
    footer: clampNonEmpty(
      rawMap.footer,
      BRANDING_LIMITS.taglineMax,
      DEFAULT_BRAND_TAGLINES.footer
    ),
  };
}

export interface ResolvedVisionMission {
  visionTitle: string;
  visionStatement: string;
  missionTitle: string;
  missionPoints: string[];
}

export function sanitizeMissionPoints(
  value: unknown,
  fallback: readonly string[] = DEFAULT_MISSION_POINTS
): string[] {
  if (!Array.isArray(value)) {
    return fallback.slice(0, BRANDING_LIMITS.missionPointsMax).map((p) => p.slice(0, BRANDING_LIMITS.missionPointMax));
  }
  const cleaned = value
    .map((item) => clampTrimmed(item, BRANDING_LIMITS.missionPointMax))
    .filter((item) => item.length > 0)
    .slice(0, BRANDING_LIMITS.missionPointsMax);

  if (cleaned.length < BRANDING_LIMITS.missionPointsMin) {
    return fallback.slice(0, BRANDING_LIMITS.missionPointsMax).map((p) => p.slice(0, BRANDING_LIMITS.missionPointMax));
  }
  return cleaned;
}

export function getResolvedVisionMission(
  source?: Partial<
    Pick<SiteConfig, 'visionTitle' | 'visionStatement' | 'missionTitle' | 'missionPoints'>
  > | Record<string, unknown> | null
): ResolvedVisionMission {
  return {
    visionTitle: clampNonEmpty(
      source?.visionTitle,
      BRANDING_LIMITS.titleMax,
      DEFAULT_VISION_TITLE
    ),
    visionStatement: clampNonEmpty(
      source?.visionStatement,
      BRANDING_LIMITS.visionMax,
      DEFAULT_VISION_STATEMENT
    ),
    missionTitle: clampNonEmpty(
      source?.missionTitle,
      BRANDING_LIMITS.titleMax,
      DEFAULT_MISSION_TITLE
    ),
    missionPoints: sanitizeMissionPoints(source?.missionPoints, DEFAULT_MISSION_POINTS),
  };
}

export function sanitizeBrandingFields(
  input?: Partial<BrandingContentFields> | Record<string, unknown> | null,
  fallback?: Partial<BrandingContentFields> | null
): BrandingContentFields {
  const baseTaglines = getResolvedBrandTaglines(fallback ?? undefined);
  const baseVm = getResolvedVisionMission(fallback ?? undefined);
  const rawMap = isPlainObject(input?.brandTaglines)
    ? (input.brandTaglines as Record<string, unknown>)
    : {};

  return {
    brandTaglines: {
      hero: clampNonEmpty(rawMap.hero, BRANDING_LIMITS.taglineMax, baseTaglines.hero),
      international: clampNonEmpty(
        rawMap.international,
        BRANDING_LIMITS.taglineMax,
        baseTaglines.international
      ),
      marketplace: clampNonEmpty(
        rawMap.marketplace,
        BRANDING_LIMITS.taglineMax,
        baseTaglines.marketplace
      ),
      registration: clampNonEmpty(
        rawMap.registration,
        BRANDING_LIMITS.taglineMax,
        baseTaglines.registration
      ),
      footer: clampNonEmpty(rawMap.footer, BRANDING_LIMITS.taglineMax, baseTaglines.footer),
    },
    visionTitle: clampNonEmpty(input?.visionTitle, BRANDING_LIMITS.titleMax, baseVm.visionTitle),
    visionStatement: clampNonEmpty(
      input?.visionStatement,
      BRANDING_LIMITS.visionMax,
      baseVm.visionStatement
    ),
    missionTitle: clampNonEmpty(
      input?.missionTitle,
      BRANDING_LIMITS.titleMax,
      baseVm.missionTitle
    ),
    missionPoints:
      input?.missionPoints !== undefined
        ? sanitizeMissionPoints(input.missionPoints, baseVm.missionPoints)
        : [...baseVm.missionPoints],
  };
}

/**
 * Non-destructively merges a remote/partial SiteConfig document with defaults.
 * Preserves all existing live legacy fields (including older siteTagline values)
 * while filling any missing or blank extended branding slots from official defaults.
 */
export function mergeSiteConfigWithDefaults(
  rawDoc: Partial<SiteConfig> | Record<string, unknown> | null | undefined,
  baseDefaults: SiteConfig
): SiteConfig {
  const remote = isPlainObject(rawDoc) ? (rawDoc as Partial<SiteConfig>) : {};
  const mergedBranding = sanitizeBrandingFields(remote, baseDefaults);

  return {
    ...baseDefaults,
    ...remote,
    banners:
      Array.isArray(remote.banners) && remote.banners.length > 0
        ? remote.banners
        : baseDefaults.banners,
    featuredListingIds: Array.isArray(remote.featuredListingIds)
      ? remote.featuredListingIds
      : baseDefaults.featuredListingIds,
    featuredCategorySlugs: Array.isArray(remote.featuredCategorySlugs)
      ? remote.featuredCategorySlugs
      : baseDefaults.featuredCategorySlugs,
    siteTitle: clampNonEmpty(remote.siteTitle, 160, baseDefaults.siteTitle),
    siteTagline:
      typeof remote.siteTagline === 'string' && remote.siteTagline.trim().length > 0
        ? remote.siteTagline.trim().slice(0, 400)
        : baseDefaults.siteTagline,
    aboutContent:
      typeof remote.aboutContent === 'string' ? remote.aboutContent : baseDefaults.aboutContent,
    marketplacePolicy:
      typeof remote.marketplacePolicy === 'string'
        ? remote.marketplacePolicy
        : baseDefaults.marketplacePolicy,
    logoText:
      typeof remote.logoText === 'string' && remote.logoText.trim().length > 0
        ? remote.logoText.trim().slice(0, 120)
        : baseDefaults.logoText,
    idleTimeoutMinutes:
      typeof remote.idleTimeoutMinutes === 'number' && Number.isFinite(remote.idleTimeoutMinutes)
        ? Math.min(1440, Math.max(5, Math.round(remote.idleTimeoutMinutes)))
        : baseDefaults.idleTimeoutMinutes,
    financialModulesEnabled:
      typeof remote.financialModulesEnabled === 'boolean'
        ? remote.financialModulesEnabled
        : Boolean(baseDefaults.financialModulesEnabled),
    externalAuctionUrl:
      typeof remote.externalAuctionUrl === 'string' && remote.externalAuctionUrl.trim().length > 0
        ? remote.externalAuctionUrl.trim().slice(0, 300)
        : baseDefaults.externalAuctionUrl,
    updatedAt:
      typeof remote.updatedAt === 'string' && remote.updatedAt.trim().length > 0
        ? remote.updatedAt
        : baseDefaults.updatedAt,
    brandTaglines: mergedBranding.brandTaglines,
    visionTitle: mergedBranding.visionTitle,
    visionStatement: mergedBranding.visionStatement,
    missionTitle: mergedBranding.missionTitle,
    missionPoints: mergedBranding.missionPoints,
  };
}

export function pickLegacySiteConfigFields(
  config: SiteConfig | (Partial<SiteConfig> & Record<string, unknown>),
  fallback?: SiteConfig
): LegacySiteConfigPayload {
  const source = fallback ? { ...fallback, ...config } : config;
  const payload: LegacySiteConfigPayload = {
    banners: Array.isArray(source.banners) ? source.banners.slice(0, 12) : [],
    featuredListingIds: Array.isArray(source.featuredListingIds)
      ? source.featuredListingIds.map(String).slice(0, 40)
      : [],
    featuredCategorySlugs: Array.isArray(source.featuredCategorySlugs)
      ? source.featuredCategorySlugs.map(String).slice(0, 40)
      : [],
    siteTitle: clampNonEmpty(source.siteTitle, 160, fallback?.siteTitle || 'GLOBAL E-MARKETPLACE'),
    siteTagline: clampTrimmed(
      source.siteTagline ?? fallback?.siteTagline ?? DEFAULT_BRAND_TAGLINES.hero,
      400
    ),
    aboutContent: clampTrimmed(source.aboutContent ?? fallback?.aboutContent ?? '', 3000),
    marketplacePolicy: clampTrimmed(
      source.marketplacePolicy ?? fallback?.marketplacePolicy ?? '',
      3000
    ),
    logoText: clampTrimmed(
      source.logoText ?? fallback?.logoText ?? 'GLOBAL E-MARKETPLACE',
      120
    ),
    idleTimeoutMinutes:
      typeof source.idleTimeoutMinutes === 'number' && Number.isFinite(source.idleTimeoutMinutes)
        ? Math.min(1440, Math.max(5, Math.round(source.idleTimeoutMinutes)))
        : fallback?.idleTimeoutMinutes ?? 45,
    financialModulesEnabled: Boolean(
      source.financialModulesEnabled ?? fallback?.financialModulesEnabled ?? false
    ),
    externalAuctionUrl: clampTrimmed(
      source.externalAuctionUrl ?? fallback?.externalAuctionUrl ?? 'https://www.globaleauctions.in',
      300
    ),
    updatedAt:
      typeof source.updatedAt === 'string' && source.updatedAt.trim().length > 0
        ? source.updatedAt
        : new Date().toISOString(),
  };

  return payload;
}

export interface SiteConfigWritePlan {
  remoteHasExtended: boolean;
  updatesHasExtended: boolean;
  includeExtended: boolean;
  legacyPayload: LegacySiteConfigPayload;
  fullPayload: LegacySiteConfigPayload & Partial<BrandingContentFields>;
  sanitizedExtended: BrandingContentFields;
}

export function buildSiteConfigWritePayload(params: {
  baseDefaults: SiteConfig;
  rawRemote: Record<string, unknown> | Partial<SiteConfig> | null | undefined;
  updates: Partial<SiteConfig>;
  nowIso?: string;
}): SiteConfigWritePlan {
  const { baseDefaults, rawRemote, updates, nowIso = new Date().toISOString() } = params;
  const remoteObj = isPlainObject(rawRemote) ? rawRemote : {};
  const remoteHasExtended = hasExtendedBrandingKeys(remoteObj);
  const updatesHasExtended = hasExtendedBrandingKeys(updates);
  const includeExtended = remoteHasExtended || updatesHasExtended;

  const existingMerged = mergeSiteConfigWithDefaults(remoteObj, baseDefaults);
  const combinedRaw: SiteConfig = {
    ...existingMerged,
    ...updates,
    updatedAt: nowIso,
  };

  const legacyPayload = pickLegacySiteConfigFields(combinedRaw, existingMerged);
  const sanitizedExtended = sanitizeBrandingFields(
    {
      brandTaglines: updates.brandTaglines
        ? { ...getResolvedBrandTaglines(existingMerged), ...updates.brandTaglines }
        : existingMerged.brandTaglines,
      visionTitle: updates.visionTitle ?? existingMerged.visionTitle,
      visionStatement: updates.visionStatement ?? existingMerged.visionStatement,
      missionTitle: updates.missionTitle ?? existingMerged.missionTitle,
      missionPoints: updates.missionPoints ?? existingMerged.missionPoints,
    },
    existingMerged
  );

  const fullPayload: LegacySiteConfigPayload & Partial<BrandingContentFields> = includeExtended
    ? {
        ...legacyPayload,
        brandTaglines: sanitizedExtended.brandTaglines,
        visionTitle: sanitizedExtended.visionTitle,
        visionStatement: sanitizedExtended.visionStatement,
        missionTitle: sanitizedExtended.missionTitle,
        missionPoints: sanitizedExtended.missionPoints,
      }
    : { ...legacyPayload };

  return {
    remoteHasExtended,
    updatesHasExtended,
    includeExtended,
    legacyPayload,
    fullPayload,
    sanitizedExtended,
  };
}

export function areBrandingFieldsEqual(
  a: BrandingContentFields,
  b: BrandingContentFields
): boolean {
  if (a.visionTitle !== b.visionTitle) return false;
  if (a.visionStatement !== b.visionStatement) return false;
  if (a.missionTitle !== b.missionTitle) return false;
  if (a.missionPoints.length !== b.missionPoints.length) return false;
  for (let i = 0; i < a.missionPoints.length; i += 1) {
    if (a.missionPoints[i] !== b.missionPoints[i]) return false;
  }
  for (const slot of BRAND_TAGLINE_SLOTS) {
    if (a.brandTaglines[slot] !== b.brandTaglines[slot]) return false;
  }
  return true;
}

/**
 * Returns true only when a raw Firestore `siteConfig/main` document actually
 * stores at least one extended branding field whose value differs from official defaults.
 */
export function hasCustomExtendedBranding(rawData: Record<string, unknown>): boolean {
  if (isPlainObject(rawData.brandTaglines)) {
    const rawMap = rawData.brandTaglines;
    for (const slot of BRAND_TAGLINE_SLOTS) {
      if (rawMap[slot] !== undefined && rawMap[slot] !== DEFAULT_BRAND_TAGLINES[slot]) {
        return true;
      }
    }
  } else if (rawData.brandTaglines !== undefined) {
    return true;
  }

  if (rawData.visionTitle !== undefined && rawData.visionTitle !== DEFAULT_VISION_TITLE) {
    return true;
  }
  if (
    rawData.visionStatement !== undefined &&
    rawData.visionStatement !== DEFAULT_VISION_STATEMENT
  ) {
    return true;
  }
  if (rawData.missionTitle !== undefined && rawData.missionTitle !== DEFAULT_MISSION_TITLE) {
    return true;
  }
  if (rawData.missionPoints !== undefined) {
    if (!Array.isArray(rawData.missionPoints)) return true;
    if (rawData.missionPoints.length !== DEFAULT_MISSION_POINTS.length) return true;
    for (let i = 0; i < DEFAULT_MISSION_POINTS.length; i += 1) {
      if (rawData.missionPoints[i] !== DEFAULT_MISSION_POINTS[i]) return true;
    }
  }

  return false;
}

export function isFirestorePermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    if (typeof error === 'string') {
      const lower = error.toLowerCase();
      return lower.includes('permission-denied') || lower.includes('missing or insufficient permissions');
    }
    return false;
  }
  const code = 'code' in error ? String((error as { code?: unknown }).code || '').toLowerCase() : '';
  if (code === 'permission-denied' || code.endsWith('/permission-denied')) {
    return true;
  }
  const message =
    'message' in error ? String((error as { message?: unknown }).message || '').toLowerCase() : '';
  return (
    message.includes('permission-denied') ||
    message.includes('missing or insufficient permissions')
  );
}
