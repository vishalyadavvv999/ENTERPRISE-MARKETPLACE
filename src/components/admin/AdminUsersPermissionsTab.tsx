import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, ShieldCheck } from 'lucide-react';
import { User, UserRole } from '../../types';
import {
  ALL_STAFF_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_LABELS,
  isStaffRole,
} from '../../utils/rbac';
import { formatAppErrorMessage } from '../../firebase';

interface AdminUsersPermissionsTabProps {
  users: User[];
  currentUserRole?: UserRole;
  onUpdateStatus: (userId: string, status: User['status']) => Promise<void>;
  onUpdateRoleAndPermissions: (
    userId: string,
    role: UserRole,
    permissions: string[]
  ) => Promise<User>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const PAGE_SIZE = 10;

export const AdminUsersPermissionsTab: React.FC<AdminUsersPermissionsTabProps> = ({
  users,
  currentUserRole,
  onUpdateStatus,
  onUpdateRoleAndPermissions,
  onNotify,
  onError,
}) => {
  const isSuperAdmin = currentUserRole === 'admin';
  const [roleFilter, setRoleFilter] = useState<
    'all' | 'buyer' | 'seller' | 'both' | 'staff' | 'pending'
  >('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [roleDraft, setRoleDraft] = useState<UserRole>('buyer');
  const [permsDraft, setPermsDraft] = useState<string[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter === 'pending' && u.status !== 'pending' && u.verificationStatus !== 'pending') return false;
      if (roleFilter === 'buyer' && u.role !== 'buyer') return false;
      if (roleFilter === 'seller' && u.role !== 'seller') return false;
      if (roleFilter === 'both' && u.role !== 'both') return false;
      if (roleFilter === 'staff' && !isStaffRole(u.role)) return false;
      if (!q) return true;
      return (
        u.id.toLowerCase().includes(q) ||
        u.companyName.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.gstin || '').toLowerCase().includes(q) ||
        ROLE_LABELS[u.role].toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const startEdit = (u: User) => {
    setEditingUserId(u.id);
    setRoleDraft(u.role);
    setPermsDraft(
      Array.isArray(u.permissions) && u.permissions.length > 0
        ? u.permissions
        : ROLE_DEFAULT_PERMISSIONS[u.role] || []
    );
  };

  const handleRoleChange = (nextRole: UserRole) => {
    setRoleDraft(nextRole);
    setPermsDraft(ROLE_DEFAULT_PERMISSIONS[nextRole] || []);
  };

  const togglePerm = (permKey: string) => {
    setPermsDraft((prev) =>
      prev.includes(permKey) ? prev.filter((p) => p !== permKey) : [...prev, permKey]
    );
  };

  const handleSaveRole = async (u: User) => {
    setSavingId(u.id);
    try {
      await onUpdateRoleAndPermissions(u.id, roleDraft, permsDraft);
      setEditingUserId(null);
      onNotify(`Updated role (${ROLE_LABELS[roleDraft]}) & permissions for ${u.companyName}.`);
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Unable to update role and permissions.'));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F233C]">
            User Management, Departmental Staff &amp; Permissions ({filtered.length})
          </h2>
          <p className="text-xs text-[#64748B]">
            Approve KYC accounts, assign Buyer/Seller/Departmental Staff roles, and configure granular 9-permission RBAC access.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search company, name, role, GSTIN..."
            className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-9 pr-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `All (${users.length})` },
            { id: 'buyer', label: `Buyers (${users.filter((u) => u.role === 'buyer').length})` },
            { id: 'seller', label: `Sellers (${users.filter((u) => u.role === 'seller').length})` },
            { id: 'both', label: `Buyer+Seller (${users.filter((u) => u.role === 'both').length})` },
            { id: 'staff', label: `Staff & Admin (${users.filter((u) => isStaffRole(u.role)).length})` },
            {
              id: 'pending',
              label: `Pending (${users.filter((u) => u.status === 'pending' || u.verificationStatus === 'pending').length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setRoleFilter(tab.id);
              setPage(1);
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              roleFilter === tab.id
                ? 'border-[#0F233C] bg-[#0F233C] text-white'
                : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F4F6F9]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
              <th className="pb-3 font-medium">Company &amp; Contact</th>
              <th className="pb-3 font-medium">Role &amp; Permissions</th>
              <th className="pb-3 font-medium">GSTIN</th>
              <th className="pb-3 font-medium">Status</th>
              <th className="pb-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {paginated.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-[#64748B]">
                  No user accounts match the current filter.
                </td>
              </tr>
            ) : (
              paginated.map((u) => {
                const isEditing = editingUserId === u.id;
                return (
                  <React.Fragment key={u.id}>
                    <tr>
                      <td className="py-3 pr-4">
                        <p className="text-xs font-semibold text-[#0F233C]">{u.companyName}</p>
                        <p className="text-xs text-[#64748B]">
                          {u.name} · {u.email}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${
                            isStaffRole(u.role)
                              ? 'bg-[#0F233C] text-white'
                              : 'bg-[#F4F6F9] text-[#0F233C]'
                          }`}
                        >
                          {ROLE_LABELS[u.role]}
                        </span>
                        {u.permissions && u.permissions.length > 0 && (
                          <p className="mt-1 text-[11px] text-[#64748B]">
                            {u.permissions.length} permission(s)
                          </p>
                        )}
                      </td>
                      <td className="py-3 font-mono text-xs text-[#64748B]">{u.gstin || '—'}</td>
                      <td className="py-3 text-xs font-semibold capitalize">
                        <span
                          className={
                            u.status === 'verified'
                              ? 'text-emerald-700'
                              : u.status === 'pending'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => (isEditing ? setEditingUserId(null) : startEdit(u))}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F4F6F9]"
                            >
                              <ShieldCheck className="h-3.5 w-3.5 text-[#1E4FD6]" />
                              <span>{isEditing ? 'Cancel' : 'Role / Perms'}</span>
                            </button>
                          )}
                          {u.status !== 'verified' && (u.role !== 'admin' || isSuperAdmin) && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await onUpdateStatus(u.id, 'verified');
                                  onNotify(`${u.companyName} verified & approved.`);
                                } catch (err) {
                                  onError(formatAppErrorMessage(err, 'Update failed.'));
                                }
                              }}
                              className="rounded-lg bg-[#1E4FD6] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#183FA8]"
                            >
                              Approve
                            </button>
                          )}
                          {u.status !== 'suspended' && u.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await onUpdateStatus(u.id, 'suspended');
                                  onNotify(`${u.companyName} suspended.`);
                                } catch (err) {
                                  onError(formatAppErrorMessage(err, 'Update failed.'));
                                }
                              }}
                              className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {isSuperAdmin && isEditing && (
                      <tr className="bg-[#F4F6F9]/70">
                        <td colSpan={5} className="p-4">
                          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                            <div className="space-y-3">
                              <div>
                                <label className="block text-xs font-semibold text-[#64748B]">
                                  Account Role
                                </label>
                                <select
                                  value={roleDraft}
                                  onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                                  className="mt-1 h-9 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F233C]"
                                >
                                  <optgroup label="Marketplace Participants">
                                    <option value="buyer">Buyer</option>
                                    <option value="seller">Seller</option>
                                    <option value="both">Buyer + Seller</option>
                                  </optgroup>
                                  <optgroup label="Departmental Staff &amp; Admin">
                                    <option value="manager">Manager</option>
                                    <option value="catalogue_manager">Catalogue Manager</option>
                                    <option value="auction_manager">Auction Manager</option>
                                    <option value="accounts_manager">Accounts Manager</option>
                                    <option value="support_staff">Support Staff</option>
                                    <option value="admin">Super Admin</option>
                                  </optgroup>
                                </select>
                              </div>
                              <div>
                                <p className="mb-1.5 text-xs font-semibold text-[#64748B]">
                                  Granular Permissions (9 Departmental Capabilities)
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {ALL_STAFF_PERMISSIONS.map((perm) => {
                                    const checked = permsDraft.includes(perm.id);
                                    return (
                                      <label
                                        key={perm.id}
                                        title={perm.desc}
                                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                                          checked
                                            ? 'border-[#1E4FD6] bg-blue-50 text-[#0F233C]'
                                            : 'border-[#E2E8F0] bg-white text-[#64748B]'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => togglePerm(perm.id)}
                                          className="h-3.5 w-3.5 accent-[#1E4FD6]"
                                        />
                                        <span>{perm.label}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                            <div className="flex gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={savingId === u.id}
                                onClick={() => handleSaveRole(u)}
                                className="h-9 rounded-lg bg-[#0F233C] px-4 text-xs font-semibold text-white hover:bg-[#1E4FD6] disabled:opacity-60"
                              >
                                {savingId === u.id ? 'Saving...' : 'Save Role & Permissions'}
                              </button>
                            </div>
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
            Page {safePage} of {totalPages}
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 font-medium text-[#0F172A] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 font-medium text-[#0F172A] disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
