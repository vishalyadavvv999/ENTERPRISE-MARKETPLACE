import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Building2,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Gavel,
  GitBranch,
  IndianRupee,
  Layers,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Store,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AuctionFormat,
  AuctionLot,
  CatalogueImport,
  EcosystemOverviewData,
  MarketplaceListing,
  UserRole,
} from '../../types';
import { AuctionSubmissionBundle } from '../../services/ecosystemService';
import { formatDateTime, formatINR } from '../../utils/formatters';

interface AdminEcosystemHubTabProps {
  overview: EcosystemOverviewData | null;
  submissions: AuctionSubmissionBundle[];
  canManageAuctions: boolean;
  canBroadcast: boolean;
  onRefresh: () => Promise<void>;
  onNavigateTab: (tab: string) => void;
  onReviewSubmission: (
    listingId: string,
    payload: { action: 'under_review' | 'approved' | 'rejected'; note?: string }
  ) => Promise<MarketplaceListing>;
  onApproveToCatalogue: (
    listingId: string,
    payload: {
      auctionTitle?: string;
      auctionFormat?: AuctionFormat;
      startingPrice?: number;
      minIncrement?: number;
      preBidEmd?: number;
      startDate?: string;
      closingDate?: string;
      publishImmediately?: boolean;
      publishStatus?: 'upcoming' | 'live';
      note?: string;
    }
  ) => Promise<{
    listing: MarketplaceListing;
    catalogue: CatalogueImport;
    auction: AuctionLot | null;
  }>;
  onBroadcast: (
    title: string,
    message: string,
    options?: { targetRoute?: string; recipientRoles?: UserRole[] }
  ) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const AUCTION_FORMATS: AuctionFormat[] = [
  'Forward Auction (FA)',
  'Reverse Auction (RA)',
  'Rank Auction',
  'Sealed E-Tender',
  'E-Property / SARFAESI',
];

const BROADCAST_ROLE_OPTIONS: { id: UserRole; label: string }[] = [
  { id: 'buyer', label: 'Buyers' },
  { id: 'seller', label: 'Sellers' },
  { id: 'both', label: 'Buyer + Seller' },
  { id: 'manager', label: 'Operations Mgr' },
  { id: 'catalogue_manager', label: 'Catalogue Mgr' },
  { id: 'auction_manager', label: 'Auction Mgr' },
  { id: 'accounts_manager', label: 'Accounts Mgr' },
  { id: 'support_staff', label: 'Support Staff' },
];

export const AdminEcosystemHubTab: React.FC<AdminEcosystemHubTabProps> = ({
  overview,
  submissions,
  canManageAuctions,
  canBroadcast,
  onRefresh,
  onNavigateTab,
  onReviewSubmission,
  onApproveToCatalogue,
  onBroadcast,
  onNotify,
  onError,
}) => {
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'submitted' | 'under_review' | 'catalogue_created' | 'published' | 'rejected'
  >('all');
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [convertForm, setConvertForm] = useState<{
    auctionTitle: string;
    auctionFormat: AuctionFormat;
    startingPrice: string;
    minIncrement: string;
    preBidEmd: string;
    startDate: string;
    closingDate: string;
    publishImmediately: boolean;
    publishStatus: 'upcoming' | 'live';
    note: string;
  }>({
    auctionTitle: '',
    auctionFormat: 'Forward Auction (FA)',
    startingPrice: '',
    minIncrement: '10000',
    preBidEmd: '',
    startDate: new Date(Date.now() + 2 * 86400 * 1000).toISOString().slice(0, 10),
    closingDate: new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10),
    publishImmediately: true,
    publishStatus: 'upcoming',
    note: '',
  });
  const [submittingConvert, setSubmittingConvert] = useState(false);

  // Quick Ecosystem Broadcaster
  const [bcTitle, setBcTitle] = useState('');
  const [bcMessage, setBcMessage] = useState('');
  const [bcRoute, setBcRoute] = useState('/auctions');
  const [bcRoles, setBcRoles] = useState<UserRole[]>([]);
  const [bcSending, setBcSending] = useState(false);

  const filteredSubmissions = submissions.filter((bundle) => {
    if (statusFilter === 'all') return true;
    return (bundle.listing.auctionSubmissionStatus || 'none') === statusFilter;
  });

  const openConvertPanel = (bundle: AuctionSubmissionBundle) => {
    const l = bundle.listing;
    const basePrice = Math.max(10000, Math.round(l.price || 100000));
    setConvertingId(l.id);
    setConvertForm({
      auctionTitle: `Official E-Auction: ${l.title}`,
      auctionFormat: 'Forward Auction (FA)',
      startingPrice: String(basePrice),
      minIncrement: String(Math.max(1000, Math.round(basePrice * 0.02))),
      preBidEmd: String(Math.max(5000, Math.round(basePrice * 0.1))),
      startDate: new Date(Date.now() + 2 * 86400 * 1000).toISOString().slice(0, 10),
      closingDate: new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10),
      publishImmediately: true,
      publishStatus: 'upcoming',
      note: '',
    });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleReviewAction = async (
    listingId: string,
    action: 'under_review' | 'rejected'
  ) => {
    setReviewingId(listingId);
    try {
      await onReviewSubmission(listingId, {
        action,
        note: rejectNotes[listingId] || '',
      });
      onNotify(
        action === 'under_review'
          ? 'Submission marked Under Review and seller notified.'
          : 'Submission marked Rejected and seller notified.'
      );
    } catch (err) {
      onError((err as { message?: string }).message || 'Unable to update submission status.');
    } finally {
      setReviewingId(null);
    }
  };

  const handleConvertSubmit = async (e: React.FormEvent, listingId: string) => {
    e.preventDefault();
    setSubmittingConvert(true);
    try {
      const res = await onApproveToCatalogue(listingId, {
        auctionTitle: convertForm.auctionTitle.trim() || undefined,
        auctionFormat: convertForm.auctionFormat,
        startingPrice: Number(convertForm.startingPrice) || undefined,
        minIncrement: Number(convertForm.minIncrement) || undefined,
        preBidEmd: Number(convertForm.preBidEmd) || undefined,
        startDate: convertForm.startDate || undefined,
        closingDate: convertForm.closingDate || undefined,
        publishImmediately: convertForm.publishImmediately,
        publishStatus: convertForm.publishStatus,
        note: convertForm.note.trim() || undefined,
      });
      setConvertingId(null);
      onNotify(
        `Converted "${res.listing.listingCode}" into Catalogue "${res.catalogue.auctionReferenceNo}"${
          res.auction ? ` and published Official Lot ${res.auction.auctionCode}` : ' (Draft Ready)'
        }.`
      );
    } catch (err) {
      onError((err as { message?: string }).message || 'Failed to convert submission.');
    } finally {
      setSubmittingConvert(false);
    }
  };

  const handleBroadcastSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcTitle.trim() || !bcMessage.trim()) return;
    setBcSending(true);
    try {
      await onBroadcast(bcTitle.trim(), bcMessage.trim(), {
        targetRoute: bcRoute.trim() || undefined,
        recipientRoles: bcRoles.length > 0 ? bcRoles : undefined,
      });
      setBcTitle('');
      setBcMessage('');
      setBcRoles([]);
      onNotify('Persisted DB notification broadcast delivered to selected roles.');
    } catch (err) {
      onError((err as { message?: string }).message || 'Failed to broadcast notification.');
    } finally {
      setBcSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Architecture Hub Header */}
      <div className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5EAF0] pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#2457C5]">
              <GitBranch className="h-4 w-4" />
              <span>Connected Enterprise Ecosystem Architecture</span>
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-[#10243A]">
              Unified Module Topology &amp; Live Data Flow
            </h2>
            <p className="mt-1 text-xs text-[#667085]">
              Single authenticated identity, central product &amp; category hub, marketplace-to-auction submission bridge, versioned catalogues, EMD accounts ledger, and unified enquiries desk.
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefresh}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-3.5 text-xs font-semibold text-[#10243A] hover:border-[#2457C5] hover:bg-white disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Syncing...' : 'Refresh Topology Metrics'}</span>
          </button>
        </div>

        {/* Live Connected Ecosystem Architecture Diagram */}
        <div className="mt-5 space-y-4">
          {/* Layer 1: Shared Identity & RBAC */}
          <div className="rounded-xl border border-[#10243A]/20 bg-[#10243A] p-4 text-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-[#F29D38]" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#F29D38]">
                    Core Layer 1 · Centralized Auth &amp; 9-Role RBAC Bus
                  </p>
                  <p className="text-xs text-[#C8D3E0]">
                    Buyer · Seller · Buyer+Seller · Super Admin · Manager · Catalogue Mgr · Auction Mgr · Accounts Mgr · Support Staff
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div>
                  <span className="text-[#9FB0C4]">Accounts: </span>
                  <span className="font-mono font-bold tabular-nums">
                    {overview?.users.total ?? '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#9FB0C4]">Verified: </span>
                  <span className="font-mono font-bold text-emerald-300 tabular-nums">
                    {overview?.users.verified ?? '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#9FB0C4]">Staff: </span>
                  <span className="font-mono font-bold text-[#F29D38] tabular-nums">
                    {overview
                      ? Object.values(overview.users.staffByRole || {}).reduce((a, b) => a + b, 0)
                      : '—'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('users')}
                  className="rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
                >
                  Manage Roles →
                </button>
              </div>
            </div>
          </div>

          {/* Layer 2: Marketplaces -> Bridge -> Catalogue -> Auction -> Accounts */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {/* Node 1: Marketplaces */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5EAF0] bg-[#F5F7FA] p-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#10243A]">
                    <Store className="h-4 w-4 text-[#2457C5]" />
                    <span>Buy &amp; Sell Marketplaces</span>
                  </span>
                  <ArrowRight className="hidden h-4 w-4 text-[#667085] xl:block" />
                </div>
                <p className="mt-1 text-[11px] text-[#667085]">
                  Free Classified, Scrap &amp; Machinery Hubs (100% Free)
                </p>
                <dl className="mt-3 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#667085]">Active Ads</dt>
                    <dd className="font-mono font-bold text-[#10243A] tabular-nums">
                      {overview?.products.activeListings ?? '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#667085]">Scrap / Machinery</dt>
                    <dd className="font-mono font-semibold text-[#172B43] tabular-nums">
                      {overview
                        ? `${overview.products.scrapListings} / ${overview.products.machineryListings}`
                        : '—'}
                    </dd>
                  </div>
                </dl>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('marketplace_ads')}
                className="mt-3 text-left text-[11px] font-semibold text-[#2457C5] hover:underline"
              >
                Open Moderation Queue →
              </button>
            </div>

            {/* Node 2: Bridge */}
            <div className="flex flex-col justify-between rounded-xl border border-[#2457C5]/30 bg-blue-50/40 p-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#10243A]">
                    <Layers className="h-4 w-4 text-[#2457C5]" />
                    <span>Auction Bridge Queue</span>
                  </span>
                  <ArrowRight className="hidden h-4 w-4 text-[#2457C5] xl:block" />
                </div>
                <p className="mt-1 text-[11px] text-[#667085]">
                  Seller Product → Auction Review → Catalogue Draft
                </p>
                <dl className="mt-3 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#667085]">Pending Review</dt>
                    <dd className="font-mono font-bold text-amber-700 tabular-nums">
                      {overview?.products.submittedForAuction ?? '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#667085]">Converted Lots</dt>
                    <dd className="font-mono font-bold text-emerald-700 tabular-nums">
                      {overview?.products.convertedToAuction ?? '—'}
                    </dd>
                  </div>
                </dl>
              </div>
              <a
                href="#submission-bridge-queue"
                className="mt-3 text-left text-[11px] font-semibold text-[#2457C5] hover:underline"
              >
                Review Submissions Below ↓
              </a>
            </div>

            {/* Node 3: Catalogue Reader & Versioning */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5EAF0] bg-[#F5F7FA] p-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#10243A]">
                    <FileSpreadsheet className="h-4 w-4 text-[#2457C5]" />
                    <span>Catalogue Versioning</span>
                  </span>
                  <ArrowRight className="hidden h-4 w-4 text-[#667085] xl:block" />
                </div>
                <p className="mt-1 text-[11px] text-[#667085]">
                  Snapshots, Safe Restore &amp; Supporting Docs
                </p>
                <dl className="mt-3 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#667085]">Catalogues (Draft/Pub)</dt>
                    <dd className="font-mono font-bold text-[#10243A] tabular-nums">
                      {overview
                        ? `${overview.catalogues.draftReview} / ${overview.catalogues.published}`
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#667085]">Versions / Docs</dt>
                    <dd className="font-mono font-semibold text-[#172B43] tabular-nums">
                      {overview
                        ? `${overview.catalogues.totalVersions}v · ${overview.catalogues.supportingDocuments}d`
                        : '—'}
                    </dd>
                  </div>
                </dl>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('catalogue_reader')}
                className="mt-3 text-left text-[11px] font-semibold text-[#2457C5] hover:underline"
              >
                Open Catalogue Reader →
              </button>
            </div>

            {/* Node 4: Official E-Auction Engine */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5EAF0] bg-[#F5F7FA] p-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#10243A]">
                    <Gavel className="h-4 w-4 text-[#F29D38]" />
                    <span>E-Auction Portal</span>
                  </span>
                  <ArrowRight className="hidden h-4 w-4 text-[#667085] xl:block" />
                </div>
                <p className="mt-1 text-[11px] text-[#667085]">
                  Live Bidding, Outbid Triggers &amp; Bid Ledger
                </p>
                <dl className="mt-3 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#667085]">Live / Upcoming</dt>
                    <dd className="font-mono font-bold text-[#10243A] tabular-nums">
                      {overview
                        ? `${overview.auctions.live} / ${overview.auctions.upcoming}`
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#667085]">Total Bids Logged</dt>
                    <dd className="font-mono font-bold text-[#2457C5] tabular-nums">
                      {overview?.auctions.totalBids ?? '—'}
                    </dd>
                  </div>
                </dl>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('products')}
                className="mt-3 text-left text-[11px] font-semibold text-[#2457C5] hover:underline"
              >
                Inspect Auction Lots →
              </button>
            </div>

            {/* Node 5: Accounts & EMD */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5EAF0] bg-[#F5F7FA] p-4">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#10243A]">
                  <IndianRupee className="h-4 w-4 text-emerald-700" />
                  <span>Accounts &amp; EMD</span>
                </span>
                <p className="mt-1 text-[11px] text-[#667085]">
                  EMD Verification, Orders, Quotations &amp; UTRs
                </p>
                <dl className="mt-3 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#667085]">EMD Verified / Pend</dt>
                    <dd className="font-mono font-bold text-[#10243A] tabular-nums">
                      {overview
                        ? `${overview.auctions.emdVerifiedCount} / ${overview.auctions.emdPendingCount}`
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#667085]">Orders / Quotes</dt>
                    <dd className="font-mono font-semibold text-[#172B43] tabular-nums">
                      {overview
                        ? `${overview.accounts.totalOrders} / ${overview.accounts.totalQuotations}`
                        : '—'}
                    </dd>
                  </div>
                </dl>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('emd_payments')}
                className="mt-3 text-left text-[11px] font-semibold text-[#2457C5] hover:underline"
              >
                Verify EMD &amp; Ledger →
              </button>
            </div>
          </div>

          {/* Layer 3: Cross-Cutting Central Services */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="flex items-center justify-between rounded-xl border border-[#E5EAF0] bg-white p-4">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#10243A]">
                  <MessageSquare className="h-4 w-4 text-[#2457C5]" />
                  <span>Central Enquiries &amp; Follow-Up Hub</span>
                </p>
                <p className="mt-1 text-xs text-[#667085]">
                  {overview
                    ? `${overview.enquiries.totalCombined} unified inquiries · ${overview.enquiries.totalFollowUpsLogged} follow-ups logged`
                    : 'Unified product & business enquiries'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('enquiries_hub')}
                className="shrink-0 rounded-lg border border-[#E5EAF0] px-3 py-1.5 text-xs font-semibold text-[#2457C5] hover:bg-[#F5F7FA]"
              >
                Open Hub
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#E5EAF0] bg-white p-4">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#10243A]">
                  <Bell className="h-4 w-4 text-[#F29D38]" />
                  <span>DB Notification Event Bus</span>
                </p>
                <p className="mt-1 text-xs text-[#667085]">
                  {overview
                    ? `${overview.governance.notificationsCount} persisted cross-portal events`
                    : 'Real-time outbid, inquiry & approval alerts'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('notifications')}
                className="shrink-0 rounded-lg border border-[#E5EAF0] px-3 py-1.5 text-xs font-semibold text-[#2457C5] hover:bg-[#F5F7FA]"
              >
                View Alerts
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#E5EAF0] bg-white p-4">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#10243A]">
                  <Database className="h-4 w-4 text-[#10243A]" />
                  <span>Audit Logs &amp; Governance</span>
                </p>
                <p className="mt-1 text-xs text-[#667085]">
                  {overview
                    ? `${overview.governance.auditLogsCount} audit logs · ${overview.governance.categoriesCount} categories`
                    : 'Central audit trail across all modules'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('activity_logs')}
                className="shrink-0 rounded-lg border border-[#E5EAF0] px-3 py-1.5 text-xs font-semibold text-[#2457C5] hover:bg-[#F5F7FA]"
              >
                Audit Trail
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Marketplace -> E-Auction Submission Bridge Queue */}
      <div
        id="submission-bridge-queue"
        className="rounded-xl border border-[#E5EAF0] bg-white p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF0] pb-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#10243A]">
              Marketplace → Official E-Auction Submissions Queue ({submissions.length})
            </h3>
            <p className="mt-0.5 text-xs text-[#667085]">
              Sellers can submit their free marketplace inventory for managed Official E-Auctions. Review, convert into an Auction Catalogue, and publish live/upcoming lots.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'submitted', label: 'Submitted' },
                { id: 'under_review', label: 'Under Review' },
                { id: 'catalogue_created', label: 'Catalogue Draft' },
                { id: 'published', label: 'Published' },
                { id: 'rejected', label: 'Rejected' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  statusFilter === f.id
                    ? 'border-[#10243A] bg-[#10243A] text-white'
                    : 'border-[#E5EAF0] bg-white text-[#667085] hover:bg-[#F5F7FA]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredSubmissions.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#667085]">
            No seller marketplace-to-auction submissions match this status filter. Sellers can click &ldquo;Submit for Official E-Auction&rdquo; from their Seller Dashboard.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredSubmissions.map((bundle) => {
              const l = bundle.listing;
              const subStatus = l.auctionSubmissionStatus || 'none';
              const isConverting = convertingId === l.id;
              return (
                <div
                  key={l.id}
                  className="rounded-xl border border-[#E5EAF0] bg-[#F5F7FA] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#2457C5]">
                          {l.listingCode}
                        </span>
                        <Link
                          to={`/listing/${l.id}`}
                          className="text-sm font-bold text-[#10243A] hover:text-[#2457C5]"
                        >
                          {l.title}
                        </Link>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            subStatus === 'published'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : subStatus === 'catalogue_created'
                              ? 'border-blue-200 bg-blue-50 text-blue-800'
                              : subStatus === 'rejected'
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {subStatus.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#667085]">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="h-3.5 w-3.5" />
                          {l.sellerCompany} ({l.sellerName})
                        </span>
                        <span>· {l.city}, {l.state}</span>
                        <span>· Qty: {l.quantity} {l.unit}</span>
                        <span>· Asking: {formatINR(l.price)}</span>
                        {l.submittedForAuctionAt && (
                          <span>· Submitted {formatDateTime(l.submittedForAuctionAt)}</span>
                        )}
                      </p>
                      {l.auctionSubmissionNote && (
                        <p className="mt-1 text-xs text-[#172B43]">
                          <strong>Notes:</strong> {l.auctionSubmissionNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {bundle.catalogue && (
                        <button
                          type="button"
                          onClick={() => onNavigateTab('catalogue_reader')}
                          className="rounded-lg border border-[#E5EAF0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#10243A] hover:border-[#2457C5]"
                        >
                          Catalogue: {bundle.catalogue.auctionReferenceNo || bundle.catalogue.id}
                        </button>
                      )}
                      {bundle.auction && (
                        <Link
                          to={`/auction/${bundle.auction.id}`}
                          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          Open Lot {bundle.auction.auctionCode} →
                        </Link>
                      )}
                    </div>
                  </div>

                  {canManageAuctions &&
                    subStatus !== 'published' &&
                    subStatus !== 'catalogue_created' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5EAF0] pt-3">
                        <div className="flex flex-1 items-center gap-2 min-w-[220px]">
                          <input
                            type="text"
                            value={rejectNotes[l.id] || ''}
                            onChange={(e) =>
                              setRejectNotes((prev) => ({ ...prev, [l.id]: e.target.value }))
                            }
                            placeholder="Optional review / rejection remarks for seller..."
                            className="h-8 flex-1 rounded-lg border border-[#E5EAF0] bg-white px-2.5 text-xs"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {subStatus === 'submitted' && (
                            <button
                              type="button"
                              disabled={reviewingId === l.id}
                              onClick={() => handleReviewAction(l.id, 'under_review')}
                              className="rounded-lg border border-[#E5EAF0] bg-white px-3 py-1.5 text-xs font-semibold text-[#10243A] hover:bg-slate-100"
                            >
                              Mark Under Review
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={reviewingId === l.id}
                            onClick={() => handleReviewAction(l.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              isConverting ? setConvertingId(null) : openConvertPanel(bundle)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2457C5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D48A8]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              {isConverting
                                ? 'Close Converter'
                                : 'Approve & Convert to Auction Catalogue'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                  {isConverting && (
                    <form
                      onSubmit={(e) => handleConvertSubmit(e, l.id)}
                      className="rounded-xl border border-[#2457C5]/30 bg-white p-4 space-y-3"
                    >
                      <p className="text-xs font-bold text-[#10243A]">
                        Convert Marketplace Product {l.listingCode} into Official E-Auction Catalogue &amp; Lot
                      </p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-[#667085]">
                            Official Auction Title
                          </label>
                          <input
                            type="text"
                            required
                            value={convertForm.auctionTitle}
                            onChange={(e) =>
                              setConvertForm({ ...convertForm, auctionTitle: e.target.value })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#E5EAF0] px-2.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#667085]">
                            Auction Format
                          </label>
                          <select
                            value={convertForm.auctionFormat}
                            onChange={(e) =>
                              setConvertForm({
                                ...convertForm,
                                auctionFormat: e.target.value as AuctionFormat,
                              })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#E5EAF0] px-2.5 text-xs"
                          >
                            {AUCTION_FORMATS.map((fmt) => (
                              <option key={fmt} value={fmt}>
                                {fmt}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#667085]">
                            Starting Reserve Price (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={convertForm.startingPrice}
                            onChange={(e) =>
                              setConvertForm({ ...convertForm, startingPrice: e.target.value })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#E5EAF0] px-2.5 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#667085]">
                            Min Bid Increment (₹)
                          </label>
                          <input
                            type="number"
                            min={500}
                            value={convertForm.minIncrement}
                            onChange={(e) =>
                              setConvertForm({ ...convertForm, minIncrement: e.target.value })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#E5EAF0] px-2.5 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#667085]">
                            Pre-Bid EMD Amount (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={convertForm.preBidEmd}
                            onChange={(e) =>
                              setConvertForm({ ...convertForm, preBidEmd: e.target.value })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#E5EAF0] px-2.5 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#667085]">
                            Start Date (YYYY-MM-DD)
                          </label>
                          <input
                            type="text"
                            value={convertForm.startDate}
                            onChange={(e) =>
                              setConvertForm({ ...convertForm, startDate: e.target.value })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#E5EAF0] px-2.5 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#667085]">
                            Closing Date (YYYY-MM-DD)
                          </label>
                          <input
                            type="text"
                            value={convertForm.closingDate}
                            onChange={(e) =>
                              setConvertForm({ ...convertForm, closingDate: e.target.value })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#E5EAF0] px-2.5 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#667085]">
                            Initial Auction State
                          </label>
                          <select
                            value={convertForm.publishStatus}
                            onChange={(e) =>
                              setConvertForm({
                                ...convertForm,
                                publishStatus: e.target.value as 'upcoming' | 'live',
                              })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#E5EAF0] px-2.5 text-xs"
                          >
                            <option value="upcoming">Upcoming E-Auction</option>
                            <option value="live">Live E-Auction</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#172B43]">
                          <input
                            type="checkbox"
                            checked={convertForm.publishImmediately}
                            onChange={(e) =>
                              setConvertForm({
                                ...convertForm,
                                publishImmediately: e.target.checked,
                              })
                            }
                            className="h-4 w-4 accent-[#2457C5]"
                          />
                          <span>Publish Official E-Auction Lot immediately after creating Catalogue</span>
                        </label>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConvertingId(null)}
                            className="rounded-lg border border-[#E5EAF0] px-3.5 py-2 text-xs font-semibold text-[#667085]"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={submittingConvert}
                            className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                          >
                            {submittingConvert
                              ? 'Creating Catalogue & Lot...'
                              : 'Confirm & Create Catalogue'}
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Role-Targeted System Notification Broadcaster */}
      {canBroadcast && (
        <div className="rounded-xl border border-[#E5EAF0] bg-white p-6">
          <div className="mb-4 flex items-center gap-2">
            <Users className="h-4 w-4 text-[#2457C5]" />
            <h3 className="font-display text-base font-bold text-[#10243A]">
              Role-Targeted Notification Broadcaster (Persisted DB Alerts)
            </h3>
          </div>
          <form onSubmit={handleBroadcastSubmit} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#172B43]">
                  Notification Title *
                </label>
                <input
                  type="text"
                  required
                  value={bcTitle}
                  onChange={(e) => setBcTitle(e.target.value)}
                  placeholder="e.g. Q2 Steel & CNC E-Auction Window Open"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E5EAF0] px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B43]">
                  Target Route (Optional)
                </label>
                <input
                  type="text"
                  value={bcRoute}
                  onChange={(e) => setBcRoute(e.target.value)}
                  placeholder="/auctions or /marketplace"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E5EAF0] px-3 font-mono text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B43]">Message *</label>
              <textarea
                rows={2}
                required
                value={bcMessage}
                onChange={(e) => setBcMessage(e.target.value)}
                placeholder="Write operational announcement or schedule alert..."
                className="mt-1 w-full rounded-lg border border-[#E5EAF0] p-2.5 text-xs"
              />
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-[#667085]">
                Target Audience (leave unchecked to broadcast to ALL accounts):
              </p>
              <div className="flex flex-wrap gap-2">
                {BROADCAST_ROLE_OPTIONS.map((r) => {
                  const active = bcRoles.includes(r.id);
                  return (
                    <label
                      key={r.id}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        active
                          ? 'border-[#2457C5] bg-blue-50 text-[#10243A]'
                          : 'border-[#E5EAF0] bg-[#F5F7FA] text-[#667085]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() =>
                          setBcRoles((prev) =>
                            prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id]
                          )
                        }
                        className="h-3.5 w-3.5 accent-[#2457C5]"
                      />
                      <span>{r.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={bcSending}
                className="rounded-lg bg-[#10243A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2457C5] disabled:opacity-60"
              >
                {bcSending ? 'Broadcasting...' : 'Send Persisted Notification'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
