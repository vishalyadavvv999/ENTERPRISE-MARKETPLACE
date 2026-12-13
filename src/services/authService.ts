import { ActivityLog, AuthResponse, MarketplaceListing, SellerPublicProfile, User, UserRole } from '../types';
import { apiClient, setAccessToken } from './apiClient';

export interface LoginPayload {
  email: string;
  password: string;
  role?: UserRole;
}

export interface RegisterPayload {
  name: string;
  email: string;
  phone: string;
  companyName: string;
  gstin: string;
  pan: string;
  city: string;
  state: string;
  country?: string;
  isExporter?: boolean;
  exportMarkets?: string[];
  iecCode?: string;
  role: 'buyer' | 'seller' | 'both';
  password: string;
  businessType?: string;
}

export interface VerifiedSellerSummary {
  id: string;
  name: string;
  companyName: string;
  city: string;
  state: string;
  country?: string;
  isExporter?: boolean;
  exportMarkets?: string[];
  iecCode?: string;
  gstin: string;
  status: string;
  role: UserRole;
  isFeaturedProfile?: boolean;
  subscriptionPlanName?: string;
  joinedDate: string;
  businessType: string;
  yearEstablished: string;
  aboutCompany: string;
  categoriesHandled: string[];
  activeListingsCount: number;
}

export const authService = {
  async login(payload: LoginPayload): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>('/auth/login', payload);
    setAccessToken(data.token);
    return data;
  },

  async register(payload: RegisterPayload): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>('/auth/register', payload);
    setAccessToken(data.token);
    return data;
  },

  async demoSignIn(role: UserRole): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>('/auth/demo-role', { role });
    setAccessToken(data.token);
    return data;
  },

  async forgotPassword(email: string): Promise<{
    ok: boolean;
    message: string;
    expiresInMinutes: number;
    verificationCodeHint?: string;
  }> {
    const { data } = await apiClient.post<{
      ok: boolean;
      message: string;
      expiresInMinutes: number;
      verificationCodeHint?: string;
    }>('/auth/forgot-password', { email });
    return data;
  },

  async resetPassword(payload: {
    email: string;
    resetCode: string;
    newPassword: string;
  }): Promise<{ ok: boolean; message: string }> {
    const { data } = await apiClient.post<{ ok: boolean; message: string }>(
      '/auth/reset-password',
      payload
    );
    return data;
  },

  async getCurrentSession(): Promise<User | null> {
    try {
      const { data } = await apiClient.get<{ authenticated: boolean; user: User | null }>('/auth/session');
      return data.user ?? null;
    } catch {
      return null;
    }
  },

  async updateProfile(updates: Partial<User>): Promise<User> {
    const { data } = await apiClient.put<{ user: User }>('/users/profile', updates);
    return data.user;
  },

  async updateBankAccount(payload: {
    accountHolderName: string;
    bankName: string;
    accountNumber?: string;
    ifscCode: string;
    branchName?: string;
    accountType: 'current' | 'savings';
    upiId?: string;
  }): Promise<User> {
    const { data } = await apiClient.put<{ user: User }>('/users/bank-account', payload);
    return data.user;
  },

  async getMyActivity(): Promise<ActivityLog[]> {
    const { data } = await apiClient.get<{ activity: ActivityLog[] }>('/auth/activity');
    return data.activity;
  },

  async getSellerPublicProfile(
    sellerId: string
  ): Promise<{ seller: SellerPublicProfile; listings: MarketplaceListing[] }> {
    const { data } = await apiClient.get<{
      seller: SellerPublicProfile;
      listings: MarketplaceListing[];
    }>(`/sellers/${encodeURIComponent(sellerId)}`);
    return data;
  },

  async listVerifiedSellers(): Promise<VerifiedSellerSummary[]> {
    const { data } = await apiClient.get<{ sellers: VerifiedSellerSummary[] }>('/sellers');
    return data.sellers;
  },

  async getWishlist(): Promise<string[]> {
    const { data } = await apiClient.get<{ wishlist: string[] }>('/wishlist');
    return data.wishlist;
  },

  async toggleWishlist(listingId: string): Promise<string[]> {
    const { data } = await apiClient.post<{ wishlist: string[] }>('/wishlist/toggle', { listingId });
    return data.wishlist;
  },

  async syncWishlist(listingIds: string[]): Promise<string[]> {
    const { data } = await apiClient.put<{ wishlist: string[] }>('/wishlist/sync', { listingIds });
    return data.wishlist;
  },

  async logout(): Promise<void> {
    setAccessToken(null);
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Ignore network errors during logout cleanup
    }
  },
};
