import {
  AdCampaign,
  AdPlacement,
  EntitlementSummary,
  ListingOrder,
  ListingOrderStatus,
  ListingOrderType,
  PaymentGatewayConfig,
  RevenueSummary,
  RevenueTransaction,
  SellerEarningsSummary,
  SellerPayoutRequest,
  SubscriptionPlan,
} from '../types';
import { apiClient } from './apiClient';

export const monetizationService = {
  async getMyEntitlements(): Promise<EntitlementSummary> {
    const { data } = await apiClient.get<{ entitlements: EntitlementSummary }>(
      '/monetization/my-entitlements'
    );
    return data.entitlements;
  },

  async createAdminPlan(payload: Partial<SubscriptionPlan>): Promise<SubscriptionPlan> {
    const { data } = await apiClient.post<{ plan: SubscriptionPlan }>('/admin/plans', payload);
    return data.plan;
  },

  async deleteAdminPlan(id: string): Promise<void> {
    await apiClient.delete(`/admin/plans/${encodeURIComponent(id)}`);
  },

  async requestListingPromotion(payload: {
    listingId: string;
    tier: 'boost' | 'featured' | 'sponsored' | 'homepage';
    paymentMethod?: 'NEFT_RTGS' | 'UPI';
    utrNumber?: string;
    autoRenew?: boolean;
  }): Promise<RevenueTransaction> {
    const { data } = await apiClient.post<{ transaction: RevenueTransaction }>(
      '/promotions/listing',
      payload
    );
    return data.transaction;
  },

  async listActiveAdCampaigns(): Promise<AdCampaign[]> {
    const { data } = await apiClient.get<{ campaigns: AdCampaign[] }>('/ad-campaigns/active');
    return data.campaigns;
  },

  async listMyAdCampaigns(): Promise<AdCampaign[]> {
    const { data } = await apiClient.get<{ campaigns: AdCampaign[] }>('/ad-campaigns/mine');
    return data.campaigns;
  },

  async listAdminAdCampaigns(): Promise<AdCampaign[]> {
    const { data } = await apiClient.get<{ campaigns: AdCampaign[] }>('/admin/ad-campaigns');
    return data.campaigns;
  },

  async createAdCampaign(payload: {
    placement: AdPlacement;
    categorySlug?: string;
    headline: string;
    subheadline?: string;
    targetUrl: string;
    durationDays?: number;
    autoRenew?: boolean;
  }): Promise<{ campaign: AdCampaign; transaction: RevenueTransaction }> {
    const { data } = await apiClient.post<{
      campaign: AdCampaign;
      transaction: RevenueTransaction;
    }>('/ad-campaigns', payload);
    return data;
  },

  async updateAdminAdCampaignStatus(
    id: string,
    status: AdCampaign['status']
  ): Promise<AdCampaign> {
    const { data } = await apiClient.patch<{ campaign: AdCampaign }>(
      `/admin/ad-campaigns/${encodeURIComponent(id)}`,
      { status }
    );
    return data.campaign;
  },

  async trackAdCampaignEvent(id: string, event: 'impression' | 'click'): Promise<void> {
    await apiClient.post(`/ad-campaigns/${encodeURIComponent(id)}/track`, { event });
  },

  // Industrial Orders & Price Negotiation
  async listMyOrders(): Promise<ListingOrder[]> {
    const { data } = await apiClient.get<{ orders: ListingOrder[] }>('/orders/mine');
    return data.orders;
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
    const { data } = await apiClient.post<{ order: ListingOrder }>('/orders', payload);
    return data.order;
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
    const { data } = await apiClient.patch<{ order: ListingOrder }>(
      `/orders/${encodeURIComponent(id)}/negotiate`,
      payload
    );
    return data.order;
  },

  async updateOrderStatus(
    id: string,
    payload: {
      orderStatus: ListingOrderStatus;
      note?: string;
      logisticsRequestCode?: string;
    }
  ): Promise<ListingOrder> {
    const { data } = await apiClient.patch<{ order: ListingOrder }>(
      `/orders/${encodeURIComponent(id)}/status`,
      payload
    );
    return data.order;
  },

  // Checkout, Razorpay & Corporate UTR Verification
  async getPaymentsConfig(): Promise<PaymentGatewayConfig> {
    const { data } = await apiClient.get<{ paymentConfig: PaymentGatewayConfig }>(
      '/payments/config'
    );
    return data.paymentConfig;
  },

  async initCheckout(payload: {
    targetType: 'plan' | 'order' | 'campaign' | 'transaction';
    targetId: string;
    paymentMethod?: 'Razorpay' | 'NEFT_RTGS' | 'UPI';
    autoRenew?: boolean;
  }): Promise<{
    transaction: RevenueTransaction;
    razorpayOrder: { id: string; amount: number; currency: string; keyId: string } | null;
  }> {
    const { data } = await apiClient.post<{
      transaction: RevenueTransaction;
      razorpayOrder: { id: string; amount: number; currency: string; keyId: string } | null;
    }>('/payments/checkout/init', payload);
    return data;
  },

  async verifyRazorpayPayment(payload: {
    transactionId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }): Promise<RevenueTransaction> {
    const { data } = await apiClient.post<{ transaction: RevenueTransaction }>(
      '/payments/razorpay/verify',
      payload
    );
    return data.transaction;
  },

  async submitPaymentUtr(payload: {
    transactionId: string;
    paymentMethod: 'NEFT_RTGS' | 'UPI';
    utrNumber: string;
    autoRenew?: boolean;
  }): Promise<{ transaction: RevenueTransaction; message: string }> {
    const { data } = await apiClient.post<{
      transaction: RevenueTransaction;
      message: string;
    }>('/payments/submit-utr', payload);
    return data;
  },

  async listMyInvoices(): Promise<RevenueTransaction[]> {
    const { data } = await apiClient.get<{ invoices: RevenueTransaction[] }>('/my/invoices');
    return data.invoices;
  },

  async getAdminRevenue(filters?: {
    startDate?: string;
    endDate?: string;
    revenueType?: string;
    customer?: string;
  }): Promise<{ summary: RevenueSummary; transactions: RevenueTransaction[] }> {
    const params = new URLSearchParams();
    if (filters?.startDate) params.set('startDate', filters.startDate);
    if (filters?.endDate) params.set('endDate', filters.endDate);
    if (filters?.revenueType && filters.revenueType !== 'all') {
      params.set('revenueType', filters.revenueType);
    }
    if (filters?.customer) params.set('customer', filters.customer);
    const qs = params.toString();
    const { data } = await apiClient.get<{
      summary: RevenueSummary;
      transactions: RevenueTransaction[];
    }>(`/admin/revenue${qs ? `?${qs}` : ''}`);
    return data;
  },

  async verifyAdminTransaction(
    id: string,
    payload: {
      status: RevenueTransaction['paymentStatus'];
      utrNumber?: string;
    }
  ): Promise<RevenueTransaction> {
    const { data } = await apiClient.patch<{ transaction: RevenueTransaction }>(
      `/admin/transactions/${encodeURIComponent(id)}/verify`,
      payload
    );
    return data.transaction;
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
    const { data } = await apiClient.post<{ transaction: RevenueTransaction }>(
      '/admin/auction-service-invoice',
      payload
    );
    return data.transaction;
  },

  async getSellerEarnings(): Promise<SellerEarningsSummary> {
    const { data } = await apiClient.get<{ earnings: SellerEarningsSummary }>(
      '/seller/earnings'
    );
    return data.earnings;
  },

  async requestSellerPayout(payload: {
    amountINR: number;
    notes?: string;
  }): Promise<{ payout: SellerPayoutRequest; earnings: SellerEarningsSummary }> {
    const { data } = await apiClient.post<{
      payout: SellerPayoutRequest;
      earnings: SellerEarningsSummary;
    }>('/seller/payout-requests', payload);
    return data;
  },
};
