import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Globe,
  MapPin,
  MessageSquare,
  PlusCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { useAuth } from '../../context/AuthContext';
import { INDUSTRIAL_HUB_CITIES } from '../../data/categories';
import { authService, VerifiedSellerSummary } from '../../services/authService';
import { AssetVisual } from '../../components/common/AssetVisual';
import { HeroCarousel } from '../../components/home/HeroCarousel';
import { ScrollReveal } from '../../components/common/MotionPrimitives';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { AdminContactCard } from '../../components/common/AdminContactCard';
import { formatDateShort, formatMoney } from '../../utils/formatters';

const DEFAULT_FEATURED_CATEGORY_SLUGS = [
  'machinery',
  'cnc-machines',
  'electrical-items',
  'ms-scrap',
  'hms-scrap',
  'copper',
  'aluminium',
  'plastic',
  'cable-scrap',
  'construction-equipment',
  'surplus-materials',
  'used-equipment',
];

const SCRAP_YARD_IMAGE = '/src/assets/images/scrap_metal_yard_aerial_1796746741263.jpg';
const WORKSHOP_VMC_IMAGE = '/src/assets/images/cnc_vmc_machining_center_1796747360684.jpg';
const ENTERPRISE_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

type ShowcaseTab = 'featured' | 'trending' | 'recent';

export const HomePage: React.FC = () => {
  const { user } = useAuth();
  const {
    listings,
    categories,
    openRequirements,
    monetizationSettings,
    siteConfig,
    contactInfo,
    submitBusinessInquiry,
  } = useMarketplace();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('all');
  const [selectedCat, setSelectedCat] = useState('all');
  const [activeShowcaseTab, setActiveShowcaseTab] = useState<ShowcaseTab>('featured');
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

  const navigate = useNavigate();
  const externalAuctionUrl = siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in';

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

  const featuredCategorySlugs = useMemo(() => {
    return siteConfig.featuredCategorySlugs && siteConfig.featuredCategorySlugs.length > 0
      ? siteConfig.featuredCategorySlugs
      : DEFAULT_FEATURED_CATEGORY_SLUGS;
  }, [siteConfig.featuredCategorySlugs]);

  const featuredCategories = useMemo(() => {
    const map = new Map(categories.map((c) => [c.slug, c]));
    return featuredCategorySlugs
      .map((slug) => map.get(slug))
      .filter((c): c is (typeof categories)[number] => Boolean(c));
  }, [categories, featuredCategorySlugs]);

  const remainingCategories = useMemo(
    () => categories.filter((c) => !featuredCategorySlugs.includes(c.slug)),
    [categories, featuredCategorySlugs]
  );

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

  // Trending Industrial Products
  const trendingProducts = useMemo(() => {
    const featuredIds = new Set(featuredProducts.map((l) => l.id));
    const sortedByViews = [...activeListings].sort(
      (a, b) => (b.views || 0) - (a.views || 0) || Number(b.featured) - Number(a.featured)
    );
    const nonDuplicate = sortedByViews.filter((l) => !featuredIds.has(l.id));
    return (nonDuplicate.length >= 4 ? nonDuplicate : sortedByViews).slice(0, 4);
  }, [activeListings, featuredProducts]);

  // Recently Added Products
  const recentlyAddedProducts = useMemo(() => {
    return [...activeListings]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 4);
  }, [activeListings]);

  const displayedShowcaseProducts =
    activeShowcaseTab === 'trending'
      ? trendingProducts
      : activeShowcaseTab === 'recent'
      ? recentlyAddedProducts
      : featuredProducts;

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

  // International & Export-Ready Products
  const exportReadyProducts = useMemo(() => {
    const explicit = activeListings.filter(
      (l) =>
        (l.tradeTerms && l.tradeTerms !== 'Local') ||
        (l.currency && l.currency !== 'INR') ||
        (l.country && l.country !== 'India')
    );
    return (explicit.length >= 4 ? explicit : activeListings).slice(0, 4);
  }, [activeListings]);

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
          gstin: 'Verified Business',
          status: 'verified',
          role: 'seller',
          joinedDate: item.createdAt,
          businessType: 'Verified Industrial Supplier',
          yearEstablished: '2016',
          aboutCompany: `Verified supplier listing ${item.categoryName} and industrial assets from ${item.city}.`,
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

  const activeOpenRfqs = useMemo(
    () => openRequirements.filter((r) => r.status === 'open').slice(0, 6),
    [openRequirements]
  );

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedCity !== 'all') params.set('city', selectedCity);
    if (selectedCat !== 'all') params.set('category', selectedCat);
    navigate(`/marketplace?${params.toString()}`);
  };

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

  return (
    <div className="bg-[#F4F6F9] text-[#0F172A]">
      {/* 1. 5-Slide Industrial Hero Carousel + Procurement Search Dock */}
      <HeroCarousel
        categories={categories}
        banners={siteConfig.banners}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        selectedCity={selectedCity}
        onSelectedCityChange={setSelectedCity}
        selectedCat={selectedCat}
        onSelectedCatChange={setSelectedCat}
        onSearchSubmit={handleHeroSearch}
      />

      {/* 2. Platform Live Volume Strip (Strictly Database-Driven Counts) */}
      <section className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto grid max-w-[1440px] grid-cols-2 divide-x divide-y divide-[#E2E8F0] sm:grid-cols-4 sm:divide-y-0">
          <div className="px-5 py-4 sm:px-8">
            <p className="text-xs font-medium text-[#64748B]">Listing Policy</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#1E4FD6] tabular-nums">
              {monetizationSettings.freeLaunchPhase ? '₹0 Free Launch' : 'Active Trade'}
            </p>
          </div>
          <div className="px-5 py-4 sm:px-8">
            <p className="text-xs font-medium text-[#64748B]">Active Verified Products</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#0F233C] tabular-nums">
              {activeListings.length} Products
            </p>
          </div>
          <div className="px-5 py-4 sm:px-8">
            <p className="text-xs font-medium text-[#64748B]">Industrial Categories</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#0F233C] tabular-nums">
              {categories.length} Verticals
            </p>
          </div>
          <div className="px-5 py-4 sm:px-8">
            <p className="text-xs font-medium text-[#64748B]">Open Buyer RFQs</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#0F233C] tabular-nums">
              {openRequirements.filter((r) => r.status === 'open').length} Requirements
            </p>
          </div>
        </div>
      </section>

      {/* 3. Shop by Industrial Category */}
      <section className="border-b border-[#E2E8F0] bg-white py-14">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#1E4FD6]">
                Industrial Sectors
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F233C] sm:text-3xl">
                Shop by Material, Machinery &amp; Asset Category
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

          <div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {featuredCategories.map((cat) => {
              const count = activeListings.filter((l) => l.categorySlug === cat.slug).length;
              return (
                <Link
                  key={cat.id}
                  to={`/marketplace?category=${cat.slug}`}
                  className="group flex flex-col overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,35,60,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#2563EB]/50 hover:shadow-[0_12px_24px_-12px_rgba(15,35,60,0.14)]"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden border-b border-[#E2E8F0] bg-[#F8FAFC]">
                    <AssetVisual
                      imageUrl={cat.imageUrl}
                      title={cat.name}
                      motif={cat.motif}
                      auctionCode={`HSN ${cat.hsnChapter}`}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3">
                    <p className="font-display text-[13px] font-bold leading-snug text-[#0F233C] transition-colors group-hover:text-[#1E4FD6] line-clamp-1">
                      {cat.name}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-mono text-[#64748B]">
                        HSN {cat.hsnChapter}
                      </span>
                      <span className="shrink-0 font-mono font-semibold text-[#1E4FD6] tabular-nums">
                        {count} {count === 1 ? 'listing' : 'listings'}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Hairline Index for Additional Verticals & Regional Hubs */}
          <div className="mt-9 grid grid-cols-1 gap-8 border-t border-[#E2E8F0] pt-7 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="flex items-center justify-between gap-2 pb-3">
                <h3 className="font-display text-sm font-bold text-[#0F233C]">
                  Additional Industrial Verticals
                </h3>
                <Link
                  to="/categories"
                  className="text-xs font-semibold text-[#1E4FD6] hover:underline"
                >
                  Full Directory →
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3 md:grid-cols-4">
                {remainingCategories.map((cat) => {
                  const count = activeListings.filter((l) => l.categorySlug === cat.slug).length;
                  return (
                    <Link
                      key={cat.id}
                      to={`/marketplace?category=${cat.slug}`}
                      className="flex items-center justify-between gap-2 border-b border-[#E2E8F0]/70 py-2 text-xs font-medium text-[#334155] transition-colors hover:text-[#1E4FD6]"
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

            <div className="lg:col-span-4 lg:border-l lg:border-[#E2E8F0] lg:pl-8">
              <div className="flex items-center justify-between gap-2 pb-3">
                <h3 className="font-display text-sm font-bold text-[#0F233C]">
                  Regional Supply Hubs
                </h3>
                <Link
                  to="/marketplace"
                  className="text-xs font-semibold text-[#1E4FD6] hover:underline"
                >
                  All Cities →
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
                {INDUSTRIAL_HUB_CITIES.map((item) => {
                  const cityCount = activeListings.filter((l) =>
                    l.city.toLowerCase().includes(item.city.toLowerCase())
                  ).length;
                  return (
                    <Link
                      key={item.city}
                      to={`/marketplace?city=${encodeURIComponent(item.city)}`}
                      className="flex items-center justify-between gap-2 border-b border-[#E2E8F0]/70 py-2 text-xs font-medium text-[#334155] transition-colors hover:text-[#1E4FD6]"
                    >
                      <span className="truncate">{item.city}</span>
                      <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {cityCount}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* 4. Featured Products Showcase */}
      <section className="border-b border-[#E2E8F0] bg-[#F4F6F9] py-14">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-5 lg:flex-row lg:items-end">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#1E4FD6]">
                Curated B2B Procurement
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F233C] sm:text-3xl">
                Featured Industrial Products
              </h2>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Segmented Collection Switcher */}
              <div
                role="tablist"
                aria-label="Filter product collection"
                className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-white p-1 shadow-[0_1px_2px_rgba(15,35,60,0.03)]"
              >
                {(
                  [
                    { id: 'featured', label: 'Featured' },
                    { id: 'trending', label: 'Most Viewed' },
                    { id: 'recent', label: 'Latest' },
                  ] as const
                ).map((tab) => {
                  const isActive = activeShowcaseTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveShowcaseTab(tab.id)}
                      className={`relative rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                        isActive ? 'text-white' : 'text-[#64748B] hover:text-[#0F233C]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={prefersReducedMotion ? undefined : 'home-showcase-tab'}
                          transition={{ duration: 0.2, ease: ENTERPRISE_EASE }}
                          className="absolute inset-0 rounded-md bg-[#0F233C]"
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
                  className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F233C] hover:text-[#1E4FD6] whitespace-nowrap"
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

          <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {displayedShowcaseProducts.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>

          {/* Dedicated Latest Products Strip (Directly visible on homepage) */}
          {recentlyAddedProducts.length > 0 && (
            <div className="mt-12 border-t border-[#E2E8F0] pt-10">
              <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-[#1E4FD6]">
                    Fresh Inventory Arrivals
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F233C]">
                    Latest Products Listed
                  </h2>
                </div>
                <Link
                  to="/marketplace?sort=latest"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4FD6] hover:underline whitespace-nowrap"
                >
                  <span>View All Latest Arrivals</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {recentlyAddedProducts.map((listing) => (
                  <ListingCard key={`latest-${listing.id}`} listing={listing} />
                ))}
              </div>
            </div>
          )}
        </ScrollReveal>
      </section>

      {/* 5. Buyer Requirements (RFQs) Exchange Section */}
      <section className="border-b border-[#E2E8F0] bg-white py-14">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#1E4FD6]">
                <ClipboardList className="h-3.5 w-3.5" />
                <span>Live Demand Board</span>
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F233C] sm:text-3xl">
                Buyer Requirements &amp; Sourcing RFQs
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">
                Verified industrial companies actively seeking raw materials, CNC machinery, electrical gear, and bulk scrap lots.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to={user ? '/dashboard/buyer?tab=requirements' : '/register'}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Post Buying Requirement</span>
              </Link>
            </div>
          </div>

          {activeOpenRfqs.length === 0 ? (
            <div className="mt-6 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-8 text-center">
              <p className="text-sm font-medium text-[#64748B]">
                No open buying requirements posted yet. Buyers can post RFQs directly from their Buyer Portal or using the enquiry desk below.
              </p>
            </div>
          ) : (
            <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {activeOpenRfqs.map((req) => (
                <article
                  key={req.id}
                  className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-5 transition-all duration-150 hover:border-[#2563EB]/45 hover:bg-white"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-[#1E4FD6]">{req.reqCode}</span>
                      <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        Open RFQ
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-base font-bold text-[#0F233C] line-clamp-2">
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
                      <strong className="font-mono text-[#0F233C] tabular-nums">
                        {req.quantity} {req.unit}
                      </strong>
                    </div>
                    {req.targetBudget && (
                      <div className="flex items-center justify-between text-[#334155]">
                        <span>Target Budget:</span>
                        <strong className="font-mono text-[#0F233C]">{req.targetBudget}</strong>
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
                    <div className="pt-1 flex items-center justify-between">
                      <span className="truncate font-semibold text-[#0F233C]">
                        {req.buyerCompany}
                      </span>
                      <Link
                        to={user ? '/marketplace?category=' + encodeURIComponent(req.categorySlug) : '/register'}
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

      {/* 6. Featured Machinery & Heavy Equipment */}
      <section className="border-b border-[#E2E8F0] bg-[#F4F6F9] py-14 lg:py-16">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-7 lg:grid-cols-12">
            {/* Editorial Machinery Highlight Panel */}
            <div className="flex flex-col justify-between overflow-hidden rounded-lg border border-[#17304F] bg-[#0F233C] text-white shadow-sm lg:col-span-4">
              <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-white/10">
                <img
                  src={WORKSHOP_VMC_IMAGE}
                  alt="Precision automotive workshop operating a VMC CNC machining center"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#0F233C] via-[#0F233C]/20 to-transparent"
                  aria-hidden="true"
                />
              </div>

              <div className="flex flex-1 flex-col justify-between p-6">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-[#93C5FD]">
                    Machinery &amp; Plant Assets
                  </p>
                  <h2 className="mt-1.5 font-display text-2xl font-bold text-white">
                    Featured Machinery &amp; CNC Equipment
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#CBD5E1]">
                    Pre-owned and unused CNC turning centers, VMC mills, lathes, compressors,
                    transformers, and construction equipment ready for direct buyer inspection.
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-2 text-xs">
                    <Link
                      to="/marketplace?category=cnc-machines"
                      className="rounded-md border border-white/15 bg-white/5 px-3 py-2 font-semibold text-[#E2E8F0] transition-colors hover:border-[#60A5FA] hover:text-white"
                    >
                      CNC Machines →
                    </Link>
                    <Link
                      to="/marketplace?category=lathe-machines"
                      className="rounded-md border border-white/15 bg-white/5 px-3 py-2 font-semibold text-[#E2E8F0] transition-colors hover:border-[#60A5FA] hover:text-white"
                    >
                      Lathe Machines →
                    </Link>
                    <Link
                      to="/marketplace?category=electrical-items"
                      className="rounded-md border border-white/15 bg-white/5 px-3 py-2 font-semibold text-[#E2E8F0] transition-colors hover:border-[#60A5FA] hover:text-white"
                    >
                      Electrical Gear →
                    </Link>
                    <Link
                      to="/marketplace?category=construction-equipment"
                      className="rounded-md border border-white/15 bg-white/5 px-3 py-2 font-semibold text-[#E2E8F0] transition-colors hover:border-[#60A5FA] hover:text-white"
                    >
                      Construction →
                    </Link>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap gap-2.5 border-t border-white/15 pt-4">
                  <Link
                    to="/marketplace?type=machinery"
                    className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
                  >
                    <span>Browse All Machinery</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    to="/post-ad"
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-white/25 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 whitespace-nowrap"
                  >
                    List Machine
                  </Link>
                </div>
              </div>
            </div>

            {/* Live Machinery Cards */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-8">
              {machineryProducts.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* 7. Scrap & Surplus Materials Exchange */}
      <section className="border-b border-[#E2E8F0] bg-white py-14 lg:py-16">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <div className="aspect-[16/10] w-full overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#0F233C] shadow-sm">
                  <img
                    src={SCRAP_YARD_IMAGE}
                    alt="Aerial view of organized ferrous, copper, and surplus industrial yard"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="mt-5 text-xs font-semibold tracking-wide text-[#1E4FD6]">
                  Ferrous, Non-Ferrous &amp; Plant Inventory
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F233C] sm:text-3xl">
                  Scrap &amp; Surplus Materials Desk
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#64748B]">
                  Direct mill scrap arisings and unused factory surplus — CRCA bundles, HMS-1/2
                  steel, Millberry copper, 6063 aluminium, HDPE polymer scrap, and OEM bearings/valves.
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Link
                  to="/marketplace?type=scrap"
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0F233C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6] whitespace-nowrap"
                >
                  <span>Browse Scrap Lots</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to="/marketplace?type=surplus"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#2563EB] hover:text-[#1E4FD6] whitespace-nowrap"
                >
                  <span>Factory Surplus</span>
                </Link>
                <Link
                  to="/post-ad"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#1E4FD6]/40 bg-white px-4 text-xs font-semibold text-[#1E4FD6] transition-colors hover:bg-[#EFF6FF] whitespace-nowrap"
                >
                  <span>List Material Free</span>
                </Link>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,35,60,0.04)] lg:col-span-7">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
                <span className="font-display text-sm font-bold text-[#0F233C]">
                  Active Scrap &amp; Surplus Materials
                </span>
                <span className="text-xs font-medium text-[#64748B]">
                  Direct Seller Contact · Verified Suppliers
                </span>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {scrapAndSurplusListings.map((item) => {
                  const hasPrice = typeof item.price === 'number' && item.price > 0;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-4 px-5 py-4 transition-colors duration-150 hover:bg-[#F8FAFC] sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 items-center gap-4">
                        <Link
                          to={`/listing/${item.id}`}
                          className="h-16 w-24 shrink-0 overflow-hidden rounded-md border border-[#E2E8F0] bg-[#F4F6F9]"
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
                            className="mt-0.5 block truncate font-display text-sm font-bold text-[#0F233C] transition-colors hover:text-[#1E4FD6]"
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
                          <p className="font-mono text-sm font-bold text-[#0F233C] tabular-nums">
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

      {/* 8. International Business Opportunities & Cross-Border Trade */}
      <section className="border-b border-[#17304F] bg-[#0F233C] py-14 lg:py-16 text-white">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 border-b border-white/15 pb-7 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#93C5FD]">
                <Globe className="h-4 w-4" />
                <span>Cross-Border B2B Export &amp; Import Desk</span>
              </div>
              <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                International Business Opportunities
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#CBD5E1]">
                Connect with verified exporters and overseas buyers across India, UAE, Saudi Arabia,
                Europe, and Southeast Asia. Filter shipments by Incoterms (FOB, CIF, EXW, CFR, DDP),
                HS Codes, MOQ, and multi-currency quotations (USD, EUR, AED, GBP, INR).
              </p>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              {(['FOB', 'CIF', 'EXW', 'CFR', 'DDP'] as const).map((term) => (
                <Link
                  key={term}
                  to={`/marketplace?tradeTerms=${term}`}
                  className="rounded-md border border-white/20 bg-white/5 px-3 py-2 font-mono text-xs font-semibold text-white transition-colors hover:border-[#60A5FA] hover:bg-[#1E4FD6] whitespace-nowrap"
                >
                  {term} Lots
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {exportReadyProducts.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-6">
            <div className="flex items-center gap-2 text-xs text-[#CBD5E1]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#93C5FD]" />
              <span>
                IEC-ready suppliers, HS Code classification, and multi-currency RFQs with zero platform fees during launch.
              </span>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/marketplace?exporterOnly=true"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
              >
                <span>Explore Export Directory</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <a
                href={externalAuctionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/25 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/10 whitespace-nowrap"
              >
                <span>Official E-Auctions Portal</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#93C5FD]" />
              </a>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* 9. Verified Industrial Suppliers Directory */}
      <section className="border-b border-[#E2E8F0] bg-white py-14 lg:py-16">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          {displayedSellers.length > 0 && (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-[#1E4FD6]">
                    GST &amp; KYC Screened Network
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F233C] sm:text-3xl">
                    Verified Industrial Suppliers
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

              <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {displayedSellers.map((seller) => (
                  <article
                    key={seller.id}
                    className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#2563EB]/45 hover:bg-white hover:shadow-[0_12px_26px_-12px_rgba(15,35,60,0.12)]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#1E4FD6]">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>Verified Business</span>
                        </span>
                        <span className="font-mono text-[11px] text-[#64748B]">
                          Est. {seller.yearEstablished}
                        </span>
                      </div>

                      <h3 className="mt-2.5 font-display text-base font-bold text-[#0F233C] line-clamp-2">
                        {seller.companyName}
                      </h3>
                      <p className="mt-1 text-xs text-[#64748B]">
                        {seller.city}, {seller.state} · {seller.gstin}
                      </p>
                      <p className="mt-2 text-xs font-medium text-[#334155] line-clamp-2">
                        {seller.businessType}
                      </p>

                      {seller.categoriesHandled.length > 0 && (
                        <p className="mt-3 border-t border-[#E2E8F0] pt-2.5 text-xs text-[#64748B] line-clamp-2">
                          {seller.categoriesHandled.slice(0, 3).join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#E2E8F0] pt-3">
                      <span className="font-mono text-xs font-semibold text-[#0F233C] tabular-nums">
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
            </div>
          )}

          {/* Official E-Auctions Partner Notice */}
          <div className="mt-12 flex flex-col justify-between gap-5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#1E4FD6]">
                Separate Regulated Auction Portal
              </p>
              <h3 className="mt-1 font-display text-lg font-bold text-[#0F233C]">
                Looking for Official Corporate &amp; Bank E-Auctions?
              </h3>
              <p className="mt-1.5 text-sm text-[#64748B]">
                While GLOBAL E-MARKETPLACE provides 100% free direct B2B product discovery, enquiries,
                and RFQs, audited Forward, Reverse, and SARFAESI e-auctions operate separately on our
                official auction platform.
              </p>
            </div>
            <a
              href={externalAuctionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-[#0F233C] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6] whitespace-nowrap"
            >
              <span>Visit Official E-Auctions (globaleauctions.in)</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </ScrollReveal>
      </section>

      {/* 10. How GLOBAL E-MARKETPLACE Works */}
      <section className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-14 lg:py-16">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#1E4FD6]">
                Simple OLX-Speed Posting · Enterprise B2B Sourcing
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F233C] sm:text-3xl">
                How GLOBAL E-MARKETPLACE Works
              </h2>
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
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#2563EB] hover:text-[#1E4FD6] whitespace-nowrap"
              >
                <span>Post Free Product</span>
              </Link>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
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
                className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,35,60,0.03)]"
              >
                <div>
                  <span className="font-mono text-xs font-bold tracking-wider text-[#1E4FD6]">
                    STEP {item.step}
                  </span>
                  <h3 className="mt-2 font-display text-base font-bold text-[#0F233C]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#64748B]">{item.desc}</p>
                </div>
                <div className="mt-4 border-t border-[#E2E8F0] pt-3 text-[11px] font-semibold text-[#0F233C]">
                  100% Free Launch · Direct B2B Dealings
                </div>
              </article>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* 11. Interactive Buyer Enquiry Desk & Corporate Registered Office */}
      <section className="bg-[#F4F6F9] py-14 lg:py-16">
        <ScrollReveal className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* Buyer Sourcing Enquiry Form (Real Backend Integration) */}
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,35,60,0.04)] sm:p-8 lg:col-span-7">
              <p className="text-xs font-semibold tracking-wide text-[#1E4FD6]">
                Buyer Enquiry Desk
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F233C]">
                Submit an Industrial Material or Machinery Requirement
              </h2>
              <p className="mt-2 text-sm text-[#64748B]">
                Tell us what machinery, metal scrap, electrical hardware, or export cargo your
                company needs. Verified suppliers and our trade desk respond directly.
              </p>

              {enqSuccessCode && (
                <div
                  role="status"
                  className="mt-5 flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div>
                    <p className="font-bold">Buyer Requirement Submitted ({enqSuccessCode})</p>
                    <p className="mt-0.5 text-emerald-800">
                      Your sourcing enquiry has been logged with Global E-Marketplace Desk. Verified
                      sellers and our team will contact you shortly.
                    </p>
                  </div>
                </div>
              )}

              {enqError && (
                <div
                  role="alert"
                  className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
                >
                  {enqError}
                </div>
              )}

              <form onSubmit={handleBuyerEnquirySubmit} className="mt-6 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F233C]">
                      Contact Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={enqName}
                      onChange={(e) => setEnqName(e.target.value)}
                      placeholder="e.g. Rajesh Sharma"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F233C]">
                      Company Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={enqCompany}
                      onChange={(e) => setEnqCompany(e.target.value)}
                      placeholder="e.g. Bharat Precision Works Pvt. Ltd."
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F233C]">
                      Phone / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      value={enqPhone}
                      onChange={(e) => setEnqPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F233C]">
                      Business Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={enqEmail}
                      onChange={(e) => setEnqEmail(e.target.value)}
                      placeholder="procurement@company.in"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F233C]">
                    Required Product / Material Category *
                  </label>
                  <input
                    type="text"
                    required
                    value={enqMaterial}
                    onChange={(e) => setEnqMaterial(e.target.value)}
                    placeholder="e.g. 25 MT CRCA Steel Scrap Bundles or Mazak CNC Turning Center"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F233C]">
                    Quantity, Specifications &amp; Delivery Location *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={enqMessage}
                    onChange={(e) => setEnqMessage(e.target.value)}
                    placeholder="Specify required tonnage/units, technical specs, Incoterms (if export), target city/port, and timeline..."
                    className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2.5 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-[#64748B]">
                    Direct B2B sourcing · Zero platform brokerage during launch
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

            {/* Registered Corporate Office & Official Contact Card */}
            <div className="space-y-6 lg:col-span-5">
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,35,60,0.04)]">
                <p className="text-xs font-semibold tracking-wide text-[#1E4FD6]">
                  Global E-Auction Pvt. Ltd.
                </p>
                <h3 className="mt-1 font-display text-xl font-bold text-[#0F233C]">
                  Powering Domestic &amp; Cross-Border Industrial Trade
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#64748B]">
                  Headquartered in New Delhi with operational sourcing across major Indian
                  industrial clusters and international trade corridors.
                </p>

                <div className="mt-4 border-t border-[#E2E8F0] pt-4">
                  <p className="text-xs font-semibold text-[#0F233C]">Registered Office</p>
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

                <div className="mt-5 flex flex-wrap gap-2.5">
                  <Link
                    to="/contact"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F233C] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6]"
                  >
                    <span>Contact Desk</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    to="/about"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#2563EB] hover:text-[#1E4FD6]"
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
