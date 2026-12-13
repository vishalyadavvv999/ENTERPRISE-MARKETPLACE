import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ExternalLink, Flag, PauseCircle, RefreshCw, Search, ShieldX, XCircle } from 'lucide-react';
import { ListingReport } from '../../types';
import { formatDateTime } from '../../utils/formatters';

interface AdminReportedListingsTabProps {
  reports: ListingReport[];
  onUpdateReport: (
    id: string,
    payload: {
      status: ListingReport['status'];
      adminNotes?: string;
      rejectListing?: boolean;
      pauseListing?: boolean;
    }
  ) => Promise<ListingReport>;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminReportedListingsTab: React.FC<AdminReportedListingsTabProps> = ({
  reports,
  onUpdateReport,
  onRefresh,
  onNotify,
  onError,
}) => {
  const [filter, setFilter] = useState<'all' | ListingReport['status']>('all');
  const [search, setSearch] = useState('');
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (!q) return true;
      return (
        r.listingCode.toLowerCase().includes(q) ||
        r.listingTitle.toLowerCase().includes(q) ||
        r.sellerCompany.toLowerCase().includes(q) ||
        r.reporterName.toLowerCase().includes(q) ||
        r.reporterEmail.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q)
      );
    });
  }, [reports, filter, search]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleDecision = async (
    report: ListingReport,
    payload: {
      status: ListingReport['status'];
      rejectListing?: boolean;
      pauseListing?: boolean;
    },
    successLabel: string
  ) => {
    setBusyId(report.id);
    try {
      const adminNotes =
        notesMap[report.id] !== undefined ? notesMap[report.id] : report.adminNotes || '';
      await onUpdateReport(report.id, {
        ...payload,
        adminNotes,
      });
      onNotify(`${report.listingCode}: ${successLabel}`);
    } catch (err) {
      onError((err as { message?: string }).message || 'Unable to update report.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F233C]">
            Reported Ads &amp; Fraud Queue ({filtered.length})
          </h2>
          <p className="text-xs text-[#64748B]">
            Review buyer abuse flags for inaccurate pricing, spam, or suspicious listings and take immediate moderation action.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search listing, seller, reporter..."
              className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-9 pr-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefresh}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 text-xs font-semibold text-[#0F172A] hover:bg-[#F4F6F9] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `All (${reports.length})` },
            { id: 'open', label: `Open (${reports.filter((r) => r.status === 'open').length})` },
            { id: 'action_taken', label: 'Action Taken' },
            { id: 'dismissed', label: 'Dismissed' },
            { id: 'reviewed', label: 'Reviewed' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              filter === tab.id
                ? 'border-[#0F233C] bg-[#0F233C] text-white'
                : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F4F6F9]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] py-12 text-center text-xs text-[#64748B]">
          No reported listings match the current filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const noteValue = notesMap[r.id] !== undefined ? notesMap[r.id] : r.adminNotes || '';
            const statusClasses =
              r.status === 'open'
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : r.status === 'action_taken'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : r.status === 'dismissed'
                    ? 'border-slate-200 bg-slate-100 text-slate-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800';

            return (
              <div
                key={r.id}
                className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#1E4FD6]">
                        <Flag className="h-3.5 w-3.5" />
                        {r.listingCode}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold capitalize ${statusClasses}`}
                      >
                        {r.status.replace('_', ' ')}
                      </span>
                      <span className="rounded-sm border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#0F172A]">
                        {r.reason}
                      </span>
                    </div>
                    <Link
                      to={`/listing/${r.listingId}`}
                      className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-[#0F233C] hover:text-[#1E4FD6] hover:underline"
                    >
                      <span>{r.listingTitle}</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      Seller: <span className="font-medium text-[#0F172A]">{r.sellerCompany}</span> ·
                      Reported by <span className="font-medium text-[#0F172A]">{r.reporterName}</span> (
                      {r.reporterEmail}) · {formatDateTime(r.createdAt)}
                    </p>
                  </div>
                </div>

                {r.details && (
                  <p className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]">
                    {r.details}
                  </p>
                )}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={noteValue}
                    onChange={(e) =>
                      setNotesMap((prev) => ({ ...prev, [r.id]: e.target.value }))
                    }
                    placeholder="Admin resolution / moderation note..."
                    className="h-9 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs text-[#0F172A]"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() =>
                        handleDecision(r, { status: 'dismissed' }, 'Report dismissed.')
                      }
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] hover:bg-slate-100 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5 text-[#64748B]" />
                      <span>Dismiss</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() =>
                        handleDecision(
                          r,
                          { status: 'action_taken', pauseListing: true },
                          'Listing paused.'
                        )
                      }
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                    >
                      <PauseCircle className="h-3.5 w-3.5" />
                      <span>Pause Ad</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() =>
                        handleDecision(
                          r,
                          { status: 'action_taken', rejectListing: true },
                          'Listing rejected and hidden.'
                        )
                      }
                      className="inline-flex h-9 items-center gap-1 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      <ShieldX className="h-3.5 w-3.5" />
                      <span>Reject Ad</span>
                    </button>
                    {r.status === 'open' && (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() =>
                          handleDecision(r, { status: 'reviewed' }, 'Marked reviewed.')
                        }
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Mark Reviewed</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
