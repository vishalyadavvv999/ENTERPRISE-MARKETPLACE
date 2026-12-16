import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Activity,
  Archive,
  Bell,
  Download,
  FileSpreadsheet,
  Globe,
  ImagePlus,
  Layers,
  Phone,
  Save,
  Send,
  Settings,
  ShieldCheck,
  Sliders,
  Star,
  UploadCloud,
} from 'lucide-react';
import {
  ActivityLog,
  AdminContactInfo,
  Category,
  MarketplaceListing,
  MonetizationSettings,
  SiteConfig,
  User,
  UserRole,
  WebsiteBannerSlide,
} from '../../types';
import { AdminEnrichedUser, RecycleBinBundle, adminService } from '../../services/adminService';
import { uploadService } from '../../services/uploadService';
import { AdminContactConfiguration } from './AdminContactConfiguration';
import { AdminActivityLogsTab } from './AdminActivityLogsTab';
import { AdminUsersPermissionsTab } from './AdminUsersPermissionsTab';
import { AdminRecycleBinTab } from './AdminRecycleBinTab';
import { formatDateTime } from '../../utils/formatters';
import { auth, formatAppErrorMessage } from '../../firebase';
import { backupService, type FirestoreBackupBundle } from '../../services/backupService';

interface AdminWebsiteSettingsSectionProps {
  initialSubTab?: string;
  siteConfig: SiteConfig;
  monetizationSettings: MonetizationSettings;
  contactInfo: AdminContactInfo;
  listings: MarketplaceListing[];
  categories: Category[];
  users: AdminEnrichedUser[];
  activityLogs: ActivityLog[];
  recycleBin: RecycleBinBundle;
  currentUserRole?: UserRole;
  onUpdateSiteConfig: (updates: Partial<SiteConfig>) => Promise<SiteConfig>;
  onUpdateMonetizationSettings: (
    updates: Partial<MonetizationSettings>
  ) => Promise<MonetizationSettings>;
  onUpdateContactInfo: (updates: Partial<AdminContactInfo>) => Promise<AdminContactInfo>;
  onBroadcastNotification: (
    title: string,
    message: string,
    options?: { targetRoute?: string; recipientRoles?: UserRole[] }
  ) => Promise<void>;
  onUpdateUserStatus: (userId: string, status: User['status']) => Promise<void>;
  onUpdateUserRoleAndPermissions: (
    userId: string,
    role: UserRole,
    permissions: string[]
  ) => Promise<User>;
  onRestoreTrash: (type: 'catalogue' | 'auction' | 'listing', id: string) => Promise<void>;
  onPurgeTrash: (type: 'catalogue' | 'auction' | 'listing', id: string) => Promise<void>;
  onRefreshAudit: () => Promise<void>;
  onRefreshTrash: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

type SettingsSubTab =
  | 'banners'
  | 'featured'
  | 'branding'
  | 'contact'
  | 'notifications'
  | 'reports'
  | 'activity_logs'
  | 'permissions'
  | 'recycle_bin'
  | 'config';

export const AdminWebsiteSettingsSection: React.FC<AdminWebsiteSettingsSectionProps> = ({
  initialSubTab,
  siteConfig,
  monetizationSettings,
  contactInfo,
  listings,
  categories,
  users,
  activityLogs,
  recycleBin,
  currentUserRole,
  onUpdateSiteConfig,
  onUpdateMonetizationSettings,
  onUpdateContactInfo,
  onBroadcastNotification,
  onUpdateUserStatus,
  onUpdateUserRoleAndPermissions,
  onRestoreTrash,
  onPurgeTrash,
  onRefreshAudit,
  onRefreshTrash,
  onNotify,
  onError,
}) => {
  const [subTab, setSubTab] = useState<SettingsSubTab>('banners');
  const [saving, setSaving] = useState(false);
  const [backupProgress, setBackupProgress] = useState('');
  const [lastBackupMeta, setLastBackupMeta] = useState<FirestoreBackupBundle['metadata'] | null>(
    null
  );
  const [lastBackupWarnings, setLastBackupWarnings] = useState<string[]>([]);

  // Banners form
  const [bannersDraft, setBannersDraft] = useState<WebsiteBannerSlide[]>(siteConfig.banners || []);
  const [uploadingSlideIdx, setUploadingSlideIdx] = useState<number | null>(null);

  // Featured form
  const [featuredIds, setFeaturedIds] = useState<string[]>(siteConfig.featuredListingIds || []);
  const [featuredCatSlugs, setFeaturedCatSlugs] = useState<string[]>(
    siteConfig.featuredCategorySlugs || []
  );
  const [tickerText, setTickerText] = useState(monetizationSettings.siteBannerText || '');

  // Branding & content form
  const [brandingForm, setBrandingForm] = useState({
    siteTitle: siteConfig.siteTitle || 'GLOBAL E-MARKETPLACE',
    logoText: siteConfig.logoText || 'GLOBAL E-MARKETPLACE',
    siteTagline: siteConfig.siteTagline || '',
    aboutContent: siteConfig.aboutContent || '',
    marketplacePolicy: siteConfig.marketplacePolicy || '',
  });

  // Website config form
  const [configForm, setConfigForm] = useState({
    idleTimeoutMinutes: String(siteConfig.idleTimeoutMinutes || 45),
    externalAuctionUrl: siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in',
    freeLaunchPhase: monetizationSettings.freeLaunchPhase !== false,
  });

  // Broadcast form
  const [broadcastForm, setBroadcastForm] = useState({
    title: '',
    message: '',
    targetRoute: '/marketplace',
    audience: 'all' as 'all' | 'buyer' | 'seller' | 'both',
  });

  useEffect(() => {
    setBannersDraft(siteConfig.banners || []);
    setFeaturedIds(siteConfig.featuredListingIds || []);
    setFeaturedCatSlugs(siteConfig.featuredCategorySlugs || []);
    setBrandingForm({
      siteTitle: siteConfig.siteTitle || 'GLOBAL E-MARKETPLACE',
      logoText: siteConfig.logoText || 'GLOBAL E-MARKETPLACE',
      siteTagline: siteConfig.siteTagline || '',
      aboutContent: siteConfig.aboutContent || '',
      marketplacePolicy: siteConfig.marketplacePolicy || '',
    });
    setConfigForm({
      idleTimeoutMinutes: String(siteConfig.idleTimeoutMinutes || 45),
      externalAuctionUrl: siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in',
      freeLaunchPhase: monetizationSettings.freeLaunchPhase !== false,
    });
  }, [siteConfig, monetizationSettings.freeLaunchPhase]);

  useEffect(() => {
    setTickerText(monetizationSettings.siteBannerText || '');
  }, [monetizationSettings.siteBannerText]);

  useEffect(() => {
    if (!initialSubTab) return;
    const valid: SettingsSubTab[] = [
      'banners',
      'featured',
      'branding',
      'contact',
      'notifications',
      'reports',
      'activity_logs',
      'permissions',
      'recycle_bin',
      'config',
    ];
    if (valid.includes(initialSubTab as SettingsSubTab)) {
      setSubTab(initialSubTab as SettingsSubTab);
    }
  }, [initialSubTab]);

  const handleSaveBanners = async () => {
    setSaving(true);
    try {
      await onUpdateSiteConfig({ banners: bannersDraft });
      onNotify('Homepage banners updated across the live site.');
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Unable to save banners.'));
    } finally {
      setSaving(false);
    }
  };

  const handleBannerImageUpload = async (idx: number, file: File) => {
    setUploadingSlideIdx(idx);
    try {
      const url = await uploadService.uploadImage(file);
      setBannersDraft((prev) =>
        prev.map((slide, i) => (i === idx ? { ...slide, imageUrl: url } : slide))
      );
      onNotify(`Uploaded banner image for Slide ${idx + 1}. Click Save Banners to publish.`);
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Banner image upload failed.'));
    } finally {
      setUploadingSlideIdx(null);
    }
  };

  const handleSaveFeatured = async () => {
    setSaving(true);
    try {
      await onUpdateSiteConfig({
        featuredListingIds: featuredIds,
        featuredCategorySlugs: featuredCatSlugs,
      });
      if (tickerText.trim()) {
        await onUpdateMonetizationSettings({ siteBannerText: tickerText.trim() });
      }
      onNotify('Featured products, categories & announcement bar updated.');
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Failed to save featured items.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateSiteConfig(brandingForm);
      onNotify('Website branding & content updated.');
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Failed to save branding.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const timeout = Math.min(240, Math.max(5, Number(configForm.idleTimeoutMinutes || 45)));
      await onUpdateSiteConfig({
        idleTimeoutMinutes: timeout,
        externalAuctionUrl: configForm.externalAuctionUrl.trim() || 'https://www.globaleauctions.in',
        financialModulesEnabled: false,
      });
      await onUpdateMonetizationSettings({
        freeLaunchPhase: configForm.freeLaunchPhase,
        financialModulesEnabled: false,
      });
      onNotify('Website configuration & session inactivity settings saved.');
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Failed to save configuration.'));
    } finally {
      setSaving(false);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const roles =
        broadcastForm.audience === 'all'
          ? undefined
          : ([broadcastForm.audience] as UserRole[]);
      await onBroadcastNotification(broadcastForm.title.trim(), broadcastForm.message.trim(), {
        targetRoute: broadcastForm.targetRoute.trim() || '/marketplace',
        recipientRoles: roles,
      });
      setBroadcastForm({ title: '', message: '', targetRoute: '/marketplace', audience: 'all' });
      onNotify('Platform announcement notification broadcast sent.');
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Broadcast failed.'));
    } finally {
      setSaving(false);
    }
  };

  const handleExportZip = async () => {
    setSaving(true);
    try {
      const idToken = await auth.currentUser?.getIdToken(true).catch(() => null);
      const headers: Record<string, string> = {};
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
      const res = await fetch('/api/export-zip', {
        method: 'GET',
        headers,
        credentials: 'include',
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(errData.message || 'Unable to export source archive.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'global-e-auction-marketplace-source.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      onNotify('Full codebase ZIP archive downloaded.');
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Unable to package source archive.'));
    } finally {
      setSaving(false);
    }
  };

  const exportWorkbook = async (kind: 'users' | 'listings' | 'marketplace_bundle' | 'activity') => {
    try {
      const wb = XLSX.utils.book_new();
      const dateStr = new Date().toISOString().slice(0, 10);

      if (kind === 'users') {
        const rows = users.map((u) => ({
          ID: u.id,
          Name: u.name,
          Company: u.companyName,
          Role: u.role,
          Email: u.email,
          Phone: u.phone,
          City: u.city,
          State: u.state,
          Country: u.country || 'India',
          Exporter: u.isExporter ? 'Yes' : 'No',
          Status: u.status,
          Verification: u.verificationStatus || 'unverified',
          Joined: u.joinedDate,
          LastLogin: u.lastLoginAt ? formatDateTime(u.lastLoginAt) : '',
          ProductsPosted: u.productsPosted ?? 0,
        }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Users');
        XLSX.writeFile(wb, `global-marketplace-users-${dateStr}.xlsx`);
      } else if (kind === 'listings') {
        const rows = listings
          .filter((l) => !l.isDeleted)
          .map((l) => ({
            Code: l.listingCode,
            Title: l.title,
            Category: l.categoryName,
            Subcategory: l.subcategory || '',
            Price: l.price,
            Currency: l.currency || 'INR',
            Quantity: l.quantity,
            Unit: l.unit,
            TradeTerms: l.tradeTerms || 'Local',
            Country: l.country || 'India',
            SellerCompany: l.sellerCompany,
            Status: l.status,
            Moderation: l.moderationStatus || 'approved',
            Views: l.views,
            Inquiries: l.inquiriesCount,
            CreatedAt: formatDateTime(l.createdAt),
          }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Product Listings');
        XLSX.writeFile(wb, `global-marketplace-listings-${dateStr}.xlsx`);
      } else if (kind === 'marketplace_bundle') {
        const ov = await adminService.getMarketplaceOverview();
        const rfqRows = ov.requirements.map((r) => ({
          Code: r.reqCode,
          Title: r.title,
          BuyerCompany: r.buyerCompany,
          Category: r.categoryName,
          Quantity: `${r.quantity} ${r.unit}`,
          Location: `${r.city}, ${r.state}`,
          Status: r.status,
          CreatedAt: formatDateTime(r.createdAt),
        }));
        const enqRows = ov.productInquiries.map((i) => ({
          ListingCode: i.listingCode,
          Product: i.listingTitle,
          BuyerCompany: i.buyerCompany,
          BuyerEmail: i.buyerEmail,
          SellerCompany: i.sellerCompany,
          Status: i.status,
          CreatedAt: formatDateTime(i.createdAt),
        }));
        const quoteRows = ov.quotations.map((q) => ({
          QuoteCode: q.quoteCode,
          Product: q.listingTitle,
          BuyerCompany: q.buyerCompany,
          SellerCompany: q.sellerCompany,
          Quantity: q.quantity,
          QuotedPrice: q.quotedUnitPrice || '',
          Status: q.status,
          CreatedAt: formatDateTime(q.createdAt),
        }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rfqRows), 'Buying Requirements');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(enqRows), 'Product Enquiries');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(quoteRows), 'Quotations');
        XLSX.writeFile(wb, `global-marketplace-trade-activity-${dateStr}.xlsx`);
      } else {
        const rows = activityLogs.map((a) => ({
          Timestamp: formatDateTime(a.createdAt),
          Actor: a.actorName,
          Role: a.userRole || a.actorRole,
          Company: a.companyName || '',
          ActivityType: a.activityType || a.action,
          RecordId: a.recordId || a.entityId,
          Details: a.details,
        }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Activity Logs');
        XLSX.writeFile(wb, `global-marketplace-activity-${dateStr}.xlsx`);
      }
      onNotify('Excel (.xlsx) report downloaded.');
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Unable to generate Excel report.'));
    }
  };

  const handleExportFirestoreBackup = async (mode: 'full' | 'genuine_only') => {
    if (currentUserRole !== 'admin') {
      onError('Only an authenticated Super Admin can run a full Firestore backup.');
      return;
    }
    setSaving(true);
    setBackupProgress('Verifying Super Admin authorization...');
    setLastBackupWarnings([]);
    try {
      const bundle = await backupService.exportFirestoreBackup(mode, (msg) =>
        setBackupProgress(msg)
      );
      const warnings = bundle.collectionStats
        .filter((s) => Boolean(s.error))
        .map((s) => `${s.collection}: ${s.error}`);
      setLastBackupMeta(bundle.metadata);
      setLastBackupWarnings(warnings);

      const dateStr = new Date().toISOString().slice(0, 10);
      const filename =
        mode === 'genuine_only'
          ? `gea-firestore-genuine-only-${dateStr}.json`
          : `gea-firestore-full-backup-${dateStr}.json`;

      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      onNotify(
        `Local Firestore backup downloaded (${bundle.metadata.totalDocumentsExported} docs; ${bundle.metadata.genuineDocumentsCount} genuine, ${bundle.metadata.seedModifiedDocumentsCount} modified, ${bundle.metadata.seedBaselineDocumentsCount} seed baseline).`
      );
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Unable to complete Super Admin Firestore backup.'));
    } finally {
      setSaving(false);
      setBackupProgress('');
    }
  };

  const tabs: { id: SettingsSubTab; label: string; icon: React.ReactNode }[] = [
    { id: 'banners', label: 'Homepage Banners (5)', icon: <ImagePlus className="h-3.5 w-3.5" /> },
    { id: 'featured', label: 'Featured Products & Categories', icon: <Star className="h-3.5 w-3.5" /> },
    { id: 'branding', label: 'Content & Branding', icon: <Globe className="h-3.5 w-3.5" /> },
    { id: 'contact', label: 'Contact Info', icon: <Phone className="h-3.5 w-3.5" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="h-3.5 w-3.5" /> },
    { id: 'reports', label: 'Reports & Excel Exports', icon: <FileSpreadsheet className="h-3.5 w-3.5" /> },
    { id: 'activity_logs', label: 'Activity Logs & Sessions', icon: <Activity className="h-3.5 w-3.5" /> },
    { id: 'permissions', label: 'Admin Permissions', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
    { id: 'recycle_bin', label: 'Recycle Bin', icon: <Archive className="h-3.5 w-3.5" /> },
    { id: 'config', label: 'Website Configuration', icon: <Sliders className="h-3.5 w-3.5" /> },
  ];

  const activeListings = listings.filter((l) => !l.isDeleted && l.status === 'active');

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h1 className="font-display text-lg font-bold text-[#0F233C]">
          Website &amp; Settings
        </h1>
        <p className="text-xs text-[#64748B]">
          Centralized management for homepage banners, featured catalogues, branding, official contact info, broadcasts, Excel exports, activity logs, permissions, and recycle bin.
        </p>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === t.id
                  ? 'border-[#0F233C] bg-[#0F233C] text-white'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 1. Banners (5 Slides) */}
      {subTab === 'banners' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F233C]">
                Homepage Hero Banners (5 Auto-Rotating Slides · 5s Interval)
              </h2>
              <p className="text-xs text-[#64748B]">
                Configure up to 5 banners for the homepage hero carousel. Upload custom photography or edit headlines &amp; calls-to-action.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveBanners}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white hover:bg-[#183FA8] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save All Banners'}</span>
            </button>
          </div>

          <div className="space-y-4">
            {bannersDraft.map((slide, idx) => (
              <div
                key={slide.id}
                className="grid grid-cols-1 gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 lg:grid-cols-4"
              >
                <div className="space-y-2">
                  <div className="aspect-[16/9] overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
                    <img
                      src={slide.imageUrl}
                      alt={slide.alt}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6]">
                      <UploadCloud className="h-3.5 w-3.5 text-[#1E4FD6]" />
                      <span>
                        {uploadingSlideIdx === idx ? 'Uploading...' : 'Upload Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleBannerImageUpload(idx, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#0F233C]">
                      <input
                        type="checkbox"
                        checked={slide.active}
                        onChange={(e) =>
                          setBannersDraft((prev) =>
                            prev.map((s, i) =>
                              i === idx ? { ...s, active: e.target.checked } : s
                            )
                          )
                        }
                      />
                      <span>Active</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:col-span-3">
                  <div>
                    <label className="block font-semibold text-[#0F233C]">
                      Slide {idx + 1} Theme Label
                    </label>
                    <input
                      type="text"
                      value={slide.themeLabel}
                      onChange={(e) =>
                        setBannersDraft((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, themeLabel: e.target.value } : s
                          )
                        )
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#0F233C]">Image URL</label>
                    <input
                      type="text"
                      value={slide.imageUrl}
                      onChange={(e) =>
                        setBannersDraft((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, imageUrl: e.target.value } : s
                          )
                        )
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[#0F233C]">Headline</label>
                    <input
                      type="text"
                      value={slide.headline}
                      onChange={(e) =>
                        setBannersDraft((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, headline: e.target.value } : s
                          )
                        )
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-semibold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[#0F233C]">Description</label>
                    <input
                      type="text"
                      value={slide.description}
                      onChange={(e) =>
                        setBannersDraft((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, description: e.target.value } : s
                          )
                        )
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#0F233C]">CTA Button Label</label>
                    <input
                      type="text"
                      value={slide.ctaLabel}
                      onChange={(e) =>
                        setBannersDraft((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, ctaLabel: e.target.value } : s
                          )
                        )
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#0F233C]">CTA Route</label>
                    <input
                      type="text"
                      value={slide.ctaTo}
                      onChange={(e) =>
                        setBannersDraft((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, ctaTo: e.target.value } : s
                          )
                        )
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Featured Products & Categories */}
      {subTab === 'featured' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F233C]">
                Featured Products, Featured Categories &amp; Top Announcement
              </h2>
              <p className="text-xs text-[#64748B]">
                Curate which listings and industrial categories appear prominently on the homepage.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveFeatured}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white hover:bg-[#183FA8] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Featured Selections</span>
            </button>
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-[#0F233C]">
              Marketplace Announcement Banner Text
            </label>
            <input
              type="text"
              value={tickerText}
              onChange={(e) => setTickerText(e.target.value)}
              className="mt-1.5 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
            />
          </div>

          <div>
            <h3 className="mb-2 flex items-center gap-1.5 font-display text-sm font-bold text-[#0F233C]">
              <Layers className="h-4 w-4 text-[#1E4FD6]" />
              <span>Featured Categories ({featuredCatSlugs.length} selected)</span>
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 text-xs">
              {categories.map((cat) => {
                const checked = featuredCatSlugs.includes(cat.slug);
                return (
                  <label
                    key={cat.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 font-medium ${
                      checked
                        ? 'border-[#1E4FD6] bg-blue-50 text-[#0F233C]'
                        : 'border-[#E2E8F0] bg-white text-[#475569]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setFeaturedCatSlugs((prev) =>
                          prev.includes(cat.slug)
                            ? prev.filter((s) => s !== cat.slug)
                            : [...prev, cat.slug]
                        )
                      }
                    />
                    <span className="truncate">{cat.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="mb-2 flex items-center gap-1.5 font-display text-sm font-bold text-[#0F233C]">
              <Star className="h-4 w-4 text-[#1E4FD6]" />
              <span>Featured Products ({featuredIds.length} selected)</span>
            </h3>
            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 text-xs">
              {activeListings.map((l) => {
                const checked = featuredIds.includes(l.id);
                return (
                  <label
                    key={l.id}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                      checked
                        ? 'border-[#1E4FD6] bg-blue-50 text-[#0F233C]'
                        : 'border-[#E2E8F0] bg-white text-[#475569]'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setFeaturedIds((prev) =>
                            prev.includes(l.id)
                              ? prev.filter((id) => id !== l.id)
                              : [...prev, l.id]
                          )
                        }
                      />
                      <span className="truncate font-medium">{l.title}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[#64748B]">
                      {l.listingCode}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. Branding & Website Content */}
      {subTab === 'branding' && (
        <form
          onSubmit={handleSaveBranding}
          className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 text-xs"
        >
          <div className="border-b border-[#E2E8F0] pb-4">
            <h2 className="font-display text-base font-bold text-[#0F233C]">
              Company Logo, Branding &amp; Website Content
            </h2>
            <p className="text-[#64748B]">
              Customize public GLOBAL E-MARKETPLACE brand titles, about statement, and marketplace policy copy.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[#0F233C]">Platform Name</label>
              <input
                type="text"
                value={brandingForm.siteTitle}
                onChange={(e) => setBrandingForm({ ...brandingForm, siteTitle: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-semibold"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0F233C]">Navbar Logo Text</label>
              <input
                type="text"
                value={brandingForm.logoText}
                onChange={(e) => setBrandingForm({ ...brandingForm, logoText: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-semibold"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#0F233C]">Tagline</label>
              <input
                type="text"
                value={brandingForm.siteTagline}
                onChange={(e) => setBrandingForm({ ...brandingForm, siteTagline: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#0F233C]">About Content</label>
              <textarea
                rows={3}
                value={brandingForm.aboutContent}
                onChange={(e) => setBrandingForm({ ...brandingForm, aboutContent: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-3"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#0F233C]">
                Marketplace Policy &amp; Free Launch Notice
              </label>
              <textarea
                rows={3}
                value={brandingForm.marketplacePolicy}
                onChange={(e) =>
                  setBrandingForm({ ...brandingForm, marketplacePolicy: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-3"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-5 font-semibold text-white hover:bg-[#183FA8]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save Branding & Content'}</span>
          </button>
        </form>
      )}

      {/* 4. Official Contact Info */}
      {subTab === 'contact' && (
        <AdminContactConfiguration initialConfig={contactInfo} onSave={onUpdateContactInfo} />
      )}

      {/* 5. Notifications Broadcast */}
      {subTab === 'notifications' && (
        <form
          onSubmit={handleBroadcast}
          className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 text-xs"
        >
          <div className="border-b border-[#E2E8F0] pb-4">
            <h2 className="font-display text-base font-bold text-[#0F233C]">
              Send Platform Notification Broadcast
            </h2>
            <p className="text-[#64748B]">
              Deliver important marketplace updates or trade alerts to registered buyer and seller portals.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[#0F233C]">Announcement Title *</label>
              <input
                type="text"
                required
                value={broadcastForm.title}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
                placeholder="e.g., New International Export Categories Live"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0F233C]">Target Audience</label>
              <select
                value={broadcastForm.audience}
                onChange={(e) =>
                  setBroadcastForm({
                    ...broadcastForm,
                    audience: e.target.value as 'all' | 'buyer' | 'seller' | 'both',
                  })
                }
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              >
                <option value="all">All Registered Users</option>
                <option value="buyer">Buyers Only</option>
                <option value="seller">Sellers Only</option>
                <option value="both">Buyer + Seller Accounts</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#0F233C]">Message *</label>
              <textarea
                rows={3}
                required
                value={broadcastForm.message}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
                placeholder="Write a clear, concise platform announcement..."
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-3"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0F233C]">Destination Route</label>
              <input
                type="text"
                value={broadcastForm.targetRoute}
                onChange={(e) =>
                  setBroadcastForm({ ...broadcastForm, targetRoute: e.target.value })
                }
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-5 font-semibold text-white hover:bg-[#183FA8]"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{saving ? 'Sending...' : 'Send Broadcast'}</span>
          </button>
        </form>
      )}

      {/* 6. Reports & Excel Exports */}
      {subTab === 'reports' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <div className="border-b border-[#E2E8F0] pb-4">
            <h2 className="font-display text-base font-bold text-[#0F233C]">
              Reports &amp; Excel (.xlsx) Exports
            </h2>
            <p className="text-xs text-[#64748B]">
              Download real database-backed spreadsheets for authorised compliance and business reporting.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                id: 'users' as const,
                title: 'Registered Users & Companies',
                desc: `${users.length} accounts with roles, contacts, KYC & login timestamps.`,
              },
              {
                id: 'listings' as const,
                title: 'Product Listings Catalogue',
                desc: `${listings.filter((l) => !l.isDeleted).length} listings with currency, trade terms & views.`,
              },
              {
                id: 'marketplace_bundle' as const,
                title: 'Enquiries, RFQs & Quotations',
                desc: 'Multi-sheet workbook covering Buyer RFQs, Enquiries & B2B Quotations.',
              },
              {
                id: 'activity' as const,
                title: 'Platform Activity Audit Log',
                desc: `${activityLogs.length} server-recorded events with timestamps & actors.`,
              },
            ].map((rep) => (
              <div
                key={rep.id}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
              >
                <div>
                  <FileSpreadsheet className="h-5 w-5 text-[#1E4FD6]" />
                  <h3 className="mt-2 font-display text-sm font-bold text-[#0F233C]">
                    {rep.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B]">{rep.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => exportWorkbook(rep.id)}
                  className="mt-4 inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#0F233C] px-3 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download .xlsx</span>
                </button>
              </div>
            ))}
          </div>

          {currentUserRole === 'admin' && (
            <div className="mt-6 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F233C]">
                    <ShieldCheck className="h-4 w-4 text-[#1E4FD6]" />
                    <span>Super Admin Pre-Migration Firestore Backup (Local JSON Only)</span>
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Read-only export across all 28 collections and user subcollections (private PII, wishlist, saved searches) with UID email relationships and non-destructive genuine-vs-seed classification. Files download directly to your computer and are never stored publicly.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleExportFirestoreBackup('genuine_only')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-3.5 text-xs font-semibold text-white hover:bg-[#183FA8] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Genuine &amp; Modified (.json)</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleExportFirestoreBackup('full')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F233C] px-3.5 text-xs font-semibold text-white hover:bg-[#152D4B] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Full Lossless Snapshot (.json)</span>
                  </button>
                </div>
              </div>

              {backupProgress && (
                <p className="text-xs font-medium text-[#1E4FD6]">{backupProgress}</p>
              )}

              {lastBackupMeta && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                  Last export ({lastBackupMeta.mode}) from{' '}
                  <span className="font-mono">{lastBackupMeta.sourceProjectId}</span>:{' '}
                  <strong>{lastBackupMeta.totalDocumentsExported}</strong> exported (
                  <strong>{lastBackupMeta.genuineDocumentsCount}</strong> genuine,{' '}
                  <strong>{lastBackupMeta.seedModifiedDocumentsCount}</strong> seed-modified,{' '}
                  <strong>{lastBackupMeta.seedBaselineDocumentsCount}</strong> seed-baseline).
                </div>
              )}

              {lastBackupWarnings.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  Partial collection warnings: {lastBackupWarnings.join(' | ')}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 7. Activity Logs & Sessions */}
      {subTab === 'activity_logs' && (
        <AdminActivityLogsTab logs={activityLogs} onRefresh={onRefreshAudit} onError={onError} />
      )}

      {/* 8. Admin Permissions */}
      {subTab === 'permissions' && (
        <AdminUsersPermissionsTab
          users={users}
          currentUserRole={currentUserRole}
          onUpdateStatus={onUpdateUserStatus}
          onUpdateRoleAndPermissions={onUpdateUserRoleAndPermissions}
          onNotify={onNotify}
          onError={onError}
        />
      )}

      {/* 9. Recycle Bin */}
      {subTab === 'recycle_bin' && (
        <AdminRecycleBinTab
          recycleBin={recycleBin}
          onRestore={onRestoreTrash}
          onPurge={onPurgeTrash}
          onRefresh={onRefreshTrash}
          onNotify={onNotify}
          onError={onError}
        />
      )}

      {/* 10. Website Configuration & Source ZIP */}
      {subTab === 'config' && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5 text-xs"
        >
          <div className="border-b border-[#E2E8F0] pb-4">
            <h2 className="font-display text-base font-bold text-[#0F233C]">
              Website Configuration, Session Security &amp; Backup
            </h2>
            <p className="text-[#64748B]">
              Control inactivity session timeout, free-launch mode, and external official auction portal routing.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[#0F233C]">
                Session Inactivity Timeout (Minutes)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                value={configForm.idleTimeoutMinutes}
                onChange={(e) =>
                  setConfigForm({ ...configForm, idleTimeoutMinutes: e.target.value })
                }
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">
                Sessions exceeding this idle window expire automatically on the server.
              </p>
            </div>

            <div>
              <label className="block font-semibold text-[#0F233C]">
                External Official Auction Portal URL
              </label>
              <input
                type="url"
                value={configForm.externalAuctionUrl}
                onChange={(e) =>
                  setConfigForm({ ...configForm, externalAuctionUrl: e.target.value })
                }
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 font-semibold text-[#0F233C]">
              <input
                type="checkbox"
                checked={configForm.freeLaunchPhase}
                onChange={(e) =>
                  setConfigForm({ ...configForm, freeLaunchPhase: e.target.checked })
                }
              />
              <span>Free Launch Phase Active (Zero listing fees &amp; zero commissions)</span>
            </label>

            <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div>
                <p className="font-semibold text-[#0F233C]">
                  Paid Checkout, EMD &amp; Auction Bidding Modules
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Disabled during free launch phase while preserving historical code &amp; records.
                </p>
              </div>
              <span className="rounded bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                Hidden &amp; Locked
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-5 font-semibold text-white hover:bg-[#183FA8]"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Website Configuration'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportZip}
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 font-semibold text-[#0F233C] hover:border-[#1E4FD6] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5 text-[#1E4FD6]" />
              <span>Export Full Codebase Backup (.zip)</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
