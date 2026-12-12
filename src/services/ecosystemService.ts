import {
  AuctionFormat,
  AuctionLead,
  AuctionLot,
  BusinessInquiry,
  CatalogueImport,
  EcosystemOverviewData,
  EnquiryFollowUp,
  MarketplaceListing,
  NotificationItem,
  ProductInquiry,
  UserRole,
} from '../types';
import { apiClient } from './apiClient';

export interface AuctionSubmissionBundle {
  listing: MarketplaceListing;
  lead: AuctionLead | null;
  catalogue: CatalogueImport | null;
  auction: AuctionLot | null;
}

export interface UnifiedEnquiryItem {
  kind: 'product' | 'business';
  id: string;
  code: string;
  subjectTitle: string;
  sourceModule: string;
  customerName: string;
  customerCompany: string;
  customerPhone: string;
  customerEmail: string;
  targetOwner: string;
  message: string;
  replyMessage: string;
  status: string;
  assignedTo: string;
  followUps: EnquiryFollowUp[];
  createdAt: string;
  raw: ProductInquiry | BusinessInquiry;
}

export interface EnquiriesHubResponse {
  enquiries: UnifiedEnquiryItem[];
  summary: {
    total: number;
    productCount: number;
    businessCount: number;
    openCount: number;
    inProgressCount: number;
    resolvedCount: number;
    totalFollowUps: number;
  };
}

export const ecosystemService = {
  async listNotifications(): Promise<NotificationItem[]> {
    const { data } = await apiClient.get<{ notifications: NotificationItem[] }>('/notifications');
    return data.notifications;
  },

  async markNotificationRead(id: string): Promise<void> {
    await apiClient.patch(`/notifications/${encodeURIComponent(id)}/read`);
  },

  async markAllNotificationsRead(): Promise<void> {
    await apiClient.post('/notifications/read-all');
  },

  async broadcastNotification(payload: {
    title: string;
    message: string;
    targetRoute?: string;
    recipientRoles?: UserRole[];
  }): Promise<NotificationItem> {
    const { data } = await apiClient.post<{ notification: NotificationItem }>(
      '/admin/notifications/broadcast',
      payload
    );
    return data.notification;
  },

  async submitListingForAuction(
    listingId: string,
    payload: {
      auctionTypeRequested?: string;
      expectedValue?: string;
      note?: string;
    }
  ): Promise<{ listing: MarketplaceListing; lead: AuctionLead }> {
    const { data } = await apiClient.post<{ listing: MarketplaceListing; lead: AuctionLead }>(
      `/listings/${encodeURIComponent(listingId)}/submit-for-auction`,
      payload
    );
    return data;
  },

  async listAuctionSubmissions(): Promise<AuctionSubmissionBundle[]> {
    const { data } = await apiClient.get<{ submissions: AuctionSubmissionBundle[] }>(
      '/admin/auction-submissions'
    );
    return data.submissions;
  },

  async reviewAuctionSubmission(
    listingId: string,
    payload: { action: 'under_review' | 'approved' | 'rejected'; note?: string }
  ): Promise<MarketplaceListing> {
    const { data } = await apiClient.patch<{ listing: MarketplaceListing }>(
      `/admin/auction-submissions/${encodeURIComponent(listingId)}/review`,
      payload
    );
    return data.listing;
  },

  async approveSubmissionToCatalogue(
    listingId: string,
    payload: {
      auctionTitle?: string;
      auctionFormat?: AuctionFormat;
      startingPrice?: number;
      minIncrement?: number;
      preBidEmd?: number;
      startDate?: string;
      closingDate?: string;
      publishImmediately?: boolean;
      publishStatus?: 'upcoming' | 'live';
      note?: string;
    }
  ): Promise<{
    listing: MarketplaceListing;
    catalogue: CatalogueImport;
    auction: AuctionLot | null;
  }> {
    const { data } = await apiClient.post<{
      listing: MarketplaceListing;
      catalogue: CatalogueImport;
      auction: AuctionLot | null;
    }>(
      `/admin/auction-submissions/${encodeURIComponent(listingId)}/approve-to-catalogue`,
      payload
    );
    return data;
  },

  async fetchEnquiriesHub(): Promise<EnquiriesHubResponse> {
    const { data } = await apiClient.get<EnquiriesHubResponse>('/admin/enquiries-hub');
    return data;
  },

  async addEnquiryFollowUp(
    kind: 'product' | 'business',
    id: string,
    payload: { note: string; status?: string; assignedTo?: string }
  ): Promise<{ inquiry: ProductInquiry | BusinessInquiry; followUp: EnquiryFollowUp }> {
    const { data } = await apiClient.post<{
      inquiry: ProductInquiry | BusinessInquiry;
      followUp: EnquiryFollowUp;
    }>(`/enquiries/${kind}/${encodeURIComponent(id)}/follow-up`, payload);
    return data;
  },

  async fetchEcosystemOverview(): Promise<EcosystemOverviewData> {
    const { data } = await apiClient.get<{ overview: EcosystemOverviewData }>(
      '/admin/ecosystem-overview'
    );
    return data.overview;
  },
};
