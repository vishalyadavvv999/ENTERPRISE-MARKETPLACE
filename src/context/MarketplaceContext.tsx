import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityLog,
  AdCampaign,
  AdPlacement,
  AdminBidEntry,
  AdminContactInfo,
  AuctionLead,
  AuctionLeadStatus,
  AuctionLot,
  AuctionStatus,
  BusinessInquiry,
  CatalogueImport,
  Category,
  CategoryPriceAlert,
  EcosystemOverviewData,
  EmdRecord,
  EntitlementSummary,
  ListingOrder,
  ListingOrderStatus,
  ListingOrderType,
  ListingReport,
  LogisticsRequest,
  LogisticsRequestStatus,
  MarketplaceListing,
  MonetizationSettings,
  NotificationItem,
  PaymentGatewayConfig,
  PlanRequest,
  PriceAlertCondition,
  ProductInquiry,
  PurchaseRequirement,
  Quotation,
  QuotationStatus,
  RevenueSummary,
  RevenueTransaction,
  SiteConfig,
  SubscriptionPlan,
  TransactionRecord,
  User,
  UserRole,
  VerificationRequest,
} from '../types';
import { ALL_MARKETPLACE_CATEGORIES, mergeMarketplaceCategories } from '../data/categories';
import { authService } from '../services/authService';
import { useAuth } from './AuthContext';
import {
  listingService,
  CreateListingPayload,
  UpdateListingPayload,
} from '../services/listingService';
import { inquiryService, CreateInquiryPayload } from '../services/inquiryService';
import { auctionService } from '../services/auctionService';
import { adminService, RecycleBinBundle, SiteConfigSaveResult } from '../services/adminService';
import { contactService, SubmitBusinessInquiryPayload } from '../services/contactService';
import { catalogueService, CreateManualCataloguePayload } from '../services/catalogueService';
import {
  CreateAuctionLeadPayload,
  CreateLogisticsRequestPayload,
  enterpriseService,
} from '../services/enterpriseService';
import { monetizationService } from '../services/monetizationService';
import {
  AuctionSubmissionBundle,
  EnquiriesHubResponse,
  ecosystemService,
} from '../services/ecosystemService';
import {
  createCloudBuyerEnquiry,
  fetchCloudSavedSearches,
  fetchCloudWishlistIds,
  removeCloudSearchQuery,
  removeCloudWishlistItem,
  saveCloudSearchQuery,
  upsertCloudWishlistItem,
} from '../services/firebaseSyncService';
import { hasPermission, isBuyerCapableRole, isStaffRole } from '../utils/rbac';
import { DEFAULT_BRANDING_CONTENT, DEFAULT_BRAND_TAGLINES } from '../utils/brandingUtils';
import { formatAppErrorMessage } from '../firebase';

interface MarketplaceContextValue {
  // Free OLX-style Buy & Sell Marketplace
  listings: MarketplaceListing[];
  listingsLoading: boolean;
  listingsError: string | null;
  auctionsLoading: boolean;
  auctionsError: string | null;
  categoriesError: string | null;
  retryMarketplaceLoad: () => Promise<void>;
  sentInquiries: ProductInquiry[];
  receivedInquiries: ProductInquiry[];
  monetizationSettings: MonetizationSettings;
  siteConfig: SiteConfig;
  updateSiteConfig: (updates: Partial<SiteConfig>) => Promise<SiteConfig>;
  updateSiteConfigWithStatus: (updates: Partial<SiteConfig>) => Promise<SiteConfigSaveResult>;
  refreshListings: () => Promise<void>;
  refreshInquiries: () => Promise<void>;
  createListing: (payload: CreateListingPayload) => Promise<MarketplaceListing>;
  createBulkListings: (rows: CreateListingPayload[]) => Promise<{
    created: MarketplaceListing[];
    errors: { rowIndex: number; message: string }[];
    createdCount: number;
    errorCount: number;
  }>;
  updateListing: (id: string, updates: UpdateListingPayload) => Promise<MarketplaceListing>;
  renewListing: (id: string) => Promise<MarketplaceListing>;
  reportListing: (
    id: string,
    payload: { reason: string; details: string; reporterName?: string; reporterEmail?: string }
  ) => Promise<ListingReport>;
  deleteListing: (id: string, permanent?: boolean) => Promise<void>;
  sendInquiry: (payload: CreateInquiryPayload) => Promise<ProductInquiry>;
  replyToInquiry: (
    id: string,
    replyMessage: string,
    status?: 'replied' | 'closed'
  ) => Promise<ProductInquiry>;
  updateMonetizationSettings: (
    updates: Partial<MonetizationSettings>
  ) => Promise<MonetizationSettings>;
  searchListings: (query: string) => MarketplaceListing[];

  // Discovery: Recently Viewed, Recent & Saved Searches
  recentlyViewedIds: string[];
  trackRecentlyViewed: (listingId: string) => void;
  recentSearches: string[];
  savedSearches: string[];
  recordSearch: (query: string) => void;
  toggleSavedSearch: (query: string) => void;

  // B2B Quotations & Purchase Requirements
  quotations: Quotation[];
  openRequirements: PurchaseRequirement[];
  myRequirements: PurchaseRequirement[];
  requestQuotation: (payload: {
    listingId: string;
    quantity: string;
    requestedPrice?: number;
    buyerNotes?: string;
  }) => Promise<Quotation>;
  updateQuotation: (
    id: string,
    payload: {
      quotedUnitPrice?: number;
      gstPercent?: number;
      validityDays?: number;
      deliveryTerms?: string;
      sellerNotes?: string;
      status?: QuotationStatus;
    }
  ) => Promise<Quotation>;
  createRequirement: (payload: {
    title: string;
    categorySlug: string;
    quantity: string;
    unit: string;
    targetBudget?: string;
    city: string;
    state: string;
    description: string;
    isBulkOrder?: boolean;
    deliveryTimeline?: string;
  }) => Promise<PurchaseRequirement>;
  updateRequirementStatus: (
    id: string,
    status: PurchaseRequirement['status']
  ) => Promise<PurchaseRequirement>;
  updateAdminRequirementStatus: (
    id: string,
    status: PurchaseRequirement['status']
  ) => Promise<PurchaseRequirement>;
  deleteAdminRequirement: (id: string) => Promise<void>;

  // Sell Through Global E-Auction Leads & Logistics/Inspection
  myAuctionLeads: AuctionLead[];
  adminAuctionLeads: AuctionLead[];
  submitAuctionLead: (payload: CreateAuctionLeadPayload) => Promise<AuctionLead>;
  updateAdminAuctionLead: (
    id: string,
    payload: { status?: AuctionLeadStatus; assignedTo?: string; adminNotes?: string }
  ) => Promise<AuctionLead>;
  adminLogisticsRequests: LogisticsRequest[];
  submitLogisticsRequest: (
    payload: CreateLogisticsRequestPayload
  ) => Promise<LogisticsRequest>;
  updateAdminLogisticsRequest: (
    id: string,
    payload: { status?: LogisticsRequestStatus; assignedTo?: string; adminNotes?: string }
  ) => Promise<LogisticsRequest>;

  // Verifications & Monetization / Plans
  adminVerifications: VerificationRequest[];
  reviewAdminVerification: (
    id: string,
    payload: { status: 'approved' | 'rejected'; reviewNotes?: string }
  ) => Promise<VerificationRequest>;
  plans: SubscriptionPlan[];
  myPlanRequests: PlanRequest[];
  adminPlanRequests: PlanRequest[];
  paymentConfig: PaymentGatewayConfig;
  entitlements: EntitlementSummary | null;
  myOrders: ListingOrder[];
  activeAdCampaigns: AdCampaign[];
  myAdCampaigns: AdCampaign[];
  adminAdCampaigns: AdCampaign[];
  myInvoices: RevenueTransaction[];
  adminRevenue: { summary: RevenueSummary; transactions: RevenueTransaction[] } | null;
  refreshMonetizationData: () => Promise<void>;
  requestPlanActivation: (
    planId: string,
    notes?: string,
    autoRenew?: boolean
  ) => Promise<PlanRequest>;
  createAdminPlan: (payload: Partial<SubscriptionPlan>) => Promise<SubscriptionPlan>;
  updateAdminPlan: (
    id: string,
    payload: Partial<SubscriptionPlan>
  ) => Promise<SubscriptionPlan>;
  deleteAdminPlan: (id: string) => Promise<void>;
  updateAdminPlanRequest: (
    id: string,
    payload: { status: PlanRequest['status']; notes?: string }
  ) => Promise<PlanRequest>;
  updateAdminPaymentConfig: (
    payload: Partial<PaymentGatewayConfig>
  ) => Promise<PaymentGatewayConfig>;
  createOrder: (payload: {
    listingId: string;
    orderType: ListingOrderType;
    quantity: number;
    offerUnitPriceINR?: number;
    deliveryAddress: string;
    note?: string;
    inspectionRequested?: boolean;
  }) => Promise<ListingOrder>;
  negotiateOrder: (
    id: string,
    payload: {
      action: 'counter' | 'accept' | 'reject';
      priceINR?: number;
      quantity?: number;
      note?: string;
    }
  ) => Promise<ListingOrder>;
  updateOrderStatus: (
    id: string,
    payload: {
      orderStatus: ListingOrderStatus;
      note?: string;
      logisticsRequestCode?: string;
    }
  ) => Promise<ListingOrder>;
  requestListingPromotion: (payload: {
    listingId: string;
    tier: 'boost' | 'featured' | 'sponsored' | 'homepage';
    paymentMethod?: 'NEFT_RTGS' | 'UPI';
    utrNumber?: string;
    autoRenew?: boolean;
  }) => Promise<RevenueTransaction>;
  createAdCampaign: (payload: {
    placement: AdPlacement;
    categorySlug?: string;
    headline: string;
    subheadline?: string;
    targetUrl: string;
    durationDays?: number;
    autoRenew?: boolean;
  }) => Promise<{ campaign: AdCampaign; transaction: RevenueTransaction }>;
  updateAdminAdCampaignStatus: (id: string, status: AdCampaign['status']) => Promise<AdCampaign>;
  trackAdCampaignEvent: (id: string, event: 'impression' | 'click') => Promise<void>;
  fetchAdminRevenue: (filters?: {
    startDate?: string;
    endDate?: string;
    revenueType?: string;
    customer?: string;
  }) => Promise<{ summary: RevenueSummary; transactions: RevenueTransaction[] }>;
  verifyAdminTransaction: (
    id: string,
    payload: { status: RevenueTransaction['paymentStatus']; utrNumber?: string }
  ) => Promise<RevenueTransaction>;
  createAuctionServiceInvoice: (payload: {
    leadId?: string;
    customerCompany?: string;
    customerEmail?: string;
    baseAmountINR: number;
    description?: string;
    utrNumber?: string;
    markVerified?: boolean;
  }) => Promise<RevenueTransaction>;

  // Official Global E-Auction integration (strictly separate from free marketplace)
  auctions: AuctionLot[];
  categories: Category[];
  users: User[];
  watchlist: string[];
  compareIds: string[];
  compareLimitNotice: string | null;
  dismissCompareLimitNotice: () => void;
  isCompared: (itemId: string) => boolean;
  toggleCompare: (itemId: string) => { ok: boolean; added: boolean; message?: string };
  removeFromCompare: (itemId: string) => void;
  clearCompare: () => void;
  registeredAuctionIds: string[];
  emdRecords: EmdRecord[];
  transactions: TransactionRecord[];
  notifications: NotificationItem[];
  latestOutbidAlert: NotificationItem | null;
  latestPriceAlert: NotificationItem | null;
  priceAlerts: CategoryPriceAlert[];
  liveFeedEnabled: boolean;
  setLiveFeedEnabled: (enabled: boolean) => void;
  dismissOutbidAlert: () => void;
  dismissPriceAlert: () => void;
  addPriceAlert: (input: {
    categorySlug: string;
    condition: PriceAlertCondition;
    targetPrice: number;
  }) => CategoryPriceAlert;
  togglePriceAlert: (id: string) => void;
  deletePriceAlert: (id: string) => void;
  simulateCategoryPriceChange: (categorySlug: string) => NotificationItem | null;
  getBuyerLotStanding: (lotId: string) => 'leading' | 'outbid' | 'eligible';
  siteBannerText: string;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchAuctions: (query: string) => AuctionLot[];
  setSiteBannerText: (text: string) => void;
  toggleWatchlist: (itemId: string) => void;
  ensureWatchlistItem: (itemId: string) => Promise<void>;
  isWatched: (itemId: string) => boolean;
  wishlistAuthPrompt: { open: boolean; listingId?: string };
  openWishlistAuthPrompt: (listingId?: string) => void;
  closeWishlistAuthPrompt: () => void;
  isRegisteredForAuction: (auctionId: string) => boolean;
  registerForAuction: (
    auctionId: string,
    paymentMode?: 'NEFT / RTGS' | 'Virtual Account' | 'Bank Guarantee'
  ) => Promise<{ ok: boolean; message: string }>;
  placeBid: (auctionId: string, amount: number) => Promise<{ ok: boolean; message: string }>;
  createAuctionLot: (
    lot: Omit<
      AuctionLot,
      'id' | 'auctionCode' | 'bidHistory' | 'totalBids' | 'registeredBidders' | 'isSampleData'
    >
  ) => Promise<AuctionLot>;
  approveAuctionLot: (
    auctionId: string,
    nextStatus: AuctionStatus,
    rejectionReason?: string
  ) => Promise<void>;
  deleteAuctionLot: (auctionId: string) => Promise<void>;
  updateUserAccountStatus: (userId: string, status: User['status']) => Promise<void>;
  restoreUserAccount: (userId: string) => Promise<User>;
  updateUserRoleAndPermissions: (
    userId: string,
    role: User['role'],
    permissions: string[]
  ) => Promise<User>;
  updateEmdStatus: (
    emdId: string,
    status: EmdRecord['status'],
    notes?: string
  ) => Promise<EmdRecord>;
  adminBids: AdminBidEntry[];
  activityLogs: ActivityLog[];
  refreshAdminAuditData: () => Promise<void>;
  addCategory: (cat: Omit<Category, 'id' | 'lotCount'> & { lotCount?: number }) => Promise<Category>;
  updateCategory: (id: string, updates: Partial<Category>) => Promise<Category>;
  deleteCategory: (id: string) => Promise<void>;
  initializeMiscellaneousCategory: () => Promise<{
    created: boolean;
    alreadyExists: boolean;
    category: Category;
  }>;
  listingReports: ListingReport[];
  updateListingReport: (
    id: string,
    payload: {
      status: ListingReport['status'];
      adminNotes?: string;
      rejectListing?: boolean;
      pauseListing?: boolean;
    }
  ) => Promise<ListingReport>;
  recycleBin: RecycleBinBundle;
  refreshAdminReportsAndTrash: () => Promise<void>;
  restoreFromRecycleBin: (type: 'catalogue' | 'auction' | 'listing', id: string) => Promise<void>;
  purgeFromRecycleBin: (type: 'catalogue' | 'auction' | 'listing', id: string) => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  broadcastNotification: (
    title: string,
    message: string,
    options?: { targetRoute?: string; recipientRoles?: UserRole[] }
  ) => Promise<void>;
  refreshNotifications: () => Promise<void>;

  // Connected Ecosystem: Bridge, Enquiries Hub, Versioning & Overview
  auctionSubmissions: AuctionSubmissionBundle[];
  enquiriesHub: EnquiriesHubResponse | null;
  ecosystemOverview: EcosystemOverviewData | null;
  adminLoadError: string | null;
  clearAdminLoadError: () => void;
  refreshEcosystemData: () => Promise<void>;
  submitListingForAuction: (
    listingId: string,
    payload: { auctionTypeRequested?: string; expectedValue?: string; note?: string }
  ) => Promise<{ listing: MarketplaceListing; lead: AuctionLead }>;
  reviewAuctionSubmission: (
    listingId: string,
    payload: { action: 'under_review' | 'approved' | 'rejected'; note?: string }
  ) => Promise<MarketplaceListing>;
  approveSubmissionToCatalogue: (
    listingId: string,
    payload: Parameters<typeof ecosystemService.approveSubmissionToCatalogue>[1]
  ) => Promise<{
    listing: MarketplaceListing;
    catalogue: CatalogueImport;
    auction: AuctionLot | null;
  }>;
  addEnquiryFollowUp: (
    kind: 'product' | 'business',
    id: string,
    payload: { note: string; status?: string; assignedTo?: string }
  ) => Promise<void>;

  // Admin Contact Info & Business Inquiries (Module 1)
  contactInfo: AdminContactInfo;
  adminContactInfo: AdminContactInfo;
  businessInquiries: BusinessInquiry[];
  updateContactInfo: (updates: Partial<AdminContactInfo>) => Promise<AdminContactInfo>;
  submitBusinessInquiry: (payload: SubmitBusinessInquiryPayload) => Promise<BusinessInquiry>;
  updateBusinessInquiryStatus: (
    id: string,
    payload: { status?: BusinessInquiry['status']; adminNotes?: string }
  ) => Promise<BusinessInquiry>;

  // Catalogue Reader Imports & Versioning (Module 2)
  catalogues: CatalogueImport[];
  refreshCatalogues: () => Promise<void>;
  refreshAuctions: () => Promise<void>;
  registerCatalogueDraft: (cat: CatalogueImport) => void;
  registerPublishedCatalogue: (cat: CatalogueImport, publishedLots: AuctionLot[]) => void;
  createManualCatalogue: (payload: CreateManualCataloguePayload) => Promise<CatalogueImport>;
  updateCatalogueDraft: (
    id: string,
    payload: Parameters<typeof catalogueService.updateDraft>[1]
  ) => Promise<CatalogueImport>;
  restoreCatalogueVersion: (id: string, version: number) => Promise<CatalogueImport>;
  addCatalogueDocument: (
    id: string,
    payload: Parameters<typeof catalogueService.addDocument>[1]
  ) => Promise<CatalogueImport>;
  deleteCatalogueDocument: (id: string, docId: string) => Promise<CatalogueImport>;
  unpublishCatalogue: (id: string) => Promise<CatalogueImport>;
  deleteCatalogue: (id: string, permanent?: boolean) => Promise<void>;
}

const MarketplaceContext = createContext<MarketplaceContextValue | undefined>(undefined);

const MAX_COMPARE_ITEMS = 4;

const STORAGE_KEYS = {
  watchlist: 'gea_marketplace_watchlist',
  priceAlerts: 'gea_price_alerts',
  compareIds: 'gea_compare_ids',
  recentlyViewed: 'gea_recently_viewed',
  recentSearches: 'gea_recent_searches',
  savedSearches: 'gea_saved_searches',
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

const DEFAULT_MONETIZATION: MonetizationSettings = {
  freeLaunchPhase: true,
  listingFeesEnabled: false,
  subscriptionsEnabled: false,
  commissionsEnabled: false,
  financialModulesEnabled: false,
  standardListingFee: 0,
  commissionRatePercent: 0,
  freeListingLimit: 9999,
  transactionFeePercent: 0,
  siteBannerText:
    'FREE Launch Phase: Zero listing fees, zero commissions — Domestic & International B2B Industrial Marketplace',
};

const DEFAULT_SITE_CONFIG: SiteConfig = {
  banners: [
    {
      id: 'banner-1',
      imageUrl: '/src/assets/images/hero_slide_factory_1796888078330.jpg',
      alt: 'Global Industrial B2B Marketplace',
      themeLabel: 'Global B2B Marketplace · Free Launch',
      headline: 'Discover Industrial Machinery, Raw Materials & Global Suppliers',
      description:
        'Connect directly with verified manufacturers, exporters, recyclers, and industrial buyers with zero listing fees and zero commission.',
      ctaLabel: 'Explore Marketplace',
      ctaTo: '/marketplace',
      active: true,
    },
    {
      id: 'banner-2',
      imageUrl: '/src/assets/images/hero_slide_machinery_1796888078320.jpg',
      alt: 'CNC Machining & Heavy Plant Equipment',
      themeLabel: 'Machinery & Plant Trade',
      headline: 'Verified CNC, Presses, Generators & Factory Equipment',
      description:
        'Inspect detailed technical specs, MOQ, HSN/HS codes, and request instant B2B quotations from verified OEMs and plants.',
      ctaLabel: 'Browse Machinery',
      ctaTo: '/marketplace?type=machinery',
      active: true,
    },
    {
      id: 'banner-3',
      imageUrl: '/src/assets/images/hero_slide_scrap_1796888077945.jpg',
      alt: 'Ferrous & Non-Ferrous Industrial Scrap Trade',
      themeLabel: 'Ferrous & Non-Ferrous Materials',
      headline: 'Direct Mill & Yard Supply of Steel, Copper & Aluminium',
      description:
        'Source bulk HMS, SS304, copper cables, and aluminium ingots with verified seller compliance and transparent trade terms.',
      ctaLabel: 'Browse Materials',
      ctaTo: '/marketplace?type=scrap',
      active: true,
    },
    {
      id: 'banner-4',
      imageUrl: '/src/assets/images/hero_slide_warehouse_1796888079462.jpg',
      alt: 'International Trade & Export Opportunities',
      themeLabel: 'International Trade & Exports',
      headline: 'Cross-Border Sourcing with FOB, CIF & EXW Trade Terms',
      description:
        'Trade globally with multi-currency pricing, HS codes, and direct exporter profiles across India, UAE, Europe, and Asia.',
      ctaLabel: 'Global Opportunities',
      ctaTo: '/marketplace?exporterOnly=true',
      active: true,
    },
    {
      id: 'banner-5',
      imageUrl: '/src/assets/images/hero_slide_construction_1796888079308.jpg',
      alt: 'Post Buying Requirements & RFQs',
      themeLabel: 'Buyer Requirements & RFQs',
      headline: 'Post Your Buying Requirement & Receive Supplier Quotes',
      description:
        'Tell verified suppliers what machinery or raw material you need—receive competitive quotations directly in your dashboard.',
      ctaLabel: 'Post Requirement',
      ctaTo: '/dashboard/buyer?tab=requirements',
      active: true,
    },
  ],
  featuredListingIds: ['lst-101', 'lst-102', 'lst-103', 'lst-104'],
  featuredCategorySlugs: ['machinery', 'hms-scrap', 'copper', 'aluminium', 'stainless-steel', 'electrical-motors'],
  siteTitle: 'GLOBAL E-MARKETPLACE',
  siteTagline: DEFAULT_BRAND_TAGLINES.hero,
  aboutContent:
    'GLOBAL E-MARKETPLACE connects manufacturers, traders, exporters, recyclers, and industrial buyers for transparent direct B2B trade.',
  marketplacePolicy:
    'Free launch phase with zero listing fees and zero commissions. Direct buyer-seller communication and strict account moderation.',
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

export const MarketplaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, firebaseUser, authReady } = useAuth();

  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [listingsLoading, setListingsLoading] = useState(true);
  const [listingsError, setListingsError] = useState<string | null>(null);
  const [sentInquiries, setSentInquiries] = useState<ProductInquiry[]>([]);
  const [receivedInquiries, setReceivedInquiries] = useState<ProductInquiry[]>([]);
  const [monetizationSettings, setMonetizationSettings] =
    useState<MonetizationSettings>(DEFAULT_MONETIZATION);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);

  const [auctions, setAuctions] = useState<AuctionLot[]>([]);
  const [auctionsLoading, setAuctionsLoading] = useState(true);
  const [auctionsError, setAuctionsError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>(ALL_MARKETPLACE_CATEGORIES);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [emdRecords, setEmdRecords] = useState<EmdRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [latestOutbidAlert, setLatestOutbidAlert] = useState<NotificationItem | null>(null);
  const [latestPriceAlert, setLatestPriceAlert] = useState<NotificationItem | null>(null);
  const [liveFeedEnabled, setLiveFeedEnabled] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [contactInfo, setContactInfo] = useState<AdminContactInfo>(DEFAULT_CONTACT_INFO);
  const [adminContactInfo, setAdminContactInfo] =
    useState<AdminContactInfo>(DEFAULT_CONTACT_INFO);
  const [businessInquiries, setBusinessInquiries] = useState<BusinessInquiry[]>([]);
  const [catalogues, setCatalogues] = useState<CatalogueImport[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [openRequirements, setOpenRequirements] = useState<PurchaseRequirement[]>([]);
  const [myRequirements, setMyRequirements] = useState<PurchaseRequirement[]>([]);
  const [myAuctionLeads, setMyAuctionLeads] = useState<AuctionLead[]>([]);
  const [adminAuctionLeads, setAdminAuctionLeads] = useState<AuctionLead[]>([]);
  const [adminLogisticsRequests, setAdminLogisticsRequests] = useState<LogisticsRequest[]>([]);
  const [adminVerifications, setAdminVerifications] = useState<VerificationRequest[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [myPlanRequests, setMyPlanRequests] = useState<PlanRequest[]>([]);
  const [adminPlanRequests, setAdminPlanRequests] = useState<PlanRequest[]>([]);
  const [paymentConfig, setPaymentConfig] =
    useState<PaymentGatewayConfig>(DEFAULT_PAYMENT_CONFIG);
  const [entitlements, setEntitlements] = useState<EntitlementSummary | null>(null);
  const [myOrders, setMyOrders] = useState<ListingOrder[]>([]);
  const [activeAdCampaigns, setActiveAdCampaigns] = useState<AdCampaign[]>([]);
  const [myAdCampaigns, setMyAdCampaigns] = useState<AdCampaign[]>([]);
  const [adminAdCampaigns, setAdminAdCampaigns] = useState<AdCampaign[]>([]);
  const [myInvoices, setMyInvoices] = useState<RevenueTransaction[]>([]);
  const [adminRevenue, setAdminRevenue] = useState<{
    summary: RevenueSummary;
    transactions: RevenueTransaction[];
  } | null>(null);
  const [adminBids, setAdminBids] = useState<AdminBidEntry[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [listingReports, setListingReports] = useState<ListingReport[]>([]);
  const [recycleBin, setRecycleBin] = useState<RecycleBinBundle>({
    catalogues: [],
    auctions: [],
    listings: [],
  });
  const [auctionSubmissions, setAuctionSubmissions] = useState<AuctionSubmissionBundle[]>([]);
  const [enquiriesHub, setEnquiriesHub] = useState<EnquiriesHubResponse | null>(null);
  const [ecosystemOverview, setEcosystemOverview] = useState<EcosystemOverviewData | null>(null);
  const [adminLoadError, setAdminLoadError] = useState<string | null>(null);
  const clearAdminLoadError = useCallback(() => setAdminLoadError(null), []);

  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.recentlyViewed);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.recentSearches);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [savedSearches, setSavedSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.savedSearches);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [watchlist, setWatchlist] = useState<string[]>([]);
  const pendingWishlistAdditionsRef = useRef<Set<string>>(new Set());
  const [wishlistAuthPrompt, setWishlistAuthPrompt] = useState<{
    open: boolean;
    listingId?: string;
  }>({ open: false });

  const registeredAuctionIds = useMemo(() => {
    if (!user) return [];
    return Array.from(
      new Set(
        emdRecords
          .filter((e) => e.userId === user.id && e.status !== 'Refunded')
          .map((e) => e.auctionId)
      )
    );
  }, [user, emdRecords]);

  const [priceAlerts, setPriceAlerts] = useState<CategoryPriceAlert[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.priceAlerts);
      return saved ? (JSON.parse(saved) as CategoryPriceAlert[]) : [];
    } catch {
      return [];
    }
  });

  const [compareIds, setCompareIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.compareIds);
      return saved ? (JSON.parse(saved) as string[]).slice(0, MAX_COMPARE_ITEMS) : [];
    } catch {
      return [];
    }
  });
  const [compareLimitNotice, setCompareLimitNotice] = useState<string | null>(null);

  const refreshListings = useCallback(async () => {
    setListingsLoading(true);
    setListingsError(null);
    try {
      const data = await listingService.list({ status: 'all', moderationStatus: 'all' });
      setListings(data);
    } catch (err) {
      setListingsError(formatAppErrorMessage(err, 'Unable to load marketplace listings from cloud database.'));
    } finally {
      setListingsLoading(false);
    }
  }, []);

  const refreshInquiries = useCallback(async () => {
    if (!user) {
      setSentInquiries([]);
      setReceivedInquiries([]);
      setQuotations([]);
      setMyRequirements([]);
      setMyAuctionLeads([]);
      setMyPlanRequests([]);
      return;
    }
    try {
      const [sent, received, quotes, myReqs, myLeads, myPlans] = await Promise.all([
        inquiryService.listSent(),
        inquiryService.listReceived(),
        enterpriseService.listMyQuotations(),
        enterpriseService.listMyRequirements(),
        enterpriseService.listMyAuctionLeads(),
        enterpriseService.listMyPlanRequests(),
      ]);
      setSentInquiries(sent);
      setReceivedInquiries(received);
      setQuotations(quotes);
      setMyRequirements(myReqs);
      setMyAuctionLeads(myLeads);
      setMyPlanRequests(myPlans);
    } catch {
      // Non-fatal
    }
  }, [user]);

  const refreshAuctions = useCallback(async () => {
    setAuctionsLoading(true);
    setAuctionsError(null);
    try {
      const bundle = await auctionService.listBundle();
      setAuctions(bundle.auctions);
      setEmdRecords(bundle.emdRecords);
      setTransactions(bundle.transactions);
    } catch (err) {
      setAuctionsError(formatAppErrorMessage(err, 'Unable to load e-auction schedule from cloud database.'));
    } finally {
      setAuctionsLoading(false);
    }
  }, []);

  const refreshCategories = useCallback(async () => {
    setCategoriesError(null);
    try {
      const cats = await adminService.listCategories();
      if (Array.isArray(cats) && cats.length > 0) {
        setCategories(mergeMarketplaceCategories(cats));
      } else {
        setCategories([...ALL_MARKETPLACE_CATEGORIES]);
      }
    } catch (err) {
      setCategoriesError(formatAppErrorMessage(err, 'Unable to synchronize marketplace categories.'));
    }
  }, []);

  const retryMarketplaceLoad = useCallback(async () => {
    await Promise.all([refreshListings(), refreshAuctions(), refreshCategories()]);
  }, [refreshListings, refreshAuctions, refreshCategories]);

  const refreshCatalogues = useCallback(async () => {
    if (!authReady || !hasPermission(user, 'manage_catalogues', 'manage_auctions')) return;
    try {
      const list = await catalogueService.list();
      setCatalogues(list);
    } catch (err) {
      setAdminLoadError((prev) => prev || formatAppErrorMessage(err, 'Unable to load auction catalogues.'));
    }
  }, [authReady, user]);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      return;
    }
    try {
      const list = await ecosystemService.listNotifications();
      setNotifications(list);
    } catch (err) {
      console.warn('Unable to refresh notifications:', err);
    }
  }, [user]);

  const refreshEcosystemData = useCallback(async () => {
    if (!authReady || !isStaffRole(user?.role)) {
      setAuctionSubmissions([]);
      setEnquiriesHub(null);
      setEcosystemOverview(null);
      return;
    }
    try {
      const tasks: Promise<void>[] = [];
      if (hasPermission(user, 'manage_auctions', 'manage_catalogues')) {
        tasks.push(
          ecosystemService
            .listAuctionSubmissions()
            .then((subs) => setAuctionSubmissions(subs))
        );
      }
      if (hasPermission(user, 'manage_enquiries')) {
        tasks.push(
          ecosystemService
            .fetchEnquiriesHub()
            .then((hub) => setEnquiriesHub(hub))
        );
      }
      tasks.push(
        ecosystemService
          .fetchEcosystemOverview()
          .then((ov) => setEcosystemOverview(ov))
      );
      await Promise.all(tasks);
    } catch (err) {
      setAdminLoadError((prev) => prev || formatAppErrorMessage(err, 'Unable to load ecosystem overview.'));
    }
  }, [authReady, user]);

  const refreshMonetizationData = useCallback(async () => {
    try {
      const [activeAds, payCfg, publicPlans] = await Promise.all([
        monetizationService.listActiveAdCampaigns(),
        monetizationService.getPaymentsConfig(),
        enterpriseService.listPlans(),
      ]);
      setActiveAdCampaigns(activeAds);
      setPaymentConfig(payCfg);
      setPlans(publicPlans);

      if (!user) {
        setEntitlements(null);
        setMyOrders([]);
        setMyAdCampaigns([]);
        setMyInvoices([]);
        setAdminAdCampaigns([]);
        setAdminRevenue(null);
        return;
      }

      const [ent, orders, myAds, invoices, myPlans] = await Promise.all([
        monetizationService.getMyEntitlements(),
        monetizationService.listMyOrders(),
        monetizationService.listMyAdCampaigns(),
        monetizationService.listMyInvoices(),
        enterpriseService.listMyPlanRequests(),
      ]);
      setEntitlements(ent);
      setMyOrders(orders);
      setMyAdCampaigns(myAds);
      setMyInvoices(invoices);
      setMyPlanRequests(myPlans);

      if (hasPermission(user, 'manage_accounts')) {
        const [rev, adminReqs] = await Promise.all([
          monetizationService.getAdminRevenue().catch(() => null),
          enterpriseService.listAdminPlanRequests().catch(() => []),
        ]);
        if (rev) setAdminRevenue(rev);
        setAdminPlanRequests(adminReqs);
      }
      if (hasPermission(user, 'manage_content', 'manage_accounts')) {
        const adminAds = await monetizationService.listAdminAdCampaigns().catch(() => []);
        setAdminAdCampaigns(adminAds);
      }
    } catch {
      // Non-fatal
    }
  }, [user]);

  // Initial load from Express/MongoDB backend
  useEffect(() => {
    refreshListings();
    refreshAuctions();

    adminService
      .getSettings()
      .then((cfg) => setMonetizationSettings(cfg))
      .catch(() => {});

    adminService
      .getSiteConfig()
      .then((sc) => setSiteConfig(sc))
      .catch(() => {});

    contactService
      .getContactInfo()
      .then((info) => setContactInfo(info))
      .catch(() => {});

    enterpriseService
      .listOpenRequirements()
      .then((reqs) => setOpenRequirements(reqs))
      .catch(() => {});

    enterpriseService
      .listPlans()
      .then((p) => setPlans(p))
      .catch(() => {});

    monetizationService
      .getPaymentsConfig()
      .then((cfg) => setPaymentConfig(cfg))
      .catch(() => {});

    monetizationService
      .listActiveAdCampaigns()
      .then((ads) => setActiveAdCampaigns(ads))
      .catch(() => {});

    refreshCategories();
  }, [refreshListings, refreshAuctions, refreshCategories]);

  const refreshAdminReportsAndTrash = useCallback(async () => {
    if (!authReady || !hasPermission(user, 'moderate_listings', 'manage_auctions', 'manage_catalogues')) return;
    try {
      const [reports, trash] = await Promise.all([
        adminService.listListingReports(),
        adminService.getRecycleBin(),
      ]);
      setListingReports(reports);
      setRecycleBin(trash);
    } catch (err) {
      setAdminLoadError((prev) => prev || formatAppErrorMessage(err, 'Unable to load reports and recycle bin.'));
    }
  }, [authReady, user]);

  // Refresh user-specific inquiries, notifications, auction records & staff console data on login
  useEffect(() => {
    if (!authReady) return;

    refreshAuctions();
    refreshInquiries();
    refreshMonetizationData();
    refreshNotifications();

    if (!user) {
      setWatchlist([]);
      pendingWishlistAdditionsRef.current.clear();
      setUsers([]);
      setAdminLoadError(null);
      try {
        localStorage.removeItem(STORAGE_KEYS.watchlist);
      } catch {
        // Ignore storage errors
      }
    }

    if (firebaseUser?.uid) {
      const fbUid = firebaseUser.uid;
      fetchCloudWishlistIds(fbUid)
        .then((cloudIds) => {
          const pendingIds = Array.from(pendingWishlistAdditionsRef.current);
          setWatchlist(Array.from(new Set([...pendingIds, ...cloudIds])));
        })
        .catch(() => {});

      fetchCloudSavedSearches(fbUid)
        .then((cloudQueries) => {
          if (cloudQueries.length > 0) {
            setSavedSearches((prev) => Array.from(new Set([...cloudQueries, ...prev])).slice(0, 15));
          }
        })
        .catch(() => {});
    }

    if (isStaffRole(user?.role)) {
      setAdminLoadError(null);
      const captureStaffErr = (fallback: string) => (err: unknown) => {
        setAdminLoadError((prev) => prev || formatAppErrorMessage(err, fallback));
      };
      if (hasPermission(user, 'manage_users')) {
        adminService
          .listUsers()
          .then((u) => setUsers(u))
          .catch(captureStaffErr('Unable to load user directory.'));
        enterpriseService
          .listAdminVerifications()
          .then((vers) => setAdminVerifications(vers))
          .catch(captureStaffErr('Unable to load KYC verifications.'));
      }
      if (hasPermission(user, 'manage_content')) {
        contactService
          .getAdminContactInfo()
          .then((info) => setAdminContactInfo(info))
          .catch(captureStaffErr('Unable to load admin contact settings.'));
      }
      if (hasPermission(user, 'manage_enquiries')) {
        contactService
          .listBusinessInquiries()
          .then((inqs) => setBusinessInquiries(inqs))
          .catch(captureStaffErr('Unable to load business enquiries.'));
        enterpriseService
          .listAdminLogisticsRequests()
          .then((reqs) => setAdminLogisticsRequests(reqs))
          .catch(captureStaffErr('Unable to load logistics requests.'));
      }
      if (hasPermission(user, 'manage_auctions', 'manage_enquiries')) {
        enterpriseService
          .listAdminAuctionLeads()
          .then((leads) => setAdminAuctionLeads(leads))
          .catch(captureStaffErr('Unable to load auction leads.'));
      }
      if (hasPermission(user, 'manage_accounts')) {
        enterpriseService
          .listAdminPlanRequests()
          .then((pr) => setAdminPlanRequests(pr))
          .catch(captureStaffErr('Unable to load plan requests.'));
        enterpriseService
          .getAdminPaymentConfig()
          .then((cfg) => setPaymentConfig(cfg))
          .catch(captureStaffErr('Unable to load payment configuration.'));
      }
      if (hasPermission(user, 'manage_auctions', 'view_reports')) {
        adminService
          .listBids()
          .then((bids) => setAdminBids(bids))
          .catch(captureStaffErr('Unable to load bid audit records.'));
        adminService
          .listActivityLogs()
          .then((logs) => setActivityLogs(logs))
          .catch(captureStaffErr('Unable to load activity logs.'));
      }
      refreshCatalogues();
      refreshAdminReportsAndTrash();
      refreshEcosystemData();
    } else {
      setAdminLoadError(null);
      setUsers([]);
      setAdminBids([]);
      setActivityLogs([]);
      setListingReports([]);
      setRecycleBin({ catalogues: [], auctions: [], listings: [] });
      setAuctionSubmissions([]);
      setEnquiriesHub(null);
      setEcosystemOverview(null);
    }
  }, [
    user,
    firebaseUser,
    authReady,
    refreshAuctions,
    refreshInquiries,
    refreshCatalogues,
    refreshMonetizationData,
    refreshAdminReportsAndTrash,
    refreshEcosystemData,
    refreshNotifications,
  ]);

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEYS.watchlist, JSON.stringify(watchlist));
      } else {
        localStorage.removeItem(STORAGE_KEYS.watchlist);
      }
    } catch {
      // Ignore storage errors
    }
  }, [watchlist, user]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.priceAlerts, JSON.stringify(priceAlerts));
  }, [priceAlerts]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.compareIds, JSON.stringify(compareIds));
  }, [compareIds]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.recentlyViewed, JSON.stringify(recentlyViewedIds));
  }, [recentlyViewedIds]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.recentSearches, JSON.stringify(recentSearches));
  }, [recentSearches]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.savedSearches, JSON.stringify(savedSearches));
  }, [savedSearches]);

  const searchListings = useCallback(
    (query: string): MarketplaceListing[] => {
      const q = query.trim().toLowerCase();
      const nowMs = Date.now();
      const active = listings.filter(
        (l) =>
          !l.isDeleted &&
          l.status === 'active' &&
          (l.moderationStatus || 'approved') === 'approved' &&
          (!l.expiresAt || Date.parse(l.expiresAt) >= nowMs)
      );
      if (!q) return active;
      return active.filter((l) => {
        const specText = Array.isArray(l.specifications)
          ? l.specifications.map((s) => `${s.label || ''} ${s.value || ''}`).join(' ')
          : '';
        return [
          l.title,
          l.categoryName,
          l.categorySlug,
          l.subcategory || '',
          l.manufacturer || '',
          l.materialType || '',
          l.listingCode,
          l.hsnCode || '',
          l.hsCode || '',
          l.city,
          l.state,
          l.country || '',
          l.countryOfOrigin || '',
          l.location || '',
          l.sellerCompany,
          l.description || '',
          specText,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      });
    },
    [listings]
  );

  const searchAuctions = useCallback(
    (query: string): AuctionLot[] => {
      const q = query.trim().toLowerCase();
      const visible = auctions.filter((lot) => !lot.isDeleted && lot.status !== 'pending_approval');
      if (!q) return visible;
      return visible.filter(
        (lot) =>
          lot.title.toLowerCase().includes(q) ||
          lot.categoryName.toLowerCase().includes(q) ||
          lot.categorySlug.toLowerCase().includes(q) ||
          lot.id.toLowerCase().includes(q) ||
          lot.auctionCode.toLowerCase().includes(q)
      );
    },
    [auctions]
  );

  const createListing = async (payload: CreateListingPayload): Promise<MarketplaceListing> => {
    const created = await listingService.create(payload);
    setListings((prev) => [created, ...prev]);
    const isPending = (created.moderationStatus || 'approved') === 'pending';
    setNotifications((prev) => [
      {
        id: `notif-lst-${Date.now()}`,
        title: isPending
          ? `Free Ad Submitted for Review · ${created.listingCode}`
          : `Free Ad Published · ${created.listingCode}`,
        message: isPending
          ? `${created.title} has been submitted and is awaiting admin moderation approval.`
          : `${created.title} is now live on the free Buy & Sell Industrial Marketplace.`,
        timestamp: new Date().toISOString(),
        read: false,
        type: 'system',
        targetRoute: `/listing/${created.id}`,
      },
      ...prev,
    ]);
    return created;
  };

  const createBulkListings: MarketplaceContextValue['createBulkListings'] = async (rows) => {
    const res = await listingService.createBulk(rows);
    if (res.created.length > 0) {
      setListings((prev) => [...res.created, ...prev]);
    }
    return res;
  };

  const updateListing: MarketplaceContextValue['updateListing'] = async (id, updates) => {
    const updated = await listingService.update(id, updates);
    setListings((prev) => prev.map((l) => (l.id === id ? updated : l)));
    return updated;
  };

  const renewListing: MarketplaceContextValue['renewListing'] = async (id) => {
    const updated = await listingService.renew(id);
    setListings((prev) => prev.map((l) => (l.id === id ? updated : l)));
    return updated;
  };

  const reportListing: MarketplaceContextValue['reportListing'] = async (id, payload) => {
    const created = await listingService.report(id, payload);
    if (hasPermission(user, 'moderate_listings')) {
      setListingReports((prev) => [created, ...prev]);
    }
    return created;
  };

  const deleteListing = async (id: string, permanent = false): Promise<void> => {
    await listingService.remove(id, permanent);
    setListings((prev) => prev.filter((l) => l.id !== id));
    setCompareIds((prev) => prev.filter((cid) => cid !== id));
    if (hasPermission(user, 'moderate_listings', 'manage_auctions')) {
      await refreshAdminReportsAndTrash();
    }
  };

  const trackRecentlyViewed = useCallback((listingId: string) => {
    if (!listingId) return;
    setRecentlyViewedIds((prev) => [
      listingId,
      ...prev.filter((id) => id !== listingId),
    ].slice(0, 12));
  }, []);

  const recordSearch = useCallback((query: string) => {
    const clean = query.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => [
      clean,
      ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, 8));
  }, []);

  const toggleSavedSearch = useCallback(
    (queryText: string) => {
      const clean = queryText.trim();
      if (!clean) return;
      const previous = savedSearches;
      const alreadySaved = previous.some((q) => q.toLowerCase() === clean.toLowerCase());
      setSavedSearches(
        alreadySaved
          ? previous.filter((q) => q.toLowerCase() !== clean.toLowerCase())
          : [clean, ...previous].slice(0, 10)
      );
      if (authReady && firebaseUser?.uid) {
        const op = alreadySaved
          ? removeCloudSearchQuery(firebaseUser.uid, clean)
          : saveCloudSearchQuery(firebaseUser.uid, clean);
        op.catch((err) => {
          console.warn('Failed to sync saved search:', err);
          setSavedSearches(previous);
        });
      }
    },
    [savedSearches, authReady, firebaseUser]
  );

  const requestQuotation: MarketplaceContextValue['requestQuotation'] = async (payload) => {
    const created = await enterpriseService.requestQuotation(payload);
    setQuotations((prev) => [created, ...prev]);
    return created;
  };

  const updateQuotation: MarketplaceContextValue['updateQuotation'] = async (id, payload) => {
    const updated = await enterpriseService.updateQuotation(id, payload);
    setQuotations((prev) => prev.map((q) => (q.id === id ? updated : q)));
    return updated;
  };

  const createRequirement: MarketplaceContextValue['createRequirement'] = async (payload) => {
    const created = await enterpriseService.createRequirement(payload);
    setMyRequirements((prev) => [created, ...prev]);
    setOpenRequirements((prev) => [created, ...prev]);
    return created;
  };

  const updateRequirementStatus: MarketplaceContextValue['updateRequirementStatus'] = async (
    id,
    status
  ) => {
    const updated = await enterpriseService.updateRequirementStatus(id, status);
    setMyRequirements((prev) => prev.map((r) => (r.id === id ? updated : r)));
    setOpenRequirements((prev) =>
      status === 'open'
        ? prev.map((r) => (r.id === id ? updated : r))
        : prev.filter((r) => r.id !== id)
    );
    return updated;
  };

  const updateAdminRequirementStatus: MarketplaceContextValue['updateAdminRequirementStatus'] =
    async (id, status) => {
      const updated = await adminService.updateRequirementStatus(id, status);
      setMyRequirements((prev) => prev.map((r) => (r.id === id ? updated : r)));
      setOpenRequirements((prev) =>
        status === 'open'
          ? prev.map((r) => (r.id === id ? updated : r))
          : prev.filter((r) => r.id !== id)
      );
      return updated;
    };

  const deleteAdminRequirement: MarketplaceContextValue['deleteAdminRequirement'] = async (id) => {
    await adminService.deleteRequirement(id);
    setMyRequirements((prev) => prev.filter((r) => r.id !== id));
    setOpenRequirements((prev) => prev.filter((r) => r.id !== id));
  };

  const submitAuctionLead: MarketplaceContextValue['submitAuctionLead'] = async (payload) => {
    const created = await enterpriseService.submitAuctionLead(payload);
    setMyAuctionLeads((prev) => [created, ...prev]);
    if (hasPermission(user, 'manage_auctions', 'manage_enquiries')) {
      setAdminAuctionLeads((prev) => [created, ...prev]);
    }
    return created;
  };

  const updateAdminAuctionLead: MarketplaceContextValue['updateAdminAuctionLead'] = async (
    id,
    payload
  ) => {
    const updated = await enterpriseService.updateAdminAuctionLead(id, payload);
    setAdminAuctionLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
    return updated;
  };

  const submitLogisticsRequest: MarketplaceContextValue['submitLogisticsRequest'] = async (
    payload
  ) => {
    const created = await enterpriseService.submitLogisticsRequest(payload);
    if (hasPermission(user, 'manage_enquiries')) {
      setAdminLogisticsRequests((prev) => [created, ...prev]);
    }
    return created;
  };

  const updateAdminLogisticsRequest: MarketplaceContextValue['updateAdminLogisticsRequest'] =
    async (id, payload) => {
      const updated = await enterpriseService.updateAdminLogisticsRequest(id, payload);
      setAdminLogisticsRequests((prev) => prev.map((r) => (r.id === id ? updated : r)));
      return updated;
    };

  const reviewAdminVerification: MarketplaceContextValue['reviewAdminVerification'] = async (
    id,
    payload
  ) => {
    const updated = await enterpriseService.reviewAdminVerification(id, payload);
    setAdminVerifications((prev) => prev.map((v) => (v.id === id ? updated : v)));
    setUsers((prev) =>
      prev.map((u) =>
        u.id === updated.userId
          ? {
              ...u,
              status: payload.status === 'approved' ? 'verified' : 'pending',
              verificationStatus: payload.status,
            }
          : u
      )
    );
    setListings((prev) =>
      prev.map((l) =>
        l.sellerId === updated.userId
          ? { ...l, sellerVerified: payload.status === 'approved' }
          : l
      )
    );
    return updated;
  };

  const requestPlanActivation: MarketplaceContextValue['requestPlanActivation'] = async (
    planId,
    notes,
    autoRenew
  ) => {
    const reqItem = await enterpriseService.requestPlanActivation(planId, notes, autoRenew);
    setMyPlanRequests((prev) => [reqItem, ...prev]);
    if (hasPermission(user, 'manage_accounts')) {
      setAdminPlanRequests((prev) => [reqItem, ...prev]);
    }
    refreshMonetizationData();
    return reqItem;
  };

  const createAdminPlan: MarketplaceContextValue['createAdminPlan'] = async (payload) => {
    const created = await monetizationService.createAdminPlan(payload);
    setPlans((prev) => [...prev, created]);
    return created;
  };

  const updateAdminPlan: MarketplaceContextValue['updateAdminPlan'] = async (id, payload) => {
    const updated = await enterpriseService.updateAdminPlan(id, payload);
    setPlans((prev) => prev.map((p) => (p.id === id ? updated : p)));
    return updated;
  };

  const deleteAdminPlan: MarketplaceContextValue['deleteAdminPlan'] = async (id) => {
    await monetizationService.deleteAdminPlan(id);
    setPlans((prev) => prev.filter((p) => p.id !== id));
  };

  const updateAdminPlanRequest: MarketplaceContextValue['updateAdminPlanRequest'] = async (
    id,
    payload
  ) => {
    const updated = await enterpriseService.updateAdminPlanRequest(id, payload);
    setAdminPlanRequests((prev) => prev.map((r) => (r.id === id ? updated : r)));
    return updated;
  };

  const updateAdminPaymentConfig: MarketplaceContextValue['updateAdminPaymentConfig'] = async (
    payload
  ) => {
    const updated = await enterpriseService.updateAdminPaymentConfig(payload);
    setPaymentConfig(updated);
    return updated;
  };

  const createOrder: MarketplaceContextValue['createOrder'] = async (payload) => {
    const created = await monetizationService.createOrder(payload);
    setMyOrders((prev) => [created, ...prev]);
    return created;
  };

  const negotiateOrder: MarketplaceContextValue['negotiateOrder'] = async (id, payload) => {
    const updated = await monetizationService.negotiateOrder(id, payload);
    setMyOrders((prev) => prev.map((o) => (o.id === id ? updated : o)));
    return updated;
  };

  const updateOrderStatus: MarketplaceContextValue['updateOrderStatus'] = async (id, payload) => {
    const updated = await monetizationService.updateOrderStatus(id, payload);
    setMyOrders((prev) => prev.map((o) => (o.id === id ? updated : o)));
    return updated;
  };

  const requestListingPromotion: MarketplaceContextValue['requestListingPromotion'] = async (
    payload
  ) => {
    const tx = await monetizationService.requestListingPromotion(payload);
    setMyInvoices((prev) => [tx, ...prev]);
    return tx;
  };

  const createAdCampaign: MarketplaceContextValue['createAdCampaign'] = async (payload) => {
    const res = await monetizationService.createAdCampaign(payload);
    setMyAdCampaigns((prev) => [res.campaign, ...prev]);
    setMyInvoices((prev) => [res.transaction, ...prev]);
    if (hasPermission(user, 'manage_content', 'manage_accounts')) {
      setAdminAdCampaigns((prev) => [res.campaign, ...prev]);
    }
    return res;
  };

  const updateAdminAdCampaignStatus: MarketplaceContextValue['updateAdminAdCampaignStatus'] =
    async (id, status) => {
      const updated = await monetizationService.updateAdminAdCampaignStatus(id, status);
      setAdminAdCampaigns((prev) => prev.map((c) => (c.id === id ? updated : c)));
      setMyAdCampaigns((prev) => prev.map((c) => (c.id === id ? updated : c)));
      const activeAds = await monetizationService.listActiveAdCampaigns().catch(() => []);
      setActiveAdCampaigns(activeAds);
      return updated;
    };

  const trackAdCampaignEvent: MarketplaceContextValue['trackAdCampaignEvent'] = async (
    id,
    event
  ) => {
    await monetizationService.trackAdCampaignEvent(id, event).catch(() => {});
  };

  const fetchAdminRevenue: MarketplaceContextValue['fetchAdminRevenue'] = async (filters) => {
    const data = await monetizationService.getAdminRevenue(filters);
    setAdminRevenue(data);
    return data;
  };

  const verifyAdminTransaction: MarketplaceContextValue['verifyAdminTransaction'] = async (
    id,
    payload
  ) => {
    const updated = await monetizationService.verifyAdminTransaction(id, payload);
    await Promise.all([refreshMonetizationData(), refreshListings()]);
    return updated;
  };

  const createAuctionServiceInvoice: MarketplaceContextValue['createAuctionServiceInvoice'] =
    async (payload) => {
      const created = await monetizationService.createAuctionServiceInvoice(payload);
      await refreshMonetizationData();
      return created;
    };

  const sendInquiry = async (payload: CreateInquiryPayload): Promise<ProductInquiry> => {
    const inquiry = await inquiryService.send(payload);
    setSentInquiries((prev) => [inquiry, ...prev]);
    setListings((prev) =>
      prev.map((l) =>
        l.id === payload.listingId ? { ...l, inquiriesCount: (l.inquiriesCount || 0) + 1 } : l
      )
    );
    setNotifications((prev) => [
      {
        id: `notif-inq-${Date.now()}`,
        title: `Inquiry Sent · ${inquiry.listingCode}`,
        message: `Your message regarding "${inquiry.listingTitle}" was delivered to ${inquiry.sellerCompany}.`,
        timestamp: new Date().toISOString(),
        read: false,
        type: 'inquiry',
        targetRoute: `/listing/${inquiry.listingId}`,
      },
      ...prev,
    ]);
    return inquiry;
  };

  const replyToInquiry: MarketplaceContextValue['replyToInquiry'] = async (
    id,
    replyMessage,
    status = 'replied'
  ) => {
    const updated = await inquiryService.reply(id, { replyMessage, status });
    setReceivedInquiries((prev) => prev.map((inq) => (inq.id === id ? updated : inq)));
    setSentInquiries((prev) => prev.map((inq) => (inq.id === id ? updated : inq)));
    return updated;
  };

  const updateMonetizationSettings = async (
    updates: Partial<MonetizationSettings>
  ): Promise<MonetizationSettings> => {
    const updated = await adminService.updateSettings(updates);
    setMonetizationSettings(updated);
    return updated;
  };

  const setSiteBannerText = (text: string) => {
    setMonetizationSettings((prev) => ({ ...prev, siteBannerText: text }));
  };

  const dismissCompareLimitNotice = () => setCompareLimitNotice(null);
  const isCompared = (itemId: string) => compareIds.includes(itemId);

  const toggleCompare = (
    itemId: string
  ): { ok: boolean; added: boolean; message?: string } => {
    if (compareIds.includes(itemId)) {
      setCompareIds((prev) => prev.filter((id) => id !== itemId));
      setCompareLimitNotice(null);
      return { ok: true, added: false };
    }
    if (compareIds.length >= MAX_COMPARE_ITEMS) {
      const msg = `You can compare up to ${MAX_COMPARE_ITEMS} items side-by-side. Remove an item to add another.`;
      setCompareLimitNotice(msg);
      return { ok: false, added: false, message: msg };
    }
    setCompareIds((prev) => [...prev, itemId]);
    setCompareLimitNotice(null);
    return { ok: true, added: true };
  };

  const removeFromCompare = (itemId: string) => {
    setCompareIds((prev) => prev.filter((id) => id !== itemId));
    setCompareLimitNotice(null);
  };

  const clearCompare = () => {
    setCompareIds([]);
    setCompareLimitNotice(null);
  };

  const dismissOutbidAlert = () => setLatestOutbidAlert(null);
  const dismissPriceAlert = () => setLatestPriceAlert(null);

  const addPriceAlert: MarketplaceContextValue['addPriceAlert'] = ({
    categorySlug,
    condition,
    targetPrice,
  }) => {
    const category = categories.find((c) => c.slug === categorySlug);
    const created: CategoryPriceAlert = {
      id: `palert-${Date.now()}`,
      categorySlug,
      categoryName: category?.name || categorySlug,
      condition,
      targetPrice: Math.max(0, Math.round(targetPrice)),
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    setPriceAlerts((prev) => [created, ...prev]);
    return created;
  };

  const togglePriceAlert = (id: string) => {
    setPriceAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a))
    );
  };

  const deletePriceAlert = (id: string) => {
    setPriceAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const simulateCategoryPriceChange = (categorySlug: string): NotificationItem | null => {
    const alert = priceAlerts.find((a) => a.categorySlug === categorySlug && a.enabled);
    const cat = categories.find((c) => c.slug === categorySlug);
    if (!cat) return null;
    const sampleListing = listings.find((l) => l.categorySlug === categorySlug && l.status === 'active');
    const newPrice = alert?.targetPrice || sampleListing?.price || 50000;
    const notif: NotificationItem = {
      id: `notif-price-${Date.now()}`,
      title: `Price Watch · ${cat.name}`,
      message: sampleListing
        ? `${sampleListing.title} is listed at ₹${sampleListing.price.toLocaleString('en-IN')} (${sampleListing.priceUnit}) in ${sampleListing.city}.`
        : `New listing activity matching your ${cat.name} threshold of ₹${newPrice.toLocaleString('en-IN')}.`,
      timestamp: new Date().toISOString(),
      read: false,
      type: 'price_alert',
      targetRoute: sampleListing
        ? `/listing/${sampleListing.id}`
        : `/marketplace?category=${categorySlug}`,
      categorySlug,
      targetPrice: newPrice,
    };
    setNotifications((prev) => [notif, ...prev]);
    setLatestPriceAlert(notif);
    return notif;
  };

  const getBuyerLotStanding = (lotId: string): 'leading' | 'outbid' | 'eligible' => {
    const lot = auctions.find((a) => a.id === lotId);
    if (!lot || !user) return 'eligible';
    const sorted = [...lot.bidHistory].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    if (sorted.length === 0) return 'eligible';
    if (sorted[0].bidderId === user.id || sorted[0].bidderCompany === user.companyName) {
      return 'leading';
    }
    return sorted.some((b) => b.bidderId === user.id) ? 'outbid' : 'eligible';
  };

  const openWishlistAuthPrompt = useCallback((listingId?: string) => {
    setWishlistAuthPrompt({ open: true, listingId });
  }, []);

  const closeWishlistAuthPrompt = useCallback(() => {
    setWishlistAuthPrompt({ open: false });
  }, []);

  const ensureWatchlistItem = useCallback(async (itemId: string): Promise<void> => {
    if (!itemId) return;
    pendingWishlistAdditionsRef.current.add(itemId);
    setWatchlist((prev) => (prev.includes(itemId) ? prev : [itemId, ...prev]));
    try {
      const updated = await authService.addToWishlist(itemId);
      setWatchlist((prev) => Array.from(new Set([itemId, ...updated, ...prev])));
    } finally {
      pendingWishlistAdditionsRef.current.delete(itemId);
    }
  }, []);

  const toggleWatchlist = (itemId: string) => {
    if (!user || !firebaseUser?.uid) {
      openWishlistAuthPrompt(itemId);
      return;
    }
    const previous = watchlist;
    const isRemoving = previous.includes(itemId);
    const next = isRemoving
      ? previous.filter((id) => id !== itemId)
      : Array.from(new Set([itemId, ...previous]));
    setWatchlist(next);

    if (isRemoving) {
      pendingWishlistAdditionsRef.current.delete(itemId);
      removeCloudWishlistItem(firebaseUser.uid, itemId).catch((err) => {
        console.warn('Failed to remove wishlist item from Firestore:', err);
        setWatchlist(previous);
      });
    } else {
      const matchedListing = listings.find((l) => l.id === itemId);
      upsertCloudWishlistItem(
        firebaseUser.uid,
        matchedListing || {
          id: itemId,
          title: 'Saved Industrial Product',
          categoryName: 'Industrial',
          city: 'India',
          price: 0,
          currency: 'INR',
        }
      ).catch((err) => {
        console.warn('Failed to save wishlist item to Firestore:', err);
        setWatchlist(previous);
      });
    }
  };

  const isWatched = (itemId: string) => Boolean(user) && watchlist.includes(itemId);
  const isRegisteredForAuction = (auctionId: string) =>
    registeredAuctionIds.includes(auctionId);

  const registerForAuction = async (
    auctionId: string,
    paymentMode: 'NEFT / RTGS' | 'Virtual Account' | 'Bank Guarantee' = 'NEFT / RTGS'
  ): Promise<{ ok: boolean; message: string }> => {
    if (!user) {
      return { ok: false, message: 'Please sign in before registering for an official auction.' };
    }
    if (!isBuyerCapableRole(user.role)) {
      return {
        ok: false,
        message: 'Only Buyer or Buyer + Seller accounts can register for official auctions.',
      };
    }
    if (registeredAuctionIds.includes(auctionId)) {
      return { ok: true, message: 'You are already registered for this official auction.' };
    }
    try {
      const { auction, emdRecord } = await auctionService.registerWithEmd(auctionId, paymentMode);
      setAuctions((prev) => prev.map((a) => (a.id === auctionId ? auction : a)));
      setEmdRecords((prev) => [emdRecord, ...prev]);
      return {
        ok: true,
        message: `Official auction registration submitted. EMD reference ${emdRecord.referenceNo} (${paymentMode}) issued.`,
      };
    } catch (err) {
      return {
        ok: false,
        message: (err as { message?: string }).message || 'Unable to register for auction.',
      };
    }
  };

  const placeBid = async (
    auctionId: string,
    amount: number
  ): Promise<{ ok: boolean; message: string }> => {
    if (!user) {
      return { ok: false, message: 'Please sign in before participating in an official auction.' };
    }
    if (!isBuyerCapableRole(user.role)) {
      return {
        ok: false,
        message: 'Only Buyer or Buyer + Seller accounts can place official auction bids.',
      };
    }
    try {
      const { auction } = await auctionService.placeBid(auctionId, amount);
      setAuctions((prev) => prev.map((a) => (a.id === auctionId ? auction : a)));
      return {
        ok: true,
        message: `Official bid of ₹${amount.toLocaleString('en-IN')} recorded.`,
      };
    } catch (err) {
      return {
        ok: false,
        message: (err as { message?: string }).message || 'Unable to place bid.',
      };
    }
  };

  const createAuctionLot: MarketplaceContextValue['createAuctionLot'] = async (lotInput) => {
    const created = await auctionService.createAuction(lotInput);
    setAuctions((prev) => [created, ...prev]);
    return created;
  };

  const approveAuctionLot = async (
    auctionId: string,
    nextStatus: AuctionStatus,
    rejectionReason?: string
  ) => {
    const updated = await auctionService.updateStatus(auctionId, nextStatus, rejectionReason);
    setAuctions((prev) => prev.map((a) => (a.id === auctionId ? updated : a)));
  };

  const deleteAuctionLot = async (auctionId: string) => {
    await auctionService.remove(auctionId);
    setAuctions((prev) => prev.filter((a) => a.id !== auctionId));
    if (hasPermission(user, 'manage_auctions')) {
      await refreshAdminReportsAndTrash();
    }
  };

  const updateUserAccountStatus = async (userId: string, status: User['status']) => {
    const updated = await adminService.updateUserStatus(userId, status);
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...updated } : u)));
  };

  const restoreUserAccount = async (userId: string): Promise<User> => {
    const updated = await adminService.restoreUser(userId);
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...updated } : u)));
    return updated;
  };

  const updateSiteConfigWithStatus = async (
    updates: Partial<SiteConfig>
  ): Promise<SiteConfigSaveResult> => {
    const result = await adminService.updateSiteConfigWithStatus(updates);
    setSiteConfig(result.config);
    return result;
  };

  const updateSiteConfig = async (updates: Partial<SiteConfig>): Promise<SiteConfig> => {
    const result = await updateSiteConfigWithStatus(updates);
    return result.config;
  };

  const updateUserRoleAndPermissions: MarketplaceContextValue['updateUserRoleAndPermissions'] =
    async (userId, role, permissions) => {
      const updated = await adminService.updateUserRoleAndPermissions(userId, role, permissions);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...updated } : u)));
      return updated;
    };

  const updateEmdStatus: MarketplaceContextValue['updateEmdStatus'] = async (
    emdId,
    status,
    notes
  ) => {
    const updated = await adminService.updateEmdStatus(emdId, status, notes);
    setEmdRecords((prev) => prev.map((e) => (e.id === emdId ? updated : e)));
    return updated;
  };

  const refreshAdminAuditData = useCallback(async () => {
    if (!authReady || !hasPermission(user, 'manage_auctions', 'view_reports')) return;
    const [bidsRes, logsRes] = await Promise.allSettled([
      adminService.listBids(),
      adminService.listActivityLogs(),
    ]);
    if (bidsRes.status === 'fulfilled') {
      setAdminBids(bidsRes.value);
    }
    if (logsRes.status === 'fulfilled') {
      setActivityLogs(logsRes.value);
    } else {
      setAdminLoadError(
        (prev) => prev || formatAppErrorMessage(logsRes.reason, 'Unable to refresh audit logs.')
      );
    }
  }, [authReady, user]);

  const addCategory: MarketplaceContextValue['addCategory'] = async (cat) => {
    const created = await adminService.createCategory(cat);
    setCategories((prev) => [...prev, created]);
    return created;
  };

  const updateCategory: MarketplaceContextValue['updateCategory'] = async (id, updates) => {
    const updated = await adminService.updateCategory(id, updates);
    setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)));
    return updated;
  };

  const deleteCategory: MarketplaceContextValue['deleteCategory'] = async (id) => {
    await adminService.deleteCategory(id);
    setCategories((prev) => prev.filter((c) => c.id !== id));
  };

  const initializeMiscellaneousCategory: MarketplaceContextValue['initializeMiscellaneousCategory'] =
    async () => {
      const res = await adminService.initializeMiscellaneousCategoryInFirestore();
      setCategories((prev) => mergeMarketplaceCategories([...prev, res.category]));
      return res;
    };

  const updateListingReport: MarketplaceContextValue['updateListingReport'] = async (id, payload) => {
    const updated = await adminService.updateListingReport(id, payload);
    setListingReports((prev) => prev.map((r) => (r.id === id ? updated : r)));
    if (payload.rejectListing || payload.pauseListing) {
      await refreshListings();
    }
    return updated;
  };

  const restoreFromRecycleBin: MarketplaceContextValue['restoreFromRecycleBin'] = async (
    type,
    id
  ) => {
    await adminService.restoreFromRecycleBin(type, id);
    await Promise.all([
      refreshListings(),
      refreshAuctions(),
      refreshCatalogues(),
      refreshAdminReportsAndTrash(),
    ]);
  };

  const purgeFromRecycleBin: MarketplaceContextValue['purgeFromRecycleBin'] = async (
    type,
    id
  ) => {
    await adminService.purgeFromRecycleBin(type, id);
    await refreshAdminReportsAndTrash();
  };

  const markNotificationRead = (id: string) => {
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (user) {
      ecosystemService.markNotificationRead(id).catch((err) => {
        console.warn('Failed to mark notification read:', err);
        setNotifications(previous);
      });
    }
  };

  const markAllNotificationsRead = () => {
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (user) {
      ecosystemService.markAllNotificationsRead().catch((err) => {
        console.warn('Failed to mark all notifications read:', err);
        setNotifications(previous);
      });
    }
  };

  const broadcastNotification: MarketplaceContextValue['broadcastNotification'] = async (
    title,
    message,
    options
  ) => {
    if (!isStaffRole(user?.role)) {
      throw new Error('Only authorized administrators or staff can broadcast platform announcements.');
    }
    const created = await ecosystemService.broadcastNotification({
      title,
      message,
      targetRoute: options?.targetRoute,
      recipientRoles: options?.recipientRoles,
    });
    setNotifications((prev) => [created, ...prev]);
  };

  const submitListingForAuction: MarketplaceContextValue['submitListingForAuction'] = async (
    listingId,
    payload
  ) => {
    const res = await ecosystemService.submitListingForAuction(listingId, payload);
    setListings((prev) => prev.map((l) => (l.id === listingId ? res.listing : l)));
    setMyAuctionLeads((prev) => [res.lead, ...prev]);
    await refreshNotifications();
    return res;
  };

  const reviewAuctionSubmission: MarketplaceContextValue['reviewAuctionSubmission'] = async (
    listingId,
    payload
  ) => {
    const updated = await ecosystemService.reviewAuctionSubmission(listingId, payload);
    setListings((prev) => prev.map((l) => (l.id === listingId ? updated : l)));
    await Promise.all([refreshEcosystemData(), refreshNotifications()]);
    return updated;
  };

  const approveSubmissionToCatalogue: MarketplaceContextValue['approveSubmissionToCatalogue'] =
    async (listingId, payload) => {
      const res = await ecosystemService.approveSubmissionToCatalogue(listingId, payload);
      setListings((prev) => prev.map((l) => (l.id === listingId ? res.listing : l)));
      registerCatalogueDraft(res.catalogue);
      if (res.auction) {
        setAuctions((prev) => [res.auction!, ...prev.filter((a) => a.id !== res.auction!.id)]);
      }
      await Promise.all([refreshEcosystemData(), refreshNotifications(), refreshAuctions()]);
      return res;
    };

  const addEnquiryFollowUp: MarketplaceContextValue['addEnquiryFollowUp'] = async (
    kind,
    id,
    payload
  ) => {
    const res = await ecosystemService.addEnquiryFollowUp(kind, id, payload);
    if (kind === 'product') {
      const updatedInq = res.inquiry as ProductInquiry;
      setSentInquiries((prev) => prev.map((i) => (i.id === id ? updatedInq : i)));
      setReceivedInquiries((prev) => prev.map((i) => (i.id === id ? updatedInq : i)));
    } else {
      const updatedBiz = res.inquiry as BusinessInquiry;
      setBusinessInquiries((prev) => prev.map((i) => (i.id === id ? updatedBiz : i)));
    }
    await Promise.all([refreshEcosystemData(), refreshNotifications()]);
  };

  const updateContactInfo = async (
    updates: Partial<AdminContactInfo>
  ): Promise<AdminContactInfo> => {
    const updated = await contactService.updateContactInfo(updates);
    setAdminContactInfo(updated);
    setContactInfo(
      updated.isApproved
        ? {
            ...updated,
            phone: updated.enablePhone ? updated.phone : '',
            whatsappNumber: updated.enableWhatsapp ? updated.whatsappNumber : '',
            email: updated.enableEmail ? updated.email : '',
          }
        : {
            ...updated,
            phone: '',
            whatsappNumber: '',
            email: '',
            enablePhone: false,
            enableWhatsapp: false,
            enableEmail: false,
          }
    );
    return updated;
  };

  const submitBusinessInquiry = async (
    payload: SubmitBusinessInquiryPayload
  ): Promise<BusinessInquiry> => {
    const created = await contactService.submitBusinessInquiry(payload);
    if (authReady && firebaseUser?.uid) {
      createCloudBuyerEnquiry(firebaseUser.uid, {
        companyName: payload.companyName,
        interestedMaterial: payload.interestedMaterial,
        inquiryMessage: payload.inquiryMessage,
      }).catch(() => {});
    }
    if (hasPermission(user, 'manage_enquiries')) {
      contactService
        .listBusinessInquiries()
        .then((inqs) => setBusinessInquiries(inqs))
        .catch(() => {});
      refreshEcosystemData();
    }
    return created;
  };

  const updateBusinessInquiryStatus: MarketplaceContextValue['updateBusinessInquiryStatus'] =
    async (id, payload) => {
      const updated = await contactService.updateBusinessInquiry(id, payload);
      setBusinessInquiries((prev) => prev.map((i) => (i.id === id ? updated : i)));
      refreshEcosystemData();
      return updated;
    };

  const registerCatalogueDraft = (cat: CatalogueImport) => {
    setCatalogues((prev) => {
      const exists = prev.some((c) => c.id === cat.id);
      return exists ? prev.map((c) => (c.id === cat.id ? cat : c)) : [cat, ...prev];
    });
  };

  const registerPublishedCatalogue = (cat: CatalogueImport, publishedLots: AuctionLot[]) => {
    setCatalogues((prev) => prev.map((c) => (c.id === cat.id ? cat : c)));
    setAuctions((prev) => {
      const publishedIds = new Set(publishedLots.map((l) => l.id));
      const oldPublished = new Set(cat.publishedLotIds || []);
      const filtered = prev.filter((a) => !publishedIds.has(a.id) && !oldPublished.has(a.id));
      return [...publishedLots, ...filtered];
    });
    refreshListings();
    refreshEcosystemData();
    refreshNotifications();
  };

  const createManualCatalogue: MarketplaceContextValue['createManualCatalogue'] = async (payload) => {
    const created = await catalogueService.createManual(payload);
    registerCatalogueDraft(created);
    refreshEcosystemData();
    return created;
  };

  const updateCatalogueDraft: MarketplaceContextValue['updateCatalogueDraft'] = async (
    id,
    payload
  ) => {
    const updated = await catalogueService.updateDraft(id, payload);
    setCatalogues((prev) => prev.map((c) => (c.id === id ? updated : c)));
    refreshEcosystemData();
    refreshNotifications();
    return updated;
  };

  const restoreCatalogueVersion: MarketplaceContextValue['restoreCatalogueVersion'] = async (
    id,
    version
  ) => {
    const updated = await catalogueService.restoreVersion(id, version);
    setCatalogues((prev) => prev.map((c) => (c.id === id ? updated : c)));
    refreshEcosystemData();
    refreshNotifications();
    return updated;
  };

  const addCatalogueDocument: MarketplaceContextValue['addCatalogueDocument'] = async (
    id,
    payload
  ) => {
    const updated = await catalogueService.addDocument(id, payload);
    setCatalogues((prev) => prev.map((c) => (c.id === id ? updated : c)));
    refreshEcosystemData();
    return updated;
  };

  const deleteCatalogueDocument: MarketplaceContextValue['deleteCatalogueDocument'] = async (
    id,
    docId
  ) => {
    const updated = await catalogueService.deleteDocument(id, docId);
    setCatalogues((prev) => prev.map((c) => (c.id === id ? updated : c)));
    refreshEcosystemData();
    return updated;
  };

  const unpublishCatalogue: MarketplaceContextValue['unpublishCatalogue'] = async (id) => {
    const updated = await catalogueService.unpublish(id);
    setCatalogues((prev) => prev.map((c) => (c.id === id ? updated : c)));
    await Promise.all([refreshAuctions(), refreshListings(), refreshEcosystemData()]);
    return updated;
  };

  const deleteCatalogue: MarketplaceContextValue['deleteCatalogue'] = async (
    id,
    permanent = false
  ) => {
    await catalogueService.remove(id, permanent);
    setCatalogues((prev) => prev.filter((c) => c.id !== id));
    await Promise.all([refreshAuctions(), refreshAdminReportsAndTrash(), refreshEcosystemData()]);
  };

  return (
    <MarketplaceContext.Provider
      value={{
        listings,
        listingsLoading,
        listingsError,
        auctionsLoading,
        auctionsError,
        categoriesError,
        retryMarketplaceLoad,
        sentInquiries,
        receivedInquiries,
        monetizationSettings,
        siteConfig,
        updateSiteConfig,
        updateSiteConfigWithStatus,
        refreshListings,
        refreshInquiries,
        createListing,
        createBulkListings,
        updateListing,
        renewListing,
        reportListing,
        deleteListing,
        sendInquiry,
        replyToInquiry,
        updateMonetizationSettings,
        searchListings,
        recentlyViewedIds,
        trackRecentlyViewed,
        recentSearches,
        savedSearches,
        recordSearch,
        toggleSavedSearch,
        quotations,
        openRequirements,
        myRequirements,
        requestQuotation,
        updateQuotation,
        createRequirement,
        updateRequirementStatus,
        updateAdminRequirementStatus,
        deleteAdminRequirement,
        myAuctionLeads,
        adminAuctionLeads,
        submitAuctionLead,
        updateAdminAuctionLead,
        adminLogisticsRequests,
        submitLogisticsRequest,
        updateAdminLogisticsRequest,
        adminVerifications,
        reviewAdminVerification,
        plans,
        myPlanRequests,
        adminPlanRequests,
        paymentConfig,
        entitlements,
        myOrders,
        activeAdCampaigns,
        myAdCampaigns,
        adminAdCampaigns,
        myInvoices,
        adminRevenue,
        refreshMonetizationData,
        requestPlanActivation,
        createAdminPlan,
        updateAdminPlan,
        deleteAdminPlan,
        updateAdminPlanRequest,
        updateAdminPaymentConfig,
        createOrder,
        negotiateOrder,
        updateOrderStatus,
        requestListingPromotion,
        createAdCampaign,
        updateAdminAdCampaignStatus,
        trackAdCampaignEvent,
        fetchAdminRevenue,
        verifyAdminTransaction,
        createAuctionServiceInvoice,
        auctions,
        categories,
        users,
        watchlist,
        compareIds,
        compareLimitNotice,
        dismissCompareLimitNotice,
        isCompared,
        toggleCompare,
        removeFromCompare,
        clearCompare,
        registeredAuctionIds,
        emdRecords,
        transactions,
        notifications,
        latestOutbidAlert,
        latestPriceAlert,
        priceAlerts,
        liveFeedEnabled,
        setLiveFeedEnabled,
        dismissOutbidAlert,
        dismissPriceAlert,
        addPriceAlert,
        togglePriceAlert,
        deletePriceAlert,
        simulateCategoryPriceChange,
        getBuyerLotStanding,
        siteBannerText: monetizationSettings.siteBannerText,
        searchQuery,
        setSearchQuery,
        searchAuctions,
        setSiteBannerText,
        toggleWatchlist,
        ensureWatchlistItem,
        isWatched,
        wishlistAuthPrompt,
        openWishlistAuthPrompt,
        closeWishlistAuthPrompt,
        isRegisteredForAuction,
        registerForAuction,
        placeBid,
        createAuctionLot,
        approveAuctionLot,
        deleteAuctionLot,
        updateUserAccountStatus,
        restoreUserAccount,
        updateUserRoleAndPermissions,
        updateEmdStatus,
        adminBids,
        activityLogs,
        refreshAdminAuditData,
        addCategory,
        updateCategory,
        deleteCategory,
        initializeMiscellaneousCategory,
        listingReports,
        updateListingReport,
        recycleBin,
        refreshAdminReportsAndTrash,
        restoreFromRecycleBin,
        purgeFromRecycleBin,
        markNotificationRead,
        markAllNotificationsRead,
        broadcastNotification,
        refreshNotifications,
        auctionSubmissions,
        enquiriesHub,
        ecosystemOverview,
        adminLoadError,
        clearAdminLoadError,
        refreshEcosystemData,
        submitListingForAuction,
        reviewAuctionSubmission,
        approveSubmissionToCatalogue,
        addEnquiryFollowUp,
        contactInfo,
        adminContactInfo,
        businessInquiries,
        updateContactInfo,
        submitBusinessInquiry,
        updateBusinessInquiryStatus,
        catalogues,
        refreshCatalogues,
        refreshAuctions,
        registerCatalogueDraft,
        registerPublishedCatalogue,
        createManualCatalogue,
        updateCatalogueDraft,
        restoreCatalogueVersion,
        addCatalogueDocument,
        deleteCatalogueDocument,
        unpublishCatalogue,
        deleteCatalogue,
      }}
    >
      {children}
    </MarketplaceContext.Provider>
  );
};

export function useMarketplace(): MarketplaceContextValue {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) throw new Error('useMarketplace must be used within MarketplaceProvider');
  return ctx;
}
