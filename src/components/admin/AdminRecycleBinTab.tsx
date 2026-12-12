import React, { useState } from 'react';
import { FileSpreadsheet, Gavel, RefreshCw, RotateCcw, Store, Trash2 } from 'lucide-react';
import { RecycleBinBundle } from '../../services/adminService';
import { formatDateTime } from '../../utils/formatters';

interface AdminRecycleBinTabProps {
  recycleBin: RecycleBinBundle;
  onRestore: (type: 'catalogue' | 'auction' | 'listing', id: string) => Promise<void>;
  onPurge: (type: 'catalogue' | 'auction' | 'listing', id: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminRecycleBinTab: React.FC<AdminRecycleBinTabProps> = ({
  recycleBin,
  onRestore,
  onPurge,
  onRefresh,
  onNotify,
  onError,
}) => {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmPurgeKey, setConfirmPurgeKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const totalItems =
    recycleBin.catalogues.length + recycleBin.auctions.length + recycleBin.listings.length;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleRestore = async (
    type: 'catalogue' | 'auction' | 'listing',
    id: string,
    label: string
  ) => {
    const key = `${type}:${id}`;
    setBusyKey(key);
    try {
      await onRestore(type, id);
      onNotify(`Restored "${label}" from Recycle Bin.`);
    } catch (err) {
      onError((err as { message?: string }).message || 'Unable to restore item.');
    } finally {
      setBusyKey(null);
      setConfirmPurgeKey(null);
    }
  };

  const handlePurge = async (
    type: 'catalogue' | 'auction' | 'listing',
    id: string,
    label: string
  ) => {
    const key = `${type}:${id}`;
    if (confirmPurgeKey !== key) {
      setConfirmPurgeKey(key);
      return;
    }
    setBusyKey(key);
    try {
      await onPurge(type, id);
      onNotify(`Permanently deleted "${label}".`);
    } catch (err) {
      onError((err as { message?: string }).message || 'Unable to permanently delete item.');
    } finally {
      setBusyKey(null);
      setConfirmPurgeKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Recycle Bin &amp; Recovery ({totalItems})
            </h2>
            <p className="text-xs text-[#667085]">
              Soft-deleted catalogues, official auction lots, and marketplace listings can be restored cleanly or permanently purged.
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefresh}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5EAF0] px-3 text-xs font-semibold text-[#172B43] hover:bg-[#F5F7FA] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Catalogues */}
      <div className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold text-[#10243A]">
          <FileSpreadsheet className="h-4 w-4 text-[#2457C5]" />
          <span>Deleted Auction Catalogues ({recycleBin.catalogues.length})</span>
        </h3>
        {recycleBin.catalogues.length === 0 ? (
          <p className="py-4 text-xs text-[#667085]">No deleted catalogues in Recycle Bin.</p>
        ) : (
          <div className="divide-y divide-[#E5EAF0]">
            {recycleBin.catalogues.map((cat) => {
              const key = `catalogue:${cat.id}`;
              const label = cat.auctionTitle || cat.originalFileName;
              return (
                <div
                  key={cat.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#10243A]">{label}</p>
                    <p className="text-[#667085]">
                      {cat.companyName || 'Global E-Auction'} · {cat.lots.length} lots · Deleted{' '}
                      {cat.deletedAt ? formatDateTime(cat.deletedAt) : 'Recently'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyKey === key}
                      onClick={() => handleRestore('catalogue', cat.id, label)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === key}
                      onClick={() => handlePurge('catalogue', cat.id, label)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold disabled:opacity-50 ${
                        confirmPurgeKey === key
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'border border-red-200 text-red-700 hover:bg-red-50'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{confirmPurgeKey === key ? 'Confirm Purge' : 'Permanent Delete'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Official Auction Lots */}
      <div className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold text-[#10243A]">
          <Gavel className="h-4 w-4 text-[#2457C5]" />
          <span>Deleted Official Auction Lots ({recycleBin.auctions.length})</span>
        </h3>
        {recycleBin.auctions.length === 0 ? (
          <p className="py-4 text-xs text-[#667085]">No deleted auction lots in Recycle Bin.</p>
        ) : (
          <div className="divide-y divide-[#E5EAF0]">
            {recycleBin.auctions.map((lot) => {
              const key = `auction:${lot.id}`;
              return (
                <div
                  key={lot.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#10243A]">
                      <span className="font-mono text-[#2457C5]">{lot.auctionCode}</span> ·{' '}
                      {lot.title}
                    </p>
                    <p className="text-[#667085]">
                      {lot.sellerName} · {lot.location} · Deleted{' '}
                      {lot.deletedAt ? formatDateTime(lot.deletedAt) : 'Recently'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyKey === key}
                      onClick={() => handleRestore('auction', lot.id, lot.auctionCode)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === key}
                      onClick={() => handlePurge('auction', lot.id, lot.auctionCode)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold disabled:opacity-50 ${
                        confirmPurgeKey === key
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'border border-red-200 text-red-700 hover:bg-red-50'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{confirmPurgeKey === key ? 'Confirm Purge' : 'Permanent Delete'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Marketplace Listings */}
      <div className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold text-[#10243A]">
          <Store className="h-4 w-4 text-[#2457C5]" />
          <span>Deleted Marketplace Listings ({recycleBin.listings.length})</span>
        </h3>
        {recycleBin.listings.length === 0 ? (
          <p className="py-4 text-xs text-[#667085]">No deleted marketplace listings in Recycle Bin.</p>
        ) : (
          <div className="divide-y divide-[#E5EAF0]">
            {recycleBin.listings.map((ad) => {
              const key = `listing:${ad.id}`;
              return (
                <div
                  key={ad.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#10243A]">
                      <span className="font-mono text-[#2457C5]">{ad.listingCode}</span> · {ad.title}
                    </p>
                    <p className="text-[#667085]">
                      {ad.sellerCompany} · {ad.city} · Deleted{' '}
                      {ad.deletedAt ? formatDateTime(ad.deletedAt) : 'Recently'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyKey === key}
                      onClick={() => handleRestore('listing', ad.id, ad.listingCode)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === key}
                      onClick={() => handlePurge('listing', ad.id, ad.listingCode)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold disabled:opacity-50 ${
                        confirmPurgeKey === key
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'border border-red-200 text-red-700 hover:bg-red-50'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{confirmPurgeKey === key ? 'Confirm Purge' : 'Permanent Delete'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
