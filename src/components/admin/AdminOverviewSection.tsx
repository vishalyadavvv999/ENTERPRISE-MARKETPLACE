import React from 'react';
import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  Flag,
  Layers,
  MessageSquare,
  Package,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { AdminOverviewResponse } from '../../services/adminService';
import { formatDateTime } from '../../utils/formatters';
import { ROLE_LABELS } from '../../utils/rbac';

interface AdminOverviewSectionProps {
  overview: AdminOverviewResponse | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onNavigate: (tab: 'dashboard' | 'users' | 'marketplace' | 'website_settings', subTab?: string) => void;
}

export const AdminOverviewSection: React.FC<AdminOverviewSectionProps> = ({
  overview,
  loading,
  onRefresh,
  onNavigate,
}) => {
  const stats = overview?.stats;
  const regTrends = overview?.registrationTrends || [];
  const listTrends = overview?.listingTrends || [];
  const categories = (overview?.categoryDistribution || []).slice(0, 8);
  const recentActivity = overview?.recentActivity || [];
  const recentUsers = overview?.recentRegistrations || [];

  const maxReg = Math.max(1, ...regTrends.map((d) => d.count));
  const maxList = Math.max(1, ...listTrends.map((d) => d.count));
  const maxCat = Math.max(1, ...categories.map((c) => c.count));

  const pendingListings = stats?.pendingListingApprovals ?? 0;
  const pendingUsers = stats?.pendingUsersCount ?? 0;
  const pendingKyc = stats?.pendingVerifications ?? 0;

  const kpiCards = [
    {
      label: 'Total Registered Users',
      value: stats?.totalUsers ?? 0,
      sub: `${stats?.buyersOnlyCount ?? 0} Buyers · ${stats?.sellersOnlyCount ?? 0} Sellers · ${stats?.bothCount ?? 0} Both`,
      icon: <Users className="h-4 w-4 text-[#1E4FD6]" />,
      onClick: () => onNavigate('users', 'all'),
    },
    {
      label: 'Currently Active Users',
      value: stats?.currentlyActiveUsers ?? 0,
      sub: `${stats?.todaysLogins ?? 0} logins today · ${stats?.newRegistrationsToday ?? 0} joined today`,
      icon: <UserCheck className="h-4 w-4 text-emerald-600" />,
      onClick: () => onNavigate('users', 'active'),
    },
    {
      label: 'Verified Companies',
      value: stats?.verifiedBusinesses ?? 0,
      sub: `${stats?.pendingVerifications ?? 0} pending KYC review`,
      icon: <BadgeCheck className="h-4 w-4 text-[#1E4FD6]" />,
      onClick: () => onNavigate('users', 'kyc'),
    },
    {
      label: 'Total Product Listings',
      value: stats?.totalListings ?? 0,
      sub: `${stats?.activeListings ?? 0} approved active · ${stats?.pendingListingApprovals ?? 0} pending · ${stats?.rejectedListingsCount ?? 0} rejected`,
      icon: <Package className="h-4 w-4 text-[#1E4FD6]" />,
      onClick: () => onNavigate('marketplace', 'listings'),
    },
    {
      label: 'Total Enquiries & Quotes',
      value: stats?.totalInquiries ?? 0,
      sub: `${stats?.productInquiriesCount ?? 0} product · ${stats?.businessInquiriesCount ?? 0} business · ${stats?.totalQuotations ?? 0} RFQs/quotes`,
      icon: <MessageSquare className="h-4 w-4 text-[#1E4FD6]" />,
      onClick: () => onNavigate('marketplace', 'enquiries'),
    },
    {
      label: 'Buying Requirements (RFQs)',
      value: stats?.buyingRequirementsCount ?? 0,
      sub: `${stats?.openRequirementsCount ?? 0} open requirements active`,
      icon: <ClipboardList className="h-4 w-4 text-[#1E4FD6]" />,
      onClick: () => onNavigate('marketplace', 'requirements'),
    },
    {
      label: 'Pending Approvals',
      value: pendingListings + pendingUsers,
      sub: `${pendingListings} listings · ${pendingUsers} user accounts · ${pendingKyc} KYC`,
      icon: <Clock className="h-4 w-4 text-amber-600" />,
      onClick: () =>
        onNavigate(
          pendingListings > 0 ? 'marketplace' : 'users',
          pendingListings > 0 ? 'pending_listings' : pendingUsers > 0 ? 'pending' : 'kyc'
        ),
    },
    {
      label: 'Reported Listings',
      value: stats?.reportedListingsOpen ?? 0,
      sub: `${stats?.reportedListingsTotal ?? 0} total reports logged`,
      icon: <Flag className="h-4 w-4 text-red-600" />,
      onClick: () => onNavigate('marketplace', 'reports'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] border-t-2 border-t-[#B68A2D] bg-white p-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7A5912]">
            <ShieldCheck className="h-4 w-4" />
            <span>GLOBAL E-MARKETPLACE · Operations Command</span>
          </div>
          <h1 className="mt-1 font-display text-xl font-bold text-[#091729]">
            Overview &amp; Analytics
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Live database statistics across registered companies, active sessions, product catalogue, enquiries, RFQs, and moderation queues.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => onRefresh()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F6F8FB] px-3.5 text-xs font-semibold text-[#091729] hover:border-[#1E4FD6] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Data</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('website_settings', 'reports')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1E4FD6]/30 bg-[#EFF6FF] px-3.5 text-xs font-semibold text-[#1E4FD6] hover:border-[#1E4FD6] hover:bg-[#1E4FD6] hover:text-white"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>View Reports &amp; Exports</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('website_settings', 'banners')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#091729] px-3.5 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
          >
            <span>Manage Banners &amp; Site</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className="group rounded-xl border border-[#E2E8F0] bg-white p-4 text-left transition-all hover:border-[#B68A2D]/60 hover:shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#64748B]">{card.label}</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F6F8FB] transition-colors group-hover:bg-[#EFF6FF]">
                {card.icon}
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#091729] tabular-nums">
              {card.value.toLocaleString('en-IN')}
            </p>
            <p className="mt-1 truncate text-[11px] text-[#64748B]">{card.sub}</p>
          </button>
        ))}
      </div>

      {/* Role Breakdown + Quick Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Account Mix */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#0F233C]">
              Account Mix &amp; Session Status
            </h2>
            <Building2 className="h-4 w-4 text-[#1E4FD6]" />
          </div>
          <div className="mt-4 space-y-3 text-xs">
            {[
              { label: 'Buyers (incl. Buyer+Seller)', count: stats?.buyersCount ?? 0 },
              { label: 'Sellers (incl. Buyer+Seller)', count: stats?.sellersCount ?? 0 },
              { label: 'Dual-Role (Buyer + Seller)', count: stats?.bothCount ?? 0 },
              { label: 'Currently Active Sessions', count: stats?.currentlyActiveUsers ?? 0 },
              { label: "Today's Unique Logins", count: stats?.todaysLogins ?? 0 },
              { label: 'New Registrations Today', count: stats?.newRegistrationsToday ?? 0 },
              { label: 'Pending Account Approvals', count: pendingUsers },
              { label: 'Suspended Accounts', count: stats?.suspendedUsersCount ?? 0 },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between border-b border-[#F1F5F9] pb-2 last:border-b-0 last:pb-0">
                <span className="text-[#475569]">{row.label}</span>
                <span className="font-mono font-bold text-[#0F233C] tabular-nums">{row.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Registration & Listing 14-Day Trends */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F233C]">
                14-Day Registration &amp; Listing Trends
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Daily registrations vs. newly created product listings recorded in database
              </p>
            </div>
            <TrendingUp className="h-4 w-4 text-[#1E4FD6]" />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Registration Trend */}
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0F233C]">Registrations (14d)</span>
                <span className="font-mono font-bold text-[#1E4FD6] tabular-nums">
                  {regTrends.reduce((sum, p) => sum + p.count, 0)} total
                </span>
              </div>
              <div className="flex h-28 items-end gap-1 pt-2">
                {regTrends.map((pt) => {
                  const pct = Math.max(6, Math.round((pt.count / maxReg) * 100));
                  return (
                    <div
                      key={pt.date}
                      title={`${pt.label}: ${pt.count} registration(s)`}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                    >
                      <div
                        style={{ height: `${pt.count === 0 ? 4 : pct}%` }}
                        className={`w-full rounded-t transition-all ${
                          pt.count > 0 ? 'bg-[#1E4FD6]' : 'bg-[#CBD5E1]/60'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] text-[#64748B]">
                <span>{regTrends[0]?.label || ''}</span>
                <span>{regTrends[regTrends.length - 1]?.label || ''}</span>
              </div>
            </div>

            {/* Listing Trend */}
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0F233C]">New Listings (14d)</span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  {listTrends.reduce((sum, p) => sum + p.count, 0)} total
                </span>
              </div>
              <div className="flex h-28 items-end gap-1 pt-2">
                {listTrends.map((pt) => {
                  const pct = Math.max(6, Math.round((pt.count / maxList) * 100));
                  return (
                    <div
                      key={pt.date}
                      title={`${pt.label}: ${pt.count} listing(s)`}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                    >
                      <div
                        style={{ height: `${pt.count === 0 ? 4 : pct}%` }}
                        className={`w-full rounded-t transition-all ${
                          pt.count > 0 ? 'bg-emerald-600' : 'bg-[#CBD5E1]/60'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] text-[#64748B]">
                <span>{listTrends[0]?.label || ''}</span>
                <span>{listTrends[listTrends.length - 1]?.label || ''}</span>
              </div>
            </div>
          </div>

          {/* Quick Admin Actions */}
          <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={() => onNavigate('users', 'pending')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Review Pending Users ({pendingUsers})</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('marketplace', 'pending_listings')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
            >
              <Package className="h-3.5 w-3.5" />
              <span>Moderate Pending Listings ({stats?.pendingListingApprovals ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('marketplace', 'reports')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F233C] hover:border-red-500 hover:text-red-700"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Fraud &amp; Reports ({stats?.reportedListingsOpen ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('website_settings', 'reports')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
            >
              <span>Reports &amp; Exports (.xlsx / .csv)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Popular Categories + Recent Activity + Recent Registrations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Popular Categories */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#0F233C]">Popular Categories</h2>
            <Layers className="h-4 w-4 text-[#1E4FD6]" />
          </div>
          <div className="mt-4 space-y-3">
            {categories.length === 0 ? (
              <p className="text-xs text-[#64748B]">No active categories recorded yet.</p>
            ) : (
              categories.map((cat) => {
                const widthPct = Math.max(8, Math.round((cat.count / maxCat) * 100));
                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-medium text-[#0F233C]">{cat.category}</span>
                      <span className="font-mono font-semibold text-[#64748B] tabular-nums">
                        {cat.count}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-xs bg-[#F1F5F9]">
                      <div
                        className="h-full rounded-xs bg-[#1E4FD6]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Recent Activity Timeline */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#0F233C]">Recent User Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('website_settings', 'activity_logs')}
              className="text-xs font-semibold text-[#1E4FD6] hover:underline"
            >
              Full Audit Log
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {recentActivity.length === 0 ? (
              <p className="text-xs text-[#64748B]">No activity recorded yet.</p>
            ) : (
              recentActivity.slice(0, 8).map((log) => (
                <div
                  key={log.id}
                  className="flex items-start gap-2.5 border-b border-[#F1F5F9] pb-2.5 last:border-b-0 last:pb-0"
                >
                  <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#0F233C]">
                      {log.actorName} ·{' '}
                      <span className="font-mono text-[11px] text-[#1E4FD6]">
                        {log.activityType || log.action}
                      </span>
                    </p>
                    <p className="line-clamp-2 text-[11px] text-[#64748B]">{log.details}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-[#94A3B8] tabular-nums">
                      {formatDateTime(log.createdAt)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Registrations */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#0F233C]">Recent Registrations</h2>
            <button
              type="button"
              onClick={() => onNavigate('users', 'all')}
              className="text-xs font-semibold text-[#1E4FD6] hover:underline"
            >
              All Users
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {recentUsers.length === 0 ? (
              <p className="text-xs text-[#64748B]">No registrations found.</p>
            ) : (
              recentUsers.slice(0, 8).map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5 last:border-b-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#0F233C]">{u.companyName}</p>
                    <p className="truncate text-[11px] text-[#64748B]">
                      {[u.name, ROLE_LABELS[u.role] || u.role, u.city].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold capitalize ${
                      u.status === 'verified'
                        ? 'bg-emerald-50 text-emerald-700'
                        : u.status === 'pending'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {u.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
