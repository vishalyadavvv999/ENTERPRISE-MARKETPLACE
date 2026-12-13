import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Activity,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  Globe,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import {
  AccountStatus,
  User,
  UserRole,
  VerificationRequest,
} from '../../types';
import {
  AdminEnrichedUser,
  AdminUserDetailProfile,
  adminService,
} from '../../services/adminService';
import {
  ALL_STAFF_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_LABELS,
  isStaffRole,
} from '../../utils/rbac';
import { formatDateShort, formatDateTime, formatINR } from '../../utils/formatters';

interface AdminUsersSectionProps {
  users: AdminEnrichedUser[];
  verifications: VerificationRequest[];
  currentUserRole?: UserRole;
  initialSubTab?: string;
  onRefresh: () => Promise<void>;
  onUpdateStatus: (userId: string, status: AccountStatus) => Promise<void>;
  onRestoreUser: (userId: string) => Promise<User>;
  onUpdateRoleAndPermissions: (
    userId: string,
    role: UserRole,
    permissions: string[]
  ) => Promise<User>;
  onReviewVerification: (
    id: string,
    payload: { status: 'approved' | 'rejected'; reviewNotes?: string }
  ) => Promise<VerificationRequest>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

type UserSubTab =
  | 'all'
  | 'buyer'
  | 'seller'
  | 'both'
  | 'companies'
  | 'kyc'
  | 'pending'
  | 'active'
  | 'suspended'
  | 'staff';

const PAGE_SIZE = 12;

export const AdminUsersSection: React.FC<AdminUsersSectionProps> = ({
  users,
  verifications,
  currentUserRole,
  initialSubTab,
  onRefresh,
  onUpdateStatus,
  onRestoreUser,
  onUpdateRoleAndPermissions,
  onReviewVerification,
  onNotify,
  onError,
}) => {
  const isSuperAdmin = currentUserRole === 'admin';
  const [subTab, setSubTab] = useState<UserSubTab>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Role & permissions inline editor
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [roleDraft, setRoleDraft] = useState<UserRole>('buyer');
  const [permsDraft, setPermsDraft] = useState<string[]>([]);

  // User profile modal
  const [profileLoading, setProfileLoading] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<AdminUserDetailProfile | null>(null);

  // KYC notes
  const [kycNotes, setKycNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!initialSubTab) return;
    const valid: UserSubTab[] = [
      'all',
      'buyer',
      'seller',
      'both',
      'companies',
      'kyc',
      'pending',
      'active',
      'suspended',
      'staff',
    ];
    if (valid.includes(initialSubTab as UserSubTab)) {
      setSubTab(initialSubTab as UserSubTab);
      setPage(1);
    }
  }, [initialSubTab]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (subTab === 'buyer' && u.role !== 'buyer') return false;
      if (subTab === 'seller' && u.role !== 'seller') return false;
      if (subTab === 'both' && u.role !== 'both') return false;
      if (subTab === 'companies' && isStaffRole(u.role)) return false;
      if (
        subTab === 'pending' &&
        u.status !== 'pending' &&
        u.verificationStatus !== 'pending'
      ) {
        return false;
      }
      if (subTab === 'active' && !u.isCurrentlyActive) return false;
      if (subTab === 'suspended' && u.status !== 'suspended') return false;
      if (subTab === 'staff' && !isStaffRole(u.role)) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.companyName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.businessType || '').toLowerCase().includes(q) ||
        (u.city || '').toLowerCase().includes(q) ||
        (u.state || '').toLowerCase().includes(q) ||
        (u.country || '').toLowerCase().includes(q) ||
        (u.gstin || '').toLowerCase().includes(q)
      );
    });
  }, [users, subTab, search]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedUsers = filteredUsers.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const openUserProfile = async (userId: string) => {
    setProfileLoading(true);
    try {
      const detail = await adminService.getUserProfile(userId);
      setSelectedProfile(detail);
    } catch (err) {
      onError((err as { message?: string }).message || 'Unable to load detailed user profile.');
    } finally {
      setProfileLoading(false);
    }
  };

  const handleExportExcel = () => {
    const rows = filteredUsers.map((u) => ({
      'User ID': u.id,
      'User Name': u.name,
      'Company Name': u.companyName,
      Role: ROLE_LABELS[u.role] || u.role,
      'Email Address': u.email,
      'Mobile Number': u.phone,
      'Business Category': u.businessType || 'Industrial Enterprise',
      City: u.city,
      State: u.state,
      Country: u.country || 'India',
      Exporter: u.isExporter ? 'Yes' : 'No',
      GSTIN: u.gstin || '',
      'Registration Date': u.joinedDate,
      'Last Login': u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Not recorded',
      'Last Active': u.lastActiveAt ? formatDateTime(u.lastActiveAt) : 'Not recorded',
      'Session State': u.isCurrentlyActive ? 'Currently Active' : 'Offline',
      'Account Status': u.status,
      'Verification Status': u.verificationStatus || 'unverified',
      'Products Posted': u.productsPosted ?? 0,
      'Enquiries Sent': u.enquiriesSent ?? 0,
      'Enquiries Received': u.enquiriesReceived ?? 0,
      'Recorded Activity Count': u.businessActivityCount ?? 0,
    }));
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Users Directory');
    XLSX.writeFile(
      workbook,
      `global-e-marketplace-users-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onNotify(`Exported ${rows.length} user record(s) to Excel (.xlsx).`);
  };

  const startRoleEdit = (u: AdminEnrichedUser) => {
    setEditingUserId(u.id);
    setRoleDraft(u.role);
    setPermsDraft(
      Array.isArray(u.permissions) && u.permissions.length > 0
        ? u.permissions
        : ROLE_DEFAULT_PERMISSIONS[u.role] || []
    );
  };

  const handleSaveRole = async (u: AdminEnrichedUser) => {
    setBusyId(u.id);
    try {
      await onUpdateRoleAndPermissions(u.id, roleDraft, permsDraft);
      setEditingUserId(null);
      onNotify(`Updated role & permissions for ${u.companyName}.`);
    } catch (err) {
      onError((err as { message?: string }).message || 'Unable to update role.');
    } finally {
      setBusyId(null);
    }
  };

  const subTabs: { id: UserSubTab; label: string; count: number }[] = [
    { id: 'all', label: 'All Users', count: users.length },
    { id: 'buyer', label: 'Buyers', count: users.filter((u) => u.role === 'buyer').length },
    { id: 'seller', label: 'Sellers', count: users.filter((u) => u.role === 'seller').length },
    { id: 'both', label: 'Buyer + Seller', count: users.filter((u) => u.role === 'both').length },
    { id: 'companies', label: 'Company Profiles', count: users.filter((u) => !isStaffRole(u.role)).length },
    { id: 'kyc', label: 'KYC Verification', count: verifications.filter((v) => v.status === 'pending').length },
    {
      id: 'pending',
      label: 'Pending Approvals',
      count: users.filter((u) => u.status === 'pending' || u.verificationStatus === 'pending').length,
    },
    { id: 'active', label: 'Active Online', count: users.filter((u) => u.isCurrentlyActive).length },
    { id: 'suspended', label: 'Suspended', count: users.filter((u) => u.status === 'suspended').length },
    { id: 'staff', label: 'Staff & Admin', count: users.filter((u) => isStaffRole(u.role)).length },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Toolbar */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-lg font-bold text-[#0F233C]">
              User Management &amp; Business Verification ({users.length})
            </h1>
            <p className="text-xs text-[#64748B]">
              Search, verify corporate KYC, inspect activity &amp; sessions, approve/suspend/restore accounts, and export authorised records to Excel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Name, company, email, phone, location..."
                className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F233C] hover:bg-[#F4F6F9] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F233C] px-3.5 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Excel (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {subTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSubTab(t.id);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === t.id
                  ? 'border-[#0F233C] bg-[#0F233C] text-white'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-white'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  subTab === t.id ? 'text-blue-200' : 'text-[#64748B]'
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* KYC Verification Queue View */}
      {subTab === 'kyc' ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F233C]">
              Business KYC Verification Queue ({verifications.length})
            </h2>
            <p className="text-xs text-[#64748B]">
              Review submitted GSTIN, corporate address, and verification documents before issuing the Verified Company badge.
            </p>
          </div>

          {verifications.length === 0 ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-10 text-center text-xs text-[#64748B]">
              No verification submissions found.
            </div>
          ) : (
            <div className="space-y-3">
              {verifications.map((ver) => (
                <div
                  key={ver.id}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-[#0F233C]">
                          {ver.companyName}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold capitalize ${
                            ver.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : ver.status === 'rejected'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {ver.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#475569]">
                        Applicant: {ver.userName || 'Account Holder'} ({ver.userEmail || ver.userId}) · GSTIN:{' '}
                        <span className="font-mono font-semibold text-[#0F233C]">{ver.gstin}</span>
                      </p>
                      <p className="text-xs text-[#64748B]">
                        Address: {ver.address} · Submitted {formatDateTime(ver.submittedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openUserProfile(ver.userId)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Inspect Account</span>
                    </button>
                  </div>

                  {ver.documentUrls && ver.documentUrls.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {ver.documentUrls.map((doc, idx) => (
                        <a
                          key={idx}
                          href={doc.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#1E4FD6] hover:underline"
                        >
                          <span>{doc.label}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={kycNotes[ver.id] ?? ver.reviewNotes ?? ''}
                      onChange={(e) =>
                        setKycNotes((prev) => ({ ...prev, [ver.id]: e.target.value }))
                      }
                      placeholder="Reviewer notes (optional for approval, recommended for rejection)..."
                      className="h-9 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs text-[#0F172A]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busyId === ver.id}
                        onClick={async () => {
                          setBusyId(ver.id);
                          try {
                            await onReviewVerification(ver.id, {
                              status: 'approved',
                              reviewNotes: kycNotes[ver.id] || ver.reviewNotes,
                            });
                            onNotify(`Approved corporate KYC for ${ver.companyName}.`);
                            await onRefresh();
                          } catch (err) {
                            onError((err as { message?: string }).message || 'Approval failed.');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-3.5 text-xs font-semibold text-white hover:bg-[#183FA8] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve Company</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ver.id}
                        onClick={async () => {
                          setBusyId(ver.id);
                          try {
                            await onReviewVerification(ver.id, {
                              status: 'rejected',
                              reviewNotes: kycNotes[ver.id] || 'Documents require resubmission.',
                            });
                            onNotify(`Rejected KYC for ${ver.companyName}.`);
                            await onRefresh();
                          } catch (err) {
                            onError((err as { message?: string }).message || 'Rejection failed.');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Users & Company Profiles Table */
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="pb-3 pr-3 font-medium">User &amp; Company</th>
                  <th className="pb-3 pr-3 font-medium">Contact &amp; Location</th>
                  <th className="pb-3 pr-3 font-medium">Business &amp; Role</th>
                  <th className="pb-3 pr-3 font-medium">Joined &amp; Last Login</th>
                  <th className="pb-3 pr-3 font-medium">Status &amp; KYC</th>
                  <th className="pb-3 pr-3 font-medium">Marketplace Activity</th>
                  <th className="pb-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {paginatedUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#64748B]">
                      No user accounts match the selected filter.
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map((u) => {
                    const isEditing = editingUserId === u.id;
                    return (
                      <React.Fragment key={u.id}>
                        <tr className="hover:bg-[#F8FAFC]">
                          <td className="py-3 pr-3 align-top">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-[#091729]">{u.companyName}</span>
                              {u.isCurrentlyActive && (
                                <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  <span className="h-1.5 w-1.5 rounded-xs bg-emerald-600" />
                                  Online
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[#334155]">{u.name}</p>
                            {u.isExporter && (
                              <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#1E4FD6]">
                                <Globe className="h-3 w-3" /> Exporter
                                {u.iecCode ? ` · IEC ${u.iecCode}` : ''}
                              </span>
                            )}
                          </td>

                          <td className="py-3 pr-3 align-top">
                            <p className="text-[#091729]">{u.email}</p>
                            <p className="font-mono text-[11px] text-[#475569]">{u.phone || '—'}</p>
                            <p className="mt-0.5 text-[11px] text-[#64748B]">
                              {[u.city, u.state, u.country || 'India'].filter(Boolean).join(', ')}
                            </p>
                          </td>

                          <td className="py-3 pr-3 align-top">
                            <span
                              className={`inline-block rounded px-2 py-0.5 text-[11px] font-semibold ${
                                isStaffRole(u.role)
                                  ? 'bg-[#091729] text-[#E5D1A4]'
                                  : 'bg-[#F6F8FB] text-[#091729]'
                              }`}
                            >
                              {ROLE_LABELS[u.role]}
                            </span>
                            <p className="mt-1 text-[11px] text-[#64748B]">
                              {u.businessType || 'Industrial Enterprise'}
                            </p>
                            {u.gstin && (
                              <p className="font-mono text-[10px] text-[#64748B]">
                                GSTIN: {u.gstin}
                              </p>
                            )}
                          </td>

                          <td className="py-3 pr-3 align-top text-[11px] text-[#475569] tabular-nums">
                            <p>Joined: {formatDateShort(u.joinedDate)}</p>
                            <p className="mt-0.5">
                              Last login:{' '}
                              {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Not recorded'}
                            </p>
                          </td>

                          <td className="py-3 pr-3 align-top">
                            <span
                              className={`inline-block rounded px-2 py-0.5 text-[11px] font-semibold capitalize ${
                                u.status === 'verified'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : u.status === 'pending'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {u.status}
                            </span>
                            <p className="mt-1 text-[11px] capitalize text-[#64748B]">
                              KYC: {u.verificationStatus || 'unverified'}
                            </p>
                          </td>

                          <td className="py-3 pr-3 align-top text-[11px] text-[#475569] tabular-nums">
                            <p>Products: {u.productsPosted ?? 0}</p>
                            <p>
                              Enquiries: {u.enquiriesSent ?? 0} sent · {u.enquiriesReceived ?? 0}{' '}
                              rcvd
                            </p>
                            <p className="text-[#64748B]">
                              Total events: {u.businessActivityCount ?? 0}
                            </p>
                          </td>

                          <td className="py-3 align-top text-right">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openUserProfile(u.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#0F233C] hover:border-[#1E4FD6]"
                              >
                                <Eye className="h-3.5 w-3.5 text-[#1E4FD6]" />
                                <span>Profile</span>
                              </button>

                              {u.status !== 'verified' && u.status !== 'suspended' && (
                                <button
                                  type="button"
                                  disabled={busyId === u.id}
                                  onClick={async () => {
                                    setBusyId(u.id);
                                    try {
                                      await onUpdateStatus(u.id, 'verified');
                                      onNotify(`${u.companyName} approved & verified.`);
                                      await onRefresh();
                                    } catch (err) {
                                      onError((err as { message?: string }).message || 'Failed.');
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#1E4FD6] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#183FA8] disabled:opacity-50"
                                >
                                  <UserCheck className="h-3.5 w-3.5" />
                                  <span>Approve</span>
                                </button>
                              )}

                              {u.status === 'suspended' ? (
                                <button
                                  type="button"
                                  disabled={busyId === u.id}
                                  onClick={async () => {
                                    setBusyId(u.id);
                                    try {
                                      await onRestoreUser(u.id);
                                      onNotify(`${u.companyName} restored.`);
                                      await onRefresh();
                                    } catch (err) {
                                      onError((err as { message?: string }).message || 'Restore failed.');
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>Restore</span>
                                </button>
                              ) : (
                                u.role !== 'admin' && (
                                  <button
                                    type="button"
                                    disabled={busyId === u.id}
                                    onClick={async () => {
                                      setBusyId(u.id);
                                      try {
                                        await onUpdateStatus(u.id, 'suspended');
                                        onNotify(`${u.companyName} suspended.`);
                                        await onRefresh();
                                      } catch (err) {
                                        onError((err as { message?: string }).message || 'Suspend failed.');
                                      } finally {
                                        setBusyId(null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                                  >
                                    <UserX className="h-3.5 w-3.5" />
                                    <span>Suspend</span>
                                  </button>
                                )
                              )}

                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    isEditing ? setEditingUserId(null) : startRoleEdit(u)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#334155] hover:bg-[#F4F6F9]"
                                >
                                  <ShieldCheck className="h-3.5 w-3.5 text-[#1E4FD6]" />
                                  <span>{isEditing ? 'Close' : 'Role'}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {isSuperAdmin && isEditing && (
                          <tr className="bg-[#F8FAFC]">
                            <td colSpan={7} className="p-4">
                              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                                <div className="space-y-3">
                                  <div>
                                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                                      Account Role
                                    </label>
                                    <select
                                      value={roleDraft}
                                      onChange={(e) => {
                                        const r = e.target.value as UserRole;
                                        setRoleDraft(r);
                                        setPermsDraft(ROLE_DEFAULT_PERMISSIONS[r] || []);
                                      }}
                                      className="mt-1 h-9 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F233C]"
                                    >
                                      <optgroup label="Marketplace Participants">
                                        <option value="buyer">Buyer</option>
                                        <option value="seller">Seller</option>
                                        <option value="both">Buyer + Seller</option>
                                      </optgroup>
                                      <optgroup label="Staff &amp; Admin">
                                        <option value="manager">Manager</option>
                                        <option value="catalogue_manager">Catalogue Manager</option>
                                        <option value="auction_manager">Auction Manager</option>
                                        <option value="accounts_manager">Accounts Manager</option>
                                        <option value="support_staff">Support Staff</option>
                                        <option value="admin">Super Admin</option>
                                      </optgroup>
                                    </select>
                                  </div>
                                  {isStaffRole(roleDraft) && (
                                    <div className="flex flex-wrap gap-2">
                                      {ALL_STAFF_PERMISSIONS.map((perm) => {
                                        const checked = permsDraft.includes(perm.id);
                                        return (
                                          <label
                                            key={perm.id}
                                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                                              checked
                                                ? 'border-[#1E4FD6] bg-blue-50 text-[#0F233C]'
                                                : 'border-[#E2E8F0] bg-white text-[#64748B]'
                                            }`}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={() =>
                                                setPermsDraft((prev) =>
                                                  prev.includes(perm.id)
                                                    ? prev.filter((p) => p !== perm.id)
                                                    : [...prev, perm.id]
                                                )
                                              }
                                            />
                                            <span>{perm.label}</span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={busyId === u.id}
                                  onClick={() => handleSaveRole(u)}
                                  className="h-9 shrink-0 rounded-lg bg-[#0F233C] px-4 text-xs font-semibold text-white hover:bg-[#1E4FD6] disabled:opacity-50"
                                >
                                  Save Role &amp; Permissions
                                </button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-[#E2E8F0] pt-4 text-xs text-[#64748B]">
              <span className="tabular-nums">
                Page {safePage} of {totalPages} · Showing {paginatedUsers.length} of{' '}
                {filteredUsers.length} users
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[#E2E8F0] px-3 py-1 font-medium text-[#0F233C] disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-[#E2E8F0] px-3 py-1 font-medium text-[#0F233C] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Detailed User Profile Drawer/Modal */}
      {(profileLoading || selectedProfile) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#091729]/65 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F233C] px-6 py-4 text-white">
              <div>
                <h3 className="font-display text-base font-bold">
                  {selectedProfile
                    ? `${selectedProfile.user.companyName} · Authorised Profile`
                    : 'Loading User Profile...'}
                </h3>
                {selectedProfile && (
                  <p className="text-xs text-slate-300">
                    {selectedProfile.user.name} · {selectedProfile.user.email} ·{' '}
                    {ROLE_LABELS[selectedProfile.user.role]}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="rounded-lg border border-white/20 p-1.5 text-white hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              {profileLoading || !selectedProfile ? (
                <p className="py-12 text-center text-[#64748B]">Fetching user dossier...</p>
              ) : (
                <>
                  {/* Company & Account Overview */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <div>
                      <p className="font-semibold text-[#64748B]">Company &amp; Trade</p>
                      <p className="mt-1 font-bold text-[#0F233C]">
                        {selectedProfile.user.companyName}
                      </p>
                      <p className="text-[#475569]">
                        {selectedProfile.user.businessType || 'Industrial Enterprise'}
                      </p>
                      <p className="text-[#475569]">
                        {[
                          selectedProfile.user.city,
                          selectedProfile.user.state,
                          selectedProfile.user.country || 'India',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#64748B]">Compliance &amp; Export</p>
                      <p className="mt-1 font-mono text-[#0F233C]">
                        GSTIN: {selectedProfile.user.gstin || '—'}
                      </p>
                      <p className="font-mono text-[#475569]">
                        PAN: {selectedProfile.user.pan || '—'}
                      </p>
                      <p className="text-[#475569]">
                        Exporter: {selectedProfile.user.isExporter ? 'Yes' : 'No'}
                        {selectedProfile.user.iecCode ? ` · IEC ${selectedProfile.user.iecCode}` : ''}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#64748B]">Account &amp; Sessions</p>
                      <p className="mt-1 capitalize font-semibold text-[#0F233C]">
                        Status: {selectedProfile.user.status} (KYC:{' '}
                        {selectedProfile.user.verificationStatus || 'unverified'})
                      </p>
                      <p className="text-[#475569]">
                        Last Login:{' '}
                        {selectedProfile.user.lastLoginAt
                          ? formatDateTime(selectedProfile.user.lastLoginAt)
                          : '—'}
                      </p>
                      <p className="text-[#475569]">
                        State:{' '}
                        {selectedProfile.user.isCurrentlyActive
                          ? 'Active Session Online'
                          : 'Offline'}
                      </p>
                    </div>
                  </div>

                  {/* Quick Metrics */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {[
                      { label: 'Listings', count: selectedProfile.listings.length },
                      { label: 'Sent Enquiries', count: selectedProfile.sentInquiries.length },
                      { label: 'Rcvd Enquiries', count: selectedProfile.receivedInquiries.length },
                      { label: 'Buyer RFQs', count: selectedProfile.requirements.length },
                      { label: 'Quotations', count: selectedProfile.quotations.length },
                    ].map((m) => (
                      <div
                        key={m.label}
                        className="rounded-lg border border-[#E2E8F0] bg-white p-3 text-center"
                      >
                        <p className="font-display text-lg font-bold text-[#0F233C] tabular-nums">
                          {m.count}
                        </p>
                        <p className="text-[11px] text-[#64748B]">{m.label}</p>
                      </div>
                    ))}
                  </div>

                  {/* Products Posted */}
                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 font-display text-sm font-bold text-[#0F233C]">
                      <Building2 className="h-4 w-4 text-[#1E4FD6]" />
                      <span>Products Posted ({selectedProfile.listings.length})</span>
                    </h4>
                    {selectedProfile.listings.length === 0 ? (
                      <p className="text-[#64748B]">No products posted by this company.</p>
                    ) : (
                      <div className="divide-y divide-[#F1F5F9] rounded-lg border border-[#E2E8F0]">
                        {selectedProfile.listings.slice(0, 8).map((l) => (
                          <div
                            key={l.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                          >
                            <div>
                              <span className="font-mono font-semibold text-[#1E4FD6]">
                                {l.listingCode}
                              </span>{' '}
                              <span className="font-medium text-[#0F233C]">{l.title}</span>
                            </div>
                            <span className="font-mono text-[#475569]">
                              {l.currency || 'INR'} {formatINR(l.price)} · {l.status} (
                              {l.moderationStatus || 'approved'})
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Recorded Activity Timeline */}
                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 font-display text-sm font-bold text-[#0F233C]">
                      <Activity className="h-4 w-4 text-[#1E4FD6]" />
                      <span>Recent Recorded Business Activity ({selectedProfile.activityLogs.length})</span>
                    </h4>
                    {selectedProfile.activityLogs.length === 0 ? (
                      <p className="text-[#64748B]">No recorded activity events yet.</p>
                    ) : (
                      <div className="max-h-56 divide-y divide-[#F1F5F9] overflow-y-auto rounded-lg border border-[#E2E8F0]">
                        {selectedProfile.activityLogs.slice(0, 20).map((log) => (
                          <div key={log.id} className="flex items-start justify-between gap-3 px-3 py-2">
                            <div>
                              <span className="font-mono font-semibold text-[#1E4FD6]">
                                {log.activityType || log.action}
                              </span>
                              <p className="text-[#475569]">{log.details}</p>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-[#64748B] tabular-nums">
                              {formatDateTime(log.createdAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
