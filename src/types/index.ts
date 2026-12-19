export type UserRole =
  | 'buyer'
  | 'seller'
  | 'both'
  | 'admin'
  | 'manager'
  | 'catalogue_manager'
  | 'auction_manager'
  | 'accounts_manager'
  | 'support_staff';

export type StaffRole =
  | 'admin'
  | 'manager'
  | 'catalogue_manager'
  | 'auction_manager'
  | 'accounts_manager'
  | 'support_staff';

export type StaffPermission =
  | 'manage_auctions'
  | 'manage_catalogues'
  | 'verify_emd'
  | 'manage_accounts'
  | 'moderate_listings'
  | 'manage_enquiries'
  | 'manage_users'
  | 'manage_content'
  | 'view_reports';

export type AccountStatus = 'verified' | 'pending' | 'suspended';

export type VerificationStatus = 'unverified' | 'pending' | 'approved' | 'rejected';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  companyName: string;
  gstin: string;
  pan: string;
  city: string;
  state: string;
  role: UserRole;
  status: AccountStatus;
  verificationStatus?: VerificationStatus;
  subscriptionPlanId?: string;
  subscriptionPlanName?: string;
  membershipExpiresAt?: string;
  membershipAutoRenew?: boolean;
  extraListingCredits?: number;
  isPriorityBuyer?: boolean;
  isFeaturedProfile?: boolean;
  joinedDate: string;
  emdBalance: number;
  businessType?: string;
  yearEstablished?: string;
  aboutCompany?: string;
  categoriesHandled?: string[];
  permissions?: string[];
  showPhonePublicly?: boolean;
  showEmailPublicly?: boolean;
  allowWhatsappContact?: boolean;
  bankAccount?: BankAccountDetails;
  lastLoginAt?: string;
  lastActiveAt?: string;
  wishlist?: string[];
  country?: string;
  isExporter?: boolean;
  exportMarkets?: string[];
  iecCode?: string;
}

export interface BankAccountDetails {
  accountHolderName: string;
  bankName: string;
  accountNumberMasked: string;
  ifscCode: string;
  branchName?: string;
  accountType: 'current' | 'savings';
  upiId?: string;
  verified?: boolean;
  updatedAt?: string;
}

export type ListingType = 'scrap' | 'machinery' | 'equipment' | 'surplus';

export type ListingCondition =
  | 'New / Unused'
  | 'Used Operational'
  | 'Refurbished'
  | 'Industrial Scrap / Arising';

export type VisualMotif =
  | 'machinery'
  | 'ferrous'
  | 'copper'
  | 'aluminium'
  | 'stainless'
  | 'ewaste'
  | 'electrical'
  | 'plant'
  | 'surplus'
  | 'bank'
  | 'property'
  | 'vehicles'
  | 'logistics'
  | 'plastic'
  | 'cable'
  | 'paper'
  | 'battery';

export interface SpecificationItem {
  label: string;
  value: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  primaryGroup?: string;
  shortDesc: string;
  hsnChapter: string;
  lotCount: number;
  motif: VisualMotif;
  listingType: ListingType;
  imageUrl?: string;
  featuredSubcategories: string[];
}

export interface MarketplaceListing {
  id: string;
  listingCode: string;
  title: string;
  categoryId?: string;
  categorySlug: string;
  categoryName: string;
  subcategory?: string;
  materialType?: string;
  manufacturer?: string;
  supplierType?: string;
  listingType: ListingType;
  condition: ListingCondition;
  price: number;
  priceUnit: string;
  negotiable: boolean;
  quantity: number;
  unit: string;
  city: string;
  state: string;
  location: string;
  hsnCode?: string;
  gstNumber?: string;
  gstApplicable?: boolean;
  description: string;
  specifications: SpecificationItem[];
  images: string[];
  documents?: AttachmentFile[];
  sku?: string;
  minStockAlert?: number;
  visualMotif: VisualMotif;
  sellerId: string;
  sellerName: string;
  sellerCompany: string;
  sellerCity: string;
  sellerPhone: string;
  sellerEmail: string;
  sellerVerified: boolean;
  featured?: boolean;
  isSponsored?: boolean;
  isHomepagePromoted?: boolean;
  boostedUntil?: string;
  featuredUntil?: string;
  sponsoredUntil?: string;
  promotionTier?: 'none' | 'boost' | 'featured' | 'sponsored' | 'homepage';
  moderationStatus?: 'approved' | 'pending' | 'rejected';
  moderationNote?: string;
  status: 'active' | 'sold' | 'paused' | 'draft';
  views: number;
  inquiriesCount: number;
  isFreeListing: boolean;
  showPhonePublicly?: boolean;
  showEmailPublicly?: boolean;
  allowWhatsappContact?: boolean;
  expiresAt?: string;
  auctionSubmissionStatus?:
    | 'none'
    | 'submitted'
    | 'under_review'
    | 'approved'
    | 'catalogue_created'
    | 'published'
    | 'rejected';
  auctionSubmissionNote?: string;
  linkedAuctionLeadId?: string;
  linkedCatalogueId?: string;
  linkedAuctionId?: string;
  linkedAuctionCode?: string;
  submittedForAuctionAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  country?: string;
  countryOfOrigin?: string;
  moq?: number;
  hsCode?: string;
  deliveryLeadTime?: string;
  currency?: string;
  tradeTerms?: 'FOB' | 'CIF' | 'EXW' | 'CFR' | 'DDP' | 'Local';
  createdAt: string;
  updatedAt?: string;
}

export interface SellerPayoutRequest {
  id: string;
  payoutCode: string;
  sellerId: string;
  sellerCompany: string;
  amountINR: number;
  bankName: string;
  accountNumberMasked: string;
  ifscCode: string;
  status: 'requested' | 'processing' | 'settled' | 'rejected';
  utrReference?: string;
  notes?: string;
  requestedAt: string;
  settledAt?: string;
}

export interface SellerEarningsSummary {
  grossVerifiedSalesINR: number;
  platformFeesINR: number;
  gstCollectedINR: number;
  netVerifiedEarningsINR: number;
  pendingEscrowINR: number;
  totalSettledPayoutsINR: number;
  inFlightPayoutsINR: number;
  availableBalanceINR: number;
  verifiedOrdersCount: number;
  pendingOrdersCount: number;
  payouts: SellerPayoutRequest[];
  orders: ListingOrder[];
}

export interface EnquiryFollowUp {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  note: string;
  statusAfter?: string;
  createdAt: string;
}

export interface ProductInquiry {
  id: string;
  listingId: string;
  listingCode: string;
  listingTitle: string;
  sellerId: string;
  sellerCompany: string;
  buyerId: string;
  buyerName: string;
  buyerCompany: string;
  buyerPhone: string;
  buyerEmail: string;
  quantityRequired?: string;
  offerPrice?: number;
  message: string;
  replyMessage?: string;
  status: 'new' | 'replied' | 'closed';
  sourceModule?: 'marketplace' | 'scrap' | 'machinery' | 'auction';
  assignedTo?: string;
  followUps?: EnquiryFollowUp[];
  createdAt: string;
  updatedAt?: string;
}

export interface SellerPublicProfile {
  id: string;
  name: string;
  companyName: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  gstin: string;
  status: AccountStatus;
  verificationStatus?: VerificationStatus;
  isFeaturedProfile?: boolean;
  subscriptionPlanName?: string;
  joinedDate: string;
  businessType: string;
  yearEstablished: string;
  aboutCompany: string;
  categoriesHandled: string[];
  showPhonePublicly?: boolean;
  showEmailPublicly?: boolean;
  allowWhatsappContact?: boolean;
  country?: string;
  isExporter?: boolean;
  exportMarkets?: string[];
  iecCode?: string;
}

export interface MonetizationSettings {
  freeLaunchPhase: boolean;
  financialModulesEnabled?: boolean;
  listingFeesEnabled: boolean;
  subscriptionsEnabled: boolean;
  commissionsEnabled: boolean;
  standardListingFee: number;
  commissionRatePercent: number;
  siteBannerText: string;
  freeListingLimit?: number;
  transactionFeePercent?: number;
  forwardAuctionFeePercent?: number;
  reverseAuctionFeePercent?: number;
  scrapAuctionFeePercent?: number;
  machineryAuctionFeePercent?: number;
  auctionListingSetupFeeINR?: number;
  boostToTopPriceINR?: number;
  boostDurationDays?: number;
  featuredListingPriceINR?: number;
  featuredDurationDays?: number;
  sponsoredSearchPriceINR?: number;
  adBannerPriceINR?: number;
}

export type AuctionLeadStatus =
  | 'New'
  | 'Contacted'
  | 'Under Discussion'
  | 'Inspection Required'
  | 'Proposal Sent'
  | 'Converted'
  | 'Closed';

export interface AttachmentFile {
  name: string;
  url: string;
}

export interface AuctionLead {
  id: string;
  leadCode: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  gstNumber?: string;
  materialCategory: string;
  materialDescription: string;
  estimatedQuantity: string;
  unit: string;
  location: string;
  expectedValue?: string;
  attachments: AttachmentFile[];
  remarks?: string;
  auctionTypeRequested?:
    | 'Forward Auction (FA)'
    | 'Reverse Auction (RA)'
    | 'Industrial Scrap Auction'
    | 'Machinery Auction';
  estimatedServiceFeeINR?: number;
  serviceFeePercent?: number;
  status: AuctionLeadStatus;
  assignedTo?: string;
  adminNotes?: string;
  userId?: string;
  sourceListingId?: string;
  sourceListingCode?: string;
  linkedCatalogueId?: string;
  linkedAuctionId?: string;
  createdAt: string;
  updatedAt: string;
}

export type LogisticsServiceType =
  | 'Material Inspection'
  | 'Transportation'
  | 'Loading & Unloading'
  | 'Warehousing'
  | 'Industrial Logistics';

export type LogisticsRequestStatus =
  | 'New'
  | 'Assigned'
  | 'In Progress'
  | 'Completed'
  | 'Closed';

export interface LogisticsRequest {
  id: string;
  requestCode: string;
  serviceType: LogisticsServiceType;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  materialDetails: string;
  pickupLocation: string;
  deliveryLocation?: string;
  preferredDate?: string;
  listingCode?: string;
  auctionCode?: string;
  notes?: string;
  status: LogisticsRequestStatus;
  assignedTo?: string;
  adminNotes?: string;
  userId?: string;
  createdAt: string;
}

export interface VerificationRequest {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  companyName: string;
  gstin: string;
  address: string;
  documentUrls: { label: string; url: string }[];
  status: 'pending' | 'approved' | 'rejected';
  reviewNotes?: string;
  submittedAt: string;
  reviewedAt?: string;
}

export type QuotationStatus = 'requested' | 'quoted' | 'accepted' | 'declined';

export interface Quotation {
  id: string;
  quoteCode: string;
  listingId: string;
  listingCode: string;
  listingTitle: string;
  buyerId: string;
  buyerName: string;
  buyerCompany: string;
  buyerEmail: string;
  buyerPhone: string;
  sellerId: string;
  sellerCompany: string;
  quantity: string;
  requestedPrice?: number;
  quotedUnitPrice?: number;
  gstPercent?: number;
  validityDays?: number;
  deliveryTerms?: string;
  buyerNotes?: string;
  sellerNotes?: string;
  status: QuotationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseRequirement {
  id: string;
  reqCode: string;
  buyerId: string;
  buyerName: string;
  buyerCompany: string;
  title: string;
  categorySlug: string;
  categoryName: string;
  quantity: string;
  unit: string;
  targetBudget?: string;
  city: string;
  state: string;
  description: string;
  isBulkOrder?: boolean;
  isPriorityBuyer?: boolean;
  deliveryTimeline?: string;
  status: 'open' | 'fulfilled' | 'closed';
  createdAt: string;
}

export type PlanCategory =
  | 'seller_membership'
  | 'buyer_membership'
  | 'business_membership'
  | 'listing_package'
  | 'bulk_package'
  | 'promotion'
  | 'advertising'
  | 'enterprise'
  | 'procurement';

export type RevenueType =
  | 'seller_subscription'
  | 'buyer_membership'
  | 'featured_listing'
  | 'advertisement'
  | 'listing_package'
  | 'enterprise_package'
  | 'transaction_fee'
  | 'auction_service';

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  tagline: string;
  targetAudience: string;
  planCategory?: PlanCategory;
  revenueType?: RevenueType;
  priceMonthlyINR: number;
  billingLabel: string;
  durationDays?: number;
  features: string[];
  maxActiveListings: number;
  featuredSlots: number;
  extraListingCredits?: number;
  priorityInquiryAccess?: boolean;
  verifiedBadgeIncluded?: boolean;
  isActive: boolean;
  isPopular?: boolean;
}

export interface PaymentGatewayConfig {
  provider: 'Manual Invoice / NEFT' | 'Razorpay' | 'Stripe' | 'UPI Intent';
  enabled: boolean;
  publicKeyOrMerchantId: string;
  upiId: string;
  bankDetails: string;
  gstBillingNote: string;
  razorpayConfigured?: boolean;
  razorpayKeyId?: string;
  updatedAt: string;
}

export interface PlanRequest {
  id: string;
  userId: string;
  companyName: string;
  email: string;
  phone: string;
  planId: string;
  planName: string;
  amountINR: number;
  revenueTransactionId?: string;
  expiresAt?: string;
  autoRenew?: boolean;
  status: 'awaiting_payment' | 'active' | 'cancelled' | 'expired';
  notes?: string;
  createdAt: string;
}

export type ListingOrderType = 'buy_now' | 'negotiated' | 'bulk_order' | 'quote_accepted';

export type ListingOrderStatus =
  | 'negotiating'
  | 'offer_accepted'
  | 'pending_payment'
  | 'payment_verified'
  | 'inspection_scheduled'
  | 'dispatched'
  | 'delivered'
  | 'completed'
  | 'cancelled';

export interface OrderNegotiationEntry {
  actor: 'buyer' | 'seller' | 'system';
  actorName: string;
  priceINR: number;
  quantity: number;
  note: string;
  timestamp: string;
}

export interface OrderTrackingUpdate {
  stage: string;
  note: string;
  updatedBy: string;
  timestamp: string;
}

export interface ListingOrder {
  id: string;
  orderCode: string;
  listingId: string;
  listingCode: string;
  listingTitle: string;
  buyerId: string;
  buyerName: string;
  buyerCompany: string;
  buyerEmail: string;
  buyerPhone: string;
  sellerId: string;
  sellerName: string;
  sellerCompany: string;
  orderType: ListingOrderType;
  quantity: number;
  unit: string;
  askingUnitPriceINR: number;
  agreedUnitPriceINR: number;
  subtotalINR: number;
  gstPercent: number;
  gstAmountINR: number;
  platformFeePercent: number;
  platformFeeINR: number;
  grandTotalINR: number;
  negotiationHistory: OrderNegotiationEntry[];
  orderStatus: ListingOrderStatus;
  paymentStatus: 'unpaid' | 'submitted_utr' | 'verified' | 'refunded';
  paymentMethod?: 'Razorpay' | 'NEFT_RTGS' | 'UPI' | 'Escrow';
  paymentRef?: string;
  deliveryAddress: string;
  inspectionRequested?: boolean;
  logisticsRequestCode?: string;
  trackingUpdates: OrderTrackingUpdate[];
  createdAt: string;
  updatedAt: string;
}

export type AdPlacement =
  | 'homepage_banner'
  | 'category_sponsored'
  | 'featured_company_profile'
  | 'procurement_spotlight';

export interface AdCampaign {
  id: string;
  campaignCode: string;
  userId: string;
  companyName: string;
  placement: AdPlacement;
  categorySlug?: string;
  headline: string;
  subheadline?: string;
  targetUrl: string;
  budgetINR: number;
  durationDays: number;
  startDate: string;
  endDate: string;
  status: 'pending_payment' | 'active' | 'expired' | 'paused';
  impressions: number;
  clicks: number;
  createdAt: string;
}

export interface RevenueTransaction {
  id: string;
  invoiceNo: string;
  userId: string;
  customerCompany: string;
  customerEmail: string;
  revenueType: RevenueType;
  referenceCode: string;
  referenceEntityId?: string;
  description: string;
  baseAmountINR: number;
  gstAmountINR: number;
  totalAmountINR: number;
  paymentMethod: 'Razorpay' | 'NEFT_RTGS' | 'UPI' | 'Manual Invoice';
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  utrNumber?: string;
  paymentStatus: 'pending' | 'verified' | 'failed' | 'refunded';
  expiresAt?: string;
  autoRenew?: boolean;
  createdAt: string;
  verifiedAt?: string;
}

export interface RevenueSummary {
  totalRevenue: number;
  monthlyRevenue: number;
  sellerSubscriptionRevenue: number;
  buyerMembershipRevenue: number;
  featuredListingRevenue: number;
  advertisementRevenue: number;
  listingPackageRevenue: number;
  enterpriseRevenue: number;
  transactionServiceFees: number;
  auctionServiceRevenue: number;
  pendingSettlementINR: number;
  verifiedCount: number;
  pendingCount: number;
}

export interface EntitlementSummary {
  activeListingsCount: number;
  freeListingLimit: number;
  planListingLimit: number;
  extraListingCredits: number;
  totalAllowedListings: number;
  remainingListings: number;
  subscriptionPlanId: string;
  subscriptionPlanName: string;
  membershipExpiresAt?: string;
  membershipAutoRenew?: boolean;
  isPriorityBuyer: boolean;
  isFeaturedProfile: boolean;
}

export type AuctionStatus = 'live' | 'upcoming' | 'completed' | 'pending_approval';

export type AuctionFormat =
  | 'Forward Auction (FA)'
  | 'Reverse Auction (RA)'
  | 'Rank Auction'
  | 'Sealed E-Tender'
  | 'E-Property / SARFAESI';

export interface BidEntry {
  id: string;
  auctionId: string;
  bidderId: string;
  bidderCompany: string;
  bidderCode: string;
  amount: number;
  timestamp: string;
  isDemo?: boolean;
}

export interface AuctionLot {
  id: string;
  auctionCode: string;
  title: string;
  categoryId?: string;
  categorySlug: string;
  categoryName: string;
  auctionFormat?: AuctionFormat;
  sellerId: string;
  sellerName: string;
  sellerVerified: boolean;
  description: string;
  specifications: SpecificationItem[];
  quantity: number;
  unit: string;
  location: string;
  inspectionDetails: string;
  startingPrice: number;
  currentBid: number;
  minIncrement: number;
  preBidEmd: number;
  gstPercent: number;
  tcsPercent: number;
  hsnCode: string;
  startDate: string;
  closingDate: string;
  status: AuctionStatus;
  featured?: boolean;
  imageUrl?: string;
  gallery?: string[];
  visualMotif: VisualMotif;
  bidHistory: BidEntry[];
  terms: string[];
  totalBids: number;
  registeredBidders: number;
  winnerBidderId?: string;
  isSampleData: boolean;
  lotNumber?: string;
  catalogueImportId?: string;
  catalogueFileUrl?: string;
  catalogueFileName?: string;
  supportingDocuments?: CatalogueDocument[];
  sourceListingId?: string;
  sourceListingCode?: string;
  rejectionReason?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

export interface AdminContactInfo {
  contactPersonName: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  address: string;
  operatingHours: string;
  enablePhone: boolean;
  enableWhatsapp: boolean;
  enableEmail: boolean;
  isApproved: boolean;
  updatedAt: string;
}

export interface BusinessInquiry {
  id: string;
  name: string;
  companyName: string;
  phone: string;
  email: string;
  interestedMaterial: string;
  inquiryMessage: string;
  sourcePage?: string;
  sourceModule?: 'marketplace' | 'auction' | 'contact_us' | 'machinery' | 'scrap';
  auctionCode?: string;
  listingCode?: string;
  status: 'new' | 'reviewed' | 'resolved';
  assignedTo?: string;
  adminNotes?: string;
  followUps?: EnquiryFollowUp[];
  createdAt: string;
}

export interface ExtractedCatalogueLot {
  tempId: string;
  lotNumber: string;
  title: string;
  materialDescription: string;
  categorySlug: string;
  quantity: number | null;
  unit: string;
  hsnCode: string;
  gstPercent: number | null;
  tcsPercent?: number | null;
  emdAmount: number | null;
  startingPrice: number | null;
  minIncrement: number | null;
  location: string;
  auctionDate: string;
  closingDate: string;
  imageUrl?: string;
  gallery?: string[];
  uncertainFields: string[];
  include: boolean;
}

export interface CatalogueVersionSnapshot {
  version: number;
  updatedAt: string;
  updatedBy: string;
  note: string;
  auctionTitle: string;
  companyName: string;
  auctionReferenceNo: string;
  auctionDate: string;
  closingDate: string;
  location: string;
  lots: ExtractedCatalogueLot[];
}

export interface CatalogueDocument {
  id: string;
  name: string;
  url: string;
  docType: 'catalogue_pdf' | 'excel_sheet' | 'auction_stc' | 'inspection_report' | 'image';
  uploadedBy: string;
  uploadedAt: string;
}

export interface CatalogueImport {
  id: string;
  originalFileName: string;
  storedFileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  auctionTitle: string;
  companyName: string;
  auctionReferenceNo: string;
  auctionDate: string;
  closingDate: string;
  location: string;
  extractionMethod: 'gemini-ai' | 'structured-parser';
  extractionWarning?: string;
  lots: ExtractedCatalogueLot[];
  status: 'draft_review' | 'approved' | 'rejected';
  publishedLotIds: string[];
  version?: number;
  versions?: CatalogueVersionSnapshot[];
  supportingDocuments?: CatalogueDocument[];
  linkedListingId?: string;
  uploadedBy?: string;
  createdAt: string;
  approvedAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

export interface OfficialAuctionService {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  description: string;
  features: string[];
  ctaLabel: string;
  targetRoute: string;
}

export interface EmdRecord {
  id: string;
  referenceNo: string;
  userId: string;
  companyName: string;
  auctionId: string;
  auctionCode: string;
  auctionTitle: string;
  amount: number;
  paymentMode: 'NEFT / RTGS' | 'Virtual Account' | 'Bank Guarantee' | 'Demo Wallet';
  status: 'Verified' | 'Pending' | 'Refunded' | 'Adjusted';
  date: string;
  isDemo: boolean;
  notes?: string;
}

export interface TransactionRecord {
  id: string;
  invoiceNo: string;
  userId: string;
  companyName: string;
  auctionCode: string;
  assetTitle: string;
  baseAmount: number;
  gstAmount: number;
  tcsAmount: number;
  totalAmount: number;
  status: 'Paid (Demo)' | 'Pending Settlement' | 'EMD Adjusted';
  date: string;
}

export type PriceAlertCondition = 'below_or_equal' | 'above_or_equal' | 'any_change';

export interface CategoryPriceAlert {
  id: string;
  categorySlug: string;
  categoryName: string;
  condition: PriceAlertCondition;
  targetPrice: number;
  enabled: boolean;
  createdAt: string;
  lastTriggeredAt?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type:
    | 'outbid'
    | 'price_alert'
    | 'inquiry'
    | 'seller_response'
    | 'bid'
    | 'approval'
    | 'auction_published'
    | 'auction_reminder'
    | 'catalogue_update'
    | 'emd'
    | 'system';
  targetRoute?: string;
  auctionId?: string;
  auctionCode?: string;
  listingId?: string;
  catalogueId?: string;
  categorySlug?: string;
  targetPrice?: number;
  newBidAmount?: number;
  previousBidAmount?: number;
  entityType?: string;
  entityId?: string;
  userId?: string;
  senderUid?: string;
  eventType?: string;
  relatedCollection?: string;
  relatedId?: string;
}

export interface ServerNotification extends NotificationItem {
  recipientUserId?: string;
  recipientRoles?: UserRole[];
  broadcast?: boolean;
  readBy: string[];
}

export interface SupportInquiry {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
  expiresAt: string;
}

export interface ApiError {
  status: number;
  message: string;
  code?: string;
}

export interface UserSession {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  userRole: UserRole;
  companyName: string;
  tokenId: string;
  status: 'active' | 'expired' | 'logged_out';
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  loggedOutAt?: string;
  userAgent?: string;
}

export interface WebsiteBannerSlide {
  id: string;
  imageUrl: string;
  alt: string;
  themeLabel: string;
  headline: string;
  description: string;
  ctaLabel: string;
  ctaTo: string;
  active: boolean;
}

export interface BrandTaglines {
  hero: string;
  international: string;
  marketplace: string;
  registration: string;
  footer: string;
}

export interface SiteConfig {
  banners: WebsiteBannerSlide[];
  featuredListingIds: string[];
  featuredCategorySlugs: string[];
  siteTitle: string;
  siteTagline: string;
  aboutContent: string;
  marketplacePolicy: string;
  logoText: string;
  idleTimeoutMinutes: number;
  financialModulesEnabled: boolean;
  externalAuctionUrl: string;
  updatedAt: string;
  brandTaglines?: BrandTaglines;
  visionTitle?: string;
  visionStatement?: string;
  missionTitle?: string;
  missionPoints?: string[];
}

export interface ActivityLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  userId?: string;
  userRole?: UserRole | 'system';
  companyName?: string;
  activityType?: string;
  recordId?: string;
  status?: string;
  action: string;
  entityType:
    | 'user'
    | 'listing'
    | 'auction'
    | 'emd'
    | 'bid'
    | 'settings'
    | 'catalogue'
    | 'report'
    | 'category'
    | 'recycle_bin'
    | 'enquiry'
    | 'notification'
    | 'ecosystem'
    | 'auth'
    | 'requirement'
    | 'quotation'
    | 'order'
    | 'session'
    | 'verification';
  entityId: string;
  details: string;
  createdAt: string;
}

export interface ListingReport {
  id: string;
  listingId: string;
  listingCode: string;
  listingTitle: string;
  sellerId: string;
  sellerCompany: string;
  reporterId?: string;
  reporterName: string;
  reporterEmail: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewed' | 'dismissed' | 'action_taken';
  adminNotes?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface AdminBidEntry extends BidEntry {
  auctionCode: string;
  auctionTitle: string;
  auctionStatus: AuctionStatus;
  isHighest: boolean;
}

export interface EcosystemOverviewData {
  generatedAt: string;
  freeLaunchPhase: boolean;
  users: {
    total: number;
    buyers: number;
    sellers: number;
    dualTrade: number;
    verified: number;
    pending: number;
    staffByRole: Record<string, number>;
  };
  products: {
    totalListings: number;
    activeListings: number;
    scrapListings: number;
    machineryListings: number;
    pendingModeration: number;
    submittedForAuction: number;
    convertedToAuction: number;
  };
  catalogues: {
    total: number;
    draftReview: number;
    published: number;
    totalVersions: number;
    supportingDocuments: number;
  };
  auctions: {
    total: number;
    live: number;
    upcoming: number;
    pendingApproval: number;
    completed: number;
    totalBids: number;
    emdVerifiedCount: number;
    emdPendingCount: number;
  };
  enquiries: {
    productInquiries: number;
    businessInquiries: number;
    totalCombined: number;
    openOrNew: number;
    repliedOrReviewed: number;
    closedOrResolved: number;
    totalFollowUpsLogged: number;
  };
  accounts: {
    verifiedRevenueINR: number;
    pendingSettlementINR: number;
    totalOrders: number;
    totalQuotations: number;
    totalInvoices: number;
  };
  governance: {
    notificationsCount: number;
    auditLogsCount: number;
    openReportsCount: number;
    categoriesCount: number;
  };
}
