import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Gavel,
  Globe,
  Heart,
  Layers,
  MapPin,
  MessageSquare,
  PlusCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { useAuth } from '../../context/AuthContext';
import { INDUSTRIAL_HUB_CITIES, OFFICIAL_AUCTION_SERVICES } from '../../data/categories';
import { authService, VerifiedSellerSummary } from '../../services/authService';
import { AssetVisual } from '../../components/common/AssetVisual';
import { HeroCarousel } from '../../components/home/HeroCarousel';
import { ScrollReveal } from '../../components/common/MotionPrimitives';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { AdminContactCard } from '../../components/common/AdminContactCard';
import { VisionMissionSection } from '../../components/common/VisionMissionSection';
import { getResolvedBrandTaglines } from '../../utils/brandingUtils';
import { formatDateShort, formatMoney } from '../../utils/formatters';
import { isStaffRole } from '../../utils/rbac';
import { getCountryCounts, isExportListing } from '../../utils/tradeUtils';

interface SignatureVerticalSpec {
  id: string;
  label: string;
  slug: string;
  to: string;
  imageUrl: string;
  hsn: string;
  isScrapAggregate?: boolean;
}

const SIGNATURE_VERTICALS: SignatureVerticalSpec[] = [
  {
    id: 'sig-machinery',
    label: 'Industrial Machinery',
    slug: 'machinery',
    to: '/marketplace?category=machinery',
    imageUrl: '/src/assets/images/asset_cnc_lathe_1796240690876.jpg',
    hsn: '8458 / 8462',
  },
  {
    id: 'sig-metal-scrap',
    label: 'Metal Scrap',
    slug: 'hms-scrap',
    to: '/marketplace?type=scrap',
    imageUrl: '/src/assets/images/scrap_ferrous_hms_1796366787578.jpg',
    hsn: '7204 / 7404',
    isScrapAggregate: true,
  },
  {
    id: 'sig-electrical',
    label: 'Electrical Equipment',
    slug: 'electrical-items',
    to: '/marketplace?category=electrical-items',
    imageUrl: '/src/assets/images/asset_power_transformer_1796240691109.jpg',
    hsn: '8504 / 8501',
  },
  {
    id: 'sig-construction',
    label: 'Construction Equipment',
    slug: 'construction-equipment',
    to: '/marketplace?category=construction-equipment',
    imageUrl: '/src/assets/images/construction_heavy_machinery_1796746741442.jpg',
    hsn: '8429 / 8430',
  },
  {
    id: 'sig-factory',
    label: 'Plant & Factory Equipment',
    slug: 'factory-equipment',
    to: '/marketplace?category=factory-equipment',
    imageUrl: '/src/assets/images/factory_forklift_crane_1796367284991.jpg',
    hsn: '8479 / 7308',
  },
  {
    id: 'sig-surplus',
    label: 'Surplus Materials',
    slug: 'surplus-materials',
    to: '/marketplace?category=surplus-materials',
    imageUrl: '/src/assets/images/industrial_bearings_valves_surplus_1796747359802.jpg',
    hsn: '7208 / 8482',
  },
  {
    id: 'sig-ewaste',
    label: 'E-Waste',
    slug: 'e-waste',
    to: '/marketplace?category=e-waste',
    imageUrl: '/src/assets/images/scrap_ewaste_servers_1796367284953.jpg',
    hsn: '8549',
  },
  {
    id: 'sig-tools',
    label: 'Industrial Tools',
    slug: 'industrial-tools',
    to: '/marketplace?category=industrial-tools',
    imageUrl: '/src/assets/images/cat_industrial_tools_1797169922885.jpg',
    hsn: '8207 / 8467',
  },
  {
    id: 'sig-raw',
    label: 'Raw Materials',
    slug: 'raw-materials',
    to: '/marketplace?category=raw-materials',
    imageUrl: '/src/assets/images/cat_raw_materials_1797169923873.jpg',
    hsn: '7207 / 3901',
  },
  {
    id: 'sig-packaging',
    label: 'Packaging Materials',
    slug: 'packaging-materials',
    to: '/marketplace?category=packaging-materials',
    imageUrl: '/src/assets/images/cat_packaging_materials_1797169923518.jpg',
    hsn: '4819 / 3923',
  },
];

const SIGNATURE_SLUGS = new Set(SIGNATURE_VERTICALS.map((v) => v.slug));
const SCRAP_Yard_IMAGE = '/src/assets/images/scrap_metal_yard_aerial_1796746741263.jpg';
const WORKSHOP_VMC_IMAGE = '/src/assets/images/cnc_vmc_machining_center_1796747360684.jpg';
const ENTERPRISE_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

type FeaturedTab = 'featured' | 'trending';

export const HomePage: React.FC = () => {
  const { user } = useAuth();
  const {
    listings,
    listingsLoading,
    listingsError,
    retryMarketplaceLoad,
    categories,
    openRequirements,
    monetizationSettings,
    siteConfig,
    contactInfo,
    watchlist,
    submitBusinessInquiry,
  } = useMarketplace();

  const [activeFeaturedTab, setActiveFeaturedTab] = useState<FeaturedTab>('featured');
  const [hubDiscoveryTab, setHubDiscoveryTab] = useState<'cities' | 'countries'>('cities');
  const [verifiedSellers, setVerifiedSellers] = useState<VerifiedSellerSummary[]>([]);
  const prefersReducedMotion = useReducedMotion();

  // Buyer Enquiry Section State (real POST /api/business-inquiries)
  const [enqName, setEnqName] = useState(user?.name || '');
  const [enqCompany, setEnqCompany] = useState(user?.companyName || '');
  const [enqPhone, setEnqPhone] = useState(user?.phone || '');
  const [enqEmail, setEnqEmail] = useState(user?.email || '');
  const [enqMaterial, setEnqMaterial] = useState('');
  const [enqMessage, setEnqMessage] = useState('');
  const [enqSubmitting, setEnqSubmitting] = useState(false);
  const [enqError, setEnqError] = useState('');
  const [enqSuccessCode, setEnqSuccessCode] = useState('');

  const externalAuctionUrl = siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in';
  const taglines = useMemo(() => getResolvedBrandTaglines(siteConfig), [siteConfig]);

  useEffect(() => {
    if (user) {
      setEnqName((prev) => prev || user.name || '');
      setEnqCompany((prev) => prev || user.companyName || '');
      setEnqPhone((prev) => prev || user.phone || '');
      setEnqEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    authService
      .listVerifiedSellers()
      .then((sellers) => {
        if (active) setVerifiedSellers(sellers);
      })
      .catch(() => {
        // Fallback derives verified suppliers strictly from verified active listings
      });
    return () => {
      active = false;
    };
  }, []);

  const activeListings = useMemo(() => {
    const nowMs = Date.now();
    return listings.filter(
      (l) =>
        !l.isDeleted &&
        l.status === 'active' &&
        (l.moderationStatus || 'approved') === 'approved' &&
        (!l.expiresAt || Date.parse(l.expiresAt) >= nowMs)
    );
  }, [listings]);

  const signatureCategoriesWithCounts = useMemo(() => {
    const catBySlug = new Map(categories.map((c) => [c.slug, c]));
    return SIGNATURE_VERTICALS.map((spec) => {
      const cat = catBySlug.get(spec.slug);
      const count = spec.isScrapAggregate
        ? activeListings.filter((l) => l.listingType === 'scrap').length
        : activeListings.filter((l) => l.categorySlug === spec.slug).length;
      return {
        ...spec,
        imageUrl: cat?.imageUrl || spec.imageUrl,
        hsn: cat?.hsnChapter || spec.hsn,
        count,
      };
    });
  }, [categories, activeListings]);

  const additionalCategories = useMemo(
    () => categories.filter((c) => !SIGNATURE_SLUGS.has(c.slug)),
    [categories]
  );

  const rfqLinkTo = !user
    ? '/register'
    : user.role === 'both'
    ? '/dashboard/both?mode=buyer&tab=requirements'
    : user.role === 'buyer'
    ? '/dashboard/buyer?tab=requirements'
    : isStaffRole(user.role)
    ? '/dashboard/admin?tab=marketplace'
    : '/marketplace';

  const getSupplyRfqLink = (categorySlug: string) => {
    if (!user) return '/register';
    if (user.role === 'seller') return '/dashboard/seller?tab=dashboard';
    if (user.role === 'both') return '/dashboard/both?mode=seller&tab=dashboard';
    return `/marketplace?category=${encodeURIComponent(categorySlug)}`;
  };

  const savedLinkTo =
    user?.role === 'both'
      ? '/dashboard/both?mode=buyer&tab=saved'
      : user?.role === 'buyer'
      ? '/dashboard/buyer?tab=saved'
      : '/saved';

  // Featured Products (prioritize admin-curated featuredListingIds from siteConfig)
  const featuredProducts = useMemo(() => {
    const curatedIds = new Set(siteConfig.featuredListingIds || []);
    const curated = activeListings.filter((l) => curatedIds.has(l.id));
    const flagged = activeListings.filter(
      (l) => !curatedIds.has(l.id) && (l.featured || l.isSponsored || l.boostedUntil)
    );
    const rest = activeListings.filter(
      (l) => !curatedIds.has(l.id) && !(l.featured || l.isSponsored || l.boostedUntil)
    );
    return [...curated, ...flagged, ...rest].slice(0, 4);
  }, [activeListings, siteConfig.featuredListingIds]);

  // Most Viewed Products
  const trendingProducts = useMemo(() => {
    const featuredIds = new Set(featuredProducts.map((l) => l.id));
    const sortedByViews = [...activeListings].sort(
      (a, b) => (b.views || 0) - (a.views || 0) || Number(b.featured) - Number(a.featured)
    );
    const nonDuplicate = sortedByViews.filter((l) => !featuredIds.has(l.id));
    return (nonDuplicate.length >= 4 ? nonDuplicate : sortedByViews).slice(0, 4);
  }, [activeListings, featuredProducts]);

  const displayedFeaturedProducts =
    activeFeaturedTab === 'trending' ? trendingProducts : featuredProducts;

  // Latest Marketplace Listings
  const latestProducts = useMemo(() => {
    return [...activeListings]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 4);
  }, [activeListings]);

  // Featured Machinery & Plant Equipment
  const machineryProducts = useMemo(() => {
    return activeListings
      .filter((l) => l.listingType === 'machinery' || l.listingType === 'equipment')
      .sort((a, b) => Number(b.featured) - Number(a.featured) || (b.views || 0) - (a.views || 0))
      .slice(0, 4);
  }, [activeListings]);

  // Scrap & Surplus Materials
  const scrapAndSurplusListings = useMemo(() => {
    return activeListings
      .filter((l) => l.listingType === 'scrap' || l.listingType === 'surplus')
      .sort(
        (a, b) =>
          Number(b.featured) - Number(a.featured) || Date.parse(b.createdAt) - Date.parse(a.createdAt)
      )
      .slice(0, 6);
  }, [activeListings]);

  // International & Export-Ready Products (strictly explicit export/international listings)
  const exportReadyProducts = useMemo(() => {
    return activeListings.filter(isExportListing).slice(0, 4);
  }, [activeListings]);

  const countryDiscoveryCounts = useMemo(
    () => getCountryCounts(activeListings).slice(0, 8),
    [activeListings]
  );

  const fallbackVerifiedSellers = useMemo<VerifiedSellerSummary[]>(() => {
    const map = new Map<string, VerifiedSellerSummary>();
    for (const item of activeListings) {
      if (!item.sellerVerified) continue;
      const existing = map.get(item.sellerId);
      if (existing) {
        existing.activeListingsCount += 1;
        if (!existing.categoriesHandled.includes(item.categoryName)) {
          existing.categoriesHandled.push(item.categoryName);
        }
      } else {
        map.set(item.sellerId, {
          id: item.sellerId,
          name: item.sellerName,
          companyName: item.sellerCompany,
          city: item.city,
          state: item.state,
          gstin: '',
          status: 'verified',
          role: 'seller',
          joinedDate: item.createdAt,
          businessType: item.supplierType || 'Industrial Supplier',
          yearEstablished: '',
          aboutCompany: `Listing ${item.categoryName} and industrial assets from ${item.city}.`,
          categoriesHandled: [item.categoryName],
          activeListingsCount: 1,
        });
      }
    }
    return Array.from(map.values());
  }, [activeListings]);

  const displayedSellers = useMemo(() => {
    const source = verifiedSellers.length > 0 ? verifiedSellers : fallbackVerifiedSellers;
    return source.filter((s) => s.status === 'verified').slice(0, 4);
  }, [verifiedSellers, fallbackVerifiedSellers]);

  const allOpenRfqs = useMemo(
    () => openRequirements.filter((r) => r.status === 'open'),
    [openRequirements]
  );

  const totalOpenRfqsCount = allOpenRfqs.length;

  const activeOpenRfqs = useMemo(() => allOpenRfqs.slice(0, 6), [allOpenRfqs]);

  const highlightAuctionServices = useMemo(() => OFFICIAL_AUCTION_SERVICES.slice(0, 4), []);

  const handleBuyerEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnqError('');
    setEnqSuccessCode('');

    const cleanName = enqName.trim();
    const cleanCompany = enqCompany.trim();
    const cleanPhone = enqPhone.trim();
    const cleanEmail = enqEmail.trim();
    const cleanMaterial = enqMaterial.trim();
    const cleanMessage = enqMessage.trim();

    if (
      !cleanName ||
      !cleanCompany ||
      !cleanPhone ||
      !cleanEmail ||
      !cleanMaterial ||
      !cleanMessage
    ) {
      setEnqError('Please fill in all required buyer and requirement details.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEnqError('Please enter a valid corporate or contact email address.');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 10) {
      setEnqError('Please enter a valid 10-digit phone or WhatsApp number.');
      return;
    }

    setEnqSubmitting(true);
    try {
      const created = await submitBusinessInquiry({
        name: cleanName,
        companyName: cleanCompany,
        phone: cleanPhone,
        email: cleanEmail,
        interestedMaterial: cleanMaterial,
        inquiryMessage: cleanMessage,
        sourcePage: 'Homepage Buyer Enquiry Desk',
      });
      setEnqSuccessCode(created.id);
      setEnqMaterial('');
      setEnqMessage('');
    } catch (err) {
      setEnqError(
        err instanceof Error
          ? err.message
          : 'Unable to submit enquiry right now. Please try again.'
      );
    } finally {
      setEnqSubmitting(false);
    }
  };

  const leadRfq = activeOpenRfqs[0];

  return (
    <div className="bg-[#F6F8FB] text-[#0F172A]">
      {/* 1. Signature 3-Column Desktop Hero Command Composition */}
      <section className="border-b border-[#E2E8F0] bg-[#EEF2F7] py-4 lg:py-5">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
            {/* Left Rail: Category Navigation */}
            <aside
              aria-label="Industrial category quick navigation"
              className="hidden flex-col justify-between overflow-hidden rounded-xl border border-[#DCE3ED] bg-white shadow-[0_2px_8px_-4px_rgba(9,23,41,0.08)] lg:col-span-3 lg:flex"
            >
              <div>
                <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#091729] px-4 py-3 text-white">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[#E5D1A4]" />
                    <span className="font-display text-xs font-bold tracking-wide uppercase">
                      Industrial Categories
                    </span>
                  </div>
                  <span className="font-mono text-[10px] font-semibold text-[#E5D1A4] tabular-nums">
                    {categories.length}
                  </span>
                </div>

                <ul className="divide-y divide-[#F1F5F9]">
                  {signatureCategoriesWithCounts.map((cat) => (
                    <li key={cat.id}>
                      <Link
                        to={cat.to}
                        className="group flex items-center justify-between gap-2 px-4 py-2 text-[12.5px] font-medium text-[#1E293B] transition-colors hover:bg-[#F6F8FB] hover:text-[#1E4FD6]"
                      >
                        <span className="truncate group-hover:font-semibold">{cat.label}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="font-mono text-[11px] text-[#64748B] tabular-nums group-hover:text-[#1E4FD6]">
                            {cat.count}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1E4FD6]" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                to="/categories"
                className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-bold text-[#1E4FD6] transition-colors hover:bg-[#EFF6FF]"
              >
                <span>All {categories.length} Industrial Verticals</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </aside>

            {/* Center Column: 5-Slide Industrial Carousel */}
            <div className="lg:col-span-6">
              <HeroCarousel variant="embedded" banners={siteConfig.banners} />
            </div>

            {/* Right Rail: Quick Buyer/Seller Actions + Separated Official E-Auctions Access */}
            <div className="flex flex-col justify-between gap-3.5 lg:col-span-3">
              {/* Quick Marketplace Desk */}
              <div className="flex flex-1 flex-col justify-between rounded-xl border border-[#DCE3ED] bg-white p-4 shadow-[0_2px_8px_-4px_rgba(9,23,41,0.08)]">
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
                    <span className="text-[11px] font-bold tracking-wide text-[#7A5912] uppercase">
                      Direct Trade Desk
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#1E4FD6]">
                      ₹0 Fee
                    </span>
                  </div>

                  <p className="mt-2.5 font-display text-sm font-bold text-[#091729]">
                    Publish Inventory or Source Material
                  </p>

                  <div className="mt-3 space-y-2">
                    <Link
                      to="/post-ad"
                      className="flex h-9.5 w-full items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] px-3.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#1941B3]"
                    >
                      <PlusCircle className="h-3.5 w-3.5 text-[#E5D1A4]" />
                      <span>Post Free Product</span>
                    </Link>

                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        to={rfqLinkTo}
                        className="flex h-8.5 items-center justify-center gap-1.5 rounded-lg border border-[#DCE3ED] bg-[#F8FAFC] px-2.5 text-[11.5px] font-semibold text-[#091729] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                      >
                        <ClipboardList className="h-3.5 w-3.5 text-[#1E4FD6]" />
                        <span>Post RFQ</span>
                      </Link>
                      <Link
                        to={savedLinkTo}
                        className="flex h-8.5 items-center justify-center gap-1.5 rounded-lg border border-[#DCE3ED] bg-[#F8FAFC] px-2.5 text-[11.5px] font-semibold text-[#091729] transition-colors hover:border-[#B68A2D] hover:text-[#091729]"
                      >
                        <Heart className="h-3.5 w-3.5 text-[#B68A2D]" />
                        <span className="tabular-nums">
                          Saved ({user ? watchlist.length : 0})
                        </span>
                      </Link>
                    </div>
                  </div>
                </div>

                {leadRfq && (
                  <div className="mt-3 border-t border-[#E2E8F0] pt-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono font-bold text-[#1E4FD6]">{leadRfq.reqCode}</span>
                      <span className="font-semibold text-emerald-700">Live Buyer RFQ</span>
                    </div>
                    <p className="mt-1 line-clamp-1 text-xs font-semibold text-[#091729]">
                      {leadRfq.title}
                    </p>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#64748B]">
                      <span className="tabular-nums">
                        {leadRfq.quantity} {leadRfq.unit} · {leadRfq.city}
                      </span>
                      <Link
                        to={getSupplyRfqLink(leadRfq.categorySlug)}
                        className="font-bold text-[#1E4FD6] hover:underline"
                      >
                        Quote →
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* Official E-Auctions Access Card (Clearly Separated) */}
              <div className="rounded-xl border border-[#1B3554] border-t-2 border-t-[#C9972C] bg-[#091729] p-4 text-white shadow-[0_8px_22px_-12px_rgba(9,23,41,0.55)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#E5D1A4] uppercase">
                    <Gavel className="h-3.5 w-3.5 text-[#C9972C]" />
                    <span>Official E-Auctions</span>
                  </span>
                  <span className="font-mono text-[10px] text-[#93C5FD]">Separate Portal</span>
                </div>
                <p className="mt-1.5 font-display text-sm font-bold text-white">
                  Global E-Auction Pvt. Ltd.
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-[#CBD5E1]">
                  Forward/Reverse, PSU scrap, plant disposal &amp; SARFAESI bank auctions.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <Link
                    to="/auctions"
                    className="inline-flex h-8 flex-1 items-center justify-center rounded-md bg-[#1E4FD6] px-2.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#1941B3]"
                  >
                    Auction Hub
                  </Link>
                  <a
                    href={externalAuctionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-[#E5D1A4]/40 px-2.5 text-[11.5px] font-semibold text-[#E5D1A4] transition-colors hover:border-[#C9972C] hover:bg-white/5"
                  >
                    <span>Portal</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Marketplace Summary Strip (Database-Driven Counts) */}
      <section className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto grid max-w-[1440px] grid-cols-2 divide-x divide-y divide-[#E2E8F0] lg:grid-cols-4 lg:divide-y-0">
          <div className="px-5 py-3.5 sm:px-7">
            <p className="text-xs font-medium text-[#64748B]">Listing Policy (First 2–3 Months)</p>
            <p className="mt-0.5 font-mono text-base font-bold text-[#7A5912] tabular-nums sm:text-lg">
              {monetizationSettings.freeLaunchPhase ? '₹0 Free Launch' : 'Active Trade'}
            </p>
          </div>
          <div className="px-5 py-3.5 sm:px-7">
            <p className="text-xs font-medium text-[#64748B]">Active Approved Products</p>
            <p className="mt-0.5 font-mono text-base font-bold text-[#091729] tabular-nums sm:text-lg">
              {activeListings.length} {activeListings.length === 1 ? 'Product' : 'Products'}
            </p>
          </div>
          <div className="px-5 py-3.5 sm:px-7">
            <p className="text-xs font-medium text-[#64748B]">Industrial Categories</p>
            <p className="mt-0.5 font-mono text-base font-bold text-[#091729] tabular-nums sm:text-lg">
              {categories.length} {categories.length === 1 ? 'Vertical' : 'Verticals'}
            </p>
          </div>
          <div className="px-5 py-3.5 sm:px-7">
            <p className="text-xs font-medium text-[#64748B]">Open Buyer RFQs</p>
            <p className="mt-0.5 font-mono text-base font-bold text-[#1E4FD6] tabular-nums sm:text-lg">
              {totalOpenRfqsCount} {totalOpenRfqsCount === 1 ? 'Requirement' : 'Requirements'}
            </p>
          </div>
        </div>
      </section>

      {/* 2. 10 Signature Visual Industrial Categories */}
      <section className="border-b border-[#E2E8F0] bg-white py-10 lg:py-12">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="text-xs font-bold tracking-wide text-[#7A5912] uppercase">
                Core Industrial Sectors
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#091729] sm:text-[28px]">
                Browse 10 Key Industrial Categories
              </h2>
            </div>
            <Link
              to="/categories"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4FD6] hover:underline whitespace-nowrap"
            >
              <span>View All {categories.length} Categories</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {signatureCategoriesWithCounts.map((cat) => (
              <Link
                key={cat.id}
                to={cat.to}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(9,23,41,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B68A2D]/70 hover:shadow-[0_12px_26px_-12px_rgba(9,23,41,0.16)]"
              >
                <div className="aspect-[4/3] w-full overflow-hidden border-b border-[#E2E8F0] bg-[#F6F8FB]">
                  <AssetVisual
                    imageUrl={cat.imageUrl}
                    title={cat.label}
                    motif="machinery"
                    auctionCode={`HSN ${cat.hsn}`}
                    className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <p className="font-display text-[13.5px] font-bold leading-snug text-[#091729] transition-colors group-hover:text-[#1E4FD6] line-clamp-1">
                    {cat.label}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-mono text-[#64748B]">HSN {cat.hsn}</span>
                    <span className="shrink-0 font-mono font-semibold text-[#1E4FD6] tabular-nums">
                      {cat.count} {cat.count === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* Hairline Index for Additional Verticals & Regional Hubs */}
          <div className="mt-8 grid grid-cols-1 gap-7 border-t border-[#E2E8F0] pt-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="flex items-center justify-between gap-2 pb-2.5">
                <h3 className="font-display text-sm font-bold text-[#091729]">
                  Specialized Scrap &amp; Machinery Sub-Verticals
                </h3>
                <Link
                  to="/categories"
                  className="text-xs font-semibold text-[#1E4FD6] hover:underline"
                >
                  Full Directory →
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3 md:grid-cols-4">
                {additionalCategories.map((cat) => {
                  const count = activeListings.filter((l) => l.categorySlug === cat.slug).length;
                  return (
                    <Link
                      key={cat.id}
                      to={`/marketplace?category=${cat.slug}`}
                      className="flex items-center justify-between gap-2 border-b border-[#E2E8F0]/70 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:text-[#1E4FD6]"
                    >
                      <span className="truncate">{cat.name}</span>
                      <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {count}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-4 lg:border-l lg:border-[#E2E8F0] lg:pl-7">
              <div className="flex items-center justify-between gap-2 pb-2.5">
                <div className="flex items-center gap-3" role="tablist" aria-label="Discover products by location">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={hubDiscoveryTab === 'cities'}
                    onClick={() => setHubDiscoveryTab('cities')}
                    className={`border-b-2 pb-0.5 font-display text-sm font-bold transition-colors ${
                      hubDiscoveryTab === 'cities'
                        ? 'border-[#091729] text-[#091729]'
                        : 'border-transparent text-[#64748B] hover:text-[#091729]'
                    }`}
                  >
                    Indian Hubs
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={hubDiscoveryTab === 'countries'}
                    onClick={() => setHubDiscoveryTab('countries')}
                    className={`border-b-2 pb-0.5 font-display text-sm font-bold transition-colors ${
                      hubDiscoveryTab === 'countries'
                        ? 'border-[#091729] text-[#091729]'
                        : 'border-transparent text-[#64748B] hover:text-[#091729]'
                    }`}
                  >
                    Countries
                  </button>
                </div>
                <Link
                  to="/marketplace"
                  className="text-xs font-semibold text-[#1E4FD6] hover:underline whitespace-nowrap"
                >
                  {hubDiscoveryTab === 'cities' ? 'All Cities →' : 'All Markets →'}
                </Link>
              </div>
              {hubDiscoveryTab === 'cities' ? (
                <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                  {INDUSTRIAL_HUB_CITIES.map((item) => {
                    const cityCount = activeListings.filter((l) =>
                      l.city.toLowerCase().includes(item.city.toLowerCase())
                    ).length;
                    return (
                      <Link
                        key={item.city}
                        to={`/marketplace?city=${encodeURIComponent(item.city)}`}
                        className="flex items-center justify-between gap-2 border-b border-[#E2E8F0]/70 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:text-[#1E4FD6]"
                      >
                        <span className="truncate">{item.city}</span>
                        <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                          {cityCount}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                  {countryDiscoveryCounts.map((item) => (
                    <Link
                      key={item.country}
                      to={`/marketplace?country=${encodeURIComponent(item.country)}`}
                      className="flex items-center justify-between gap-2 border-b border-[#E2E8F0]/70 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:text-[#1E4FD6]"
                    >
                      <span className="truncate">{item.country}</span>
                      <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {item.count}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* 3. Featured & Most Viewed Products */}
      <section className="border-b border-[#E2E8F0] bg-[#F6F8FB] py-10 lg:py-12">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-4 lg:flex-row lg:items-end">
            <div>
              <p className="text-xs font-bold tracking-wide text-[#7A5912] uppercase">
                Curated B2B Procurement
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#091729] sm:text-[28px]">
                Featured Industrial Products
              </h2>
              <p className="mt-1 text-sm font-semibold text-[#7A5912]">
                {taglines.marketplace}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter featured products"
                className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-white p-1 shadow-[0_1px_2px_rgba(9,23,41,0.03)]"
              >
                {(
                  [
                    { id: 'featured', label: 'Featured' },
                    { id: 'trending', label: 'Most Viewed' },
                  ] as const
                ).map((tab) => {
                  const isActive = activeFeaturedTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveFeaturedTab(tab.id)}
                      className={`relative rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                        isActive ? 'text-white' : 'text-[#64748B] hover:text-[#091729]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={prefersReducedMotion ? undefined : 'home-featured-tab'}
                          transition={{ duration: 0.2, ease: ENTERPRISE_EASE }}
                          className="absolute inset-0 rounded-md bg-[#091729]"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-4">
                <Link
                  to="/post-ad"
                  className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#091729] hover:text-[#1E4FD6] whitespace-nowrap"
                >
                  <PlusCircle className="h-3.5 w-3.5 text-[#1E4FD6]" />
                  <span>Post Free Product</span>
                </Link>
                <Link
                  to="/marketplace"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4FD6] hover:underline whitespace-nowrap"
                >
                  <span>Explore All {activeListings.length} Products</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {listingsLoading && activeListings.length === 0 ? (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((idx) => (
                <div key={idx} className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <div className="skeleton-shimmer aspect-[4/3] w-full rounded-lg" />
                  <div className="skeleton-shimmer mt-4 h-4 w-3/4 rounded" />
                  <div className="skeleton-shimmer mt-2 h-3 w-1/2 rounded" />
                </div>
              ))}
            </div>
          ) : listingsError && activeListings.length === 0 ? (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-950">
              <div>
                <p className="font-bold">Unable to load marketplace inventory</p>
                <p className="mt-0.5 text-amber-800">{listingsError}</p>
              </div>
              <button
                type="button"
                onClick={() => void retryMarketplaceLoad()}
                className="rounded-lg bg-[#091729] px-4 py-2 font-semibold text-white hover:bg-[#1E4FD6]"
              >
                Retry Loading Products
              </button>
            </div>
          ) : displayedFeaturedProducts.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#E2E8F0] bg-white p-8 text-center">
              <p className="text-sm font-medium text-[#64748B]">
                No approved active industrial products available right now.
              </p>
              <Link
                to="/post-ad"
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1941B3]"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Post Free Product</span>
              </Link>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {displayedFeaturedProducts.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          )}
        </ScrollReveal>
      </section>

      {/* 4. Latest Marketplace Listings */}
      <section className="border-b border-[#E2E8F0] bg-white py-10 lg:py-12">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="text-xs font-bold tracking-wide text-[#1E4FD6] uppercase">
                Fresh Inventory Arrivals
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#091729] sm:text-[28px]">
                Latest Marketplace Listings
              </h2>
            </div>
            <Link
              to="/marketplace?sort=latest"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4FD6] hover:underline whitespace-nowrap"
            >
              <span>View All Latest Listings</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {listingsLoading && latestProducts.length === 0 ? (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((idx) => (
                <div key={idx} className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <div className="skeleton-shimmer aspect-[4/3] w-full rounded-lg" />
                  <div className="skeleton-shimmer mt-4 h-4 w-3/4 rounded" />
                </div>
              ))}
            </div>
          ) : latestProducts.length === 0 ? (
            <p className="mt-6 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
              New approved listings will appear here as sellers publish inventory.
            </p>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {latestProducts.map((listing) => (
                <ListingCard key={`latest-${listing.id}`} listing={listing} />
              ))}
            </div>
          )}
        </ScrollReveal>
      </section>

      {/* 5. Industrial Machinery Editorial Showcase */}
      <section className="border-b border-[#E2E8F0] bg-[#F6F8FB] py-10 lg:py-12">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            {/* Editorial Machinery Highlight Panel */}
            <div className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#1B3554] bg-[#091729] text-white shadow-sm lg:col-span-4">
              <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#B68A2D]/30">
                <AssetVisual
                  imageUrl={WORKSHOP_VMC_IMAGE}
                  title="Precision automotive workshop operating a VMC CNC machining center"
                  motif="machinery"
                  auctionCode="CNC / VMC"
                  className="h-full w-full"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#091729]/90 via-transparent to-transparent"
                  aria-hidden="true"
                />
              </div>

              <div className="flex flex-1 flex-col justify-between p-6">
                <div>
                  <p className="text-xs font-bold tracking-wide text-[#E5D1A4] uppercase">
                    Machinery &amp; Plant Assets
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-white">
                    Industrial Machinery
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#CBD5E1]">
                    Pre-owned and unused CNC turning centers, VMC mills, lathes, compressors,
                    transformers, and construction equipment ready for direct buyer inspection.
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <Link
                      to="/marketplace?category=cnc-machines"
                      className="rounded-md border border-white/15 bg-white/5 px-3 py-2 font-semibold text-[#E2E8F0] transition-colors hover:border-[#C9972C] hover:text-white"
                    >
                      CNC Machines →
                    </Link>
                    <Link
                      to="/marketplace?category=lathe-machines"
                      className="rounded-md border border-white/15 bg-white/5 px-3 py-2 font-semibold text-[#E2E8F0] transition-colors hover:border-[#C9972C] hover:text-white"
                    >
                      Lathe Machines →
                    </Link>
                    <Link
                      to="/marketplace?category=electrical-items"
                      className="rounded-md border border-white/15 bg-white/5 px-3 py-2 font-semibold text-[#E2E8F0] transition-colors hover:border-[#C9972C] hover:text-white"
                    >
                      Electrical Gear →
                    </Link>
                    <Link
                      to="/marketplace?category=industrial-tools"
                      className="rounded-md border border-white/15 bg-white/5 px-3 py-2 font-semibold text-[#E2E8F0] transition-colors hover:border-[#C9972C] hover:text-white"
                    >
                      Industrial Tools →
                    </Link>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2.5 border-t border-white/15 pt-4">
                  <Link
                    to="/marketplace?type=machinery"
                    className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
                  >
                    <span>Browse All Machinery</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    to="/post-ad"
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-[#E5D1A4]/40 px-3.5 text-xs font-semibold text-[#E5D1A4] transition-colors hover:bg-white/10 whitespace-nowrap"
                  >
                    List Machine
                  </Link>
                </div>
              </div>
            </div>

            {/* Live Machinery Cards */}
            <div className="lg:col-span-8">
              {machineryProducts.length === 0 ? (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-xl border border-[#E2E8F0] bg-white p-8 text-center">
                  <p className="text-sm font-semibold text-[#091729]">
                    No machinery listings published yet
                  </p>
                  <p className="mt-1 max-w-md text-xs text-[#64748B]">
                    List CNC machines, lathes, hydraulic presses, or plant equipment free during our
                    initial 2–3 month launch phase.
                  </p>
                  <Link
                    to="/post-ad"
                    className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white hover:bg-[#1941B3]"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span>Post Machinery Free</span>
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  {machineryProducts.map((listing) => (
                    <ListingCard key={listing.id} listing={listing} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* 6. Scrap and Surplus Materials */}
      <section className="border-b border-[#E2E8F0] bg-white py-10 lg:py-12">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-7 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <div className="aspect-[16/10] w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#091729] shadow-sm">
                  <AssetVisual
                    imageUrl={SCRAP_Yard_IMAGE}
                    title="Aerial view of organized ferrous, copper, and surplus industrial yard"
                    motif="ferrous"
                    auctionCode="SCRAP / LOT"
                    className="h-full w-full"
                  />
                </div>
                <p className="mt-4 text-xs font-bold tracking-wide text-[#7A5912] uppercase">
                  Ferrous, Non-Ferrous &amp; Plant Inventory
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#091729] sm:text-[28px]">
                  Scrap and Surplus Materials
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                  Direct mill scrap arisings and unused factory surplus — CRCA bundles, HMS-1/2
                  steel, Millberry copper, 6063 aluminium, polymer scrap, raw materials, and packaging stock.
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <Link
                  to="/marketplace?type=scrap"
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#091729] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6] whitespace-nowrap"
                >
                  <span>Browse Scrap Lots</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to="/marketplace?type=surplus"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#091729] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6] whitespace-nowrap"
                >
                  <span>Factory Surplus</span>
                </Link>
                <Link
                  to="/post-ad"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E5D1A4] bg-[#FBF6EA] px-4 text-xs font-semibold text-[#7A5912] transition-colors hover:border-[#B68A2D] whitespace-nowrap"
                >
                  <span>List Material Free</span>
                </Link>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(9,23,41,0.04)] lg:col-span-7">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
                <span className="font-display text-sm font-bold text-[#091729]">
                  Active Scrap &amp; Surplus Materials
                </span>
                <span className="text-xs font-medium text-[#64748B]">
                  Direct Seller Contact · Approved Listings
                </span>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {scrapAndSurplusListings.length === 0 && (
                  <div className="px-5 py-10 text-center">
                    <p className="text-sm font-medium text-[#64748B]">
                      No approved scrap or surplus listings available yet.
                    </p>
                    <Link
                      to="/post-ad"
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4FD6] hover:underline"
                    >
                      <span>Publish a scrap or surplus lot free</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
                {scrapAndSurplusListings.map((item) => {
                  const hasPrice = typeof item.price === 'number' && item.price > 0;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-4 px-5 py-3.5 transition-colors duration-150 hover:bg-[#F6F8FB] sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 items-center gap-4">
                        <Link
                          to={`/listing/${item.id}`}
                          className="h-14 w-22 shrink-0 overflow-hidden rounded-md border border-[#E2E8F0] bg-[#F6F8FB]"
                        >
                          <AssetVisual
                            imageUrl={item.images[0]}
                            title={item.title}
                            motif={item.visualMotif}
                            auctionCode={item.listingCode}
                            className="h-full w-full"
                          />
                        </Link>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs text-[#64748B]">
                            <span className="font-semibold text-[#1E4FD6]">
                              {item.categoryName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {item.city}, {item.state}
                            </span>
                          </div>
                          <Link
                            to={`/listing/${item.id}`}
                            className="mt-0.5 block truncate font-display text-sm font-bold text-[#091729] transition-colors hover:text-[#1E4FD6]"
                          >
                            {item.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                            Qty: {item.quantity} {item.unit} · {item.sellerCompany}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 sm:shrink-0 sm:justify-end">
                        <div className="sm:text-right">
                          <p className="font-mono text-sm font-bold text-[#091729] tabular-nums">
                            {hasPrice ? formatMoney(item.price, item.currency || 'INR') : 'Price on Request'}
                          </p>
                          <p className="text-[11px] text-[#64748B]">{item.priceUnit}</p>
                        </div>
                        <Link
                          to={`/listing/${item.id}#inquiry`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#1E4FD6] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
                        >
                          <MessageSquare className="h-3 w-3" />
                          <span>Enquire</span>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* 7. Verified Manufacturers and Suppliers */}
      <section className="border-b border-[#E2E8F0] bg-[#F6F8FB] py-10 lg:py-12">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="text-xs font-bold tracking-wide text-[#7A5912] uppercase">
                GST &amp; KYC Screened Network
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#091729] sm:text-[28px]">
                Verified Manufacturers and Suppliers
              </h2>
            </div>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4FD6] hover:underline whitespace-nowrap"
            >
              <span>Register &amp; Verify Company Free</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {displayedSellers.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#E2E8F0] bg-white p-8 text-center">
              <p className="text-sm font-semibold text-[#091729]">
                Verified supplier profiles appear here once KYC review is approved
              </p>
              <p className="mx-auto mt-1 max-w-lg text-xs text-[#64748B]">
                Only businesses verified by the platform Admin team receive a Verified Supplier
                badge. Register free and submit your GSTIN/IEC details from your dashboard.
              </p>
              <Link
                to="/register"
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#091729] px-4 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
              >
                <span>Create Seller Account</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {displayedSellers.map((seller) => (
                <article
                  key={seller.id}
                  className="flex h-full flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(9,23,41,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B68A2D]/60 hover:shadow-[0_12px_26px_-12px_rgba(9,23,41,0.14)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-bold text-[#7A5912]">
                        <Award className="h-3.5 w-3.5" />
                        <span>Verified Supplier</span>
                      </span>
                      {seller.yearEstablished && (
                        <span className="font-mono text-[11px] text-[#64748B]">
                          Est. {seller.yearEstablished}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2.5 font-display text-base font-bold text-[#091729] line-clamp-2">
                      {seller.companyName}
                    </h3>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {seller.city}
                      {seller.state ? `, ${seller.state}` : ''}
                      {seller.gstin ? ` · ${seller.gstin}` : ''}
                    </p>
                    {seller.businessType && (
                      <p className="mt-2 text-xs font-medium text-[#334155] line-clamp-2">
                        {seller.businessType}
                      </p>
                    )}

                    {seller.categoriesHandled.length > 0 && (
                      <p className="mt-3 border-t border-[#E2E8F0] pt-2.5 text-xs text-[#64748B] line-clamp-2">
                        {seller.categoriesHandled.slice(0, 3).join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#E2E8F0] pt-3">
                    <span className="font-mono text-xs font-semibold text-[#091729] tabular-nums">
                      {seller.activeListingsCount}{' '}
                      {seller.activeListingsCount === 1 ? 'Active Product' : 'Active Products'}
                    </span>
                    <Link
                      to={`/seller/${seller.id}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#1E4FD6] hover:underline"
                    >
                      <span>Storefront</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </ScrollReveal>
      </section>

      {/* 8. Latest Buying Requirements (RFQs) */}
      <section className="border-b border-[#E2E8F0] bg-white py-10 lg:py-12">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#1E4FD6] uppercase">
                <ClipboardList className="h-3.5 w-3.5" />
                <span>Live Demand Board</span>
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#091729] sm:text-[28px]">
                Latest Buying Requirements
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">
                Industrial buyers actively sourcing raw materials, CNC machinery, electrical gear, and bulk scrap lots.
              </p>
            </div>
            <Link
              to={rfqLinkTo}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Post Buying Requirement</span>
            </Link>
          </div>

          {activeOpenRfqs.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-8 text-center">
              <p className="text-sm font-medium text-[#64748B]">
                No open buying requirements posted yet. Buyers can post RFQs directly from their Buyer Portal or using the enquiry desk below.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {activeOpenRfqs.map((req) => (
                <article
                  key={req.id}
                  className="flex h-full flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 transition-all duration-150 hover:border-[#1E4FD6]/45 hover:bg-white"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-[#1E4FD6]">{req.reqCode}</span>
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Open RFQ
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-base font-bold text-[#091729] line-clamp-2">
                      {req.title}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-[#1E4FD6]">{req.categoryName}</p>
                    <p className="mt-2 text-xs leading-relaxed text-[#64748B] line-clamp-2">
                      {req.description}
                    </p>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-[#E2E8F0] pt-3 text-xs">
                    <div className="flex items-center justify-between text-[#334155]">
                      <span>Required Qty:</span>
                      <strong className="font-mono text-[#091729] tabular-nums">
                        {req.quantity} {req.unit}
                      </strong>
                    </div>
                    {req.targetBudget && (
                      <div className="flex items-center justify-between text-[#334155]">
                        <span>Target Budget:</span>
                        <strong className="font-mono text-[#091729]">{req.targetBudget}</strong>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[#64748B]">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {req.city}, {req.state}
                      </span>
                      <span className="font-mono text-[11px]">
                        {formatDateShort(req.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="truncate font-semibold text-[#091729]">
                        {req.buyerCompany}
                      </span>
                      <Link
                        to={getSupplyRfqLink(req.categorySlug)}
                        className="shrink-0 font-bold text-[#1E4FD6] hover:underline"
                      >
                        Supply Now →
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </ScrollReveal>
      </section>

      {/* 9. International Business Opportunities */}
      <section className="border-b border-[#1B3554] bg-[#091729] py-10 lg:py-12 text-white">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-5 border-b border-white/15 pb-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold tracking-wide text-[#E5D1A4] uppercase">
                <Globe className="h-4 w-4 text-[#C9972C]" />
                <span>Cross-Border B2B Export &amp; Import Desk</span>
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-white sm:text-[28px]">
                International Business Opportunities
              </h2>
              <p className="mt-1.5 font-display text-sm font-semibold tracking-[0.01em] text-[#E5D1A4] sm:text-[15px]">
                {taglines.international}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#CBD5E1]">
                Connect with exporters, manufacturers, and overseas buyers across India, UAE, Saudi
                Arabia, Europe, and Southeast Asia. Filter shipments by Incoterms (FOB, CIF, EXW,
                CFR, DDP), HS Codes, MOQ, and multi-currency quotations (USD, EUR, AED, GBP, INR).
              </p>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              {(['FOB', 'CIF', 'EXW', 'CFR', 'DDP'] as const).map((term) => (
                <Link
                  key={term}
                  to={`/marketplace?tradeTerms=${term}`}
                  className="rounded-md border border-white/20 bg-white/5 px-3 py-2 font-mono text-xs font-semibold text-white transition-colors hover:border-[#C9972C] hover:bg-[#1E4FD6] whitespace-nowrap"
                >
                  {term} Lots
                </Link>
              ))}
            </div>
          </div>

          {/* Country-Based Discovery Strip (Real Active Listing Counts) */}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-white/10 pb-4 text-xs">
            <span className="font-semibold text-[#E5D1A4]">Discover by Country:</span>
            {countryDiscoveryCounts.map((item) => (
              <Link
                key={`intl-${item.country}`}
                to={`/marketplace?country=${encodeURIComponent(item.country)}`}
                className="inline-flex items-center gap-1.5 text-[#CBD5E1] transition-colors hover:text-white"
              >
                <span>{item.country}</span>
                <span className="font-mono text-[11px] text-[#93C5FD] tabular-nums">
                  ({item.count})
                </span>
              </Link>
            ))}
          </div>

          {exportReadyProducts.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-white/15 bg-white/5 p-8 text-center">
              <p className="font-display text-base font-bold text-white">
                No export-tagged listings published yet
              </p>
              <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-[#CBD5E1]">
                Listings tagged with international Incoterms (FOB, CIF, EXW, CFR, DDP), foreign
                currencies (USD, EUR, AED, GBP), or overseas locations appear here automatically.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                <Link
                  to="/post-ad"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white hover:bg-[#1941B3]"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Post Export Listing Free</span>
                </Link>
                <Link
                  to="/marketplace"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/25 px-4 text-xs font-semibold text-white hover:border-[#C9972C]"
                >
                  <span>Browse Full Catalogue</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {exportReadyProducts.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-5">
            <div className="flex items-center gap-2 text-xs text-[#CBD5E1]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#E5D1A4]" />
              <span>
                IEC-ready suppliers, HS Code classification, and multi-currency RFQs with zero
                platform fees during our initial 2–3 month free launch.
              </span>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/marketplace?exporterOnly=true"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
              >
                <span>Explore Export Directory</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <a
                href={externalAuctionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5D1A4]/40 px-4 text-xs font-semibold text-[#E5D1A4] transition-colors hover:bg-white/10 whitespace-nowrap"
              >
                <span>Official E-Auctions Portal</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* Compact Institutional Vision & Mission */}
      <VisionMissionSection variant="compact" />

      {/* 10. Official E-Auction Division Showcase (Platform Separation) */}
      <section className="border-b border-[#E2E8F0] bg-white py-10 lg:py-12">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="text-xs font-bold tracking-wide text-[#7A5912] uppercase">
                Separated Official Division · Global E-Auction Pvt. Ltd.
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#091729] sm:text-[28px]">
                Enterprise E-Auction &amp; E-Procurement Services
              </h2>
              <p className="mt-1 max-w-3xl text-sm text-[#64748B]">
                While GLOBAL E-MARKETPLACE handles open ₹0 classifieds and direct B2B deals during
                our initial 2–3 month free launch, formal PSU, corporate, and SARFAESI bank
                auctions operate separately through our dedicated E-Auction engine.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/auctions"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#091729] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6] whitespace-nowrap"
              >
                <span>Explore Global E-Auctions Hub</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <a
                href={externalAuctionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5D1A4] bg-[#FBF6EA] px-4 text-xs font-semibold text-[#7A5912] transition-colors hover:border-[#B68A2D] whitespace-nowrap"
              >
                <span>globaleauctions.in</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {highlightAuctionServices.map((srv) => (
              <article
                key={srv.id}
                className="flex h-full flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 transition-colors hover:border-[#B68A2D]/60 hover:bg-white"
              >
                <div>
                  <span className="font-mono text-[11px] font-bold text-[#7A5912]">{srv.code}</span>
                  <h3 className="mt-1.5 font-display text-base font-bold text-[#091729]">
                    {srv.title}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-[#1E4FD6]">{srv.subtitle}</p>
                  <p className="mt-2 text-xs leading-relaxed text-[#64748B] line-clamp-3">
                    {srv.description}
                  </p>
                </div>
                <div className="mt-4 border-t border-[#E2E8F0] pt-3">
                  <Link
                    to={srv.targetRoute}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#1E4FD6] hover:underline"
                  >
                    <span>{srv.ctaLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* 11. How It Works & Buyer Sourcing Enquiry Desk */}
      <section className="border-b border-[#E2E8F0] bg-[#F6F8FB] py-10 lg:py-12">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="text-xs font-bold tracking-wide text-[#1E4FD6] uppercase">
                Simple OLX-Speed Posting · Enterprise B2B Sourcing
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#091729] sm:text-[28px]">
                How GLOBAL E-MARKETPLACE Works
              </h2>
              <p className="mt-1 text-sm font-semibold text-[#7A5912]">
                {taglines.registration}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/register"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
              >
                <span>Register Free</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/post-ad"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#091729] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6] whitespace-nowrap"
              >
                <span>Post Free Product</span>
              </Link>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: '01',
                title: 'Register Free & Verify KYC',
                desc: 'Create a Buyer, Seller, or Dual Buyer + Seller company account in minutes with GSTIN, PAN, and optional IEC export credentials.',
              },
              {
                step: '02',
                title: 'Post Free Products or Search',
                desc: 'Sellers publish machinery, scrap, or surplus inventory with photos and MOQ at ₹0 cost. Buyers filter by city, price, condition, and manufacturer.',
              },
              {
                step: '03',
                title: 'Send Enquiries & Sourcing RFQs',
                desc: 'Contact suppliers directly from any product page, save favourites to your Wishlist, or post open Buying Requirements for competitive quotes.',
              },
              {
                step: '04',
                title: 'Compare Quotes & Close Supply',
                desc: 'Review supplier quotations inside your dashboard, confirm technical specifications and Incoterms (FOB, CIF, EXW), and execute trade directly.',
              },
            ].map((item) => (
              <article
                key={item.step}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(9,23,41,0.03)]"
              >
                <div>
                  <span className="font-mono text-xs font-bold tracking-wider text-[#7A5912]">
                    STEP {item.step}
                  </span>
                  <h3 className="mt-2 font-display text-base font-bold text-[#091729]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#64748B]">{item.desc}</p>
                </div>
                <div className="mt-4 border-t border-[#E2E8F0] pt-3 text-[11px] font-semibold text-[#091729]">
                  Free Launch (First 2–3 Months) · Direct B2B Dealings
                </div>
              </article>
            ))}
          </div>

          {/* Buyer Enquiry Desk & Corporate Support */}
          <div className="mt-10 grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(9,23,41,0.04)] sm:p-7 lg:col-span-7">
              <p className="text-xs font-bold tracking-wide text-[#7A5912] uppercase">
                Buyer Enquiry Desk
              </p>
              <h3 className="mt-1 font-display text-xl font-bold tracking-tight text-[#091729] sm:text-2xl">
                Submit an Industrial Material or Machinery Requirement
              </h3>
              <p className="mt-1.5 text-sm text-[#64748B]">
                Tell us what machinery, metal scrap, electrical hardware, or export cargo your
                company needs. Registered suppliers and our trade desk respond directly.
              </p>

              {enqSuccessCode && (
                <div
                  role="status"
                  className="mt-4 flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div>
                    <p className="font-bold">Buyer Requirement Submitted ({enqSuccessCode})</p>
                    <p className="mt-0.5 text-emerald-800">
                      Your sourcing enquiry has been logged with Global E-Marketplace Desk. Our
                      trade desk and matching suppliers will contact you shortly.
                    </p>
                  </div>
                </div>
              )}

              {enqError && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
                >
                  {enqError}
                </div>
              )}

              <form onSubmit={handleBuyerEnquirySubmit} className="mt-5 space-y-3.5">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="home-enq-name" className="block text-xs font-semibold text-[#091729]">
                      Contact Name *
                    </label>
                    <input
                      id="home-enq-name"
                      type="text"
                      required
                      value={enqName}
                      onChange={(e) => setEnqName(e.target.value)}
                      placeholder="e.g. Rajesh Sharma"
                      className="mt-1 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="home-enq-company" className="block text-xs font-semibold text-[#091729]">
                      Company Name *
                    </label>
                    <input
                      id="home-enq-company"
                      type="text"
                      required
                      value={enqCompany}
                      onChange={(e) => setEnqCompany(e.target.value)}
                      placeholder="e.g. Bharat Precision Works Pvt. Ltd."
                      className="mt-1 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="home-enq-phone" className="block text-xs font-semibold text-[#091729]">
                      Phone / WhatsApp *
                    </label>
                    <input
                      id="home-enq-phone"
                      type="tel"
                      required
                      value={enqPhone}
                      onChange={(e) => setEnqPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="mt-1 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="home-enq-email" className="block text-xs font-semibold text-[#091729]">
                      Business Email *
                    </label>
                    <input
                      id="home-enq-email"
                      type="email"
                      required
                      value={enqEmail}
                      onChange={(e) => setEnqEmail(e.target.value)}
                      placeholder="procurement@company.in"
                      className="mt-1 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="home-enq-material" className="block text-xs font-semibold text-[#091729]">
                    Required Product / Material Category *
                  </label>
                  <input
                    id="home-enq-material"
                    type="text"
                    required
                    value={enqMaterial}
                    onChange={(e) => setEnqMaterial(e.target.value)}
                    placeholder="e.g. 25 MT CRCA Steel Scrap Bundles or Mazak CNC Turning Center"
                    className="mt-1 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="home-enq-message" className="block text-xs font-semibold text-[#091729]">
                    Quantity, Specifications &amp; Delivery Location *
                  </label>
                  <textarea
                    id="home-enq-message"
                    rows={3}
                    required
                    value={enqMessage}
                    onChange={(e) => setEnqMessage(e.target.value)}
                    placeholder="Specify required tonnage/units, technical specs, Incoterms (if export), target city/port, and timeline..."
                    className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-[#64748B]">
                    Direct B2B sourcing · Zero platform brokerage during initial 2–3 month launch
                  </span>
                  <button
                    type="submit"
                    disabled={enqSubmitting}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{enqSubmitting ? 'Submitting...' : 'Submit Buyer Enquiry'}</span>
                  </button>
                </div>
              </form>
            </div>

            <div className="space-y-5 lg:col-span-5">
              <div className="rounded-xl border border-[#E2E8F0] border-t-2 border-t-[#B68A2D] bg-white p-6 shadow-[0_1px_3px_rgba(9,23,41,0.04)]">
                <p className="text-xs font-bold tracking-wide text-[#7A5912] uppercase">
                  An Initiative of Global E-Auction Pvt. Ltd.
                </p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#091729]">
                  Powering Domestic &amp; Cross-Border Industrial Trade
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                  Headquartered in New Delhi with operational sourcing across major Indian
                  industrial clusters and international trade corridors.
                </p>

                <div className="mt-4 border-t border-[#E2E8F0] pt-4">
                  <p className="text-xs font-semibold text-[#091729]">Registered Office</p>
                  <p className="mt-1 text-sm text-[#334155]">{contactInfo.address}</p>
                  <p className="mt-2 text-xs text-[#64748B]">
                    Official Auction Portal:{' '}
                    <a
                      href={externalAuctionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#1E4FD6] hover:underline"
                    >
                      {externalAuctionUrl}
                    </a>
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2.5">
                  <Link
                    to="/contact"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#091729] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6]"
                  >
                    <span>Contact Desk</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    to="/about"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#091729] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                  >
                    <span>Company Profile</span>
                  </Link>
                </div>
              </div>

              <AdminContactCard
                variant="compact"
                sourcePage="Homepage"
                heading="Speak With GLOBAL E-MARKETPLACE Desk"
              />
            </div>
          </div>
        </ScrollReveal>
      </section>
    </div>
  );
};
