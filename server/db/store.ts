import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';
import { ENV } from '../config/env.ts';
import {
  ActivityLogModel,
  AdCampaignModel,
  AuctionLeadModel,
  AuctionLotModel,
  BusinessInquiryModel,
  CatalogueImportModel,
  CategoryModel,
  ContactConfigModel,
  EmdRecordModel,
  InquiryModel,
  ListingModel,
  ListingOrderModel,
  ListingReportModel,
  LogisticsRequestModel,
  NotificationModel,
  PaymentConfigModel,
  PlanRequestModel,
  PlatformConfigModel,
  PurchaseRequirementModel,
  QuotationModel,
  RevenueTransactionModel,
  SellerPayoutModel,
  SiteConfigModel,
  SubscriptionPlanModel,
  UserModel,
  UserSessionModel,
  VerificationRequestModel,
} from '../models/mongooseModels.ts';
import { hashPassword } from '../middleware/auth.ts';
import {
  INITIAL_EMD_RECORDS,
  INITIAL_NOTIFICATIONS,
  INITIAL_TRANSACTIONS,
  INITIAL_USERS,
} from '../../src/data/mockUsers.ts';
import { INITIAL_LISTINGS, INITIAL_INQUIRIES } from '../../src/data/mockListings.ts';
import { INITIAL_AUCTIONS } from '../../src/data/mockAuctions.ts';
import { INDUSTRIAL_CATEGORIES } from '../../src/data/categories.ts';
import {
  DEFAULT_BRANDING_CONTENT,
  DEFAULT_BRAND_TAGLINES,
  mergeSiteConfigWithDefaults,
  sanitizeBrandingFields,
} from '../../src/utils/brandingUtils.ts';
import type {
  ActivityLog,
  AdCampaign,
  AdminContactInfo,
  AuctionLead,
  AuctionLot,
  BankAccountDetails,
  BusinessInquiry,
  CatalogueImport,
  Category,
  EmdRecord,
  ListingOrder,
  ListingReport,
  LogisticsRequest,
  MarketplaceListing,
  MonetizationSettings,
  PaymentGatewayConfig,
  PlanRequest,
  ProductInquiry,
  PurchaseRequirement,
  Quotation,
  RevenueSummary,
  RevenueTransaction,
  SellerPayoutRequest,
  ServerNotification,
  SiteConfig,
  SubscriptionPlan,
  TransactionRecord,
  User,
  UserRole,
  UserSession,
  VerificationRequest,
  WebsiteBannerSlide,
} from '../../src/types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

export interface StoredBankAccount extends BankAccountDetails {
  accountNumber?: string;
}

export interface StoredUser extends User {
  passwordHash: string;
  passwordSalt: string;
  passwordResetHash?: string;
  passwordResetExpiresAt?: string;
  bankAccount?: StoredBankAccount;
}

interface LocalStoreState {
  users: StoredUser[];
  listings: MarketplaceListing[];
  inquiries: ProductInquiry[];
  auctions: AuctionLot[];
  emdRecords: EmdRecord[];
  transactions: TransactionRecord[];
  activityLogs: ActivityLog[];
  monetizationSettings: MonetizationSettings;
  contactInfo: AdminContactInfo;
  businessInquiries: BusinessInquiry[];
  catalogues: CatalogueImport[];
  auctionLeads: AuctionLead[];
  logisticsRequests: LogisticsRequest[];
  verificationRequests: VerificationRequest[];
  quotations: Quotation[];
  purchaseRequirements: PurchaseRequirement[];
  subscriptionPlans: SubscriptionPlan[];
  paymentConfig: PaymentGatewayConfig;
  planRequests: PlanRequest[];
  listingOrders: ListingOrder[];
  adCampaigns: AdCampaign[];
  revenueTransactions: RevenueTransaction[];
  categories: Category[];
  listingReports: ListingReport[];
  notifications: ServerNotification[];
  sellerPayouts: SellerPayoutRequest[];
  sessions: UserSession[];
  siteConfig: SiteConfig;
}

const DEFAULT_CONTACT_INFO: AdminContactInfo = {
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

const DEFAULT_SETTINGS: MonetizationSettings = {
  freeLaunchPhase: ENV.freeMarketplaceLaunch,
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

const DEFAULT_BANNERS: WebsiteBannerSlide[] = [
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
];

const DEFAULT_SITE_CONFIG: SiteConfig = {
  banners: DEFAULT_BANNERS,
  featuredListingIds: ['lst-101', 'lst-102', 'lst-103', 'lst-104'],
  featuredCategorySlugs: [
    'machinery',
    'hms-scrap',
    'copper',
    'aluminium',
    'electrical-items',
    'stainless-steel',
    'industrial-plants',
    'construction-equipment',
  ],
  siteTitle: 'GLOBAL E-MARKETPLACE',
  siteTagline: DEFAULT_BRAND_TAGLINES.hero,
  aboutContent:
    'GLOBAL E-MARKETPLACE connects manufacturers, industrial suppliers, scrap recyclers, traders, and global buyers on an intuitive, free-launch B2B discovery and quotation platform.',
  marketplacePolicy:
    'During the initial launch phase, posting products, browsing verified suppliers, sending enquiries, and submitting RFQs/quotations remain 100% free. Offline transactions remain unconfirmed unless explicitly recorded.',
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

const DEFAULT_PAYMENT_CONFIG: PaymentGatewayConfig = {
  provider: 'Manual Invoice / NEFT',
  enabled: true,
  publicKeyOrMerchantId: '',
  upiId: '',
  bankDetails:
    'Payable via Corporate NEFT / RTGS Invoice issued by GLOBAL E-AUCTION PRIVATE LIMITED after Admin confirmation.',
  gstBillingNote: '18% GST extra as applicable on subscription & promotion packages.',
  updatedAt: new Date().toISOString(),
};

const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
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
  {
    id: 'plan-boost',
    code: 'BOOST-TOP',
    name: 'Boost to Top Promotion',
    tagline: 'Push any listing to the top of industrial search results for 7 days',
    targetAudience: 'Sellers Seeking Immediate Lead Velocity',
    planCategory: 'promotion',
    revenueType: 'featured_listing',
    priceMonthlyINR: 499,
    billingLabel: 'per listing / 7 days',
    durationDays: 7,
    features: [
      'Top-of-category Boost priority for 7 days',
      'Higher click-through rate on Marketplace grids',
      'Instant activation upon payment verification',
    ],
    maxActiveListings: 10,
    featuredSlots: 1,
    isActive: true,
  },
  {
    id: 'plan-featured',
    code: 'FEAT-LISTING',
    name: 'Featured Product Listings',
    tagline: 'Highlight specific high-value lots across marketplace grids',
    targetAudience: 'Sellers with priority machinery or bulk scrap lots',
    planCategory: 'promotion',
    revenueType: 'featured_listing',
    priceMonthlyINR: 1499,
    billingLabel: 'per lot / 30 days',
    durationDays: 30,
    features: [
      'Featured highlight placement on Marketplace & Category pages',
      'Priority inclusion in buyer price-watch alerts',
      'Enhanced enquiry callout on product detail page',
    ],
    maxActiveListings: 25,
    featuredSlots: 5,
    isActive: true,
  },
  {
    id: 'plan-homepage',
    code: 'HOME-PROMO',
    name: 'Featured Homepage Listings',
    tagline: 'Prime showcase visibility on the Global E-Auction Homepage',
    targetAudience: 'Plant Liquidation & Heavy Machinery Sellers',
    planCategory: 'promotion',
    revenueType: 'featured_listing',
    priceMonthlyINR: 4999,
    billingLabel: 'per campaign / 15 days',
    durationDays: 15,
    features: [
      'Dedicated placement in Homepage Featured Products showcase',
      'Direct routing to verified corporate buyers',
      'Account manager review of asset specifications',
    ],
    maxActiveListings: 50,
    featuredSlots: 6,
    isActive: true,
  },
  {
    id: 'plan-sponsored',
    code: 'SPONSORED-SEARCH',
    name: 'Sponsored Search Results',
    tagline: 'Top-of-search sponsored exposure for competitive keywords',
    targetAudience: 'Ferrous/Non-Ferrous Dealers & Equipment Distributors',
    planCategory: 'promotion',
    revenueType: 'featured_listing',
    priceMonthlyINR: 3499,
    billingLabel: 'per month + GST',
    durationDays: 30,
    features: [
      'Sponsored priority above organic keyword results',
      'Highlighted card treatment in category filters',
      'Detailed buyer inquiry & impression tracking',
    ],
    maxActiveListings: 40,
    featuredSlots: 4,
    isActive: true,
  },
  {
    id: 'plan-business-member',
    code: 'BIZ-VERIFIED',
    name: 'Verified Business Membership',
    tagline: 'Verified corporate trust badge across Marketplace & E-Auctions',
    targetAudience: 'Corporate Buyers, Recyclers & Foundry Groups',
    planCategory: 'business_membership',
    revenueType: 'enterprise_package',
    priceMonthlyINR: 4999,
    billingLabel: 'per quarter + GST',
    durationDays: 90,
    features: [
      'Verified Business badge across all listings & profile',
      'Fast-track KYC & GST compliance audit',
      'Priority inspection & logistics scheduling',
      'Dedicated Global E-Auction relationship desk',
    ],
    maxActiveListings: 150,
    featuredSlots: 6,
    verifiedBadgeIncluded: true,
    isActive: true,
  },
  {
    id: 'plan-ad-banner',
    code: 'IND-AD-BANNER',
    name: 'Industrial Advertising Package',
    tagline: 'High-impact sponsored banner & category showcase across Marketplace',
    targetAudience: 'Industrial Brands, Crane Rentals & Logistics Partners',
    planCategory: 'advertising',
    revenueType: 'advertisement',
    priceMonthlyINR: 7999,
    billingLabel: 'per campaign / 30 days',
    durationDays: 30,
    features: [
      'Featured Industrial Partner strip on Homepage & Marketplace',
      'Impression & click tracking in Admin & Seller portals',
      'Direct landing link to Seller Storefront or RFQ',
    ],
    maxActiveListings: 50,
    featuredSlots: 4,
    isActive: true,
  },
  {
    id: 'plan-featured-profile',
    code: 'FEAT-COMPANY',
    name: 'Featured Company Profile',
    tagline: 'Spotlight your verified enterprise profile on Homepage & Seller Directory',
    targetAudience: 'Authorized Scrap Yards & Machinery Houses',
    planCategory: 'advertising',
    revenueType: 'advertisement',
    priceMonthlyINR: 3999,
    billingLabel: 'per month + GST',
    durationDays: 30,
    features: [
      'Featured Company spotlight card on Homepage',
      'Highlighted badge on public Seller Profile storefront',
      'Priority listing in Verified Suppliers directory',
    ],
    maxActiveListings: 50,
    featuredSlots: 4,
    verifiedBadgeIncluded: true,
    isActive: true,
  },
  {
    id: 'plan-category-sponsor',
    code: 'CAT-SPONSOR',
    name: 'Sponsored Category Placement',
    tagline: 'Own top category banner visibility for targeted scrap or machinery verticals',
    targetAudience: 'Vertical Leaders in Copper, HMS, CNC & Transformers',
    planCategory: 'advertising',
    revenueType: 'advertisement',
    priceMonthlyINR: 6999,
    billingLabel: 'per category / 30 days',
    durationDays: 30,
    features: [
      'Dedicated Category Sponsor spotlight on filtered views',
      'Direct click-through to your company catalog',
      'Monthly impression & click performance analytics',
    ],
    maxActiveListings: 50,
    featuredSlots: 5,
    isActive: true,
  },
  {
    id: 'plan-procurement',
    code: 'CUSTOM-PROCURE',
    name: 'Custom Procurement Solutions',
    tagline: 'Managed enterprise sourcing, Reverse Auctions & end-to-end inspection',
    targetAudience: 'PSUs, Infrastructure EPCs & Large Manufacturers',
    planCategory: 'procurement',
    revenueType: 'enterprise_package',
    priceMonthlyINR: 19999,
    billingLabel: 'per mandate + GST',
    durationDays: 90,
    features: [
      'Dedicated Reverse Auction (RA) & vendor empanelment',
      'Pre-dispatch quality inspection & weighbridge supervision',
      'Custom contract rate discovery & MIS reporting',
    ],
    maxActiveListings: 500,
    featuredSlots: 15,
    priorityInquiryAccess: true,
    verifiedBadgeIncluded: true,
    isActive: true,
  },
];

let dbMode: 'mongodb' | 'local-store' = 'local-store';
let lastMongoError = '';
let localState: LocalStoreState | null = null;

export function sanitizeUser(user: StoredUser | User): User {
  const {
    id,
    name,
    email,
    phone,
    companyName,
    gstin,
    pan,
    city,
    state,
    role,
    status,
    verificationStatus,
    subscriptionPlanId,
    subscriptionPlanName,
    membershipExpiresAt,
    membershipAutoRenew,
    extraListingCredits,
    isPriorityBuyer,
    isFeaturedProfile,
    joinedDate,
    emdBalance,
    businessType,
    yearEstablished,
    aboutCompany,
    categoriesHandled,
    permissions,
    showPhonePublicly,
    showEmailPublicly,
    allowWhatsappContact,
    bankAccount,
    lastLoginAt,
    lastActiveAt,
    wishlist,
    country,
    isExporter,
    exportMarkets,
    iecCode,
  } = user;

  const rawBank = bankAccount as StoredBankAccount | undefined;
  const sanitizedBank: BankAccountDetails | undefined = rawBank
    ? {
        accountHolderName: rawBank.accountHolderName,
        bankName: rawBank.bankName,
        accountNumberMasked:
          rawBank.accountNumberMasked ||
          (rawBank.accountNumber
            ? `••••${rawBank.accountNumber.slice(-4)}`
            : '••••'),
        ifscCode: rawBank.ifscCode,
        branchName: rawBank.branchName || '',
        accountType: rawBank.accountType || 'current',
        upiId: rawBank.upiId || '',
        verified: Boolean(rawBank.verified),
        updatedAt: rawBank.updatedAt || '',
      }
    : undefined;

  return {
    id,
    name,
    email,
    phone,
    companyName,
    gstin,
    pan,
    city,
    state,
    role,
    status,
    verificationStatus:
      verificationStatus || (status === 'verified' ? 'approved' : 'unverified'),
    subscriptionPlanId: subscriptionPlanId || 'plan-free',
    subscriptionPlanName: subscriptionPlanName || 'Free Seller Account',
    membershipExpiresAt: membershipExpiresAt || '',
    membershipAutoRenew: Boolean(membershipAutoRenew),
    extraListingCredits: Number(extraListingCredits) || 0,
    isPriorityBuyer: Boolean(isPriorityBuyer),
    isFeaturedProfile: Boolean(isFeaturedProfile),
    joinedDate,
    emdBalance,
    businessType,
    yearEstablished,
    aboutCompany,
    categoriesHandled,
    permissions: Array.isArray(permissions) ? permissions : [],
    showPhonePublicly: showPhonePublicly !== false,
    showEmailPublicly: showEmailPublicly !== false,
    allowWhatsappContact: allowWhatsappContact !== false,
    lastLoginAt: lastLoginAt || '',
    lastActiveAt: lastActiveAt || '',
    wishlist: Array.isArray(wishlist) ? wishlist : [],
    country: country || 'India',
    isExporter: Boolean(isExporter),
    exportMarkets: Array.isArray(exportMarkets) ? exportMarkets : [],
    iecCode: iecCode || '',
    ...(sanitizedBank ? { bankAccount: sanitizedBank } : {}),
  };
}

function buildInitialSeed(): LocalStoreState {
  const defaultCreds = hashPassword(crypto.randomBytes(24).toString('hex'));
  const now = Date.now();
  const users: StoredUser[] = INITIAL_USERS.map((u) => ({
    ...u,
    verificationStatus: u.status === 'verified' ? 'approved' : 'unverified',
    subscriptionPlanId: u.id === 'seller-1' ? 'plan-premium-seller' : 'plan-free',
    subscriptionPlanName: u.id === 'seller-1' ? 'Premium Seller Membership' : 'Free Starter Plan',
    membershipExpiresAt:
      u.id === 'seller-1' ? new Date(now + 24 * 86400 * 1000).toISOString() : '',
    membershipAutoRenew: u.id === 'seller-1',
    extraListingCredits: u.id === 'seller-1' ? 15 : 0,
    isPriorityBuyer: u.id === 'buyer-1',
    isFeaturedProfile: u.id === 'seller-1',
    country: 'India',
    isExporter: u.id === 'seller-1' || u.id === 'both-1',
    exportMarkets: u.id === 'seller-1' ? ['UAE', 'Saudi Arabia', 'Germany', 'Kenya'] : u.id === 'both-1' ? ['Vietnam', 'Malaysia', 'UAE'] : [],
    iecCode: u.id === 'seller-1' ? 'AABCB8912K' : u.id === 'both-1' ? 'AAACK4512R' : '',
    wishlist: u.id === 'buyer-1' ? ['lst-101', 'lst-102'] : [],
    lastLoginAt: u.id === 'admin-1' ? new Date(now - 1800 * 1000).toISOString() : '',
    lastActiveAt: u.id === 'admin-1' ? new Date(now - 600 * 1000).toISOString() : '',
    passwordHash: defaultCreds.hash,
    passwordSalt: defaultCreds.salt,
  }));

  const seededAdCampaigns: AdCampaign[] = [
    {
      id: 'ad-101',
      campaignCode: 'GEA-AD-101',
      userId: 'seller-1',
      companyName: 'Bharat CNC & Industrial Machinery',
      placement: 'category_sponsored',
      categorySlug: 'machinery',
      headline: 'ISO-Certified CNC Machining Centers & Hydraulic Presses — Ready Stock Pune',
      subheadline: 'Physical trial & GST invoice available across Maharashtra & Gujarat.',
      targetUrl: '/seller/seller-1',
      budgetINR: 6999,
      durationDays: 30,
      startDate: new Date(now - 5 * 86400 * 1000).toISOString(),
      endDate: new Date(now + 25 * 86400 * 1000).toISOString(),
      status: 'active',
      impressions: 1840,
      clicks: 94,
      createdAt: new Date(now - 5 * 86400 * 1000).toISOString(),
    },
    {
      id: 'ad-102',
      campaignCode: 'GEA-AD-102',
      userId: 'both-1',
      companyName: 'Kalyani Ferrous & Non-Ferrous Recyclers',
      placement: 'homepage_banner',
      categorySlug: 'copper',
      headline: 'Bulk Copper Wire, HMS-1/2 & SS 316L Scrap Supply — Pan-India Weighbridge Dispatch',
      subheadline: 'Verified recycler offering monthly foundry contracts & third-party inspection.',
      targetUrl: '/marketplace?category=copper',
      budgetINR: 7999,
      durationDays: 30,
      startDate: new Date(now - 3 * 86400 * 1000).toISOString(),
      endDate: new Date(now + 27 * 86400 * 1000).toISOString(),
      status: 'active',
      impressions: 2410,
      clicks: 128,
      createdAt: new Date(now - 3 * 86400 * 1000).toISOString(),
    },
  ];

  const seededOrders: ListingOrder[] = [
    {
      id: 'ord-501',
      orderCode: 'GEA-ORD-5001',
      listingId: INITIAL_LISTINGS[0]?.id || 'lst-101',
      listingCode: INITIAL_LISTINGS[0]?.listingCode || 'GEA-MKT-101',
      listingTitle: INITIAL_LISTINGS[0]?.title || 'CNC Turning Center',
      buyerId: 'buyer-1',
      buyerName: 'Rajesh Sharma',
      buyerCompany: 'Apex Steel Rolling Mills Pvt Ltd',
      buyerEmail: 'buyer@apexsteel.in',
      buyerPhone: '+91 98201 44510',
      sellerId: INITIAL_LISTINGS[0]?.sellerId || 'seller-1',
      sellerName: INITIAL_LISTINGS[0]?.sellerName || 'Vikram Kulkarni',
      sellerCompany: INITIAL_LISTINGS[0]?.sellerCompany || 'Bharat CNC & Industrial Machinery',
      orderType: 'negotiated',
      quantity: 1,
      unit: INITIAL_LISTINGS[0]?.unit || 'Unit',
      askingUnitPriceINR: INITIAL_LISTINGS[0]?.price || 1850000,
      agreedUnitPriceINR: INITIAL_LISTINGS[0]?.price || 1850000,
      subtotalINR: INITIAL_LISTINGS[0]?.price || 1850000,
      gstPercent: 18,
      gstAmountINR: Math.round((INITIAL_LISTINGS[0]?.price || 1850000) * 0.18),
      platformFeePercent: 1.5,
      platformFeeINR: Math.round((INITIAL_LISTINGS[0]?.price || 1850000) * 0.015),
      grandTotalINR: Math.round((INITIAL_LISTINGS[0]?.price || 1850000) * 1.195),
      negotiationHistory: [
        {
          actor: 'buyer',
          actorName: 'Apex Steel Rolling Mills Pvt Ltd',
          priceINR: Math.round((INITIAL_LISTINGS[0]?.price || 1850000) * 0.94),
          quantity: 1,
          note: 'Requesting ex-works price including spindle test report.',
          timestamp: new Date(now - 4 * 86400 * 1000).toISOString(),
        },
        {
          actor: 'seller',
          actorName: 'Bharat CNC & Industrial Machinery',
          priceINR: INITIAL_LISTINGS[0]?.price || 1850000,
          quantity: 1,
          note: 'Includes CNC chuck, coolant tank, and pre-dispatch inspection pass.',
          timestamp: new Date(now - 3 * 86400 * 1000).toISOString(),
        },
      ],
      orderStatus: 'payment_verified',
      paymentStatus: 'verified',
      paymentMethod: 'NEFT_RTGS',
      paymentRef: 'UTR20261204008812',
      deliveryAddress: 'MIDC Chakan Phase II, Pune 410501, Maharashtra',
      inspectionRequested: true,
      logisticsRequestCode: 'GEA-LOG-501',
      trackingUpdates: [
        {
          stage: 'Order Created',
          note: 'Buyer initiated industrial trade order with negotiation terms.',
          updatedBy: 'Apex Steel Rolling Mills Pvt Ltd',
          timestamp: new Date(now - 4 * 86400 * 1000).toISOString(),
        },
        {
          stage: 'Payment Verified',
          note: 'Corporate NEFT UTR20261204008812 reconciled by GLOBAL E-AUCTION Finance Desk.',
          updatedBy: 'Admin Finance',
          timestamp: new Date(now - 2 * 86400 * 1000).toISOString(),
        },
      ],
      createdAt: new Date(now - 4 * 86400 * 1000).toISOString(),
      updatedAt: new Date(now - 2 * 86400 * 1000).toISOString(),
    },
  ];

  const seededRevenue: RevenueTransaction[] = [
    {
      id: 'rev-101',
      invoiceNo: 'GEA-INV-2026-001',
      userId: 'seller-1',
      customerCompany: 'Bharat CNC & Industrial Machinery',
      customerEmail: 'seller@bharatcnc.in',
      revenueType: 'seller_subscription',
      referenceCode: 'PREM-SELLER',
      description: 'Premium Seller Membership (30 Days)',
      baseAmountINR: 2499,
      gstAmountINR: 450,
      totalAmountINR: 2949,
      paymentMethod: 'NEFT_RTGS',
      utrNumber: 'UTR261201001122',
      paymentStatus: 'verified',
      expiresAt: new Date(now + 24 * 86400 * 1000).toISOString(),
      autoRenew: true,
      createdAt: new Date(now - 6 * 86400 * 1000).toISOString(),
      verifiedAt: new Date(now - 6 * 86400 * 1000).toISOString(),
    },
    {
      id: 'rev-102',
      invoiceNo: 'GEA-INV-2026-002',
      userId: 'buyer-1',
      customerCompany: 'Apex Steel Rolling Mills Pvt Ltd',
      customerEmail: 'buyer@apexsteel.in',
      revenueType: 'buyer_membership',
      referenceCode: 'PREM-BUYER',
      description: 'Premium Buyer Membership (Priority RFQs & Verified Discovery)',
      baseAmountINR: 1999,
      gstAmountINR: 360,
      totalAmountINR: 2359,
      paymentMethod: 'UPI',
      utrNumber: 'UPI61202883910',
      paymentStatus: 'verified',
      expiresAt: new Date(now + 25 * 86400 * 1000).toISOString(),
      autoRenew: true,
      createdAt: new Date(now - 5 * 86400 * 1000).toISOString(),
      verifiedAt: new Date(now - 5 * 86400 * 1000).toISOString(),
    },
    {
      id: 'rev-103',
      invoiceNo: 'GEA-INV-2026-003',
      userId: 'seller-1',
      customerCompany: 'Bharat CNC & Industrial Machinery',
      customerEmail: 'seller@bharatcnc.in',
      revenueType: 'featured_listing',
      referenceCode: 'FEAT-LISTING',
      description: 'Featured Listing Promotion · GEA-MKT-101 (30 Days)',
      baseAmountINR: 1499,
      gstAmountINR: 270,
      totalAmountINR: 1769,
      paymentMethod: 'NEFT_RTGS',
      utrNumber: 'UTR261202003344',
      paymentStatus: 'verified',
      createdAt: new Date(now - 4 * 86400 * 1000).toISOString(),
      verifiedAt: new Date(now - 4 * 86400 * 1000).toISOString(),
    },
    {
      id: 'rev-104',
      invoiceNo: 'GEA-INV-2026-004',
      userId: 'both-1',
      customerCompany: 'Kalyani Ferrous & Non-Ferrous Recyclers',
      customerEmail: 'trade@kalyaniscrap.in',
      revenueType: 'advertisement',
      referenceCode: 'GEA-AD-102',
      referenceEntityId: 'ad-102',
      description: 'Industrial Homepage Advertising Banner (30 Days)',
      baseAmountINR: 7999,
      gstAmountINR: 1440,
      totalAmountINR: 9439,
      paymentMethod: 'NEFT_RTGS',
      utrNumber: 'UTR261202004455',
      paymentStatus: 'verified',
      createdAt: new Date(now - 3 * 86400 * 1000).toISOString(),
      verifiedAt: new Date(now - 3 * 86400 * 1000).toISOString(),
    },
    {
      id: 'rev-105',
      invoiceNo: 'GEA-INV-2026-005',
      userId: 'seller-1',
      customerCompany: 'Bharat CNC & Industrial Machinery',
      customerEmail: 'seller@bharatcnc.in',
      revenueType: 'listing_package',
      referenceCode: 'ADD-ADS-15',
      description: 'Paid Additional Listing Pack (+15 Ads)',
      baseAmountINR: 799,
      gstAmountINR: 144,
      totalAmountINR: 943,
      paymentMethod: 'UPI',
      utrNumber: 'UPI6120319022',
      paymentStatus: 'verified',
      createdAt: new Date(now - 2 * 86400 * 1000).toISOString(),
      verifiedAt: new Date(now - 2 * 86400 * 1000).toISOString(),
    },
    {
      id: 'rev-106',
      invoiceNo: 'GEA-INV-2026-006',
      userId: 'both-1',
      customerCompany: 'Kalyani Ferrous & Non-Ferrous Recyclers',
      customerEmail: 'trade@kalyaniscrap.in',
      revenueType: 'enterprise_package',
      referenceCode: 'BIZ-VERIFIED',
      description: 'Verified Business Membership (Quarterly)',
      baseAmountINR: 4999,
      gstAmountINR: 900,
      totalAmountINR: 5899,
      paymentMethod: 'NEFT_RTGS',
      utrNumber: 'UTR261203005566',
      paymentStatus: 'verified',
      expiresAt: new Date(now + 84 * 86400 * 1000).toISOString(),
      createdAt: new Date(now - 2 * 86400 * 1000).toISOString(),
      verifiedAt: new Date(now - 2 * 86400 * 1000).toISOString(),
    },
    {
      id: 'rev-107',
      invoiceNo: 'GEA-INV-2026-007',
      userId: 'buyer-1',
      customerCompany: 'Apex Steel Rolling Mills Pvt Ltd',
      customerEmail: 'buyer@apexsteel.in',
      revenueType: 'transaction_fee',
      referenceCode: 'GEA-ORD-5001',
      referenceEntityId: 'ord-501',
      description: 'Marketplace Transaction Facilitation Fee (1.5% on GEA-ORD-5001)',
      baseAmountINR: 27750,
      gstAmountINR: 4995,
      totalAmountINR: 32745,
      paymentMethod: 'NEFT_RTGS',
      utrNumber: 'UTR20261204008812',
      paymentStatus: 'verified',
      createdAt: new Date(now - 2 * 86400 * 1000).toISOString(),
      verifiedAt: new Date(now - 2 * 86400 * 1000).toISOString(),
    },
    {
      id: 'rev-108',
      invoiceNo: 'GEA-INV-2026-008',
      userId: 'seller-1',
      customerCompany: 'Bharat CNC & Industrial Machinery',
      customerEmail: 'seller@bharatcnc.in',
      revenueType: 'auction_service',
      referenceCode: 'GEA-AUC-SERVICE-101',
      description: 'Managed Forward E-Auction Mandate & Cataloguing Fee',
      baseAmountINR: 18500,
      gstAmountINR: 3330,
      totalAmountINR: 21830,
      paymentMethod: 'Manual Invoice',
      utrNumber: 'UTR261204998123',
      paymentStatus: 'verified',
      createdAt: new Date(now - 1 * 86400 * 1000).toISOString(),
      verifiedAt: new Date(now - 1 * 86400 * 1000).toISOString(),
    },
  ];

  return {
    users,
    listings: INITIAL_LISTINGS.map((l, idx) => ({
      ...l,
      gstApplicable: true,
      moderationStatus: 'approved',
      showPhonePublicly: true,
      showEmailPublicly: true,
      allowWhatsappContact: true,
      expiresAt: new Date(now + 30 * 86400 * 1000).toISOString(),
      isDeleted: false,
      country: l.country || 'India',
      countryOfOrigin: l.countryOfOrigin || 'India',
      moq: l.moq || (l.listingType === 'scrap' ? 5 : 1),
      hsCode: l.hsCode || l.hsnCode || '',
      deliveryLeadTime: l.deliveryLeadTime || (idx % 2 === 0 ? '7–14 Days Ex-Works' : '5–10 Business Days'),
      currency: l.currency || 'INR',
      tradeTerms: l.tradeTerms || (idx % 3 === 0 ? 'FOB' : 'EXW'),
      promotionTier: l.isHomepagePromoted
        ? 'homepage'
        : l.isSponsored
          ? 'sponsored'
          : l.featured
            ? 'featured'
            : 'none',
    })),
    inquiries: INITIAL_INQUIRIES.map((i) => ({ ...i })),
    auctions: INITIAL_AUCTIONS.map((a) => ({ ...a, isDeleted: false })),
    emdRecords: INITIAL_EMD_RECORDS.map((e) => ({ ...e })),
    transactions: INITIAL_TRANSACTIONS.map((t) => ({ ...t })),
    activityLogs: [
      {
        id: `act-seed-1`,
        actorId: 'admin-1',
        actorName: 'Ananya Deshmukh',
        actorRole: 'admin',
        userId: 'admin-1',
        userRole: 'admin',
        companyName: 'GLOBAL E-MARKETPLACE Operations',
        activityType: 'FREE_LAUNCH_PHASE_ACTIVE',
        recordId: 'default',
        status: 'success',
        action: 'FREE_LAUNCH_PHASE_ACTIVE',
        entityType: 'settings',
        entityId: 'default',
        details: 'Free Launch Marketplace active with zero listing fees and zero commissions.',
        createdAt: new Date(now - 3600 * 1000).toISOString(),
      },
    ],
    monetizationSettings: { ...DEFAULT_SETTINGS },
    contactInfo: { ...DEFAULT_CONTACT_INFO },
    businessInquiries: [],
    catalogues: [],
    auctionLeads: [],
    logisticsRequests: [],
    verificationRequests: [],
    quotations: [],
    purchaseRequirements: [
      {
        id: 'req-seed-1',
        reqCode: 'GEA-RFQ-2026-01',
        buyerId: 'buyer-1',
        buyerName: 'Rajesh Sharma',
        buyerCompany: 'Apex Steel Rolling Mills Pvt Ltd',
        title: '50 MT Monthly HMS 1 & 2 Ferrous Melting Scrap Requirement',
        categorySlug: 'hms-scrap',
        categoryName: 'HMS',
        quantity: '50',
        unit: 'MT',
        targetBudget: 'INR 34,500 / MT Ex-Works',
        city: 'Mumbai',
        state: 'Maharashtra',
        description: 'Seeking verified rolling mill suppliers & yards for monthly recurring supply of sorted HMS-1/2 ferrous scrap with weighbridge slip.',
        isBulkOrder: true,
        isPriorityBuyer: true,
        deliveryTimeline: 'Within 14 Days',
        status: 'open',
        createdAt: new Date(now - 2 * 86400 * 1000).toISOString(),
      },
      {
        id: 'req-seed-2',
        reqCode: 'GEA-RFQ-2026-02',
        buyerId: 'both-1',
        buyerName: 'Prakash Kalyani',
        buyerCompany: 'Kalyani Ferrous & Non-Ferrous Recyclers',
        title: 'Export Grade 6063 Aluminium Extrusion Scrap (FOB Mundra / Nhava Sheva)',
        categorySlug: 'aluminium',
        categoryName: 'Aluminium',
        quantity: '25',
        unit: 'MT',
        targetBudget: 'USD 2,180 / MT FOB',
        city: 'Pune',
        state: 'Maharashtra',
        description: 'Looking for baled clean 6063 aluminium extrusion scrap ready for export container loading.',
        isBulkOrder: true,
        isPriorityBuyer: false,
        deliveryTimeline: 'Within 21 Days',
        status: 'open',
        createdAt: new Date(now - 1 * 86400 * 1000).toISOString(),
      },
    ],
    subscriptionPlans: DEFAULT_SUBSCRIPTION_PLANS.map((p) => ({ ...p })),
    paymentConfig: { ...DEFAULT_PAYMENT_CONFIG },
    planRequests: [],
    listingOrders: seededOrders,
    adCampaigns: seededAdCampaigns,
    revenueTransactions: seededRevenue,
    categories: INDUSTRIAL_CATEGORIES.map((c) => ({ ...c })),
    listingReports: [],
    notifications: INITIAL_NOTIFICATIONS.map((n) => ({
      ...n,
      broadcast: true,
      readBy: [],
    })),
    sellerPayouts: [],
    sessions: [],
    siteConfig: { ...DEFAULT_SITE_CONFIG, banners: DEFAULT_BANNERS.map((b) => ({ ...b })) },
  };
}

function saveLocalStore(): void {
  if (!localState) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tempPath = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(localState, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_FILE);
}

function loadLocalStore(): LocalStoreState {
  if (localState) return localState;
  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as Partial<LocalStoreState>;
      const seed = buildInitialSeed();
      const rawContact = raw.contactInfo as Partial<AdminContactInfo> | undefined;
      const isLegacyPlaceholder =
        !rawContact || rawContact.email === 'desk@globaleauctions.in';
      const hasLegacyMumbaiAddress =
        Boolean(rawContact?.address) &&
        rawContact!.address!.includes('Bandra Kurla Complex');
      const normalizedContactInfo: AdminContactInfo = isLegacyPlaceholder
        ? { ...seed.contactInfo }
        : {
            contactPersonName:
              rawContact.contactPersonName || seed.contactInfo.contactPersonName,
            phone: rawContact.phone || seed.contactInfo.phone,
            whatsappNumber: rawContact.whatsappNumber || seed.contactInfo.whatsappNumber,
            email: rawContact.email || seed.contactInfo.email,
            address: hasLegacyMumbaiAddress
              ? seed.contactInfo.address
              : rawContact.address || seed.contactInfo.address,
            operatingHours: rawContact.operatingHours || seed.contactInfo.operatingHours,
            enablePhone:
              typeof rawContact.enablePhone === 'boolean' ? rawContact.enablePhone : true,
            enableWhatsapp:
              typeof rawContact.enableWhatsapp === 'boolean' ? rawContact.enableWhatsapp : true,
            enableEmail:
              typeof rawContact.enableEmail === 'boolean' ? rawContact.enableEmail : true,
            isApproved:
              typeof rawContact.isApproved === 'boolean' ? rawContact.isApproved : true,
            updatedAt: rawContact.updatedAt || seed.contactInfo.updatedAt,
          };
      const seedMap = new Map(seed.listings.map((s) => [s.id, s]));
      const seedAuctionMap = new Map(seed.auctions.map((a) => [a.id, a]));
      let storeUpgraded = isLegacyPlaceholder || hasLegacyMumbaiAddress;
      const hydratedListings =
        Array.isArray(raw.listings) && raw.listings.length > 0
          ? raw.listings.map((item) => {
              const seededMatch = seedMap.get(item.id);
              if (seededMatch) {
                const sameFirstImg =
                  Array.isArray(item.images) &&
                  item.images.length >= seededMatch.images.length &&
                  item.images[0] === seededMatch.images[0];
                if (!sameFirstImg || item.categoryName !== seededMatch.categoryName) {
                  storeUpgraded = true;
                  return {
                    ...item,
                    categoryName: seededMatch.categoryName,
                    images: seededMatch.images,
                  };
                }
              }
              return item;
            })
          : [...seed.listings];
      for (const defListing of seed.listings) {
        if (!hydratedListings.some((l) => l.id === defListing.id)) {
          hydratedListings.push(defListing);
          storeUpgraded = true;
        }
      }

      const hydratedAuctions =
        Array.isArray(raw.auctions) && raw.auctions.length > 0
          ? raw.auctions.map((auc) => {
              const seededMatch = seedAuctionMap.get(auc.id);
              if (seededMatch && auc.imageUrl !== seededMatch.imageUrl) {
                storeUpgraded = true;
                return { ...auc, imageUrl: seededMatch.imageUrl };
              }
              return auc;
            })
          : seed.auctions;

      const hydratedUsers =
        Array.isArray(raw.users) && raw.users.length > 0 ? [...raw.users] : [...seed.users];
      for (const seedUser of seed.users) {
        if (!hydratedUsers.some((u) => u.id === seedUser.id || u.email === seedUser.email)) {
          hydratedUsers.push(seedUser);
          storeUpgraded = true;
        }
      }

      const existingPlans =
        Array.isArray(raw.subscriptionPlans) && raw.subscriptionPlans.length > 0
          ? [...raw.subscriptionPlans]
          : [...seed.subscriptionPlans];
      for (const defPlan of seed.subscriptionPlans) {
        const matchIdx = existingPlans.findIndex((p) => p.id === defPlan.id);
        if (matchIdx === -1) {
          existingPlans.push(defPlan);
          storeUpgraded = true;
        } else if (!existingPlans[matchIdx].planCategory) {
          existingPlans[matchIdx] = { ...defPlan, ...existingPlans[matchIdx] };
          storeUpgraded = true;
        }
      }

      const rawSettings = raw.monetizationSettings || seed.monetizationSettings;
      const mergedSettings: MonetizationSettings = {
        ...DEFAULT_SETTINGS,
        ...rawSettings,
      };

      const hydratedCategories =
        Array.isArray(raw.categories) && raw.categories.length > 0
          ? raw.categories.map((existing) => {
              const defMatch = seed.categories.find((d) => d.slug === existing.slug);
              if (defMatch && defMatch.imageUrl && existing.imageUrl !== defMatch.imageUrl) {
                storeUpgraded = true;
                return { ...existing, imageUrl: defMatch.imageUrl };
              }
              return existing;
            })
          : [...seed.categories];
      for (const defCat of seed.categories) {
        if (!hydratedCategories.some((c) => c.slug === defCat.slug)) {
          hydratedCategories.push(defCat);
          storeUpgraded = true;
        }
      }

      localState = {
        users: hydratedUsers,
        listings: hydratedListings,
        inquiries: Array.isArray(raw.inquiries) ? raw.inquiries : seed.inquiries,
        auctions: hydratedAuctions,
        emdRecords: Array.isArray(raw.emdRecords) ? raw.emdRecords : seed.emdRecords,
        transactions: Array.isArray(raw.transactions) ? raw.transactions : seed.transactions,
        activityLogs: Array.isArray(raw.activityLogs) ? raw.activityLogs : seed.activityLogs,
        monetizationSettings: mergedSettings,
        contactInfo: normalizedContactInfo,
        businessInquiries: Array.isArray(raw.businessInquiries)
          ? raw.businessInquiries
          : [],
        catalogues: Array.isArray(raw.catalogues) ? raw.catalogues : [],
        auctionLeads: Array.isArray(raw.auctionLeads) ? raw.auctionLeads : [],
        logisticsRequests: Array.isArray(raw.logisticsRequests) ? raw.logisticsRequests : [],
        verificationRequests: Array.isArray(raw.verificationRequests)
          ? raw.verificationRequests
          : [],
        quotations: Array.isArray(raw.quotations) ? raw.quotations : [],
        purchaseRequirements:
          Array.isArray(raw.purchaseRequirements) && raw.purchaseRequirements.length > 0
            ? raw.purchaseRequirements
            : seed.purchaseRequirements,
        subscriptionPlans: existingPlans,
        paymentConfig: raw.paymentConfig || seed.paymentConfig,
        planRequests: Array.isArray(raw.planRequests) ? raw.planRequests : [],
        listingOrders:
          Array.isArray(raw.listingOrders) && raw.listingOrders.length > 0
            ? raw.listingOrders
            : seed.listingOrders,
        adCampaigns:
          Array.isArray(raw.adCampaigns) && raw.adCampaigns.length > 0
            ? raw.adCampaigns
            : seed.adCampaigns,
        revenueTransactions:
          Array.isArray(raw.revenueTransactions) && raw.revenueTransactions.length > 0
            ? raw.revenueTransactions
            : seed.revenueTransactions,
        categories: hydratedCategories,
        listingReports: Array.isArray(raw.listingReports) ? raw.listingReports : [],
        notifications:
          Array.isArray(raw.notifications) && raw.notifications.length > 0
            ? raw.notifications
            : seed.notifications,
        sellerPayouts: Array.isArray(raw.sellerPayouts) ? raw.sellerPayouts : [],
        sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
        siteConfig: raw.siteConfig
          ? {
              ...DEFAULT_SITE_CONFIG,
              ...raw.siteConfig,
              banners:
                Array.isArray(raw.siteConfig.banners) && raw.siteConfig.banners.length > 0
                  ? raw.siteConfig.banners
                  : DEFAULT_BANNERS.map((b) => ({ ...b })),
            }
          : seed.siteConfig,
      };
      if (storeUpgraded) {
        saveLocalStore();
      }
      return localState;
    } catch {
      localState = buildInitialSeed();
      saveLocalStore();
      return localState;
    }
  }
  localState = buildInitialSeed();
  saveLocalStore();
  return localState;
}

export async function initDatabase(): Promise<'mongodb' | 'local-store'> {
  loadLocalStore();
  if (!ENV.mongodbUri) {
    if (ENV.isProd) {
      console.error(
        '[Database Warning] MONGODB_URI is not configured in production environment. Set MONGODB_URI for persistent multi-instance storage.'
      );
      if (process.env.REQUIRE_MONGODB === 'true') {
        throw new Error('MONGODB_URI is required when REQUIRE_MONGODB=true in production.');
      }
    }
    dbMode = 'local-store';
    return dbMode;
  }

  try {
    mongoose.set('bufferCommands', false);
    await mongoose.connect(ENV.mongodbUri, {
      serverSelectionTimeoutMS: 12000,
      connectTimeoutMS: 12000,
    });
    lastMongoError = '';
    dbMode = 'mongodb';

    const userCount = await UserModel.countDocuments();
    if (userCount === 0) {
      const seed = buildInitialSeed();
      await UserModel.insertMany(seed.users);
      await ListingModel.insertMany(seed.listings);
      await InquiryModel.insertMany(seed.inquiries);
      await AuctionLotModel.insertMany(seed.auctions);
      await EmdRecordModel.insertMany(seed.emdRecords);
      await ActivityLogModel.insertMany(seed.activityLogs);
      await PlatformConfigModel.create({ key: 'default', ...seed.monetizationSettings });
      await ContactConfigModel.create({ key: 'default', ...seed.contactInfo });
      await SubscriptionPlanModel.insertMany(seed.subscriptionPlans);
      await PaymentConfigModel.create({ key: 'default', ...seed.paymentConfig });
      await ListingOrderModel.insertMany(seed.listingOrders);
      await AdCampaignModel.insertMany(seed.adCampaigns);
      await RevenueTransactionModel.insertMany(seed.revenueTransactions);
      await CategoryModel.insertMany(seed.categories);
      await NotificationModel.insertMany(seed.notifications);
      await PurchaseRequirementModel.insertMany(seed.purchaseRequirements);
      await SiteConfigModel.create({ key: 'default', ...seed.siteConfig });
    } else {
      const seed = buildInitialSeed();
      for (const seedUser of seed.users) {
        const exists = await UserModel.findOne({ email: seedUser.email }).lean();
        if (!exists) {
          await UserModel.create(seedUser);
        }
      }
      const emdCount = await EmdRecordModel.countDocuments();
      if (emdCount === 0) {
        await EmdRecordModel.insertMany(INITIAL_EMD_RECORDS);
      }
      const cfg = await PlatformConfigModel.findOne({ key: 'default' });
      if (!cfg) {
        await PlatformConfigModel.create({ key: 'default', ...DEFAULT_SETTINGS });
      }
      const contactCfg = await ContactConfigModel.findOne({ key: 'default' });
      if (!contactCfg) {
        await ContactConfigModel.create({ key: 'default', ...DEFAULT_CONTACT_INFO });
      }
      const siteCfg = await SiteConfigModel.findOne({ key: 'default' });
      if (!siteCfg) {
        await SiteConfigModel.create({ key: 'default', ...DEFAULT_SITE_CONFIG });
      }
      const reqCount = await PurchaseRequirementModel.countDocuments();
      if (reqCount === 0) {
        await PurchaseRequirementModel.insertMany(seed.purchaseRequirements);
      }
      const planCount = await SubscriptionPlanModel.countDocuments();
      if (planCount === 0) {
        await SubscriptionPlanModel.insertMany(DEFAULT_SUBSCRIPTION_PLANS);
      }
      const catCount = await CategoryModel.countDocuments();
      if (catCount === 0) {
        await CategoryModel.insertMany(INDUSTRIAL_CATEGORIES);
      } else {
        for (const cat of INDUSTRIAL_CATEGORIES) {
          const exists = await CategoryModel.findOne({ slug: cat.slug }).lean();
          if (!exists) {
            await CategoryModel.create(cat);
          }
        }
      }
      const revCount = await RevenueTransactionModel.countDocuments();
      if (revCount === 0) {
        await ListingOrderModel.insertMany(seed.listingOrders);
        await AdCampaignModel.insertMany(seed.adCampaigns);
        await RevenueTransactionModel.insertMany(seed.revenueTransactions);
      }
      const notifCount = await NotificationModel.countDocuments();
      if (notifCount === 0) {
        await NotificationModel.insertMany(seed.notifications);
      }
    }
    return dbMode;
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    lastMongoError = rawMsg.replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://***@');
    console.warn(
      'MongoDB unavailable, continuing with local JSON store persistence:',
      lastMongoError
    );
    if (ENV.isProd && process.env.REQUIRE_MONGODB === 'true') {
      throw err;
    }
    dbMode = 'local-store';
    return dbMode;
  }
}

export function getDbMode(): 'mongodb' | 'local-store' {
  return dbMode;
}

export function getDbDiagnostics(): {
  dbMode: 'mongodb' | 'local-store';
  mongodbConfigured: boolean;
  mongooseReadyState: number;
  lastMongoError?: string;
} {
  return {
    dbMode,
    mongodbConfigured: Boolean(ENV.mongodbUri),
    mongooseReadyState: mongoose.connection.readyState,
    ...(lastMongoError ? { lastMongoError } : {}),
  };
}

function stripDoc<T>(doc: Record<string, unknown>): T {
  const copy = { ...doc };
  delete copy._id;
  delete copy.__v;
  return copy as T;
}

export const store = {
  async listUsers(): Promise<StoredUser[]> {
    if (dbMode === 'mongodb') {
      const docs = await UserModel.find({}).lean();
      return docs.map((d) => stripDoc<StoredUser>(d as Record<string, unknown>));
    }
    return loadLocalStore().users;
  },

  async findUserById(id: string): Promise<StoredUser | null> {
    if (dbMode === 'mongodb') {
      const doc = await UserModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<StoredUser>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().users.find((u) => u.id === id) || null;
  },

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const normalized = String(email).trim().toLowerCase();
    if (dbMode === 'mongodb') {
      const doc = await UserModel.findOne({ email: normalized }).lean();
      return doc ? stripDoc<StoredUser>(doc as Record<string, unknown>) : null;
    }
    return (
      loadLocalStore().users.find((u) => u.email.toLowerCase() === normalized) || null
    );
  },

  async createUser(user: StoredUser): Promise<StoredUser> {
    if (dbMode === 'mongodb') {
      await UserModel.create(user);
      return user;
    }
    const s = loadLocalStore();
    s.users.push(user);
    saveLocalStore();
    return user;
  },

  async updateUser(id: string, updates: Partial<StoredUser>): Promise<StoredUser | null> {
    if (dbMode === 'mongodb') {
      const doc = await UserModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<StoredUser>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    s.users[idx] = { ...s.users[idx], ...updates };
    saveLocalStore();
    return s.users[idx];
  },

  async listListings(options?: { includeDeleted?: boolean }): Promise<MarketplaceListing[]> {
    const includeDeleted = Boolean(options?.includeDeleted);
    if (dbMode === 'mongodb') {
      const query = includeDeleted ? {} : { isDeleted: { $ne: true } };
      const docs = await ListingModel.find(query).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<MarketplaceListing>(d as Record<string, unknown>));
    }
    return loadLocalStore()
      .listings.filter((l) => (includeDeleted ? true : !l.isDeleted))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async findListingById(id: string): Promise<MarketplaceListing | null> {
    if (dbMode === 'mongodb') {
      const doc = await ListingModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<MarketplaceListing>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().listings.find((l) => l.id === id) || null;
  },

  async createListing(listing: MarketplaceListing): Promise<MarketplaceListing> {
    if (dbMode === 'mongodb') {
      await ListingModel.create(listing);
      return listing;
    }
    const s = loadLocalStore();
    s.listings.unshift(listing);
    saveLocalStore();
    return listing;
  },

  async updateListing(
    id: string,
    updates: Partial<MarketplaceListing>
  ): Promise<MarketplaceListing | null> {
    if (dbMode === 'mongodb') {
      const doc = await ListingModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<MarketplaceListing>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.listings.findIndex((l) => l.id === id);
    if (idx === -1) return null;
    s.listings[idx] = { ...s.listings[idx], ...updates };
    saveLocalStore();
    return s.listings[idx];
  },

  async incrementListingViews(id: string): Promise<MarketplaceListing | null> {
    if (dbMode === 'mongodb') {
      const doc = await ListingModel.findOneAndUpdate(
        { id: String(id) },
        { $inc: { views: 1 } },
        { new: true }
      ).lean();
      return doc ? stripDoc<MarketplaceListing>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.listings.findIndex((l) => l.id === id);
    if (idx === -1) return null;
    s.listings[idx] = { ...s.listings[idx], views: (s.listings[idx].views || 0) + 1 };
    saveLocalStore();
    return s.listings[idx];
  },

  async softDeleteListing(id: string, actorId: string): Promise<MarketplaceListing | null> {
    return this.updateListing(id, {
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: actorId,
    });
  },

  async restoreListing(id: string): Promise<MarketplaceListing | null> {
    return this.updateListing(id, {
      isDeleted: false,
      deletedAt: '',
      deletedBy: '',
    });
  },

  async deleteListing(id: string): Promise<boolean> {
    if (dbMode === 'mongodb') {
      const res = await ListingModel.deleteOne({ id: String(id) });
      return res.deletedCount > 0;
    }
    const s = loadLocalStore();
    const before = s.listings.length;
    s.listings = s.listings.filter((l) => l.id !== id);
    saveLocalStore();
    return s.listings.length < before;
  },

  async listInquiries(): Promise<ProductInquiry[]> {
    if (dbMode === 'mongodb') {
      const docs = await InquiryModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<ProductInquiry>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().inquiries].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async findInquiryById(id: string): Promise<ProductInquiry | null> {
    if (dbMode === 'mongodb') {
      const doc = await InquiryModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<ProductInquiry>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().inquiries.find((i) => i.id === id) || null;
  },

  async createInquiry(inquiry: ProductInquiry): Promise<ProductInquiry> {
    if (dbMode === 'mongodb') {
      await InquiryModel.create(inquiry);
      await ListingModel.updateOne(
        { id: String(inquiry.listingId) },
        { $inc: { inquiriesCount: 1 } }
      );
      return inquiry;
    }
    const s = loadLocalStore();
    s.inquiries.unshift(inquiry);
    const lIdx = s.listings.findIndex((l) => l.id === inquiry.listingId);
    if (lIdx !== -1) {
      s.listings[lIdx] = {
        ...s.listings[lIdx],
        inquiriesCount: (s.listings[lIdx].inquiriesCount || 0) + 1,
      };
    }
    saveLocalStore();
    return inquiry;
  },

  async updateInquiry(
    id: string,
    updates: Partial<ProductInquiry>
  ): Promise<ProductInquiry | null> {
    if (dbMode === 'mongodb') {
      const doc = await InquiryModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<ProductInquiry>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.inquiries.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    s.inquiries[idx] = { ...s.inquiries[idx], ...updates };
    saveLocalStore();
    return s.inquiries[idx];
  },

  async listAuctions(options?: { includeDeleted?: boolean }): Promise<AuctionLot[]> {
    const includeDeleted = Boolean(options?.includeDeleted);
    if (dbMode === 'mongodb') {
      const query = includeDeleted ? {} : { isDeleted: { $ne: true } };
      const docs = await AuctionLotModel.find(query).lean();
      return docs.map((d) => stripDoc<AuctionLot>(d as Record<string, unknown>));
    }
    return loadLocalStore().auctions.filter((a) => (includeDeleted ? true : !a.isDeleted));
  },

  async findAuctionById(id: string): Promise<AuctionLot | null> {
    if (dbMode === 'mongodb') {
      const doc = await AuctionLotModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<AuctionLot>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().auctions.find((a) => a.id === id) || null;
  },

  async createAuction(lot: AuctionLot): Promise<AuctionLot> {
    if (dbMode === 'mongodb') {
      await AuctionLotModel.create(lot);
      return lot;
    }
    const s = loadLocalStore();
    s.auctions.unshift(lot);
    saveLocalStore();
    return lot;
  },

  async updateAuction(id: string, updates: Partial<AuctionLot>): Promise<AuctionLot | null> {
    if (dbMode === 'mongodb') {
      const doc = await AuctionLotModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<AuctionLot>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.auctions.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    s.auctions[idx] = { ...s.auctions[idx], ...updates };
    saveLocalStore();
    return s.auctions[idx];
  },

  async softDeleteAuction(id: string, actorId: string): Promise<AuctionLot | null> {
    return this.updateAuction(id, {
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: actorId,
    });
  },

  async restoreAuction(id: string): Promise<AuctionLot | null> {
    return this.updateAuction(id, {
      isDeleted: false,
      deletedAt: '',
      deletedBy: '',
    });
  },

  async deleteAuction(id: string): Promise<boolean> {
    if (dbMode === 'mongodb') {
      const res = await AuctionLotModel.deleteOne({ id: String(id) });
      return res.deletedCount > 0;
    }
    const s = loadLocalStore();
    const before = s.auctions.length;
    s.auctions = s.auctions.filter((a) => a.id !== id);
    saveLocalStore();
    return s.auctions.length < before;
  },

  async listEmdRecords(): Promise<EmdRecord[]> {
    if (dbMode === 'mongodb') {
      const docs = await EmdRecordModel.find({}).sort({ date: -1 }).lean();
      return docs.map((d) => stripDoc<EmdRecord>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().emdRecords].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  },

  async findEmdRecordById(id: string): Promise<EmdRecord | null> {
    if (dbMode === 'mongodb') {
      const doc = await EmdRecordModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<EmdRecord>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().emdRecords.find((e) => e.id === id) || null;
  },

  async addEmdRecord(record: EmdRecord): Promise<EmdRecord> {
    if (dbMode === 'mongodb') {
      await EmdRecordModel.create(record);
      return record;
    }
    const s = loadLocalStore();
    s.emdRecords.unshift(record);
    saveLocalStore();
    return record;
  },

  async updateEmdRecord(id: string, updates: Partial<EmdRecord>): Promise<EmdRecord | null> {
    if (dbMode === 'mongodb') {
      const doc = await EmdRecordModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<EmdRecord>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.emdRecords.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    s.emdRecords[idx] = { ...s.emdRecords[idx], ...updates };
    saveLocalStore();
    return s.emdRecords[idx];
  },

  async listActivityLogs(
    limitOrFilter:
      | number
      | {
          limit?: number;
          userId?: string;
          company?: string;
          activityType?: string;
          startDate?: string;
          endDate?: string;
          status?: string;
        } = 200
  ): Promise<ActivityLog[]> {
    const opts = typeof limitOrFilter === 'number' ? { limit: limitOrFilter } : limitOrFilter || {};
    const safeLimit = Math.min(500, Math.max(1, Number(opts.limit) || 200));

    let items: ActivityLog[];
    if (dbMode === 'mongodb') {
      const docs = await ActivityLogModel.find({})
        .sort({ createdAt: -1 })
        .limit(500)
        .lean();
      items = docs.map((d) => stripDoc<ActivityLog>(d as Record<string, unknown>));
    } else {
      items = [...loadLocalStore().activityLogs].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }

    if (opts.userId) {
      items = items.filter((l) => (l.userId || l.actorId) === opts.userId);
    }
    if (opts.company?.trim()) {
      const q = opts.company.trim().toLowerCase();
      items = items.filter(
        (l) =>
          (l.companyName || '').toLowerCase().includes(q) ||
          (l.actorName || '').toLowerCase().includes(q)
      );
    }
    if (opts.activityType && opts.activityType !== 'all') {
      const t = opts.activityType.trim().toLowerCase();
      items = items.filter(
        (l) =>
          (l.activityType || l.action || '').toLowerCase() === t ||
          (l.entityType || '').toLowerCase() === t
      );
    }
    if (opts.status && opts.status !== 'all') {
      items = items.filter((l) => (l.status || 'success') === opts.status);
    }
    if (opts.startDate) {
      const startMs = Date.parse(opts.startDate);
      if (Number.isFinite(startMs)) {
        items = items.filter((l) => new Date(l.createdAt).getTime() >= startMs);
      }
    }
    if (opts.endDate) {
      const endMs = Date.parse(opts.endDate) + 86400 * 1000 - 1;
      if (Number.isFinite(endMs)) {
        items = items.filter((l) => new Date(l.createdAt).getTime() <= endMs);
      }
    }

    return items.slice(0, safeLimit);
  },

  async logActivity(
    entry: Omit<ActivityLog, 'id' | 'createdAt'>
  ): Promise<ActivityLog> {
    const safeDetails = String(entry.details || '')
      .replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer [REDACTED]')
      .replace(/password\s*[:=]\s*\S+/gi, 'password=[REDACTED]')
      .slice(0, 500);
    let companyName = entry.companyName || '';
    if (!companyName && entry.actorId && entry.actorId !== 'public' && entry.actorId !== 'system') {
      const u = await this.findUserById(entry.actorId).catch(() => null);
      if (u?.companyName) companyName = u.companyName;
    }
    const log: ActivityLog = {
      id: `act-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      ...entry,
      details: safeDetails,
      userId: entry.userId || entry.actorId,
      userRole: entry.userRole || entry.actorRole,
      companyName,
      activityType: entry.activityType || entry.action,
      recordId: entry.recordId || entry.entityId,
      status: entry.status || 'success',
      createdAt: new Date().toISOString(),
    };
    if (dbMode === 'mongodb') {
      await ActivityLogModel.create(log);
      return log;
    }
    const s = loadLocalStore();
    s.activityLogs.unshift(log);
    if (s.activityLogs.length > 500) {
      s.activityLogs = s.activityLogs.slice(0, 500);
    }
    saveLocalStore();
    return log;
  },

  async listTransactions(): Promise<TransactionRecord[]> {
    return loadLocalStore().transactions;
  },

  async getSettings(): Promise<MonetizationSettings> {
    if (dbMode === 'mongodb') {
      const doc = await PlatformConfigModel.findOne({ key: 'default' }).lean();
      if (doc) {
        const clean = stripDoc<MonetizationSettings & { key?: string }>(
          doc as Record<string, unknown>
        );
        return {
          ...DEFAULT_SETTINGS,
          ...clean,
          freeLaunchPhase: Boolean(clean.freeLaunchPhase),
          listingFeesEnabled: Boolean(clean.listingFeesEnabled),
          subscriptionsEnabled: Boolean(clean.subscriptionsEnabled),
          commissionsEnabled: Boolean(clean.commissionsEnabled),
          standardListingFee: Number(clean.standardListingFee) || 0,
          commissionRatePercent: Number(clean.commissionRatePercent) || 0,
          siteBannerText: String(clean.siteBannerText || DEFAULT_SETTINGS.siteBannerText),
        };
      }
    }
    return { ...DEFAULT_SETTINGS, ...loadLocalStore().monetizationSettings };
  },

  async updateSettings(updates: Partial<MonetizationSettings>): Promise<MonetizationSettings> {
    const current = await this.getSettings();
    const numField = (val: unknown, fallback: number) =>
      typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : fallback;
    const next: MonetizationSettings = {
      freeLaunchPhase:
        typeof updates.freeLaunchPhase === 'boolean'
          ? updates.freeLaunchPhase
          : current.freeLaunchPhase,
      listingFeesEnabled:
        typeof updates.listingFeesEnabled === 'boolean'
          ? updates.listingFeesEnabled
          : current.listingFeesEnabled,
      subscriptionsEnabled:
        typeof updates.subscriptionsEnabled === 'boolean'
          ? updates.subscriptionsEnabled
          : current.subscriptionsEnabled,
      commissionsEnabled:
        typeof updates.commissionsEnabled === 'boolean'
          ? updates.commissionsEnabled
          : current.commissionsEnabled,
      standardListingFee: numField(updates.standardListingFee, current.standardListingFee),
      commissionRatePercent: numField(
        updates.commissionRatePercent,
        current.commissionRatePercent
      ),
      siteBannerText:
        typeof updates.siteBannerText === 'string' && updates.siteBannerText.trim()
          ? updates.siteBannerText.trim().slice(0, 240)
          : current.siteBannerText,
      freeListingLimit: numField(updates.freeListingLimit, current.freeListingLimit ?? 10),
      transactionFeePercent: numField(
        updates.transactionFeePercent,
        current.transactionFeePercent ?? 1.5
      ),
      forwardAuctionFeePercent: numField(
        updates.forwardAuctionFeePercent,
        current.forwardAuctionFeePercent ?? 2.5
      ),
      reverseAuctionFeePercent: numField(
        updates.reverseAuctionFeePercent,
        current.reverseAuctionFeePercent ?? 2.0
      ),
      scrapAuctionFeePercent: numField(
        updates.scrapAuctionFeePercent,
        current.scrapAuctionFeePercent ?? 2.5
      ),
      machineryAuctionFeePercent: numField(
        updates.machineryAuctionFeePercent,
        current.machineryAuctionFeePercent ?? 2.0
      ),
      auctionListingSetupFeeINR: numField(
        updates.auctionListingSetupFeeINR,
        current.auctionListingSetupFeeINR ?? 4999
      ),
      boostToTopPriceINR: numField(updates.boostToTopPriceINR, current.boostToTopPriceINR ?? 499),
      boostDurationDays: numField(updates.boostDurationDays, current.boostDurationDays ?? 7),
      featuredListingPriceINR: numField(
        updates.featuredListingPriceINR,
        current.featuredListingPriceINR ?? 1499
      ),
      featuredDurationDays: numField(
        updates.featuredDurationDays,
        current.featuredDurationDays ?? 30
      ),
      sponsoredSearchPriceINR: numField(
        updates.sponsoredSearchPriceINR,
        current.sponsoredSearchPriceINR ?? 3499
      ),
      adBannerPriceINR: numField(updates.adBannerPriceINR, current.adBannerPriceINR ?? 7999),
    };

    if (dbMode === 'mongodb') {
      await PlatformConfigModel.findOneAndUpdate(
        { key: 'default' },
        { $set: next },
        { upsert: true }
      );
    }
    const s = loadLocalStore();
    s.monetizationSettings = next;
    saveLocalStore();
    return next;
  },

  async getContactInfo(): Promise<AdminContactInfo> {
    if (dbMode === 'mongodb') {
      const doc = await ContactConfigModel.findOne({ key: 'default' }).lean();
      if (doc) {
        const clean = stripDoc<AdminContactInfo & { key?: string }>(
          doc as Record<string, unknown>
        );
        return {
          contactPersonName: String(clean.contactPersonName || DEFAULT_CONTACT_INFO.contactPersonName),
          phone: String(clean.phone || DEFAULT_CONTACT_INFO.phone),
          whatsappNumber: String(clean.whatsappNumber || DEFAULT_CONTACT_INFO.whatsappNumber),
          email: String(clean.email || DEFAULT_CONTACT_INFO.email),
          address: String(clean.address || DEFAULT_CONTACT_INFO.address),
          operatingHours: String(clean.operatingHours || DEFAULT_CONTACT_INFO.operatingHours),
          enablePhone: typeof clean.enablePhone === 'boolean' ? clean.enablePhone : true,
          enableWhatsapp: typeof clean.enableWhatsapp === 'boolean' ? clean.enableWhatsapp : true,
          enableEmail: typeof clean.enableEmail === 'boolean' ? clean.enableEmail : true,
          isApproved: typeof clean.isApproved === 'boolean' ? clean.isApproved : true,
          updatedAt: String(clean.updatedAt || new Date().toISOString()),
        };
      }
    }
    return loadLocalStore().contactInfo;
  },

  async updateContactInfo(updates: Partial<AdminContactInfo>): Promise<AdminContactInfo> {
    const current = await this.getContactInfo();
    const next: AdminContactInfo = {
      contactPersonName:
        typeof updates.contactPersonName === 'string' && updates.contactPersonName.trim()
          ? updates.contactPersonName.trim().slice(0, 120)
          : current.contactPersonName,
      phone:
        typeof updates.phone === 'string' && updates.phone.trim()
          ? updates.phone.trim().slice(0, 40)
          : current.phone,
      whatsappNumber:
        typeof updates.whatsappNumber === 'string' && updates.whatsappNumber.trim()
          ? updates.whatsappNumber.trim().slice(0, 40)
          : current.whatsappNumber,
      email:
        typeof updates.email === 'string' && updates.email.trim()
          ? updates.email.trim().slice(0, 120)
          : current.email,
      address:
        typeof updates.address === 'string' && updates.address.trim()
          ? updates.address.trim().slice(0, 320)
          : current.address,
      operatingHours:
        typeof updates.operatingHours === 'string' && updates.operatingHours.trim()
          ? updates.operatingHours.trim().slice(0, 120)
          : current.operatingHours,
      enablePhone:
        typeof updates.enablePhone === 'boolean' ? updates.enablePhone : current.enablePhone,
      enableWhatsapp:
        typeof updates.enableWhatsapp === 'boolean'
          ? updates.enableWhatsapp
          : current.enableWhatsapp,
      enableEmail:
        typeof updates.enableEmail === 'boolean' ? updates.enableEmail : current.enableEmail,
      isApproved:
        typeof updates.isApproved === 'boolean' ? updates.isApproved : current.isApproved,
      updatedAt: new Date().toISOString(),
    };

    if (dbMode === 'mongodb') {
      await ContactConfigModel.findOneAndUpdate(
        { key: 'default' },
        { $set: next },
        { upsert: true, new: true, runValidators: true }
      );
    }
    const s = loadLocalStore();
    s.contactInfo = next;
    saveLocalStore();
    return next;
  },

  async listBusinessInquiries(): Promise<BusinessInquiry[]> {
    if (dbMode === 'mongodb') {
      const docs = await BusinessInquiryModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<BusinessInquiry>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().businessInquiries].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async createBusinessInquiry(inq: BusinessInquiry): Promise<BusinessInquiry> {
    if (dbMode === 'mongodb') {
      await BusinessInquiryModel.create(inq);
      return inq;
    }
    const s = loadLocalStore();
    s.businessInquiries.unshift(inq);
    saveLocalStore();
    return inq;
  },

  async findBusinessInquiryById(id: string): Promise<BusinessInquiry | null> {
    if (dbMode === 'mongodb') {
      const doc = await BusinessInquiryModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<BusinessInquiry>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().businessInquiries.find((i) => i.id === id) || null;
  },

  async updateBusinessInquiry(
    id: string,
    updates: Partial<Pick<BusinessInquiry, 'status' | 'adminNotes' | 'assignedTo' | 'followUps'>>
  ): Promise<BusinessInquiry | null> {
    if (dbMode === 'mongodb') {
      const doc = await BusinessInquiryModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<BusinessInquiry>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.businessInquiries.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    s.businessInquiries[idx] = { ...s.businessInquiries[idx], ...updates };
    saveLocalStore();
    return s.businessInquiries[idx];
  },

  async listCatalogues(options?: { includeDeleted?: boolean }): Promise<CatalogueImport[]> {
    const includeDeleted = Boolean(options?.includeDeleted);
    if (dbMode === 'mongodb') {
      const query = includeDeleted ? {} : { isDeleted: { $ne: true } };
      const docs = await CatalogueImportModel.find(query).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<CatalogueImport>(d as Record<string, unknown>));
    }
    return loadLocalStore()
      .catalogues.filter((c) => (includeDeleted ? true : !c.isDeleted))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async findCatalogueById(id: string): Promise<CatalogueImport | null> {
    if (dbMode === 'mongodb') {
      const doc = await CatalogueImportModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<CatalogueImport>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().catalogues.find((c) => c.id === id) || null;
  },

  async createCatalogue(cat: CatalogueImport): Promise<CatalogueImport> {
    if (dbMode === 'mongodb') {
      await CatalogueImportModel.create(cat);
      return cat;
    }
    const s = loadLocalStore();
    s.catalogues.unshift(cat);
    saveLocalStore();
    return cat;
  },

  async updateCatalogue(
    id: string,
    updates: Partial<CatalogueImport>
  ): Promise<CatalogueImport | null> {
    if (dbMode === 'mongodb') {
      const doc = await CatalogueImportModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<CatalogueImport>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.catalogues.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    s.catalogues[idx] = { ...s.catalogues[idx], ...updates };
    saveLocalStore();
    return s.catalogues[idx];
  },

  async softDeleteCatalogue(id: string, actorId: string): Promise<CatalogueImport | null> {
    return this.updateCatalogue(id, {
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: actorId,
    });
  },

  async restoreCatalogue(id: string): Promise<CatalogueImport | null> {
    return this.updateCatalogue(id, {
      isDeleted: false,
      deletedAt: '',
      deletedBy: '',
    });
  },

  async deleteCatalogue(id: string): Promise<boolean> {
    if (dbMode === 'mongodb') {
      const res = await CatalogueImportModel.deleteOne({ id: String(id) });
      return res.deletedCount > 0;
    }
    const s = loadLocalStore();
    const before = s.catalogues.length;
    s.catalogues = s.catalogues.filter((c) => c.id !== id);
    saveLocalStore();
    return s.catalogues.length < before;
  },

  async listAuctionLeads(): Promise<AuctionLead[]> {
    if (dbMode === 'mongodb') {
      const docs = await AuctionLeadModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<AuctionLead>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().auctionLeads].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async createAuctionLead(lead: AuctionLead): Promise<AuctionLead> {
    if (dbMode === 'mongodb') {
      await AuctionLeadModel.create(lead);
      return lead;
    }
    const s = loadLocalStore();
    s.auctionLeads.unshift(lead);
    saveLocalStore();
    return lead;
  },

  async updateAuctionLead(
    id: string,
    updates: Partial<AuctionLead>
  ): Promise<AuctionLead | null> {
    if (dbMode === 'mongodb') {
      const doc = await AuctionLeadModel.findOneAndUpdate(
        { id: String(id) },
        { $set: { ...updates, updatedAt: new Date().toISOString() } },
        { new: true }
      ).lean();
      return doc ? stripDoc<AuctionLead>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.auctionLeads.findIndex((l) => l.id === id);
    if (idx === -1) return null;
    s.auctionLeads[idx] = {
      ...s.auctionLeads[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    saveLocalStore();
    return s.auctionLeads[idx];
  },

  async listLogisticsRequests(): Promise<LogisticsRequest[]> {
    if (dbMode === 'mongodb') {
      const docs = await LogisticsRequestModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<LogisticsRequest>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().logisticsRequests].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async createLogisticsRequest(reqItem: LogisticsRequest): Promise<LogisticsRequest> {
    if (dbMode === 'mongodb') {
      await LogisticsRequestModel.create(reqItem);
      return reqItem;
    }
    const s = loadLocalStore();
    s.logisticsRequests.unshift(reqItem);
    saveLocalStore();
    return reqItem;
  },

  async updateLogisticsRequest(
    id: string,
    updates: Partial<LogisticsRequest>
  ): Promise<LogisticsRequest | null> {
    if (dbMode === 'mongodb') {
      const doc = await LogisticsRequestModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<LogisticsRequest>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.logisticsRequests.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    s.logisticsRequests[idx] = { ...s.logisticsRequests[idx], ...updates };
    saveLocalStore();
    return s.logisticsRequests[idx];
  },

  async listVerificationRequests(): Promise<VerificationRequest[]> {
    if (dbMode === 'mongodb') {
      const docs = await VerificationRequestModel.find({}).sort({ submittedAt: -1 }).lean();
      return docs.map((d) => stripDoc<VerificationRequest>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().verificationRequests].sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
  },

  async createVerificationRequest(reqItem: VerificationRequest): Promise<VerificationRequest> {
    if (dbMode === 'mongodb') {
      await VerificationRequestModel.create(reqItem);
      return reqItem;
    }
    const s = loadLocalStore();
    s.verificationRequests.unshift(reqItem);
    saveLocalStore();
    return reqItem;
  },

  async updateVerificationRequest(
    id: string,
    updates: Partial<VerificationRequest>
  ): Promise<VerificationRequest | null> {
    if (dbMode === 'mongodb') {
      const doc = await VerificationRequestModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<VerificationRequest>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.verificationRequests.findIndex((v) => v.id === id);
    if (idx === -1) return null;
    s.verificationRequests[idx] = { ...s.verificationRequests[idx], ...updates };
    saveLocalStore();
    return s.verificationRequests[idx];
  },

  async syncSellerVerifiedOnListings(sellerId: string, verified: boolean): Promise<void> {
    if (dbMode === 'mongodb') {
      await ListingModel.updateMany(
        { sellerId: String(sellerId) },
        { $set: { sellerVerified: verified } }
      );
      return;
    }
    const s = loadLocalStore();
    s.listings = s.listings.map((l) =>
      l.sellerId === sellerId ? { ...l, sellerVerified: verified } : l
    );
    saveLocalStore();
  },

  async syncSellerPrivacyOnListings(
    sellerId: string,
    privacy: {
      showPhonePublicly?: boolean;
      showEmailPublicly?: boolean;
      allowWhatsappContact?: boolean;
    }
  ): Promise<void> {
    const patch: Record<string, boolean> = {};
    if (typeof privacy.showPhonePublicly === 'boolean') {
      patch.showPhonePublicly = privacy.showPhonePublicly;
    }
    if (typeof privacy.showEmailPublicly === 'boolean') {
      patch.showEmailPublicly = privacy.showEmailPublicly;
    }
    if (typeof privacy.allowWhatsappContact === 'boolean') {
      patch.allowWhatsappContact = privacy.allowWhatsappContact;
    }
    if (Object.keys(patch).length === 0) return;
    if (dbMode === 'mongodb') {
      await ListingModel.updateMany({ sellerId: String(sellerId) }, { $set: patch });
      return;
    }
    const s = loadLocalStore();
    s.listings = s.listings.map((l) =>
      l.sellerId === sellerId ? { ...l, ...patch } : l
    );
    saveLocalStore();
  },

  async listQuotations(): Promise<Quotation[]> {
    if (dbMode === 'mongodb') {
      const docs = await QuotationModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<Quotation>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().quotations].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async findQuotationById(id: string): Promise<Quotation | null> {
    if (dbMode === 'mongodb') {
      const doc = await QuotationModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<Quotation>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().quotations.find((q) => q.id === id) || null;
  },

  async createQuotation(q: Quotation): Promise<Quotation> {
    if (dbMode === 'mongodb') {
      await QuotationModel.create(q);
      return q;
    }
    const s = loadLocalStore();
    s.quotations.unshift(q);
    saveLocalStore();
    return q;
  },

  async updateQuotation(id: string, updates: Partial<Quotation>): Promise<Quotation | null> {
    const nextUpdates = { ...updates, updatedAt: new Date().toISOString() };
    if (dbMode === 'mongodb') {
      const doc = await QuotationModel.findOneAndUpdate(
        { id: String(id) },
        { $set: nextUpdates },
        { new: true }
      ).lean();
      return doc ? stripDoc<Quotation>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.quotations.findIndex((q) => q.id === id);
    if (idx === -1) return null;
    s.quotations[idx] = { ...s.quotations[idx], ...nextUpdates };
    saveLocalStore();
    return s.quotations[idx];
  },

  async listPurchaseRequirements(): Promise<PurchaseRequirement[]> {
    if (dbMode === 'mongodb') {
      const docs = await PurchaseRequirementModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<PurchaseRequirement>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().purchaseRequirements].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async findPurchaseRequirementById(id: string): Promise<PurchaseRequirement | null> {
    if (dbMode === 'mongodb') {
      const doc = await PurchaseRequirementModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<PurchaseRequirement>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().purchaseRequirements.find((r) => r.id === id) || null;
  },

  async createPurchaseRequirement(reqItem: PurchaseRequirement): Promise<PurchaseRequirement> {
    if (dbMode === 'mongodb') {
      await PurchaseRequirementModel.create(reqItem);
      return reqItem;
    }
    const s = loadLocalStore();
    s.purchaseRequirements.unshift(reqItem);
    saveLocalStore();
    return reqItem;
  },

  async updatePurchaseRequirement(
    id: string,
    updates: Partial<PurchaseRequirement>
  ): Promise<PurchaseRequirement | null> {
    if (dbMode === 'mongodb') {
      const doc = await PurchaseRequirementModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<PurchaseRequirement>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.purchaseRequirements.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    s.purchaseRequirements[idx] = { ...s.purchaseRequirements[idx], ...updates };
    saveLocalStore();
    return s.purchaseRequirements[idx];
  },

  async listPlans(): Promise<SubscriptionPlan[]> {
    if (dbMode === 'mongodb') {
      const docs = await SubscriptionPlanModel.find({}).lean();
      return docs.map((d) => stripDoc<SubscriptionPlan>(d as Record<string, unknown>));
    }
    return loadLocalStore().subscriptionPlans;
  },

  async updatePlan(
    id: string,
    updates: Partial<SubscriptionPlan>
  ): Promise<SubscriptionPlan | null> {
    if (dbMode === 'mongodb') {
      const doc = await SubscriptionPlanModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<SubscriptionPlan>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.subscriptionPlans.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    s.subscriptionPlans[idx] = { ...s.subscriptionPlans[idx], ...updates };
    saveLocalStore();
    return s.subscriptionPlans[idx];
  },

  async createPlan(plan: SubscriptionPlan): Promise<SubscriptionPlan> {
    if (dbMode === 'mongodb') {
      await SubscriptionPlanModel.create(plan);
      return plan;
    }
    const s = loadLocalStore();
    s.subscriptionPlans.push(plan);
    saveLocalStore();
    return plan;
  },

  async deletePlan(id: string): Promise<boolean> {
    if (dbMode === 'mongodb') {
      const res = await SubscriptionPlanModel.deleteOne({ id: String(id) });
      return res.deletedCount > 0;
    }
    const s = loadLocalStore();
    const before = s.subscriptionPlans.length;
    s.subscriptionPlans = s.subscriptionPlans.filter((p) => p.id !== id);
    saveLocalStore();
    return s.subscriptionPlans.length < before;
  },

  async getPaymentConfig(): Promise<PaymentGatewayConfig> {
    if (dbMode === 'mongodb') {
      const doc = await PaymentConfigModel.findOne({ key: 'default' }).lean();
      if (doc) {
        const clean = stripDoc<PaymentGatewayConfig & { key?: string }>(
          doc as Record<string, unknown>
        );
        return {
          provider: clean.provider || 'Manual Invoice / NEFT',
          enabled: typeof clean.enabled === 'boolean' ? clean.enabled : true,
          publicKeyOrMerchantId: clean.publicKeyOrMerchantId || '',
          upiId: clean.upiId || '',
          bankDetails: clean.bankDetails || DEFAULT_PAYMENT_CONFIG.bankDetails,
          gstBillingNote: clean.gstBillingNote || DEFAULT_PAYMENT_CONFIG.gstBillingNote,
          updatedAt: clean.updatedAt || new Date().toISOString(),
        };
      }
    }
    return loadLocalStore().paymentConfig;
  },

  async updatePaymentConfig(
    updates: Partial<PaymentGatewayConfig>
  ): Promise<PaymentGatewayConfig> {
    const current = await this.getPaymentConfig();
    const next: PaymentGatewayConfig = {
      provider: updates.provider || current.provider,
      enabled: typeof updates.enabled === 'boolean' ? updates.enabled : current.enabled,
      publicKeyOrMerchantId:
        typeof updates.publicKeyOrMerchantId === 'string'
          ? updates.publicKeyOrMerchantId.trim().slice(0, 120)
          : current.publicKeyOrMerchantId,
      upiId:
        typeof updates.upiId === 'string' ? updates.upiId.trim().slice(0, 120) : current.upiId,
      bankDetails:
        typeof updates.bankDetails === 'string'
          ? updates.bankDetails.trim().slice(0, 500)
          : current.bankDetails,
      gstBillingNote:
        typeof updates.gstBillingNote === 'string'
          ? updates.gstBillingNote.trim().slice(0, 240)
          : current.gstBillingNote,
      updatedAt: new Date().toISOString(),
    };
    if (dbMode === 'mongodb') {
      await PaymentConfigModel.findOneAndUpdate(
        { key: 'default' },
        { $set: next },
        { upsert: true }
      );
    }
    const s = loadLocalStore();
    s.paymentConfig = next;
    saveLocalStore();
    return next;
  },

  async listPlanRequests(): Promise<PlanRequest[]> {
    if (dbMode === 'mongodb') {
      const docs = await PlanRequestModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<PlanRequest>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().planRequests].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async findPlanRequestById(id: string): Promise<PlanRequest | null> {
    if (dbMode === 'mongodb') {
      const doc = await PlanRequestModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<PlanRequest>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().planRequests.find((r) => r.id === id) || null;
  },

  async createPlanRequest(reqItem: PlanRequest): Promise<PlanRequest> {
    if (dbMode === 'mongodb') {
      await PlanRequestModel.create(reqItem);
      return reqItem;
    }
    const s = loadLocalStore();
    s.planRequests.unshift(reqItem);
    saveLocalStore();
    return reqItem;
  },

  async updatePlanRequest(
    id: string,
    updates: Partial<PlanRequest>
  ): Promise<PlanRequest | null> {
    if (dbMode === 'mongodb') {
      const doc = await PlanRequestModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<PlanRequest>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.planRequests.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    s.planRequests[idx] = { ...s.planRequests[idx], ...updates };
    saveLocalStore();
    return s.planRequests[idx];
  },

  // ---------- INDUSTRIAL LISTING ORDERS ----------
  async listOrders(): Promise<ListingOrder[]> {
    if (dbMode === 'mongodb') {
      const docs = await ListingOrderModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<ListingOrder>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().listingOrders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async findOrderById(id: string): Promise<ListingOrder | null> {
    if (dbMode === 'mongodb') {
      const doc = await ListingOrderModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<ListingOrder>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().listingOrders.find((o) => o.id === id) || null;
  },

  async createOrder(order: ListingOrder): Promise<ListingOrder> {
    if (dbMode === 'mongodb') {
      await ListingOrderModel.create(order);
      return order;
    }
    const s = loadLocalStore();
    s.listingOrders.unshift(order);
    saveLocalStore();
    return order;
  },

  async updateOrder(id: string, updates: Partial<ListingOrder>): Promise<ListingOrder | null> {
    const nextUpdates = { ...updates, updatedAt: new Date().toISOString() };
    if (dbMode === 'mongodb') {
      const doc = await ListingOrderModel.findOneAndUpdate(
        { id: String(id) },
        { $set: nextUpdates },
        { new: true }
      ).lean();
      return doc ? stripDoc<ListingOrder>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.listingOrders.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    s.listingOrders[idx] = { ...s.listingOrders[idx], ...nextUpdates };
    saveLocalStore();
    return s.listingOrders[idx];
  },

  // ---------- ADVERTISING CAMPAIGNS ----------
  async listAdCampaigns(): Promise<AdCampaign[]> {
    if (dbMode === 'mongodb') {
      const docs = await AdCampaignModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<AdCampaign>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().adCampaigns].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async findAdCampaignById(id: string): Promise<AdCampaign | null> {
    if (dbMode === 'mongodb') {
      const doc = await AdCampaignModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<AdCampaign>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().adCampaigns.find((c) => c.id === id) || null;
  },

  async createAdCampaign(campaign: AdCampaign): Promise<AdCampaign> {
    if (dbMode === 'mongodb') {
      await AdCampaignModel.create(campaign);
      return campaign;
    }
    const s = loadLocalStore();
    s.adCampaigns.unshift(campaign);
    saveLocalStore();
    return campaign;
  },

  async updateAdCampaign(
    id: string,
    updates: Partial<AdCampaign>
  ): Promise<AdCampaign | null> {
    if (dbMode === 'mongodb') {
      const doc = await AdCampaignModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<AdCampaign>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.adCampaigns.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    s.adCampaigns[idx] = { ...s.adCampaigns[idx], ...updates };
    saveLocalStore();
    return s.adCampaigns[idx];
  },

  // ---------- REVENUE & INVOICE LEDGER ----------
  async listRevenueTransactions(): Promise<RevenueTransaction[]> {
    if (dbMode === 'mongodb') {
      const docs = await RevenueTransactionModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<RevenueTransaction>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().revenueTransactions].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async findRevenueTransactionById(id: string): Promise<RevenueTransaction | null> {
    if (dbMode === 'mongodb') {
      const doc = await RevenueTransactionModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<RevenueTransaction>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().revenueTransactions.find((r) => r.id === id) || null;
  },

  async createRevenueTransaction(tx: RevenueTransaction): Promise<RevenueTransaction> {
    if (dbMode === 'mongodb') {
      await RevenueTransactionModel.create(tx);
      return tx;
    }
    const s = loadLocalStore();
    s.revenueTransactions.unshift(tx);
    saveLocalStore();
    return tx;
  },

  async updateRevenueTransaction(
    id: string,
    updates: Partial<RevenueTransaction>
  ): Promise<RevenueTransaction | null> {
    if (dbMode === 'mongodb') {
      const doc = await RevenueTransactionModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<RevenueTransaction>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.revenueTransactions.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    s.revenueTransactions[idx] = { ...s.revenueTransactions[idx], ...updates };
    saveLocalStore();
    return s.revenueTransactions[idx];
  },

  async computeRevenueSummary(filter?: {
    startDate?: string;
    endDate?: string;
    revenueType?: string;
    customer?: string;
  }): Promise<{ summary: RevenueSummary; transactions: RevenueTransaction[] }> {
    let all = await this.listRevenueTransactions();
    if (filter?.startDate) {
      const startMs = new Date(filter.startDate).getTime();
      if (Number.isFinite(startMs)) {
        all = all.filter((t) => new Date(t.createdAt).getTime() >= startMs);
      }
    }
    if (filter?.endDate) {
      const endMs = new Date(filter.endDate).getTime() + 86400 * 1000 - 1;
      if (Number.isFinite(endMs)) {
        all = all.filter((t) => new Date(t.createdAt).getTime() <= endMs);
      }
    }
    if (filter?.revenueType && filter.revenueType !== 'all') {
      all = all.filter((t) => t.revenueType === filter.revenueType);
    }
    if (filter?.customer?.trim()) {
      const q = filter.customer.trim().toLowerCase();
      all = all.filter(
        (t) =>
          t.customerCompany.toLowerCase().includes(q) ||
          t.customerEmail.toLowerCase().includes(q) ||
          t.invoiceNo.toLowerCase().includes(q) ||
          t.referenceCode.toLowerCase().includes(q)
      );
    }

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const verified = all.filter((t) => t.paymentStatus === 'verified');
    const pending = all.filter((t) => t.paymentStatus === 'pending');

    const sumType = (type: RevenueTransaction['revenueType']) =>
      verified
        .filter((t) => t.revenueType === type)
        .reduce((acc, t) => acc + t.totalAmountINR, 0);

    const summary: RevenueSummary = {
      totalRevenue: verified.reduce((acc, t) => acc + t.totalAmountINR, 0),
      monthlyRevenue: verified
        .filter((t) => new Date(t.createdAt).getTime() >= monthStart)
        .reduce((acc, t) => acc + t.totalAmountINR, 0),
      sellerSubscriptionRevenue: sumType('seller_subscription'),
      buyerMembershipRevenue: sumType('buyer_membership'),
      featuredListingRevenue: sumType('featured_listing'),
      advertisementRevenue: sumType('advertisement'),
      listingPackageRevenue: sumType('listing_package'),
      enterpriseRevenue: sumType('enterprise_package'),
      transactionServiceFees: sumType('transaction_fee'),
      auctionServiceRevenue: sumType('auction_service'),
      pendingSettlementINR: pending.reduce((acc, t) => acc + t.totalAmountINR, 0),
      verifiedCount: verified.length,
      pendingCount: pending.length,
    };

    return { summary, transactions: all };
  },

  // ---------- PERSISTED CATEGORIES ----------
  async listCategories(): Promise<Category[]> {
    if (dbMode === 'mongodb') {
      const docs = await CategoryModel.find({}).lean();
      return docs.map((d) => stripDoc<Category>(d as Record<string, unknown>));
    }
    return loadLocalStore().categories;
  },

  async findCategoryById(id: string): Promise<Category | null> {
    if (dbMode === 'mongodb') {
      const doc = await CategoryModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<Category>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().categories.find((c) => c.id === id) || null;
  },

  async createCategory(cat: Category): Promise<Category> {
    if (dbMode === 'mongodb') {
      await CategoryModel.create(cat);
      return cat;
    }
    const s = loadLocalStore();
    s.categories.push(cat);
    saveLocalStore();
    return cat;
  },

  async updateCategory(id: string, updates: Partial<Category>): Promise<Category | null> {
    if (dbMode === 'mongodb') {
      const doc = await CategoryModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<Category>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.categories.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    s.categories[idx] = { ...s.categories[idx], ...updates };
    saveLocalStore();
    return s.categories[idx];
  },

  async deleteCategory(id: string): Promise<boolean> {
    if (dbMode === 'mongodb') {
      const res = await CategoryModel.deleteOne({ id: String(id) });
      return res.deletedCount > 0;
    }
    const s = loadLocalStore();
    const before = s.categories.length;
    s.categories = s.categories.filter((c) => c.id !== id);
    saveLocalStore();
    return s.categories.length < before;
  },

  // ---------- LISTING FRAUD / SPAM REPORTS ----------
  async listListingReports(): Promise<ListingReport[]> {
    if (dbMode === 'mongodb') {
      const docs = await ListingReportModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map((d) => stripDoc<ListingReport>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().listingReports].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async findListingReportById(id: string): Promise<ListingReport | null> {
    if (dbMode === 'mongodb') {
      const doc = await ListingReportModel.findOne({ id: String(id) }).lean();
      return doc ? stripDoc<ListingReport>(doc as Record<string, unknown>) : null;
    }
    return loadLocalStore().listingReports.find((r) => r.id === id) || null;
  },

  async createListingReport(report: ListingReport): Promise<ListingReport> {
    if (dbMode === 'mongodb') {
      await ListingReportModel.create(report);
      return report;
    }
    const s = loadLocalStore();
    s.listingReports.unshift(report);
    saveLocalStore();
    return report;
  },

  async updateListingReport(
    id: string,
    updates: Partial<ListingReport>
  ): Promise<ListingReport | null> {
    if (dbMode === 'mongodb') {
      const doc = await ListingReportModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<ListingReport>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = s.listingReports.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    s.listingReports[idx] = { ...s.listingReports[idx], ...updates };
    saveLocalStore();
    return s.listingReports[idx];
  },

  // ---------- CENTRAL ENTERPRISE NOTIFICATIONS ----------
  async listNotificationsAll(): Promise<ServerNotification[]> {
    if (dbMode === 'mongodb') {
      const docs = await NotificationModel.find({}).sort({ timestamp: -1 }).limit(300).lean();
      return docs.map((d) => stripDoc<ServerNotification>(d as Record<string, unknown>));
    }
    return [...loadLocalStore().notifications].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  },

  async listNotificationsForUser(userId: string, role: UserRole): Promise<ServerNotification[]> {
    const matches = (n: ServerNotification) =>
      Boolean(n.broadcast) ||
      n.recipientUserId === userId ||
      (Array.isArray(n.recipientRoles) && n.recipientRoles.includes(role));

    const all = await this.listNotificationsAll();
    return all
      .filter(matches)
      .slice(0, 100)
      .map((n) => ({
        ...n,
        read: Array.isArray(n.readBy) ? n.readBy.includes(userId) : Boolean(n.read),
      }));
  },

  async createNotification(
    input: Omit<ServerNotification, 'id' | 'timestamp' | 'read' | 'readBy'> & {
      id?: string;
      timestamp?: string;
    }
  ): Promise<ServerNotification> {
    const entry: ServerNotification = {
      ...input,
      id: input.id || `notif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      timestamp: input.timestamp || new Date().toISOString(),
      read: false,
      readBy: [],
    };
    if (dbMode === 'mongodb') {
      await NotificationModel.create(entry);
      return entry;
    }
    const s = loadLocalStore();
    s.notifications.unshift(entry);
    if (s.notifications.length > 500) {
      s.notifications = s.notifications.slice(0, 500);
    }
    saveLocalStore();
    return entry;
  },

  async markNotificationRead(id: string, userId: string): Promise<boolean> {
    if (dbMode === 'mongodb') {
      const res = await NotificationModel.updateOne(
        { id: String(id) },
        { $addToSet: { readBy: userId } }
      );
      return res.modifiedCount > 0 || res.matchedCount > 0;
    }
    const s = loadLocalStore();
    const target = s.notifications.find((n) => n.id === id);
    if (!target) return false;
    const readBy = Array.isArray(target.readBy) ? target.readBy : [];
    if (!readBy.includes(userId)) {
      target.readBy = [...readBy, userId];
      saveLocalStore();
    }
    return true;
  },

  async markAllNotificationsRead(userId: string, role: UserRole): Promise<void> {
    if (dbMode === 'mongodb') {
      await NotificationModel.updateMany(
        {
          $or: [
            { broadcast: true },
            { recipientUserId: userId },
            { recipientRoles: role },
          ],
        },
        { $addToSet: { readBy: userId } }
      );
      return;
    }
    const s = loadLocalStore();
    let changed = false;
    s.notifications = s.notifications.map((n) => {
      const relevant =
        Boolean(n.broadcast) ||
        n.recipientUserId === userId ||
        (Array.isArray(n.recipientRoles) && n.recipientRoles.includes(role));
      if (!relevant) return n;
      const readBy = Array.isArray(n.readBy) ? n.readBy : [];
      if (readBy.includes(userId)) return n;
      changed = true;
      return { ...n, readBy: [...readBy, userId] };
    });
    if (changed) saveLocalStore();
  },

  // ---------- SELLER PAYOUT REQUESTS & SETTLEMENTS ----------
  async listSellerPayouts(sellerId?: string): Promise<SellerPayoutRequest[]> {
    if (dbMode === 'mongodb') {
      const query = sellerId ? { sellerId: String(sellerId) } : {};
      const docs = await SellerPayoutModel.find(query).sort({ requestedAt: -1 }).lean();
      return docs.map((d) => stripDoc<SellerPayoutRequest>(d as Record<string, unknown>));
    }
    const items = [...(loadLocalStore().sellerPayouts || [])];
    const filtered = sellerId ? items.filter((p) => p.sellerId === sellerId) : items;
    return filtered.sort(
      (a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
    );
  },

  async createSellerPayout(payout: SellerPayoutRequest): Promise<SellerPayoutRequest> {
    if (dbMode === 'mongodb') {
      await SellerPayoutModel.create(payout);
      return payout;
    }
    const s = loadLocalStore();
    if (!Array.isArray(s.sellerPayouts)) s.sellerPayouts = [];
    s.sellerPayouts.unshift(payout);
    saveLocalStore();
    return payout;
  },

  async updateSellerPayout(
    id: string,
    updates: Partial<SellerPayoutRequest>
  ): Promise<SellerPayoutRequest | null> {
    if (dbMode === 'mongodb') {
      const doc = await SellerPayoutModel.findOneAndUpdate(
        { id: String(id) },
        { $set: updates },
        { new: true }
      ).lean();
      return doc ? stripDoc<SellerPayoutRequest>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = (s.sellerPayouts || []).findIndex((p) => p.id === id);
    if (idx === -1) return null;
    s.sellerPayouts[idx] = { ...s.sellerPayouts[idx], ...updates };
    saveLocalStore();
    return s.sellerPayouts[idx];
  },

  // ---------- USER SESSIONS (ACTIVE / EXPIRED / LOGOUT) ----------
  async createSession(session: Omit<UserSession, 'id'>): Promise<UserSession> {
    const entry: UserSession = {
      id: `sess-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      ...session,
    };
    if (dbMode === 'mongodb') {
      await UserSessionModel.create(entry);
      return entry;
    }
    const s = loadLocalStore();
    if (!Array.isArray(s.sessions)) s.sessions = [];
    s.sessions.unshift(entry);
    if (s.sessions.length > 500) {
      s.sessions = s.sessions.slice(0, 500);
    }
    saveLocalStore();
    return entry;
  },

  async findSessionByTokenId(tokenId: string): Promise<UserSession | null> {
    if (!tokenId) return null;
    if (dbMode === 'mongodb') {
      const doc = await UserSessionModel.findOne({ tokenId: String(tokenId) }).lean();
      return doc ? stripDoc<UserSession>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    return (s.sessions || []).find((item) => item.tokenId === tokenId) || null;
  },

  async touchSession(tokenId: string, userId: string): Promise<void> {
    const nowIso = new Date().toISOString();
    if (dbMode === 'mongodb') {
      await UserSessionModel.updateOne(
        { tokenId: String(tokenId), status: 'active' },
        { $set: { lastActiveAt: nowIso } }
      );
      await UserModel.updateOne({ id: String(userId) }, { $set: { lastActiveAt: nowIso } });
      return;
    }
    const s = loadLocalStore();
    let changed = false;
    s.sessions = (s.sessions || []).map((item) => {
      if (item.tokenId === tokenId && item.status === 'active') {
        changed = true;
        return { ...item, lastActiveAt: nowIso };
      }
      return item;
    });
    const uIdx = s.users.findIndex((u) => u.id === userId);
    if (uIdx !== -1) {
      s.users[uIdx] = { ...s.users[uIdx], lastActiveAt: nowIso };
      changed = true;
    }
    if (changed) saveLocalStore();
  },

  async logoutSession(tokenId: string): Promise<UserSession | null> {
    const nowIso = new Date().toISOString();
    if (dbMode === 'mongodb') {
      const doc = await UserSessionModel.findOneAndUpdate(
        { tokenId: String(tokenId) },
        { $set: { status: 'logged_out', loggedOutAt: nowIso } },
        { new: true }
      ).lean();
      return doc ? stripDoc<UserSession>(doc as Record<string, unknown>) : null;
    }
    const s = loadLocalStore();
    const idx = (s.sessions || []).findIndex((item) => item.tokenId === tokenId);
    if (idx === -1) return null;
    s.sessions[idx] = { ...s.sessions[idx], status: 'logged_out', loggedOutAt: nowIso };
    saveLocalStore();
    return s.sessions[idx];
  },

  async expireSession(tokenId: string): Promise<void> {
    if (!tokenId) return;
    if (dbMode === 'mongodb') {
      await UserSessionModel.updateOne(
        { tokenId: String(tokenId), status: 'active' },
        { $set: { status: 'expired' } }
      );
      return;
    }
    const s = loadLocalStore();
    let changed = false;
    s.sessions = (s.sessions || []).map((item) => {
      if (item.tokenId === tokenId && item.status === 'active') {
        changed = true;
        return { ...item, status: 'expired' };
      }
      return item;
    });
    if (changed) saveLocalStore();
  },

  async expireStaleSessions(): Promise<void> {
    const siteCfg = await this.getSiteConfig();
    const idleMs = Math.max(5, Number(siteCfg.idleTimeoutMinutes) || 45) * 60 * 1000;
    const now = Date.now();
    if (dbMode === 'mongodb') {
      const active = await UserSessionModel.find({ status: 'active' }).lean();
      const staleIds: string[] = [];
      for (const sess of active) {
        const expMs = Date.parse(String((sess as Record<string, unknown>).expiresAt || ''));
        const lastMs = Date.parse(
          String((sess as Record<string, unknown>).lastActiveAt || (sess as Record<string, unknown>).createdAt || '')
        );
        if (
          (Number.isFinite(expMs) && now > expMs) ||
          (Number.isFinite(lastMs) && now - lastMs > idleMs)
        ) {
          staleIds.push(String((sess as Record<string, unknown>).id));
        }
      }
      if (staleIds.length > 0) {
        await UserSessionModel.updateMany(
          { id: { $in: staleIds } },
          { $set: { status: 'expired' } }
        );
      }
      return;
    }
    const s = loadLocalStore();
    let changed = false;
    s.sessions = (s.sessions || []).map((item) => {
      if (item.status !== 'active') return item;
      const expMs = Date.parse(item.expiresAt);
      const lastMs = Date.parse(item.lastActiveAt || item.createdAt);
      if (
        (Number.isFinite(expMs) && now > expMs) ||
        (Number.isFinite(lastMs) && now - lastMs > idleMs)
      ) {
        changed = true;
        return { ...item, status: 'expired' };
      }
      return item;
    });
    if (changed) saveLocalStore();
  },

  async listSessions(): Promise<UserSession[]> {
    await this.expireStaleSessions();
    if (dbMode === 'mongodb') {
      const docs = await UserSessionModel.find({}).sort({ lastActiveAt: -1 }).limit(300).lean();
      return docs.map((d) => stripDoc<UserSession>(d as Record<string, unknown>));
    }
    return [...(loadLocalStore().sessions || [])].sort(
      (a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime()
    );
  },

  // ---------- USER WISHLIST ----------
  async getUserWishlist(userId: string): Promise<string[]> {
    const user = await this.findUserById(userId);
    return Array.isArray(user?.wishlist) ? user!.wishlist : [];
  },

  async setUserWishlist(userId: string, listingIds: string[]): Promise<string[]> {
    const clean = Array.from(new Set(listingIds.map((id) => String(id).trim()).filter(Boolean))).slice(
      0,
      200
    );
    await this.updateUser(userId, { wishlist: clean });
    return clean;
  },

  async toggleUserWishlist(userId: string, listingId: string): Promise<string[]> {
    const current = await this.getUserWishlist(userId);
    const exists = current.includes(listingId);
    const next = exists
      ? current.filter((id) => id !== listingId)
      : [listingId, ...current].slice(0, 200);
    await this.updateUser(userId, { wishlist: next });
    return next;
  },

  // ---------- WEBSITE & SETTINGS CONFIG ----------
  async getSiteConfig(): Promise<SiteConfig> {
    if (dbMode === 'mongodb') {
      const doc = await SiteConfigModel.findOne({ key: 'default' }).lean();
      if (doc) {
        const clean = stripDoc<SiteConfig & { key?: string }>(doc as Record<string, unknown>);
        return mergeSiteConfigWithDefaults(clean, {
          ...DEFAULT_SITE_CONFIG,
          banners: DEFAULT_BANNERS.map((b) => ({ ...b })),
        });
      }
    }
    const raw = loadLocalStore().siteConfig || DEFAULT_SITE_CONFIG;
    return mergeSiteConfigWithDefaults(raw, {
      ...DEFAULT_SITE_CONFIG,
      banners: DEFAULT_BANNERS.map((b) => ({ ...b })),
    });
  },

  async updateSiteConfig(updates: Partial<SiteConfig>): Promise<SiteConfig> {
    const current = await this.getSiteConfig();
    const next: SiteConfig = {
      banners: Array.isArray(updates.banners) && updates.banners.length > 0
        ? updates.banners.slice(0, 5).map((b, idx) => ({
            id: String(b.id || `banner-${idx + 1}`),
            imageUrl: String(b.imageUrl || DEFAULT_BANNERS[idx % DEFAULT_BANNERS.length].imageUrl),
            alt: String(b.alt || b.headline || 'Industrial marketplace banner').slice(0, 180),
            themeLabel: String(b.themeLabel || 'Industrial Marketplace').slice(0, 90),
            headline: String(b.headline || 'Industrial B2B Trade').slice(0, 140),
            description: String(b.description || '').slice(0, 280),
            ctaLabel: String(b.ctaLabel || 'Browse Marketplace').slice(0, 40),
            ctaTo: String(b.ctaTo || '/marketplace').slice(0, 120),
            active: typeof b.active === 'boolean' ? b.active : true,
          }))
        : current.banners,
      featuredListingIds: Array.isArray(updates.featuredListingIds)
        ? updates.featuredListingIds.map(String).slice(0, 30)
        : current.featuredListingIds,
      featuredCategorySlugs: Array.isArray(updates.featuredCategorySlugs)
        ? updates.featuredCategorySlugs.map(String).slice(0, 24)
        : current.featuredCategorySlugs,
      siteTitle:
        typeof updates.siteTitle === 'string' && updates.siteTitle.trim()
          ? updates.siteTitle.trim().slice(0, 80)
          : current.siteTitle,
      siteTagline:
        typeof updates.siteTagline === 'string' && updates.siteTagline.trim()
          ? updates.siteTagline.trim().slice(0, 200)
          : current.siteTagline,
      aboutContent:
        typeof updates.aboutContent === 'string'
          ? updates.aboutContent.trim().slice(0, 1500)
          : current.aboutContent,
      marketplacePolicy:
        typeof updates.marketplacePolicy === 'string'
          ? updates.marketplacePolicy.trim().slice(0, 1500)
          : current.marketplacePolicy,
      logoText:
        typeof updates.logoText === 'string' && updates.logoText.trim()
          ? updates.logoText.trim().slice(0, 50)
          : current.logoText,
      idleTimeoutMinutes:
        typeof updates.idleTimeoutMinutes === 'number' && updates.idleTimeoutMinutes >= 5
          ? Math.min(480, Math.round(updates.idleTimeoutMinutes))
          : current.idleTimeoutMinutes,
      financialModulesEnabled:
        typeof updates.financialModulesEnabled === 'boolean'
          ? updates.financialModulesEnabled
          : current.financialModulesEnabled,
      externalAuctionUrl:
        typeof updates.externalAuctionUrl === 'string' && updates.externalAuctionUrl.trim()
          ? updates.externalAuctionUrl.trim().slice(0, 200)
          : current.externalAuctionUrl,
      ...sanitizeBrandingFields(
        {
          brandTaglines: updates.brandTaglines
            ? { ...(current.brandTaglines || DEFAULT_BRAND_TAGLINES), ...updates.brandTaglines }
            : current.brandTaglines,
          visionTitle: updates.visionTitle ?? current.visionTitle,
          visionStatement: updates.visionStatement ?? current.visionStatement,
          missionTitle: updates.missionTitle ?? current.missionTitle,
          missionPoints: updates.missionPoints ?? current.missionPoints,
        },
        current
      ),
      updatedAt: new Date().toISOString(),
    };

    if (dbMode === 'mongodb') {
      await SiteConfigModel.findOneAndUpdate(
        { key: 'default' },
        { $set: next },
        { upsert: true }
      );
    }
    const s = loadLocalStore();
    s.siteConfig = next;
    saveLocalStore();
    return next;
  },

  async deletePurchaseRequirement(id: string): Promise<boolean> {
    if (dbMode === 'mongodb') {
      const res = await PurchaseRequirementModel.deleteOne({ id: String(id) });
      return res.deletedCount > 0;
    }
    const s = loadLocalStore();
    const before = s.purchaseRequirements.length;
    s.purchaseRequirements = s.purchaseRequirements.filter((r) => r.id !== id);
    saveLocalStore();
    return s.purchaseRequirements.length < before;
  },
};
