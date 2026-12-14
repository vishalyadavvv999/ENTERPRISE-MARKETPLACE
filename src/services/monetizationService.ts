import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdCampaign,
  AdPlacement,
  EntitlementSummary,
  ListingOrder,
  ListingOrderStatus,
  ListingOrderType,
  MarketplaceListing,
  MonetizationSettings,
  PaymentGatewayConfig,
  RevenueSummary,
  RevenueTransaction,
  SellerEarningsSummary,
  SellerPayoutRequest,
  SiteConfig,
  SubscriptionPlan,
} from '../types';
import {
  DEFAULT_MONETIZATION_DOC,
  DEFAULT_PAYMENT_CONFIG_DOC,
  DEFAULT_SITE_CONFIG_DOC,
  DEFAULT_SUBSCRIPTION_PLANS,
  clampStr,
  hydrateUserFromFirestore,
  isBootstrappedAdminFbUser,
  makeRecordId,
  requireCurrentFirebaseUser,
  stripUndefined,
  toSafeId,
} from './firestoreCore';

async function isCurrentUserStaff(): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser) return false;
  if (isBootstrappedAdminFbUser(fbUser)) return true;
  const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid)).catch(() => null);
  return Boolean(adminSnap?.exists());
}

async function assertFinancialEnabled(): Promise<void> {
  const [settingsSnap, siteSnap] = await Promise.all([
    getDoc(doc(db, 'siteConfig', 'settings')).catch(() => null),
    getDoc(doc(db, 'siteConfig', 'main')).catch(() => null),
  ]);
  const settings = (settingsSnap?.exists()
    ? settingsSnap.data()
    : DEFAULT_MONETIZATION_DOC) as MonetizationSettings;
  const siteCfg = (siteSnap?.exists()
    ? siteSnap.data()
    : DEFAULT_SITE_CONFIG_DOC) as SiteConfig;
  if (
    settings.freeLaunchPhase !== false ||
    (!siteCfg.financialModulesEnabled && !settings.financialModulesEnabled)
  ) {
    throw new Error(
      'Payment, escrow, paid promotions, and live auction bidding modules are disabled during the free launch marketplace phase.'
    );
  }
}

export const monetizationService = {
  async getMyEntitlements(): Promise<EntitlementSummary> {
    const fbUser = requireCurrentFirebaseUser();
    const [user, settingsSnap, listingsSnap, plansSnap] = await Promise.all([
      hydrateUserFromFirestore(fbUser.uid, fbUser),
      getDoc(doc(db, 'siteConfig', 'settings')).catch(() => null),
      getDocs(query(collection(db, 'listings'), where('sellerId', '==', fbUser.uid), limit(200))),
      getDocs(query(collection(db, 'subscriptionPlans'), limit(40))).catch(() => null),
    ]);
    const settings = (settingsSnap?.exists()
      ? settingsSnap.data()
      : DEFAULT_MONETIZATION_DOC) as MonetizationSettings;
    const plans =
      plansSnap && !plansSnap.empty
        ? plansSnap.docs.map((d) => d.data() as SubscriptionPlan)
        : DEFAULT_SUBSCRIPTION_PLANS;
    const activePlan =
      plans.find((p) => p.id === (user?.subscriptionPlanId || 'plan-free')) || plans[0];
    const activeListingsCount = listingsSnap.docs.filter((d) => {
      const l = d.data() as MarketplaceListing;
      return !l.isDeleted && l.status === 'active';
    }).length;
    const freeLimit = settings.freeListingLimit || 9999;
    const planLimit = activePlan?.maxActiveListings || 10;
    const extraCredits = user?.extraListingCredits || 0;
    const totalAllowed = Math.max(freeLimit, planLimit) + extraCredits;

    return {
      activeListingsCount,
      freeListingLimit: freeLimit,
      planListingLimit: planLimit,
      extraListingCredits: extraCredits,
      totalAllowedListings: totalAllowed,
      remainingListings: Math.max(0, totalAllowed - activeListingsCount),
      subscriptionPlanId: activePlan?.id || 'plan-free',
      subscriptionPlanName: activePlan?.name || 'Free Seller Account',
      membershipExpiresAt: user?.membershipExpiresAt,
      membershipAutoRenew: user?.membershipAutoRenew,
      isPriorityBuyer: Boolean(user?.isPriorityBuyer),
      isFeaturedProfile: Boolean(user?.isFeaturedProfile),
    };
  },

  async createAdminPlan(payload: Partial<SubscriptionPlan>): Promise<SubscriptionPlan> {
    requireCurrentFirebaseUser();
    const id = payload.id ? toSafeId(payload.id, 'plan') : makeRecordId('plan');
    const created: SubscriptionPlan = stripUndefined({
      id,
      code: clampStr(payload.code, 40, `PLAN-${String(Date.now()).slice(-4)}`),
      name: clampStr(payload.name, 120, 'Custom Industrial Plan'),
      tagline: clampStr(payload.tagline, 240, 'Custom B2B package'),
      targetAudience: clampStr(payload.targetAudience, 160, 'Industrial Suppliers & Buyers'),
      planCategory: payload.planCategory || 'seller_membership',
      revenueType: payload.revenueType || 'seller_subscription',
      priceMonthlyINR: Number(payload.priceMonthlyINR || 0),
      billingLabel: clampStr(payload.billingLabel, 80, 'per month + GST'),
      durationDays: Number(payload.durationDays || 30),
      features: Array.isArray(payload.features) ? payload.features : [],
      maxActiveListings: Number(payload.maxActiveListings || 25),
      featuredSlots: Number(payload.featuredSlots || 0),
      extraListingCredits: Number(payload.extraListingCredits || 0),
      isActive: payload.isActive !== false,
    });
    try {
      await setDoc(doc(db, 'subscriptionPlans', id), created);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `subscriptionPlans/${id}`);
    }
    return created;
  },

  async deleteAdminPlan(id: string): Promise<void> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'plan');
    try {
      await deleteDoc(doc(db, 'subscriptionPlans', safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `subscriptionPlans/${safeId}`);
    }
  },

  async requestListingPromotion(_payload: {
    listingId: string;
    tier: 'boost' | 'featured' | 'sponsored' | 'homepage';
    paymentMethod?: 'NEFT_RTGS' | 'UPI';
    utrNumber?: string;
    autoRenew?: boolean;
  }): Promise<RevenueTransaction> {
    await assertFinancialEnabled();
    throw new Error('Listing promotions remain disabled during the Free Launch phase.');
  },

  async listActiveAdCampaigns(): Promise<AdCampaign[]> {
    try {
      const snap = await getDocs(
        query(collection(db, 'adCampaigns'), where('status', '==', 'active'), limit(50))
      );
      return snap.docs.map((d) => d.data() as AdCampaign);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'adCampaigns');
    }
  },

  async listMyAdCampaigns(): Promise<AdCampaign[]> {
    const fbUser = requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(
        query(collection(db, 'adCampaigns'), where('ownerId', '==', fbUser.uid), limit(50))
      );
      return snap.docs.map((d) => d.data() as AdCampaign);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'adCampaigns');
    }
  },

  async listAdminAdCampaigns(): Promise<AdCampaign[]> {
    requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(query(collection(db, 'adCampaigns'), limit(150)));
      return snap.docs.map((d) => d.data() as AdCampaign);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'adCampaigns');
    }
  },

  async createAdCampaign(_payload: {
    placement: AdPlacement;
    categorySlug?: string;
    headline: string;
    subheadline?: string;
    targetUrl: string;
    durationDays?: number;
    autoRenew?: boolean;
  }): Promise<{ campaign: AdCampaign; transaction: RevenueTransaction }> {
    await assertFinancialEnabled();
    throw new Error('Sponsored ad campaigns remain disabled during the Free Launch phase.');
  },

  async updateAdminAdCampaignStatus(
    id: string,
    status: AdCampaign['status']
  ): Promise<AdCampaign> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'ad');
    const ref = doc(db, 'adCampaigns', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Ad campaign not found.');
      await updateDoc(ref, { status });
      return { ...(snap.data() as AdCampaign), status };
    } catch (error) {
      if (error instanceof Error && error.message === 'Ad campaign not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `adCampaigns/${safeId}`);
    }
  },

  async trackAdCampaignEvent(_id: string, _event: 'impression' | 'click'): Promise<void> {
    // Non-staff updates on adCampaigns are blocked by security rules; silently skip
  },

  // Industrial Orders & Price Negotiation
  async listMyOrders(): Promise<ListingOrder[]> {
    const fbUser = requireCurrentFirebaseUser();
    const isStaff = await isCurrentUserStaff();
    try {
      if (isStaff) {
        const snap = await getDocs(query(collection(db, 'listingOrders'), limit(200)));
        return snap.docs
          .map((d) => d.data() as ListingOrder)
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      }
      const [buyerSnap, sellerSnap] = await Promise.all([
        getDocs(query(collection(db, 'listingOrders'), where('buyerId', '==', fbUser.uid), limit(150))),
        getDocs(query(collection(db, 'listingOrders'), where('sellerId', '==', fbUser.uid), limit(150))),
      ]);
      const map = new Map<string, ListingOrder>();
      for (const snap of [buyerSnap, sellerSnap]) {
        snap.docs.forEach((d) => {
          const item = d.data() as ListingOrder;
          map.set(item.id || d.id, item);
        });
      }
      return Array.from(map.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'listingOrders');
    }
  },

  async createOrder(payload: {
    listingId: string;
    orderType: ListingOrderType;
    quantity: number;
    offerUnitPriceINR?: number;
    deliveryAddress: string;
    note?: string;
    inspectionRequested?: boolean;
  }): Promise<ListingOrder> {
    const fbUser = requireCurrentFirebaseUser();
    const listingSnap = await getDoc(doc(db, 'listings', toSafeId(payload.listingId, 'lst')));
    if (!listingSnap.exists()) throw new Error('Listing not found.');
    const listing = listingSnap.data() as MarketplaceListing;
    const buyer = await hydrateUserFromFirestore(fbUser.uid, fbUser);
    const id = makeRecordId('ord');
    const nowIso = new Date().toISOString();
    const unitPrice = Math.max(0, Number(payload.offerUnitPriceINR ?? listing.price) || 0);
    const qty = Math.max(1, Number(payload.quantity) || 1);
    const subtotalINR = Math.round(unitPrice * qty);
    const gstAmountINR = listing.gstApplicable !== false ? Math.round(subtotalINR * 0.18) : 0;

    const record: ListingOrder = stripUndefined({
      id,
      orderCode: `ORD-${String(Date.now()).slice(-6)}`,
      listingId: listing.id,
      listingCode: listing.listingCode,
      listingTitle: listing.title,
      buyerId: fbUser.uid,
      buyerName: buyer?.name || fbUser.displayName || 'Buyer',
      buyerCompany: buyer?.companyName || 'Enterprise Buyer',
      buyerEmail: buyer?.email || fbUser.email || '',
      buyerPhone: buyer?.phone || '',
      sellerId: listing.sellerId,
      sellerName: listing.sellerName,
      sellerCompany: listing.sellerCompany,
      orderType: payload.orderType,
      quantity: qty,
      unit: listing.unit,
      askingUnitPriceINR: listing.price,
      agreedUnitPriceINR: unitPrice,
      subtotalINR,
      gstPercent: listing.gstApplicable !== false ? 18 : 0,
      gstAmountINR,
      platformFeePercent: 0,
      platformFeeINR: 0,
      grandTotalINR: subtotalINR + gstAmountINR,
      negotiationHistory: [
        {
          actor: 'buyer',
          actorName: buyer?.companyName || 'Buyer',
          priceINR: unitPrice,
          quantity: qty,
          note: payload.note || 'Submitted initial direct purchase proposal.',
          timestamp: nowIso,
        },
      ],
      orderStatus: payload.orderType === 'buy_now' ? 'offer_accepted' : 'negotiating',
      paymentStatus: 'unpaid',
      deliveryAddress: clampStr(payload.deliveryAddress, 400),
      inspectionRequested: Boolean(payload.inspectionRequested),
      trackingUpdates: [
        {
          stage: 'Proposal Created',
          note: 'Direct B2B deal proposal created during Free Launch phase (zero platform fee).',
          updatedBy: buyer?.name || 'Buyer',
          timestamp: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, 'listingOrders', id), record);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `listingOrders/${id}`);
    }
    return record;
  },

  async negotiateOrder(
    id: string,
    payload: {
      action: 'counter' | 'accept' | 'reject';
      priceINR?: number;
      quantity?: number;
      note?: string;
    }
  ): Promise<ListingOrder> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'ord');
    const ref = doc(db, 'listingOrders', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Order not found.');
      const existing = snap.data() as ListingOrder;
      const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
      const nowIso = new Date().toISOString();

      const nextStatus: ListingOrderStatus =
        payload.action === 'accept'
          ? 'offer_accepted'
          : payload.action === 'reject'
          ? 'cancelled'
          : 'negotiating';
      const nextPrice = payload.priceINR ?? existing.agreedUnitPriceINR;
      const nextQty = payload.quantity ?? existing.quantity;
      const subtotalINR = Math.round(nextPrice * nextQty);
      const gstAmountINR = existing.gstPercent ? Math.round((subtotalINR * existing.gstPercent) / 100) : 0;

      const updated: ListingOrder = stripUndefined({
        ...existing,
        agreedUnitPriceINR: nextPrice,
        quantity: nextQty,
        subtotalINR,
        gstAmountINR,
        grandTotalINR: subtotalINR + gstAmountINR,
        orderStatus: nextStatus,
        negotiationHistory: [
          ...(existing.negotiationHistory || []),
          {
            actor: existing.sellerId === fbUser.uid ? 'seller' : 'buyer',
            actorName: actor?.companyName || 'Party',
            priceINR: nextPrice,
            quantity: nextQty,
            note: payload.note || `Offer ${payload.action}`,
            timestamp: nowIso,
          },
        ],
        updatedAt: nowIso,
      });

      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Order not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `listingOrders/${safeId}`);
    }
  },

  async updateOrderStatus(
    id: string,
    payload: {
      orderStatus: ListingOrderStatus;
      note?: string;
      logisticsRequestCode?: string;
    }
  ): Promise<ListingOrder> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'ord');
    const ref = doc(db, 'listingOrders', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Order not found.');
      const existing = snap.data() as ListingOrder;
      const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
      const nowIso = new Date().toISOString();

      const updated: ListingOrder = stripUndefined({
        ...existing,
        orderStatus: payload.orderStatus,
        logisticsRequestCode: payload.logisticsRequestCode ?? existing.logisticsRequestCode,
        trackingUpdates: [
          ...(existing.trackingUpdates || []),
          {
            stage: payload.orderStatus,
            note: payload.note || `Status changed to ${payload.orderStatus}`,
            updatedBy: actor?.name || 'User',
            timestamp: nowIso,
          },
        ],
        updatedAt: nowIso,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Order not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `listingOrders/${safeId}`);
    }
  },

  async getPaymentsConfig(): Promise<PaymentGatewayConfig> {
    try {
      const snap = await getDoc(doc(db, 'siteConfig', 'paymentConfig'));
      if (!snap.exists()) return { ...DEFAULT_PAYMENT_CONFIG_DOC };
      return { ...DEFAULT_PAYMENT_CONFIG_DOC, ...(snap.data() as Partial<PaymentGatewayConfig>) };
    } catch {
      return { ...DEFAULT_PAYMENT_CONFIG_DOC };
    }
  },

  async initCheckout(_payload: {
    targetType: 'plan' | 'order' | 'campaign' | 'transaction';
    targetId: string;
    paymentMethod?: 'Razorpay' | 'NEFT_RTGS' | 'UPI';
    autoRenew?: boolean;
  }): Promise<{
    transaction: RevenueTransaction;
    razorpayOrder: { id: string; amount: number; currency: string; keyId: string } | null;
  }> {
    await assertFinancialEnabled();
    throw new Error('Checkout is disabled during Free Launch phase.');
  },

  async verifyRazorpayPayment(_payload: {
    transactionId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }): Promise<RevenueTransaction> {
    await assertFinancialEnabled();
    throw new Error('Online gateway payments are disabled during Free Launch phase.');
  },

  async submitPaymentUtr(_payload: {
    transactionId: string;
    paymentMethod: 'NEFT_RTGS' | 'UPI';
    utrNumber: string;
    autoRenew?: boolean;
  }): Promise<{ transaction: RevenueTransaction; message: string }> {
    await assertFinancialEnabled();
    throw new Error('Payment settlement is disabled during Free Launch phase.');
  },

  async listMyInvoices(): Promise<RevenueTransaction[]> {
    const fbUser = requireCurrentFirebaseUser();
    try {
      const snap = await getDocs(
        query(collection(db, 'revenueTransactions'), where('userId', '==', fbUser.uid), limit(100))
      );
      return snap.docs.map((d) => d.data() as RevenueTransaction);
    } catch {
      return [];
    }
  },

  async getAdminRevenue(filters?: {
    startDate?: string;
    endDate?: string;
    revenueType?: string;
    customer?: string;
  }): Promise<{ summary: RevenueSummary; transactions: RevenueTransaction[] }> {
    requireCurrentFirebaseUser();
    let snap;
    try {
      snap = await getDocs(query(collection(db, 'revenueTransactions'), limit(200)));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'revenueTransactions');
    }
    let transactions = snap.docs.map((d) => d.data() as RevenueTransaction);
    if (filters?.revenueType && filters.revenueType !== 'all') {
      transactions = transactions.filter((t) => t.revenueType === filters.revenueType);
    }
    if (filters?.customer) {
      const q = filters.customer.toLowerCase();
      transactions = transactions.filter(
        (t) =>
          t.customerCompany.toLowerCase().includes(q) || t.customerEmail.toLowerCase().includes(q)
      );
    }
    const verified = transactions.filter((t) => t.paymentStatus === 'verified');
    const pending = transactions.filter((t) => t.paymentStatus === 'pending');
    const sumByType = (type: string) =>
      verified
        .filter((t) => t.revenueType === type)
        .reduce((s, t) => s + Number(t.totalAmountINR || 0), 0);
    const monthPrefix = new Date().toISOString().slice(0, 7);

    const summary: RevenueSummary = {
      totalRevenue: verified.reduce((s, t) => s + Number(t.totalAmountINR || 0), 0),
      monthlyRevenue: verified
        .filter((t) => (t.verifiedAt || t.createdAt).startsWith(monthPrefix))
        .reduce((s, t) => s + Number(t.totalAmountINR || 0), 0),
      sellerSubscriptionRevenue: sumByType('seller_subscription'),
      buyerMembershipRevenue: sumByType('buyer_membership'),
      featuredListingRevenue: sumByType('featured_listing'),
      advertisementRevenue: sumByType('advertisement'),
      listingPackageRevenue: sumByType('listing_package'),
      enterpriseRevenue: sumByType('enterprise_package'),
      transactionServiceFees: sumByType('transaction_fee'),
      auctionServiceRevenue: sumByType('auction_service'),
      pendingSettlementINR: pending.reduce((s, t) => s + Number(t.totalAmountINR || 0), 0),
      verifiedCount: verified.length,
      pendingCount: pending.length,
    };

    return { summary, transactions };
  },

  async verifyAdminTransaction(
    id: string,
    payload: {
      status: RevenueTransaction['paymentStatus'];
      utrNumber?: string;
    }
  ): Promise<RevenueTransaction> {
    requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'rtx');
    const ref = doc(db, 'revenueTransactions', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Transaction not found.');
      const existing = snap.data() as RevenueTransaction;
      const updated: RevenueTransaction = stripUndefined({
        ...existing,
        paymentStatus: payload.status,
        utrNumber: payload.utrNumber ?? existing.utrNumber,
        verifiedAt: payload.status === 'verified' ? new Date().toISOString() : existing.verifiedAt,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Transaction not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `revenueTransactions/${safeId}`);
    }
  },

  async createAuctionServiceInvoice(payload: {
    leadId?: string;
    customerCompany?: string;
    customerEmail?: string;
    baseAmountINR: number;
    description?: string;
    utrNumber?: string;
    markVerified?: boolean;
  }): Promise<RevenueTransaction> {
    const fbUser = requireCurrentFirebaseUser();
    const id = makeRecordId('rtx');
    const nowIso = new Date().toISOString();
    const baseAmountINR = Math.max(0, Number(payload.baseAmountINR) || 0);
    const gstAmountINR = Math.round(baseAmountINR * 0.18);
    const record: RevenueTransaction = stripUndefined({
      id,
      invoiceNo: `INV-${String(Date.now()).slice(-6)}`,
      userId: fbUser.uid,
      customerCompany: clampStr(payload.customerCompany, 160, 'Corporate Client'),
      customerEmail: clampStr(payload.customerEmail, 160, ''),
      revenueType: 'auction_service',
      referenceCode: payload.leadId || id,
      referenceEntityId: payload.leadId,
      description: clampStr(payload.description, 400, 'Official E-Auction Mandate Service Fee'),
      baseAmountINR,
      gstAmountINR,
      totalAmountINR: baseAmountINR + gstAmountINR,
      paymentMethod: 'Manual Invoice',
      utrNumber: payload.utrNumber,
      paymentStatus: payload.markVerified ? 'verified' : 'pending',
      createdAt: nowIso,
      verifiedAt: payload.markVerified ? nowIso : undefined,
    });
    try {
      await setDoc(doc(db, 'revenueTransactions', id), record);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `revenueTransactions/${id}`);
    }
    return record;
  },

  async getSellerEarnings(): Promise<SellerEarningsSummary> {
    const orders = await this.listMyOrders();
    const fbUser = requireCurrentFirebaseUser();
    const sellerOrders = orders.filter((o) => o.sellerId === fbUser.uid);
    const verified = sellerOrders.filter((o) => o.paymentStatus === 'verified');
    const pending = sellerOrders.filter((o) => o.paymentStatus !== 'verified');
    const grossVerifiedSalesINR = verified.reduce((s, o) => s + o.subtotalINR, 0);
    const gstCollectedINR = verified.reduce((s, o) => s + o.gstAmountINR, 0);
    const platformFeesINR = verified.reduce((s, o) => s + o.platformFeeINR, 0);

    return {
      grossVerifiedSalesINR,
      platformFeesINR,
      gstCollectedINR,
      netVerifiedEarningsINR: grossVerifiedSalesINR - platformFeesINR,
      pendingEscrowINR: pending.reduce((s, o) => s + o.grandTotalINR, 0),
      totalSettledPayoutsINR: 0,
      inFlightPayoutsINR: 0,
      availableBalanceINR: grossVerifiedSalesINR - platformFeesINR,
      verifiedOrdersCount: verified.length,
      pendingOrdersCount: pending.length,
      payouts: [],
      orders: sellerOrders,
    };
  },

  async requestSellerPayout(_payload: {
    amountINR: number;
    notes?: string;
  }): Promise<{ payout: SellerPayoutRequest; earnings: SellerEarningsSummary }> {
    await assertFinancialEnabled();
    throw new Error('Payout settlement is disabled during Free Launch phase.');
  },
};
