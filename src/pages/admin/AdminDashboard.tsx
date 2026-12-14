import React, { useCallback, useEffect, useState } from 'react';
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

  const [activeTab, setActiveTab] = useState<AdminPrimarySection>(() => {
    const t = searchParams.get('tab');
    if (t === 'users' || t === 'marketplace' || t === 'website_settings') return t;
    return 'dashboard';
  });
  const [subTabHint, setSubTabHint] = useState<string | undefined>(undefined);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [enrichedUsers, setEnrichedUsers] = useState<AdminEnrichedUser[]>(contextUsers);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setEnrichedUsers(contextUsers as AdminEnrichedUser[]);
  }, [contextUsers]);

  useEffect(() => {
    if (adminLoadError) {
      setNotice({ type: 'error', text: adminLoadError });
    }
  }, [adminLoadError]);

  const loadOverviewAndUsers = useCallback(async () => {
    if (!authReady || !user || !isStaffRole(user.role)) return;
    setOverviewLoading(true);
    try {
      const [ov, userList] = await Promise.all([
        adminService.getOverview(),
        adminService.listUsers(),
      ]);
      setOverview(ov);
      setEnrichedUsers(userList);
    } catch (err) {
      setNotice({
        type: 'error',
        text: formatAppErrorMessage(err, 'Unable to load Admin Dashboard records.'),
      });
    } finally {
      setOverviewLoading(false);
    }
  }, [authReady, user]);

  useEffect(() => {
    if (authReady && user && isStaffRole(user.role)) {
      loadOverviewAndUsers();
    }
  }, [authReady, user, loadOverviewAndUsers]);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'dashboard' || t === 'users' || t === 'marketplace' || t === 'website_settings') {
      setActiveTab(t);
    }
  }, [searchParams]);

  const handleNavigate = (section: AdminPrimarySection, subTab?: string) => {
    setSubTabHint(subTab);
    setActiveTab(section);
  };

  const pendingApprovalsCount =
    (overview?.stats?.pendingListingApprovals ?? 0) +
    (overview?.stats?.pendingVerifications ?? 0);

  // Strictly 4 Primary Navigation Sections as specified
  const navItems: SidebarNavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: 'users',
      label: 'User Management',
      icon: <Users className="h-4 w-4" />,
      badge: overview?.stats?.pendingVerifications || undefined,
    },
    {
      id: 'marketplace',
      label: 'Marketplace Management',
      icon: <Store className="h-4 w-4" />,
      badge: pendingApprovalsCount > 0 ? pendingApprovalsCount : undefined,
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
          currentUserRole={user?.role}
          initialSubTab={subTabHint}
          onRefresh={loadOverviewAndUsers}
          onUpdateStatus={updateUserAccountStatus}
          onRestoreUser={restoreUserAccount}
          onUpdateRoleAndPermissions={updateUserRoleAndPermissions}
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
          onUpdateMonetizationSettings={updateMonetizationSettings}
          onUpdateContactInfo={updateContactInfo}
          onBroadcastNotification={broadcastNotification}
          onUpdateUserStatus={updateUserAccountStatus}
          onUpdateUserRoleAndPermissions={updateUserRoleAndPermissions}
          onRestoreTrash={restoreFromRecycleBin}
          onPurgeTrash={purgeFromRecycleBin}
          onRefreshAudit={refreshAdminAuditData}
          onRefreshTrash={refreshAdminReportsAndTrash}
          onNotify={(text) => setNotice({ type: 'success', text })}
          onError={(text) => setNotice({ type: 'error', text: formatAppErrorMessage(text) })}
        />
      )}
    </DashboardLayout>
  );
};
