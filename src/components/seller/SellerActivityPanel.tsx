import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CreditCard,
  FileCheck2,
  Gavel,
  Package,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import { authService } from '../../services/authService';
import { ActivityLog } from '../../types';
import { formatDateTime } from '../../utils/formatters';

type SellerActivityFilter = 'all' | 'listing' | 'enquiry' | 'auction' | 'emd' | 'user';

export const SellerActivityPanel: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<SellerActivityFilter>('all');
  const [search, setSearch] = useState('');

  const fetchActivity = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const items = await authService.getMyActivity();
      setLogs(items);
    } catch (err) {
      setError((err as { message?: string }).message || 'Unable to load activity log.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity]);

  const q = search.trim().toLowerCase();
  const filtered = logs.filter((log) => {
    if (filter !== 'all' && log.entityType !== filter) return false;
    if (!q) return true;
    return (
      log.action.toLowerCase().includes(q) ||
      log.entityId.toLowerCase().includes(q) ||
      log.details.toLowerCase().includes(q)
    );
  });

  const renderIcon = (entityType: ActivityLog['entityType']) => {
    switch (entityType) {
      case 'listing':
        return <Package className="h-4 w-4 text-[#1E4FD6]" />;
      case 'enquiry':
        return <FileCheck2 className="h-4 w-4 text-[#1E4FD6]" />;
      case 'auction':
      case 'bid':
        return <Gavel className="h-4 w-4 text-[#1E4FD6]" />;
      case 'emd':
        return <CreditCard className="h-4 w-4 text-[#1E4FD6]" />;
      case 'user':
        return <UserCheck className="h-4 w-4 text-[#1E4FD6]" />;
      default:
        return <Activity className="h-4 w-4 text-[#1E4FD6]" />;
    }
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F233C]">
            Seller Activity &amp; Compliance Audit Log ({logs.length})
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Real-time chronological record of product publications, stock updates, buyer inquiries, issued quotations, sales orders, bank updates, and settlement payouts.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchActivity}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6] disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Log</span>
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All Events' },
              { id: 'listing', label: 'Listings, Stock & Orders' },
              { id: 'enquiry', label: 'Inquiries & Quotations' },
              { id: 'auction', label: 'Auction Lots' },
              { id: 'emd', label: 'Payouts & Invoices' },
              { id: 'user', label: 'Profile, Bank & KYC' },
            ] as { id: SellerActivityFilter; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === f.id
                  ? 'border-[#0F233C] bg-[#0F233C] text-white'
                  : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#64748B] hover:text-[#0F233C]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by action or code..."
            className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs text-[#64748B]">
          Loading seller activity log...
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-xs text-[#64748B]">
          No activity records match this filter.
        </div>
      ) : (
        <div className="mt-4 divide-y divide-[#E2E8F0]">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F4F6F9]">
                  {renderIcon(item.entityType)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#1E4FD6]">
                      {item.action.replace(/_/g, ' ')}
                    </span>
                    <span className="rounded border border-[#E2E8F0] bg-[#F4F6F9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0F233C]">
                      {item.entityId}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#0F172A]">{item.details}</p>
                </div>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-[#64748B] tabular-nums">
                {formatDateTime(item.createdAt)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
