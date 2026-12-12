import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Search } from 'lucide-react';
import { AdminBidEntry, AuctionStatus } from '../../types';
import { formatDateTime, formatINR } from '../../utils/formatters';

interface AdminBidAuditTabProps {
  bids: AdminBidEntry[];
  onRefresh: () => Promise<void>;
}

export const AdminBidAuditTab: React.FC<AdminBidAuditTabProps> = ({ bids, onRefresh }) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AuctionStatus>('all');
  const [refreshing, setRefreshing] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bids.filter((b) => {
      if (statusFilter !== 'all' && b.auctionStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        b.auctionCode.toLowerCase().includes(q) ||
        b.auctionTitle.toLowerCase().includes(q) ||
        b.bidderCode.toLowerCase().includes(q) ||
        b.bidderCompany.toLowerCase().includes(q)
      );
    });
  }, [bids, search, statusFilter]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#E5EAF0] bg-white p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#10243A]">
            Official Auction Bid Audit Log ({filtered.length})
          </h2>
          <p className="text-xs text-[#667085]">
            Chronological bid trail across Official E-Auction lots showing bidder codes, timestamps, and H1 leading status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search lot, bidder code, company..."
              className="h-9 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] pl-9 pr-3 text-xs text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
            />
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

      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: 'All Lots' },
            { id: 'live', label: 'Live' },
            { id: 'completed', label: 'Completed' },
            { id: 'upcoming', label: 'Upcoming' },
          ] as const
        ).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStatusFilter(s.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              statusFilter === s.id
                ? 'border-[#10243A] bg-[#10243A] text-white'
                : 'border-[#E5EAF0] bg-white text-[#172B43] hover:bg-[#F5F7FA]'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#E5EAF0] text-xs text-[#667085]">
              <th className="pb-3 font-medium">Auction Lot</th>
              <th className="pb-3 font-medium">Bidder</th>
              <th className="pb-3 font-medium">Lot Status</th>
              <th className="pb-3 text-right font-medium">Bid Amount</th>
              <th className="pb-3 font-medium pl-4">Standing</th>
              <th className="pb-3 text-right font-medium">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EAF0]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-xs text-[#667085]">
                  No bid entries match the current filter.
                </td>
              </tr>
            ) : (
              filtered.map((b) => (
                <tr key={b.id}>
                  <td className="py-3 pr-4">
                    <Link
                      to={`/auction/${b.auctionId}`}
                      className="font-mono text-xs font-semibold text-[#2457C5] hover:underline"
                    >
                      {b.auctionCode}
                    </Link>
                    <p className="max-w-[220px] truncate text-xs text-[#10243A]">
                      {b.auctionTitle}
                    </p>
                  </td>
                  <td className="py-3 pr-4">
                    <p className="font-mono text-xs font-semibold text-[#10243A]">{b.bidderCode}</p>
                    <p className="text-xs text-[#667085]">{b.bidderCompany}</p>
                  </td>
                  <td className="py-3 text-xs capitalize text-[#172B43]">
                    {b.auctionStatus.replace('_', ' ')}
                  </td>
                  <td className="py-3 text-right font-mono text-xs font-semibold text-[#10243A] tabular-nums">
                    {formatINR(b.amount)}
                  </td>
                  <td className="py-3 pl-4 text-xs">
                    {b.isHighest ? (
                      <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                        H1 Leading
                      </span>
                    ) : (
                      <span className="text-[#667085]">Outbid</span>
                    )}
                  </td>
                  <td className="py-3 text-right font-mono text-xs text-[#667085] tabular-nums">
                    {formatDateTime(b.timestamp)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
