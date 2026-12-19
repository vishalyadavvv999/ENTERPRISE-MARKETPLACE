import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { INDUSTRIAL_CATEGORIES } from '../data/categories';
import { INITIAL_LISTINGS } from '../data/mockListings';
import { INITIAL_AUCTIONS } from '../data/mockAuctions';
import { INITIAL_USERS } from '../data/mockUsers';
import type {
  ActivityLog,
  AdminContactInfo,
  BankAccountDetails,
  MonetizationSettings,
  PaymentGatewayConfig,
  SiteConfig,
  SubscriptionPlan,
  User,
  UserRole,
  UserSession,
} from '../types';
import {
  ROLE_DEFAULT_PERMISSIONS,
  isStaffRole,
  normalizeAccountStatus,
  normalizeUserRole,
} from '../utils/rbac';
import {
  buildOwnerPrivateContactBackfill,
  buildOwnerProfileBackfill,
  clampNonEmpty,
  firstNonEmptyString,
  resolveNewUserProfileDefaults,
  serializeByUid,
  waitForActiveAuthFlow,
} from '../utils/authSyncCoordinator';
import {
  DEFAULT_BRANDING_CONTENT,
  DEFAULT_BRAND_TAGLINES,
  pickLegacySiteConfigFields,
} from '../utils/brandingUtils';

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function toSafeId(raw: string, prefix = 'id'): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned && VALID_ID_REGEX.test(cleaned)) return cleaned;
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function makeRecordId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function clampStr(value: unknown, maxLen: number, fallback = ''): string {
  const str = typeof value === 'string' ? value.trim() : fallback;
  return str.slice(0, maxLen);
}

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Date) && !(value instanceof Timestamp)) {
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v !== undefined) {
          out[k] = stripUndefined(v);
        }
      }
      return out as T;
    }
  }
  return value;
}

export function toIsoString(val: unknown, fallback = new Date().toISOString()): string {
  if (typeof val === 'string' && val.trim()) return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'seconds' in val) {
    const secs = Number((val as { seconds: number }).seconds);
    if (Number.isFinite(secs)) return new Date(secs * 1000).toISOString();
  }
  return fallback;
}

export function requireCurrentFirebaseUser(): FirebaseUser {
  const current = auth.currentUser;
  if (!current || !VALID_ID_REGEX.test(current.uid)) {
    throw new Error('Authentication required. Please sign in to continue.');
  }
  return current;
}

export const DEFAULT_SITE_CONFIG_DOC: SiteConfig = {
  banners: [
    {
      id: 'factory',
      imageUrl: '/src/assets/images/hero_slide_factory_1796888078330.jpg',
      alt: 'Modern industrial manufacturing plant floor with steel trusses and assembly lines',
      themeLabel: 'Industrial Manufacturing & Plant Supply',
      headline: 'Global Industrial Marketplace for Smarter B2B Trade',
      description:
        'Direct B2B sourcing for manufacturers, exporters, buyers, and industrial suppliers across domestic and international trade corridors.',
      ctaLabel: 'Browse Marketplace',
      ctaTo: '/marketplace',
      active: true,
    },
    {
      id: 'machinery',
      imageUrl: '/src/assets/images/hero_slide_machinery_1796888078320.jpg',
      alt: 'Heavy industrial CNC machining centers and precision lathes on an engineering shop floor',
      themeLabel: 'Heavy Industrial Machinery & CNC Equipment',
      headline: 'Precision CNC, Lathes & Production Machinery',
      description:
        'Discover operational CNC turning centers, VMC mills, hydraulic presses, and complete plant lines directly from verified manufacturers.',
      ctaLabel: 'Explore Machinery',
      ctaTo: '/marketplace?type=machinery',
      active: true,
    },
    {
      id: 'scrap',
      imageUrl: '/src/assets/images/hero_slide_scrap_1796888077945.jpg',
      alt: 'Organized steel, copper, and aluminium metal scrap yard with sorted coils and ingots',
      themeLabel: 'Steel & Metal Scrap Materials',
      headline: 'Direct Mill & Foundry Scrap Exchange',
      description:
        'Trade CRCA steel bundles, HMS-1/2 structural scrap, Millberry copper, and 6063 aluminium ingots with transparent pricing and direct seller contact.',
      ctaLabel: 'Browse Metal Scrap',
      ctaTo: '/marketplace?type=scrap',
      active: true,
    },
    {
      id: 'electrical',
      imageUrl: '/src/assets/images/hero_slide_electrical_1796892870132.jpg',
      alt: 'Industrial electrical substation transformers, HT switchgear panels, armoured copper cables, and induction motors',
      themeLabel: 'Industrial Electrical Equipment & Cables',
      headline: 'Power Transformers, Switchgear & Armoured Cables',
      description:
        'Source tested HT/LT panels, distribution transformers, induction motors, and surplus XLPE copper cable lots for turnkey industrial projects.',
      ctaLabel: 'Explore Electrical',
      ctaTo: '/marketplace?category=electrical-items',
      active: true,
    },
    {
      id: 'logistics',
      imageUrl: '/src/assets/images/hero_slide_warehouse_1796888079462.jpg',
      alt: 'Industrial warehousing and international export logistics hub with crated equipment and forklifts',
      themeLabel: 'International Logistics & Export Corridors',
      headline: 'Global Warehousing, Freight & Export Trade',
      description:
        'Trade FOB, CIF, EXW, and domestic container lots across India, UAE, Europe, and Southeast Asia with verified GST and IEC company profiles.',
      ctaLabel: 'Explore Global Trade',
      ctaTo: '/marketplace?exporterOnly=true',
      active: true,
    },
  ],
  featuredListingIds: ['lst-101', 'lst-102', 'lst-103', 'lst-104'],
  featuredCategorySlugs: [
    'machinery',
    'hms-scrap',
    'copper',
    'aluminium',
    'electrical-items',
    'stainless-steel',
    'factory-equipment',
    'construction-equipment',
  ],
  siteTitle: 'GLOBAL E-MARKETPLACE',
  siteTagline: DEFAULT_BRAND_TAGLINES.hero,
  aboutContent:
    'GLOBAL E-MARKETPLACE connects manufacturers, industrial suppliers, scrap recyclers, traders, and global buyers on an intuitive, free-launch B2B discovery and quotation platform.',
  marketplacePolicy:
    'During the initial launch phase, posting products, browsing verified suppliers, sending enquiries, and submitting RFQs/quotations remain 100% free.',
  logoText: 'GLOBAL E-MARKETPLACE',
  idleTimeoutMinutes: 45,
  financialModulesEnabled: false,
  externalAuctionUrl: 'https://www.globaleauctions.in',
  updatedAt: new Date().toISOString(),
  brandTaglines: { ...DEFAULT_BRANDING_CONTENT.brandTaglines },
  visionTitle: DEFAULT_BRANDING_CONTENT.visionTitle,
  visionStatement: DEFAULT_BRANDING_CONTENT.visionStatement,
  missionTitle: DEFAULT_BRANDING_CONTENT.missionTitle,
  missionPoints: [...DEFAULT_BRANDING_CONTENT.missionPoints],
};

export const DEFAULT_MONETIZATION_DOC: MonetizationSettings = {
  freeLaunchPhase: true,
  financialModulesEnabled: false,
  listingFeesEnabled: false,
  subscriptionsEnabled: false,
  commissionsEnabled: false,
  standardListingFee: 0,
  commissionRatePercent: 0,
  siteBannerText:
    'FREE Launch Phase: Zero Listing Fees, Zero Commissions & Unlimited Free Industrial Buy & Sell Ads across India & Global Trade',
  freeListingLimit: 9999,
  transactionFeePercent: 0,
  forwardAuctionFeePercent: 2.5,
  reverseAuctionFeePercent: 2.0,
  scrapAuctionFeePercent: 2.5,
  machineryAuctionFeePercent: 2.0,
  auctionListingSetupFeeINR: 4999,
  boostToTopPriceINR: 499,
  boostDurationDays: 7,
  featuredListingPriceINR: 1499,
  featuredDurationDays: 30,
  sponsoredSearchPriceINR: 3499,
  adBannerPriceINR: 7999,
};

export const DEFAULT_CONTACT_INFO_DOC: AdminContactInfo = {
  contactPersonName: 'GLOBAL E-AUCTION Support Desk',
  phone: '9650516701',
  whatsappNumber: '919650516701',
  email: 'globaleauction47@gmail.com',
  address:
    'Global E-Auction Pvt. Ltd., S-10, Star City Mall, District Centre, Mayur Vihar Phase-I Extension, New Delhi – 110091, India',
  operatingHours: 'Monday – Saturday, 09:30 AM to 06:30 PM IST',
  enablePhone: true,
  enableWhatsapp: true,
  enableEmail: true,
  isApproved: true,
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_PAYMENT_CONFIG_DOC: PaymentGatewayConfig = {
  provider: 'Manual Invoice / NEFT',
  enabled: true,
  publicKeyOrMerchantId: '',
  upiId: '',
  bankDetails:
    'Payable via Corporate NEFT / RTGS Invoice issued by GLOBAL E-AUCTION PRIVATE LIMITED after Admin confirmation.',
  gstBillingNote: '18% GST extra as applicable on subscription & promotion packages.',
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan-free',
    code: 'FREE-SELLER',
    name: 'Free Seller Account',
    tagline: 'Zero-fee industrial marketplace onboarding up to free listing quota',
    targetAudience: 'Manufacturers, Scrap Dealers & Machinery Owners',
    planCategory: 'seller_membership',
    revenueType: 'seller_subscription',
    priceMonthlyINR: 0,
    billingLabel: '100% Free Starter',
    durationDays: 365,
    features: [
      'Publish up to 10 active industrial listings free',
      'Upload product photographs & technical specs',
      'Receive direct buyer inquiries & quotation requests',
      'Zero commission on free direct classified deals',
    ],
    maxActiveListings: 10,
    featuredSlots: 0,
    extraListingCredits: 0,
    isActive: true,
    isPopular: false,
  },
  {
    id: 'plan-basic-seller',
    code: 'BASIC-SELLER',
    name: 'Basic Seller Membership',
    tagline: 'Expand active SKU capacity with GST quotation & direct lead routing',
    targetAudience: 'Growing Industrial Suppliers & Scrap Traders',
    planCategory: 'seller_membership',
    revenueType: 'seller_subscription',
    priceMonthlyINR: 999,
    billingLabel: 'per month + GST',
    durationDays: 30,
    features: [
      'Up to 35 active industrial product listings',
      '1 Featured listing credit included monthly',
      'Full access to open Buyer Purchase Requirements',
      'GST Tax Invoice issued automatically',
    ],
    maxActiveListings: 35,
    featuredSlots: 1,
    extraListingCredits: 0,
    isActive: true,
  },
  {
    id: 'plan-premium-seller',
    code: 'PREM-SELLER',
    name: 'Premium Seller Membership',
    tagline: 'Higher buyer visibility, priority RFQ routing & bulk Excel ingestion',
    targetAudience: 'Regular Scrap & Machinery Suppliers',
    planCategory: 'seller_membership',
    revenueType: 'seller_subscription',
    priceMonthlyINR: 2499,
    billingLabel: 'per month + GST',
    durationDays: 30,
    features: [
      'Up to 100 active industrial listings',
      '3 Featured listing slots included monthly',
      'Priority placement in category searches',
      'Bulk Excel (.xlsx) catalogue uploader included',
    ],
    maxActiveListings: 100,
    featuredSlots: 3,
    extraListingCredits: 0,
    isActive: true,
    isPopular: true,
  },
  {
    id: 'plan-enterprise-seller',
    code: 'ENT-SELLER',
    name: 'Enterprise Seller Membership',
    tagline: 'Multi-plant OEM liquidation suite with sponsored exposure & dedicated desk',
    targetAudience: 'Large Plants, OEMs & National Recyclers',
    planCategory: 'enterprise',
    revenueType: 'enterprise_package',
    priceMonthlyINR: 14999,
    billingLabel: 'per quarter + GST',
    durationDays: 90,
    features: [
      'Unlimited marketplace listings across plant locations',
      '12 Featured + 4 Homepage Spotlight placements',
      'Fast-track Verified Business Profile & priority inspection',
      'Dedicated Global E-Auction liquidation & freight desk',
    ],
    maxActiveListings: 500,
    featuredSlots: 12,
    verifiedBadgeIncluded: true,
    isActive: true,
  },
  {
    id: 'plan-free-buyer',
    code: 'FREE-BUYER',
    name: 'Free Buyer Account',
    tagline: 'Browse verified industrial machinery, scrap & surplus free',
    targetAudience: 'Foundries, Processors & Plant Procurement Teams',
    planCategory: 'buyer_membership',
    revenueType: 'buyer_membership',
    priceMonthlyINR: 0,
    billingLabel: 'Always Free',
    durationDays: 365,
    features: [
      'Search & compare industrial machinery and scrap',
      'Send direct buyer inquiries & quotation requests',
      'Track saved searches & category price alerts',
    ],
    maxActiveListings: 10,
    featuredSlots: 0,
    isActive: true,
  },
  {
    id: 'plan-premium-buyer',
    code: 'PREM-BUYER',
    name: 'Premium Buyer Membership',
    tagline: 'Priority supplier inquiries, verified-supplier discovery & bulk RFQ boost',
    targetAudience: 'Corporate Procurement Teams & Bulk Importers',
    planCategory: 'buyer_membership',
    revenueType: 'buyer_membership',
    priceMonthlyINR: 1999,
    billingLabel: 'per month + GST',
    durationDays: 30,
    features: [
      'Priority Buyer badge on all RFQs & direct seller inquiries',
      'Verified Supplier Discovery filters & direct KYC insights',
      'Bulk Purchase Requirement priority broadcast to suppliers',
      'Unlimited saved search alerts & comparison matrices',
    ],
    maxActiveListings: 25,
    featuredSlots: 0,
    priorityInquiryAccess: true,
    isActive: true,
    isPopular: true,
  },
  {
    id: 'plan-extra-listings',
    code: 'ADD-ADS-15',
    name: 'Paid Additional Listing Pack (+15 Ads)',
    tagline: 'Unlock 15 extra active listing credits beyond your free quota',
    targetAudience: 'Dealers Exceeding Free Active Listing Quota',
    planCategory: 'listing_package',
    revenueType: 'listing_package',
    priceMonthlyINR: 799,
    billingLabel: 'one-time pack (90 days)',
    durationDays: 90,
    features: [
      '+15 additional active product listing credits',
      'Stacks cleanly on top of Free or Basic plans',
      'Ideal for seasonal yard clearance or surplus stock',
    ],
    maxActiveListings: 15,
    featuredSlots: 0,
    extraListingCredits: 15,
    isActive: true,
  },
  {
    id: 'plan-bulk',
    code: 'BULK-PACK',
    name: 'Bulk Listing Packages (300 SKUs)',
    tagline: 'Designed for multi-plant OEMs & large surplus inventories',
    targetAudience: 'Multi-Location Factories & Surplus Liquidators',
    planCategory: 'bulk_package',
    revenueType: 'listing_package',
    priceMonthlyINR: 5999,
    billingLabel: 'per month + GST',
    durationDays: 30,
    features: [
      'Up to 300 active SKU/lot listings across plants',
      '+300 bulk listing credits with Excel (.xlsx) validation',
      'Multi-lot auction conversion support via Global E-Auction',
    ],
    maxActiveListings: 300,
    featuredSlots: 8,
    extraListingCredits: 300,
    isActive: true,
  },
];

export function combineFirestoreUser(
  uid: string,
  profileData: Record<string, unknown>,
  privateData?: Record<string, unknown>,
  adminData?: Record<string, unknown>,
  options?: { fbUser?: FirebaseUser | null; enforceTrustedAdmin?: boolean }
): User {
  const hasAdminRole = typeof adminData?.role === 'string' && adminData.role.trim().length > 0;
  const normalizedAdminRole = hasAdminRole ? normalizeUserRole(adminData?.role) : undefined;
  const normalizedProfileRole = normalizeUserRole(profileData.role, 'buyer');

  let role: UserRole;
  if (normalizedAdminRole && isStaffRole(normalizedAdminRole)) {
    role = normalizedAdminRole;
  } else if (options?.enforceTrustedAdmin && isStaffRole(normalizedProfileRole)) {
    // Never grant Admin/Staff portal access from a plain users/{uid} label without an /admins/{uid} record
    role = 'buyer';
  } else {
    role = normalizedProfileRole;
  }

  const permissions = Array.isArray(adminData?.permissions)
    ? (adminData.permissions as User['permissions'])
    : isStaffRole(role) && Array.isArray(profileData.permissions)
    ? (profileData.permissions as User['permissions'])
    : isStaffRole(role)
    ? ROLE_DEFAULT_PERMISSIONS[role]
    : undefined;

  const bankRaw = privateData?.bankAccount as BankAccountDetails | undefined;

  return {
    id: uid,
    name: firstNonEmptyString(profileData.displayName, profileData.name, 'Enterprise Member').slice(
      0,
      120
    ),
    email: firstNonEmptyString(privateData?.email, adminData?.email, profileData.email)
      .slice(0, 160)
      .toLowerCase(),
    phone: clampStr(privateData?.phone, 32, ''),
    companyName: firstNonEmptyString(
      profileData.companyName,
      profileData.company,
      'Enterprise Business'
    ).slice(0, 160),
    gstin: clampStr(privateData?.gstin, 20, ''),
    pan: clampStr(privateData?.pan, 16, ''),
    city: clampStr(profileData.city, 80, ''),
    state: clampStr(profileData.state, 80, ''),
    country: firstNonEmptyString(profileData.country, 'India').slice(0, 80),
    isExporter: Boolean(profileData.isExporter),
    iecCode: clampStr(profileData.iecCode, 32, '') || undefined,
    exportMarkets: Array.isArray(profileData.exportMarkets)
      ? (profileData.exportMarkets as string[])
      : [],
    role,
    status: normalizeAccountStatus(profileData.status, isStaffRole(role) ? 'verified' : 'pending'),
    verificationStatus:
      (profileData.verificationStatus as User['verificationStatus']) ||
      (isStaffRole(role) ? 'approved' : 'unverified'),
    joinedDate:
      clampStr(profileData.joinedDate, 32, '') ||
      toIsoString(profileData.createdAt).slice(0, 10),
    lastLoginAt: clampStr(profileData.lastLoginAt, 64, '') || undefined,
    lastActiveAt: clampStr(profileData.lastActiveAt, 64, '') || undefined,
    emdBalance: typeof profileData.emdBalance === 'number' ? profileData.emdBalance : 0,
    businessType: clampStr(profileData.businessType, 160, '') || undefined,
    yearEstablished: clampStr(profileData.yearEstablished, 10, '') || undefined,
    aboutCompany: clampStr(profileData.aboutCompany, 1500, '') || undefined,
    categoriesHandled: Array.isArray(profileData.categoriesHandled)
      ? (profileData.categoriesHandled as string[])
      : [],
    subscriptionPlanId: clampStr(profileData.subscriptionPlanId, 64, '') || 'plan-free',
    subscriptionPlanName:
      clampStr(profileData.subscriptionPlanName, 120, '') || 'Free Marketplace Plan',
    isFeaturedProfile: Boolean(profileData.featuredProfile ?? profileData.isFeaturedProfile),
    permissions,
    bankAccount: bankRaw,
  };
}

const repairedPrivateContactUids = new Set<string>();

export async function hydrateUserFromFirestore(
  uid: string,
  fbUser?: FirebaseUser | null,
  options?: { allowCreateIfMissing?: boolean }
): Promise<User | null> {
  if (!VALID_ID_REGEX.test(uid)) return null;
  const userPath = `users/${uid}`;
  const isCurrentSession = Boolean(fbUser && fbUser.uid === uid);

  try {
    const [userSnap, privateSnap, adminSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDoc(doc(db, 'users', uid, 'private', 'contact')).catch(() => null),
      getDoc(doc(db, 'admins', uid)).catch(() => null),
    ]);

    if (!userSnap.exists()) {
      if (isCurrentSession && fbUser && options?.allowCreateIfMissing !== false) {
        return ensureUserDocsInFirestore(fbUser);
      }
      return null;
    }

    const userData = userSnap.data();

    // One-time best-effort repair when users/{uid} exists without private/contact
    // so the user's email appears in Admin User Management without requiring re-login.
    if (
      isCurrentSession &&
      fbUser &&
      privateSnap &&
      !privateSnap.exists() &&
      !repairedPrivateContactUids.has(uid)
    ) {
      repairedPrivateContactUids.add(uid);
      const fallbackEmail = firstNonEmptyString(
        fbUser.email,
        userData.email,
        `${uid}@users.globaleauctions.in`
      )
        .slice(0, 160)
        .toLowerCase();
      if (fallbackEmail.length >= 3) {
        await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
          uid,
          email: fallbackEmail,
          phone: '',
          gstin: '',
          pan: '',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }

    const combined = combineFirestoreUser(
      uid,
      userData,
      privateSnap?.exists() ? privateSnap.data() : undefined,
      adminSnap?.exists() ? adminSnap.data() : undefined,
      {
        fbUser: isCurrentSession ? fbUser : undefined,
        enforceTrustedAdmin: isCurrentSession,
      }
    );
    if (!combined.email && isCurrentSession && fbUser?.email) {
      combined.email = fbUser.email.toLowerCase();
    }
    return combined;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export interface EnsureUserProfileInput {
  name?: string;
  email?: string;
  phone?: string;
  companyName?: string;
  gstin?: string;
  pan?: string;
  city?: string;
  state?: string;
  country?: string;
  isExporter?: boolean;
  iecCode?: string;
  exportMarkets?: string[];
  role?: UserRole;
  businessType?: string;
}

export async function ensureUserDocsInFirestore(
  fbUser: FirebaseUser,
  input?: EnsureUserProfileInput,
  options?: { insideAuthFlow?: boolean; onCreated?: () => void }
): Promise<User> {
  const uid = fbUser.uid;
  if (!VALID_ID_REGEX.test(uid)) {
    throw new Error('Invalid Firebase UID.');
  }

  // Wait for any active explicit registration/sign-in flow before creating a bare doc
  if (!options?.insideAuthFlow) {
    await waitForActiveAuthFlow();
  }

  return serializeByUid(uid, async () => {
    const userRef = doc(db, 'users', uid);
    const privateRef = doc(db, 'users', uid, 'private', 'contact');
    const adminRef = doc(db, 'admins', uid);

    let existingUserSnap;
    let existingAdminSnap;
    try {
      [existingUserSnap, existingAdminSnap] = await Promise.all([
        getDoc(userRef),
        getDoc(adminRef).catch(() => null),
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }

    // Strictly UID-based: never auto-create /admins/{uid} or escalate based on email.
    const authorizedAdminData = existingAdminSnap?.exists() ? existingAdminSnap.data() : undefined;
    const authorizedAdminRole =
      typeof authorizedAdminData?.role === 'string' && authorizedAdminData.role.trim().length > 0
        ? normalizeUserRole(authorizedAdminData.role)
        : undefined;
    const isAuthorizedStaff = Boolean(authorizedAdminRole && isStaffRole(authorizedAdminRole));
    const isAuthorizedAdmin = authorizedAdminRole === 'admin';

    const resolvedDefaults = resolveNewUserProfileDefaults({
      uid,
      fbEmail: fbUser.email,
      fbDisplayName: fbUser.displayName,
      input,
      isAuthorizedAdmin,
      isAuthorizedStaff,
    });
    const email = resolvedDefaults.email;
    const nowIso = new Date().toISOString();

    if (!existingUserSnap.exists()) {
      const profilePayload = stripUndefined({
        uid,
        displayName: resolvedDefaults.displayName,
        companyName: resolvedDefaults.companyName,
        city: resolvedDefaults.city,
        state: resolvedDefaults.state,
        country: resolvedDefaults.country,
        role: resolvedDefaults.role,
        status: isAuthorizedStaff ? 'verified' : 'pending',
        verificationStatus: isAuthorizedStaff ? 'approved' : 'unverified',
        businessType: resolvedDefaults.businessType,
        yearEstablished: String(new Date().getFullYear()),
        aboutCompany: `${resolvedDefaults.companyName} on GLOBAL E-MARKETPLACE.`,
        categoriesHandled: [],
        isExporter: Boolean(input?.isExporter),
        iecCode: firstNonEmptyString(input?.iecCode).toUpperCase().slice(0, 32) || undefined,
        exportMarkets: Array.isArray(input?.exportMarkets) ? input.exportMarkets.slice(0, 20) : [],
        subscriptionPlanId: 'plan-free',
        subscriptionPlanName: 'Free Marketplace Plan',
        featuredProfile: false,
        emdBalance: 0,
        joinedDate: nowIso.slice(0, 10),
        lastLoginAt: nowIso,
        lastActiveAt: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await setDoc(userRef, profilePayload);
        options?.onCreated?.();
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
      }

      try {
        await setDoc(
          privateRef,
          stripUndefined({
            uid,
            email,
            phone: clampStr(input?.phone, 32, ''),
            gstin: clampStr(input?.gstin, 20, '').toUpperCase(),
            pan: clampStr(input?.pan, 16, '').toUpperCase(),
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `users/${uid}/private/contact`);
      }
    } else {
      const existingData = existingUserSnap.data() as Record<string, unknown>;
      if (
        isAuthorizedAdmin &&
        (existingData.role !== 'admin' ||
          existingData.status !== 'verified' ||
          existingData.verificationStatus !== 'approved')
      ) {
        const adminPerms = Array.isArray(authorizedAdminData?.permissions)
          ? authorizedAdminData.permissions
          : ROLE_DEFAULT_PERMISSIONS.admin;
        try {
          await setDoc(
            userRef,
            {
              uid,
              displayName: firstNonEmptyString(
                existingData.displayName,
                existingData.name,
                fbUser.displayName,
                'Super Admin'
              ).slice(0, 120),
              companyName: firstNonEmptyString(
                existingData.companyName,
                existingData.company,
                'GLOBAL E-AUCTION PRIVATE LIMITED'
              ).slice(0, 160),
              role: 'admin',
              status: 'verified',
              verificationStatus: 'approved',
              permissions: adminPerms,
              lastLoginAt: nowIso,
              lastActiveAt: nowIso,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
        }
      } else {
        const ownerBackfill = input ? buildOwnerProfileBackfill(existingData, input, email) : {};
        try {
          await setDoc(
            userRef,
            {
              ...ownerBackfill,
              lastLoginAt: nowIso,
              lastActiveAt: nowIso,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (err) {
          if (Object.keys(ownerBackfill).length > 0) {
            console.warn('Could not backfill placeholder user profile fields:', err);
          }
          // Non-fatal login timestamp touch
        }
      }

      const privateSnap = await getDoc(privateRef).catch(() => null);
      if (privateSnap && !privateSnap.exists()) {
        try {
          await setDoc(
            privateRef,
            stripUndefined({
              uid,
              email,
              phone: clampStr(input?.phone, 32, ''),
              gstin: clampStr(input?.gstin, 20, '').toUpperCase(),
              pan: clampStr(input?.pan, 16, '').toUpperCase(),
              updatedAt: serverTimestamp(),
            })
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `users/${uid}/private/contact`);
        }
      } else if (privateSnap?.exists()) {
        const privateBackfill = buildOwnerPrivateContactBackfill(
          privateSnap.data() as Record<string, unknown>,
          input,
          email
        );
        if (Object.keys(privateBackfill).length > 0) {
          try {
            await setDoc(
              privateRef,
              {
                ...privateBackfill,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          } catch (err) {
            console.warn('Could not backfill private contact fields:', err);
          }
        }
      }
    }

    const hydrated = await hydrateUserFromFirestore(uid, fbUser, { allowCreateIfMissing: false });
    if (!hydrated) {
      throw new Error('Unable to load user profile from Firestore.');
    }

    // Current Firestore rules allow non-staff owners to write publicSellers only while status == 'pending'.
    if (
      (hydrated.role === 'seller' || hydrated.role === 'both') &&
      (isAuthorizedStaff || hydrated.status === 'pending')
    ) {
      await syncPublicSellerProfile(hydrated).catch(() => {});
    }

    return hydrated;
  });
}

export async function syncPublicSellerProfile(user: User): Promise<void> {
  if (!VALID_ID_REGEX.test(user.id)) return;
  if (user.role !== 'seller' && user.role !== 'both' && user.role !== 'admin') return;
  const payload = stripUndefined({
    sellerId: user.id,
    name: clampNonEmpty(user.name, 120, 'Verified Seller'),
    companyName: clampNonEmpty(user.companyName, 160, 'Industrial Enterprise'),
    city: clampStr(user.city, 80, ''),
    state: clampStr(user.state, 80, ''),
    country: clampNonEmpty(user.country, 80, 'India'),
    role: user.role === 'seller' || user.role === 'both' ? user.role : 'seller',
    status: user.status || 'pending',
    isExporter: Boolean(user.isExporter),
    exportMarkets: Array.isArray(user.exportMarkets) ? user.exportMarkets.slice(0, 20) : [],
    isFeaturedProfile: Boolean(user.isFeaturedProfile),
    subscriptionPlanName: clampStr(user.subscriptionPlanName, 120, 'Free Marketplace Plan'),
    joinedDate: clampStr(user.joinedDate, 32, new Date().toISOString().slice(0, 10)),
    businessType: clampStr(user.businessType, 160, ''),
    yearEstablished: clampStr(user.yearEstablished, 10, ''),
    aboutCompany: clampStr(user.aboutCompany, 1500, ''),
    categoriesHandled: Array.isArray(user.categoriesHandled) ? user.categoriesHandled.slice(0, 20) : [],
    updatedAt: new Date().toISOString(),
  });
  await setDoc(doc(db, 'publicSellers', user.id), payload, { merge: true });
}

export async function logActivityToFirestore(
  entry: Omit<ActivityLog, 'id' | 'createdAt'> & {
    id?: string;
    createdAt?: string;
    timestamp?: string;
  }
): Promise<ActivityLog | null> {
  const actorId = toSafeId(entry.actorId || auth.currentUser?.uid || 'system', 'actor');
  const id = toSafeId(entry.id || makeRecordId('log'), 'log');
  const ts = entry.timestamp || entry.createdAt || new Date().toISOString();
  const firestoreDoc = stripUndefined({
    id,
    actorId,
    actorName: clampStr(entry.actorName, 120, 'System'),
    actorRole: entry.actorRole || 'buyer',
    userId: clampStr(entry.userId, 128, actorId) || undefined,
    userRole: entry.userRole || entry.actorRole,
    companyName: clampStr(entry.companyName, 160, '') || undefined,
    activityType: clampStr(entry.activityType || entry.action, 100, entry.action),
    recordId: clampStr(entry.recordId || entry.entityId, 128, '') || undefined,
    status: entry.status || 'success',
    action: clampStr(entry.action, 100, 'ACTIVITY'),
    entityType: entry.entityType || 'user',
    entityId: clampStr(entry.entityId, 128, actorId),
    details: clampStr(entry.details, 600, ''),
    timestamp: ts,
  });

  if (!auth.currentUser) return null;
  try {
    await setDoc(doc(db, 'activityLogs', id), firestoreDoc);
    return {
      ...firestoreDoc,
      createdAt: ts,
    };
  } catch (err) {
    console.warn('Could not persist activity log:', err);
    return null;
  }
}

export interface NotificationDispatchResult {
  ok: boolean;
  id: string;
  error?: string;
}

export async function dispatchValidatedNotification(
  payload: object & { id: string }
): Promise<NotificationDispatchResult> {
  try {
    await setDoc(
      doc(db, 'notifications', payload.id),
      stripUndefined(payload as Record<string, unknown>)
    );
    return { ok: true, id: payload.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to persist notification.';
    console.warn(`Notification dispatch failed (${payload.id}):`, err);
    return { ok: false, id: payload.id, error: message };
  }
}

export async function createSessionRecord(user: User): Promise<UserSession | null> {
  if (!auth.currentUser || auth.currentUser.uid !== user.id) return null;
  const id = makeRecordId('sess');
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + 12 * 3600 * 1000).toISOString();
  const record: UserSession = stripUndefined({
    id,
    userId: user.id,
    userName: clampStr(user.name, 120, 'User'),
    userEmail: clampStr(user.email, 160, ''),
    userRole: user.role,
    companyName: clampStr(user.companyName, 160, ''),
    tokenId: id,
    status: 'active',
    createdAt: nowIso,
    lastActiveAt: nowIso,
    expiresAt: expiresIso,
    userAgent:
      typeof navigator !== 'undefined' ? clampStr(navigator.userAgent, 160, 'Web') : 'Web',
  });
  try {
    await setDoc(doc(db, 'sessions', id), record);
    return record;
  } catch (err) {
    console.warn('Could not write session record:', err);
    return null;
  }
}

export async function closeUserActiveSessions(uid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  try {
    const snap = await getDocs(
      query(collection(db, 'sessions'), where('userId', '==', uid), limit(25))
    );
    const batch = writeBatch(db);
    let hasChanges = false;
    snap.docs.forEach((d) => {
      if (d.data().status === 'active') {
        batch.update(d.ref, { status: 'logged_out', lastActiveAt: new Date().toISOString() });
        hasChanges = true;
      }
    });
    if (hasChanges) {
      await batch.commit();
    }
  } catch (err) {
    console.warn('Could not close user sessions:', err);
  }
}

export async function seedMarketplaceDefaultsIfNeeded(): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser) return false;

  const seedRef = doc(db, 'siteConfig', '_seedMeta');
  try {
    const seedSnap = await getDoc(seedRef);
    if (seedSnap.exists()) return false;
  } catch {
    return false;
  }

  // Only staff/admin UIDs with an /admins/{uid} record have write privilege
  const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid)).catch(() => null);
  if (!adminSnap?.exists()) return false;

  // Seed core singletons only if missing (non-destructive)
  const singletons: [string, unknown][] = [
    ['main', pickLegacySiteConfigFields(DEFAULT_SITE_CONFIG_DOC)],
    ['settings', DEFAULT_MONETIZATION_DOC],
    ['contactInfo', DEFAULT_CONTACT_INFO_DOC],
    ['paymentConfig', DEFAULT_PAYMENT_CONFIG_DOC],
  ];

  for (const [docId, payload] of singletons) {
    const ref = doc(db, 'siteConfig', docId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, stripUndefined(payload));
    }
  }

  for (const cat of INDUSTRIAL_CATEGORIES) {
    const ref = doc(db, 'categories', cat.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, stripUndefined(cat));
    }
  }

  for (const lst of INITIAL_LISTINGS) {
    const ref = doc(db, 'listings', lst.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        stripUndefined({
          ...lst,
          moderationStatus: lst.moderationStatus || 'approved',
          isDeleted: Boolean(lst.isDeleted),
        })
      );
    }
  }

  for (const lot of INITIAL_AUCTIONS) {
    const ref = doc(db, 'auctions', lot.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        stripUndefined({
          ...lot,
          isDeleted: Boolean(lot.isDeleted),
        })
      );
    }
  }

  for (const plan of DEFAULT_SUBSCRIPTION_PLANS) {
    const ref = doc(db, 'subscriptionPlans', plan.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, stripUndefined(plan));
    }
  }

  // Seed verified public seller directory cards (NO user credentials/passwords!)
  for (const u of INITIAL_USERS) {
    if ((u.role === 'seller' || u.role === 'both') && u.status === 'verified') {
      const ref = doc(db, 'publicSellers', u.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(
          ref,
          stripUndefined({
            sellerId: u.id,
            name: u.name,
            companyName: u.companyName,
            city: u.city,
            state: u.state,
            country: u.country || 'India',
            role: u.role,
            status: u.status,
            isExporter: Boolean(u.isExporter),
            exportMarkets: u.exportMarkets || [],
            isFeaturedProfile: Boolean(u.isFeaturedProfile),
            subscriptionPlanName: u.subscriptionPlanName || 'Free Marketplace Plan',
            joinedDate: u.joinedDate,
            businessType: u.businessType || '',
            yearEstablished: u.yearEstablished || '',
            aboutCompany: u.aboutCompany || '',
            categoriesHandled: u.categoriesHandled || [],
            updatedAt: new Date().toISOString(),
          })
        );
      }
    }
  }

  await setDoc(seedRef, {
    seededAt: serverTimestamp(),
    seededBy: fbUser.uid,
    version: 1,
  });

  return true;
}
