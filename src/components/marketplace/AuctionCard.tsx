import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bookmark,
  Building2,
  Calendar,
  Check,
  Download,
  Gavel,
  MapPin,
  Scale,
} from 'lucide-react';
import { AuctionLot } from '../../types';
import { formatDateShort, formatINR } from '../../utils/formatters';
import { AssetVisual } from '../common/AssetVisual';
import { CountdownTimer } from '../common/CountdownTimer';
import { useMarketplace } from '../../context/MarketplaceContext';

interface AuctionCardProps {
  lot: AuctionLot;
}

export const AuctionCard: React.FC<AuctionCardProps> = ({ lot }) => {
  const { isWatched, toggleWatchlist, isCompared, toggleCompare } = useMarketplace();
  const watched = isWatched(lot.id);
  const compared = isCompared(lot.id);

  const msRemaining = new Date(lot.closingDate).getTime() - Date.now();
  const isClosingSoon =
    (lot.status === 'live' || lot.status === 'upcoming') &&
    msRemaining > 0 &&
    msRemaining <= 72 * 3600 * 1000;

  const statusLabel =
    lot.status === 'live'
      ? 'Live Bidding'
      : isClosingSoon
      ? 'Closing Soon'
      : lot.status === 'upcoming'
      ? 'Upcoming'
      : lot.status === 'pending_approval'
      ? 'Pending Review'
      : 'Closed';

  const statusBadgeClass =
    lot.status === 'live'
      ? 'bg-[#1E4FD6]/45 text-[#DBEAFE] border border-[#60A5FA]/50'
      : isClosingSoon
      ? 'bg-[#B68A2D]/25 text-[#E5D1A4] border border-[#C9972C]/50'
      : lot.status === 'upcoming'
      ? 'bg-white/10 text-[#E5D1A4] border border-[#C9972C]/40'
      : 'bg-white/5 text-[#94A3B8] border border-white/15';

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(9,23,41,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B68A2D]/60 hover:shadow-[0_14px_28px_-12px_rgba(9,23,41,0.18)]">
      {/* Official Auction Header Strip */}
      <div className="flex items-center justify-between gap-2 border-b border-[#B68A2D]/40 bg-[#091729] px-4 py-2.5 text-white">
        <div className="flex min-w-0 items-center gap-1.5">
          <Gavel className="h-3.5 w-3.5 shrink-0 text-[#E5D1A4]" />
          <span className="truncate font-mono text-[11.5px] font-semibold tracking-tight text-white">
            {lot.auctionCode}
            {lot.lotNumber ? ` · Lot ${lot.lotNumber}` : ''}
          </span>
        </div>
        <span
          className={`shrink-0 rounded px-2 py-0.5 text-[10.5px] font-semibold tracking-wide ${statusBadgeClass}`}
        >
          {statusLabel}
        </span>
      </div>

      {/* 4:3 Uniform Visual Frame */}
      <Link
        to={`/auction/${lot.id}`}
        className="relative block aspect-[4/3] w-full overflow-hidden border-b border-[#E2E8F0] bg-[#F6F8FB]"
      >
        <AssetVisual
          imageUrl={lot.imageUrl}
          title={lot.title}
          motif={lot.visualMotif}
          auctionCode={lot.auctionCode}
          hsnCode={lot.hsnCode}
          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <span className="absolute bottom-3 left-3 rounded-md border border-[#C9972C]/40 bg-[#091729]/90 px-2.5 py-1 text-[10.5px] font-semibold text-[#E5D1A4]">
          {lot.auctionFormat}
        </span>
      </Link>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-5">
        <Link
          to={`/auction/${lot.id}`}
          className="block font-display text-[15.5px] font-bold leading-snug text-[#091729] transition-colors group-hover:text-[#1E4FD6] line-clamp-2"
        >
          {lot.title}
        </Link>

        <div className="mt-3 space-y-1.5 text-xs text-[#64748B]">
          <div className="flex items-center gap-1.5 font-semibold text-[#0F233C]">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
            <span className="truncate">{lot.sellerName}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
            <span className="truncate">{lot.location}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
            <span className="truncate font-mono text-[#0F172A] tabular-nums">
              {lot.status === 'completed'
                ? `Closed: ${formatDateShort(lot.closingDate)}`
                : lot.status === 'upcoming'
                ? `Starts: ${formatDateShort(lot.startDate)}`
                : `Closes: ${formatDateShort(lot.closingDate)}`}
            </span>
          </div>
        </div>

        {/* Pricing, Quantity & EMD Strip */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-[#F6F8FB] p-3">
          <div>
            <p className="text-[11px] font-medium text-[#64748B]">
              {lot.totalBids > 0 ? 'Current Bid' : 'Reserve'}
            </p>
            <p className="mt-0.5 font-mono text-[13px] font-bold text-[#091729] tabular-nums">
              {lot.currentBid > 0 ? formatINR(lot.currentBid) : 'On Req.'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#64748B]">Pre-Bid EMD</p>
            <p className="mt-0.5 font-mono text-[13px] font-bold text-[#1E4FD6] tabular-nums">
              {formatINR(lot.preBidEmd)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-medium text-[#64748B]">Quantity</p>
            <p className="mt-0.5 font-mono text-[13px] font-bold text-[#091729] tabular-nums">
              {lot.quantity} {lot.unit}
            </p>
          </div>
        </div>

        {lot.catalogueFileUrl && (
          <a
            href={lot.catalogueFileUrl}
            download
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4FD6] hover:underline"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Catalogue: {lot.catalogueFileName || 'Download Official File'}
            </span>
          </a>
        )}

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3.5">
          <CountdownTimer
            targetDate={lot.status === 'upcoming' ? lot.startDate : lot.closingDate}
            status={lot.status}
            variant="compact"
          />

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => toggleCompare(lot.id)}
              aria-label={compared ? 'Remove from comparison' : 'Add to comparison'}
              aria-pressed={compared}
              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                compared
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E4FD6]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F233C]'
              }`}
            >
              {compared ? <Check className="h-3.5 w-3.5" /> : <Scale className="h-3.5 w-3.5" />}
              <span>{compared ? 'Added' : 'Compare'}</span>
            </button>

            <button
              type="button"
              onClick={() => toggleWatchlist(lot.id)}
              aria-label={watched ? 'Remove from watchlist' : 'Add to watchlist'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                watched
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E4FD6]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F233C]'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${watched ? 'fill-current' : ''}`} />
            </button>

            <Link
              to={`/auction/${lot.id}`}
              className="inline-flex h-8 items-center gap-1 rounded-md bg-[#091729] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6] whitespace-nowrap"
            >
              <span>Inspect</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          </div>
        </div>
      </div>
    </article>
  );
};
