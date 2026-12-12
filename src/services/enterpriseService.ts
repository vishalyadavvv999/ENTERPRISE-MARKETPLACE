import {
  AttachmentFile,
  AuctionLead,
  AuctionLeadStatus,
  LogisticsRequest,
  LogisticsRequestStatus,
  LogisticsServiceType,
  PaymentGatewayConfig,
  PlanRequest,
  PurchaseRequirement,
  Quotation,
  QuotationStatus,
  SubscriptionPlan,
  VerificationRequest,
} from '../types';
import { apiClient } from './apiClient';

export interface CreateAuctionLeadPayload {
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
  attachments?: AttachmentFile[];
  remarks?: string;
  auctionTypeRequested?:
    | 'Forward Auction (FA)'
    | 'Reverse Auction (RA)'
    | 'Industrial Scrap Auction'
    | 'Machinery Auction';
  website?: string;
}

export interface CreateLogisticsRequestPayload {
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
  website?: string;
}

export const enterpriseService = {
  // Auction Leads ("Sell Through Global E-Auction")
  async submitAuctionLead(payload: CreateAuctionLeadPayload): Promise<AuctionLead> {
    const { data } = await apiClient.post<{ lead: AuctionLead }>('/auction-leads', payload);
    return data.lead;
  },

  async listMyAuctionLeads(): Promise<AuctionLead[]> {
    const { data } = await apiClient.get<{ leads: AuctionLead[] }>('/my/auction-leads');
    return data.leads;
  },

  async listAdminAuctionLeads(): Promise<AuctionLead[]> {
    const { data } = await apiClient.get<{ leads: AuctionLead[] }>('/admin/auction-leads');
    return data.leads;
  },

  async updateAdminAuctionLead(
    id: string,
    payload: { status?: AuctionLeadStatus; assignedTo?: string; adminNotes?: string }
  ): Promise<AuctionLead> {
    const { data } = await apiClient.patch<{ lead: AuctionLead }>(
      `/admin/auction-leads/${encodeURIComponent(id)}`,
      payload
    );
    return data.lead;
  },

  // Logistics & Inspection Requests
  async submitLogisticsRequest(
    payload: CreateLogisticsRequestPayload
  ): Promise<LogisticsRequest> {
    const { data } = await apiClient.post<{ request: LogisticsRequest }>(
      '/logistics-requests',
      payload
    );
    return data.request;
  },

  async listAdminLogisticsRequests(): Promise<LogisticsRequest[]> {
    const { data } = await apiClient.get<{ requests: LogisticsRequest[] }>(
      '/admin/logistics-requests'
    );
    return data.requests;
  },

  async updateAdminLogisticsRequest(
    id: string,
    payload: { status?: LogisticsRequestStatus; assignedTo?: string; adminNotes?: string }
  ): Promise<LogisticsRequest> {
    const { data } = await apiClient.patch<{ request: LogisticsRequest }>(
      `/admin/logistics-requests/${encodeURIComponent(id)}`,
      payload
    );
    return data.request;
  },

  // Business Verification
  async getMyVerification(): Promise<{
    verificationStatus: string;
    requests: VerificationRequest[];
  }> {
    const { data } = await apiClient.get<{
      verificationStatus: string;
      requests: VerificationRequest[];
    }>('/verification/me');
    return data;
  },

  async submitVerification(payload: {
    companyName: string;
    gstin: string;
    address: string;
    documentUrls: { label: string; url: string }[];
  }): Promise<{ request: VerificationRequest }> {
    const { data } = await apiClient.post<{ request: VerificationRequest }>(
      '/verification/request',
      payload
    );
    return data;
  },

  async listAdminVerifications(): Promise<VerificationRequest[]> {
    const { data } = await apiClient.get<{ verifications: VerificationRequest[] }>(
      '/admin/verifications'
    );
    return data.verifications;
  },

  async reviewAdminVerification(
    id: string,
    payload: { status: 'approved' | 'rejected'; reviewNotes?: string }
  ): Promise<VerificationRequest> {
    const { data } = await apiClient.patch<{ verification: VerificationRequest }>(
      `/admin/verifications/${encodeURIComponent(id)}`,
      payload
    );
    return data.verification;
  },

  // Quotations
  async listMyQuotations(): Promise<Quotation[]> {
    const { data } = await apiClient.get<{ quotations: Quotation[] }>('/quotations/mine');
    return data.quotations;
  },

  async requestQuotation(payload: {
    listingId: string;
    quantity: string;
    requestedPrice?: number;
    buyerNotes?: string;
  }): Promise<Quotation> {
    const { data } = await apiClient.post<{ quotation: Quotation }>('/quotations', payload);
    return data.quotation;
  },

  async updateQuotation(
    id: string,
    payload: {
      quotedUnitPrice?: number;
      gstPercent?: number;
      validityDays?: number;
      deliveryTerms?: string;
      sellerNotes?: string;
      status?: QuotationStatus;
    }
  ): Promise<Quotation> {
    const { data } = await apiClient.patch<{ quotation: Quotation }>(
      `/quotations/${encodeURIComponent(id)}`,
      payload
    );
    return data.quotation;
  },

  // Purchase Requirements (RFQs)
  async listOpenRequirements(): Promise<PurchaseRequirement[]> {
    const { data } = await apiClient.get<{ requirements: PurchaseRequirement[] }>(
      '/requirements'
    );
    return data.requirements;
  },

  async listMyRequirements(): Promise<PurchaseRequirement[]> {
    const { data } = await apiClient.get<{ requirements: PurchaseRequirement[] }>(
      '/requirements/mine'
    );
    return data.requirements;
  },

  async createRequirement(payload: {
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
  }): Promise<PurchaseRequirement> {
    const { data } = await apiClient.post<{ requirement: PurchaseRequirement }>(
      '/requirements',
      payload
    );
    return data.requirement;
  },

  async updateRequirementStatus(
    id: string,
    status: PurchaseRequirement['status']
  ): Promise<PurchaseRequirement> {
    const { data } = await apiClient.patch<{ requirement: PurchaseRequirement }>(
      `/requirements/${encodeURIComponent(id)}`,
      { status }
    );
    return data.requirement;
  },

  // Subscription Plans & Payment Config
  async listPlans(): Promise<SubscriptionPlan[]> {
    const { data } = await apiClient.get<{ plans: SubscriptionPlan[] }>('/plans');
    return data.plans;
  },

  async updateAdminPlan(
    id: string,
    payload: Partial<SubscriptionPlan>
  ): Promise<SubscriptionPlan> {
    const { data } = await apiClient.put<{ plan: SubscriptionPlan }>(
      `/admin/plans/${encodeURIComponent(id)}`,
      payload
    );
    return data.plan;
  },

  async requestPlanActivation(
    planId: string,
    notes?: string,
    autoRenew?: boolean
  ): Promise<PlanRequest> {
    const { data } = await apiClient.post<{ planRequest: PlanRequest }>('/plans/request', {
      planId,
      notes,
      autoRenew,
    });
    return data.planRequest;
  },

  async listMyPlanRequests(): Promise<PlanRequest[]> {
    const { data } = await apiClient.get<{ planRequests: PlanRequest[] }>('/plans/my-requests');
    return data.planRequests;
  },

  async listAdminPlanRequests(): Promise<PlanRequest[]> {
    const { data } = await apiClient.get<{ planRequests: PlanRequest[] }>(
      '/admin/plan-requests'
    );
    return data.planRequests;
  },

  async updateAdminPlanRequest(
    id: string,
    payload: { status: PlanRequest['status']; notes?: string }
  ): Promise<PlanRequest> {
    const { data } = await apiClient.patch<{ planRequest: PlanRequest }>(
      `/admin/plan-requests/${encodeURIComponent(id)}`,
      payload
    );
    return data.planRequest;
  },

  async getPublicPaymentConfig(): Promise<PaymentGatewayConfig> {
    const { data } = await apiClient.get<{ paymentConfig: PaymentGatewayConfig }>(
      '/payment-settings'
    );
    return data.paymentConfig;
  },

  async getAdminPaymentConfig(): Promise<PaymentGatewayConfig> {
    const { data } = await apiClient.get<{ paymentConfig: PaymentGatewayConfig }>(
      '/admin/payment-settings'
    );
    return data.paymentConfig;
  },

  async updateAdminPaymentConfig(
    payload: Partial<PaymentGatewayConfig>
  ): Promise<PaymentGatewayConfig> {
    const { data } = await apiClient.put<{ paymentConfig: PaymentGatewayConfig }>(
      '/admin/payment-settings',
      payload
    );
    return data.paymentConfig;
  },
};
