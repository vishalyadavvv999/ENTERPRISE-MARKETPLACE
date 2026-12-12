import {
  AttachmentFile,
  ListingCondition,
  ListingReport,
  ListingType,
  MarketplaceListing,
  SpecificationItem,
} from '../types';
import { apiClient } from './apiClient';

export interface ListingFilterParams {
  q?: string;
  productName?: string;
  category?: string;
  subcategory?: string;
  materialType?: string;
  manufacturer?: string;
  supplierType?: string;
  city?: string;
  state?: string;
  country?: string;
  currency?: string;
  tradeTerms?: string;
  exporterOnly?: boolean;
  listingType?: string;
  condition?: string;
  conditionGroup?: 'new' | 'used' | 'scrap' | string;
  sellerId?: string;
  featured?: boolean;
  sponsored?: boolean;
  verified?: boolean;
  status?: 'active' | 'sold' | 'paused' | 'draft' | 'all';
  moderationStatus?: 'approved' | 'pending' | 'rejected' | 'all';
  minPrice?: number;
  maxPrice?: number;
  minQuantity?: number;
  maxMoq?: number;
  recentDays?: number;
  sort?: 'relevance' | 'latest' | 'price_asc' | 'price_desc' | 'most_viewed';
}

export interface CreateListingPayload {
  title: string;
  categorySlug: string;
  subcategory?: string;
  materialType?: string;
  manufacturer?: string;
  supplierType?: string;
  listingType?: ListingType;
  condition: ListingCondition;
  price: number;
  priceUnit: string;
  negotiable: boolean;
  quantity: number;
  unit: string;
  city: string;
  state: string;
  country?: string;
  countryOfOrigin?: string;
  location: string;
  hsnCode?: string;
  hsCode?: string;
  moq?: number;
  deliveryLeadTime?: string;
  currency?: string;
  tradeTerms?: MarketplaceListing['tradeTerms'];
  gstNumber?: string;
  gstApplicable?: boolean;
  showPhonePublicly?: boolean;
  showEmailPublicly?: boolean;
  allowWhatsappContact?: boolean;
  description: string;
  specifications: SpecificationItem[];
  images: string[];
  documents?: AttachmentFile[];
  sku?: string;
  minStockAlert?: number;
  status?: 'active' | 'draft';
}

export type UpdateListingPayload = Partial<
  Pick<
    MarketplaceListing,
    | 'title'
    | 'categorySlug'
    | 'subcategory'
    | 'materialType'
    | 'manufacturer'
    | 'supplierType'
    | 'condition'
    | 'description'
    | 'price'
    | 'priceUnit'
    | 'quantity'
    | 'unit'
    | 'city'
    | 'state'
    | 'country'
    | 'countryOfOrigin'
    | 'location'
    | 'hsnCode'
    | 'hsCode'
    | 'moq'
    | 'deliveryLeadTime'
    | 'currency'
    | 'tradeTerms'
    | 'gstApplicable'
    | 'negotiable'
    | 'showPhonePublicly'
    | 'showEmailPublicly'
    | 'allowWhatsappContact'
    | 'specifications'
    | 'images'
    | 'documents'
    | 'sku'
    | 'minStockAlert'
    | 'status'
    | 'featured'
    | 'isSponsored'
    | 'isHomepagePromoted'
    | 'moderationStatus'
    | 'moderationNote'
    | 'expiresAt'
  >
>;

export const listingService = {
  async list(params?: ListingFilterParams): Promise<MarketplaceListing[]> {
    const { data } = await apiClient.get<{ listings: MarketplaceListing[] }>('/listings', {
      params,
    });
    return data.listings;
  },

  async getById(id: string, trackView = true): Promise<MarketplaceListing> {
    const { data } = await apiClient.get<{ listing: MarketplaceListing }>(
      `/listings/${encodeURIComponent(id)}`,
      { params: { trackView: trackView ? 'true' : 'false' } }
    );
    return data.listing;
  },

  async create(payload: CreateListingPayload): Promise<MarketplaceListing> {
    const { data } = await apiClient.post<{ listing: MarketplaceListing }>('/listings', payload);
    return data.listing;
  },

  async createBulk(rows: CreateListingPayload[]): Promise<{
    created: MarketplaceListing[];
    errors: { rowIndex: number; message: string }[];
    createdCount: number;
    errorCount: number;
  }> {
    const { data } = await apiClient.post<{
      created: MarketplaceListing[];
      errors: { rowIndex: number; message: string }[];
      createdCount: number;
      errorCount: number;
    }>('/listings/bulk', { rows });
    return data;
  },

  async update(id: string, updates: UpdateListingPayload): Promise<MarketplaceListing> {
    const { data } = await apiClient.patch<{ listing: MarketplaceListing }>(
      `/listings/${encodeURIComponent(id)}`,
      updates
    );
    return data.listing;
  },

  async renew(id: string): Promise<MarketplaceListing> {
    const { data } = await apiClient.post<{ listing: MarketplaceListing }>(
      `/listings/${encodeURIComponent(id)}/renew`
    );
    return data.listing;
  },

  async report(
    id: string,
    payload: {
      reason: string;
      details: string;
      reporterName?: string;
      reporterEmail?: string;
    }
  ): Promise<ListingReport> {
    const { data } = await apiClient.post<{ report: ListingReport }>(
      `/listings/${encodeURIComponent(id)}/report`,
      payload
    );
    return data.report;
  },

  async remove(id: string, permanent = false): Promise<void> {
    await apiClient.delete(`/listings/${encodeURIComponent(id)}`, {
      params: permanent ? { permanent: 'true' } : undefined,
    });
  },
};
