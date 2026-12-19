import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  Globe,
  Heart,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Package,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Store,
  Trash2,
  UserCog,
  X,
  XCircle,
} from 'lucide-react';
import { DashboardLayout, SidebarNavItem } from '../../components/layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { BusinessVerificationPanel } from '../../components/common/BusinessVerificationPanel';
import { BuyerActivityPanel } from '../../components/buyer/BuyerActivityPanel';
import { MarketplaceListing, QuotationStatus } from '../../types';
import { formatDateTime, formatINR } from '../../utils/formatters';
import { formatAppErrorMessage } from '../../firebase';

type BuyerTab =
  | 'dashboard'
  | 'browse'
  | 'saved'
  | 'enquiries'
  | 'requirements'
  | 'quotations'
  | 'profile';

interface BuyerDashboardProps {
  portalTitleOverride?: string;
  dualWorkspaceSwitcher?: React.ReactNode;
}

const VALID_TABS: BuyerTab[] = [
  'dashboard',
  'browse',
  'saved',
  'enquiries',
  'requirements',
  'quotations',
  'profile',
];

export const BuyerDashboard: React.FC<BuyerDashboardProps> = ({
  portalTitleOverride,
  dualWorkspaceSwitcher,
}) => {
  const { user, updateProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const {
    listings,
    sentInquiries,
    recentlyViewedIds,
    recentSearches,
    savedSearches,
    toggleSavedSearch,
    quotations,
    updateQuotation,
    myRequirements,
    createRequirement,
    updateRequirementStatus,
    categories,
    watchlist,
    toggleWatchlist,
    isWatched,
    addEnquiryFollowUp,
  } = useMarketplace();

  const resolveBuyerTab = (raw: string | null): BuyerTab | null => {
    if (!raw) return null;
    if (raw === 'saved_products' || raw === 'watchlist') return 'saved';
    if (VALID_TABS.includes(raw as BuyerTab)) return raw as BuyerTab;
    return null;
  };

  const [activeTab, setActiveTab] = useState<BuyerTab>(() => {
    return resolveBuyerTab(searchParams.get('tab')) || 'dashboard';
  });

  useEffect(() => {
    const resolved = resolveBuyerTab(searchParams.get('tab'));
    if (resolved) {
      setActiveTab(resolved);
    }
  }, [searchParams]);

  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Browse Products filter state
  const [browseQuery, setBrowseQuery] = useState('');
  const [browseCategory, setBrowseCategory] = useState('all');
  const [browseCountry, setBrowseCountry] = useState('all');
  const [browseTerms, setBrowseTerms] = useState('all');

  // Enquiries state
  const [inquirySearch, setInquirySearch] = useState('');
  const [inquiryFilter, setInquiryFilter] = useState<'all' | 'new' | 'replied' | 'closed'>('all');
  const [followUpDrafts, setFollowUpDrafts] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);

  // Quotations state
  const [quoteFilter, setQuoteFilter] = useState<
    'all' | 'requested' | 'quoted' | 'accepted' | 'declined'
  >('all');
  const [busyQuoteId, setBusyQuoteId] = useState<string | null>(null);

  // Requirement RFQ form
  const [reqForm, setReqForm] = useState({
    title: '',
    categorySlug: categories[0]?.slug || 'machinery',
    quantity: '',
    unit: 'MT',
    targetBudget: '',
    city: user?.city || 'Pune',
    state: user?.state || 'Maharashtra',
    description: '',
    isBulkOrder: false,
    deliveryTimeline: '',
  });
  const [reqSubmitting, setReqSubmitting] = useState(false);

  // Profile form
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
      showPhonePublicly: user.showPhonePublicly !== false,
      showEmailPublicly: user.showEmailPublicly !== false,
      allowWhatsappContact: user.allowWhatsappContact !== false,
    });
  }, [user]);

  const activeListings = useMemo(() => {
    const now = Date.now();
    return listings.filter(
      (l) =>
        !l.isDeleted &&
        l.status === 'active' &&
        (l.moderationStatus || 'approved') === 'approved' &&
        (!l.expiresAt || Date.parse(l.expiresAt) >= now)
    );
  }, [listings]);

  const availableCountries = useMemo(
    () =>
      Array.from(new Set(activeListings.map((l) => l.country || 'India'))).sort(),
    [activeListings]
  );

  const filteredBrowseListings = useMemo(() => {
    const q = browseQuery.trim().toLowerCase();
    return activeListings.filter((l) => {
      if (browseCategory !== 'all' && l.categorySlug !== browseCategory) return false;
      if (browseCountry !== 'all' && (l.country || 'India') !== browseCountry) return false;
      if (browseTerms !== 'all' && (l.tradeTerms || 'Local') !== browseTerms) return false;
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.categoryName.toLowerCase().includes(q) ||
        l.sellerCompany.toLowerCase().includes(q) ||
        l.city.toLowerCase().includes(q) ||
        (l.country || '').toLowerCase().includes(q)
      );
    });
  }, [activeListings, browseQuery, browseCategory, browseCountry, browseTerms]);

  const savedListings = useMemo(
    () => activeListings.filter((l) => watchlist.includes(l.id)),
    [activeListings, watchlist]
  );

  const recentlyViewedListings = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => activeListings.find((l) => l.id === id))
        .filter((item): item is MarketplaceListing => Boolean(item)),
    [recentlyViewedIds, activeListings]
  );

  const filteredInquiries = useMemo(() => {
    const q = inquirySearch.trim().toLowerCase();
    return sentInquiries.filter((inq) => {
      if (inquiryFilter !== 'all' && inq.status !== inquiryFilter) return false;
      if (!q) return true;
      return (
        inq.listingTitle.toLowerCase().includes(q) ||
        inq.sellerCompany.toLowerCase().includes(q) ||
        inq.listingCode.toLowerCase().includes(q)
      );
    });
  }, [sentInquiries, inquiryFilter, inquirySearch]);

  const myQuotations = useMemo(
    () =>
      quotations.filter(
        (q) =>
          q.buyerId === user?.id ||
          q.buyerEmail.toLowerCase() === (user?.email || '').toLowerCase()
      ),
    [quotations, user]
  );

  const filteredQuotations = useMemo(
    () =>
      myQuotations.filter((q) => (quoteFilter === 'all' ? true : q.status === quoteFilter)),
    [myQuotations, quoteFilter]
  );

  // Strictly 7 Buyer Portal Sidebar Items
  const navItems: SidebarNavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: 'browse',
      label: 'Browse Products',
      icon: <Store className="h-4 w-4" />,
    },
    {
      id: 'saved',
      label: 'Saved Products',
      icon: <Heart className="h-4 w-4" />,
      badge: savedListings.length || undefined,
    },
    {
      id: 'enquiries',
      label: 'My Enquiries',
      icon: <MessageSquare className="h-4 w-4" />,
      badge: sentInquiries.length || undefined,
    },
    {
      id: 'requirements',
      label: 'My Buying Requirements',
      icon: <ClipboardList className="h-4 w-4" />,
      badge: myRequirements.filter((r) => r.status === 'open').length || undefined,
    },
    {
      id: 'quotations',
      label: 'Quotations',
      icon: <FileText className="h-4 w-4" />,
      badge: myQuotations.filter((q) => q.status === 'quoted').length || undefined,
    },
    {
      id: 'profile',
      label: 'My Profile',
      icon: <UserCog className="h-4 w-4" />,
    },
  ];

  const handleSendFollowUp = async (inquiryId: string) => {
    const text = (followUpDrafts[inquiryId] || '').trim();
    if (text.length < 2) return;
    setSendingId(inquiryId);
    try {
      await addEnquiryFollowUp('product', inquiryId, { note: text });
      setFollowUpDrafts((prev) => ({ ...prev, [inquiryId]: '' }));
      setNotice({ ok: true, text: 'Follow-up message sent to seller.' });
    } catch (err) {
      setNotice({ ok: false, text: (err as { message?: string }).message || 'Failed to send.' });
    } finally {
      setSendingId(null);
    }
  };

  const handleQuoteDecision = async (id: string, status: QuotationStatus) => {
    setBusyQuoteId(id);
    try {
      await updateQuotation(id, { status });
      setNotice({
        ok: true,
        text:
          status === 'accepted'
            ? 'Quotation accepted. Contact seller directly to finalize delivery & billing.'
            : 'Quotation declined.',
      });
    } catch (err) {
      setNotice({ ok: false, text: (err as { message?: string }).message || 'Action failed.' });
    } finally {
      setBusyQuoteId(null);
    }
  };

  const handleCreateRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqSubmitting(true);
    try {
      await createRequirement(reqForm);
      setReqForm({
        ...reqForm,
        title: '',
        quantity: '',
        targetBudget: '',
        description: '',
        deliveryTimeline: '',
      });
      setNotice({
        ok: true,
        text: 'Buying requirement published! Verified suppliers can now view your RFQ.',
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: (err as { message?: string }).message || 'Unable to post requirement.',
      });
    } finally {
      setReqSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      await updateProfile(profileForm);
      setNotice({ ok: true, text: 'Company & buyer profile saved.' });
    } catch (err) {
      setNotice({
        ok: false,
        text: formatAppErrorMessage(err, 'Unable to save profile.'),
      });
    } finally {
      setProfileSaving(false);
    }
  };

  return (
    <DashboardLayout
      portalTitle={portalTitleOverride || 'Buyer Portal'}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as BuyerTab)}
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
                GLOBAL E-MARKETPLACE · Free Launch Sourcing
              </p>
              <h1 className="mt-1 font-display text-xl font-bold text-[#091729]">
                Welcome back, {user?.companyName}
              </h1>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Discover domestic &amp; international industrial machinery and raw materials, post buying requirements, and compare supplier quotations with zero platform fees.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('browse')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white hover:bg-[#183FA8]"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Browse Products</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('requirements')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#091729] hover:border-[#1E4FD6]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Post Buying Requirement</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: 'Saved Products',
                value: savedListings.length,
                tab: 'saved' as BuyerTab,
                icon: <Heart className="h-4 w-4 text-[#B68A2D]" />,
              },
              {
                label: 'Enquiries Sent',
                value: sentInquiries.length,
                tab: 'enquiries' as BuyerTab,
                icon: <MessageSquare className="h-4 w-4 text-[#1E4FD6]" />,
              },
              {
                label: 'Open Buying RFQs',
                value: myRequirements.filter((r) => r.status === 'open').length,
                tab: 'requirements' as BuyerTab,
                icon: <ClipboardList className="h-4 w-4 text-[#1E4FD6]" />,
              },
              {
                label: 'Quotations Received',
                value: myQuotations.length,
                tab: 'quotations' as BuyerTab,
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
                  {kpi.value}
                </p>
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#0F233C]">
                Latest Verified Industrial Listings
              </h2>
              <Link
                to="/marketplace"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E4FD6] hover:underline"
              >
                <span>Open Public Catalogue</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {activeListings.slice(0, 6).map((l) => (
                <div
                  key={l.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                      <span className="font-mono font-semibold text-[#1E4FD6]">
                        {l.listingCode}
                      </span>
                      <span>{l.tradeTerms || 'Local'}</span>
                    </div>
                    <Link
                      to={`/listing/${l.id}`}
                      className="mt-1 block font-display text-sm font-bold text-[#0F233C] hover:text-[#1E4FD6]"
                    >
                      {l.title}
                    </Link>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {l.sellerCompany} · {l.city}, {l.country || 'India'}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3">
                    <span className="font-mono text-sm font-bold text-[#0F233C] tabular-nums">
                      {l.currency && l.currency !== 'INR'
                        ? `${l.currency} ${l.price.toLocaleString()}`
                        : formatINR(l.price)}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleWatchlist(l.id)}
                        className={`rounded-lg border px-2 py-1 text-xs ${
                          isWatched(l.id)
                            ? 'border-[#1E4FD6] bg-blue-50 text-[#1E4FD6]'
                            : 'border-[#E2E8F0] bg-white text-[#64748B]'
                        }`}
                        aria-label="Save product"
                      >
                        <Heart className={`h-3.5 w-3.5 ${isWatched(l.id) ? 'fill-current' : ''}`} />
                      </button>
                      <Link
                        to={`/listing/${l.id}`}
                        className="rounded-lg bg-[#0F233C] px-3 py-1 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
                      >
                        Inspect
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. BROWSE PRODUCTS */}
      {activeTab === 'browse' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-lg font-bold text-[#0F233C]">
                  Browse Domestic &amp; International Products ({filteredBrowseListings.length})
                </h1>
                <p className="text-xs text-[#64748B]">
                  Filter by category, country, or Incoterms trade terms and contact verified suppliers directly.
                </p>
              </div>
              <Link
                to="/marketplace"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3.5 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6]"
              >
                <span>Full Public Marketplace</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={browseQuery}
                  onChange={(e) => setBrowseQuery(e.target.value)}
                  placeholder="Search products, sellers..."
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-3 text-xs"
                />
              </div>
              <select
                value={browseCategory}
                onChange={(e) => setBrowseCategory(e.target.value)}
                className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={browseCountry}
                onChange={(e) => setBrowseCountry(e.target.value)}
                className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs"
              >
                <option value="all">All Countries</option>
                {availableCountries.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={browseTerms}
                onChange={(e) => setBrowseTerms(e.target.value)}
                className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs"
              >
                <option value="all">All Trade Terms</option>
                <option value="Local">Local</option>
                <option value="EXW">EXW</option>
                <option value="FOB">FOB</option>
                <option value="CIF">CIF</option>
                <option value="CFR">CFR</option>
                <option value="DDP">DDP</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredBrowseListings.map((l) => (
              <div
                key={l.id}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4"
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                    <span className="font-mono font-semibold text-[#1E4FD6]">{l.listingCode}</span>
                    <span>
                      {l.tradeTerms || 'Local'} · MOQ {l.moq ?? 1} {l.unit}
                    </span>
                  </div>
                  <Link
                    to={`/listing/${l.id}`}
                    className="mt-1.5 block font-display text-sm font-bold text-[#0F233C] hover:text-[#1E4FD6]"
                  >
                    {l.title}
                  </Link>
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#64748B]">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {l.sellerCompany} · {l.city}, {l.country || 'India'}
                    </span>
                  </p>
                  <p className="mt-2 line-clamp-2 text-xs text-[#475569]">{l.description}</p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#F1F5F9] pt-3">
                  <div>
                    <p className="font-mono text-sm font-bold text-[#0F233C] tabular-nums">
                      {l.currency && l.currency !== 'INR'
                        ? `${l.currency} ${l.price.toLocaleString()}`
                        : formatINR(l.price)}
                    </p>
                    <p className="text-[11px] text-[#64748B]">{l.priceUnit}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleWatchlist(l.id)}
                      className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${
                        isWatched(l.id)
                          ? 'border-[#1E4FD6] bg-blue-50 text-[#1E4FD6]'
                          : 'border-[#E2E8F0] text-[#475569]'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${isWatched(l.id) ? 'fill-current' : ''}`} />
                      <span>{isWatched(l.id) ? 'Saved' : 'Save'}</span>
                    </button>
                    <Link
                      to={`/listing/${l.id}`}
                      className="inline-flex h-8 items-center rounded-lg bg-[#1E4FD6] px-3 text-xs font-semibold text-white hover:bg-[#183FA8]"
                    >
                      View &amp; Enquire
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. SAVED PRODUCTS */}
      {activeTab === 'saved' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h1 className="font-display text-lg font-bold text-[#0F233C]">
              Saved Products Wishlist ({savedListings.length})
            </h1>
            <p className="text-xs text-[#64748B]">
              Synced securely to your account so your saved industrial machinery and materials stay available across sessions.
            </p>
            {savedListings.length === 0 ? (
              <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-10 text-center text-xs text-[#64748B]">
                You have no saved products yet. Browse the marketplace to save products.
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {savedListings.map((l) => (
                  <div
                    key={l.id}
                    className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                  >
                    <div>
                      <span className="font-mono text-[11px] font-semibold text-[#1E4FD6]">
                        {l.listingCode}
                      </span>
                      <Link
                        to={`/listing/${l.id}`}
                        className="mt-1 block font-display text-sm font-bold text-[#0F233C] hover:text-[#1E4FD6]"
                      >
                        {l.title}
                      </Link>
                      <p className="mt-1 text-xs text-[#64748B]">
                        {l.sellerCompany} · {l.city}, {l.country || 'India'}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3">
                      <span className="font-mono text-sm font-bold text-[#0F233C]">
                        {l.currency && l.currency !== 'INR'
                          ? `${l.currency} ${l.price.toLocaleString()}`
                          : formatINR(l.price)}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleWatchlist(l.id)}
                          className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Remove
                        </button>
                        <Link
                          to={`/listing/${l.id}`}
                          className="rounded-lg bg-[#1E4FD6] px-3 py-1 text-xs font-semibold text-white"
                        >
                          Enquire
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {recentlyViewedListings.length > 0 && (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
              <h2 className="font-display text-sm font-bold text-[#0F233C]">
                Recently Viewed Products ({recentlyViewedListings.length})
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {recentlyViewedListings.slice(0, 4).map((l) => (
                  <Link
                    key={l.id}
                    to={`/listing/${l.id}`}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 hover:border-[#1E4FD6]"
                  >
                    <p className="font-mono text-[10px] font-semibold text-[#1E4FD6]">
                      {l.listingCode}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-bold text-[#0F233C]">{l.title}</p>
                    <p className="mt-1 font-mono text-xs text-[#475569]">{formatINR(l.price)}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {(savedSearches.length > 0 || recentSearches.length > 0) && (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 text-xs">
              <h2 className="font-display text-sm font-bold text-[#0F233C]">Saved Searches</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {savedSearches.map((q) => (
                  <span
                    key={q}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#0F233C]"
                  >
                    <Bookmark className="h-3 w-3 text-[#1E4FD6]" />
                    <span>{q}</span>
                    <button
                      type="button"
                      onClick={() => toggleSavedSearch(q)}
                      className="text-[#64748B] hover:text-red-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. MY ENQUIRIES */}
      {activeTab === 'enquiries' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-lg font-bold text-[#0F233C]">
                My Enquiries ({filteredInquiries.length})
              </h1>
              <p className="text-xs text-[#64748B]">
                Track supplier responses and send follow-up specifications directly.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={inquirySearch}
                onChange={(e) => setInquirySearch(e.target.value)}
                placeholder="Search product or supplier..."
                className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs"
              />
              {(['all', 'new', 'replied', 'closed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setInquiryFilter(f)}
                  className={`h-9 rounded-lg border px-3 text-xs font-semibold capitalize ${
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
              No product enquiries match the current filter.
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
                      <Link
                        to={`/listing/${inq.listingId}`}
                        className="font-display text-sm font-bold text-[#0F233C] hover:text-[#1E4FD6]"
                      >
                        {inq.listingTitle}
                      </Link>
                      <p className="text-[#64748B]">
                        Seller: <strong className="text-[#0F233C]">{inq.sellerCompany}</strong> ·{' '}
                        {inq.listingCode} · Sent {formatDateTime(inq.createdAt)}
                      </p>
                    </div>
                    <span className="rounded bg-white px-2.5 py-0.5 font-semibold capitalize text-[#1E4FD6] border border-[#E2E8F0]">
                      {inq.status}
                    </span>
                  </div>
                  <p className="rounded-lg border border-[#E2E8F0] bg-white p-3 text-[#0F172A]">
                    {inq.message}
                  </p>
                  {inq.replyMessage && (
                    <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                      <strong>Seller Reply:</strong> {inq.replyMessage}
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
                  {inq.status === 'closed' ? (
                    <p className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[11px] text-[#64748B]">
                      This enquiry is marked as closed. Submit a fresh product enquiry if you need new terms.
                    </p>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={followUpDrafts[inq.id] || ''}
                        onChange={(e) =>
                          setFollowUpDrafts((prev) => ({ ...prev, [inq.id]: e.target.value }))
                        }
                        placeholder="Send a follow-up question to seller..."
                        className="h-9 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs"
                      />
                      <button
                        type="button"
                        disabled={sendingId === inq.id}
                        onClick={() => handleSendFollowUp(inq.id)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 font-semibold text-white hover:bg-[#183FA8]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Send</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. MY BUYING REQUIREMENTS (RFQs) */}
      {activeTab === 'requirements' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateRequirement}
            className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3 text-xs"
          >
            <h2 className="font-display text-base font-bold text-[#0F233C]">
              Post a Buying Requirement (RFQ)
            </h2>
            <p className="text-[#64748B]">
              Tell manufacturers and exporters what material or machinery you need to procure.
            </p>
            <div>
              <label className="block font-semibold text-[#0F233C]">Requirement Title *</label>
              <input
                type="text"
                required
                value={reqForm.title}
                onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })}
                placeholder="e.g., Need 50 MT HMS 1&2 Scrap Monthly"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0F233C]">Category</label>
              <select
                value={reqForm.categorySlug}
                onChange={(e) => setReqForm({ ...reqForm, categorySlug: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-[#0F233C]">Quantity *</label>
                <input
                  type="text"
                  required
                  value={reqForm.quantity}
                  onChange={(e) => setReqForm({ ...reqForm, quantity: e.target.value })}
                  placeholder="e.g., 50"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">Unit</label>
                <input
                  type="text"
                  value={reqForm.unit}
                  onChange={(e) => setReqForm({ ...reqForm, unit: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-[#0F233C]">City *</label>
                <input
                  type="text"
                  required
                  value={reqForm.city}
                  onChange={(e) => setReqForm({ ...reqForm, city: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">State *</label>
                <input
                  type="text"
                  required
                  value={reqForm.state}
                  onChange={(e) => setReqForm({ ...reqForm, state: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-[#0F233C]">Target Budget / Timeline</label>
              <input
                type="text"
                value={reqForm.targetBudget}
                onChange={(e) => setReqForm({ ...reqForm, targetBudget: e.target.value })}
                placeholder="e.g., ₹35,000/MT · Immediate"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0F233C]">Specification Details *</label>
              <textarea
                rows={3}
                required
                value={reqForm.description}
                onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })}
                placeholder="Purity, grade, delivery destination, payment/trade terms..."
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-2.5"
              />
            </div>
            <button
              type="submit"
              disabled={reqSubmitting}
              className="h-9 w-full rounded-lg bg-[#1E4FD6] font-semibold text-white hover:bg-[#183FA8] disabled:opacity-50"
            >
              {reqSubmitting ? 'Publishing RFQ...' : 'Post Buying Requirement'}
            </button>
          </form>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-2">
            <h2 className="mb-4 font-display text-base font-bold text-[#0F233C]">
              My Posted Requirements ({myRequirements.length})
            </h2>
            {myRequirements.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#64748B]">
                No buying requirements posted yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {myRequirements.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-3.5 text-xs"
                  >
                    <div className="max-w-xl">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#1E4FD6]">{req.reqCode}</span>
                        <span className="font-semibold text-[#0F233C]">{req.title}</span>
                      </div>
                      <p className="mt-1 text-[#475569]">{req.description}</p>
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        {req.quantity} {req.unit} · {req.city}, {req.state} ·{' '}
                        {formatDateTime(req.createdAt)}
                      </p>
                    </div>
                    <select
                      value={req.status}
                      onChange={(e) =>
                        updateRequirementStatus(
                          req.id,
                          e.target.value as 'open' | 'fulfilled' | 'closed'
                        )
                      }
                      className="h-8 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs font-semibold text-[#0F233C]"
                    >
                      <option value="open">Open</option>
                      <option value="fulfilled">Fulfilled</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. QUOTATIONS */}
      {activeTab === 'quotations' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-lg font-bold text-[#0F233C]">
                Supplier Quotations ({filteredQuotations.length})
              </h1>
              <p className="text-xs text-[#64748B]">
                Compare seller price quotes, validity, and delivery terms. Accept or decline directly.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'requested', 'quoted', 'accepted', 'declined'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setQuoteFilter(f)}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold capitalize ${
                    quoteFilter === f
                      ? 'border-[#0F233C] bg-[#0F233C] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#334155]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {filteredQuotations.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-10 text-center text-xs text-[#64748B]">
              No quotation requests found. Request a formal quotation on any product detail page.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQuotations.map((q) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#1E4FD6]">{q.quoteCode}</span>
                        <Link
                          to={`/listing/${q.listingId}`}
                          className="font-semibold text-[#0F233C] hover:underline"
                        >
                          {q.listingTitle}
                        </Link>
                      </div>
                      <p className="mt-0.5 text-[#64748B]">
                        Seller: <strong className="text-[#0F233C]">{q.sellerCompany}</strong> · Qty:{' '}
                        {q.quantity} · {formatDateTime(q.createdAt)}
                      </p>
                    </div>
                    <span className="rounded border border-[#E2E8F0] bg-white px-2.5 py-0.5 font-semibold capitalize text-[#0F233C]">
                      {q.status}
                    </span>
                  </div>

                  {q.quotedUnitPrice ? (
                    <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                      <p className="font-semibold text-[#0F233C]">
                        Quoted Unit Price: {formatINR(q.quotedUnitPrice)}
                        {q.gstPercent ? ` (+${q.gstPercent}% GST)` : ''} · Validity:{' '}
                        {q.validityDays || 15} days
                      </p>
                      {q.deliveryTerms && (
                        <p className="mt-0.5 text-[#475569]">Delivery Terms: {q.deliveryTerms}</p>
                      )}
                      {q.sellerNotes && (
                        <p className="mt-0.5 text-[#475569]">Notes: {q.sellerNotes}</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[#64748B]">Awaiting formal unit price quote from seller.</p>
                  )}

                  {q.status === 'quoted' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyQuoteId === q.id}
                        onClick={() => handleQuoteDecision(q.id, 'accepted')}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#1E4FD6] px-3.5 font-semibold text-white hover:bg-[#183FA8]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Accept Quote</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyQuoteId === q.id}
                        onClick={() => handleQuoteDecision(q.id, 'declined')}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-white px-3.5 font-semibold text-red-700 hover:bg-red-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Decline</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 7. MY PROFILE & VERIFICATION */}
      {activeTab === 'profile' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
              <div>
                <h1 className="font-display text-lg font-bold text-[#0F233C]">
                  Buyer &amp; Company Profile
                </h1>
                <p className="text-[#64748B]">
                  Keep your corporate identity, country, and contact details updated for supplier trust.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 font-semibold capitalize text-[#0F233C]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#1E4FD6]" />
                <span>{user?.status || 'pending'}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#0F233C]">Contact Person *</label>
                <input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">Mobile Number *</label>
                <input
                  type="tel"
                  required
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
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
                <label className="block font-semibold text-[#0F233C]">Business Category</label>
                <input
                  type="text"
                  value={profileForm.businessType}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, businessType: e.target.value })
                  }
                  placeholder="Manufacturer / Trader / Importer"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">City</label>
                <input
                  type="text"
                  value={profileForm.city}
                  onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">State / Country</label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={profileForm.state}
                    onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })}
                    placeholder="State"
                    className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                  />
                  <input
                    type="text"
                    value={profileForm.country}
                    onChange={(e) => setProfileForm({ ...profileForm, country: e.target.value })}
                    placeholder="Country"
                    className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                  />
                </div>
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
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#0F233C]">About Company</label>
                <textarea
                  rows={2}
                  value={profileForm.aboutCompany}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, aboutCompany: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-3"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={profileSaving}
              className="h-9 rounded-lg bg-[#1E4FD6] px-5 font-semibold text-white hover:bg-[#183FA8]"
            >
              {profileSaving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>

          <BusinessVerificationPanel />
          <BuyerActivityPanel />
        </div>
      )}
    </DashboardLayout>
  );
};
