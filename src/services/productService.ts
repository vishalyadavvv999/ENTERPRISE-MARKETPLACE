import { AuctionLot, AuctionStatus, Category } from '../types';
import { INDUSTRIAL_CATEGORIES } from '../data/categories';
import { auctionService } from './auctionService';

export const productService = {
  async listCategories(): Promise<Category[]> {
    return INDUSTRIAL_CATEGORIES;
  },

  async createAssetLot(
    payload: Omit<
      AuctionLot,
      'id' | 'auctionCode' | 'bidHistory' | 'totalBids' | 'registeredBidders' | 'isSampleData'
    >
  ): Promise<AuctionLot> {
    return auctionService.createAuction(payload);
  },

  async updateAssetStatus(id: string, status: AuctionStatus): Promise<void> {
    await auctionService.updateStatus(id, status);
  },
};
