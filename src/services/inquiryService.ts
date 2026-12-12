import { ProductInquiry } from '../types';
import { apiClient } from './apiClient';

export interface CreateInquiryPayload {
  listingId: string;
  buyerName?: string;
  buyerCompany?: string;
  buyerPhone?: string;
  buyerEmail?: string;
  quantityRequired?: string;
  offerPrice?: number;
  message: string;
}

export const inquiryService = {
  async send(payload: CreateInquiryPayload): Promise<ProductInquiry> {
    const { data } = await apiClient.post<{ inquiry: ProductInquiry }>('/inquiries', payload);
    return data.inquiry;
  },

  async listSent(): Promise<ProductInquiry[]> {
    const { data } = await apiClient.get<{ inquiries: ProductInquiry[] }>('/inquiries/sent');
    return data.inquiries;
  },

  async listReceived(): Promise<ProductInquiry[]> {
    const { data } = await apiClient.get<{ inquiries: ProductInquiry[] }>('/inquiries/received');
    return data.inquiries;
  },

  async reply(
    id: string,
    payload: { replyMessage: string; status?: 'replied' | 'closed' }
  ): Promise<ProductInquiry> {
    const { data } = await apiClient.patch<{ inquiry: ProductInquiry }>(
      `/inquiries/${encodeURIComponent(id)}`,
      payload
    );
    return data.inquiry;
  },
};
