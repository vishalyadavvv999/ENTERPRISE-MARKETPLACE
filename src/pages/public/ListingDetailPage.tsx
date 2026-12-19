import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Flag,
  Globe,
  Heart,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Scale,
  Send,
  Share2,
  ShieldCheck,
  Truck,
  X,
  ZoomIn,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { useAuth } from '../../context/AuthContext';
import { listingService } from '../../services/listingService';
import { openOrDownloadMedia } from '../../services/mediaResolver';
import { AssetVisual } from '../../components/common/AssetVisual';
import { ResolvedImg } from '../../components/common/ResolvedImg';
import {
  AdminContactCard,
  buildTelHref,
  buildWhatsAppHref,
} from '../../components/common/AdminContactCard';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { ScrollReveal } from '../../components/common/MotionPrimitives';
import { MarketplaceListing } from '../../types';
import { formatDateTime, formatMoney } from '../../utils/formatters';
import { isStaffRole, ROLE_LABELS } from '../../utils/rbac';
import { SITE_NAME, useJsonLd, usePageSeo } from '../../utils/seo';
import { isExportListing } from '../../utils/tradeUtils';

const ENTERPRISE_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const ListingDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  const {
    listings,
    listingsLoading,
    listingsError,
    retryMarketplaceLoad,
    isWatched,
    toggleWatchlist,
    isCompared,
    toggleCompare,
    sendInquiry,
    requestQuotation,
    reportListing,
    trackRecentlyViewed,
    recentlyViewedIds,
    siteConfig,
  } = useMarketplace();

  const cached = listings.find((l) => l.id === id || l.listingCode === id);
  const [listing, setListing] = useState<MarketplaceListing | undefined>(cached);
  const [fetchLoading, setFetchLoading] = useState(!cached);
  const [fetchError, setFetchError] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [inlineZoomActive, setInlineZoomActive] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [actionTab, setActionTab] = useState<'inquiry' | 'quotation'>('inquiry');
  const [copiedNotice, setCopiedNotice] = useState('');

  // Direct Buyer-to-Seller Inquiry Form
  const [buyerName, setBuyerName] = useState(user?.name || '');
  const [buyerCompany, setBuyerCompany] = useState(user?.companyName || '');
  const [buyerPhone, setBuyerPhone] = useState(user?.phone || '');
  const [buyerEmail, setBuyerEmail] = useState(user?.email || '');
  const [quantityRequired, setQuantityRequired] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentOk, setSentOk] = useState(false);
  const [quoteSentCode, setQuoteSentCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Fraud / Spam Reporting Modal
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Fake / Fraudulent Listing');
  const [reportDetails, setReportDetails] = useState('');
  const [reportName, setReportName] = useState(user?.name || '');
  const [reportEmail, setReportEmail] = useState(user?.email || '');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);

  const location = useLocation();

  useEffect(() => {
    setSelectedIdx(0);
    setInlineZoomActive(false);
    setLightboxOpen(false);
  }, [id]);

  useEffect(() => {
    if (cached && !listing) {
      setListing(cached);
    }
  }, [cached, listing]);

  const loadListingDetail = React.useCallback(async () => {
    if (!id) return;
    setFetchError('');
    if (!cached) setFetchLoading(true);
    try {
      const fresh = await listingService.getById(id, true);
      setListing(fresh);
      trackRecentlyViewed(fresh.id);
    } catch (err) {
      if (cached) {
        setListing(cached);
      } else {
        setFetchError(
          (err as { message?: string }).message ||
            'Unable to load product listing details right now.'
        );
      }
    } finally {
      setFetchLoading(false);
    }
  }, [id, cached, trackRecentlyViewed]);

  useEffect(() => {
    if (!id) return;
    trackRecentlyViewed(id);
    void loadListingDetail();
  }, [id, loadListingDetail, trackRecentlyViewed]);

  useEffect(() => {
    if (location.hash === '#inquiry') {
      const el = document.getElementById('inquiry');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [location.hash, listing?.id]);

  const validImages = listing ? listing.images.filter(Boolean) : [];
  const listingCurrency = listing?.currency || 'INR';

  usePageSeo(
    listing
      ? {
          title: `${listing.title} | ${SITE_NAME}`,
          description:
            listing.description?.trim().slice(0, 155) ||
            `${listing.title} (${listing.categoryName}) listed by ${listing.sellerCompany} on ${SITE_NAME}.`,
          canonicalPath: `/listing/${listing.id}`,
          ogType: 'product',
        }
      : null
  );

  const productJsonLd = useMemo(() => {
    if (!listing) return null;
    const origin =
      typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    const pageUrl = origin ? `${origin}/listing/${listing.id}` : undefined;
    const availability =
      listing.status === 'active'
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock';
    const offer: Record<string, unknown> = {
      '@type': 'Offer',
      url: pageUrl,
      priceCurrency: listing.currency || 'INR',
      availability,
      seller: {
        '@type': 'Organization',
        name: listing.sellerCompany,
      },
    };
    if (typeof listing.price === 'number' && listing.price > 0) {
      offer.price = listing.price;
    }

    return {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: listing.title,
      description: listing.description || undefined,
      sku: listing.sku || listing.listingCode || undefined,
      category: listing.categoryName || undefined,
      brand: listing.manufacturer
        ? {
            '@type': 'Brand',
            name: listing.manufacturer,
          }
        : undefined,
      offers: offer,
    };
  }, [listing]);

  useJsonLd('listing-product', productJsonLd);

  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
      } else if (e.key === 'ArrowRight' && validImages.length > 1) {
        setSelectedIdx((prev) => (prev + 1) % validImages.length);
      } else if (e.key === 'ArrowLeft' && validImages.length > 1) {
        setSelectedIdx((prev) => (prev - 1 + validImages.length) % validImages.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxOpen, validImages.length]);

  if (!listing && (fetchLoading || listingsLoading)) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="aspect-[16/10] w-full animate-pulse rounded-md border border-[#E2E8F0] bg-white" />
            <div className="h-48 w-full animate-pulse rounded-md border border-[#E2E8F0] bg-white" />
          </div>
          <div className="h-96 animate-pulse rounded-md border border-[#E2E8F0] bg-white lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (!listing && (fetchError || listingsError)) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-20 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" />
        <h1 className="mt-3 font-display text-2xl font-bold text-[#0F233C]">
          Unable to Load Product Listing
        </h1>
        <p className="mt-2 text-sm text-[#64748B]">{fetchError || listingsError}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              void retryMarketplaceLoad();
              void loadListingDetail();
            }}
            className="inline-flex items-center gap-2 rounded-md bg-[#1E4FD6] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1941B3]"
          >
            <span>Retry</span>
          </button>
          <Link
            to="/marketplace"
            className="inline-flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-medium text-[#0F233C]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Marketplace</span>
          </Link>
        </div>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#0F233C]">
          Product Listing Not Found
        </h1>
        <p className="mt-2 text-sm text-[#64748B]">
          This listing may have been marked sold or removed by the seller.
        </p>
        <Link
          to="/marketplace"
          className="mt-6 inline-flex items-center gap-2 rounded-md bg-[#0F233C] px-5 py-2.5 text-sm font-medium text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Marketplace</span>
        </Link>
      </div>
    );
  }

  const watched = isWatched(listing.id);
  const compared = isCompared(listing.id);
  const activeImage = validImages[selectedIdx];

  const handleSellerInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!buyerName.trim() || !buyerPhone.trim() || !buyerEmail.trim() || !message.trim()) {
      setErrorMsg('Please fill your name, phone, email, and message.');
      return;
    }

    setSending(true);
    try {
      await sendInquiry({
        listingId: listing.id,
        buyerName: buyerName.trim(),
        buyerCompany: buyerCompany.trim() || 'Direct Industrial Buyer',
        buyerPhone: buyerPhone.trim(),
        buyerEmail: buyerEmail.trim(),
        quantityRequired: quantityRequired.trim() || undefined,
        offerPrice: offerPrice ? Number(offerPrice) : undefined,
        message: message.trim(),
      });
      setSentOk(true);
      setMessage('');
    } catch (err) {
      setErrorMsg((err as { message?: string }).message || 'Unable to send inquiry.');
    } finally {
      setSending(false);
    }
  };

  const handleRequestQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!user) {
      setErrorMsg('Please sign in to submit a formal B2B quotation request.');
      return;
    }
    setSending(true);
    try {
      const created = await requestQuotation({
        listingId: listing.id,
        quantity: quantityRequired.trim() || `${listing.quantity} ${listing.unit}`,
        requestedPrice: offerPrice ? Number(offerPrice) : undefined,
        buyerNotes: message.trim(),
      });
      setQuoteSentCode(created.quoteCode);
      setMessage('');
    } catch (err) {
      setErrorMsg((err as { message?: string }).message || 'Unable to create quotation request.');
    } finally {
      setSending(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: listing.title, url: shareUrl });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedNotice('Listing link copied to clipboard.');
      setTimeout(() => setCopiedNotice(''), 2500);
    } catch {
      setCopiedNotice('Share URL ready in your browser bar.');
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportError('');
    if (!reportName.trim() || reportName.trim().length < 2) {
      setReportError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reportEmail.trim())) {
      setReportError('Please enter a valid email address.');
      return;
    }
    setReportSubmitting(true);
    try {
      await reportListing(listing.id, {
        reason: reportReason,
        details: reportDetails.trim(),
        reporterName: reportName.trim(),
        reporterEmail: reportEmail.trim(),
      });
      setReportSubmitted(true);
      setReportDetails('');
    } catch (err) {
      setReportError((err as { message?: string }).message || 'Unable to submit listing report.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const maskedPhone = listing.sellerPhone
    ? `${listing.sellerPhone.slice(0, 3)}••••${listing.sellerPhone.slice(-3)}`
    : 'Hidden by seller privacy';

  const scrollToEnquiry = (tab: 'inquiry' | 'quotation') => {
    setActionTab(tab);
    setErrorMsg('');
    document.getElementById('inquiry')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] pb-24 pt-7 lg:pb-12">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb & Status Header */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
            <Link to="/" className="hover:text-[#1E4FD6]">
              Home
            </Link>
            <span>/</span>
            <Link to="/marketplace" className="hover:text-[#1E4FD6]">
              Product Catalogue
            </Link>
            <span>/</span>
            <Link
              to={`/marketplace?category=${listing.categorySlug}`}
              className="hover:text-[#1E4FD6]"
            >
              {listing.categoryName}
            </Link>
            <span>/</span>
            <span className="font-mono font-semibold text-[#0F233C]">
              {listing.listingCode}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">{listing.views} views</span>
            </span>
            <span className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
              Direct B2B Inquiry
            </span>
          </div>
        </div>

        {(listing.moderationStatus === 'pending' || listing.moderationStatus === 'rejected') && (
          <div
            className={`mb-5 flex flex-wrap items-start justify-between gap-3 rounded-md border px-4 py-3 text-xs ${
              listing.moderationStatus === 'rejected'
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">
                  {listing.moderationStatus === 'rejected'
                    ? 'Listing Rejected by Admin Moderation'
                    : 'Pending Admin Approval — Visible Only to You & Admin'}
                </p>
                {listing.moderationNote && (
                  <p className="mt-0.5">Moderation Note: {listing.moderationNote}</p>
                )}
              </div>
            </div>
            <Link
              to="/dashboard/seller?tab=my_listings"
              className="font-semibold underline hover:opacity-80"
            >
              Manage in Seller Dashboard →
            </Link>
          </div>
        )}

        {listing.linkedAuctionId && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#2563EB]/30 bg-[#0F233C] px-4 py-3 text-xs text-white">
            <div className="flex items-center gap-2.5">
              <Globe className="h-4 w-4 shrink-0 text-[#93C5FD]" />
              <div>
                <p className="font-bold">
                  Also Listed in Official E-Auction Catalogue ({listing.linkedAuctionCode || 'Official Lot'})
                </p>
                <p className="text-[11px] text-[#B8C4D4]">
                  Official EMD-backed auctions are conducted separately on globaleauctions.in.
                </p>
              </div>
            </div>
            <a
              href={siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1E4FD6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1941B3]"
            >
              <span>Visit Official Auctions →</span>
            </a>
          </div>
        )}

        {/* Two-Column Enterprise Product Detail Grid */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left Column: Image Gallery + Lightbox, Structured Specs & Seller Company Profile */}
          <div className="space-y-6 lg:col-span-7">
            <div className="overflow-hidden rounded-md border border-[#E2E8F0] bg-white">
              <div
                onMouseMove={(e) => {
                  if (!inlineZoomActive) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                  const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                  setZoomOrigin({ x, y });
                }}
                onMouseLeave={() => {
                  if (inlineZoomActive) setZoomOrigin({ x: 50, y: 50 });
                }}
                onClick={() => {
                  if (activeImage) setInlineZoomActive((prev) => !prev);
                }}
                className={`group relative aspect-[16/10] w-full overflow-hidden bg-[#F4F6F9] ${
                  activeImage
                    ? inlineZoomActive
                      ? 'cursor-zoom-out'
                      : 'cursor-zoom-in'
                    : ''
                }`}
              >
                <div
                  className="h-full w-full transition-transform duration-150 ease-out"
                  style={
                    inlineZoomActive && activeImage
                      ? {
                          transform: 'scale(2)',
                          transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                        }
                      : undefined
                  }
                >
                  <AssetVisual
                    imageUrl={activeImage}
                    title={listing.title}
                    motif={listing.visualMotif}
                    auctionCode={listing.listingCode}
                    hsnCode={listing.hsnCode}
                    priority={selectedIdx === 0}
                    className="h-full w-full"
                  />
                </div>

                {activeImage && (
                  <div className="absolute bottom-3 right-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInlineZoomActive((prev) => !prev);
                      }}
                      aria-pressed={inlineZoomActive}
                      aria-label={inlineZoomActive ? 'Reset image zoom' : 'Toggle 2x inline zoom'}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                        inlineZoomActive
                          ? 'border-[#60A5FA] bg-[#1E4FD6] text-white'
                          : 'border-white/25 bg-[#0F233C]/85 text-white hover:bg-[#0F233C]'
                      }`}
                    >
                      <ZoomIn className="h-3.5 w-3.5 text-[#93C5FD]" />
                      <span>{inlineZoomActive ? 'Exit 2x Zoom' : '2x Hover Zoom'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLightboxOpen(true);
                      }}
                      aria-label="Open full screen photo gallery"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/25 bg-[#0F233C]/85 px-3 text-xs font-semibold text-white transition-colors hover:bg-[#0F233C]"
                    >
                      <span>Fullscreen</span>
                    </button>
                  </div>
                )}

                {validImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedIdx(
                          (prev) => (prev - 1 + validImages.length) % validImages.length
                        );
                      }}
                      aria-label="Previous image"
                      className="absolute left-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md border border-white/25 bg-[#0F233C]/75 text-white transition-colors hover:bg-[#0F233C]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedIdx((prev) => (prev + 1) % validImages.length);
                      }}
                      aria-label="Next image"
                      className="absolute right-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md border border-white/25 bg-[#0F233C]/75 text-white transition-colors hover:bg-[#0F233C]"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <span className="absolute bottom-3 left-3 rounded bg-[#0F233C]/80 px-2.5 py-1 font-mono text-[11px] font-semibold text-white tabular-nums">
                      {selectedIdx + 1} / {validImages.length}
                    </span>
                  </>
                )}
              </div>

              {validImages.length > 1 && (
                <div className="flex flex-wrap gap-2.5 border-t border-[#E2E8F0] bg-[#F4F6F9] p-3">
                  {validImages.map((img, idx) => (
                    <button
                      key={`${img}-${idx}`}
                      type="button"
                      onClick={() => setSelectedIdx(idx)}
                      className={`h-16 w-24 overflow-hidden rounded-md border-2 transition-all ${
                        idx === selectedIdx
                          ? 'border-[#1E4FD6] shadow-xs'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <ResolvedImg
                        src={img}
                        alt={`${listing.title} photo ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Structured Product Overview & Technical Specification Table */}
            <div className="rounded-md border border-[#E2E8F0] bg-white p-6">
              <h2 className="font-display text-lg font-bold text-[#0F233C]">
                Product Overview &amp; Technical Specifications
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#64748B]">
                {listing.description}
              </p>

              <div className="mt-6 overflow-hidden rounded-md border border-[#E2E8F0]">
                <dl className="divide-y divide-[#E2E8F0]">
                  <div className="grid grid-cols-1 gap-1 bg-[#F4F6F9]/60 px-4 py-3 text-xs sm:grid-cols-3 sm:gap-4">
                    <dt className="font-medium text-[#64748B]">Condition</dt>
                    <dd className="font-semibold text-[#0F233C] sm:col-span-2">
                      {listing.condition}
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1 px-4 py-3 text-xs sm:grid-cols-3 sm:gap-4">
                    <dt className="font-medium text-[#64748B]">Available Quantity &amp; MOQ</dt>
                    <dd className="font-mono font-semibold text-[#0F233C] tabular-nums sm:col-span-2">
                      {listing.quantity} {listing.unit}
                      {listing.moq && listing.moq >= 1 ? ` · Min Order Qty: ${listing.moq} ${listing.unit}` : ''}
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1 bg-[#F4F6F9]/60 px-4 py-3 text-xs sm:grid-cols-3 sm:gap-4">
                    <dt className="font-medium text-[#64748B]">Category &amp; Classification</dt>
                    <dd className="font-semibold text-[#0F172A] sm:col-span-2">
                      {listing.categoryName}
                      {listing.subcategory ? ` · ${listing.subcategory}` : ''}
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1 px-4 py-3 text-xs sm:grid-cols-3 sm:gap-4">
                    <dt className="font-medium text-[#64748B]">HS / HSN &amp; Tax Details</dt>
                    <dd className="font-mono font-semibold text-[#0F172A] sm:col-span-2">
                      {listing.hsCode || listing.hsnCode || 'Standard'} ·{' '}
                      {listing.gstApplicable === false
                        ? 'Exempt / Export Zero-Rated'
                        : 'GST / Commercial Invoice Applicable'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1 bg-[#F4F6F9]/60 px-4 py-3 text-xs sm:grid-cols-3 sm:gap-4">
                    <dt className="font-medium text-[#64748B]">Delivery Details &amp; Trade Terms</dt>
                    <dd className="font-semibold text-[#0F172A] sm:col-span-2">
                      {listing.deliveryLeadTime || 'As agreed with seller'} · {listing.tradeTerms || 'Local'} · {listing.currency || 'INR'}
                    </dd>
                  </div>
                  {listing.materialType && (
                    <div className="grid grid-cols-1 gap-1 px-4 py-3 text-xs sm:grid-cols-3 sm:gap-4">
                      <dt className="font-medium text-[#64748B]">Material Grade</dt>
                      <dd className="font-semibold text-[#0F172A] sm:col-span-2">
                        {listing.materialType}
                      </dd>
                    </div>
                  )}
                  {(listing.manufacturer || listing.supplierType) && (
                    <div className="grid grid-cols-1 gap-1 px-4 py-3 text-xs sm:grid-cols-3 sm:gap-4">
                      <dt className="font-medium text-[#64748B]">Manufacturer &amp; Supplier Type</dt>
                      <dd className="font-semibold text-[#0F172A] sm:col-span-2">
                        {[listing.manufacturer, listing.supplierType].filter(Boolean).join(' · ')}
                      </dd>
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-1 bg-[#F4F6F9]/60 px-4 py-3 text-xs sm:grid-cols-3 sm:gap-4">
                    <dt className="font-medium text-[#64748B]">Location &amp; Origin</dt>
                    <dd className="font-semibold text-[#0F172A] sm:col-span-2">
                      {listing.location || `${listing.city}, ${listing.state}`}
                      {listing.country ? ` · ${listing.country}` : ''}
                      {listing.countryOfOrigin && listing.countryOfOrigin !== listing.country
                        ? ` (Origin: ${listing.countryOfOrigin})`
                        : ''}
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1 px-4 py-3 text-xs sm:grid-cols-3 sm:gap-4">
                    <dt className="font-medium text-[#64748B]">Posted On</dt>
                    <dd className="font-mono text-[#64748B] tabular-nums sm:col-span-2">
                      {formatDateTime(listing.createdAt)}
                    </dd>
                  </div>
                  {listing.specifications.map((spec, idx) => (
                    <div
                      key={`${spec.label}-${idx}`}
                      className={`grid grid-cols-1 gap-1 px-4 py-3 text-xs sm:grid-cols-3 sm:gap-4 ${
                        idx % 2 === 0 ? '' : 'bg-[#F4F6F9]/60'
                      }`}
                    >
                      <dt className="font-medium text-[#64748B]">{spec.label}</dt>
                      <dd className="font-semibold text-[#0F233C] sm:col-span-2">{spec.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              {listing.documents && listing.documents.length > 0 && (
                <div className="mt-5 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0F233C]">
                    Product Catalogues, PDFs &amp; Technical Datasheets
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {listing.documents.map((doc, idx) => (
                      <button
                        key={`${doc.url}-${idx}`}
                        type="button"
                        onClick={() =>
                          void openOrDownloadMedia(doc.url, doc.name).catch((err) => {
                            setErrorMsg(
                              (err as { message?: string }).message ||
                                'Unable to open technical document.'
                            );
                          })
                        }
                        className="flex items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-left text-xs font-medium text-[#0F233C] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                          <span className="truncate">{doc.name}</span>
                        </span>
                        <Download className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Dedicated Seller Company Credibility & Support Card */}
            <div className="rounded-md border border-[#E2E8F0] bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#1E4FD6]">
                    Supplier Business Profile
                  </p>
                  <h2 className="mt-1 flex items-center gap-2 font-display text-lg font-bold text-[#0F233C]">
                    <Building2 className="h-5 w-5 text-[#1E4FD6]" />
                    <span>{listing.sellerCompany}</span>
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Primary Contact: {listing.sellerName} · {listing.sellerCity}
                    {listing.country && listing.country.toLowerCase() !== 'india'
                      ? `, ${listing.country}`
                      : ''}
                  </p>
                </div>

                <Link
                  to={`/seller/${listing.sellerId}`}
                  className="inline-flex h-9 items-center rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#1E4FD6] hover:bg-white hover:text-[#1E4FD6] whitespace-nowrap"
                >
                  View Seller Storefront →
                </Link>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-4 text-xs sm:grid-cols-3">
                <div className="rounded-md border border-[#E2E8F0] bg-[#F4F6F9]/70 px-3.5 py-2.5">
                  <p className="text-[11px] text-[#64748B]">Verification Status</p>
                  <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-[#0F233C]">
                    {listing.sellerVerified ? (
                      <>
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        <span className="text-emerald-700">Verified Seller Business</span>
                      </>
                    ) : (
                      <span>Registered Seller Account</span>
                    )}
                  </p>
                </div>

                <div className="rounded-md border border-[#E2E8F0] bg-[#F4F6F9]/70 px-3.5 py-2.5">
                  <p className="text-[11px] text-[#64748B]">GST / Tax Status</p>
                  <p className="mt-0.5 font-mono font-semibold text-[#0F233C]">
                    {listing.gstNumber
                      ? `GSTIN: ${listing.gstNumber}`
                      : listing.gstApplicable === false
                      ? 'Non-GST / Exempt Lot'
                      : 'GST Invoice Available'}
                  </p>
                </div>

                <div className="rounded-md border border-[#E2E8F0] bg-[#F4F6F9]/70 px-3.5 py-2.5">
                  <p className="text-[11px] text-[#64748B]">Country &amp; Trade Terms</p>
                  <p className="mt-0.5 font-semibold text-[#0F233C]">
                    {listing.country || 'India'} · {listing.tradeTerms || 'Local'} (
                    {isExportListing(listing) ? 'Export-Ready' : 'Domestic'})
                  </p>
                </div>
              </div>
            </div>

            <AdminContactCard
              variant="compact"
              sourcePage={`Product Detail (${listing.listingCode})`}
              defaultMaterial={listing.title}
              listingCode={listing.listingCode}
              heading="Need Managed Logistics or Inspection Help?"
            />
          </div>

          {/* Right Column: Sticky Pricing, Wishlist/Compare & Enquiry/Quotation Panel */}
          <div className="space-y-6 lg:col-span-5 lg:sticky lg:top-[122px]">
            <div className="rounded-md border border-[#E2E8F0] bg-white p-6 shadow-xs lg:max-h-[calc(100vh-140px)] lg:overflow-y-auto no-scrollbar">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#1E4FD6]">
                  {listing.listingCode} · {listing.categoryName}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleWatchlist(listing.id)}
                    aria-pressed={watched}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      watched
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-[#E2E8F0] text-[#64748B] hover:border-[#1E4FD6] hover:text-[#0F172A]'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${watched ? 'fill-current' : ''}`} />
                    <span>{watched ? 'Wishlisted' : 'Wishlist'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCompare(listing.id)}
                    aria-pressed={compared}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      compared
                        ? 'border-[#1E4FD6] bg-[#1E4FD6]/10 text-[#1E4FD6]'
                        : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F4F6F9]'
                    }`}
                  >
                    {compared ? <Check className="h-3.5 w-3.5" /> : <Scale className="h-3.5 w-3.5" />}
                    <span>{compared ? 'Comparing' : 'Compare'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-semibold text-[#64748B] hover:bg-[#F4F6F9]"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportError('');
                      setReportSubmitted(false);
                      setReportOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-semibold text-[#64748B] hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                    title="Report suspicious or inaccurate listing"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span className="sr-only sm:not-sr-only">Report</span>
                  </button>
                </div>
              </div>

              {copiedNotice && (
                <p className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                  {copiedNotice}
                </p>
              )}

              <h1 className="mt-3 font-display text-xl font-extrabold leading-snug text-[#0F233C] sm:text-2xl">
                {listing.title}
              </h1>

              {/* Price & Direct Trade Actions Box */}
              <div className="mt-4 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] p-4">
                <p className="text-xs font-medium text-[#64748B]">
                  Indicative Price {listing.price > 0 ? `(${listing.priceUnit})` : ''}
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                  <span className="font-mono text-2xl font-extrabold text-[#0F233C] tabular-nums">
                    {listing.price > 0
                      ? formatMoney(listing.price, listing.currency || 'INR')
                      : 'Price on Request'}
                  </span>
                  <span className="text-xs font-semibold text-[#1E4FD6]">
                    {listing.price <= 0
                      ? 'Request Direct Quote'
                      : listing.negotiable
                      ? 'Negotiable'
                      : 'Fixed Rate'}
                  </span>
                  {listing.tradeTerms && listing.tradeTerms !== 'Local' && (
                    <span className="rounded bg-[#0F233C] px-2 py-0.5 text-[11px] font-semibold text-white">
                      {listing.tradeTerms}
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#1E4FD6]" />
                    <span>
                      {listing.location}
                      {listing.country ? ` (${listing.country})` : ''}
                    </span>
                  </span>
                  <span>
                    Available:{' '}
                    <strong className="font-mono text-[#0F233C] tabular-nums">
                      {listing.quantity} {listing.unit}
                    </strong>
                    {listing.moq && listing.moq >= 1 ? ` · MOQ ${listing.moq} ${listing.unit}` : ''}
                  </span>
                  {listing.deliveryLeadTime && (
                    <span>
                      Delivery: <strong className="text-[#0F233C]">{listing.deliveryLeadTime}</strong>
                    </span>
                  )}
                </div>

                {/* Primary Direct B2B Actions */}
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => scrollToEnquiry('inquiry')}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-[#1E4FD6] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Send Direct Enquiry</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToEnquiry('quotation')}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#1E4FD6] bg-white px-3 text-xs font-semibold text-[#1E4FD6] transition-colors hover:bg-[#1E4FD6]/5 whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Request Quotation</span>
                  </button>
                </div>
              </div>

              {/* Direct Seller Contact Strip */}
              <div className="mt-5 border-t border-[#E2E8F0] pt-4">
                {user ? (
                  (listing.sellerPhone && listing.showPhonePublicly !== false) ||
                  (listing.sellerEmail && listing.showEmailPublicly !== false) ? (
                    <div className="flex flex-wrap gap-2">
                      {listing.sellerPhone && listing.showPhonePublicly !== false && (
                        <a
                          href={buildTelHref(listing.sellerPhone)}
                          className="inline-flex h-9 flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-md bg-[#0F233C] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6]"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>Call ({listing.sellerPhone})</span>
                        </a>
                      )}
                      {listing.sellerPhone &&
                        listing.showPhonePublicly !== false &&
                        listing.allowWhatsappContact !== false && (
                          <a
                            href={buildWhatsAppHref(
                              listing.sellerPhone,
                              `Hello ${listing.sellerCompany}, I am interested in ${listing.title} (${listing.listingCode}) on GLOBAL E-MARKETPLACE.`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-9 flex-1 min-w-[130px] items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                      {listing.sellerEmail && listing.showEmailPublicly !== false && (
                        <a
                          href={`mailto:${listing.sellerEmail}?subject=${encodeURIComponent(
                            `Inquiry for ${listing.listingCode}: ${listing.title}`
                          )}`}
                          className="inline-flex h-9 flex-1 min-w-[120px] items-center justify-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1E4FD6] hover:bg-white hover:text-[#1E4FD6]"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          <span>Email</span>
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2.5 text-xs text-[#64748B]">
                      Hidden by seller privacy — use the Direct Inquiry or Request Quote form below.
                    </div>
                  )
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[#64748B]">
                      <Lock className="h-3.5 w-3.5 text-[#1E4FD6]" />
                      {listing.showPhonePublicly === false && listing.showEmailPublicly === false
                        ? 'Private seller contact — use Direct Inquiry below'
                        : maskedPhone}
                    </span>
                    {!(listing.showPhonePublicly === false && listing.showEmailPublicly === false) && (
                      <Link
                        to="/login"
                        className="font-semibold text-[#1E4FD6] hover:underline whitespace-nowrap"
                      >
                        Sign in to reveal →
                      </Link>
                    )}
                  </div>
                )}
              </div>

              {/* Send Direct Inquiry, Formal Quotation, or Buy Now / Negotiate / Bulk Order */}
              <div id="inquiry" className="mt-5 border-t border-[#E2E8F0] pt-5 scroll-mt-24">
                {user && isStaffRole(user.role) ? (
                  <div className="rounded-md border border-[#1E4FD6]/25 bg-[#F4F6F9] p-4 text-xs text-[#0F233C]">
                    <p className="font-bold text-[#0F233C]">
                      Staff / Admin Moderation View ({ROLE_LABELS[user.role]})
                    </p>
                    <p className="mt-1 text-[#64748B]">
                      Administrative and staff profiles do not place buyer inquiries, RFQs, or orders. Use the Admin Operations Console to review or moderate this listing.
                    </p>
                    <Link
                      to="/dashboard/admin?tab=marketplace_ads"
                      className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#0F233C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
                    >
                      Open in Admin Moderation →
                    </Link>
                  </div>
                ) : user?.role === 'seller' ? (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                    <p className="font-bold">Seller-Only Account Restriction</p>
                    <p className="mt-1">
                      Seller-only accounts cannot submit buyer inquiries, quotations, or purchase orders. Please sign in with a Buyer or Buyer + Seller account to procure this item.
                    </p>
                    <Link
                      to="/dashboard/seller"
                      className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#0F233C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
                    >
                      Return to Seller Console →
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="flex rounded-md border border-[#E2E8F0] bg-[#F4F6F9] p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActionTab('inquiry');
                          setErrorMsg('');
                        }}
                        className={`flex-1 rounded py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          actionTab === 'inquiry'
                            ? 'bg-white text-[#0F233C] shadow-2xs'
                            : 'text-[#64748B] hover:text-[#0F172A]'
                        }`}
                      >
                        Direct Enquiry
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActionTab('quotation');
                          setErrorMsg('');
                        }}
                        className={`flex-1 rounded py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          actionTab === 'quotation'
                            ? 'bg-white text-[#0F233C] shadow-2xs'
                            : 'text-[#64748B] hover:text-[#0F172A]'
                        }`}
                      >
                        Request Quotation
                      </button>
                    </div>

                    {actionTab === 'inquiry' ? (
                      sentOk ? (
                        <div className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                          <div className="flex items-center gap-2 font-semibold">
                            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                            <span>Inquiry Delivered to {listing.sellerCompany}</span>
                          </div>
                          <p className="mt-1">
                            Track seller replies inside your Buyer Dashboard under &ldquo;Sent Inquiries&rdquo;.
                          </p>
                          <button
                            type="button"
                            onClick={() => setSentOk(false)}
                            className="mt-2 font-semibold underline"
                          >
                            Send follow-up message
                          </button>
                        </div>
                      ) : (
                        <form onSubmit={handleSellerInquiry} className="mt-3 space-y-2.5">
                          {errorMsg && (
                            <p className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                              {errorMsg}
                            </p>
                          )}
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <input
                              type="text"
                              required
                              value={buyerName}
                              onChange={(e) => setBuyerName(e.target.value)}
                              placeholder="Your Name *"
                              className="h-9 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                            />
                            <input
                              type="text"
                              value={buyerCompany}
                              onChange={(e) => setBuyerCompany(e.target.value)}
                              placeholder="Company Name"
                              className="h-9 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                            />
                            <input
                              type="tel"
                              required
                              value={buyerPhone}
                              onChange={(e) => setBuyerPhone(e.target.value)}
                              placeholder="Phone Number *"
                              className="h-9 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                            />
                            <input
                              type="email"
                              required
                              value={buyerEmail}
                              onChange={(e) => setBuyerEmail(e.target.value)}
                              placeholder="Email *"
                              className="h-9 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                            />
                            <input
                              type="text"
                              value={quantityRequired}
                              onChange={(e) => setQuantityRequired(e.target.value)}
                              placeholder={`Quantity (e.g. ${listing.quantity} ${listing.unit})`}
                              className="h-9 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                            />
                            <input
                              type="number"
                              value={offerPrice}
                              onChange={(e) => setOfferPrice(e.target.value)}
                              placeholder={`Offer Price (${listingCurrency} optional)`}
                              className="h-9 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                            />
                          </div>
                          <textarea
                            rows={3}
                            required
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="Ask about inspection, GST billing, delivery terms, or negotiate pricing..."
                            className="w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] p-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={sending}
                            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] disabled:opacity-60"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>{sending ? 'Sending...' : 'Send Direct Seller Inquiry (Free)'}</span>
                          </button>
                        </form>
                      )
                    ) : quoteSentCode ? (
                      <div className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                        <div className="flex items-center gap-2 font-semibold">
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                          <span>Quotation Request Issued · {quoteSentCode}</span>
                        </div>
                        <p className="mt-1">
                          Track seller unit pricing, GST breakups, and validity terms in your Buyer Dashboard.
                        </p>
                        <button
                          type="button"
                          onClick={() => setQuoteSentCode('')}
                          className="mt-2 font-semibold underline"
                        >
                          Request another quote
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleRequestQuotation} className="mt-3 space-y-2.5">
                        {errorMsg && (
                          <p className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                            {errorMsg}
                          </p>
                        )}
                        {!user && (
                          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                            <Link to="/login" className="font-semibold underline">
                              Sign in
                            </Link>{' '}
                            to submit a formal tracked B2B quotation request.
                          </p>
                        )}
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            required
                            value={quantityRequired}
                            onChange={(e) => setQuantityRequired(e.target.value)}
                            placeholder={`Required Qty (e.g. ${listing.quantity} ${listing.unit})`}
                            className="h-9 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                          />
                          <input
                            type="number"
                            value={offerPrice}
                            onChange={(e) => setOfferPrice(e.target.value)}
                            placeholder={`Target Rate (${listingCurrency} optional)`}
                            className="h-9 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <textarea
                          rows={3}
                          value={message}
                          onChange={(e) => setMessage(e.target.value)}
                          placeholder="Specify delivery city, GST invoicing preference, inspection needs, or payment terms..."
                          className="w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] p-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={sending || !user}
                          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#0F233C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6] disabled:opacity-50"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>{sending ? 'Submitting...' : 'Submit Formal Quotation Request'}</span>
                        </button>
                      </form>
                    )}
                  </>
                )}

                <div className="mt-4 border-t border-[#E2E8F0] pt-3">
                  <Link
                    to={`/logistics-inspection?listingCode=${encodeURIComponent(listing.listingCode)}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4FD6] hover:underline"
                  >
                    <Truck className="h-3.5 w-3.5" />
                    <span>Request Material Inspection or Transport for {listing.listingCode} →</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Related Industrial Products */}
        {(() => {
          const activeOthers = listings.filter(
            (item) =>
              item.id !== listing.id &&
              !item.isDeleted &&
              item.status === 'active' &&
              (item.moderationStatus || 'approved') === 'approved'
          );
          const sameCategory = activeOthers.filter(
            (item) => item.categorySlug === listing.categorySlug
          );
          const sameType = activeOthers.filter(
            (item) =>
              item.categorySlug !== listing.categorySlug &&
              item.listingType === listing.listingType
          );
          const similarItems = [...sameCategory, ...sameType].slice(0, 4);
          if (similarItems.length === 0) return null;
          return (
            <ScrollReveal className="mt-12 border-t border-[#E2E8F0] pt-10">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#0F233C]">
                    Related Industrial Products
                  </h2>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Similar {listing.categoryName.toLowerCase()} and {listing.listingType} stock from verified sellers.
                  </p>
                </div>
                <Link
                  to={`/marketplace?category=${encodeURIComponent(listing.categorySlug)}`}
                  className="text-xs font-semibold text-[#1E4FD6] hover:underline"
                >
                  View All {listing.categoryName} →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {similarItems.map((item) => (
                  <ListingCard key={item.id} listing={item} />
                ))}
              </div>
            </ScrollReveal>
          );
        })()}

        {/* Recently Viewed Products */}
        {(() => {
          const recentItems = recentlyViewedIds
            .filter((rid) => rid !== listing.id)
            .map((rid) =>
              listings.find(
                (item) =>
                  item.id === rid &&
                  !item.isDeleted &&
                  item.status === 'active' &&
                  (item.moderationStatus || 'approved') === 'approved'
              )
            )
            .filter((item): item is MarketplaceListing => Boolean(item))
            .slice(0, 4);

          if (recentItems.length === 0) return null;
          return (
            <ScrollReveal className="mt-10 border-t border-[#E2E8F0] pt-10">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#0F233C]">
                    Recently Viewed Products
                  </h2>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Quickly revisit industrial assets you inspected during this session.
                  </p>
                </div>
                <Link
                  to="/marketplace"
                  className="text-xs font-semibold text-[#1E4FD6] hover:underline"
                >
                  Browse Full Catalogue →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {recentItems.map((item) => (
                  <ListingCard key={`recent-${item.id}`} listing={item} />
                ))}
              </div>
            </ScrollReveal>
          );
        })()}
      </div>

      {/* Mobile Sticky Bottom Enquiry Action Bar (< lg) */}
      {!isStaffRole(user?.role) && user?.role !== 'seller' && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#E2E8F0] bg-white px-4 py-2.5 shadow-[0_-6px_20px_rgba(16,36,58,0.08)] lg:hidden">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-sm font-extrabold text-[#0F233C] tabular-nums truncate">
                {listing.price > 0
                  ? formatMoney(listing.price, listing.currency || 'INR')
                  : 'Price on Request'}
              </p>
              <p className="truncate text-[11px] text-[#64748B]">
                {listing.quantity} {listing.unit} · {listing.city}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => scrollToEnquiry('quotation')}
                className="inline-flex h-10 items-center rounded-md border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F233C]"
              >
                Request Quote
              </button>
              <button
                type="button"
                onClick={() => scrollToEnquiry('inquiry')}
                className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#1E4FD6] px-4 text-xs font-semibold text-white"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send Enquiry</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Zoom Lightbox Modal */}
      <AnimatePresence>
        {lightboxOpen && activeImage && (
          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0 }}
            animate={prefersReducedMotion ? undefined : { opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2, ease: ENTERPRISE_EASE }}
            className="fixed inset-0 z-50 flex flex-col justify-between bg-[#0B192B]/95 p-4 text-white"
            role="dialog"
            aria-modal="true"
            aria-label={`${listing.title} photo gallery`}
          >
            <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono text-xs text-[#93C5FD]">{listing.listingCode}</p>
                <p className="truncate text-sm font-semibold text-white">{listing.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close photo lightbox"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/25 bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative mx-auto flex w-full max-w-5xl flex-1 items-center justify-center py-4">
              <ResolvedImg
                src={activeImage}
                alt={`${listing.title} enlarged view ${selectedIdx + 1}`}
                className="max-h-[75vh] w-auto max-w-full rounded object-contain"
              />
              {validImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIdx((prev) => (prev - 1 + validImages.length) % validImages.length)
                    }
                    aria-label="Previous enlarged photo"
                    className="absolute left-2 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md border border-white/25 bg-[#0F233C]/80 text-white hover:bg-[#0F233C]"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIdx((prev) => (prev + 1) % validImages.length)}
                    aria-label="Next enlarged photo"
                    className="absolute right-2 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md border border-white/25 bg-[#0F233C]/80 text-white hover:bg-[#0F233C]"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            {validImages.length > 1 && (
              <div className="mx-auto flex max-w-4xl items-center justify-center gap-2 overflow-x-auto pb-1">
                {validImages.map((img, idx) => (
                  <button
                    key={`lb-${img}-${idx}`}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`h-14 w-20 shrink-0 overflow-hidden rounded border-2 ${
                      idx === selectedIdx
                        ? 'border-[#60A5FA]'
                        : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  >
                    <ResolvedImg
                      src={img}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {reportOpen && (
          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0 }}
            animate={prefersReducedMotion ? undefined : { opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18, ease: ENTERPRISE_EASE }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F233C]/60 p-4"
          >
            <motion.div
              initial={prefersReducedMotion ? undefined : { opacity: 0, y: 10 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8 }}
              transition={{ duration: 0.2, ease: ENTERPRISE_EASE }}
              className="w-full max-w-md rounded-md border border-[#E2E8F0] bg-white p-6 shadow-xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                <div>
                  <span className="font-mono text-[11px] font-bold text-[#1E4FD6]">
                    Moderation Alert · {listing.listingCode}
                  </span>
                  <h3 className="font-display text-lg font-bold text-[#0F233C]">
                    Report Suspicious or Inaccurate Ad
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="rounded-md p-1 text-[#64748B] hover:bg-[#F4F6F9]"
                  aria-label="Close report modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {reportSubmitted ? (
                <div className="mt-4 space-y-3 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <span>Report Submitted to Moderation Queue</span>
                  </div>
                  <p>
                    Our compliance and moderation desk will review {listing.listingCode} and take
                    action if policy violations are confirmed.
                  </p>
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="rounded-md bg-[#0F233C] px-4 py-2 font-semibold text-white hover:bg-[#1E4FD6]"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <form onSubmit={handleReportSubmit} className="mt-4 space-y-3">
                  {reportError && (
                    <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {reportError}
                    </p>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Issue Category *
                    </label>
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                    >
                      <option value="Fake / Fraudulent Listing">Fake / Fraudulent Listing</option>
                      <option value="Incorrect Price or Quantity">Incorrect Price or Quantity</option>
                      <option value="Already Sold / Unavailable">Already Sold / Unavailable</option>
                      <option value="Spam / Prohibited Material">Spam / Prohibited Material</option>
                      <option value="Misleading Photos">Misleading Photos</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A]">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={reportName}
                        onChange={(e) => setReportName(e.target.value)}
                        className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A]">
                        Your Email *
                      </label>
                      <input
                        type="email"
                        required
                        value={reportEmail}
                        onChange={(e) => setReportEmail(e.target.value)}
                        className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Additional Details
                    </label>
                    <textarea
                      rows={3}
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      placeholder="Share why this ad appears suspicious, inaccurate, or outdated..."
                      className="mt-1 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] p-2.5 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setReportOpen(false)}
                      className="rounded-md border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#64748B]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={reportSubmitting}
                      className="rounded-md bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {reportSubmitting ? 'Submitting...' : 'Submit Report'}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
