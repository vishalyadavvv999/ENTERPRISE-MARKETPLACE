import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Gavel,
  History,
  MapPin,
  Scale,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { useAuth } from '../../context/AuthContext';
import { openOrDownloadMedia } from '../../services/mediaResolver';
import { AssetVisual } from '../../components/common/AssetVisual';
import { ResolvedImg } from '../../components/common/ResolvedImg';
import { CountdownTimer } from '../../components/common/CountdownTimer';
import { DemoBanner } from '../../components/common/DemoBanner';
import { AdminContactCard } from '../../components/common/AdminContactCard';
import { BidHistoryChart } from '../../components/product/BidHistoryChart';
import { BidHistoryModal } from '../../components/product/BidHistoryModal';
import {
  downloadTextFile,
  formatDateTime,
  formatINR,
  generateAuctionCatalogueText,
} from '../../utils/formatters';
import { isStaffRole, ROLE_LABELS } from '../../utils/rbac';

export const ProductDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const {
    auctions,
    auctionsLoading,
    auctionsError,
    retryMarketplaceLoad,
    siteConfig,
    monetizationSettings,
    isWatched,
    toggleWatchlist,
    isCompared,
    toggleCompare,
    isRegisteredForAuction,
    registerForAuction,
    placeBid,
  } = useMarketplace();

  const externalAuctionUrl = siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in';
  const financialDisabled =
    monetizationSettings.freeLaunchPhase ||
    !monetizationSettings.financialModulesEnabled ||
    !siteConfig.financialModulesEnabled;

  const lot = auctions.find((a) => a.id === id || a.auctionCode === id);

  const [selectedGalleryIdx, setSelectedGalleryIdx] = useState(0);
  const [bidAmountInput, setBidAmountInput] = useState<string>('');
  const [submittingAction, setSubmittingAction] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [activeInfoTab, setActiveInfoTab] = useState<'specs' | 'history' | 'terms'>('specs');
  const [historyModalOpen, setHistoryModalOpen] = useState(false);

  if (!lot && auctionsLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="aspect-[16/10] animate-pulse rounded-xl border border-[#E2E8F0] bg-white lg:col-span-7" />
          <div className="h-96 animate-pulse rounded-xl border border-[#E2E8F0] bg-white lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (!lot && auctionsError) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-20 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-amber-600" />
        <h1 className="mt-3 font-display text-2xl font-bold text-[#0F233C]">
          Unable to Load Official Auction Lot
        </h1>
        <p className="mt-2 text-sm text-[#64748B]">{auctionsError}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void retryMarketplaceLoad()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1E4FD6] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1941B3]"
          >
            <span>Retry</span>
          </button>
          <Link
            to="/auctions"
            className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-medium text-[#0F233C]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Official E-Auctions</span>
          </Link>
        </div>
      </div>
    );
  }

  if (!lot) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#0F233C]">
          Official Auction Lot Not Found
        </h1>
        <p className="mt-2 text-sm text-[#64748B]">
          The requested auction lot may have been removed or closed.
        </p>
        <Link
          to="/auctions"
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#0F233C] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162E4D]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Official E-Auctions</span>
        </Link>
      </div>
    );
  }

  const watched = isWatched(lot.id);
  const compared = isCompared(lot.id);
  const registered = isRegisteredForAuction(lot.id);
  const nextMinBid = lot.currentBid + lot.minIncrement;
  const effectiveBidInput = bidAmountInput || String(nextMinBid);

  const images =
    lot.gallery && lot.gallery.length > 0 ? lot.gallery : lot.imageUrl ? [lot.imageUrl] : [];

  const handleRegisterEmd = async () => {
    if (financialDisabled) return;
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `/auction/${lot.id}` } });
      return;
    }
    setSubmittingAction(true);
    const res = await registerForAuction(lot.id);
    setSubmittingAction(false);
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
  };

  const handlePlaceBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (financialDisabled) return;
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `/auction/${lot.id}` } });
      return;
    }
    const numeric = Number(effectiveBidInput);
    if (Number.isNaN(numeric) || numeric <= 0) {
      setFeedback({ type: 'error', text: 'Enter a valid numeric bid amount in INR.' });
      return;
    }
    setSubmittingAction(true);
    const res = await placeBid(lot.id, numeric);
    setSubmittingAction(false);
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) {
      setBidAmountInput(String(numeric + lot.minIncrement));
    }
  };

  const handleDownloadSummary = () => {
    const content = generateAuctionCatalogueText(lot);
    downloadTextFile(`${lot.auctionCode}-summary.txt`, content);
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] py-8">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <Link to="/auctions" className="hover:text-[#1E4FD6]">
              Official E-Auctions
            </Link>
            <span>/</span>
            <Link
              to={`/marketplace?category=${lot.categorySlug}`}
              className="hover:text-[#1E4FD6]"
            >
              {lot.categoryName}
            </Link>
            <span>/</span>
            <span className="font-mono font-semibold text-[#0F172A]">
              {lot.auctionCode}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lot.catalogueFileUrl && (
              <button
                type="button"
                onClick={() =>
                  void openOrDownloadMedia(
                    lot.catalogueFileUrl || '',
                    lot.catalogueFileName || `${lot.auctionCode}-catalogue`
                  ).catch((err) => {
                    setFeedback({
                      type: 'error',
                      text: (err as { message?: string }).message || 'Unable to open catalogue file.',
                    });
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Original Catalogue ({lot.catalogueFileName || 'File'})</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadSummary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Lot Spec Sheet</span>
            </button>
            <Link
              to={`/logistics-inspection?auctionCode=${encodeURIComponent(lot.auctionCode)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
            >
              <span>Request Inspection / Logistics</span>
            </Link>
          </div>
        </div>

        <DemoBanner className="mb-6" />

        {lot.sourceListingId && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E4FD6]/25 bg-white px-4 py-3 text-xs text-[#0F233C] shadow-2xs">
            <div className="flex items-center gap-2">
              <ExternalLink className="h-4 w-4 shrink-0 text-[#1E4FD6]" />
              <span>
                Sourced from Verified Marketplace Product{' '}
                <strong className="font-mono text-[#1E4FD6]">
                  {lot.sourceListingCode || lot.sourceListingId}
                </strong>{' '}
                under Global E-Auction Bridge.
              </span>
            </div>
            <Link
              to={`/listing/${lot.sourceListingId}`}
              className="font-semibold text-[#1E4FD6] hover:underline"
            >
              View Original Marketplace Listing →
            </Link>
          </div>
        )}

        {/* Main 2-Column PDP Layout */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Column */}
          <div className="space-y-8 lg:col-span-7">
            <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-2xs">
              <div className="flex items-center justify-between bg-[#0F233C] px-5 py-2.5 text-white">
                <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold">
                  <Gavel className="h-3.5 w-3.5 text-[#F29D38]" />
                  <span>{lot.auctionCode}</span>
                  {lot.lotNumber && <span>· Lot {lot.lotNumber}</span>}
                </span>
                <span className="rounded bg-[#F29D38]/20 px-2 py-0.5 text-[11px] font-bold uppercase text-[#F29D38]">
                  {lot.auctionFormat}
                </span>
              </div>

              <div className="aspect-[16/10] w-full bg-[#F4F6F9]">
                <AssetVisual
                  imageUrl={images[selectedGalleryIdx]}
                  title={lot.title}
                  motif={lot.visualMotif}
                  auctionCode={lot.auctionCode}
                  hsnCode={lot.hsnCode}
                  className="h-full w-full"
                />
              </div>

              {images.length > 1 && (
                <div className="flex gap-3 border-t border-[#E2E8F0] bg-[#F4F6F9] p-3">
                  {images.map((img, idx) => (
                    <button
                      key={img}
                      type="button"
                      onClick={() => setSelectedGalleryIdx(idx)}
                      className={`h-16 w-24 overflow-hidden rounded-lg border-2 transition-colors ${
                        idx === selectedGalleryIdx
                          ? 'border-[#1E4FD6]'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <ResolvedImg
                        src={img}
                        alt={`${lot.title} view ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Material &amp; Asset Description
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#64748B]">
                {lot.description}
              </p>

              <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[#E2E8F0] pt-5 sm:grid-cols-2">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1E4FD6]" />
                  <div>
                    <p className="text-xs font-bold text-[#0F172A]">
                      Plant / Yard Location
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B]">{lot.location}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#F29D38]" />
                  <div>
                    <p className="text-xs font-bold text-[#0F172A]">
                      Inspection Schedule
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {lot.inspectionDetails}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {(lot.catalogueFileUrl || (lot.supportingDocuments && lot.supportingDocuments.length > 0)) && (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0F172A]">
                      Official Auction Documents &amp; STC
                    </h2>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      Download verified auction catalogues, Special Terms &amp; Conditions (STC), and inspection reports.
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {lot.catalogueFileUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        void openOrDownloadMedia(
                          lot.catalogueFileUrl || '',
                          lot.catalogueFileName || `${lot.auctionCode}-catalogue`
                        ).catch((err) => {
                          setFeedback({
                            type: 'error',
                            text:
                              (err as { message?: string }).message ||
                              'Unable to open official catalogue.',
                          });
                        })
                      }
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#1E4FD6]/30 bg-[#1E4FD6]/5 px-3.5 py-2.5 text-left text-xs font-semibold text-[#0F233C] transition-colors hover:bg-[#1E4FD6]/10"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <FileText className="h-4 w-4 shrink-0 text-[#1E4FD6]" />
                        <span className="truncate">
                          {lot.catalogueFileName || 'Official Auction Catalogue'}
                        </span>
                      </span>
                      <Download className="h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                    </button>
                  )}
                  {lot.supportingDocuments?.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() =>
                        void openOrDownloadMedia(doc.url, doc.name).catch((err) => {
                          setFeedback({
                            type: 'error',
                            text:
                              (err as { message?: string }).message ||
                              'Unable to open supporting document.',
                          });
                        })
                      }
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2.5 text-left text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#1E4FD6] hover:bg-white"
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{doc.name}</span>
                        <span className="block text-[10px] font-medium uppercase text-[#64748B]">
                          {doc.docType.replace(/_/g, ' ')}
                        </span>
                      </span>
                      <Download className="h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <BidHistoryChart lot={lot} />

            {/* Tabbed Specs, Bid History, Terms */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white">
              <div className="flex border-b border-[#E2E8F0] px-6 overflow-x-auto">
                {[
                  { id: 'specs', label: 'Technical Specifications' },
                  { id: 'history', label: `Bid History (${lot.bidHistory.length})` },
                  { id: 'terms', label: 'EMD & STC Terms' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveInfoTab(tab.id as typeof activeInfoTab)}
                    className={`border-b-2 px-4 py-4 text-sm font-semibold transition-colors whitespace-nowrap ${
                      activeInfoTab === tab.id
                        ? 'border-[#1E4FD6] text-[#0F172A]'
                        : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="p-6">
                {activeInfoTab === 'specs' && (
                  <dl className="divide-y divide-[#E2E8F0]">
                    {lot.lotNumber && (
                      <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-3">
                        <dt className="text-xs font-medium text-[#64748B]">Lot Number</dt>
                        <dd className="font-mono text-sm font-semibold text-[#0F172A] sm:col-span-2">
                          {lot.lotNumber}
                        </dd>
                      </div>
                    )}
                    {lot.specifications.map((spec) => (
                      <div
                        key={spec.label}
                        className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-3"
                      >
                        <dt className="text-xs font-medium text-[#64748B]">
                          {spec.label}
                        </dt>
                        <dd className="text-sm font-semibold text-[#0F172A] sm:col-span-2">
                          {spec.value}
                        </dd>
                      </div>
                    ))}
                    <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-3">
                      <dt className="text-xs font-medium text-[#64748B]">HSN Code</dt>
                      <dd className="font-mono text-sm font-semibold text-[#0F172A] sm:col-span-2">
                        {lot.hsnCode}
                      </dd>
                    </div>
                  </dl>
                )}

                {activeInfoTab === 'history' && (
                  <div>
                    {lot.bidHistory.length === 0 ? (
                      <p className="py-6 text-center text-sm text-[#64748B]">
                        No bids recorded yet for this official auction lot.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                              <th className="pb-2 font-semibold">Bidder Code</th>
                              <th className="pb-2 font-semibold">Company</th>
                              <th className="pb-2 font-semibold">Timestamp</th>
                              <th className="pb-2 text-right font-semibold">Bid Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]">
                            {lot.bidHistory.map((b, i) => (
                              <tr key={b.id} className={i === 0 ? 'bg-[#1E4FD6]/5' : ''}>
                                <td className="py-3 font-mono text-xs font-semibold text-[#0F172A]">
                                  {b.bidderCode}
                                  {i === 0 && (
                                    <span className="ml-2 font-sans text-[11px] font-bold text-[#1E4FD6]">
                                      H1
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 text-xs text-[#64748B]">
                                  {b.bidderCompany}
                                </td>
                                <td className="py-3 font-mono text-xs text-[#64748B] tabular-nums">
                                  {formatDateTime(b.timestamp)}
                                </td>
                                <td className="py-3 text-right font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                                  {formatINR(b.amount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {activeInfoTab === 'terms' && (
                  <ol className="list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-[#64748B]">
                    {lot.terms.map((term, idx) => (
                      <li key={idx}>{term}</li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-6 lg:col-span-5">
            <div className="space-y-6 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs font-bold text-[#1E4FD6]">
                    {lot.auctionCode} · {lot.categoryName}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleCompare(lot.id)}
                      aria-pressed={compared}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        compared
                          ? 'border-[#1E4FD6] bg-[#1E4FD6]/10 text-[#1E4FD6]'
                          : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F4F6F9]'
                      }`}
                    >
                      {compared ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Scale className="h-3.5 w-3.5" />
                      )}
                      <span>{compared ? 'Comparing' : 'Compare'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleWatchlist(lot.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        watched
                          ? 'border-[#1E4FD6] bg-[#1E4FD6]/10 text-[#1E4FD6]'
                          : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F4F6F9]'
                      }`}
                    >
                      <Bookmark className={`h-3.5 w-3.5 ${watched ? 'fill-current' : ''}`} />
                      <span>{watched ? 'Watched' : 'Watchlist'}</span>
                    </button>
                  </div>
                </div>

                <h1 className="mt-2.5 font-display text-xl font-bold leading-snug text-[#0F172A] sm:text-2xl">
                  {lot.title}
                </h1>

                <div className="mt-3 flex items-center gap-2 text-xs text-[#64748B]">
                  <Building2 className="h-4 w-4 shrink-0 text-[#1E4FD6]" />
                  <span className="font-semibold text-[#0F172A]">{lot.sellerName}</span>
                  {lot.sellerVerified && (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Official Mandate</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[#0F233C]/15 bg-[#0F233C] p-4 text-white">
                <CountdownTimer
                  targetDate={lot.status === 'upcoming' ? lot.startDate : lot.closingDate}
                  status={lot.status}
                  variant="detailed"
                  surface="dark"
                  label={lot.status === 'upcoming' ? 'Bidding Opens In' : 'Time Remaining'}
                />
                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-xs">
                  <div>
                    <span className="text-[#9FB0C4]">Start Date</span>
                    <p className="mt-0.5 font-mono font-semibold text-white tabular-nums">
                      {formatDateTime(lot.startDate)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#9FB0C4]">Closing Date</span>
                    <p className="mt-0.5 font-mono font-semibold text-[#F29D38] tabular-nums">
                      {formatDateTime(lot.closingDate)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-y border-[#E2E8F0] py-4">
                <div>
                  <p className="text-xs text-[#64748B]">Starting Reserve Price</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-[#0F172A] tabular-nums">
                    {lot.startingPrice > 0 ? formatINR(lot.startingPrice) : 'Per Catalogue'}
                  </p>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-[#64748B]">Current Highest Bid</p>
                    <button
                      type="button"
                      onClick={() => setHistoryModalOpen(true)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2 py-0.5 text-[11px] font-semibold text-[#1E4FD6] transition-colors hover:border-[#1E4FD6] hover:bg-[#1E4FD6]/10 whitespace-nowrap"
                    >
                      <History className="h-3 w-3" />
                      <span>View History</span>
                    </button>
                  </div>
                  <p className="mt-0.5 font-mono text-xl font-bold text-[#0F172A] tabular-nums">
                    {lot.currentBid > 0 ? formatINR(lot.currentBid) : 'Open Reserve'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Minimum Increment</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                    {formatINR(lot.minIncrement)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Pre-Bid EMD</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#1E4FD6] tabular-nums">
                    {formatINR(lot.preBidEmd)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-xs">
                <div className="rounded-lg bg-[#F4F6F9] p-2.5">
                  <span className="text-[#64748B]">Quantity</span>
                  <p className="mt-0.5 font-mono font-semibold text-[#0F172A] tabular-nums">
                    {lot.quantity} {lot.unit}
                  </p>
                </div>
                <div className="rounded-lg bg-[#F4F6F9] p-2.5">
                  <span className="text-[#64748B]">GST</span>
                  <p className="mt-0.5 font-mono font-semibold text-[#0F172A] tabular-nums">
                    {lot.gstPercent}%
                  </p>
                </div>
                <div className="rounded-lg bg-[#F4F6F9] p-2.5">
                  <span className="text-[#64748B]">TCS</span>
                  <p className="mt-0.5 font-mono font-semibold text-[#0F172A] tabular-nums">
                    {lot.tcsPercent}%
                  </p>
                </div>
                <div className="rounded-lg bg-[#F4F6F9] p-2.5">
                  <span className="text-[#64748B]">HSN</span>
                  <p className="mt-0.5 truncate font-mono font-semibold text-[#0F172A]">
                    {lot.hsnCode}
                  </p>
                </div>
              </div>

              {feedback && (
                <div
                  className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                    feedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              <div className="space-y-3">
                {user && isStaffRole(user.role) ? (
                  <div className="rounded-lg border border-[#1E4FD6]/25 bg-[#F4F6F9] p-4 text-xs text-[#0F233C]">
                    <p className="font-bold">
                      Staff / Admin Auction View ({ROLE_LABELS[user.role]})
                    </p>
                    <p className="mt-1 text-[#64748B]">
                      Administrative and staff accounts oversee auction schedules, catalogues, and
                      EMD governance, and cannot register for EMD or place bids.
                    </p>
                    <Link
                      to="/dashboard/admin?tab=products"
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0F233C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
                    >
                      Manage Lot in Admin Console →
                    </Link>
                  </div>
                ) : financialDisabled ? (
                  <div className="rounded-lg border border-[#1E4FD6]/25 bg-[#F8FAFC] p-4 text-xs text-[#0F233C]">
                    <p className="font-bold text-[#0F233C]">
                      In-App EMD &amp; Payment Modules Disabled (Free Launch Phase)
                    </p>
                    <p className="mt-1.5 leading-relaxed text-[#64748B]">
                      Online Pre-Bid EMD payment ({formatINR(lot.preBidEmd)}) and live bidding
                      checkout remain disabled inside GLOBAL E-MARKETPLACE during launch. Complete
                      official auction registration and bidding directly on the official portal or
                      coordinate via the desk below.
                    </p>
                    <div className="mt-3.5 flex flex-wrap gap-2">
                      <a
                        href={externalAuctionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3]"
                      >
                        <span>Participate on globaleauctions.in</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        disabled
                        title="In-app EMD payment disabled during Free Launch phase"
                        className="inline-flex h-9 cursor-not-allowed items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#E2E8F0]/60 px-3 text-xs font-semibold text-[#64748B]"
                      >
                        <span>In-App EMD Checkout Disabled</span>
                      </button>
                    </div>
                  </div>
                ) : user?.role === 'seller' ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                    <p className="font-bold">Seller-Only Account Notice</p>
                    <p className="mt-1">
                      Official E-Auction registration and bidding require a verified Buyer or Buyer +
                      Seller account.
                    </p>
                    <Link
                      to="/dashboard/seller"
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0F233C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
                    >
                      Return to Seller Console →
                    </Link>
                  </div>
                ) : (
                  <>
                    {!registered ? (
                      <button
                        type="button"
                        onClick={handleRegisterEmd}
                        disabled={lot.status === 'completed' || submittingAction}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1941B3] disabled:cursor-not-allowed disabled:bg-slate-300"
                      >
                        <FileText className="h-4 w-4" />
                        <span>
                          Register for Official Auction (EMD {formatINR(lot.preBidEmd)})
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                          <span>Auction Registration Logged</span>
                        </span>
                        <span className="font-mono text-[11px]">{user?.companyName}</span>
                      </div>
                    )}

                    {lot.status === 'live' && (
                      <form onSubmit={handlePlaceBid} className="space-y-2.5 pt-1">
                        <label
                          htmlFor="bid-input"
                          className="block text-xs font-semibold text-[#0F172A]"
                        >
                          Enter Bid Amount (Min {formatINR(nextMinBid)})
                        </label>
                        <div className="flex gap-2">
                          <input
                            id="bid-input"
                            type="number"
                            min={nextMinBid}
                            step={lot.minIncrement}
                            value={effectiveBidInput}
                            onChange={(e) => setBidAmountInput(e.target.value)}
                            className="h-11 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-sm font-semibold text-[#0F172A] tabular-nums focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={submittingAction}
                            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0F233C] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1E4FD6] whitespace-nowrap"
                          >
                            <Gavel className="h-4 w-4 text-[#F29D38]" />
                            <span>Submit Bid</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Module 1: Dynamic Admin Contact Information on Auction Detail Page */}
            <AdminContactCard
              variant="compact"
              sourcePage={`Auction Detail (${lot.auctionCode})`}
              defaultMaterial={lot.title}
              auctionCode={lot.auctionCode}
              heading="Official Auction & EMD Desk"
            />
          </div>
        </div>
      </div>

      <BidHistoryModal
        lot={lot}
        isOpen={historyModalOpen}
        onClose={() => setHistoryModalOpen(false)}
      />
    </div>
  );
};
