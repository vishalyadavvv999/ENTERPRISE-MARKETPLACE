import { AuctionLot, AuctionStatus, BidEntry, EmdRecord, TransactionRecord } from '../types';
import { apiClient } from './apiClient';

export const auctionService = {
  async listBundle(): Promise<{
    auctions: AuctionLot[];
    emdRecords: EmdRecord[];
    transactions: TransactionRecord[];
  }> {
    const { data } = await apiClient.get<{
      auctions: AuctionLot[];
      emdRecords: EmdRecord[];
      transactions: TransactionRecord[];
    }>('/auctions');
    return data;
  },

  async createAuction(
    payload: Omit<
      AuctionLot,
      'id' | 'auctionCode' | 'bidHistory' | 'totalBids' | 'registeredBidders' | 'isSampleData'
    >
  ): Promise<AuctionLot> {
    const { data } = await apiClient.post<{ auction: AuctionLot }>('/auctions', payload);
    return data.auction;
  },

  async updateStatus(
    id: string,
    status: AuctionStatus,
    rejectionReason?: string
  ): Promise<AuctionLot> {
    const { data } = await apiClient.patch<{ auction: AuctionLot }>(
      `/auctions/${encodeURIComponent(id)}/status`,
      { status, rejectionReason }
    );
    return data.auction;
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/auctions/${encodeURIComponent(id)}`);
  },

  async registerWithEmd(
    id: string,
    paymentMode: 'NEFT / RTGS' | 'Virtual Account' | 'Bank Guarantee' = 'NEFT / RTGS'
  ): Promise<{ auction: AuctionLot; emdRecord: EmdRecord }> {
    const { data } = await apiClient.post<{ auction: AuctionLot; emdRecord: EmdRecord }>(
      `/auctions/${encodeURIComponent(id)}/register`,
      { paymentMode }
    );
    return data;
  },

  async placeBid(id: string, amount: number): Promise<{ auction: AuctionLot; bid: BidEntry }> {
    const { data } = await apiClient.post<{ auction: AuctionLot; bid: BidEntry }>(
      `/auctions/${encodeURIComponent(id)}/bids`,
      { amount }
    );
    return data;
  },
};
