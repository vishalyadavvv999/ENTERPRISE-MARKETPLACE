import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { INITIAL_AUCTIONS } from '../data/mockAuctions';
import type {
  AuctionLot,
  AuctionStatus,
  BidEntry,
  EmdRecord,
  MonetizationSettings,
  SiteConfig,
  TransactionRecord,
} from '../types';
import {
  DEFAULT_MONETIZATION_DOC,
  DEFAULT_SITE_CONFIG_DOC,
  hydrateUserFromFirestore,
  isBootstrappedAdminFbUser,
  logActivityToFirestore,
  makeRecordId,
  requireCurrentFirebaseUser,
  stripUndefined,
  toSafeId,
} from './firestoreCore';

async function isCurrentUserStaff(): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser) return false;
  if (isBootstrappedAdminFbUser(fbUser)) return true;
  const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid)).catch(() => null);
  return Boolean(adminSnap?.exists());
}

async function assertFinancialModulesUnlocked(): Promise<void> {
  const [settingsSnap, siteSnap] = await Promise.all([
    getDoc(doc(db, 'siteConfig', 'settings')).catch(() => null),
    getDoc(doc(db, 'siteConfig', 'main')).catch(() => null),
  ]);
  const settings = (settingsSnap?.exists()
    ? settingsSnap.data()
    : DEFAULT_MONETIZATION_DOC) as MonetizationSettings;
  const siteCfg = (siteSnap?.exists()
    ? siteSnap.data()
    : DEFAULT_SITE_CONFIG_DOC) as SiteConfig;
  if (
    settings.freeLaunchPhase !== false ||
    (!siteCfg.financialModulesEnabled && !settings.financialModulesEnabled)
  ) {
    throw new Error(
      'Payment, escrow, paid promotions, and live auction bidding modules are disabled during the free launch marketplace phase.'
    );
  }
}

export const auctionService = {
  async listBundle(): Promise<{
    auctions: AuctionLot[];
    emdRecords: EmdRecord[];
    transactions: TransactionRecord[];
  }> {
    const fbUser = auth.currentUser;
    const isStaff = await isCurrentUserStaff();

    try {
      let auctions: AuctionLot[] = [];
      let emdRecords: EmdRecord[] = [];
      let transactions: TransactionRecord[] = [];

      if (isStaff) {
        const [aucSnap, emdSnap, txSnap] = await Promise.all([
          getDocs(query(collection(db, 'auctions'), limit(200))),
          getDocs(query(collection(db, 'emdRecords'), limit(200))),
          getDocs(query(collection(db, 'transactions'), limit(200))),
        ]);
        auctions = aucSnap.docs
          .map((d) => d.data() as AuctionLot)
          .filter((a) => !a.isDeleted);
        emdRecords = emdSnap.docs.map((d) => d.data() as EmdRecord);
        transactions = txSnap.docs.map((d) => d.data() as TransactionRecord);
      } else {
        const aucQueries = [
          getDocs(
            query(
              collection(db, 'auctions'),
              where('isDeleted', '==', false),
              where('status', 'in', ['upcoming', 'live', 'completed']),
              limit(150)
            )
          ),
        ];
        if (fbUser) {
          aucQueries.push(
            getDocs(query(collection(db, 'auctions'), where('sellerId', '==', fbUser.uid), limit(100)))
          );
        }
        const aucSnaps = await Promise.all(aucQueries);
        const aucMap = new Map<string, AuctionLot>();
        for (const snap of aucSnaps) {
          snap.docs.forEach((d) => {
            const lot = d.data() as AuctionLot;
            if (!lot.isDeleted) {
              aucMap.set(lot.id || d.id, lot);
            }
          });
        }
        auctions = Array.from(aucMap.values());

        if (fbUser) {
          const [emdSnap, txSnap] = await Promise.all([
            getDocs(query(collection(db, 'emdRecords'), where('userId', '==', fbUser.uid), limit(100))),
            getDocs(query(collection(db, 'transactions'), where('userId', '==', fbUser.uid), limit(100))),
          ]);
          emdRecords = emdSnap.docs.map((d) => d.data() as EmdRecord);
          transactions = txSnap.docs.map((d) => d.data() as TransactionRecord);
        }
      }

      if (auctions.length === 0) {
        const seedSnap = await getDoc(doc(db, 'siteConfig', '_seedMeta')).catch(() => null);
        if (!seedSnap?.exists()) {
          auctions = [...INITIAL_AUCTIONS];
        }
      }

      auctions.sort((a, b) => Date.parse(b.startDate || '') - Date.parse(a.startDate || ''));
      return { auctions, emdRecords, transactions };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'auctions');
    }
  },

  async createAuction(
    payload: Omit<
      AuctionLot,
      'id' | 'auctionCode' | 'bidHistory' | 'totalBids' | 'registeredBidders' | 'isSampleData'
    >
  ): Promise<AuctionLot> {
    const fbUser = requireCurrentFirebaseUser();
    const id = makeRecordId('auc');
    const record: AuctionLot = stripUndefined({
      ...payload,
      id,
      auctionCode: `GEA-${String(Date.now()).slice(-6)}`,
      bidHistory: [],
      totalBids: 0,
      registeredBidders: 0,
      isSampleData: false,
      isDeleted: false,
    });
    try {
      await setDoc(doc(db, 'auctions', id), record);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `auctions/${id}`);
    }
    const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
    await logActivityToFirestore({
      actorId: fbUser.uid,
      actorName: actor?.name || 'Admin',
      actorRole: actor?.role || 'admin',
      activityType: 'AUCTION_LOT_CREATED',
      recordId: id,
      status: 'success',
      action: 'AUCTION_LOT_CREATED',
      entityType: 'auction',
      entityId: id,
      details: `Created auction lot ${record.auctionCode}: "${record.title}".`,
    });
    return record;
  },

  async updateStatus(
    id: string,
    status: AuctionStatus,
    rejectionReason?: string
  ): Promise<AuctionLot> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'auc');
    const ref = doc(db, 'auctions', safeId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Auction lot not found.');
      const existing = snap.data() as AuctionLot;
      const updates = stripUndefined({
        status,
        rejectionReason: rejectionReason ?? existing.rejectionReason,
      });
      await updateDoc(ref, updates);
      const actor = await hydrateUserFromFirestore(fbUser.uid, fbUser).catch(() => null);
      await logActivityToFirestore({
        actorId: fbUser.uid,
        actorName: actor?.name || 'Admin',
        actorRole: actor?.role || 'admin',
        activityType: 'AUCTION_STATUS_UPDATED',
        recordId: safeId,
        status: 'success',
        action: 'AUCTION_STATUS_UPDATED',
        entityType: 'auction',
        entityId: safeId,
        details: `Changed auction ${existing.auctionCode} status to ${status}.`,
      });
      return { ...existing, ...updates };
    } catch (error) {
      if (error instanceof Error && error.message === 'Auction lot not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `auctions/${safeId}`);
    }
  },

  async remove(id: string): Promise<void> {
    const fbUser = requireCurrentFirebaseUser();
    const safeId = toSafeId(id, 'auc');
    try {
      await updateDoc(doc(db, 'auctions', safeId), {
        isDeleted: true,
        deletedAt: new Date().toISOString(),
        deletedBy: fbUser.uid,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `auctions/${safeId}`);
    }
  },

  async registerWithEmd(
    _id: string,
    _paymentMode: 'NEFT / RTGS' | 'Virtual Account' | 'Bank Guarantee' = 'NEFT / RTGS'
  ): Promise<{ auction: AuctionLot; emdRecord: EmdRecord }> {
    await assertFinancialModulesUnlocked();
    throw new Error('Official e-auction registration is hosted externally on www.globaleauctions.in.');
  },

  async placeBid(_id: string, _amount: number): Promise<{ auction: AuctionLot; bid: BidEntry }> {
    await assertFinancialModulesUnlocked();
    throw new Error('Live bidding is hosted exclusively on www.globaleauctions.in.');
  },
};
