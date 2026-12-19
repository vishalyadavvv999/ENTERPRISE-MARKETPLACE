import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, CheckCircle2, Clock, RefreshCw, Search, Shield, XCircle } from 'lucide-react';
import { ActivityLog, UserRole, UserSession } from '../../types';
import { adminService } from '../../services/adminService';
import { formatDateTime } from '../../utils/formatters';
import { formatAppErrorMessage } from '../../firebase';
import { ROLE_LABELS } from '../../utils/rbac';
import { isAuthActivityEvent } from '../../utils/authSyncCoordinator';

interface AdminActivityLogsTabProps {
  logs: ActivityLog[];
  onRefresh: () => Promise<void>;
  onError?: (msg: string) => void;
}

const ENTITY_FILTERS: { id: string; label: string }[] = [
  { id: 'all', label: 'All Events' },
  { id: 'auth', label: 'Auth & Logins' },
  { id: 'user', label: 'Users & KYC' },
  { id: 'listing', label: 'Products' },
  { id: 'enquiry', label: 'Enquiries' },
  { id: 'requirement', label: 'Buyer RFQs' },
  { id: 'quotation', label: 'Quotations' },
  { id: 'settings', label: 'Settings' },
];

export const AdminActivityLogsTab: React.FC<AdminActivityLogsTabProps> = ({
  logs: initialLogs,
  onRefresh,
  onError,
}) => {
  const [logs, setLogs] = useState<ActivityLog[]>(initialLogs);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [activityTypeFilter, setActivityTypeFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const hasServerFilterRef = useRef(false);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    if (!hasServerFilterRef.current) {
      setLogs(initialLogs);
    }
  }, [initialLogs]);

  const loadSessionsAndLogs = useCallback(async () => {
    setRefreshing(true);
    const hasFilter = Boolean(
      companyFilter.trim() || activityTypeFilter.trim() || startDate || endDate
    );
    hasServerFilterRef.current = hasFilter;
    try {
      const [filteredLogs, sessionList] = await Promise.all([
        adminService.listFilteredActivityLogs({
          limit: 250,
          company: companyFilter.trim() || undefined,
          activityType: activityTypeFilter.trim() || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
        adminService.listSessions(),
      ]);
      setLogs(filteredLogs);
      setSessions(sessionList);
      await onRefresh();
    } catch (err) {
      onErrorRef.current?.(formatAppErrorMessage(err, 'Unable to load user sessions and activity logs.'));
    } finally {
      setRefreshing(false);
    }
  }, [companyFilter, activityTypeFilter, startDate, endDate, onRefresh]);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      adminService.listSessions(),
      adminService.listActivityLogs(250),
    ])
      .then(([sessionList, freshLogs]) => {
        if (!mounted) return;
        setSessions(sessionList);
        if (!hasServerFilterRef.current) {
          setLogs(freshLogs);
        }
      })
      .catch((err) => {
        if (!mounted) return;
        onErrorRef.current?.(formatAppErrorMessage(err, 'Unable to load active user sessions and logs.'));
      });
    return () => {
      mounted = false;
    };
  }, []);

  const activeSessions = useMemo(
    () => sessions.filter((s) => s.status === 'active'),
    [sessions]
  );

  const activityTypes = useMemo(() => {
    const set = new Set<string>();
    for (const l of logs) {
      if (l.activityType) set.add(l.activityType);
      else if (l.action) set.add(l.action);
    }
    return Array.from(set).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (entityFilter === 'auth') {
        if (!isAuthActivityEvent(log)) return false;
      } else if (entityFilter !== 'all' && log.entityType !== entityFilter) {
        return false;
      }
      if (
        companyFilter.trim() &&
        !(log.companyName || '').toLowerCase().includes(companyFilter.trim().toLowerCase())
      ) {
        return false;
      }
      if (activityTypeFilter.trim()) {
        const typeStr = (log.activityType || log.action || '').toLowerCase();
        if (!typeStr.includes(activityTypeFilter.trim().toLowerCase())) return false;
      }
      if (startDate && log.createdAt.slice(0, 10) < startDate) return false;
      if (endDate && log.createdAt.slice(0, 10) > endDate) return false;
      if (!q) return true;
      return (
        log.actorName.toLowerCase().includes(q) ||
        (log.actorId || '').toLowerCase().includes(q) ||
        (log.userId || '').toLowerCase().includes(q) ||
        (log.companyName || '').toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        (log.activityType || '').toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        log.entityId.toLowerCase().includes(q) ||
        (log.recordId || '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, entityFilter, companyFilter, activityTypeFilter, startDate, endDate]);

  return (
    <div className="space-y-6">
      {/* Live Sessions Panel */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F233C]">
              Active &amp; Historical User Sessions ({activeSessions.length} online now /{' '}
              {sessions.length} recorded)
            </h2>
            <p className="text-xs text-[#64748B]">
              Distinguishes live authenticated sessions from expired or logged-out historical logins.
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={loadSessionsAndLogs}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 text-xs font-semibold text-[#0F233C] hover:bg-[#F4F6F9] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Sync Sessions &amp; Logs</span>
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                <th className="pb-2.5 font-medium">User / Company</th>
                <th className="pb-2.5 font-medium">Role</th>
                <th className="pb-2.5 font-medium">Session Status</th>
                <th className="pb-2.5 font-medium">Signed In</th>
                <th className="pb-2.5 font-medium">Last Active</th>
                <th className="pb-2.5 font-medium">Expires / Ended</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-5 text-center text-[#64748B]">
                    No sessions recorded yet.
                  </td>
                </tr>
              ) : (
                sessions.slice(0, 15).map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-[#0F233C]">{s.companyName}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {s.userName || s.userEmail || s.userId}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 text-[#475569]">
                      {ROLE_LABELS[s.userRole as UserRole] || s.userRole}
                    </td>
                    <td className="py-2.5 pr-3">
                      {s.status === 'active' ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> Active Online
                        </span>
                      ) : s.status === 'expired' ? (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                          <Clock className="h-3 w-3" /> Expired (Idle)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                          <XCircle className="h-3 w-3" /> Logged Out
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#64748B] tabular-nums">
                      {formatDateTime(s.createdAt)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#64748B] tabular-nums">
                      {formatDateTime(s.lastActiveAt)}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-[#64748B] tabular-nums">
                      {s.loggedOutAt ? formatDateTime(s.loggedOutAt) : formatDateTime(s.expiresAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Activity Timeline & Multi-Filters */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F233C]">
              Platform Activity &amp; Audit Timeline ({filtered.length})
            </h2>
            <p className="text-xs text-[#64748B]">
              Privacy-safe server audit trail filtered by user, company, activity type, and date range.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
            <Shield className="h-3.5 w-3.5 text-[#1E4FD6]" /> Passwords &amp; tokens redacted
          </span>
        </div>

        {/* Filter Bar */}
        <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="User, action, details..."
              className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
          </div>
          <input
            type="text"
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            placeholder="Filter by company..."
            className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          />
          <select
            value={activityTypeFilter}
            onChange={(e) => setActivityTypeFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          >
            <option value="">All Activity Types</option>
            {activityTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <div className="relative flex items-center">
            <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start date"
              className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-2 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex gap-1.5">
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
              className="h-9 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={loadSessionsAndLogs}
              className="h-9 rounded-lg bg-[#0F233C] px-3 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
            >
              Query
            </button>
          </div>
        </div>

        {/* Entity chips */}
        <div className="mb-4 flex flex-wrap gap-1.5">
          {ENTITY_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setEntityFilter(f.id)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                entityFilter === f.id
                  ? 'border-[#0F233C] bg-[#0F233C] text-white'
                  : 'border-[#E2E8F0] bg-white text-[#0F233C] hover:bg-[#F4F6F9]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                <th className="pb-2.5 font-medium">Timestamp</th>
                <th className="pb-2.5 font-medium">User / Company</th>
                <th className="pb-2.5 font-medium">Role</th>
                <th className="pb-2.5 font-medium">Activity Type</th>
                <th className="pb-2.5 font-medium">Record</th>
                <th className="pb-2.5 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#64748B]">
                    No activity logs match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#64748B] whitespace-nowrap tabular-nums">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-[#0F233C]">{log.actorName}</p>
                      {log.companyName && (
                        <p className="text-[11px] text-[#64748B]">{log.companyName}</p>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-[#475569]">
                      {ROLE_LABELS[(log.userRole || log.actorRole) as UserRole] ||
                        log.userRole ||
                        log.actorRole}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="inline-block rounded bg-[#F4F6F9] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1E4FD6]">
                        {log.activityType || log.action}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#475569]">
                      {log.recordId || log.entityId}
                    </td>
                    <td className="py-2.5 text-[#475569]">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
