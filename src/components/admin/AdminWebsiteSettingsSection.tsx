import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Bell,
  Briefcase,
  Compass,
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  ImagePlus,
  Info,
  KeyRound,
  Layers,
  MessageSquare,
  Package,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Settings,
  ShieldCheck,
  Sliders,
  Star,
  Target,
  Trash2,
  UploadCloud,
  Users,
} from 'lucide-react';
import {
  ActivityLog,
  AdminContactInfo,
  BrandTaglines,
  Category,
  MarketplaceListing,
  MonetizationSettings,
  SiteConfig,
  User,
  UserRole,
  UserSession,
  WebsiteBannerSlide,
} from '../../types';
import {
  AdminEnrichedUser,
  AdminMarketplaceOverview,
  RecycleBinBundle,
  SiteConfigSaveResult,
  adminService,
} from '../../services/adminService';
import { uploadService } from '../../services/uploadService';
import { AdminContactConfiguration } from './AdminContactConfiguration';
import { AdminActivityLogsTab } from './AdminActivityLogsTab';
import { AdminUsersPermissionsTab } from './AdminUsersPermissionsTab';
import { AdminRecycleBinTab } from './AdminRecycleBinTab';
import { AdminManagementReviewCard } from './AdminManagementReviewCard';
import { formatDateTime } from '../../utils/formatters';
import { ROLE_LABELS } from '../../utils/rbac';
import { auth, formatAppErrorMessage } from '../../firebase';
import { backupService, type FirestoreBackupBundle } from '../../services/backupService';
import { ResolvedImg } from '../common/ResolvedImg';
import {
  BRANDING_LIMITS,
  BRAND_TAGLINE_META,
  DEFAULT_BRANDING_CONTENT,
  DEFAULT_BRAND_TAGLINES,
  areBrandingFieldsEqual,
  getResolvedBrandTaglines,
  getResolvedVisionMission,
  sanitizeBrandingFields,
} from '../../utils/brandingUtils';
import {
  REPORT_RANGE_LABELS,
  ReportRange,
  downloadTextFile,
  filterByDateRange,
  rowsToCsv,
  summarizeAdminReports,
} from '../../utils/adminReportUtils';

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
  onUpdateSiteConfigWithStatus?: (updates: Partial<SiteConfig>) => Promise<SiteConfigSaveResult>;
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
  onRefreshUsers?: () => Promise<void>;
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

const VALID_SETTINGS_SUBTABS: readonly SettingsSubTab[] = [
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

function resolveInitialSubTab(tab?: string): SettingsSubTab {
  if (tab && VALID_SETTINGS_SUBTABS.includes(tab as SettingsSubTab)) {
    return tab as SettingsSubTab;
  }
  return 'banners';
}

interface BrandingFormState {
  siteTitle: string;
  logoText: string;
  siteTagline: string;
  aboutContent: string;
  marketplacePolicy: string;
  brandTaglines: BrandTaglines;
  visionTitle: string;
  visionStatement: string;
  missionTitle: string;
  missionPoints: string[];
}

function buildBrandingFormFromConfig(config: SiteConfig): BrandingFormState {
  const vm = getResolvedVisionMission(config);
  return {
    siteTitle: config.siteTitle || 'GLOBAL E-MARKETPLACE',
    logoText: config.logoText || 'GLOBAL E-MARKETPLACE',
    siteTagline: config.siteTagline || DEFAULT_BRAND_TAGLINES.hero,
    aboutContent: config.aboutContent || '',
    marketplacePolicy: config.marketplacePolicy || '',
    brandTaglines: getResolvedBrandTaglines(config),
    visionTitle: vm.visionTitle,
    visionStatement: vm.visionStatement,
    missionTitle: vm.missionTitle,
    missionPoints: [...vm.missionPoints],
  };
}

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
  onUpdateSiteConfigWithStatus,
  onUpdateMonetizationSettings,
  onUpdateContactInfo,
  onBroadcastNotification,
  onUpdateUserStatus,
  onUpdateUserRoleAndPermissions,
  onRestoreTrash,
  onPurgeTrash,
  onRefreshAudit,
  onRefreshUsers,
  onRefreshTrash,
  onNotify,
  onError,
}) => {
  const [subTab, setSubTab] = useState<SettingsSubTab>(() => resolveInitialSubTab(initialSubTab));
  const [saving, setSaving] = useState(false);
  const [pendingRulesNotice, setPendingRulesNotice] = useState<string | null>(null);
  const preserveExtendedDraftRef = useRef(false);
  const [backupProgress, setBackupProgress] = useState('');
  const [lastBackupMeta, setLastBackupMeta] = useState<FirestoreBackupBundle['metadata'] | null>(
    null
  );
  const [lastBackupWarnings, setLastBackupWarnings] = useState<string[]>([]);

  // Reports & Exports state (lazy-loaded on demand from live Firestore collections)
  const [reportRange, setReportRange] = useState<ReportRange>('all');
  const [reportMarketplace, setReportMarketplace] = useState<AdminMarketplaceOverview | null>(null);
  const [reportSessions, setReportSessions] = useState<UserSession[]>([]);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const reportLoadedRef = useRef(false);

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
  const [brandingForm, setBrandingForm] = useState<BrandingFormState>(() =>
    buildBrandingFormFromConfig(siteConfig)
  );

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
    setBrandingForm((prev) => {
      const next = buildBrandingFormFromConfig(siteConfig);
      if (preserveExtendedDraftRef.current) {
        preserveExtendedDraftRef.current = false;
        return {
          ...next,
          brandTaglines: prev.brandTaglines,
          visionTitle: prev.visionTitle,
          visionStatement: prev.visionStatement,
          missionTitle: prev.missionTitle,
          missionPoints: prev.missionPoints,
        };
      }
      return next;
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
    if (VALID_SETTINGS_SUBTABS.includes(initialSubTab as SettingsSubTab)) {
      setSubTab(initialSubTab as SettingsSubTab);
    }
  }, [initialSubTab]);

  const loadReportData = useCallback(async (force = false) => {
    if (reportLoadedRef.current && !force) return;
    setReportLoading(true);
    setReportError('');
    try {
      const [ovRes, sessRes] = await Promise.allSettled([
        adminService.getMarketplaceOverview(),
        adminService.listSessions(),
      ]);
      const warnings: string[] = [];
      if (ovRes.status === 'fulfilled') {
        setReportMarketplace(ovRes.value);
      } else {
        warnings.push(
          `Marketplace records: ${formatAppErrorMessage(ovRes.reason, 'unavailable')}`
        );
      }
      if (sessRes.status === 'fulfilled') {
        setReportSessions(sessRes.value);
      } else {
        warnings.push(
          `Login sessions: ${formatAppErrorMessage(sessRes.reason, 'unavailable')}`
        );
      }
      if (warnings.length > 0) {
        setReportError(warnings.join(' · '));
      }
      reportLoadedRef.current = true;
    } catch (err) {
      setReportError(formatAppErrorMessage(err, 'Unable to load report data.'));
    } finally {
      setReportLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'reports') {
      void loadReportData(false);
    }
  }, [subTab, loadReportData]);

  const reportSummary = useMemo(
    () =>
      summarizeAdminReports({
        users,
        sessions: reportSessions,
        listings,
        productInquiries: reportMarketplace?.productInquiries || [],
        requirements: reportMarketplace?.requirements || [],
        quotations: reportMarketplace?.quotations || [],
        businessInquiries: reportMarketplace?.businessInquiries || [],
        auctionLeads: reportMarketplace?.auctionLeads || [],
        activityLogs,
        range: reportRange,
      }),
    [users, reportSessions, listings, reportMarketplace, activityLogs, reportRange]
  );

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
      const url = await uploadService.uploadImage(file, {
        visibility: 'public',
        purpose: 'banner_public',
      });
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

  const handleLoadOfficialBrandingDefaults = () => {
    setPendingRulesNotice(null);
    setBrandingForm((prev) => ({
      ...prev,
      siteTagline: DEFAULT_BRAND_TAGLINES.hero,
      brandTaglines: { ...DEFAULT_BRANDING_CONTENT.brandTaglines },
      visionTitle: DEFAULT_BRANDING_CONTENT.visionTitle,
      visionStatement: DEFAULT_BRANDING_CONTENT.visionStatement,
      missionTitle: DEFAULT_BRANDING_CONTENT.missionTitle,
      missionPoints: [...DEFAULT_BRANDING_CONTENT.missionPoints],
    }));
    onNotify(
      'Loaded official Director-approved taglines, Our Vision, and Our Mission into the draft. Click Save Branding & Content to apply.'
    );
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    const nonEmptyPoints = brandingForm.missionPoints
      .map((pt) => pt.trim())
      .filter((pt) => pt.length > 0);
    if (nonEmptyPoints.length < BRANDING_LIMITS.missionPointsMin) {
      onError('Please keep at least one non-empty mission point before saving.');
      return;
    }

    const sanitizedExtended = sanitizeBrandingFields(
      {
        brandTaglines: brandingForm.brandTaglines,
        visionTitle: brandingForm.visionTitle,
        visionStatement: brandingForm.visionStatement,
        missionTitle: brandingForm.missionTitle,
        missionPoints: nonEmptyPoints,
      },
      DEFAULT_BRANDING_CONTENT
    );

    const payload: Partial<SiteConfig> = {
      siteTitle: brandingForm.siteTitle.trim() || 'GLOBAL E-MARKETPLACE',
      logoText: brandingForm.logoText.trim() || 'GLOBAL E-MARKETPLACE',
      siteTagline: brandingForm.siteTagline.trim(),
      aboutContent: brandingForm.aboutContent.trim(),
      marketplacePolicy: brandingForm.marketplacePolicy.trim(),
      brandTaglines: sanitizedExtended.brandTaglines,
      visionTitle: sanitizedExtended.visionTitle,
      visionStatement: sanitizedExtended.visionStatement,
      missionTitle: sanitizedExtended.missionTitle,
      missionPoints: sanitizedExtended.missionPoints,
    };

    const customizedExtended = !areBrandingFieldsEqual(sanitizedExtended, DEFAULT_BRANDING_CONTENT);

    setSaving(true);
    setPendingRulesNotice(null);
    try {
      if (onUpdateSiteConfigWithStatus) {
        preserveExtendedDraftRef.current = true;
        const result = await onUpdateSiteConfigWithStatus(payload);
        if (result.extendedFieldsPendingRules) {
          const msg = customizedExtended
            ? 'Core branding fields were saved to Firestore. Custom Website Taglines, Our Vision, and Our Mission edits could not be stored yet because the live Firestore security rules do not allow those new fields until firestore.phase2.rules is approved and deployed. Your draft edits remain visible below.'
            : 'Core branding fields were saved to Firestore. The official default taglines, Our Vision, and Our Mission continue to display automatically; saving custom overrides requires approving and deploying firestore.phase2.rules.';
          setPendingRulesNotice(msg);
          onNotify('Core branding saved. Extended branding fields await Firestore rules deployment.');
        } else {
          preserveExtendedDraftRef.current = false;
          setBrandingForm(buildBrandingFormFromConfig(result.config));
          onNotify('Website branding, official taglines, Vision & Mission updated.');
        }
      } else {
        const updated = await onUpdateSiteConfig(payload);
        setBrandingForm(buildBrandingFormFromConfig(updated));
        onNotify('Website branding & content updated.');
      }
    } catch (err) {
      preserveExtendedDraftRef.current = false;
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

  type AdminReportKind =
    | 'registrations'
    | 'login_activity'
    | 'products'
    | 'enquiries'
    | 'business_leads'
    | 'activity';

  const exportReport = async (kind: AdminReportKind, format: 'xlsx' | 'csv') => {
    const busyKey = `${kind}:${format}`;
    setExportingKey(busyKey);
    try {
      let marketplaceData = reportMarketplace;
      let sessionsData = reportSessions;

      if ((kind === 'enquiries' || kind === 'business_leads') && !marketplaceData) {
        marketplaceData = await adminService.getMarketplaceOverview();
        setReportMarketplace(marketplaceData);
      }
      if (kind === 'login_activity' && !reportLoadedRef.current) {
        sessionsData = await adminService.listSessions();
        setReportSessions(sessionsData);
      }

      const dateStr = new Date().toISOString().slice(0, 10);
      const rangeSuffix = reportRange === 'all' ? 'all' : reportRange;
      const writeOutput = async (
        baseFileName: string,
        csvRows: Record<string, unknown>[],
        csvColumns: string[],
        sheets: Array<{ name: string; columns: string[]; rows: Record<string, unknown>[] }>
      ) => {
        if (format === 'csv') {
          const csv = rowsToCsv(csvRows, csvColumns);
          downloadTextFile(csv, `${baseFileName}-${rangeSuffix}-${dateStr}.csv`);
          onNotify('CSV report downloaded.');
          return;
        }
        const { downloadWorkbookXlsx } = await import('../../utils/spreadsheetUtils');
        await downloadWorkbookXlsx(sheets, `${baseFileName}-${rangeSuffix}-${dateStr}.xlsx`);
        onNotify('Excel (.xlsx) report downloaded.');
      };

      if (kind === 'registrations') {
        const cols = [
          'ID',
          'Name',
          'Company',
          'Role',
          'Email',
          'Phone',
          'City',
          'State',
          'Country',
          'Exporter',
          'Status',
          'Verification',
          'JoinedDate',
          'LastLogin',
          'ProductsPosted',
        ];
        const rows = filterByDateRange(users, (u) => u.joinedDate, reportRange).map((u) => ({
          ID: u.id,
          Name: u.name,
          Company: u.companyName,
          Role: ROLE_LABELS[u.role] || u.role,
          Email: u.email,
          Phone: u.phone,
          City: u.city,
          State: u.state,
          Country: u.country || 'India',
          Exporter: u.isExporter ? 'Yes' : 'No',
          Status: u.status,
          Verification: u.verificationStatus || 'unverified',
          JoinedDate: u.joinedDate,
          LastLogin: u.lastLoginAt ? formatDateTime(u.lastLoginAt) : '',
          ProductsPosted: u.productsPosted ?? 0,
        }));
        await writeOutput('global-marketplace-registrations', rows, cols, [
          { name: 'Registrations', columns: cols, rows },
        ]);
      } else if (kind === 'login_activity') {
        const cols = [
          'SessionID',
          'UserID',
          'UserName',
          'Email',
          'Company',
          'Role',
          'Status',
          'StartedAt',
          'LastActiveAt',
          'ExpiresAt',
          'LoggedOutAt',
        ];
        const rows = filterByDateRange(
          sessionsData,
          (s) => s.createdAt || s.lastActiveAt,
          reportRange
        ).map((s) => ({
          SessionID: s.id,
          UserID: s.userId,
          UserName: s.userName || '',
          Email: s.userEmail || '',
          Company: s.companyName || '',
          Role: (s.userRole && ROLE_LABELS[s.userRole as UserRole]) || s.userRole || '',
          Status: s.status,
          StartedAt: s.createdAt ? formatDateTime(s.createdAt) : '',
          LastActiveAt: s.lastActiveAt ? formatDateTime(s.lastActiveAt) : '',
          ExpiresAt: s.expiresAt ? formatDateTime(s.expiresAt) : '',
          LoggedOutAt: s.loggedOutAt ? formatDateTime(s.loggedOutAt) : '',
        }));
        await writeOutput('global-marketplace-login-activity', rows, cols, [
          { name: 'Login Sessions', columns: cols, rows },
        ]);
      } else if (kind === 'products') {
        const cols = [
          'Code',
          'Title',
          'Category',
          'Subcategory',
          'Price',
          'Currency',
          'Quantity',
          'Unit',
          'TradeTerms',
          'Country',
          'City',
          'SellerCompany',
          'ListingStatus',
          'ModerationStatus',
          'Views',
          'Inquiries',
          'CreatedAt',
        ];
        const mapListing = (l: MarketplaceListing) => ({
          Code: l.listingCode,
          Title: l.title,
          Category: l.categoryName,
          Subcategory: l.subcategory || '',
          Price: l.price > 0 ? l.price : 'Price on Request',
          Currency: l.currency || 'INR',
          Quantity: l.quantity,
          Unit: l.unit,
          TradeTerms: l.tradeTerms || 'Local',
          Country: l.country || 'India',
          City: l.city || '',
          SellerCompany: l.sellerCompany,
          ListingStatus: l.status,
          ModerationStatus: l.moderationStatus || 'approved',
          Views: l.views,
          Inquiries: l.inquiriesCount,
          CreatedAt: formatDateTime(l.createdAt),
        });
        const scoped = filterByDateRange(
          listings.filter((l) => !l.isDeleted),
          (l) => l.createdAt,
          reportRange
        );
        const approvedRows = scoped
          .filter((l) => l.status === 'active' && (l.moderationStatus || 'approved') === 'approved')
          .map(mapListing);
        const allRows = scoped.map(mapListing);
        await writeOutput('global-marketplace-products', approvedRows, cols, [
          { name: 'Approved Active', columns: cols, rows: approvedRows },
          { name: 'All Listings', columns: cols, rows: allRows },
        ]);
      } else if (kind === 'enquiries') {
        const enqCols = [
          'ListingCode',
          'Product',
          'BuyerCompany',
          'BuyerEmail',
          'SellerCompany',
          'Status',
          'CreatedAt',
        ];
        const rfqCols = [
          'Code',
          'Title',
          'BuyerCompany',
          'Category',
          'Quantity',
          'Location',
          'Status',
          'CreatedAt',
        ];
        const quoteCols = [
          'QuoteCode',
          'Product',
          'BuyerCompany',
          'SellerCompany',
          'Quantity',
          'QuotedPrice',
          'Status',
          'CreatedAt',
        ];
        const enqRows = filterByDateRange(
          marketplaceData?.productInquiries || [],
          (i) => i.createdAt,
          reportRange
        ).map((i) => ({
          ListingCode: i.listingCode,
          Product: i.listingTitle,
          BuyerCompany: i.buyerCompany,
          BuyerEmail: i.buyerEmail,
          SellerCompany: i.sellerCompany,
          Status: i.status,
          CreatedAt: formatDateTime(i.createdAt),
        }));
        const rfqRows = filterByDateRange(
          marketplaceData?.requirements || [],
          (r) => r.createdAt,
          reportRange
        ).map((r) => ({
          Code: r.reqCode,
          Title: r.title,
          BuyerCompany: r.buyerCompany,
          Category: r.categoryName,
          Quantity: `${r.quantity} ${r.unit}`,
          Location: `${r.city}, ${r.state}`,
          Status: r.status,
          CreatedAt: formatDateTime(r.createdAt),
        }));
        const quoteRows = filterByDateRange(
          marketplaceData?.quotations || [],
          (q) => q.createdAt,
          reportRange
        ).map((q) => ({
          QuoteCode: q.quoteCode,
          Product: q.listingTitle,
          BuyerCompany: q.buyerCompany,
          SellerCompany: q.sellerCompany,
          Quantity: q.quantity,
          QuotedPrice: q.quotedUnitPrice || '',
          Status: q.status,
          CreatedAt: formatDateTime(q.createdAt),
        }));
        const csvCols = [
          'RecordType',
          'Code',
          'ProductOrTitle',
          'BuyerCompany',
          'SellerCompany',
          'Quantity',
          'Status',
          'CreatedAt',
        ];
        const csvRows = [
          ...enqRows.map((e) => ({
            RecordType: 'Product Enquiry',
            Code: e.ListingCode,
            ProductOrTitle: e.Product,
            BuyerCompany: e.BuyerCompany,
            SellerCompany: e.SellerCompany,
            Quantity: '',
            Status: e.Status,
            CreatedAt: e.CreatedAt,
          })),
          ...rfqRows.map((r) => ({
            RecordType: 'Buying Requirement (RFQ)',
            Code: r.Code,
            ProductOrTitle: r.Title,
            BuyerCompany: r.BuyerCompany,
            SellerCompany: '',
            Quantity: r.Quantity,
            Status: r.Status,
            CreatedAt: r.CreatedAt,
          })),
          ...quoteRows.map((q) => ({
            RecordType: 'Quotation',
            Code: q.QuoteCode,
            ProductOrTitle: q.Product,
            BuyerCompany: q.BuyerCompany,
            SellerCompany: q.SellerCompany,
            Quantity: q.Quantity,
            Status: q.Status,
            CreatedAt: q.CreatedAt,
          })),
        ];
        await writeOutput('global-marketplace-enquiries-rfqs', csvRows, csvCols, [
          { name: 'Product Enquiries', columns: enqCols, rows: enqRows },
          { name: 'Buying Requirements', columns: rfqCols, rows: rfqRows },
          { name: 'Quotations', columns: quoteCols, rows: quoteRows },
        ]);
      } else if (kind === 'business_leads') {
        const bizCols = [
          'ID',
          'ContactName',
          'Company',
          'Phone',
          'Email',
          'InterestedMaterial',
          'SourcePage',
          'Status',
          'CreatedAt',
        ];
        const aucCols = [
          'LeadCode',
          'Company',
          'ContactPerson',
          'Phone',
          'Email',
          'Category',
          'EstimatedQuantity',
          'Location',
          'Status',
          'CreatedAt',
        ];
        const bizRows = filterByDateRange(
          marketplaceData?.businessInquiries || [],
          (b) => b.createdAt,
          reportRange
        ).map((b) => ({
          ID: b.id,
          ContactName: b.name,
          Company: b.companyName,
          Phone: b.phone,
          Email: b.email,
          InterestedMaterial: b.interestedMaterial,
          SourcePage: b.sourcePage || b.sourceModule || '',
          Status: b.status,
          CreatedAt: formatDateTime(b.createdAt),
        }));
        const aucRows = filterByDateRange(
          marketplaceData?.auctionLeads || [],
          (a) => a.createdAt,
          reportRange
        ).map((a) => ({
          LeadCode: a.leadCode,
          Company: a.companyName,
          ContactPerson: a.contactPerson,
          Phone: a.phone,
          Email: a.email,
          Category: a.materialCategory,
          EstimatedQuantity: `${a.estimatedQuantity} ${a.unit}`.trim(),
          Location: a.location,
          Status: a.status,
          CreatedAt: formatDateTime(a.createdAt),
        }));
        const csvCols = [
          'LeadSource',
          'ReferenceCode',
          'Company',
          'ContactName',
          'Phone',
          'Email',
          'MaterialOrCategory',
          'LocationOrSource',
          'Status',
          'CreatedAt',
        ];
        const csvRows = [
          ...bizRows.map((b) => ({
            LeadSource: 'Business Enquiry',
            ReferenceCode: b.ID,
            Company: b.Company,
            ContactName: b.ContactName,
            Phone: b.Phone,
            Email: b.Email,
            MaterialOrCategory: b.InterestedMaterial,
            LocationOrSource: b.SourcePage,
            Status: b.Status,
            CreatedAt: b.CreatedAt,
          })),
          ...aucRows.map((a) => ({
            LeadSource: 'Auction / Disposal Lead',
            ReferenceCode: a.LeadCode,
            Company: a.Company,
            ContactName: a.ContactPerson,
            Phone: a.Phone,
            Email: a.Email,
            MaterialOrCategory: a.Category,
            LocationOrSource: a.Location,
            Status: a.Status,
            CreatedAt: a.CreatedAt,
          })),
        ];
        await writeOutput('global-marketplace-business-leads', csvRows, csvCols, [
          { name: 'Business Enquiries', columns: bizCols, rows: bizRows },
          { name: 'Auction Leads', columns: aucCols, rows: aucRows },
        ]);
      } else {
        const cols = [
          'Timestamp',
          'Actor',
          'Role',
          'Company',
          'ActivityType',
          'RecordId',
          'Details',
        ];
        const rows = filterByDateRange(activityLogs, (a) => a.createdAt, reportRange).map((a) => ({
          Timestamp: formatDateTime(a.createdAt),
          Actor: a.actorName,
          Role:
            ROLE_LABELS[(a.userRole || a.actorRole) as UserRole] || a.userRole || a.actorRole,
          Company: a.companyName || '',
          ActivityType: a.activityType || a.action,
          RecordId: a.recordId || a.entityId,
          Details: a.details,
        }));
        await writeOutput('global-marketplace-activity-log', rows, cols, [
          { name: 'Activity Logs', columns: cols, rows },
        ]);
      }
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Unable to generate report export.'));
    } finally {
      setExportingKey(null);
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
                    <ResolvedImg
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
          className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 space-y-6 text-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div className="min-w-0 max-w-2xl">
              <h2 className="font-display text-base font-bold text-[#0F233C]">
                Company Logo, Branding &amp; Website Content
              </h2>
              <p className="mt-0.5 leading-relaxed text-[#64748B]">
                Manage public GLOBAL E-MARKETPLACE brand titles, the five official website taglines,
                Our Vision, Our Mission, and marketplace policy copy.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleLoadOfficialBrandingDefaults}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 font-semibold text-[#0F233C] transition-colors hover:border-[#B68A2D] hover:bg-[#FBF6EA] disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#7A5912]" />
                <span>Load Official Defaults</span>
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 font-semibold text-white transition-colors hover:bg-[#183FA8] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : 'Save Branding & Content'}</span>
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-[#E5D1A4] bg-[#FBF6EA] px-4 py-3 text-[12px] leading-relaxed text-[#5C430D]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#7A5912]" />
            <p>
              The five official taglines, Our Vision, and Our Mission display immediately across
              the website using non-destructive defaults without modifying existing live Firestore
              records. Persisting custom overrides to those five fields in{' '}
              <span className="font-mono font-semibold">siteConfig/main</span> requires the updated
              candidate rules in{' '}
              <span className="font-mono font-semibold">firestore.phase2.rules</span> to be
              approved and deployed; until then, core branding fields continue to save normally.
            </p>
          </div>

          {pendingRulesNotice && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-[12px] leading-relaxed text-amber-950"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p>{pendingRulesNotice}</p>
            </div>
          )}

          {/* Core Brand Identity & Policy */}
          <div className="space-y-4">
            <h3 className="font-display text-sm font-bold text-[#091729]">
              Core Brand Identity &amp; Policy
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#0F233C]">Platform Name</label>
                <input
                  type="text"
                  maxLength={160}
                  value={brandingForm.siteTitle}
                  onChange={(e) => setBrandingForm({ ...brandingForm, siteTitle: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-semibold text-[#091729] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">Navbar Logo Text</label>
                <input
                  type="text"
                  maxLength={120}
                  value={brandingForm.logoText}
                  onChange={(e) => setBrandingForm({ ...brandingForm, logoText: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-semibold text-[#091729] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#0F233C]">
                  Primary Site Tagline (Legacy / Metadata Fallback)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={brandingForm.siteTagline}
                  onChange={(e) =>
                    setBrandingForm({ ...brandingForm, siteTagline: e.target.value })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[#091729] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#0F233C]">About Content</label>
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={brandingForm.aboutContent}
                  onChange={(e) =>
                    setBrandingForm({ ...brandingForm, aboutContent: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[#091729] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#0F233C]">
                  Marketplace Policy &amp; Free Launch Notice
                </label>
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={brandingForm.marketplacePolicy}
                  onChange={(e) =>
                    setBrandingForm({ ...brandingForm, marketplacePolicy: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[#091729] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Five Official Website Taglines */}
          <div className="space-y-4 border-t border-[#E2E8F0] pt-6">
            <div>
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#091729]">
                <Globe className="h-4 w-4 text-[#7A5912]" />
                <span>Official Website Taglines (5)</span>
              </h3>
              <p className="mt-0.5 text-[#64748B]">
                Control each placement-specific tagline shown across the Homepage, Marketplace,
                Registration page, and global Footer.
              </p>
            </div>

            <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
              {BRAND_TAGLINE_META.map((meta) => {
                const value = brandingForm.brandTaglines[meta.key];
                return (
                  <div
                    key={meta.key}
                    className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-12 lg:items-center"
                  >
                    <div className="min-w-0 lg:col-span-5">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-[11px] font-bold text-[#7A5912] tabular-nums">
                          {String(meta.number).padStart(2, '0')}
                        </span>
                        <label
                          htmlFor={`tagline-${meta.key}`}
                          className="font-semibold text-[#091729]"
                        >
                          {meta.label}
                        </label>
                      </div>
                      <p className="mt-0.5 pl-6 text-[11px] text-[#64748B]">{meta.placement}</p>
                    </div>
                    <div className="min-w-0 lg:col-span-7">
                      <div className="flex items-center gap-2.5">
                        <input
                          id={`tagline-${meta.key}`}
                          type="text"
                          maxLength={BRANDING_LIMITS.taglineMax}
                          value={value}
                          onChange={(e) =>
                            setBrandingForm((prev) => ({
                              ...prev,
                              brandTaglines: {
                                ...prev.brandTaglines,
                                [meta.key]: e.target.value,
                              },
                            }))
                          }
                          className="h-9 min-w-0 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-[#091729] focus:border-[#1E4FD6] focus:outline-none"
                        />
                        <span className="w-12 shrink-0 text-right font-mono text-[11px] text-[#64748B] tabular-nums">
                          {value.length}/{BRANDING_LIMITS.taglineMax}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Our Vision & Our Mission */}
          <div className="space-y-4 border-t border-[#E2E8F0] pt-6">
            <div>
              <h3 className="font-display text-sm font-bold text-[#091729]">
                Our Vision &amp; Our Mission
              </h3>
              <p className="mt-0.5 text-[#64748B]">
                Displayed in the compact institutional overview on the Homepage and the dedicated
                Vision &amp; Mission section on the About Us page.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              {/* Vision */}
              <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 xl:col-span-5">
                <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-2.5">
                  <Compass className="h-4 w-4 text-[#7A5912]" />
                  <span className="font-display text-sm font-bold text-[#091729]">Vision</span>
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="vision-title" className="font-semibold text-[#0F233C]">
                      Section Heading
                    </label>
                    <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      {brandingForm.visionTitle.length}/{BRANDING_LIMITS.titleMax}
                    </span>
                  </div>
                  <input
                    id="vision-title"
                    type="text"
                    maxLength={BRANDING_LIMITS.titleMax}
                    value={brandingForm.visionTitle}
                    onChange={(e) =>
                      setBrandingForm({ ...brandingForm, visionTitle: e.target.value })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 font-semibold text-[#091729] focus:border-[#1E4FD6] focus:outline-none"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="vision-statement" className="font-semibold text-[#0F233C]">
                      Vision Statement
                    </label>
                    <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      {brandingForm.visionStatement.length}/{BRANDING_LIMITS.visionMax}
                    </span>
                  </div>
                  <textarea
                    id="vision-statement"
                    rows={6}
                    maxLength={BRANDING_LIMITS.visionMax}
                    value={brandingForm.visionStatement}
                    onChange={(e) =>
                      setBrandingForm({ ...brandingForm, visionStatement: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white p-3 leading-relaxed text-[#091729] focus:border-[#1E4FD6] focus:outline-none"
                  />
                </div>
              </div>

              {/* Mission */}
              <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 xl:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
                  <div className="flex items-center gap-2">
                    <Target className="h-4 w-4 text-[#7A5912]" />
                    <span className="font-display text-sm font-bold text-[#091729]">
                      Mission ({brandingForm.missionPoints.length}/{BRANDING_LIMITS.missionPointsMax})
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={brandingForm.missionPoints.length >= BRANDING_LIMITS.missionPointsMax}
                    onClick={() =>
                      setBrandingForm((prev) => ({
                        ...prev,
                        missionPoints: [...prev.missionPoints, ''],
                      }))
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[11.5px] font-semibold text-[#0F233C] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6] disabled:opacity-45"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Mission Point</span>
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="mission-title" className="font-semibold text-[#0F233C]">
                      Section Heading
                    </label>
                    <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      {brandingForm.missionTitle.length}/{BRANDING_LIMITS.titleMax}
                    </span>
                  </div>
                  <input
                    id="mission-title"
                    type="text"
                    maxLength={BRANDING_LIMITS.titleMax}
                    value={brandingForm.missionTitle}
                    onChange={(e) =>
                      setBrandingForm({ ...brandingForm, missionTitle: e.target.value })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 font-semibold text-[#091729] focus:border-[#1E4FD6] focus:outline-none"
                  />
                </div>

                <div className="space-y-2.5">
                  <p className="font-semibold text-[#0F233C]">Numbered Mission Points</p>
                  {brandingForm.missionPoints.map((point, idx) => (
                    <div key={`mission-pt-${idx}`} className="flex items-start gap-2.5">
                      <span className="mt-2.5 w-6 shrink-0 font-mono text-[11.5px] font-bold text-[#7A5912] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <textarea
                          rows={2}
                          aria-label={`Mission point ${idx + 1}`}
                          maxLength={BRANDING_LIMITS.missionPointMax}
                          value={point}
                          onChange={(e) =>
                            setBrandingForm((prev) => ({
                              ...prev,
                              missionPoints: prev.missionPoints.map((item, i) =>
                                i === idx ? e.target.value : item
                              ),
                            }))
                          }
                          placeholder={`Enter mission point ${idx + 1}...`}
                          className="w-full resize-none rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 leading-relaxed text-[#091729] focus:border-[#1E4FD6] focus:outline-none"
                        />
                        <p className="mt-0.5 text-right font-mono text-[10.5px] text-[#64748B] tabular-nums">
                          {point.length}/{BRANDING_LIMITS.missionPointMax}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove mission point ${idx + 1}`}
                        disabled={
                          brandingForm.missionPoints.length <= BRANDING_LIMITS.missionPointsMin
                        }
                        onClick={() =>
                          setBrandingForm((prev) => ({
                            ...prev,
                            missionPoints: prev.missionPoints.filter((_, i) => i !== idx),
                          }))
                        }
                        className="mt-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#64748B] transition-colors hover:border-rose-300 hover:text-rose-700 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  <p className="text-[11px] text-[#64748B]">
                    Maintain between {BRANDING_LIMITS.missionPointsMin} and{' '}
                    {BRANDING_LIMITS.missionPointsMax} mission points (up to{' '}
                    {BRANDING_LIMITS.missionPointMax} characters each).
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
            <span className="text-[11.5px] text-[#64748B]">
              Draft changes take effect only after clicking Save Branding &amp; Content.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleLoadOfficialBrandingDefaults}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 font-semibold text-[#0F233C] transition-colors hover:border-[#B68A2D] hover:bg-[#FBF6EA] disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#7A5912]" />
                <span>Load Official Defaults</span>
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-5 font-semibold text-white transition-colors hover:bg-[#183FA8] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : 'Save Branding & Content'}</span>
              </button>
            </div>
          </div>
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

      {/* 6. Reports & Excel/CSV Exports */}
      {subTab === 'reports' && (
        <div className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F233C]">
                Reports &amp; Exports (.xlsx / .csv)
              </h2>
              <p className="text-xs text-[#64748B]">
                Live database-backed summaries and formula-safe exports for registrations, login activity, approved products, enquiries, and business leads.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Report date range"
                className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5"
              >
                {(['all', '7d', '30d', '90d'] as ReportRange[]).map((rangeKey) => (
                  <button
                    key={rangeKey}
                    type="button"
                    aria-pressed={reportRange === rangeKey}
                    onClick={() => setReportRange(rangeKey)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      reportRange === rangeKey
                        ? 'bg-[#0F233C] text-white'
                        : 'text-[#475569] hover:text-[#0F233C]'
                    }`}
                  >
                    {REPORT_RANGE_LABELS[rangeKey]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={reportLoading}
                onClick={() => {
                  void loadReportData(true);
                  void onRefreshAudit();
                  void onRefreshUsers?.();
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${reportLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {reportError && (
            <div
              role="alert"
              className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
            >
              Some report sources could not be loaded: {reportError}
            </div>
          )}

          {/* 5-Card Live Database Summary */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                label: 'Registrations',
                value: reportSummary.registrations.total,
                sub: `${reportSummary.registrations.buyers} buyers · ${reportSummary.registrations.sellers} sellers · ${reportSummary.registrations.both} both · ${reportSummary.registrations.pending} pending`,
                icon: <Users className="h-4 w-4 text-[#1E4FD6]" />,
              },
              {
                label: 'Login Activity',
                value: reportSummary.loginActivity.totalSessions,
                sub: `${reportSummary.loginActivity.activeSessions} active · ${reportSummary.loginActivity.uniqueUsers} unique users`,
                icon: <KeyRound className="h-4 w-4 text-[#1E4FD6]" />,
              },
              {
                label: 'Approved Products',
                value: reportSummary.products.approvedActive,
                sub: `${reportSummary.products.pending} pending · ${reportSummary.products.rejected} rejected · ${reportSummary.products.exportReady} export`,
                icon: <Package className="h-4 w-4 text-emerald-700" />,
              },
              {
                label: 'Enquiries & RFQs',
                value: reportSummary.enquiries.total,
                sub: `${reportSummary.enquiries.productInquiries} product · ${reportSummary.enquiries.requirements} RFQs · ${reportSummary.enquiries.quotations} quotes`,
                icon: <MessageSquare className="h-4 w-4 text-[#1E4FD6]" />,
              },
              {
                label: 'Business Leads',
                value: reportSummary.businessLeads.total,
                sub: `${reportSummary.businessLeads.businessInquiries} business · ${reportSummary.businessLeads.auctionLeads} auction leads`,
                icon: <Briefcase className="h-4 w-4 text-[#7A5912]" />,
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#475569]">{card.label}</span>
                  {card.icon}
                </div>
                <p className="mt-1.5 font-display text-2xl font-bold text-[#0F233C] tabular-nums">
                  {card.value.toLocaleString('en-IN')}
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">{card.sub}</p>
              </div>
            ))}
          </div>

          {/* 6 Sanitized Export Cards (.xlsx + .csv) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                id: 'registrations' as const,
                title: 'Registrations Report',
                count: `${reportSummary.registrations.total} accounts`,
                desc: 'Registered buyers, sellers, dual-role accounts, verification status, country, exporter flag, and join dates.',
              },
              {
                id: 'login_activity' as const,
                title: 'Login Activity & Sessions',
                count: `${reportSummary.loginActivity.totalSessions} sessions`,
                desc: 'Recorded login sessions with active/expired/logged-out state, timestamps, and unique user activity.',
              },
              {
                id: 'products' as const,
                title: 'Approved Products & Catalogue',
                count: `${reportSummary.products.approvedActive} approved / ${reportSummary.products.total} total`,
                desc: 'Approved active listings (plus full catalogue sheet in .xlsx) with currency, trade terms, views, and moderation state.',
              },
              {
                id: 'enquiries' as const,
                title: 'Enquiries, RFQs & Quotations',
                count: `${reportSummary.enquiries.total} records`,
                desc: 'Multi-sheet Excel workbook (or unified CSV) covering product enquiries, buyer RFQs, and formal quotations.',
              },
              {
                id: 'business_leads' as const,
                title: 'Business Leads Report',
                count: `${reportSummary.businessLeads.total} leads`,
                desc: 'Combines general business desk enquiries and industrial auction/disposal leads from actual database records.',
              },
              {
                id: 'activity' as const,
                title: 'Platform Activity Audit Log',
                count: `${filterByDateRange(activityLogs, (a) => a.createdAt, reportRange).length} events`,
                desc: 'Recorded audit trail events with timestamps, actors, roles, company names, and record references.',
              },
            ].map((rep) => (
              <div
                key={rep.id}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <FileSpreadsheet className="h-5 w-5 text-[#1E4FD6]" />
                    <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F233C] ring-1 ring-[#E2E8F0] tabular-nums">
                      {rep.count}
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-sm font-bold text-[#0F233C]">
                    {rep.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{rep.desc}</p>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={exportingKey !== null}
                    onClick={() => void exportReport(rep.id, 'xlsx')}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0F233C] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{exportingKey === `${rep.id}:xlsx` ? 'Exporting...' : '.xlsx'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingKey !== null}
                    onClick={() => void exportReport(rep.id, 'csv')}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6] disabled:opacity-60"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>{exportingKey === `${rep.id}:csv` ? 'Exporting...' : '.csv'}</span>
                  </button>
                </div>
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

          {currentUserRole === 'admin' && import.meta.env.DEV && (
            <AdminManagementReviewCard
              onExportZip={handleExportZip}
              exportingZip={saving}
              onNotify={onNotify}
              onError={onError}
            />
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
          onUpdateStatus={async (userId, status) => {
            await onUpdateUserStatus(userId, status);
            await onRefreshUsers?.();
          }}
          onUpdateRoleAndPermissions={async (userId, role, permissions) => {
            const updated = await onUpdateUserRoleAndPermissions(userId, role, permissions);
            await onRefreshUsers?.();
            return updated;
          }}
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
              <span>
                Free Launch Phase Active — Initial 2–3 Months (Zero listing fees &amp; zero commissions)
              </span>
            </label>

            <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div>
                <p className="font-semibold text-[#0F233C]">
                  Paid Checkout, EMD &amp; Auction Bidding Modules
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Disabled during the initial 2–3 month free launch phase while preserving historical code &amp; records.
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
