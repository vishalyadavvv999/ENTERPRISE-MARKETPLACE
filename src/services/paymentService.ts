import { EmdRecord, TransactionRecord } from '../types';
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
    const res = await auctionService.registerWithEmd(auctionId);
    return res.emdRecord;
  },
};
