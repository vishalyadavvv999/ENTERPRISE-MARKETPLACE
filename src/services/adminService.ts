import {
  AccountStatus,
  ActivityLog,
  AdminBidEntry,
  AuctionLot,
  BusinessInquiry,
  CatalogueImport,
  Category,
  EmdRecord,
  ListingReport,
  MarketplaceListing,
  MonetizationSettings,
  NotificationItem,
  ProductInquiry,
  PurchaseRequirement,
  Quotation,
  SiteConfig,
  User,
  UserRole,
  UserSession,
  VerificationRequest,
} from '../types';
import { apiClient } from './apiClient';

export interface AdminOverviewStats {
  totalUsers: number;
  buyersCount: number;
  buyersOnlyCount?: number;
  sellersCount: number;
  sellersOnlyCount?: number;
  bothCount?: number;
  currentlyActiveUsers?: number;
  todaysLogins?: number;
  newRegistrationsToday?: number;
  suspendedUsersCount?: number;
  verifiedBusinesses: number;
  activeListings: number;
  pendingListingApprovals?: number;
  rejectedListingsCount?: number;
  totalListings: number;
  totalInquiries: number;
  productInquiriesCount?: number;
  businessInquiriesCount?: number;
  buyingRequirementsCount?: number;
  openRequirementsCount?: number;
  reportedListingsOpen?: number;
  reportedListingsTotal?: number;
  totalQuotations: number;
  upcomingAuctions: number;
  liveAuctions: number;
  completedAuctions: number;
  pendingApprovalAuctions?: number;
  pendingCatalogueApprovals?: number;
  auctionLeadsTotal: number;
  auctionLeadsNew: number;
  pendingVerifications: number;
  logisticsPending: number;
  premiumMembers: number;
  emdPendingCount?: number;
  emdVerifiedCount?: number;
  emdRefundedCount?: number;
  emdTotalVerifiedINR?: number;
  verifiedRevenueINR?: number;
  pendingSettlementINR?: number;
}

export interface AdminTrendPoint {
  date: string;
  label: string;
  count: number;
}

export interface AdminOverviewResponse {
  stats: AdminOverviewStats;
  activeSessionUserIds?: string[];
  categoryDistribution: { category: string; count: number }[];
  recentRegistrations?: User[];
  recentActivity?: ActivityLog[];
  registrationTrends?: AdminTrendPoint[];
  listingTrends?: AdminTrendPoint[];
  settings?: MonetizationSettings;
  siteConfig?: SiteConfig;
}

export interface AdminEnrichedUser extends User {
  productsPosted?: number;
  enquiriesSent?: number;
  enquiriesReceived?: number;
  businessActivityCount?: number;
  isCurrentlyActive?: boolean;
  activeSessionsCount?: number;
}

export interface AdminUserDetailProfile {
  user: AdminEnrichedUser;
  listings: MarketplaceListing[];
  sentInquiries: ProductInquiry[];
  receivedInquiries: ProductInquiry[];
  requirements: PurchaseRequirement[];
  quotations: Quotation[];
  verifications: VerificationRequest[];
  sessions: UserSession[];
  activityLogs: ActivityLog[];
}

export interface AdminMarketplaceOverview {
  listings: MarketplaceListing[];
  categories: Category[];
  requirements: PurchaseRequirement[];
  productInquiries: ProductInquiry[];
  businessInquiries: BusinessInquiry[];
  quotations: Quotation[];
  reports: ListingReport[];
}

export interface ActivityLogFilterParams {
  limit?: number;
  userId?: string;
  company?: string;
  activityType?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
}

export interface RecycleBinBundle {
  catalogues: CatalogueImport[];
  auctions: AuctionLot[];
  listings: MarketplaceListing[];
}

export const adminService = {
  async getSettings(): Promise<MonetizationSettings> {
    const { data } = await apiClient.get<{ settings: MonetizationSettings }>('/settings');
    return data.settings;
  },

  async updateSettings(updates: Partial<MonetizationSettings>): Promise<MonetizationSettings> {
    const { data } = await apiClient.put<{ settings: MonetizationSettings }>(
      '/admin/settings',
      updates
    );
    return data.settings;
  },

  async getSiteConfig(): Promise<SiteConfig> {
    const { data } = await apiClient.get<{ siteConfig: SiteConfig }>('/site-config');
    return data.siteConfig;
  },

  async updateSiteConfig(updates: Partial<SiteConfig>): Promise<SiteConfig> {
    const { data } = await apiClient.put<{ siteConfig: SiteConfig }>(
      '/admin/site-config',
      updates
    );
    return data.siteConfig;
  },

  async getOverview(): Promise<AdminOverviewResponse> {
    const { data } = await apiClient.get<AdminOverviewResponse>('/admin/overview');
    return data;
  },

  async listUsers(): Promise<AdminEnrichedUser[]> {
    const { data } = await apiClient.get<{ users: AdminEnrichedUser[] }>('/admin/users');
    return data.users;
  },

  async getUserProfile(userId: string): Promise<AdminUserDetailProfile> {
    const { data } = await apiClient.get<AdminUserDetailProfile>(
      `/admin/users/${encodeURIComponent(userId)}/profile`
    );
    return data;
  },

  async updateUserStatus(userId: string, status: AccountStatus): Promise<User> {
    const { data } = await apiClient.patch<{ user: User }>(
      `/admin/users/${encodeURIComponent(userId)}/status`,
      { status }
    );
    return data.user;
  },

  async restoreUser(userId: string): Promise<User> {
    const { data } = await apiClient.post<{ user: User }>(
      `/admin/users/${encodeURIComponent(userId)}/restore`
    );
    return data.user;
  },

  async updateUserRoleAndPermissions(
    userId: string,
    role: UserRole,
    permissions: string[]
  ): Promise<User> {
    const { data } = await apiClient.patch<{ user: User }>(
      `/admin/users/${encodeURIComponent(userId)}/role`,
      { role, permissions }
    );
    return data.user;
  },

  async listSessions(): Promise<UserSession[]> {
    const { data } = await apiClient.get<{ sessions: UserSession[] }>('/admin/sessions');
    return data.sessions;
  },

  async updateEmdStatus(
    emdId: string,
    status: EmdRecord['status'],
    notes?: string
  ): Promise<EmdRecord> {
    const { data } = await apiClient.patch<{ emdRecord: EmdRecord }>(
      `/admin/emd/${encodeURIComponent(emdId)}`,
      { status, notes }
    );
    return data.emdRecord;
  },

  async listBids(): Promise<AdminBidEntry[]> {
    const { data } = await apiClient.get<{ bids: AdminBidEntry[] }>('/admin/bids');
    return data.bids;
  },

  async listActivityLogs(limit = 200): Promise<ActivityLog[]> {
    const { data } = await apiClient.get<{ logs: ActivityLog[] }>(
      `/admin/activity-logs?limit=${limit}`
    );
    return data.logs;
  },

  async listFilteredActivityLogs(filters: ActivityLogFilterParams): Promise<ActivityLog[]> {
    const { data } = await apiClient.get<{ logs: ActivityLog[] }>('/admin/activity-logs', {
      params: filters,
    });
    return data.logs;
  },

  async getMarketplaceOverview(): Promise<AdminMarketplaceOverview> {
    const { data } = await apiClient.get<AdminMarketplaceOverview>('/admin/marketplace-overview');
    return data;
  },

  async updateRequirementStatus(
    id: string,
    status: PurchaseRequirement['status']
  ): Promise<PurchaseRequirement> {
    const { data } = await apiClient.patch<{ requirement: PurchaseRequirement }>(
      `/admin/requirements/${encodeURIComponent(id)}`,
      { status }
    );
    return data.requirement;
  },

  async deleteRequirement(id: string): Promise<void> {
    await apiClient.delete(`/admin/requirements/${encodeURIComponent(id)}`);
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

  async listCategories(): Promise<Category[]> {
    const { data } = await apiClient.get<{ categories: Category[] }>('/categories');
    return data.categories;
  },

  async createCategory(payload: Omit<Category, 'id' | 'lotCount'> & { lotCount?: number }): Promise<Category> {
    const { data } = await apiClient.post<{ category: Category }>('/admin/categories', payload);
    return data.category;
  },

  async updateCategory(id: string, updates: Partial<Category>): Promise<Category> {
    const { data } = await apiClient.patch<{ category: Category }>(
      `/admin/categories/${encodeURIComponent(id)}`,
      updates
    );
    return data.category;
  },

  async deleteCategory(id: string): Promise<void> {
    await apiClient.delete(`/admin/categories/${encodeURIComponent(id)}`);
  },

  async listListingReports(): Promise<ListingReport[]> {
    const { data } = await apiClient.get<{ reports: ListingReport[] }>('/admin/listing-reports');
    return data.reports;
  },

  async updateListingReport(
    id: string,
    payload: {
      status: ListingReport['status'];
      adminNotes?: string;
      rejectListing?: boolean;
      pauseListing?: boolean;
    }
  ): Promise<ListingReport> {
    const { data } = await apiClient.patch<{ report: ListingReport }>(
      `/admin/listing-reports/${encodeURIComponent(id)}`,
      payload
    );
    return data.report;
  },

  async getRecycleBin(): Promise<RecycleBinBundle> {
    const { data } = await apiClient.get<RecycleBinBundle>('/admin/recycle-bin');
    return data;
  },

  async restoreFromRecycleBin(
    type: 'catalogue' | 'auction' | 'listing',
    id: string
  ): Promise<void> {
    await apiClient.post('/admin/recycle-bin/restore', { type, id });
  },

  async purgeFromRecycleBin(
    type: 'catalogue' | 'auction' | 'listing',
    id: string
  ): Promise<void> {
    await apiClient.delete(
      `/admin/recycle-bin/${encodeURIComponent(type)}/${encodeURIComponent(id)}`
    );
  },
};
