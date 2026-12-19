import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  LayoutDashboard,
  Settings,
  Store,
  Users,
  X,
} from 'lucide-react';
import { DashboardLayout, SidebarNavItem } from '../../components/layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { AdminOverviewSection } from '../../components/admin/AdminOverviewSection';
import { AdminUsersSection } from '../../components/admin/AdminUsersSection';
import { AdminMarketplaceSection } from '../../components/admin/AdminMarketplaceSection';
import { AdminWebsiteSettingsSection } from '../../components/admin/AdminWebsiteSettingsSection';
import { formatAppErrorMessage } from '../../firebase';
import { isStaffRole } from '../../utils/rbac';
import {
  AdminEnrichedUser,
  AdminOverviewResponse,
  MissingUserProfileSignal,
  adminService,
} from '../../services/adminService';

type AdminPrimarySection = 'dashboard' | 'users' | 'marketplace' | 'website_settings';

export const AdminDashboard: React.FC = () => {
  const { user, authReady } = useAuth();
  const [searchParams] = useSearchParams();
  const {
    listings,
    categories,
    users: contextUsers,
    adminVerifications,
    listingReports,
    recycleBin,
    activityLogs,
    siteConfig,
    monetizationSettings,
    adminContactInfo,
    updateSiteConfig,
    updateSiteConfigWithStatus,
    updateMonetizationSettings,
    updateContactInfo,
    updateUserAccountStatus,
    restoreUserAccount,
    updateUserRoleAndPermissions,
    reviewAdminVerification,
    updateListing,
    deleteListing,
    addCategory,
    updateCategory,
    deleteCategory,
    initializeMiscellaneousCategory,
    updateAdminRequirementStatus,
    deleteAdminRequirement,
    updateListingReport,
    updateBusinessInquiryStatus,
    broadcastNotification,
    restoreFromRecycleBin,
    purgeFromRecycleBin,
    refreshAdminAuditData,
    refreshAdminReportsAndTrash,
    adminLoadError,
    clearAdminLoadError,
  } = useMarketplace();

  const resolvePrimaryTab = (raw: string | null): AdminPrimarySection | null => {
    if (raw === 'dashboard' || raw === 'overview') return 'dashboard';
    if (raw === 'users' || raw === 'marketplace' || raw === 'website_settings') return raw;
    if (raw === 'marketplace_ads') return 'marketplace';
    return null;
  };

  const [activeTab, setActiveTab] = useState<AdminPrimarySection>(
    () => resolvePrimaryTab(searchParams.get('tab')) ?? 'dashboard'
  );
  const [subTabHint, setSubTabHint] = useState<string | undefined>(
    () => searchParams.get('subtab') || undefined
  );

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [enrichedUsers, setEnrichedUsers] = useState<AdminEnrichedUser[]>(contextUsers);
  const [missingProfiles, setMissingProfiles] = useState<MissingUserProfileSignal[]>([]);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const hasLoadedUsersRef = useRef(false);
  const refreshAuditRef = useRef(refreshAdminAuditData);
  const currentUserId = user?.id;
  const currentUserRole = user?.role;

  useEffect(() => {
    refreshAuditRef.current = refreshAdminAuditData;
  }, [refreshAdminAuditData]);

  useEffect(() => {
    if (!hasLoadedUsersRef.current && contextUsers.length > 0) {
      setEnrichedUsers(contextUsers as AdminEnrichedUser[]);
    }
  }, [contextUsers]);

  useEffect(() => {
    if (adminLoadError) {
      setNotice({ type: 'error', text: adminLoadError });
    }
  }, [adminLoadError]);

  const loadOverviewAndUsers = useCallback(async () => {
    if (!authReady || !currentUserId || !isStaffRole(currentUserRole)) return;
    setOverviewLoading(true);
    try {
      const ov = await adminService.getOverview();
      setOverview(ov);
      const loadedUsers = ov.users ?? (await adminService.listUsers());
      setEnrichedUsers(loadedUsers);
      hasLoadedUsersRef.current = true;
      setMissingProfiles(
        ov.missingUserProfiles ??
          (await adminService
            .listMissingUserProfiles(new Set(loadedUsers.map((u) => u.id)))
            .catch(() => []))
      );
      void refreshAuditRef.current();
    } catch (err) {
      try {
        const fallbackUsers = await adminService.listUsers();
        setEnrichedUsers(fallbackUsers);
        hasLoadedUsersRef.current = true;
        const missing = await adminService
          .listMissingUserProfiles(new Set(fallbackUsers.map((u) => u.id)))
          .catch(() => []);
        setMissingProfiles(missing);
      } catch {
        // Keep primary overview error message below
      }
      setNotice({
        type: 'error',
        text: formatAppErrorMessage(err, 'Unable to load Admin Dashboard records.'),
      });
    } finally {
      setOverviewLoading(false);
    }
  }, [authReady, currentUserId, currentUserRole]);

  useEffect(() => {
    if (authReady && currentUserId && isStaffRole(currentUserRole)) {
      loadOverviewAndUsers();
    }
  }, [authReady, currentUserId, currentUserRole, loadOverviewAndUsers]);

  const handleUpdateUserStatus: typeof updateUserAccountStatus = async (userId, status) => {
    await updateUserAccountStatus(userId, status);
    setEnrichedUsers((prev) =>
      prev.map((u) =>
        u.id === userId
          ? {
              ...u,
              status,
              verificationStatus: status === 'verified' ? 'approved' : u.verificationStatus,
            }
          : u
      )
    );
  };

  const handleRestoreUser: typeof restoreUserAccount = async (userId) => {
    const updated = await restoreUserAccount(userId);
    setEnrichedUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...updated } : u)));
    return updated;
  };

  const handleUpdateUserRoleAndPermissions: typeof updateUserRoleAndPermissions = async (
    userId,
    role,
    permissions
  ) => {
    const updated = await updateUserRoleAndPermissions(userId, role, permissions);
    setEnrichedUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...updated } : u)));
    return updated;
  };

  useEffect(() => {
    const resolved = resolvePrimaryTab(searchParams.get('tab'));
    if (resolved) {
      setActiveTab(resolved);
    }
    const st = searchParams.get('subtab');
    if (st) {
      setSubTabHint(st);
    }
  }, [searchParams]);

  const handleNavigate = (section: AdminPrimarySection, subTab?: string) => {
    setSubTabHint(subTab);
    setActiveTab(section);
  };

  // Strictly 4 Primary Navigation Sections as specified
  const navItems: SidebarNavItem[] = [
    {
      id: 'dashboard',
      label: 'Overview & Analytics',
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: 'users',
      label: 'User Management',
      icon: <Users className="h-4 w-4" />,
      badge:
        (overview?.stats?.pendingUsersCount ?? overview?.stats?.pendingVerifications) || undefined,
    },
    {
      id: 'marketplace',
      label: 'Marketplace Management',
      icon: <Store className="h-4 w-4" />,
      badge: overview?.stats?.pendingListingApprovals || undefined,
    },
    {
      id: 'website_settings',
      label: 'Website & Settings',
      icon: <Settings className="h-4 w-4" />,
    },
  ];

  return (
    <DashboardLayout
      portalTitle="GLOBAL E-MARKETPLACE Admin"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={(id) => {
        setSubTabHint(undefined);
        setActiveTab(id as AdminPrimarySection);
      }}
    >
      {notice && (
        <div
          className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
            )}
            <span>{notice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              clearAdminLoadError();
            }}
            className="rounded p-1 hover:bg-black/5"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {activeTab === 'dashboard' && (
        <AdminOverviewSection
          overview={overview}
          loading={overviewLoading}
          onRefresh={loadOverviewAndUsers}
          onNavigate={handleNavigate}
        />
      )}

      {activeTab === 'users' && (
        <AdminUsersSection
          users={enrichedUsers}
          verifications={adminVerifications}
          missingProfiles={missingProfiles}
          currentUserRole={user?.role}
          initialSubTab={subTabHint}
          onRefresh={loadOverviewAndUsers}
          onUpdateStatus={handleUpdateUserStatus}
          onRestoreUser={handleRestoreUser}
          onUpdateRoleAndPermissions={handleUpdateUserRoleAndPermissions}
          onReviewVerification={reviewAdminVerification}
          onNotify={(text) => setNotice({ type: 'success', text })}
          onError={(text) => setNotice({ type: 'error', text: formatAppErrorMessage(text) })}
        />
      )}

      {activeTab === 'marketplace' && (
        <AdminMarketplaceSection
          initialSubTab={subTabHint}
          categories={categories}
          listingReports={listingReports}
          onUpdateListing={updateListing}
          onDeleteListing={deleteListing}
          onAddCategory={addCategory}
          onUpdateCategory={updateCategory}
          onDeleteCategory={deleteCategory}
          onInitializeMiscCategory={initializeMiscellaneousCategory}
          onUpdateRequirementStatus={updateAdminRequirementStatus}
          onDeleteRequirement={deleteAdminRequirement}
          onUpdateReport={updateListingReport}
          onUpdateBusinessInquiryStatus={updateBusinessInquiryStatus}
          onNotify={(text) => setNotice({ type: 'success', text })}
          onError={(text) => setNotice({ type: 'error', text: formatAppErrorMessage(text) })}
        />
      )}

      {activeTab === 'website_settings' && (
        <AdminWebsiteSettingsSection
          initialSubTab={subTabHint}
          siteConfig={siteConfig}
          monetizationSettings={monetizationSettings}
          contactInfo={adminContactInfo}
          listings={listings}
          categories={categories}
          users={enrichedUsers}
          activityLogs={activityLogs}
          recycleBin={recycleBin}
          currentUserRole={user?.role}
          onUpdateSiteConfig={updateSiteConfig}
          onUpdateSiteConfigWithStatus={updateSiteConfigWithStatus}
          onUpdateMonetizationSettings={updateMonetizationSettings}
          onUpdateContactInfo={updateContactInfo}
          onBroadcastNotification={broadcastNotification}
          onUpdateUserStatus={handleUpdateUserStatus}
          onUpdateUserRoleAndPermissions={handleUpdateUserRoleAndPermissions}
          onRestoreTrash={restoreFromRecycleBin}
          onPurgeTrash={purgeFromRecycleBin}
          onRefreshAudit={refreshAdminAuditData}
          onRefreshUsers={loadOverviewAndUsers}
          onRefreshTrash={refreshAdminReportsAndTrash}
          onNotify={(text) => setNotice({ type: 'success', text })}
          onError={(text) => setNotice({ type: 'error', text: formatAppErrorMessage(text) })}
        />
      )}
    </DashboardLayout>
  );
};
