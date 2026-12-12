import crypto from 'crypto';
import express from 'express';
import { ENV } from '../config/env.ts';
import {
  type AuthenticatedRequest,
  isStaffRole,
  optionalAuth,
  requireAuth,
  requireFinancialEnabled,
  requirePermission,
} from '../middleware/auth.ts';
import { sanitizeUser, store, type StoredUser } from '../db/store.ts';
import type {
  AdCampaign,
  AdPlacement,
  EntitlementSummary,
  ListingOrder,
  ListingOrderStatus,
  ListingOrderType,
  PlanCategory,
  RevenueTransaction,
  RevenueType,
  SellerEarningsSummary,
  SellerPayoutRequest,
  SubscriptionPlan,
} from '../../src/types/index.ts';

export const monetizationRouter = express.Router();

const PLAN_CATEGORIES = new Set<PlanCategory>([
  'seller_membership',
  'buyer_membership',
  'business_membership',
  'listing_package',
  'bulk_package',
  'promotion',
  'advertising',
  'enterprise',
  'procurement',
]);

const REVENUE_TYPES = new Set<RevenueType>([
  'seller_subscription',
  'buyer_membership',
  'featured_listing',
  'advertisement',
  'listing_package',
  'enterprise_package',
  'transaction_fee',
  'auction_service',
]);

const AD_PLACEMENTS = new Set<AdPlacement>([
  'homepage_banner',
  'category_sponsored',
  'featured_company_profile',
  'procurement_spotlight',
]);

const ORDER_TYPES = new Set<ListingOrderType>([
  'buy_now',
  'negotiated',
  'bulk_order',
  'quote_accepted',
]);

function addDaysIso(days: number, fromDate = new Date()): string {
  const safeDays = Math.max(1, Math.round(days || 30));
  return new Date(fromDate.getTime() + safeDays * 86400 * 1000).toISOString();
}

function gstBreakdown(baseINR: number, applyGst = true) {
  const base = Math.max(0, Math.round(baseINR));
  const gst = applyGst ? Math.round(base * 0.18) : 0;
  return { baseAmountINR: base, gstAmountINR: gst, totalAmountINR: base + gst };
}

export async function computeUserEntitlements(user: StoredUser): Promise<EntitlementSummary> {
  const [settings, plans, listings] = await Promise.all([
    store.getSettings(),
    store.listPlans(),
    store.listListings(),
  ]);
  const plan = plans.find((p) => p.id === user.subscriptionPlanId);
  const freeListingLimit = settings.freeLaunchPhase
    ? 9999
    : Math.max(1, settings.freeListingLimit ?? 10);
  const planListingLimit = plan?.maxActiveListings ?? 0;
  const extraListingCredits = Math.max(0, user.extraListingCredits || 0);
  const totalAllowedListings = settings.freeLaunchPhase
    ? 9999
    : Math.max(freeListingLimit, planListingLimit) + extraListingCredits;
  const activeListingsCount = listings.filter(
    (l) => l.sellerId === user.id && l.status === 'active'
  ).length;
  const remainingListings = Math.max(0, totalAllowedListings - activeListingsCount);

  return {
    activeListingsCount,
    freeListingLimit,
    planListingLimit,
    extraListingCredits,
    totalAllowedListings,
    remainingListings,
    subscriptionPlanId: user.subscriptionPlanId || 'plan-free',
    subscriptionPlanName: settings.freeLaunchPhase
      ? 'Free Launch Access (100% Free)'
      : user.subscriptionPlanName || 'Free Seller Account',
    membershipExpiresAt: user.membershipExpiresAt,
    membershipAutoRenew: Boolean(user.membershipAutoRenew),
    isPriorityBuyer: Boolean(user.isPriorityBuyer || plan?.priorityInquiryAccess),
    isFeaturedProfile: Boolean(user.isFeaturedProfile),
  };
}

export async function applyVerifiedRevenueActivation(tx: RevenueTransaction): Promise<void> {
  const settings = await store.getSettings();
  const plans = await store.listPlans();
  const user = tx.userId ? await store.findUserById(tx.userId) : null;

  if (
    tx.revenueType === 'seller_subscription' ||
    tx.revenueType === 'buyer_membership' ||
    tx.revenueType === 'enterprise_package'
  ) {
    const plan = plans.find((p) => p.id === tx.referenceEntityId);
    const expiresAt = tx.expiresAt || addDaysIso(plan?.durationDays || 30);
    if (user) {
      const updates: Partial<StoredUser> = {
        subscriptionPlanId: plan?.id || user.subscriptionPlanId,
        subscriptionPlanName: plan?.name || tx.description,
        membershipExpiresAt: expiresAt,
        membershipAutoRenew: Boolean(tx.autoRenew),
      };
      if (plan?.priorityInquiryAccess || tx.revenueType === 'buyer_membership') {
        updates.isPriorityBuyer = true;
      }
      if (
        plan?.planCategory === 'business_membership' ||
        plan?.planCategory === 'enterprise' ||
        plan?.code === 'FEATURED_PROFILE'
      ) {
        updates.isFeaturedProfile = true;
      }
      if (plan?.verifiedBadgeIncluded) {
        updates.status = 'verified';
        updates.verificationStatus = 'approved';
        await store.syncSellerVerifiedOnListings(user.id, true);
      }
      await store.updateUser(user.id, updates);
    }

    const reqs = await store.listPlanRequests();
    const matchedReq =
      reqs.find((r) => r.revenueTransactionId === tx.id) ||
      reqs.find(
        (r) =>
          r.userId === tx.userId &&
          r.planId === tx.referenceEntityId &&
          r.status === 'awaiting_payment'
      );
    if (matchedReq) {
      await store.updatePlanRequest(matchedReq.id, {
        status: 'active',
        expiresAt,
        autoRenew: Boolean(tx.autoRenew),
        revenueTransactionId: tx.id,
      });
    }
    return;
  }

  if (tx.revenueType === 'listing_package') {
    const plan = plans.find((p) => p.id === tx.referenceEntityId);
    const addCredits = plan?.extraListingCredits || 15;
    if (user) {
      await store.updateUser(user.id, {
        extraListingCredits: (user.extraListingCredits || 0) + addCredits,
      });
    }
    const reqs = await store.listPlanRequests();
    const matchedReq =
      reqs.find((r) => r.revenueTransactionId === tx.id) ||
      reqs.find(
        (r) =>
          r.userId === tx.userId &&
          r.planId === tx.referenceEntityId &&
          r.status === 'awaiting_payment'
      );
    if (matchedReq) {
      await store.updatePlanRequest(matchedReq.id, {
        status: 'active',
        revenueTransactionId: tx.id,
      });
    }
    return;
  }

  if (tx.revenueType === 'featured_listing' && tx.referenceEntityId) {
    const refUpper = tx.referenceCode.toUpperCase();
    const listing = await store.findListingById(tx.referenceEntityId);
    if (listing) {
      if (refUpper.includes('BOOST')) {
        await store.updateListing(listing.id, {
          boostedUntil: addDaysIso(settings.boostDurationDays || 7),
          promotionTier: 'boost',
        });
      } else if (refUpper.includes('SPONSORED')) {
        await store.updateListing(listing.id, {
          isSponsored: true,
          sponsoredUntil: addDaysIso(settings.featuredDurationDays || 30),
          promotionTier: 'sponsored',
        });
      } else if (refUpper.includes('HOMEPAGE')) {
        await store.updateListing(listing.id, {
          featured: true,
          isHomepagePromoted: true,
          featuredUntil: addDaysIso(settings.featuredDurationDays || 30),
          promotionTier: 'homepage',
        });
      } else {
        await store.updateListing(listing.id, {
          featured: true,
          featuredUntil: addDaysIso(settings.featuredDurationDays || 30),
          promotionTier: 'featured',
        });
      }
    }
    return;
  }

  if (tx.revenueType === 'advertisement' && tx.referenceEntityId) {
    const campaign = await store.findAdCampaignById(tx.referenceEntityId);
    if (campaign) {
      const now = new Date();
      await store.updateAdCampaign(campaign.id, {
        status: 'active',
        startDate: now.toISOString(),
        endDate: addDaysIso(campaign.durationDays || 30, now),
      });
      if (campaign.placement === 'featured_company_profile' && user) {
        await store.updateUser(user.id, { isFeaturedProfile: true });
      }
    }
    return;
  }

  if (tx.revenueType === 'transaction_fee' && tx.referenceEntityId) {
    const order = await store.findOrderById(tx.referenceEntityId);
    if (order) {
      const nextStatus: ListingOrderStatus =
        order.orderStatus === 'pending_payment' ||
        order.orderStatus === 'offer_accepted' ||
        order.orderStatus === 'negotiating'
          ? 'payment_verified'
          : order.orderStatus;
      await store.updateOrder(order.id, {
        paymentStatus: 'verified',
        orderStatus: nextStatus,
        paymentRef: tx.utrNumber || tx.gatewayPaymentId || tx.invoiceNo,
        trackingUpdates: [
          ...order.trackingUpdates,
          {
            stage: 'Payment Verified',
            note: `Invoice ${tx.invoiceNo} verified (${tx.paymentMethod}${tx.utrNumber ? ` / Ref: ${tx.utrNumber}` : ''}).`,
            updatedBy: 'GLOBAL E-AUCTION Settlement Desk',
            timestamp: new Date().toISOString(),
          },
        ],
      });
    }
    return;
  }

  if (tx.revenueType === 'auction_service' && tx.referenceEntityId) {
    await store.updateAuctionLead(tx.referenceEntityId, { status: 'Converted' });
  }
}

// ---------- ENTITLEMENTS ----------

monetizationRouter.get(
  '/monetization/my-entitlements',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const user = await store.findUserById(req.authUser.sub);
    if (!user) {
      res.status(404).json({ message: 'Account not found.' });
      return;
    }
    const entitlements = await computeUserEntitlements(user);
    res.json({ entitlements, user: sanitizeUser(user) });
  }
);

// ---------- ADMIN PLAN CRUD (CREATE / DELETE; UPDATE IS IN ENTERPRISE ROUTES TOO) ----------

monetizationRouter.post(
  '/admin/plans',
  requireAuth,
  requirePermission('manage_accounts'),
  async (req, res) => {
    const name = String(req.body?.name || '').trim();
    const code = String(req.body?.code || name.toUpperCase().replace(/[^A-Z0-9]+/g, '_')).trim();
    const tagline = String(req.body?.tagline || '').trim();
    const targetAudience = String(req.body?.targetAudience || 'Sellers & Businesses').trim();
    const priceMonthlyINR = Math.max(0, Math.round(Number(req.body?.priceMonthlyINR || 0)));
    const billingLabel = String(req.body?.billingLabel || 'Per month + 18% GST').trim();
    const durationDays = Math.max(1, Math.round(Number(req.body?.durationDays || 30)));
    const maxActiveListings = Math.max(0, Math.round(Number(req.body?.maxActiveListings || 10)));
    const featuredSlots = Math.max(0, Math.round(Number(req.body?.featuredSlots || 0)));
    const extraListingCredits = Math.max(
      0,
      Math.round(Number(req.body?.extraListingCredits || 0))
    );
    const rawCat = String(req.body?.planCategory || 'seller_membership') as PlanCategory;
    const planCategory = PLAN_CATEGORIES.has(rawCat) ? rawCat : 'seller_membership';
    const rawRev = String(req.body?.revenueType || 'seller_subscription') as RevenueType;
    const revenueType = REVENUE_TYPES.has(rawRev) ? rawRev : 'seller_subscription';

    if (name.length < 3 || !code) {
      res.status(400).json({ message: 'Plan name and code are required.' });
      return;
    }

    const features = Array.isArray(req.body?.features)
      ? req.body.features.map((f: unknown) => String(f).trim()).filter(Boolean).slice(0, 12)
      : [];

    const plan: SubscriptionPlan = {
      id: `plan-${Date.now()}`,
      code: code.slice(0, 40),
      name: name.slice(0, 90),
      tagline: tagline.slice(0, 180) || `${name} industrial membership package`,
      targetAudience: targetAudience.slice(0, 100),
      planCategory,
      revenueType,
      priceMonthlyINR,
      billingLabel: billingLabel.slice(0, 80),
      durationDays,
      features,
      maxActiveListings,
      featuredSlots,
      extraListingCredits,
      priorityInquiryAccess: Boolean(req.body?.priorityInquiryAccess),
      verifiedBadgeIncluded: Boolean(req.body?.verifiedBadgeIncluded),
      isActive: req.body?.isActive !== false,
      isPopular: Boolean(req.body?.isPopular),
    };

    await store.createPlan(plan);
    res.status(201).json({ plan });
  }
);

monetizationRouter.delete(
  '/admin/plans/:id',
  requireAuth,
  requirePermission('manage_accounts'),
  async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (id === 'plan-free') {
      res.status(400).json({ message: 'The baseline Free plan cannot be deleted.' });
      return;
    }
    const deleted = await store.deletePlan(id);
    if (!deleted) {
      res.status(404).json({ message: 'Plan not found.' });
      return;
    }
    res.json({ ok: true });
  }
);

// ---------- LISTING PROMOTIONS (BOOST / FEATURED / SPONSORED / HOMEPAGE) ----------

monetizationRouter.post(
  '/promotions/listing',
  requireAuth,
  requireFinancialEnabled,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const [user, settings] = await Promise.all([
      store.findUserById(req.authUser.sub),
      store.getSettings(),
    ]);
    if (!user) {
      res.status(404).json({ message: 'Account not found.' });
      return;
    }
    const listingId = String(req.body?.listingId || '').trim();
    const tier = String(req.body?.tier || 'boost') as
      | 'boost'
      | 'featured'
      | 'sponsored'
      | 'homepage';
    if (!['boost', 'featured', 'sponsored', 'homepage'].includes(tier)) {
      res.status(400).json({ message: 'Invalid promotion tier selected.' });
      return;
    }
    const listing = await store.findListingById(listingId);
    if (!listing) {
      res.status(404).json({ message: 'Listing not found.' });
      return;
    }
    if (listing.sellerId !== user.id && !isStaffRole(user.role)) {
      res.status(403).json({ message: 'You can only promote your own product listings.' });
      return;
    }

    const basePrice =
      tier === 'boost'
        ? settings.boostToTopPriceINR ?? 499
        : tier === 'featured'
        ? settings.featuredListingPriceINR ?? 1499
        : tier === 'sponsored'
        ? settings.sponsoredSearchPriceINR ?? 3499
        : settings.adBannerPriceINR ?? 7999;

    const durationDays =
      tier === 'boost'
        ? settings.boostDurationDays ?? 7
        : settings.featuredDurationDays ?? 30;

    const amounts = gstBreakdown(basePrice, true);
    const existingCount = (await store.listRevenueTransactions()).length;
    const tx: RevenueTransaction = {
      id: `rev-${Date.now()}`,
      invoiceNo: `GEA-INV-${new Date().getFullYear()}-${String(101 + existingCount).padStart(4, '0')}`,
      userId: user.id,
      customerCompany: user.companyName,
      customerEmail: user.email,
      revenueType: 'featured_listing',
      referenceCode: `PROMO-${tier.toUpperCase()}-${listing.listingCode}`,
      referenceEntityId: listing.id,
      description: `${
        tier === 'boost'
          ? 'Boost to Top'
          : tier === 'featured'
          ? 'Featured Listing Slot'
          : tier === 'sponsored'
          ? 'Sponsored Search Result'
          : 'Homepage Showcase Listing'
      } (${durationDays} days) — ${listing.title}`,
      ...amounts,
      paymentMethod: req.body?.paymentMethod === 'UPI' ? 'UPI' : 'NEFT_RTGS',
      utrNumber: typeof req.body?.utrNumber === 'string' ? req.body.utrNumber.trim().slice(0, 60) : '',
      paymentStatus: 'pending',
      expiresAt: addDaysIso(durationDays),
      autoRenew: Boolean(req.body?.autoRenew),
      createdAt: new Date().toISOString(),
    };

    await store.createRevenueTransaction(tx);
    res.status(201).json({ transaction: tx });
  }
);

// ---------- ADVERTISING CAMPAIGNS ----------

monetizationRouter.get('/ad-campaigns/active', async (_req, res) => {
  const now = Date.now();
  const all = await store.listAdCampaigns();
  const active = all.filter(
    (c) => c.status === 'active' && new Date(c.endDate).getTime() >= now
  );
  res.json({ campaigns: active });
});

monetizationRouter.get(
  '/ad-campaigns/mine',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const all = await store.listAdCampaigns();
    const campaigns = isStaffRole(req.authUser.role)
      ? all
      : all.filter((c) => c.userId === req.authUser?.sub);
    res.json({ campaigns });
  }
);

monetizationRouter.post(
  '/ad-campaigns',
  requireAuth,
  requireFinancialEnabled,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const [user, settings] = await Promise.all([
      store.findUserById(req.authUser.sub),
      store.getSettings(),
    ]);
    if (!user) {
      res.status(404).json({ message: 'Account not found.' });
      return;
    }
    const placement = String(req.body?.placement || 'homepage_banner') as AdPlacement;
    if (!AD_PLACEMENTS.has(placement)) {
      res.status(400).json({ message: 'Invalid advertising placement.' });
      return;
    }
    const headline = String(req.body?.headline || '').trim();
    const subheadline = String(req.body?.subheadline || '').trim();
    const categorySlug = String(req.body?.categorySlug || '').trim().toLowerCase();
    const targetUrl = String(req.body?.targetUrl || `/seller/${user.id}`).trim();
    const durationDays = Math.max(7, Math.min(365, Math.round(Number(req.body?.durationDays || 30))));

    if (headline.length < 6) {
      res.status(400).json({ message: 'Campaign headline must be at least 6 characters.' });
      return;
    }

    const baseBudget =
      placement === 'homepage_banner'
        ? settings.adBannerPriceINR ?? 7999
        : placement === 'category_sponsored'
        ? Math.round((settings.adBannerPriceINR ?? 7999) * 0.75)
        : placement === 'featured_company_profile'
        ? 4999
        : 6999;
    const scaledBudget = Math.round((baseBudget * durationDays) / 30);

    const existingCampaigns = (await store.listAdCampaigns()).length;
    const now = new Date();
    const campaign: AdCampaign = {
      id: `ad-${Date.now()}`,
      campaignCode: `GEA-AD-${101 + existingCampaigns}`,
      userId: user.id,
      companyName: user.companyName,
      placement,
      categorySlug: categorySlug || undefined,
      headline: headline.slice(0, 140),
      subheadline: subheadline.slice(0, 220),
      targetUrl: targetUrl.startsWith('/') ? targetUrl : `/seller/${user.id}`,
      budgetINR: scaledBudget,
      durationDays,
      startDate: now.toISOString(),
      endDate: addDaysIso(durationDays, now),
      status: 'pending_payment',
      impressions: 0,
      clicks: 0,
      createdAt: now.toISOString(),
    };

    const existingRev = (await store.listRevenueTransactions()).length;
    const tx: RevenueTransaction = {
      id: `rev-${Date.now()}`,
      invoiceNo: `GEA-INV-${now.getFullYear()}-${String(101 + existingRev).padStart(4, '0')}`,
      userId: user.id,
      customerCompany: user.companyName,
      customerEmail: user.email,
      revenueType: 'advertisement',
      referenceCode: campaign.campaignCode,
      referenceEntityId: campaign.id,
      description: `Industrial Ad Campaign (${placement.replace(/_/g, ' ')}) — ${durationDays} days`,
      ...gstBreakdown(scaledBudget, true),
      paymentMethod: 'NEFT_RTGS',
      paymentStatus: 'pending',
      expiresAt: campaign.endDate,
      autoRenew: Boolean(req.body?.autoRenew),
      createdAt: now.toISOString(),
    };

    await Promise.all([store.createAdCampaign(campaign), store.createRevenueTransaction(tx)]);
    res.status(201).json({ campaign, transaction: tx });
  }
);

monetizationRouter.post('/ad-campaigns/:id/track', async (req, res) => {
  const id = String(req.params.id || '').trim();
  const event = String(req.body?.event || 'click');
  const campaign = await store.findAdCampaignById(id);
  if (!campaign) {
    res.status(404).json({ message: 'Ad campaign not found.' });
    return;
  }
  const updates =
    event === 'impression'
      ? { impressions: (campaign.impressions || 0) + 1 }
      : { clicks: (campaign.clicks || 0) + 1 };
  const updated = await store.updateAdCampaign(id, updates);
  res.json({ campaign: updated });
});

monetizationRouter.get(
  '/admin/ad-campaigns',
  requireAuth,
  requirePermission('manage_content', 'manage_accounts', 'view_reports'),
  async (_req, res) => {
    const campaigns = await store.listAdCampaigns();
    res.json({ campaigns });
  }
);

monetizationRouter.patch(
  '/admin/ad-campaigns/:id',
  requireAuth,
  requirePermission('manage_content', 'manage_accounts'),
  async (req, res) => {
    const id = String(req.params.id || '').trim();
    const status = String(req.body?.status || '') as AdCampaign['status'];
    if (!['pending_payment', 'active', 'expired', 'paused'].includes(status)) {
      res.status(400).json({ message: 'Invalid ad campaign status.' });
      return;
    }
    const updated = await store.updateAdCampaign(id, { status });
    if (!updated) {
      res.status(404).json({ message: 'Ad campaign not found.' });
      return;
    }
    res.json({ campaign: updated });
  }
);

// ---------- INDUSTRIAL ORDERS (BUY NOW / NEGOTIATE PRICE / BULK ORDER / TRACKING) ----------

function computeOrderTotals(
  unitPriceINR: number,
  quantity: number,
  gstApplicable: boolean,
  platformFeePercent: number
) {
  const cleanUnit = Math.max(1, Math.round(unitPriceINR));
  const cleanQty = Math.max(1, Number(quantity) || 1);
  const subtotalINR = Math.round(cleanUnit * cleanQty);
  const gstPercent = gstApplicable ? 18 : 0;
  const gstAmountINR = Math.round((subtotalINR * gstPercent) / 100);
  const platformFeeINR = Math.round((subtotalINR * platformFeePercent) / 100);
  const grandTotalINR = subtotalINR + gstAmountINR + platformFeeINR;
  return {
    agreedUnitPriceINR: cleanUnit,
    quantity: cleanQty,
    subtotalINR,
    gstPercent,
    gstAmountINR,
    platformFeePercent,
    platformFeeINR,
    grandTotalINR,
  };
}

monetizationRouter.get('/orders/mine', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const all = await store.listOrders();
  const orders = isStaffRole(req.authUser.role)
    ? all
    : all.filter(
        (o) => o.buyerId === req.authUser?.sub || o.sellerId === req.authUser?.sub
      );
  res.json({ orders });
});

monetizationRouter.post(
  '/orders',
  requireAuth,
  requireFinancialEnabled,
  async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const [buyer, settings] = await Promise.all([
    store.findUserById(req.authUser.sub),
    store.getSettings(),
  ]);
  if (!buyer) {
    res.status(404).json({ message: 'Account not found.' });
    return;
  }
  if (buyer.role !== 'buyer' && buyer.role !== 'both') {
    res.status(403).json({
      message: isStaffRole(buyer.role)
        ? 'Admin and departmental staff accounts cannot place marketplace orders.'
        : 'Seller-only accounts cannot place purchase orders. Use a Buyer or Buyer + Seller account.',
    });
    return;
  }

  const listingId = String(req.body?.listingId || '').trim();
  const listing = await store.findListingById(listingId);
  if (!listing) {
    res.status(404).json({ message: 'Listing not found.' });
    return;
  }
  if (listing.status !== 'active') {
    res.status(400).json({ message: 'This listing is currently unavailable for orders.' });
    return;
  }
  if (listing.sellerId === buyer.id) {
    res.status(400).json({ message: 'You cannot place a purchase order on your own listing.' });
    return;
  }

  const rawType = String(req.body?.orderType || 'buy_now') as ListingOrderType;
  const orderType = ORDER_TYPES.has(rawType) ? rawType : 'buy_now';
  const quantity = Math.max(1, Number(req.body?.quantity || 1));
  const deliveryAddress = String(
    req.body?.deliveryAddress || `${buyer.companyName}, ${buyer.city}, ${buyer.state}`
  ).trim();
  const note = String(req.body?.note || '').trim().slice(0, 600);

  if (deliveryAddress.length < 5) {
    res.status(400).json({ message: 'Please provide a valid delivery or pickup address.' });
    return;
  }

  const requestedOffer = Number(req.body?.offerUnitPriceINR || 0);
  const unitPrice =
    orderType === 'buy_now'
      ? listing.price
      : requestedOffer > 0
      ? requestedOffer
      : listing.price;

  const platformFeePercent =
    settings.freeLaunchPhase || !settings.commissionsEnabled
      ? 0
      : (settings.transactionFeePercent ?? 1.5);
  const totals = computeOrderTotals(
    unitPrice,
    quantity,
    listing.gstApplicable !== false,
    platformFeePercent
  );

  const isNegotiating = orderType === 'negotiated' || orderType === 'bulk_order';
  const existingCount = (await store.listOrders()).length;
  const now = new Date().toISOString();

  const order: ListingOrder = {
    id: `ord-${Date.now()}`,
    orderCode: `GEA-ORD-${501 + existingCount}`,
    listingId: listing.id,
    listingCode: listing.listingCode,
    listingTitle: listing.title,
    buyerId: buyer.id,
    buyerName: buyer.name,
    buyerCompany: buyer.companyName,
    buyerEmail: buyer.email,
    buyerPhone: buyer.phone,
    sellerId: listing.sellerId,
    sellerName: listing.sellerName,
    sellerCompany: listing.sellerCompany,
    orderType,
    quantity: totals.quantity,
    unit: listing.priceUnit?.includes('MT') ? 'MT' : listing.unit || 'Unit',
    askingUnitPriceINR: listing.price,
    agreedUnitPriceINR: totals.agreedUnitPriceINR,
    subtotalINR: totals.subtotalINR,
    gstPercent: totals.gstPercent,
    gstAmountINR: totals.gstAmountINR,
    platformFeePercent: totals.platformFeePercent,
    platformFeeINR: totals.platformFeeINR,
    grandTotalINR: totals.grandTotalINR,
    negotiationHistory: [
      {
        actor: 'buyer',
        actorName: buyer.companyName,
        priceINR: totals.agreedUnitPriceINR,
        quantity: totals.quantity,
        note:
          note ||
          (orderType === 'buy_now'
            ? 'Instant Buy Now purchase order initiated.'
            : orderType === 'bulk_order'
            ? 'Bulk B2B industrial purchase order request submitted.'
            : 'Price negotiation counter-offer submitted.'),
        timestamp: now,
      },
    ],
    orderStatus: isNegotiating ? 'negotiating' : 'pending_payment',
    paymentStatus: 'unpaid',
    deliveryAddress: deliveryAddress.slice(0, 260),
    inspectionRequested: Boolean(req.body?.inspectionRequested),
    trackingUpdates: [
      {
        stage: isNegotiating ? 'Offer Submitted' : 'Order Created (Awaiting Payment)',
        note: isNegotiating
          ? `${buyer.companyName} proposed ₹${totals.agreedUnitPriceINR.toLocaleString('en-IN')} × ${totals.quantity}.`
          : `Buy Now order ${`GEA-ORD-${501 + existingCount}`} confirmed at asking price.`,
        updatedBy: buyer.companyName,
        timestamp: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  await store.createOrder(order);
  await store.createNotification({
    recipientUserId: listing.sellerId,
    title: `New Sale Order: ${order.orderCode}`,
    message: `${buyer.companyName} initiated ${order.orderType.replace(/_/g, ' ')} for "${listing.title}" (₹${order.grandTotalINR.toLocaleString('en-IN')}).`,
    type: 'inquiry',
    targetRoute: '/dashboard/seller?tab=orders',
    listingId: listing.id,
    entityType: 'order',
    entityId: order.id,
  });
  res.status(201).json({ order });
});

monetizationRouter.patch(
  '/orders/:id/negotiate',
  requireAuth,
  requireFinancialEnabled,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const order = await store.findOrderById(id);
    if (!order) {
      res.status(404).json({ message: 'Order not found.' });
      return;
    }

    const isBuyer = order.buyerId === req.authUser.sub;
    const isSeller = order.sellerId === req.authUser.sub;
    const isAdmin = isStaffRole(req.authUser.role);
    if (!isBuyer && !isSeller && !isAdmin) {
      res.status(403).json({ message: 'Access denied for this order.' });
      return;
    }

    if (order.paymentStatus === 'verified' || order.orderStatus === 'cancelled') {
      res.status(400).json({ message: 'Order price cannot be modified at this stage.' });
      return;
    }

    const action = String(req.body?.action || 'counter') as 'counter' | 'accept' | 'reject';
    const user = await store.findUserById(req.authUser.sub);
    const actorRole: 'buyer' | 'seller' | 'system' = isSeller
      ? 'seller'
      : isBuyer
      ? 'buyer'
      : 'system';
    const actorName = user?.companyName || user?.name || req.authUser.email;
    const now = new Date().toISOString();

    if (action === 'reject') {
      const updated = await store.updateOrder(id, {
        orderStatus: 'cancelled',
        negotiationHistory: [
          ...order.negotiationHistory,
          {
            actor: actorRole,
            actorName,
            priceINR: order.agreedUnitPriceINR,
            quantity: order.quantity,
            note: String(req.body?.note || 'Offer declined and order cancelled.').slice(0, 400),
            timestamp: now,
          },
        ],
        trackingUpdates: [
          ...order.trackingUpdates,
          {
            stage: 'Order Cancelled',
            note: `Declined by ${actorName}.`,
            updatedBy: actorName,
            timestamp: now,
          },
        ],
      });
      res.json({ order: updated });
      return;
    }

    const nextUnitPrice =
      typeof req.body?.priceINR === 'number' && req.body.priceINR > 0
        ? Math.round(req.body.priceINR)
        : order.agreedUnitPriceINR;
    const nextQty =
      typeof req.body?.quantity === 'number' && req.body.quantity >= 1
        ? Number(req.body.quantity)
        : order.quantity;
    const totals = computeOrderTotals(
      nextUnitPrice,
      nextQty,
      order.gstPercent > 0,
      order.platformFeePercent
    );

    const nextStatus: ListingOrderStatus =
      action === 'accept' ? 'pending_payment' : 'negotiating';
    const noteText = String(
      req.body?.note ||
        (action === 'accept'
          ? `Terms accepted at ₹${totals.agreedUnitPriceINR.toLocaleString('en-IN')}. Ready for payment verification.`
          : `Counter-offer at ₹${totals.agreedUnitPriceINR.toLocaleString('en-IN')} × ${totals.quantity}.`)
    ).slice(0, 400);

    const updated = await store.updateOrder(id, {
      ...totals,
      orderStatus: nextStatus,
      negotiationHistory: [
        ...order.negotiationHistory,
        {
          actor: actorRole,
          actorName,
          priceINR: totals.agreedUnitPriceINR,
          quantity: totals.quantity,
          note: noteText,
          timestamp: now,
        },
      ],
      trackingUpdates: [
        ...order.trackingUpdates,
        {
          stage: action === 'accept' ? 'Offer Accepted — Awaiting Payment' : 'Counter-Offer Logged',
          note: noteText,
          updatedBy: actorName,
          timestamp: now,
        },
      ],
    });

    res.json({ order: updated });
  }
);

monetizationRouter.patch(
  '/orders/:id/status',
  requireAuth,
  requireFinancialEnabled,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const order = await store.findOrderById(id);
    if (!order) {
      res.status(404).json({ message: 'Order not found.' });
      return;
    }

    const isBuyer = order.buyerId === req.authUser.sub;
    const isSeller = order.sellerId === req.authUser.sub;
    const isAdmin = isStaffRole(req.authUser.role);
    if (!isBuyer && !isSeller && !isAdmin) {
      res.status(403).json({ message: 'Access denied for this order.' });
      return;
    }

    const nextStatus = String(req.body?.orderStatus || '') as ListingOrderStatus;
    const allowedStatuses = new Set<ListingOrderStatus>([
      'inspection_scheduled',
      'dispatched',
      'delivered',
      'completed',
      'cancelled',
    ]);
    if (!allowedStatuses.has(nextStatus)) {
      res.status(400).json({ message: 'Invalid order status update.' });
      return;
    }

    if ((nextStatus === 'dispatched') && !isSeller && !isAdmin) {
      res.status(403).json({ message: 'Only the seller or admin can mark an order dispatched.' });
      return;
    }

    if (
      (nextStatus === 'dispatched' || nextStatus === 'delivered' || nextStatus === 'completed') &&
      order.paymentStatus !== 'verified' &&
      !isAdmin
    ) {
      res.status(400).json({
        message: 'Payment must be verified before marking dispatch or completion.',
      });
      return;
    }

    const user = await store.findUserById(req.authUser.sub);
    const actorName = user?.companyName || user?.name || req.authUser.email;
    const note = String(
      req.body?.note || `Order moved to ${nextStatus.replace(/_/g, ' ')}.`
    ).slice(0, 400);

    const updates: Partial<ListingOrder> = {
      orderStatus: nextStatus,
      trackingUpdates: [
        ...order.trackingUpdates,
        {
          stage: nextStatus.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
          note,
          updatedBy: actorName,
          timestamp: new Date().toISOString(),
        },
      ],
    };
    if (nextStatus === 'inspection_scheduled') {
      updates.inspectionRequested = true;
    }
    if (typeof req.body?.logisticsRequestCode === 'string' && req.body.logisticsRequestCode.trim()) {
      updates.logisticsRequestCode = req.body.logisticsRequestCode.trim().slice(0, 40);
    }

    const updated = await store.updateOrder(id, updates);
    res.json({ order: updated });
  }
);

// ---------- CHECKOUT, RAZORPAY VERIFICATION, UTR SUBMISSION & MY INVOICES ----------

monetizationRouter.get('/payments/config', async (_req, res) => {
  const cfg = await store.getPaymentConfig();
  res.json({
    paymentConfig: {
      provider: cfg.provider,
      enabled: cfg.enabled,
      publicKeyOrMerchantId: cfg.publicKeyOrMerchantId,
      upiId: cfg.upiId,
      bankDetails: cfg.bankDetails,
      gstBillingNote: cfg.gstBillingNote,
      razorpayConfigured: Boolean(ENV.razorpayKeyId && ENV.razorpayKeySecret),
      razorpayKeyId: ENV.razorpayKeyId || '',
      updatedAt: cfg.updatedAt,
    },
  });
});

monetizationRouter.post(
  '/payments/checkout/init',
  requireAuth,
  requireFinancialEnabled,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const user = await store.findUserById(req.authUser.sub);
    if (!user) {
      res.status(404).json({ message: 'Account not found.' });
      return;
    }

    const targetType = String(req.body?.targetType || '').trim() as
      | 'plan'
      | 'order'
      | 'campaign'
      | 'transaction';
    const targetId = String(req.body?.targetId || '').trim();
    const paymentMethod =
      req.body?.paymentMethod === 'Razorpay'
        ? 'Razorpay'
        : req.body?.paymentMethod === 'UPI'
        ? 'UPI'
        : 'NEFT_RTGS';
    const autoRenew = Boolean(req.body?.autoRenew);

    let tx: RevenueTransaction | null = null;
    const now = new Date();
    const existingRevCount = (await store.listRevenueTransactions()).length;
    const nextInvoiceNo = `GEA-INV-${now.getFullYear()}-${String(101 + existingRevCount).padStart(
      4,
      '0'
    )}`;

    if (targetType === 'transaction') {
      const existingTx = await store.findRevenueTransactionById(targetId);
      if (!existingTx || (existingTx.userId !== user.id && !isStaffRole(user.role))) {
        res.status(404).json({ message: 'Invoice transaction not found.' });
        return;
      }
      tx = existingTx;
    } else if (targetType === 'plan') {
      const plans = await store.listPlans();
      const plan = plans.find((p) => p.id === targetId);
      if (!plan) {
        res.status(404).json({ message: 'Plan not found.' });
        return;
      }
      if (plan.priceMonthlyINR === 0) {
        res.status(400).json({ message: 'Free plans activate directly without payment.' });
        return;
      }
      const existingAll = await store.listRevenueTransactions();
      const pendingMatch = existingAll.find(
        (t) =>
          t.userId === user.id &&
          t.referenceEntityId === plan.id &&
          t.paymentStatus === 'pending'
      );
      if (pendingMatch) {
        tx = pendingMatch;
      } else {
        const expiresAt = addDaysIso(plan.durationDays || 30, now);
        tx = {
          id: `rev-${Date.now()}`,
          invoiceNo: nextInvoiceNo,
          userId: user.id,
          customerCompany: user.companyName,
          customerEmail: user.email,
          revenueType: plan.revenueType || 'seller_subscription',
          referenceCode: plan.code,
          referenceEntityId: plan.id,
          description: `${plan.name} (${plan.billingLabel})`,
          ...gstBreakdown(plan.priceMonthlyINR, true),
          paymentMethod,
          paymentStatus: 'pending',
          expiresAt,
          autoRenew,
          createdAt: now.toISOString(),
        };
        await store.createRevenueTransaction(tx);
        await store.createPlanRequest({
          id: `planreq-${Date.now()}`,
          userId: user.id,
          companyName: user.companyName,
          email: user.email,
          phone: user.phone,
          planId: plan.id,
          planName: plan.name,
          amountINR: plan.priceMonthlyINR,
          revenueTransactionId: tx.id,
          expiresAt,
          autoRenew,
          status: 'awaiting_payment',
          createdAt: now.toISOString(),
        });
      }
    } else if (targetType === 'order') {
      const order = await store.findOrderById(targetId);
      if (!order || (order.buyerId !== user.id && !isStaffRole(user.role))) {
        res.status(404).json({ message: 'Purchase order not found.' });
        return;
      }
      const existingAll = await store.listRevenueTransactions();
      const pendingMatch = existingAll.find(
        (t) =>
          t.referenceEntityId === order.id &&
          t.revenueType === 'transaction_fee' &&
          t.paymentStatus === 'pending'
      );
      if (pendingMatch) {
        tx = pendingMatch;
      } else {
        const feeBase = Math.max(100, order.platformFeeINR);
        tx = {
          id: `rev-${Date.now()}`,
          invoiceNo: nextInvoiceNo,
          userId: user.id,
          customerCompany: user.companyName,
          customerEmail: user.email,
          revenueType: 'transaction_fee',
          referenceCode: order.orderCode,
          referenceEntityId: order.id,
          description: `Industrial Order Settlement & Platform Service Fee (${order.orderCode} — ${order.listingTitle})`,
          baseAmountINR: order.subtotalINR + feeBase,
          gstAmountINR: order.gstAmountINR,
          totalAmountINR: order.grandTotalINR,
          paymentMethod,
          paymentStatus: 'pending',
          createdAt: now.toISOString(),
        };
        await store.createRevenueTransaction(tx);
      }
    } else if (targetType === 'campaign') {
      const campaign = await store.findAdCampaignById(targetId);
      if (!campaign || (campaign.userId !== user.id && !isStaffRole(user.role))) {
        res.status(404).json({ message: 'Advertising campaign not found.' });
        return;
      }
      const existingAll = await store.listRevenueTransactions();
      const pendingMatch = existingAll.find(
        (t) => t.referenceEntityId === campaign.id && t.revenueType === 'advertisement'
      );
      if (pendingMatch) {
        tx = pendingMatch;
      } else {
        tx = {
          id: `rev-${Date.now()}`,
          invoiceNo: nextInvoiceNo,
          userId: user.id,
          customerCompany: user.companyName,
          customerEmail: user.email,
          revenueType: 'advertisement',
          referenceCode: campaign.campaignCode,
          referenceEntityId: campaign.id,
          description: `Industrial Advertising Campaign — ${campaign.headline}`,
          ...gstBreakdown(campaign.budgetINR, true),
          paymentMethod,
          paymentStatus: 'pending',
          expiresAt: campaign.endDate,
          autoRenew,
          createdAt: now.toISOString(),
        };
        await store.createRevenueTransaction(tx);
      }
    } else {
      res.status(400).json({ message: 'Invalid checkout target type.' });
      return;
    }

    let razorpayOrder: { id: string; amount: number; currency: string; keyId: string } | null = null;
    if (paymentMethod === 'Razorpay' && ENV.razorpayKeyId && ENV.razorpayKeySecret && tx) {
      try {
        const auth = Buffer.from(`${ENV.razorpayKeyId}:${ENV.razorpayKeySecret}`).toString(
          'base64'
        );
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: tx.totalAmountINR * 100,
            currency: 'INR',
            receipt: tx.invoiceNo,
            notes: { transactionId: tx.id, company: user.companyName },
          }),
        });
        if (rzpRes.ok) {
          const data = (await rzpRes.json()) as { id: string; amount: number; currency: string };
          razorpayOrder = {
            id: data.id,
            amount: data.amount,
            currency: data.currency,
            keyId: ENV.razorpayKeyId,
          };
          tx = await store.updateRevenueTransaction(tx.id, {
            paymentMethod: 'Razorpay',
            gatewayOrderId: data.id,
          });
        }
      } catch {
        // Return invoice without crashing so customer can still pay via NEFT/RTGS/UPI Reference
      }
    }

    res.json({ transaction: tx, razorpayOrder });
  }
);

monetizationRouter.post(
  '/payments/razorpay/verify',
  requireAuth,
  requireFinancialEnabled,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    if (!ENV.razorpayKeySecret) {
      res.status(400).json({
        message: 'Razorpay secret key is not configured on the server. Use NEFT/RTGS UTR verification instead.',
      });
      return;
    }
    const transactionId = String(req.body?.transactionId || '').trim();
    const razorpayOrderId = String(req.body?.razorpay_order_id || '').trim();
    const razorpayPaymentId = String(req.body?.razorpay_payment_id || '').trim();
    const razorpaySignature = String(req.body?.razorpay_signature || '').trim();

    if (!transactionId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      res.status(400).json({ message: 'Incomplete Razorpay signature payload.' });
      return;
    }

    const tx = await store.findRevenueTransactionById(transactionId);
    if (!tx || (tx.userId !== req.authUser.sub && !isStaffRole(req.authUser.role))) {
      res.status(404).json({ message: 'Transaction record not found.' });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', ENV.razorpayKeySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (expectedSig !== razorpaySignature) {
      res.status(400).json({ message: 'Razorpay payment signature verification failed.' });
      return;
    }

    const alreadyVerified = tx.paymentStatus === 'verified';
    const updated = await store.updateRevenueTransaction(tx.id, {
      paymentMethod: 'Razorpay',
      gatewayOrderId: razorpayOrderId,
      gatewayPaymentId: razorpayPaymentId,
      paymentStatus: 'verified',
      verifiedAt: new Date().toISOString(),
    });
    if (updated && !alreadyVerified) {
      await applyVerifiedRevenueActivation(updated);
    }

    res.json({ transaction: updated });
  }
);

monetizationRouter.post(
  '/payments/submit-utr',
  requireAuth,
  requireFinancialEnabled,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const transactionId = String(req.body?.transactionId || '').trim();
    const utrNumber = String(req.body?.utrNumber || '').trim().toUpperCase();
    const paymentMethod = req.body?.paymentMethod === 'UPI' ? 'UPI' : 'NEFT_RTGS';
    const autoRenew = Boolean(req.body?.autoRenew);

    if (!transactionId || utrNumber.length < 6) {
      res.status(400).json({
        message: 'Valid Bank UTR / NEFT / UPI reference number (min 6 characters) is required.',
      });
      return;
    }

    const tx = await store.findRevenueTransactionById(transactionId);
    if (!tx || (tx.userId !== req.authUser.sub && !isStaffRole(req.authUser.role))) {
      res.status(404).json({ message: 'Invoice transaction not found.' });
      return;
    }

    const updated = await store.updateRevenueTransaction(tx.id, {
      paymentMethod,
      utrNumber: utrNumber.slice(0, 60),
      autoRenew,
    });

    if (tx.revenueType === 'transaction_fee' && tx.referenceEntityId) {
      const order = await store.findOrderById(tx.referenceEntityId);
      if (order) {
        await store.updateOrder(order.id, {
          paymentStatus: 'submitted_utr',
          paymentMethod,
          paymentRef: utrNumber.slice(0, 60),
          trackingUpdates: [
            ...order.trackingUpdates,
            {
              stage: 'UTR Reference Submitted',
              note: `${paymentMethod} Reference ${utrNumber} submitted for admin settlement verification.`,
              updatedBy: tx.customerCompany,
              timestamp: new Date().toISOString(),
            },
          ],
        });
      }
    }

    await store.createNotification({
      recipientRoles: ['admin', 'accounts_manager'],
      title: `UTR Payment Reference Submitted: ${tx.invoiceNo}`,
      message: `${tx.customerCompany} submitted ${paymentMethod} reference ${utrNumber} for ₹${tx.totalAmountINR.toLocaleString('en-IN')}.`,
      type: 'emd',
      targetRoute: '/dashboard/admin?tab=revenue',
      entityType: 'invoice',
      entityId: tx.id,
    });

    res.json({
      transaction: updated,
      message: 'Payment reference submitted. Accounts desk will verify UTR and activate services shortly.',
    });
  }
);

monetizationRouter.get('/my/invoices', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  const all = await store.listRevenueTransactions();
  const invoices = isStaffRole(req.authUser.role)
    ? all
    : all.filter((t) => t.userId === req.authUser?.sub);
  res.json({ invoices });
});

// ---------- ADMIN REVENUE ANALYTICS, PAYMENT VERIFICATION & AUCTION INVOICING ----------

monetizationRouter.get(
  '/admin/revenue',
  requireAuth,
  requirePermission('manage_accounts', 'verify_emd'),
  async (req, res) => {
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;
    const revenueType =
      typeof req.query.revenueType === 'string' ? req.query.revenueType : undefined;
    const customer = typeof req.query.customer === 'string' ? req.query.customer : undefined;

    const data = await store.computeRevenueSummary({
      startDate,
      endDate,
      revenueType,
      customer,
    });
    res.json(data);
  }
);

monetizationRouter.patch(
  '/admin/transactions/:id/verify',
  requireAuth,
  requireFinancialEnabled,
  requirePermission('manage_accounts', 'verify_emd'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const nextStatus = String(req.body?.status || '') as RevenueTransaction['paymentStatus'];
    if (!['verified', 'failed', 'refunded', 'pending'].includes(nextStatus)) {
      res.status(400).json({ message: 'Invalid transaction status.' });
      return;
    }

    const existing = await store.findRevenueTransactionById(id);
    if (!existing) {
      res.status(404).json({ message: 'Invoice transaction not found.' });
      return;
    }

    const wasVerified = existing.paymentStatus === 'verified';
    const utrNumber =
      typeof req.body?.utrNumber === 'string' && req.body.utrNumber.trim()
        ? req.body.utrNumber.trim().toUpperCase().slice(0, 60)
        : existing.utrNumber;

    const updated = await store.updateRevenueTransaction(id, {
      paymentStatus: nextStatus,
      utrNumber,
      verifiedAt: nextStatus === 'verified' ? new Date().toISOString() : existing.verifiedAt,
    });

    if (updated && nextStatus === 'verified' && !wasVerified) {
      await applyVerifiedRevenueActivation(updated);
    }

    if (updated && updated.userId) {
      await store.createNotification({
        recipientUserId: updated.userId,
        title: `Invoice ${updated.invoiceNo} Status: ${nextStatus.toUpperCase()}`,
        message: `${updated.description} (₹${updated.totalAmountINR.toLocaleString('en-IN')}) marked ${nextStatus}.`,
        type: 'emd',
        targetRoute: '/pricing',
        entityType: 'invoice',
        entityId: updated.id,
      });
    }

    await store.logActivity({
      actorId: req.authUser?.sub || 'staff',
      actorName: req.authUser?.email || 'Accounts Manager',
      actorRole: req.authUser?.role || 'accounts_manager',
      action: `INVOICE_${nextStatus.toUpperCase()}`,
      entityType: 'emd',
      entityId: existing.invoiceNo,
      details: `Marked invoice ${existing.invoiceNo} (${existing.customerCompany}) as ${nextStatus}.`,
    });

    res.json({ transaction: updated });
  }
);

monetizationRouter.post(
  '/admin/auction-service-invoice',
  requireAuth,
  requireFinancialEnabled,
  requirePermission('manage_accounts', 'verify_emd'),
  async (req, res) => {
    const leadId = String(req.body?.leadId || '').trim();
    const baseAmountINR = Math.max(0, Math.round(Number(req.body?.baseAmountINR || 0)));
    const description = String(req.body?.description || '').trim();
    const utrNumber = String(req.body?.utrNumber || '').trim().toUpperCase();
    const markVerified = Boolean(req.body?.markVerified);

    if (baseAmountINR <= 0) {
      res.status(400).json({ message: 'Invoice base amount must be greater than zero.' });
      return;
    }

    const leads = await store.listAuctionLeads();
    const lead = leadId ? leads.find((l) => l.id === leadId) : undefined;
    const customerCompany = String(
      req.body?.customerCompany || lead?.companyName || ''
    ).trim();
    const customerEmail = String(req.body?.customerEmail || lead?.email || '').trim().toLowerCase();

    if (!customerCompany) {
      res.status(400).json({ message: 'Customer company name or valid auction lead is required.' });
      return;
    }

    const existingCount = (await store.listRevenueTransactions()).length;
    const now = new Date();
    const tx: RevenueTransaction = {
      id: `rev-${Date.now()}`,
      invoiceNo: `GEA-INV-${now.getFullYear()}-${String(101 + existingCount).padStart(4, '0')}`,
      userId: lead?.userId || '',
      customerCompany: customerCompany.slice(0, 140),
      customerEmail: customerEmail.slice(0, 120),
      revenueType: 'auction_service',
      referenceCode: lead?.leadCode || String(req.body?.referenceCode || 'AUC-MANDATE').slice(0, 40),
      referenceEntityId: lead?.id,
      description:
        description.slice(0, 240) ||
        `Official E-Auction Mandate & Service Commission (${lead?.auctionTypeRequested || 'Industrial Auction'})`,
      ...gstBreakdown(baseAmountINR, true),
      paymentMethod: utrNumber ? 'NEFT_RTGS' : 'Manual Invoice',
      utrNumber: utrNumber.slice(0, 60),
      paymentStatus: markVerified ? 'verified' : 'pending',
      createdAt: now.toISOString(),
      verifiedAt: markVerified ? now.toISOString() : undefined,
    };

    await store.createRevenueTransaction(tx);
    if (markVerified) {
      await applyVerifiedRevenueActivation(tx);
    }

    res.status(201).json({ transaction: tx });
  }
);

// ---------- SELLER EARNINGS, SETTLEMENTS & PAYOUT REQUESTS ----------

async function buildSellerEarningsSummary(sellerId: string): Promise<SellerEarningsSummary> {
  const [allOrders, payouts] = await Promise.all([
    store.listOrders(),
    store.listSellerPayouts(sellerId),
  ]);
  const sellerOrders = allOrders.filter((o) => o.sellerId === sellerId);
  const verifiedOrders = sellerOrders.filter((o) => o.paymentStatus === 'verified');
  const pendingOrders = sellerOrders.filter(
    (o) => o.paymentStatus !== 'verified' && o.orderStatus !== 'cancelled'
  );

  const grossVerifiedSalesINR = verifiedOrders.reduce((acc, o) => acc + (o.subtotalINR || 0), 0);
  const gstCollectedINR = verifiedOrders.reduce((acc, o) => acc + (o.gstAmountINR || 0), 0);
  const platformFeesINR = verifiedOrders.reduce((acc, o) => acc + (o.platformFeeINR || 0), 0);
  const netVerifiedEarningsINR = Math.max(
    0,
    grossVerifiedSalesINR + gstCollectedINR - platformFeesINR
  );
  const pendingEscrowINR = pendingOrders.reduce((acc, o) => acc + (o.subtotalINR || 0), 0);

  const totalSettledPayoutsINR = payouts
    .filter((p) => p.status === 'settled')
    .reduce((acc, p) => acc + p.amountINR, 0);
  const inFlightPayoutsINR = payouts
    .filter((p) => p.status === 'requested' || p.status === 'processing')
    .reduce((acc, p) => acc + p.amountINR, 0);
  const availableBalanceINR = Math.max(
    0,
    netVerifiedEarningsINR - totalSettledPayoutsINR - inFlightPayoutsINR
  );

  return {
    grossVerifiedSalesINR,
    platformFeesINR,
    gstCollectedINR,
    netVerifiedEarningsINR,
    pendingEscrowINR,
    totalSettledPayoutsINR,
    inFlightPayoutsINR,
    availableBalanceINR,
    verifiedOrdersCount: verifiedOrders.length,
    pendingOrdersCount: pendingOrders.length,
    payouts,
    orders: sellerOrders,
  };
}

monetizationRouter.get(
  '/seller/earnings',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const user = await store.findUserById(req.authUser.sub);
    if (!user) {
      res.status(404).json({ message: 'Account not found.' });
      return;
    }
    const allowed =
      user.role === 'seller' || user.role === 'both' || isStaffRole(user.role);
    if (!allowed) {
      res.status(403).json({
        message: 'Seller earnings and settlement ledgers are restricted to Seller or Buyer + Seller accounts.',
      });
      return;
    }

    const summary = await buildSellerEarningsSummary(user.id);
    res.json({ earnings: summary });
  }
);

monetizationRouter.post(
  '/seller/payout-requests',
  requireAuth,
  requireFinancialEnabled,
  async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    const user = await store.findUserById(req.authUser.sub);
    if (!user) {
      res.status(404).json({ message: 'Account not found.' });
      return;
    }
    const allowed = user.role === 'seller' || user.role === 'both' || user.role === 'admin';
    if (!allowed) {
      res.status(403).json({
        message: 'Settlement payouts can only be requested by Seller or Buyer + Seller accounts.',
      });
      return;
    }

    if (!user.bankAccount || !user.bankAccount.ifscCode) {
      res.status(400).json({
        message: 'Please configure and save a valid settlement bank account before requesting a payout.',
      });
      return;
    }

    const earnings = await buildSellerEarningsSummary(user.id);
    const amountINR = Math.round(Number(req.body?.amountINR || 0));
    const notes = String(req.body?.notes || '').trim().slice(0, 300);

    if (!Number.isFinite(amountINR) || amountINR < 100) {
      res.status(400).json({ message: 'Minimum settlement payout withdrawal is ₹100.' });
      return;
    }
    if (amountINR > earnings.availableBalanceINR) {
      res.status(400).json({
        message: `Requested amount (₹${amountINR.toLocaleString('en-IN')}) exceeds available withdrawable balance (₹${earnings.availableBalanceINR.toLocaleString('en-IN')}).`,
      });
      return;
    }

    const existingCount = (await store.listSellerPayouts()).length;
    const now = new Date();
    const payout: SellerPayoutRequest = {
      id: `pay-${now.getTime()}`,
      payoutCode: `GEA-PAY-${now.getFullYear()}-${String(101 + existingCount).padStart(4, '0')}`,
      sellerId: user.id,
      sellerCompany: user.companyName,
      amountINR,
      bankName: user.bankAccount.bankName,
      accountNumberMasked: user.bankAccount.accountNumberMasked,
      ifscCode: user.bankAccount.ifscCode,
      status: 'requested',
      notes,
      requestedAt: now.toISOString(),
    };

    await store.createSellerPayout(payout);
    await store.logActivity({
      actorId: user.id,
      actorName: user.companyName,
      actorRole: user.role,
      action: 'PAYOUT_REQUESTED',
      entityType: 'emd',
      entityId: payout.payoutCode,
      details: `Requested settlement payout of ₹${amountINR.toLocaleString('en-IN')} to ${payout.bankName} (${payout.accountNumberMasked}).`,
    });
    await store.createNotification({
      recipientRoles: ['admin', 'accounts_manager'],
      title: `Seller Payout Request: ${payout.payoutCode}`,
      message: `${user.companyName} requested NEFT settlement of ₹${amountINR.toLocaleString('en-IN')}.`,
      type: 'emd',
      targetRoute: '/dashboard/admin?tab=revenue',
      entityType: 'payout',
      entityId: payout.id,
    });

    const refreshedEarnings = await buildSellerEarningsSummary(user.id);
    res.status(201).json({ payout, earnings: refreshedEarnings });
  }
);

// Helper used internally to sync optional auth context on public checks cleanly
monetizationRouter.get('/monetization/summary-public', optionalAuth, async (_req, res) => {
  const [settings, plans] = await Promise.all([store.getSettings(), store.listPlans()]);
  res.json({
    freeListingLimit: settings.freeListingLimit ?? 10,
    activePlansCount: plans.filter((p) => p.isActive).length,
    auctionFeeSchedule: {
      forwardAuctionFeePercent: settings.forwardAuctionFeePercent ?? 2.5,
      reverseAuctionFeePercent: settings.reverseAuctionFeePercent ?? 2.0,
      scrapAuctionFeePercent: settings.scrapAuctionFeePercent ?? 2.5,
      machineryAuctionFeePercent: settings.machineryAuctionFeePercent ?? 2.0,
      auctionListingSetupFeeINR: settings.auctionListingSetupFeeINR ?? 4999,
    },
  });
});
