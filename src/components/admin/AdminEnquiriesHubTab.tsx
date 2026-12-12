import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  Send,
  UserCheck,
} from 'lucide-react';
import { EnquiriesHubResponse } from '../../services/ecosystemService';
import { formatDateTime } from '../../utils/formatters';

interface AdminEnquiriesHubTabProps {
  hub: EnquiriesHubResponse | null;
  onRefresh: () => Promise<void>;
  onAddFollowUp: (
    kind: 'product' | 'business',
    id: string,
    payload: { note: string; status?: string; assignedTo?: string }
  ) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminEnquiriesHubTab: React.FC<AdminEnquiriesHubTabProps> = ({
  hub,
  onRefresh,
  onAddFollowUp,
  onNotify,
  onError,
}) => {
  const [kindFilter, setKindFilter] = useState<'all' | 'product' | 'business'>('all');
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [followUpDrafts, setFollowUpDrafts] = useState<
    Record<string, { note: string; status: string; assignedTo: string }>
  >({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const items = hub?.enquiries || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (moduleFilter !== 'all' && item.sourceModule !== moduleFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.customerName.toLowerCase().includes(q) ||
        item.customerCompany.toLowerCase().includes(q) ||
        item.subjectTitle.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q) ||
        (item.assignedTo || '').toLowerCase().includes(q)
      );
    });
  }, [items, kindFilter, moduleFilter, statusFilter, search]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const getDraft = (key: string, currentStatus: string, currentAssigned: string) =>
    followUpDrafts[key] || {
      note: '',
      status: currentStatus,
      assignedTo: currentAssigned || '',
    };

  const handleSubmitFollowUp = async (
    e: React.FormEvent,
    kind: 'product' | 'business',
    id: string,
    currentStatus: string,
    currentAssigned: string
  ) => {
    e.preventDefault();
    const key = `${kind}:${id}`;
    const draft = getDraft(key, currentStatus, currentAssigned);
    if (!draft.note.trim()) {
      onError('Enter a follow-up note before saving.');
      return;
    }
    setSavingKey(key);
    try {
      await onAddFollowUp(kind, id, {
        note: draft.note.trim(),
        status: draft.status,
        assignedTo: draft.assignedTo.trim() || undefined,
      });
      setFollowUpDrafts((prev) => ({
        ...prev,
        [key]: { note: '', status: draft.status, assignedTo: draft.assignedTo },
      }));
      onNotify('Follow-up timeline updated and persisted.');
    } catch (err) {
      onError((err as { message?: string }).message || 'Unable to log enquiry follow-up.');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-7">
        <div className="rounded-xl border border-[#E5EAF0] bg-white p-4">
          <p className="text-[11px] font-medium text-[#667085]">Combined Enquiries</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#10243A] tabular-nums">
            {hub?.summary.total ?? items.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5EAF0] bg-white p-4">
          <p className="text-[11px] font-medium text-[#667085]">Marketplace Inquiries</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#2457C5] tabular-nums">
            {hub?.summary.productCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5EAF0] bg-white p-4">
          <p className="text-[11px] font-medium text-[#667085]">Auction / Desk</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#10243A] tabular-nums">
            {hub?.summary.businessCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5EAF0] bg-white p-4">
          <p className="text-[11px] font-medium text-[#667085]">New / Unattended</p>
          <p className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
            {hub?.summary.openCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5EAF0] bg-white p-4">
          <p className="text-[11px] font-medium text-[#667085]">In Progress</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#2457C5] tabular-nums">
            {hub?.summary.inProgressCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5EAF0] bg-white p-4">
          <p className="text-[11px] font-medium text-[#667085]">Resolved / Closed</p>
          <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {hub?.summary.resolvedCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5EAF0] bg-white p-4">
          <p className="text-[11px] font-medium text-[#667085]">Follow-Ups Logged</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#10243A] tabular-nums">
            {hub?.summary.totalFollowUps ?? 0}
          </p>
        </div>
      </div>

      {/* Filters & Unified Queue */}
      <div className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#E5EAF0] pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Central Enquiries &amp; Follow-Up Hub ({filtered.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Unified CRM across Free Classifieds, Scrap, Machinery, Official E-Auctions, and Contact Desk with staff assignment and follow-up timelines.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667085]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search buyer, code, item, staff..."
                className="h-9 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] pl-8 pr-3 text-xs"
              />
            </div>
            <button
              type="button"
              disabled={refreshing}
              onClick={handleRefresh}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5EAF0] bg-white px-3 text-xs font-semibold text-[#10243A] hover:bg-[#F5F7FA]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap items-center gap-2">
          {(['all', 'product', 'business'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize ${
                kindFilter === k
                  ? 'border-[#10243A] bg-[#10243A] text-white'
                  : 'border-[#E5EAF0] bg-white text-[#667085] hover:bg-[#F5F7FA]'
              }`}
            >
              {k === 'all' ? 'All Sources' : k === 'product' ? 'Product Inquiries' : 'Business / Auction Desk'}
            </button>
          ))}

          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            aria-label="Filter by source module"
            className="h-8 rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-2.5 text-xs font-semibold text-[#172B43]"
          >
            <option value="all">All Modules</option>
            <option value="marketplace">Free Marketplace</option>
            <option value="scrap">Scrap Marketplace</option>
            <option value="machinery">Machinery Marketplace</option>
            <option value="auction">Official E-Auction</option>
            <option value="contact_us">Contact Us Desk</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by enquiry status"
            className="h-8 rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-2.5 text-xs font-semibold text-[#172B43]"
          >
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="reviewed">Reviewed</option>
            <option value="replied">Replied</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#667085]">
            No inquiries match your current filters.
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((item) => {
              const key = `${item.kind}:${item.id}`;
              const draft = getDraft(key, item.status, item.assignedTo);
              const statusOptions =
                item.kind === 'product'
                  ? ['new', 'replied', 'closed']
                  : ['new', 'reviewed', 'resolved'];

              return (
                <div
                  key={key}
                  className="rounded-xl border border-[#E5EAF0] bg-[#F5F7FA] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-[#10243A] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                          {item.sourceModule.replace('_', ' ')}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#2457C5]">
                          {item.code}
                        </span>
                        <h3 className="text-sm font-bold text-[#10243A]">{item.subjectTitle}</h3>
                      </div>
                      <p className="mt-1 text-xs text-[#667085]">
                        <strong>{item.customerName}</strong>
                        {item.customerCompany ? ` · ${item.customerCompany}` : ''} ·{' '}
                        Target: <span className="font-semibold text-[#172B43]">{item.targetOwner}</span> ·{' '}
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.assignedTo && (
                        <span className="inline-flex items-center gap-1 rounded border border-[#E5EAF0] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#10243A]">
                          <UserCheck className="h-3 w-3 text-[#2457C5]" />
                          {item.assignedTo}
                        </span>
                      )}
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-bold uppercase ${
                          item.status === 'new'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : item.status === 'resolved' || item.status === 'closed'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-blue-200 bg-blue-50 text-blue-800'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  </div>

                  <p className="rounded-lg border border-[#E5EAF0] bg-white p-3 text-xs text-[#172B43]">
                    {item.message}
                  </p>

                  {item.replyMessage && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                      <strong>Seller Reply:</strong> {item.replyMessage}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {item.customerPhone && (
                      <a
                        href={`tel:${item.customerPhone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF0] bg-white px-2.5 py-1 font-semibold text-[#10243A] hover:border-[#2457C5]"
                      >
                        <Phone className="h-3 w-3 text-[#2457C5]" />
                        <span>{item.customerPhone}</span>
                      </a>
                    )}
                    {item.customerEmail && (
                      <a
                        href={`mailto:${item.customerEmail}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF0] bg-white px-2.5 py-1 font-semibold text-[#10243A] hover:border-[#2457C5]"
                      >
                        <Mail className="h-3 w-3 text-[#2457C5]" />
                        <span>{item.customerEmail}</span>
                      </a>
                    )}
                  </div>

                  {/* Follow-Up Timeline */}
                  {item.followUps && item.followUps.length > 0 && (
                    <div className="rounded-lg border border-[#E5EAF0] bg-white p-3 space-y-2">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                        <Clock className="h-3 w-3 text-[#2457C5]" />
                        <span>Follow-Up History ({item.followUps.length})</span>
                      </p>
                      <div className="space-y-1.5">
                        {item.followUps.map((f) => (
                          <div
                            key={f.id}
                            className="flex flex-wrap items-start justify-between gap-2 border-l-2 border-[#2457C5] pl-2.5 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-[#10243A]">
                                {f.actorName} ({f.actorRole.replace('_', ' ')})
                              </span>
                              <p className="text-[#172B43]">{f.note}</p>
                            </div>
                            <span className="font-mono text-[10px] text-[#667085]">
                              {formatDateTime(f.createdAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Add Follow-Up Form */}
                  <form
                    onSubmit={(e) =>
                      handleSubmitFollowUp(e, item.kind, item.id, item.status, item.assignedTo)
                    }
                    className="grid grid-cols-1 gap-2 border-t border-[#E5EAF0] pt-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-5">
                      <input
                        type="text"
                        value={draft.note}
                        onChange={(e) =>
                          setFollowUpDrafts((prev) => ({
                            ...prev,
                            [key]: { ...draft, note: e.target.value },
                          }))
                        }
                        placeholder="Log call summary, quote status, or next follow-up..."
                        className="h-8 w-full rounded-lg border border-[#E5EAF0] bg-white px-2.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        value={draft.assignedTo}
                        onChange={(e) =>
                          setFollowUpDrafts((prev) => ({
                            ...prev,
                            [key]: { ...draft, assignedTo: e.target.value },
                          }))
                        }
                        placeholder="Assign staff / team"
                        className="h-8 w-full rounded-lg border border-[#E5EAF0] bg-white px-2.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setFollowUpDrafts((prev) => ({
                            ...prev,
                            [key]: { ...draft, status: e.target.value },
                          }))
                        }
                        className="h-8 w-full rounded-lg border border-[#E5EAF0] bg-white px-2 text-xs font-semibold capitalize"
                      >
                        {statusOptions.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={savingKey === key}
                        className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg bg-[#10243A] px-3 text-xs font-semibold text-white hover:bg-[#2457C5] disabled:opacity-60"
                      >
                        <Send className="h-3 w-3" />
                        <span>{savingKey === key ? 'Saving...' : 'Log Follow-Up'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
