import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Gavel,
  Lock,
  Radio,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { OFFICIAL_AUCTION_SERVICES } from '../../data/categories';
import { AuctionCard } from '../../components/marketplace/AuctionCard';
import { AdminContactCard } from '../../components/common/AdminContactCard';
import { BrandLogo } from '../../components/common/BrandLogo';
import { formatDateShort, formatINR, generateAuctionCatalogueText, downloadTextFile } from '../../utils/formatters';

const AUCTION_FORMATS_MATRIX = [
  {
    code: 'FA',
    name: 'English Forward Auction',
    purpose: 'Asset Disposal & Price Maximization',
    mechanism: 'Bidders compete upward above reserve with anti-sniping auto-extension.',
    bestFor: 'Metal scrap, CNC machinery, factory surplus, and annual disposal contracts',
  },
  {
    code: 'RA',
    name: 'Reverse Auction',
    purpose: 'Cost-Competitive E-Procurement',
    mechanism: 'Pre-qualified vendors bid downward against ceiling target price.',
    bestFor: 'Raw materials, MRO spares, foundry inputs, and freight procurement',
  },
  {
    code: 'RANK',
    name: 'Dynamic Rank Auction',
    purpose: 'Live Standing Visibility',
    mechanism: 'Displays live H1/H2/H3 or L1/L2/L3 standing without exposing bidder identities.',
    bestFor: 'High-value salvage lots, multi-bidder rate contracts, and plant equipment',
  },
  {
    code: 'TENDER',
    name: 'Sealed E-Tender',
    purpose: 'Two-Envelope Technical + Commercial Bid',
    mechanism: 'Encrypted technical evaluation followed by commercial price opening.',
    bestFor: 'Turnkey dismantling, PSU scrap contracts, and EPC service mandates',
  },
  {
    code: 'SARFAESI',
    name: 'E-Property & Bank Auction',
    purpose: 'Statutory Recovery & Collateral Sale',
    mechanism: 'Compliance-logged bidding for banks, ARCs, and Insolvency Professionals.',
    bestFor: 'MIDC/GIDC industrial plots, factory sheds, and composite plant assets',
  },
];

const FUTURE_AUCTION_ROADMAP = [
  {
    step: '01',
    title: 'Forward Auctions',
    summary:
      'Upward competitive bidding for industrial assets, machinery, surplus inventory, and corporate disposals with reserve-price governance.',
  },
  {
    step: '02',
    title: 'Reverse Auctions',
    summary:
      'Downward price discovery enabling verified buyers and procurement teams to source bulk goods and industrial supplies competitively.',
  },
  {
    step: '03',
    title: 'Scrap Auctions',
    summary:
      'Structured disposal events for ferrous, non-ferrous, electronic, plastic, and factory arising scrap lots with lifting schedules.',
  },
  {
    step: '04',
    title: 'Industrial Surplus Auctions',
    summary:
      'Dedicated liquidation catalogues for idle plant assets, excess raw materials, MRO spares, and discontinued stock across sectors.',
  },
  {
    step: '05',
    title: 'Tendering and other auction formats',
    summary:
      'Sealed e-tenders, two-envelope technical and commercial evaluations, rank auctions, and specialized corporate or statutory formats.',
  },
];

export const AuctionsHubPage: React.FC = () => {
  const location = useLocation();
  const { auctions, siteConfig, monetizationSettings } = useMarketplace();
  const externalAuctionUrl = siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in';

  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace('#', '');
    const target = document.getElementById(id);
    if (target) {
      window.requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [location.hash]);
  const financialDisabled =
    monetizationSettings.freeLaunchPhase ||
    !monetizationSettings.financialModulesEnabled ||
    !siteConfig.financialModulesEnabled;

  const [filterStatus, setFilterStatus] = useState<
    'all' | 'upcoming' | 'live' | 'closing_soon' | 'completed'
  >('all');

  const publicAuctions = useMemo(
    () => auctions.filter((a) => a.status !== 'pending_approval'),
    [auctions]
  );

  const liveCount = useMemo(
    () => publicAuctions.filter((a) => a.status === 'live').length,
    [publicAuctions]
  );
  const upcomingCount = useMemo(
    () => publicAuctions.filter((a) => a.status === 'upcoming').length,
    [publicAuctions]
  );

  const visibleAuctions = useMemo(
    () =>
      publicAuctions.filter((a) => {
        if (filterStatus === 'closing_soon') {
          const msLeft = new Date(a.closingDate).getTime() - Date.now();
          return (
            (a.status === 'live' || a.status === 'upcoming') &&
            msLeft > 0 &&
            msLeft <= 72 * 3600 * 1000
          );
        }
        if (filterStatus !== 'all' && a.status !== filterStatus) return false;
        return true;
      }),
    [publicAuctions, filterStatus]
  );

  const catalogueLinkedLots = useMemo(
    () => publicAuctions.filter((a) => Boolean(a.catalogueFileUrl)),
    [publicAuctions]
  );

  const uniqueCatalogueDocs = useMemo(
    () =>
      Array.from(
        new Map<
          string,
          { url: string; name: string; auctionCode: string; sellerName: string; closingDate: string }
        >(
          catalogueLinkedLots.map((l) => [
            l.catalogueFileUrl!,
            {
              url: l.catalogueFileUrl!,
              name: l.catalogueFileName || `${l.auctionCode}-Catalogue`,
              auctionCode: l.auctionCode,
              sellerName: l.sellerName,
              closingDate: l.closingDate,
            },
          ])
        ).values()
      ),
    [catalogueLinkedLots]
  );

  return (
    <div className="min-h-screen bg-[#F6F8FB] pb-16 pt-8">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        {/* Official Navy Auction Hero with Corporate Visual & Brand Lockup */}
        <section className="relative overflow-hidden rounded-xl border border-[#1B3554] border-t-2 border-t-[#C9972C] bg-[#091729] text-white shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="relative z-10 flex flex-col justify-between p-7 sm:p-10 lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center gap-3 border-b border-white/15 pb-4">
                  <BrandLogo variant="dark" compact />
                  <span className="hidden h-4 w-px bg-white/25 sm:inline-block" />
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#E5D1A4]">
                    <Gavel className="h-3.5 w-3.5 text-[#C9972C]" />
                    <span>GLOBAL E-AUCTION PRIVATE LIMITED · Official Division</span>
                  </span>
                </div>

                <h1 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                  Official Industrial E-Auctions, Catalogues &amp; Enterprise Disposals
                </h1>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#CBD5E1]">
                  Audit-compliant Forward (FA), Reverse (RA), Rank Auctions, E-SCM, E-Procurement,
                  Plant Liquidation, and SARFAESI Bank Disposals operated by GLOBAL E-AUCTION PRIVATE
                  LIMITED. Official e-auctions operate separately from the 100% Free Direct Buy &amp; Sell
                  Marketplace.
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <a
                  href={externalAuctionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3]"
                >
                  <span>Visit Official Portal (globaleauctions.in)</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <Link
                  to="/live-auctions"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E5D1A4]/40 bg-white/5 px-3.5 text-xs font-semibold text-white transition-colors hover:border-[#C9972C] hover:bg-white/15"
                >
                  <Radio className="h-3.5 w-3.5 text-[#E5D1A4]" />
                  <span>Live Floor ({liveCount})</span>
                </Link>
                <Link
                  to="/upcoming-auctions"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/25 bg-white/5 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
                >
                  <Calendar className="h-3.5 w-3.5 text-[#93C5FD]" />
                  <span>Upcoming ({upcomingCount})</span>
                </Link>
                <Link
                  to="/sell-through-global"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/25 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <span>Sell Through Global</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#E5D1A4]" />
                </Link>
                <Link
                  to="/logistics-inspection"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/25 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <Truck className="h-3.5 w-3.5 text-[#93C5FD]" />
                  <span>Inspection &amp; Logistics</span>
                </Link>
              </div>
            </div>

            <div className="relative min-h-[240px] lg:col-span-5 lg:min-h-full">
              <img
                src="/src/assets/images/global_auction_hub_hero_1797168450691.jpg"
                alt="GLOBAL E-MARKETPLACE industrial machinery hall and steel coil liquidation terminal"
                className="h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#091729]/90 via-[#091729]/45 to-transparent lg:bg-gradient-to-r lg:from-[#091729] lg:via-[#091729]/35 lg:to-transparent"
              />
              <div className="absolute bottom-4 left-4 right-4 rounded-lg border border-[#C9972C]/30 bg-[#091729]/88 p-3.5 text-xs backdrop-blur-xs">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div>
                    <p className="font-mono text-base font-bold text-white tabular-nums">
                      {publicAuctions.length}
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">Official Lots</p>
                  </div>
                  <div className="border-x border-white/15">
                    <p className="font-mono text-base font-bold text-[#E5D1A4] tabular-nums">
                      {liveCount} Live
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">{upcomingCount} Scheduled</p>
                  </div>
                  <div>
                    <p className="font-mono text-base font-bold text-white">FA · RA</p>
                    <p className="text-[11px] text-[#94A3B8]">Rank &amp; SARFAESI</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Clear Platform Separation Strip */}
        <section className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,35,60,0.03)]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4FD6]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>GLOBAL E-MARKETPLACE · Direct Buy &amp; Sell</span>
                </span>
                <span className="font-mono text-[11px] font-bold text-emerald-700">
                  100% Free Launch
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                Open B2B classifieds for verified buyers, sellers, scrap dealers, and exporters. Zero
                listing fees, zero commissions, direct buyer-seller contact, and RFQ quotations.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                to="/marketplace"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4FD6] hover:underline"
              >
                <span>Browse Free Marketplace</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/post-ad"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F233C] hover:text-[#1E4FD6]"
              >
                <span>Post Free Product →</span>
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#091729]/20 border-t-2 border-t-[#B68A2D] bg-white p-5 shadow-[0_1px_2px_rgba(9,23,41,0.03)]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#091729]">
                  <Gavel className="h-4 w-4 text-[#B68A2D]" />
                  <span>GLOBAL E-AUCTION PRIVATE LIMITED · Official Auctions</span>
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#B68A2D]">
                  globaleauctions.in
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                Formal auction schedules, downloaded PDF/XLS catalogues, KYC clearance, and Pre-Bid
                EMD rules apply separately on the official auction portal{' '}
                <strong className="text-[#091729]">www.globaleauctions.in</strong>.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <a
                href={externalAuctionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4FD6] hover:underline"
              >
                <span>Open Official Auction Website</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href="#emd-stc"
                className="text-xs font-semibold text-[#64748B] hover:text-[#0F233C]"
              >
                View EMD &amp; Payment Status ↓
              </a>
            </div>
          </div>
        </section>

        {/* Quick Section Anchor Bar */}
        <nav
          aria-label="Official auction page sections"
          className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-4 font-semibold text-[#0F233C]">
            <a href="#roadmap" className="hover:text-[#1E4FD6]">
              Future Roadmap
            </a>
            <a href="#schedules" className="hover:text-[#1E4FD6]">
              Scheduled Lots ({publicAuctions.length})
            </a>
            <a href="#catalogues" className="hover:text-[#1E4FD6]">
              Download Catalogues
            </a>
            <a href="#formats" className="hover:text-[#1E4FD6]">
              FA / RA / Rank Formats
            </a>
            <a href="#emd-stc" className="hover:text-[#1E4FD6]">
              EMD &amp; STC Governance
            </a>
          </div>
          {financialDisabled && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#64748B]">
              <Lock className="h-3.5 w-3.5 text-[#1E4FD6]" />
              <span>In-app EMD / payment modules disabled during launch</span>
            </span>
          )}
        </nav>

        {/* Future E-Auction Integration Roadmap */}
        <section
          id="roadmap"
          className="mt-8 scroll-mt-24 rounded-xl border border-[#E2E8F0] border-t-2 border-t-[#1E4FD6] bg-white p-6 shadow-[0_1px_2px_rgba(15,35,60,0.03)] sm:p-8"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-5 lg:flex-row lg:items-end">
            <div className="max-w-3xl">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#1E4FD6]">
                Phase 2+ Integration · Compatible with globaleauctions.in
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#091729]">
                Future E-Auction Integration Roadmap
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                During the initial 2–3 month free-launch phase, GLOBAL E-MARKETPLACE focuses
                strictly on product listings and direct buyer-seller interaction. Full technical
                compatibility with{' '}
                <a
                  href={externalAuctionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#1E4FD6] hover:underline"
                >
                  https://www.globaleauctions.in
                </a>{' '}
                is preserved for seamless future integration of the following five auction modules:
              </p>
            </div>
            <div className="shrink-0 border-l-2 border-[#C9972C] pl-3 text-left lg:text-right lg:border-l-0 lg:border-r-2 lg:pl-0 lg:pr-3">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#091729]">
                Planned · Inactive Pending Management Approval
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                No paid auction, EMD, or payment modules active
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
            {FUTURE_AUCTION_ROADMAP.map((item) => (
              <div
                key={item.step}
                className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4"
              >
                <div>
                  <span className="font-mono text-[11px] font-bold text-[#B68A2D]">
                    {item.step}
                  </span>
                  <h3 className="mt-1.5 font-display text-sm font-bold text-[#091729]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">{item.summary}</p>
                </div>
                <p className="mt-4 border-t border-[#E2E8F0] pt-2.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Planned · Inactive
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4 text-xs text-[#475569]">
            <p className="flex items-start gap-2">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#091729]" />
              <span>
                <strong className="text-[#091729]">Governance Control:</strong> Paid auction
                workflows, Pre-Bid EMD collection, and online payment modules are kept disabled on
                GLOBAL E-MARKETPLACE and will not be activated without explicit management approval.
              </span>
            </p>
            <a
              href={externalAuctionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#1E4FD6] hover:underline whitespace-nowrap"
            >
              <span>Visit globaleauctions.in</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>

        {/* Official Materials & Scheduled Lots */}
        <section id="schedules" className="mt-10 scroll-mt-24">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-4 md:flex-row md:items-end">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#0F233C]">
                Official E-Auction Materials &amp; Scheduled Lots
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">
                Verified lots scheduled by GLOBAL E-AUCTION PRIVATE LIMITED and admin-approved
                DOC, DOCX, XLSX, CSV, or PDF catalogues.
              </p>
            </div>

            <div className="flex flex-wrap gap-1 rounded-lg border border-[#E2E8F0] bg-white p-1">
              {[
                { id: 'all', label: `All Official (${publicAuctions.length})` },
                { id: 'upcoming', label: `Upcoming (${upcomingCount})` },
                { id: 'live', label: `Live (${liveCount})` },
                { id: 'closing_soon', label: 'Closing Soon' },
                { id: 'completed', label: 'Closed' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterStatus(t.id as typeof filterStatus)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    filterStatus === t.id
                      ? 'bg-[#091729] text-white'
                      : 'text-[#64748B] hover:text-[#091729]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {visibleAuctions.length === 0 ? (
            <div className="mt-6 rounded-lg border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#64748B]">
              No auction lots currently match the selected filter. Switch tabs above or visit the{' '}
              <Link to="/marketplace" className="font-semibold text-[#1E4FD6] hover:underline">
                Free Buy &amp; Sell Marketplace
              </Link>
              .
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {visibleAuctions.map((lot) => (
                <AuctionCard key={lot.id} lot={lot} />
              ))}
            </div>
          )}
        </section>

        {/* Official Auction Catalogues & Lot Spec Sheets */}
        <section id="catalogues" className="mt-14 scroll-mt-24">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-4 md:flex-row md:items-end">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#0F233C]">
                Official Auction Catalogues &amp; Lot Documents
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">
                Download published auction catalogues, HSN schedules, and lot summary sheets prior
                to yard inspection.
              </p>
            </div>
            <Link
              to="/sell-through-global"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6] whitespace-nowrap"
            >
              <span>Submit Inventory for Cataloguing</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#1E4FD6]" />
            </Link>
          </div>

          {uniqueCatalogueDocs.length > 0 && (
            <div className="mt-6 rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,35,60,0.03)]">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0F233C]">
                <FileSpreadsheet className="h-4 w-4 text-[#1E4FD6]" />
                <span>Uploaded Official Master Catalogues ({uniqueCatalogueDocs.length})</span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {uniqueCatalogueDocs.map((doc) => (
                  <a
                    key={doc.url}
                    href={doc.url}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#1E4FD6]/25 bg-[#EFF6FF]/60 px-4 py-3 text-xs transition-colors hover:bg-[#1E4FD6] hover:text-white group"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0F233C] group-hover:text-white">
                        {doc.name}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-[#64748B] group-hover:text-[#DBEAFE]">
                        {doc.auctionCode} · {doc.sellerName}
                      </p>
                    </div>
                    <Download className="h-4 w-4 shrink-0 text-[#1E4FD6] group-hover:text-white" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {publicAuctions.map((lot) => (
              <div
                key={`cat-${lot.id}`}
                className="flex flex-col justify-between gap-4 rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,35,60,0.03)] sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-mono font-bold text-[#1E4FD6]">{lot.auctionCode}</span>
                    <span className="text-[#CBD5E1]">•</span>
                    <span className="font-semibold text-[#0F233C]">{lot.auctionFormat}</span>
                    <span className="text-[#CBD5E1]">•</span>
                    <span className="font-mono text-[#64748B]">HSN {lot.hsnCode}</span>
                  </div>
                  <Link
                    to={`/auction/${lot.id}`}
                    className="mt-1 block truncate font-display text-sm font-bold text-[#0F233C] hover:text-[#1E4FD6]"
                  >
                    {lot.title}
                  </Link>
                  <p className="mt-1 truncate text-xs text-[#64748B]">
                    <Building2 className="mr-1 inline h-3.5 w-3.5 text-[#64748B]" />
                    {lot.sellerName} · Pre-Bid EMD {formatINR(lot.preBidEmd)} ·{' '}
                    {lot.status === 'completed'
                      ? `Closed ${formatDateShort(lot.closingDate)}`
                      : `Closes ${formatDateShort(lot.closingDate)}`}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {lot.catalogueFileUrl ? (
                    <a
                      href={lot.catalogueFileUrl}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Catalogue</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          `${lot.auctionCode}-catalogue-summary.txt`,
                          generateAuctionCatalogueText(lot)
                        )
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#1E4FD6]" />
                      <span>Spec Sheet</span>
                    </button>
                  )}
                  <Link
                    to={`/auction/${lot.id}`}
                    className="inline-flex h-9 items-center rounded-lg bg-[#0F233C] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6]"
                  >
                    Details
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Auction Formats & 7 Official Platform Modules */}
        <section id="formats" className="mt-14 scroll-mt-24">
          <div className="border-b border-[#E2E8F0] pb-4">
            <h2 className="font-display text-2xl font-bold text-[#0F233C]">
              Official Auction Formats &amp; Enterprise Solutions
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Standardized FA, RA, Rank, Sealed E-Tender, and SARFAESI workflows conducted by GLOBAL
              E-AUCTION PRIVATE LIMITED.
            </p>
          </div>

          <div className="mt-6 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,35,60,0.03)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Format</th>
                    <th className="px-4 py-3 font-semibold">Primary Objective</th>
                    <th className="px-4 py-3 font-semibold">Bidding Mechanism</th>
                    <th className="px-4 py-3 font-semibold">Ideal Asset / Mandate Scope</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {AUCTION_FORMATS_MATRIX.map((row) => (
                    <tr key={row.code} className="hover:bg-[#F8FAFC]/70">
                      <td className="px-4 py-3.5 font-semibold text-[#091729] whitespace-nowrap">
                        <span className="mr-2 font-mono text-[11px] font-bold text-[#B68A2D]">
                          {row.code}
                        </span>
                        {row.name}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-[#0F172A]">{row.purpose}</td>
                      <td className="px-4 py-3.5 text-[#64748B]">{row.mechanism}</td>
                      <td className="px-4 py-3.5 text-[#64748B]">{row.bestFor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {OFFICIAL_AUCTION_SERVICES.map((svc, idx) => (
              <div
                key={svc.id}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_2px_rgba(9,23,41,0.03)] transition-colors hover:border-[#B68A2D]/50"
              >
                <div>
                  <span className="font-mono text-[11px] font-bold text-[#B68A2D]">
                    {String(idx + 1).padStart(2, '0')} · {svc.code}
                  </span>
                  <h3 className="mt-1 font-display text-base font-bold text-[#091729]">
                    {svc.title}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-[#64748B]">{svc.subtitle}</p>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#64748B]">{svc.description}</p>
                  <ul className="mt-3.5 space-y-1.5 border-t border-[#E2E8F0] pt-3 text-xs text-[#334155]">
                    {svc.features.map((f) => (
                      <li key={f}>• {f}</li>
                    ))}
                  </ul>
                </div>
                <Link
                  to={svc.targetRoute}
                  className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#1E4FD6] hover:underline"
                >
                  <span>{svc.ctaLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* EMD & STC Governance + Direct Admin Contact Desk */}
        <section id="emd-stc" className="mt-14 scroll-mt-24 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_2px_rgba(15,35,60,0.03)] lg:col-span-7">
            <div className="flex items-center gap-2 text-[#0F233C]">
              <ShieldCheck className="h-5 w-5 text-[#1E4FD6]" />
              <h2 className="font-display text-lg font-bold text-[#0F233C]">
                Official Auction EMD, Payment Controls &amp; STC Governance
              </h2>
            </div>

            {financialDisabled && (
              <div className="mt-4 rounded-lg border border-[#1E4FD6]/25 bg-[#EFF6FF]/60 p-4 text-xs text-[#0F233C]">
                <p className="flex items-center gap-1.5 font-bold">
                  <Lock className="h-3.5 w-3.5 text-[#1E4FD6]" />
                  <span>In-App EMD Checkout &amp; Payment Modules Disabled</span>
                </p>
                <p className="mt-1 leading-relaxed text-[#334155]">
                  During the GLOBAL E-MARKETPLACE launch phase, online EMD payment collection,
                  subscriptions, and in-app checkout remain disabled. Official auction registration
                  and live bidding are conducted externally via{' '}
                  <a
                    href={externalAuctionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#1E4FD6] underline"
                  >
                    www.globaleauctions.in
                  </a>{' '}
                  or coordinated directly through the Official Auction Desk.
                </p>
              </div>
            )}

            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[#64748B]">
              <li>
                • <strong className="text-[#0F233C]">Separate Governance:</strong> Normal Buy &amp; Sell
                marketplace listings are 100% free without commissions. Official E-Auctions require
                lot-specific registration, KYC clearance, and Pre-Bid Earnest Money Deposit (EMD).
              </li>
              <li>
                • <strong className="text-[#0F233C]">Pre-Bid EMD &amp; Refunds:</strong> Unsuccessful
                bidders receive automatic EMD release per client/bank schedule; successful H1 bidders
                have EMD adjusted against the Security Deposit or Sale Value.
              </li>
              <li>
                • <strong className="text-[#0F233C]">Special Terms &amp; Conditions (STC):</strong>{' '}
                Statutory GST, TCS under Section 206C(1), lifting timelines, and gate-pass rules apply
                as published in each official auction catalogue.
              </li>
            </ul>

            <div className="mt-5 flex flex-wrap gap-3 border-t border-[#E2E8F0] pt-4">
              <a
                href={externalAuctionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F233C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6]"
              >
                <span>Open globaleauctions.in</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <Link
                to="/contact"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
              >
                <span>Contact Official Desk</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <AdminContactCard
              variant="compact"
              sourcePage="Official Auctions Hub"
              heading="Official Auction & Catalogue Desk"
            />
          </div>
        </section>
      </div>
    </div>
  );
};
