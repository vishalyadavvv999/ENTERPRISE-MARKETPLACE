import { AdminContactInfo, BusinessInquiry } from '../types';
import { apiClient } from './apiClient';

export interface SubmitBusinessInquiryPayload {
  name: string;
  companyName: string;
  phone: string;
  email: string;
  interestedMaterial: string;
  inquiryMessage: string;
  sourcePage?: string;
  auctionCode?: string;
  listingCode?: string;
  website?: string;
}

export const contactService = {
  async getContactInfo(): Promise<AdminContactInfo> {
    const { data } = await apiClient.get<{ contactInfo: AdminContactInfo }>('/contact-info');
    return data.contactInfo;
  },

  async getAdminContactInfo(): Promise<AdminContactInfo> {
    const { data } = await apiClient.get<{ contactInfo: AdminContactInfo }>(
      '/admin/contact-info'
    );
    return data.contactInfo;
  },

  async updateContactInfo(
    updates: Partial<AdminContactInfo>
  ): Promise<AdminContactInfo> {
    const { data } = await apiClient.put<{ contactInfo: AdminContactInfo }>(
      '/admin/contact-info',
      updates
    );
    return data.contactInfo;
  },

  async submitBusinessInquiry(
    payload: SubmitBusinessInquiryPayload
  ): Promise<BusinessInquiry> {
    const { data } = await apiClient.post<{ inquiry: BusinessInquiry }>(
      '/business-inquiries',
      payload
    );
    return data.inquiry;
  },

  async listBusinessInquiries(): Promise<BusinessInquiry[]> {
    const { data } = await apiClient.get<{ inquiries: BusinessInquiry[] }>(
      '/admin/business-inquiries'
    );
    return data.inquiries;
  },

  async updateBusinessInquiry(
    id: string,
    payload: { status?: BusinessInquiry['status']; adminNotes?: string }
  ): Promise<BusinessInquiry> {
    const { data } = await apiClient.patch<{ inquiry: BusinessInquiry }>(
      `/admin/business-inquiries/${encodeURIComponent(id)}`,
      payload
    );
    return data.inquiry;
  },
};
