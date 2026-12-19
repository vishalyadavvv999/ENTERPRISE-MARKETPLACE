import mongoose, { Schema } from 'mongoose';

const UserSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    companyName: { type: String, required: true, trim: true },
    gstin: { type: String, default: '', trim: true },
    pan: { type: String, default: '', trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    role: {
      type: String,
      enum: [
        'buyer',
        'seller',
        'both',
        'admin',
        'manager',
        'catalogue_manager',
        'auction_manager',
        'accounts_manager',
        'support_staff',
      ],
      required: true,
    },
    status: { type: String, enum: ['verified', 'pending', 'suspended'], default: 'pending' },
    verificationStatus: {
      type: String,
      enum: ['unverified', 'pending', 'approved', 'rejected'],
      default: 'unverified',
    },
    subscriptionPlanId: { type: String, default: '' },
    subscriptionPlanName: { type: String, default: '' },
    membershipExpiresAt: { type: String, default: '' },
    membershipAutoRenew: { type: Boolean, default: false },
    extraListingCredits: { type: Number, default: 0 },
    isPriorityBuyer: { type: Boolean, default: false },
    isFeaturedProfile: { type: Boolean, default: false },
    joinedDate: { type: String, required: true },
    emdBalance: { type: Number, default: 0 },
    businessType: { type: String, default: 'Industrial Manufacturer & Trader' },
    yearEstablished: { type: String, default: '2018' },
    aboutCompany: { type: String, default: '' },
    categoriesHandled: { type: [String], default: [] },
    permissions: { type: [String], default: [] },
    showPhonePublicly: { type: Boolean, default: true },
    showEmailPublicly: { type: Boolean, default: true },
    allowWhatsappContact: { type: Boolean, default: true },
    bankAccount: { type: Schema.Types.Mixed, default: undefined },
    lastLoginAt: { type: String, default: '' },
    lastActiveAt: { type: String, default: '' },
    wishlist: { type: [String], default: [] },
    country: { type: String, default: 'India', trim: true },
    isExporter: { type: Boolean, default: false },
    exportMarkets: { type: [String], default: [] },
    iecCode: { type: String, default: '', trim: true },
    passwordHash: { type: String, default: '' },
    passwordSalt: { type: String, default: '' },
    passwordResetHash: { type: String, default: '' },
    passwordResetExpiresAt: { type: String, default: '' },
  },
  { timestamps: true }
);

const SpecSchema = new Schema(
  {
    label: { type: String, required: true },
    value: { type: String, required: true },
  },
  { _id: false }
);

const ListingSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    listingCode: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true },
    categoryId: { type: String, default: '', index: true },
    categorySlug: { type: String, required: true, index: true },
    categoryName: { type: String, required: true },
    subcategory: { type: String, default: '' },
    materialType: { type: String, default: '' },
    manufacturer: { type: String, default: '' },
    supplierType: { type: String, default: '' },
    listingType: {
      type: String,
      enum: ['scrap', 'machinery', 'equipment', 'surplus'],
      required: true,
      index: true,
    },
    condition: {
      type: String,
      enum: ['New / Unused', 'Used Operational', 'Refurbished', 'Industrial Scrap / Arising'],
      required: true,
    },
    price: { type: Number, required: true, min: 0 },
    priceUnit: { type: String, default: 'Total Lot' },
    negotiable: { type: Boolean, default: true },
    quantity: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true },
    city: { type: String, required: true, index: true },
    state: { type: String, required: true },
    location: { type: String, required: true },
    hsnCode: { type: String, default: '' },
    gstNumber: { type: String, default: '' },
    gstApplicable: { type: Boolean, default: true },
    description: { type: String, required: true },
    specifications: { type: [SpecSchema], default: [] },
    images: { type: [String], default: [] },
    documents: { type: [Schema.Types.Mixed], default: [] },
    sku: { type: String, default: '' },
    minStockAlert: { type: Number, default: 2 },
    visualMotif: { type: String, default: 'machinery' },
    sellerId: { type: String, required: true, index: true },
    sellerName: { type: String, required: true },
    sellerCompany: { type: String, required: true },
    sellerCity: { type: String, required: true },
    sellerPhone: { type: String, required: true },
    sellerEmail: { type: String, required: true },
    sellerVerified: { type: Boolean, default: false },
    featured: { type: Boolean, default: false },
    isSponsored: { type: Boolean, default: false },
    isHomepagePromoted: { type: Boolean, default: false },
    boostedUntil: { type: String, default: '' },
    featuredUntil: { type: String, default: '' },
    sponsoredUntil: { type: String, default: '' },
    promotionTier: {
      type: String,
      enum: ['none', 'boost', 'featured', 'sponsored', 'homepage'],
      default: 'none',
    },
    moderationStatus: {
      type: String,
      enum: ['approved', 'pending', 'rejected'],
      default: 'approved',
      index: true,
    },
    moderationNote: { type: String, default: '' },
    status: { type: String, enum: ['active', 'sold', 'paused', 'draft'], default: 'active', index: true },
    views: { type: Number, default: 0 },
    inquiriesCount: { type: Number, default: 0 },
    isFreeListing: { type: Boolean, default: true },
    showPhonePublicly: { type: Boolean, default: true },
    showEmailPublicly: { type: Boolean, default: true },
    allowWhatsappContact: { type: Boolean, default: true },
    expiresAt: { type: String, default: '' },
    auctionSubmissionStatus: {
      type: String,
      enum: ['none', 'submitted', 'under_review', 'approved', 'catalogue_created', 'published', 'rejected'],
      default: 'none',
      index: true,
    },
    auctionSubmissionNote: { type: String, default: '' },
    linkedAuctionLeadId: { type: String, default: '' },
    linkedCatalogueId: { type: String, default: '' },
    linkedAuctionId: { type: String, default: '' },
    linkedAuctionCode: { type: String, default: '' },
    submittedForAuctionAt: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: String, default: '' },
    deletedBy: { type: String, default: '' },
    country: { type: String, default: 'India', trim: true, index: true },
    countryOfOrigin: { type: String, default: 'India', trim: true },
    moq: { type: Number, default: 1, min: 1 },
    hsCode: { type: String, default: '', trim: true },
    deliveryLeadTime: { type: String, default: '' },
    currency: { type: String, default: 'INR', trim: true },
    tradeTerms: {
      type: String,
      enum: ['FOB', 'CIF', 'EXW', 'CFR', 'DDP', 'Local'],
      default: 'EXW',
    },
    createdAt: { type: String, required: true },
  },
  { timestamps: false }
);

const InquirySchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    listingId: { type: String, required: true, index: true },
    listingCode: { type: String, required: true },
    listingTitle: { type: String, required: true },
    sellerId: { type: String, required: true, index: true },
    sellerCompany: { type: String, required: true },
    buyerId: { type: String, required: true, index: true },
    buyerName: { type: String, required: true },
    buyerCompany: { type: String, required: true },
    buyerPhone: { type: String, required: true },
    buyerEmail: { type: String, required: true },
    quantityRequired: { type: String, default: '' },
    offerPrice: { type: Number, default: 0 },
    message: { type: String, required: true },
    replyMessage: { type: String, default: '' },
    status: { type: String, enum: ['new', 'replied', 'closed'], default: 'new' },
    sourceModule: { type: String, default: 'marketplace' },
    assignedTo: { type: String, default: '' },
    followUps: { type: [Schema.Types.Mixed], default: [] },
    createdAt: { type: String, required: true },
  },
  { timestamps: false }
);

const AuctionLotSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    auctionCode: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    categoryId: { type: String, default: '' },
    categorySlug: { type: String, required: true },
    categoryName: { type: String, required: true },
    auctionFormat: {
      type: String,
      enum: ['Forward Auction (FA)', 'Reverse Auction (RA)', 'Rank Auction', 'Sealed E-Tender', 'E-Property / SARFAESI'],
      default: 'Forward Auction (FA)',
    },
    sellerId: { type: String, required: true },
    sellerName: { type: String, required: true },
    sellerVerified: { type: Boolean, default: true },
    description: { type: String, required: true },
    specifications: { type: [SpecSchema], default: [] },
    quantity: { type: Number, required: true },
    unit: { type: String, required: true },
    location: { type: String, required: true },
    inspectionDetails: { type: String, required: true },
    startingPrice: { type: Number, required: true },
    currentBid: { type: Number, required: true },
    minIncrement: { type: Number, required: true },
    preBidEmd: { type: Number, required: true },
    gstPercent: { type: Number, default: 18 },
    tcsPercent: { type: Number, default: 1 },
    hsnCode: { type: String, default: '' },
    startDate: { type: String, required: true },
    closingDate: { type: String, required: true },
    status: {
      type: String,
      enum: ['live', 'upcoming', 'completed', 'pending_approval'],
      default: 'upcoming',
    },
    featured: { type: Boolean, default: false },
    imageUrl: { type: String, default: '' },
    gallery: { type: [String], default: [] },
    visualMotif: { type: String, default: 'machinery' },
    bidHistory: { type: [Schema.Types.Mixed], default: [] },
    terms: { type: [String], default: [] },
    totalBids: { type: Number, default: 0 },
    registeredBidders: { type: Number, default: 0 },
    winnerBidderId: { type: String, default: '' },
    isSampleData: { type: Boolean, default: false },
    lotNumber: { type: String, default: '' },
    catalogueImportId: { type: String, default: '' },
    catalogueFileUrl: { type: String, default: '' },
    catalogueFileName: { type: String, default: '' },
    sourceListingId: { type: String, default: '', index: true },
    sourceListingCode: { type: String, default: '' },
    rejectionReason: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: String, default: '' },
    deletedBy: { type: String, default: '' },
  },
  { timestamps: true }
);

const PlatformConfigSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    siteBannerText: { type: String, required: true },
    freeLaunchPhase: { type: Boolean, default: true },
    financialModulesEnabled: { type: Boolean, default: false },
    listingFeesEnabled: { type: Boolean, default: false },
    subscriptionsEnabled: { type: Boolean, default: false },
    commissionsEnabled: { type: Boolean, default: false },
    standardListingFee: { type: Number, default: 0 },
    commissionRatePercent: { type: Number, default: 0 },
    freeListingLimit: { type: Number, default: 10 },
    transactionFeePercent: { type: Number, default: 1.5 },
    forwardAuctionFeePercent: { type: Number, default: 2.5 },
    reverseAuctionFeePercent: { type: Number, default: 2.0 },
    scrapAuctionFeePercent: { type: Number, default: 2.5 },
    machineryAuctionFeePercent: { type: Number, default: 2.0 },
    auctionListingSetupFeeINR: { type: Number, default: 4999 },
    boostToTopPriceINR: { type: Number, default: 499 },
    boostDurationDays: { type: Number, default: 7 },
    featuredListingPriceINR: { type: Number, default: 1499 },
    featuredDurationDays: { type: Number, default: 30 },
    sponsoredSearchPriceINR: { type: Number, default: 3499 },
    adBannerPriceINR: { type: Number, default: 7999 },
  },
  { timestamps: true }
);

const ContactConfigSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    contactPersonName: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    phone: { type: String, required: true, trim: true, minlength: 8, maxlength: 40 },
    whatsappNumber: { type: String, required: true, trim: true, minlength: 10, maxlength: 40 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    address: { type: String, required: true, trim: true, minlength: 5, maxlength: 320 },
    operatingHours: { type: String, default: '', trim: true, maxlength: 120 },
    enablePhone: { type: Boolean, default: true },
    enableWhatsapp: { type: Boolean, default: true },
    enableEmail: { type: Boolean, default: true },
    isApproved: { type: Boolean, default: true },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false, strict: true }
);

const BusinessInquirySchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    companyName: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    interestedMaterial: { type: String, required: true },
    inquiryMessage: { type: String, required: true },
    sourcePage: { type: String, default: 'Website' },
    sourceModule: { type: String, default: 'contact_us' },
    auctionCode: { type: String, default: '' },
    listingCode: { type: String, default: '' },
    status: { type: String, enum: ['new', 'reviewed', 'resolved'], default: 'new' },
    assignedTo: { type: String, default: '' },
    adminNotes: { type: String, default: '' },
    followUps: { type: [Schema.Types.Mixed], default: [] },
    createdAt: { type: String, required: true },
  },
  { timestamps: false }
);

const CatalogueImportSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    originalFileName: { type: String, required: true },
    storedFileName: { type: String, required: true },
    fileUrl: { type: String, required: true },
    fileSize: { type: Number, required: true },
    mimeType: { type: String, required: true },
    auctionTitle: { type: String, default: '' },
    companyName: { type: String, default: '' },
    auctionReferenceNo: { type: String, default: '' },
    auctionDate: { type: String, default: '' },
    closingDate: { type: String, default: '' },
    location: { type: String, default: '' },
    extractionMethod: {
      type: String,
      enum: ['gemini-ai', 'structured-parser'],
      default: 'structured-parser',
    },
    extractionWarning: { type: String, default: '' },
    lots: { type: [Schema.Types.Mixed], default: [] },
    status: {
      type: String,
      enum: ['draft_review', 'approved', 'rejected'],
      default: 'draft_review',
    },
    publishedLotIds: { type: [String], default: [] },
    version: { type: Number, default: 1 },
    versions: { type: [Schema.Types.Mixed], default: [] },
    supportingDocuments: { type: [Schema.Types.Mixed], default: [] },
    linkedListingId: { type: String, default: '' },
    uploadedBy: { type: String, default: '' },
    createdAt: { type: String, required: true },
    approvedAt: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: String, default: '' },
    deletedBy: { type: String, default: '' },
  },
  { timestamps: false }
);

const AuctionLeadSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    leadCode: { type: String, required: true, unique: true },
    companyName: { type: String, required: true },
    contactPerson: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    gstNumber: { type: String, default: '' },
    materialCategory: { type: String, required: true },
    materialDescription: { type: String, required: true },
    estimatedQuantity: { type: String, required: true },
    unit: { type: String, required: true },
    location: { type: String, required: true },
    expectedValue: { type: String, default: '' },
    attachments: { type: [Schema.Types.Mixed], default: [] },
    remarks: { type: String, default: '' },
    auctionTypeRequested: { type: String, default: 'Forward Auction (FA)' },
    estimatedServiceFeeINR: { type: Number, default: 0 },
    serviceFeePercent: { type: Number, default: 2.5 },
    status: {
      type: String,
      enum: [
        'New',
        'Contacted',
        'Under Discussion',
        'Inspection Required',
        'Proposal Sent',
        'Converted',
        'Closed',
      ],
      default: 'New',
      index: true,
    },
    assignedTo: { type: String, default: '' },
    adminNotes: { type: String, default: '' },
    userId: { type: String, default: '', index: true },
    sourceListingId: { type: String, default: '', index: true },
    sourceListingCode: { type: String, default: '' },
    linkedCatalogueId: { type: String, default: '' },
    linkedAuctionId: { type: String, default: '' },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false }
);

const LogisticsRequestSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    requestCode: { type: String, required: true, unique: true },
    serviceType: { type: String, required: true },
    companyName: { type: String, required: true },
    contactPerson: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    materialDetails: { type: String, required: true },
    pickupLocation: { type: String, required: true },
    deliveryLocation: { type: String, default: '' },
    preferredDate: { type: String, default: '' },
    listingCode: { type: String, default: '' },
    auctionCode: { type: String, default: '' },
    notes: { type: String, default: '' },
    status: {
      type: String,
      enum: ['New', 'Assigned', 'In Progress', 'Completed', 'Closed'],
      default: 'New',
    },
    assignedTo: { type: String, default: '' },
    adminNotes: { type: String, default: '' },
    userId: { type: String, default: '', index: true },
    createdAt: { type: String, required: true },
  },
  { timestamps: false }
);

const VerificationRequestSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    userName: { type: String, default: '' },
    userEmail: { type: String, default: '' },
    companyName: { type: String, required: true },
    gstin: { type: String, required: true },
    address: { type: String, required: true },
    documentUrls: { type: [Schema.Types.Mixed], default: [] },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    reviewNotes: { type: String, default: '' },
    submittedAt: { type: String, required: true },
    reviewedAt: { type: String, default: '' },
  },
  { timestamps: false }
);

const QuotationSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    quoteCode: { type: String, required: true, unique: true },
    listingId: { type: String, required: true, index: true },
    listingCode: { type: String, required: true },
    listingTitle: { type: String, required: true },
    buyerId: { type: String, required: true, index: true },
    buyerName: { type: String, required: true },
    buyerCompany: { type: String, required: true },
    buyerEmail: { type: String, required: true },
    buyerPhone: { type: String, required: true },
    sellerId: { type: String, required: true, index: true },
    sellerCompany: { type: String, required: true },
    quantity: { type: String, required: true },
    requestedPrice: { type: Number, default: 0 },
    quotedUnitPrice: { type: Number, default: 0 },
    gstPercent: { type: Number, default: 18 },
    validityDays: { type: Number, default: 15 },
    deliveryTerms: { type: String, default: '' },
    buyerNotes: { type: String, default: '' },
    sellerNotes: { type: String, default: '' },
    status: {
      type: String,
      enum: ['requested', 'quoted', 'accepted', 'declined'],
      default: 'requested',
    },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false }
);

const PurchaseRequirementSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    reqCode: { type: String, required: true, unique: true },
    buyerId: { type: String, required: true, index: true },
    buyerName: { type: String, required: true },
    buyerCompany: { type: String, required: true },
    title: { type: String, required: true },
    categorySlug: { type: String, required: true },
    categoryName: { type: String, required: true },
    quantity: { type: String, required: true },
    unit: { type: String, required: true },
    targetBudget: { type: String, default: '' },
    city: { type: String, required: true },
    state: { type: String, required: true },
    description: { type: String, required: true },
    isBulkOrder: { type: Boolean, default: false },
    isPriorityBuyer: { type: Boolean, default: false },
    deliveryTimeline: { type: String, default: '' },
    status: {
      type: String,
      enum: ['open', 'fulfilled', 'closed'],
      default: 'open',
    },
    createdAt: { type: String, required: true },
  },
  { timestamps: false }
);

const SubscriptionPlanSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    code: { type: String, required: true },
    name: { type: String, required: true },
    tagline: { type: String, required: true },
    targetAudience: { type: String, required: true },
    planCategory: { type: String, default: 'seller_membership' },
    revenueType: { type: String, default: 'seller_subscription' },
    priceMonthlyINR: { type: Number, required: true },
    billingLabel: { type: String, required: true },
    durationDays: { type: Number, default: 30 },
    features: { type: [String], default: [] },
    maxActiveListings: { type: Number, default: 10 },
    featuredSlots: { type: Number, default: 0 },
    extraListingCredits: { type: Number, default: 0 },
    priorityInquiryAccess: { type: Boolean, default: false },
    verifiedBadgeIncluded: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    isPopular: { type: Boolean, default: false },
  },
  { timestamps: false }
);

const PaymentConfigSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    provider: { type: String, default: 'Manual Invoice / NEFT' },
    enabled: { type: Boolean, default: true },
    publicKeyOrMerchantId: { type: String, default: '' },
    upiId: { type: String, default: '' },
    bankDetails: { type: String, default: '' },
    gstBillingNote: { type: String, default: '' },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false }
);

const PlanRequestSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    companyName: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    planId: { type: String, required: true },
    planName: { type: String, required: true },
    amountINR: { type: Number, required: true },
    revenueTransactionId: { type: String, default: '' },
    expiresAt: { type: String, default: '' },
    autoRenew: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['awaiting_payment', 'active', 'cancelled', 'expired'],
      default: 'awaiting_payment',
    },
    notes: { type: String, default: '' },
    createdAt: { type: String, required: true },
  },
  { timestamps: false }
);

const ListingOrderSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    orderCode: { type: String, required: true, unique: true },
    listingId: { type: String, required: true, index: true },
    listingCode: { type: String, required: true },
    listingTitle: { type: String, required: true },
    buyerId: { type: String, required: true, index: true },
    buyerName: { type: String, required: true },
    buyerCompany: { type: String, required: true },
    buyerEmail: { type: String, required: true },
    buyerPhone: { type: String, required: true },
    sellerId: { type: String, required: true, index: true },
    sellerName: { type: String, required: true },
    sellerCompany: { type: String, required: true },
    orderType: {
      type: String,
      enum: ['buy_now', 'negotiated', 'bulk_order', 'quote_accepted'],
      required: true,
    },
    quantity: { type: Number, required: true },
    unit: { type: String, required: true },
    askingUnitPriceINR: { type: Number, required: true },
    agreedUnitPriceINR: { type: Number, required: true },
    subtotalINR: { type: Number, required: true },
    gstPercent: { type: Number, default: 18 },
    gstAmountINR: { type: Number, default: 0 },
    platformFeePercent: { type: Number, default: 1.5 },
    platformFeeINR: { type: Number, default: 0 },
    grandTotalINR: { type: Number, required: true },
    negotiationHistory: { type: [Schema.Types.Mixed], default: [] },
    orderStatus: { type: String, required: true, index: true },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'submitted_utr', 'verified', 'refunded'],
      default: 'unpaid',
    },
    paymentMethod: { type: String, default: '' },
    paymentRef: { type: String, default: '' },
    deliveryAddress: { type: String, default: '' },
    inspectionRequested: { type: Boolean, default: false },
    logisticsRequestCode: { type: String, default: '' },
    trackingUpdates: { type: [Schema.Types.Mixed], default: [] },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false }
);

const AdCampaignSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    campaignCode: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    companyName: { type: String, required: true },
    placement: {
      type: String,
      enum: [
        'homepage_banner',
        'category_sponsored',
        'featured_company_profile',
        'procurement_spotlight',
      ],
      required: true,
    },
    categorySlug: { type: String, default: '' },
    headline: { type: String, required: true },
    subheadline: { type: String, default: '' },
    targetUrl: { type: String, required: true },
    budgetINR: { type: Number, required: true },
    durationDays: { type: Number, default: 30 },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending_payment', 'active', 'expired', 'paused'],
      default: 'pending_payment',
      index: true,
    },
    impressions: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    createdAt: { type: String, required: true },
  },
  { timestamps: false }
);

const RevenueTransactionSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    invoiceNo: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    customerCompany: { type: String, required: true },
    customerEmail: { type: String, required: true },
    revenueType: {
      type: String,
      enum: [
        'seller_subscription',
        'buyer_membership',
        'featured_listing',
        'advertisement',
        'listing_package',
        'enterprise_package',
        'transaction_fee',
        'auction_service',
      ],
      required: true,
      index: true,
    },
    referenceCode: { type: String, required: true },
    referenceEntityId: { type: String, default: '' },
    description: { type: String, required: true },
    baseAmountINR: { type: Number, required: true },
    gstAmountINR: { type: Number, required: true },
    totalAmountINR: { type: Number, required: true },
    paymentMethod: {
      type: String,
      enum: ['Razorpay', 'NEFT_RTGS', 'UPI', 'Manual Invoice'],
      default: 'NEFT_RTGS',
    },
    gatewayOrderId: { type: String, default: '' },
    gatewayPaymentId: { type: String, default: '' },
    utrNumber: { type: String, default: '' },
    paymentStatus: {
      type: String,
      enum: ['pending', 'verified', 'failed', 'refunded'],
      default: 'pending',
      index: true,
    },
    expiresAt: { type: String, default: '' },
    autoRenew: { type: Boolean, default: false },
    createdAt: { type: String, required: true },
    verifiedAt: { type: String, default: '' },
  },
  { timestamps: false }
);

const EmdRecordSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    referenceNo: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    companyName: { type: String, required: true },
    auctionId: { type: String, required: true, index: true },
    auctionCode: { type: String, required: true },
    auctionTitle: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    paymentMode: {
      type: String,
      enum: ['NEFT / RTGS', 'Virtual Account', 'Bank Guarantee', 'Demo Wallet'],
      default: 'NEFT / RTGS',
    },
    status: {
      type: String,
      enum: ['Verified', 'Pending', 'Refunded', 'Adjusted'],
      default: 'Pending',
      index: true,
    },
    date: { type: String, required: true },
    isDemo: { type: Boolean, default: false },
    notes: { type: String, default: '' },
  },
  { timestamps: false }
);

const ActivityLogSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    actorId: { type: String, required: true, index: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    userId: { type: String, default: '', index: true },
    userRole: { type: String, default: '' },
    companyName: { type: String, default: '', index: true },
    activityType: { type: String, default: '', index: true },
    recordId: { type: String, default: '' },
    status: { type: String, default: 'success' },
    action: { type: String, required: true },
    entityType: { type: String, required: true, index: true },
    entityId: { type: String, required: true },
    details: { type: String, required: true },
    createdAt: { type: String, required: true, index: true },
  },
  { timestamps: false }
);

const UserSessionSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    userName: { type: String, default: '' },
    userEmail: { type: String, default: '' },
    userRole: { type: String, required: true },
    companyName: { type: String, default: '' },
    tokenId: { type: String, required: true, unique: true, index: true },
    status: {
      type: String,
      enum: ['active', 'expired', 'logged_out'],
      default: 'active',
      index: true,
    },
    createdAt: { type: String, required: true },
    lastActiveAt: { type: String, required: true, index: true },
    expiresAt: { type: String, required: true },
    loggedOutAt: { type: String, default: '' },
  },
  { timestamps: false }
);

const SiteConfigSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    banners: { type: [Schema.Types.Mixed], default: [] },
    featuredListingIds: { type: [String], default: [] },
    featuredCategorySlugs: { type: [String], default: [] },
    siteTitle: { type: String, default: 'GLOBAL E-MARKETPLACE' },
    siteTagline: {
      type: String,
      default: 'Industrial B2B Marketplace for Machinery, Raw Materials, Scrap & Global Trade',
    },
    aboutContent: { type: String, default: '' },
    marketplacePolicy: { type: String, default: '' },
    logoText: { type: String, default: 'GLOBAL E-MARKETPLACE' },
    idleTimeoutMinutes: { type: Number, default: 45 },
    financialModulesEnabled: { type: Boolean, default: false },
    externalAuctionUrl: { type: String, default: 'https://www.globaleauctions.in' },
    brandTaglines: { type: Schema.Types.Mixed, default: undefined },
    visionTitle: { type: String, default: undefined },
    visionStatement: { type: String, default: undefined },
    missionTitle: { type: String, default: undefined },
    missionPoints: { type: [String], default: undefined },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false }
);

const CategorySchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    primaryGroup: { type: String, default: 'Other Industrial Products' },
    shortDesc: { type: String, default: '' },
    hsnChapter: { type: String, default: '7204 / 8479' },
    lotCount: { type: Number, default: 0 },
    motif: { type: String, default: 'machinery' },
    listingType: {
      type: String,
      enum: ['scrap', 'machinery', 'equipment', 'surplus'],
      default: 'machinery',
    },
    imageUrl: { type: String, default: '' },
    featuredSubcategories: { type: [String], default: [] },
  },
  { timestamps: false }
);

const ListingReportSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    listingId: { type: String, required: true, index: true },
    listingCode: { type: String, required: true },
    listingTitle: { type: String, required: true },
    sellerId: { type: String, required: true },
    sellerCompany: { type: String, required: true },
    reporterId: { type: String, default: '' },
    reporterName: { type: String, required: true },
    reporterEmail: { type: String, required: true },
    reason: { type: String, required: true },
    details: { type: String, default: '' },
    status: {
      type: String,
      enum: ['open', 'reviewed', 'dismissed', 'action_taken'],
      default: 'open',
      index: true,
    },
    adminNotes: { type: String, default: '' },
    createdAt: { type: String, required: true },
    reviewedAt: { type: String, default: '' },
  },
  { timestamps: false }
);

const NotificationSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    recipientUserId: { type: String, default: '', index: true },
    recipientRoles: { type: [String], default: [] },
    broadcast: { type: Boolean, default: false, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    timestamp: { type: String, required: true, index: true },
    read: { type: Boolean, default: false },
    readBy: { type: [String], default: [] },
    type: { type: String, default: 'system', index: true },
    targetRoute: { type: String, default: '' },
    auctionId: { type: String, default: '' },
    auctionCode: { type: String, default: '' },
    listingId: { type: String, default: '' },
    catalogueId: { type: String, default: '' },
    categorySlug: { type: String, default: '' },
    targetPrice: { type: Number, default: 0 },
    newBidAmount: { type: Number, default: 0 },
    previousBidAmount: { type: Number, default: 0 },
    entityType: { type: String, default: '' },
    entityId: { type: String, default: '' },
  },
  { timestamps: false }
);

const SellerPayoutSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    payoutCode: { type: String, required: true, unique: true },
    sellerId: { type: String, required: true, index: true },
    sellerCompany: { type: String, required: true },
    amountINR: { type: Number, required: true, min: 1 },
    bankName: { type: String, required: true },
    accountNumberMasked: { type: String, required: true },
    ifscCode: { type: String, required: true },
    status: {
      type: String,
      enum: ['requested', 'processing', 'settled', 'rejected'],
      default: 'requested',
      index: true,
    },
    utrReference: { type: String, default: '' },
    notes: { type: String, default: '' },
    requestedAt: { type: String, required: true },
    settledAt: { type: String, default: '' },
  },
  { timestamps: false }
);

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const ListingModel = mongoose.models.Listing || mongoose.model('Listing', ListingSchema);
export const InquiryModel = mongoose.models.Inquiry || mongoose.model('Inquiry', InquirySchema);
export const AuctionLotModel =
  mongoose.models.AuctionLot || mongoose.model('AuctionLot', AuctionLotSchema);
export const PlatformConfigModel =
  mongoose.models.PlatformConfig || mongoose.model('PlatformConfig', PlatformConfigSchema);
export const ContactConfigModel =
  mongoose.models.ContactConfig || mongoose.model('ContactConfig', ContactConfigSchema);
export const BusinessInquiryModel =
  mongoose.models.BusinessInquiry ||
  mongoose.model('BusinessInquiry', BusinessInquirySchema);
export const CatalogueImportModel =
  mongoose.models.CatalogueImport ||
  mongoose.model('CatalogueImport', CatalogueImportSchema);
export const AuctionLeadModel =
  mongoose.models.AuctionLead || mongoose.model('AuctionLead', AuctionLeadSchema);
export const LogisticsRequestModel =
  mongoose.models.LogisticsRequest ||
  mongoose.model('LogisticsRequest', LogisticsRequestSchema);
export const VerificationRequestModel =
  mongoose.models.VerificationRequest ||
  mongoose.model('VerificationRequest', VerificationRequestSchema);
export const QuotationModel =
  mongoose.models.Quotation || mongoose.model('Quotation', QuotationSchema);
export const PurchaseRequirementModel =
  mongoose.models.PurchaseRequirement ||
  mongoose.model('PurchaseRequirement', PurchaseRequirementSchema);
export const SubscriptionPlanModel =
  mongoose.models.SubscriptionPlan ||
  mongoose.model('SubscriptionPlan', SubscriptionPlanSchema);
export const PaymentConfigModel =
  mongoose.models.PaymentConfig ||
  mongoose.model('PaymentConfig', PaymentConfigSchema);
export const PlanRequestModel =
  mongoose.models.PlanRequest || mongoose.model('PlanRequest', PlanRequestSchema);
export const ListingOrderModel =
  mongoose.models.ListingOrder || mongoose.model('ListingOrder', ListingOrderSchema);
export const AdCampaignModel =
  mongoose.models.AdCampaign || mongoose.model('AdCampaign', AdCampaignSchema);
export const RevenueTransactionModel =
  mongoose.models.RevenueTransaction ||
  mongoose.model('RevenueTransaction', RevenueTransactionSchema);
export const EmdRecordModel =
  mongoose.models.EmdRecord || mongoose.model('EmdRecord', EmdRecordSchema);
export const ActivityLogModel =
  mongoose.models.ActivityLog || mongoose.model('ActivityLog', ActivityLogSchema);
export const CategoryModel =
  mongoose.models.Category || mongoose.model('Category', CategorySchema);
export const ListingReportModel =
  mongoose.models.ListingReport || mongoose.model('ListingReport', ListingReportSchema);
export const NotificationModel =
  mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
export const SellerPayoutModel =
  mongoose.models.SellerPayout || mongoose.model('SellerPayout', SellerPayoutSchema);
export const UserSessionModel =
  mongoose.models.UserSession || mongoose.model('UserSession', UserSessionSchema);
export const SiteConfigModel =
  mongoose.models.SiteConfig || mongoose.model('SiteConfig', SiteConfigSchema);
