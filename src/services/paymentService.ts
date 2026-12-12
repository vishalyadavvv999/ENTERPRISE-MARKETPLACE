import { EmdRecord, TransactionRecord } from '../types';
import { apiClient } from './apiClient';
import { auctionService } from './auctionService';

export const paymentService = {
  async listEmdRecords(): Promise<EmdRecord[]> {
    const bundle = await auctionService.listBundle();
    return bundle.emdRecords;
  },

  async listTransactions(): Promise<TransactionRecord[]> {
    const bundle = await auctionService.listBundle();
    return bundle.transactions;
  },

  async recordEmd(auctionId: string): Promise<EmdRecord> {
    const { data } = await apiClient.post<{ emdRecord: EmdRecord }>(
      `/auctions/${encodeURIComponent(auctionId)}/register`
    );
    return data.emdRecord;
  },
};
