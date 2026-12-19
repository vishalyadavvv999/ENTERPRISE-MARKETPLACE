import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Building2,
  ClipboardList,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  LayoutDashboard,
  MessageSquare,
  Package,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { DashboardLayout, SidebarNavItem } from '../../components/layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { BusinessVerificationPanel } from '../../components/common/BusinessVerificationPanel';
import { ProductPostingWizard } from '../../components/seller/ProductPostingWizard';
import { SellerListingModal } from '../../components/seller/SellerListingModal';
import { SellerActivityPanel } from '../../components/seller/SellerActivityPanel';
import { MarketplaceListing } from '../../types';
import { formatDateTime, formatINR } from '../../utils/formatters';
import { formatAppErrorMessage } from '../../firebase';

type SellerTab =
  | 'dashboard'
  | 'post_product'
  | 'my_listings'
  | 'enquiries'
  | 'quotations'
  | 'company_profile';

interface SellerDashboardProps {
  portalTitleOverride?: string;
  dualWorkspaceSwitcher?: React.ReactNode;
}

const VALID_SELLER_TABS: SellerTab[] = [
  'dashboard',
  'post_product',
  'my_listings',
  'enquiries',
  'quotations',
  'company_profile',
];

export const SellerDashboard: React.FC<SellerDashboardProps> = ({
  portalTitleOverride,
  dualWorkspaceSwitcher,
}) => {
  const { user, updateProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const {
    listings,
    receivedInquiries,
    updateListing,
    renewListing,
    deleteListing,
    replyToInquiry,
    quotations,
    updateQuotation,
    openRequirements,
  } = useMarketplace();

  const [activeTab, setActiveTab] = useState<SellerTab>(() => {
    const t = searchParams.get('tab');
    if (t && VALID_SELLER_TABS.includes(t as SellerTab)) return t as SellerTab;
    return 'dashboard';
  });

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t && VALID_SELLER_TABS.includes(t as SellerTab)) {
      setActiveTab(t as SellerTab);
    }
  }, [searchParams]);

  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // My listings state
  const [listingSearch, setListingSearch] = useState('');
  const [listingFilter, setListingFilter] = useState<
    'all' | 'active' | 'draft' | 'paused' | 'sold' | 'pending'
  >('all');
  const [editingListing, setEditingListing] = useState<MarketplaceListing | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Enquiries state
  const [inquiryFilter, setInquiryFilter] = useState<'all' | 'new' | 'replied' | 'closed'>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Quotations state
  const [quoteDrafts, setQuoteDrafts] = useState<
    Record<
      string,
      {
        quotedUnitPrice: string;
        gstPercent: string;
        validityDays: string;
        deliveryTerms: string;
        sellerNotes: string;
      }
    >
  >({});

  // Company Profile state
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    companyName: user?.companyName || '',
    city: user?.city || '',
    state: user?.state || '',
    country: user?.country || 'India',
    gstin: user?.gstin || '',
    pan: user?.pan || '',
    businessType: user?.businessType || '',
    yearEstablished: user?.yearEstablished || '',
    aboutCompany: user?.aboutCompany || '',
    isExporter: Boolean(user?.isExporter),
    exportMarketsText: (user?.exportMarkets || []).join(', '),
    iecCode: user?.iecCode || '',
    showPhonePublicly: user?.showPhonePublicly !== false,
    showEmailPublicly: user?.showEmailPublicly !== false,
    allowWhatsappContact: user?.allowWhatsappContact !== false,
  });

  useEffect(() => {
    if (!user) return;
    setProfileForm({
      name: user.name || '',
      phone: user.phone || '',
      companyName: user.companyName || '',
      city: user.city || '',
      state: user.state || '',
      country: user.country || 'India',
      gstin: user.gstin || '',
      pan: user.pan || '',
      businessType: user.businessType || '',
      yearEstablished: user.yearEstablished || '',
      aboutCompany: user.aboutCompany || '',
      isExporter: Boolean(user.isExporter),
      exportMarketsText: (user.exportMarkets || []).join(', '),
      iecCode: user.iecCode || '',
      showPhonePublicly: user.showPhonePublicly !== false,
      showEmailPublicly: user.showEmailPublicly !== false,
      allowWhatsappContact: user.allowWhatsappContact !== false,
    });
  }, [user]);

  const myListings = useMemo(
    () =>
      listings.filter(
        (l) =>
          !l.isDeleted &&
          (l.sellerId === user?.id ||
            l.sellerEmail.toLowerCase() === (user?.email || '').toLowerCase())
      ),
    [listings, user]
  );

  const filteredListings = useMemo(() => {
    const q = listingSearch.trim().toLowerCase();
    return myListings.filter((l) => {
      if (listingFilter === 'pending') {
        if ((l.moderationStatus || 'approved') !== 'pending') return false;
      } else if (listingFilter !== 'all' && l.status !== listingFilter) {
        return false;
      }
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.listingCode.toLowerCase().includes(q) ||
        l.categoryName.toLowerCase().includes(q)
      );
    });
  }, [myListings, listingFilter, listingSearch]);

  const filteredInquiries = useMemo(
    () =>
      receivedInquiries.filter((inq) =>
        inquiryFilter === 'all' ? true : inq.status === inquiryFilter
      ),
    [receivedInquiries, inquiryFilter]
  );

  const myQuotations = useMemo(
    () => quotations.filter((q) => q.sellerId === user?.id),
    [quotations, user]
  );

  // Strictly 6 Seller Portal Sidebar Items
  const navItems: SidebarNavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: 'post_product',
      label: 'Post Product',
      icon: <PlusCircle className="h-4 w-4" />,
    },
    {
      id: 'my_listings',
      label: 'My Listings',
      icon: <Package className="h-4 w-4" />,
      badge: myListings.length || undefined,
    },
    {
      id: 'enquiries',
      label: 'Buyer Enquiries',
      icon: <MessageSquare className="h-4 w-4" />,
      badge: receivedInquiries.filter((i) => i.status === 'new').length || undefined,
    },
    {
      id: 'quotations',
      label: 'Quotations',
      icon: <FileText className="h-4 w-4" />,
      badge: myQuotations.filter((q) => q.status === 'requested').length || undefined,
    },
    {
      id: 'company_profile',
      label: 'Company Profile',
      icon: <Building2 className="h-4 w-4" />,
    },
  ];

  const handleReplyInquiry = async (id: string) => {
    const msg = (replyDrafts[id] || '').trim();
    if (msg.length < 3) return;
    setBusyId(id);
    try {
      await replyToInquiry(id, msg, 'replied');
      setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
      setNotice({ ok: true, text: 'Reply sent to buyer.' });
    } catch (err) {
      setNotice({ ok: false, text: (err as { message?: string }).message || 'Failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleSendQuotation = async (quoteId: string) => {
    const draft = quoteDrafts[quoteId];
    const price = Number(draft?.quotedUnitPrice || 0);
    if (!Number.isFinite(price) || price <= 0) {
      setNotice({ ok: false, text: 'Enter a valid quoted unit price.' });
      return;
    }
    setBusyId(quoteId);
    try {
      await updateQuotation(quoteId, {
        quotedUnitPrice: price,
        gstPercent: Number(draft?.gstPercent || 18),
        validityDays: Number(draft?.validityDays || 15),
        deliveryTerms: draft?.deliveryTerms || 'Ex-Works / FOB',
        sellerNotes: draft?.sellerNotes || '',
        status: 'quoted',
      });
      setNotice({ ok: true, text: 'Formal quotation sent to buyer.' });
    } catch (err) {
      setNotice({ ok: false, text: (err as { message?: string }).message || 'Failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCompanyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      const exportMarkets = profileForm.exportMarketsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await updateProfile({
        name: profileForm.name,
        phone: profileForm.phone,
        companyName: profileForm.companyName,
        city: profileForm.city,
        state: profileForm.state,
        country: profileForm.country,
        gstin: profileForm.gstin,
        pan: profileForm.pan,
        businessType: profileForm.businessType,
        yearEstablished: profileForm.yearEstablished,
        aboutCompany: profileForm.aboutCompany,
        isExporter: profileForm.isExporter,
        exportMarkets,
        iecCode: profileForm.iecCode,
        showPhonePublicly: profileForm.showPhonePublicly,
        showEmailPublicly: profileForm.showEmailPublicly,
        allowWhatsappContact: profileForm.allowWhatsappContact,
      });
      setNotice({ ok: true, text: 'Company & exporter profile saved.' });
    } catch (err) {
      setNotice({ ok: false, text: formatAppErrorMessage(err, 'Save failed.') });
    } finally {
      setProfileSaving(false);
    }
  };

  const totalViews = myListings.reduce((sum, l) => sum + (l.views || 0), 0);

  return (
    <DashboardLayout
      portalTitle={portalTitleOverride || 'Seller Portal'}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as SellerTab)}
      primaryAction={dualWorkspaceSwitcher}
    >
      {notice && (
        <div
          className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="p-1">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 1. DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] border-t-2 border-t-[#B68A2D] bg-white p-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#B68A2D]">
                GLOBAL E-MARKETPLACE · Free Launch Supplier Desk
              </p>
              <h1 className="mt-1 font-display text-xl font-bold text-[#091729]">
                {user?.companyName}
              </h1>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Post products in 3 simple steps with zero listing fees and zero commissions. Connect with domestic and global industrial buyers.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('post_product')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white hover:bg-[#183FA8]"
              >
                <PlusCircle className="h-3.5 w-3.5 text-[#E5D1A4]" />
                <span>Post Product</span>
              </button>
              <Link
                to="/bulk-upload"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#091729] hover:border-[#1E4FD6]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#1E4FD6]" />
                <span>Bulk Excel Upload</span>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: 'Active Listings',
                value: myListings.filter((l) => l.status === 'active').length,
                tab: 'my_listings' as SellerTab,
                icon: <Package className="h-4 w-4 text-[#B68A2D]" />,
              },
              {
                label: 'Total Product Views',
                value: totalViews,
                tab: 'my_listings' as SellerTab,
                icon: <ExternalLink className="h-4 w-4 text-[#1E4FD6]" />,
              },
              {
                label: 'Buyer Enquiries',
                value: receivedInquiries.length,
                tab: 'enquiries' as SellerTab,
                icon: <MessageSquare className="h-4 w-4 text-[#1E4FD6]" />,
              },
              {
                label: 'Quotation Requests',
                value: myQuotations.length,
                tab: 'quotations' as SellerTab,
                icon: <FileText className="h-4 w-4 text-[#1E4FD6]" />,
              },
            ].map((kpi) => (
              <button
                key={kpi.label}
                type="button"
                onClick={() => setActiveTab(kpi.tab)}
                className="group rounded-xl border border-[#E2E8F0] bg-white p-4 text-left transition-all hover:border-[#B68A2D]/60 hover:shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#64748B]">{kpi.label}</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F6F8FB] transition-colors group-hover:bg-[#EFF6FF]">
                    {kpi.icon}
                  </span>
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-[#091729] tabular-nums">
                  {kpi.value.toLocaleString('en-IN')}
                </p>
              </button>
            ))}
          </div>

          {/* Open Buyer RFQs */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0F233C]">
                  Open Buyer Requirements / RFQs ({openRequirements.length})
                </h2>
                <p className="text-xs text-[#64748B]">
                  Active sourcing requests posted by verified industrial buyers.
                </p>
              </div>
              <ClipboardList className="h-4 w-4 text-[#1E4FD6]" />
            </div>
            {openRequirements.length === 0 ? (
              <p className="mt-4 text-xs text-[#64748B]">No open buyer requirements right now.</p>
            ) : (
              <div className="mt-4 divide-y divide-[#F1F5F9]">
                {openRequirements.slice(0, 6).map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#0F233C]">
                        <span className="font-mono text-[#1E4FD6]">{req.reqCode}</span> · {req.title}
                      </p>
                      <p className="text-[#64748B]">
                        {req.buyerCompany} · Qty: {req.quantity} {req.unit} · {req.city},{' '}
                        {req.state}
                      </p>
                    </div>
                    <span className="rounded bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                      {req.targetBudget || 'Open Quote'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. POST PRODUCT (3-Step Wizard) */}
      {activeTab === 'post_product' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <h1 className="font-display text-lg font-bold text-[#0F233C]">
                Post a Product in 3 Steps
              </h1>
              <p className="text-xs text-[#64748B]">
                Free during launch phase — list domestic or export-ready industrial products with multi-photo upload.
              </p>
            </div>
            <Link
              to="/bulk-upload"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#1E4FD6]" />
              <span>Bulk Excel Upload</span>
            </Link>
          </div>
          <ProductPostingWizard
            onSaved={(saved, status) => {
              setNotice({
                ok: true,
                text:
                  status === 'draft'
                    ? `Saved "${saved.title}" as draft.`
                    : `Published "${saved.title}" (${saved.listingCode})!`,
              });
              setActiveTab('my_listings');
            }}
          />
        </div>
      )}

      {/* 3. MY LISTINGS */}
      {activeTab === 'my_listings' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-lg font-bold text-[#0F233C]">
                My Listings ({filteredListings.length})
              </h1>
              <p className="text-xs text-[#64748B]">
                Edit product details, pause/resume visibility, renew expiry, or mark inventory sold.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={listingSearch}
                  onChange={(e) => setListingSearch(e.target.value)}
                  placeholder="Search my listings..."
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-3 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('post_product')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-3.5 text-xs font-semibold text-white"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Post Product</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'active', 'draft', 'paused', 'sold', 'pending'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setListingFilter(st)}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold capitalize ${
                  listingFilter === st
                    ? 'border-[#0F233C] bg-[#0F233C] text-white'
                    : 'border-[#E2E8F0] bg-white text-[#334155]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredListings.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-10 text-center text-xs text-[#64748B]">
              No listings match this filter.
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {filteredListings.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-3.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#1E4FD6]">{l.listingCode}</span>
                      <Link
                        to={`/listing/${l.id}`}
                        className="font-display text-sm font-bold text-[#0F233C] hover:text-[#1E4FD6]"
                      >
                        {l.title}
                      </Link>
                      <span className="rounded bg-[#F4F6F9] px-2 py-0.5 font-semibold capitalize text-[#0F233C]">
                        {l.status}
                      </span>
                      {l.moderationStatus === 'pending' && (
                        <span className="rounded bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                          Pending Review
                        </span>
                      )}
                      {l.moderationStatus === 'rejected' && (
                        <span className="rounded bg-red-50 px-2 py-0.5 font-semibold text-red-700">
                          Rejected
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[#64748B]">
                      {l.currency && l.currency !== 'INR'
                        ? `${l.currency} ${l.price.toLocaleString()}`
                        : formatINR(l.price)}{' '}
                      ({l.priceUnit}) · Qty: {l.quantity} {l.unit} · {l.tradeTerms || 'Local'} ·{' '}
                      {l.views} views · {l.inquiriesCount} enquiries
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingListing(l)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 font-medium text-[#0F233C] hover:bg-[#F4F6F9]"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#1E4FD6]" />
                      <span>Edit</span>
                    </button>
                    {l.status === 'active' ? (
                      <button
                        type="button"
                        disabled={busyId === l.id}
                        onClick={async () => {
                          setBusyId(l.id);
                          await updateListing(l.id, { status: 'paused' });
                          setBusyId(null);
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 font-medium text-[#475569]"
                      >
                        <PauseCircle className="h-3.5 w-3.5" />
                        <span>Pause</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === l.id}
                        onClick={async () => {
                          setBusyId(l.id);
                          await updateListing(l.id, { status: 'active' });
                          setBusyId(null);
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 font-semibold text-emerald-800"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        <span>Activate</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === l.id}
                      onClick={async () => {
                        setBusyId(l.id);
                        await renewListing(l.id);
                        setNotice({ ok: true, text: `Renewed ${l.listingCode} for 30 days.` });
                        setBusyId(null);
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 font-medium text-[#0F233C]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Renew</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === l.id}
                      onClick={async () => {
                        setBusyId(l.id);
                        await deleteListing(l.id, false);
                        setNotice({ ok: true, text: `Removed ${l.listingCode}.` });
                        setBusyId(null);
                      }}
                      className="inline-flex h-8 items-center rounded-lg border border-red-200 px-2 text-red-700 hover:bg-red-50"
                      aria-label="Delete listing"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. BUYER ENQUIRIES */}
      {activeTab === 'enquiries' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-lg font-bold text-[#0F233C]">
                Buyer Enquiries ({filteredInquiries.length})
              </h1>
              <p className="text-xs text-[#64748B]">
                Respond promptly to industrial buyers inquiring about your listed products.
              </p>
            </div>
            <div className="flex gap-1.5">
              {(['all', 'new', 'replied', 'closed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setInquiryFilter(f)}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold capitalize ${
                    inquiryFilter === f
                      ? 'border-[#0F233C] bg-[#0F233C] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#334155]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {filteredInquiries.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-10 text-center text-xs text-[#64748B]">
              No buyer enquiries in this status.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredInquiries.map((inq) => (
                <div
                  key={inq.id}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-sm font-bold text-[#0F233C]">
                        {inq.listingTitle}{' '}
                        <span className="font-mono text-xs text-[#1E4FD6]">{inq.listingCode}</span>
                      </p>
                      <p className="text-[#64748B]">
                        Buyer: <strong className="text-[#0F233C]">{inq.buyerCompany}</strong> (
                        {inq.buyerName} · {inq.buyerPhone} · {inq.buyerEmail}) ·{' '}
                        {formatDateTime(inq.createdAt)}
                      </p>
                    </div>
                    <span className="rounded border border-[#E2E8F0] bg-white px-2.5 py-0.5 font-semibold capitalize text-[#0F233C]">
                      {inq.status}
                    </span>
                  </div>
                  <p className="rounded-lg border border-[#E2E8F0] bg-white p-3 text-[#0F172A]">
                    {inq.message}
                  </p>
                  {inq.replyMessage && (
                    <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                      <strong>Your Reply:</strong> {inq.replyMessage}
                    </p>
                  )}
                  {Array.isArray(inq.followUps) && inq.followUps.length > 0 && (
                    <div className="space-y-1.5 border-l-2 border-[#E2E8F0] pl-3">
                      {inq.followUps.map((fup) => (
                        <div
                          key={fup.id}
                          className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#334155]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                            <span className="font-semibold text-[#0F233C]">
                              {fup.actorName}{' '}
                              <span className="capitalize text-[#1E4FD6]">({fup.actorRole})</span>
                            </span>
                            <span>{formatDateTime(fup.createdAt)}</span>
                          </div>
                          <p className="mt-1 text-[#0F172A]">{fup.note}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyDrafts[inq.id] || ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [inq.id]: e.target.value }))
                      }
                      placeholder="Write your commercial reply, price, or dispatch availability..."
                      className="h-9 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyId === inq.id}
                      onClick={() => handleReplyInquiry(inq.id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 font-semibold text-white hover:bg-[#183FA8]"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Reply</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. QUOTATIONS */}
      {activeTab === 'quotations' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div>
            <h1 className="font-display text-lg font-bold text-[#0F233C]">
              Quotation Requests ({myQuotations.length})
            </h1>
            <p className="text-xs text-[#64748B]">
              Issue formal unit price, GST, validity, and Incoterms / delivery quotes to buyers.
            </p>
          </div>

          {myQuotations.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-10 text-center text-xs text-[#64748B]">
              No formal quotation requests received yet.
            </div>
          ) : (
            <div className="space-y-4">
              {myQuotations.map((q) => {
                const draft = quoteDrafts[q.id] || {
                  quotedUnitPrice: String(q.quotedUnitPrice || q.requestedPrice || ''),
                  gstPercent: String(q.gstPercent ?? 18),
                  validityDays: String(q.validityDays ?? 15),
                  deliveryTerms: q.deliveryTerms || 'Ex-Works / FOB',
                  sellerNotes: q.sellerNotes || '',
                };
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-bold text-[#0F233C]">
                          <span className="font-mono text-[#1E4FD6]">{q.quoteCode}</span> ·{' '}
                          {q.listingTitle}
                        </p>
                        <p className="text-[#64748B]">
                          Buyer: <strong className="text-[#0F233C]">{q.buyerCompany}</strong> (
                          {q.buyerName}) · Qty Requested: {q.quantity} ·{' '}
                          {formatDateTime(q.createdAt)}
                        </p>
                        {q.buyerNotes && (
                          <p className="mt-1 text-[#475569]">Buyer Note: {q.buyerNotes}</p>
                        )}
                      </div>
                      <span className="rounded border border-[#E2E8F0] bg-white px-2.5 py-0.5 font-semibold capitalize text-[#0F233C]">
                        {q.status}
                      </span>
                    </div>

                    {q.status === 'requested' && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                        <input
                          type="number"
                          placeholder="Unit Price (INR)"
                          value={draft.quotedUnitPrice}
                          onChange={(e) =>
                            setQuoteDrafts((prev) => ({
                              ...prev,
                              [q.id]: { ...draft, quotedUnitPrice: e.target.value },
                            }))
                          }
                          className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono"
                        />
                        <input
                          type="number"
                          placeholder="GST %"
                          value={draft.gstPercent}
                          onChange={(e) =>
                            setQuoteDrafts((prev) => ({
                              ...prev,
                              [q.id]: { ...draft, gstPercent: e.target.value },
                            }))
                          }
                          className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono"
                        />
                        <input
                          type="text"
                          placeholder="Delivery Terms"
                          value={draft.deliveryTerms}
                          onChange={(e) =>
                            setQuoteDrafts((prev) => ({
                              ...prev,
                              [q.id]: { ...draft, deliveryTerms: e.target.value },
                            }))
                          }
                          className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-3"
                        />
                        <input
                          type="text"
                          placeholder="Notes to buyer"
                          value={draft.sellerNotes}
                          onChange={(e) =>
                            setQuoteDrafts((prev) => ({
                              ...prev,
                              [q.id]: { ...draft, sellerNotes: e.target.value },
                            }))
                          }
                          className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-3"
                        />
                        <button
                          type="button"
                          disabled={busyId === q.id}
                          onClick={() => handleSendQuotation(q.id)}
                          className="h-9 rounded-lg bg-[#1E4FD6] font-semibold text-white hover:bg-[#183FA8]"
                        >
                          Send Quote
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 6. COMPANY PROFILE */}
      {activeTab === 'company_profile' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveCompanyProfile}
            className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
              <div>
                <h1 className="font-display text-lg font-bold text-[#0F233C]">
                  Company &amp; Exporter Profile
                </h1>
                <p className="text-[#64748B]">
                  Configure your company storefront details, export credentials (IEC &amp; export markets), and public contact preferences.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 font-semibold capitalize text-[#0F233C]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#1E4FD6]" />
                <span>{user?.status || 'pending'}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#0F233C]">Company Name *</label>
                <input
                  type="text"
                  required
                  value={profileForm.companyName}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, companyName: e.target.value })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">Primary Contact Name *</label>
                <input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">Phone / WhatsApp *</label>
                <input
                  type="tel"
                  required
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">Business Category</label>
                <input
                  type="text"
                  value={profileForm.businessType}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, businessType: e.target.value })
                  }
                  placeholder="Manufacturer / Exporter / Recycler"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">City &amp; State</label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={profileForm.city}
                    onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                    className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                  />
                  <input
                    type="text"
                    value={profileForm.state}
                    onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })}
                    className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">Country</label>
                <input
                  type="text"
                  value={profileForm.country}
                  onChange={(e) => setProfileForm({ ...profileForm, country: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">GSTIN</label>
                <input
                  type="text"
                  value={profileForm.gstin}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, gstin: e.target.value.toUpperCase() })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">PAN</label>
                <input
                  type="text"
                  value={profileForm.pan}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, pan: e.target.value.toUpperCase() })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono"
                />
              </div>
            </div>

            {/* International Export Settings */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
              <label className="flex items-center gap-2 font-bold text-[#0F233C]">
                <input
                  type="checkbox"
                  checked={profileForm.isExporter}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, isExporter: e.target.checked })
                  }
                />
                <Globe className="h-4 w-4 text-[#1E4FD6]" />
                <span>We are an International Exporter (Show in Global Trade Directory)</span>
              </label>

              {profileForm.isExporter && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-semibold text-[#0F233C]">
                      IEC / Export License Code
                    </label>
                    <input
                      type="text"
                      value={profileForm.iecCode}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, iecCode: e.target.value.toUpperCase() })
                      }
                      placeholder="e.g., AAACG1234K"
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#0F233C]">
                      Export Markets (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={profileForm.exportMarketsText}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, exportMarketsText: e.target.value })
                      }
                      placeholder="UAE, Europe, Southeast Asia, USA"
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold text-[#0F233C]">About Company</label>
              <textarea
                rows={3}
                value={profileForm.aboutCompany}
                onChange={(e) => setProfileForm({ ...profileForm, aboutCompany: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-3"
              />
            </div>

            <button
              type="submit"
              disabled={profileSaving}
              className="h-9 rounded-lg bg-[#1E4FD6] px-5 font-semibold text-white hover:bg-[#183FA8]"
            >
              {profileSaving ? 'Saving...' : 'Save Company Profile'}
            </button>
          </form>

          <BusinessVerificationPanel />
          <SellerActivityPanel />
        </div>
      )}

      <SellerListingModal
        isOpen={Boolean(editingListing)}
        editingListing={editingListing}
        onClose={() => setEditingListing(null)}
        onSaved={(saved) => {
          setEditingListing(null);
          setNotice({ ok: true, text: `Updated product "${saved.title}".` });
        }}
      />
    </DashboardLayout>
  );
};
