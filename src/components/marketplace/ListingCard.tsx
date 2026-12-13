import React from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Globe,
  Heart,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { MarketplaceListing } from '../../types';
import { useMarketplace } from '../../context/MarketplaceContext';
import { formatMoney } from '../../utils/formatters';
import { AssetVisual } from '../common/AssetVisual';

interface ListingCardProps {
  listing: MarketplaceListing;
  layout?: 'grid' | 'list';
}

export const ListingCard: React.FC<ListingCardProps> = ({ listing, layout = 'grid' }) => {
  const { isWatched, toggleWatchlist, isCompared, toggleCompare, monetizationSettings } =
    useMarketplace();
  const watched = isWatched(listing.id);
  const compared = isCompared(listing.id);
  const nowMs = Date.now();
  const isBoosted = Boolean(listing.boostedUntil && new Date(listing.boostedUntil).getTime() > nowMs);
  const isSponsored =
    Boolean(listing.isSponsored) &&
    (!listing.sponsoredUntil || new Date(listing.sponsoredUntil).getTime() > nowMs);
  const isFeatured =
    Boolean(listing.featured) &&
    (!listing.featuredUntil || new Date(listing.featuredUntil).getTime() > nowMs);
  const promoBadge = monetizationSettings.freeLaunchPhase
    ? null
    : isSponsored
    ? 'Sponsored'
    : isBoosted
    ? 'Boosted Top'
    : isFeatured
    ? 'Featured'
    : null;

  const hasNumericPrice = typeof listing.price === 'number' && listing.price > 0;
  const photoCount = Array.isArray(listing.images) ? listing.images.filter(Boolean).length : 0;
  const isExportReady =
    (listing.tradeTerms && listing.tradeTerms !== 'Local') ||
    (listing.currency && listing.currency !== 'INR') ||
    (listing.country && listing.country !== 'India');
  const displayPrice = formatMoney(listing.price, listing.currency || 'INR');

  if (layout === 'list') {
    return (
      <article className="group flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(9,23,41,0.04)] transition-all duration-200 hover:border-[#B68A2D]/60 hover:shadow-[0_12px_28px_-12px_rgba(9,23,41,0.14)] sm:flex-row">
        <Link
          to={`/listing/${listing.id}`}
          className="relative block aspect-[4/3] w-full shrink-0 overflow-hidden border-b border-[#E2E8F0] bg-[#F6F8FB] sm:aspect-auto sm:w-64 sm:border-b-0 sm:border-r"
        >
          <AssetVisual
            imageUrl={listing.images[0]}
            title={listing.title}
            motif={listing.visualMotif}
            auctionCode={listing.listingCode}
            hsnCode={listing.hsnCode}
            className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {promoBadge && (
            <span
              className={`absolute left-3 top-3 inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                isSponsored
                  ? 'bg-[#1E4FD6] text-white'
                  : 'border border-[#C9972C]/50 bg-[#091729] text-[#E5D1A4]'
              }`}
            >
              {promoBadge}
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleWatchlist(listing.id);
            }}
            aria-label={watched ? 'Remove from wishlist' : 'Add to wishlist'}
            aria-pressed={watched}
            title={watched ? 'Saved in Wishlist' : 'Add to Wishlist'}
            className={`absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors duration-150 ${
              watched
                ? 'border-[#C9972C] bg-[#FBF6EA] text-[#B68A2D]'
                : 'border-white/70 bg-white/95 text-[#64748B] hover:border-[#1E4FD6] hover:text-[#1E4FD6]'
            }`}
          >
            <Heart className={`h-4 w-4 ${watched ? 'fill-current' : ''}`} />
          </button>
        </Link>

        <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[#1E4FD6]">{listing.categoryName}</span>
                <span className="text-[#CBD5E1]">·</span>
                <span className="font-mono text-[11px] text-[#64748B]">{listing.listingCode}</span>
                {isExportReady && (
                  <>
                    <span className="text-[#CBD5E1]">·</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E4FD6]">
                      <Globe className="h-3 w-3" />
                      <span>{listing.tradeTerms && listing.tradeTerms !== 'Local' ? listing.tradeTerms : 'Export'}</span>
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => toggleCompare(listing.id)}
                aria-label={compared ? 'Remove from compare' : 'Add to compare'}
                aria-pressed={compared}
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold transition-colors ${
                  compared
                    ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E4FD6]'
                    : 'border-[#E2E8F0] text-[#64748B] hover:border-[#2563EB]/40 hover:text-[#0F233C]'
                }`}
              >
                {compared ? <Check className="h-3 w-3" /> : <Scale className="h-3 w-3" />}
                <span>{compared ? 'Comparing' : 'Compare'}</span>
              </button>
            </div>

            <Link to={`/listing/${listing.id}`} className="mt-2 block">
              <h3 className="font-display text-base font-bold leading-snug text-[#091729] transition-colors group-hover:text-[#1E4FD6] line-clamp-2">
                {listing.title}
              </h3>
            </Link>

            {listing.description && (
              <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] line-clamp-2">
                {listing.description}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#64748B]">
              <span>
                Qty:{' '}
                <strong className="font-mono text-[#0F172A] tabular-nums">
                  {listing.quantity} {listing.unit}
                </strong>
              </span>
              {listing.moq && listing.moq > 1 && (
                <span>
                  MOQ:{' '}
                  <strong className="font-mono text-[#0F172A] tabular-nums">
                    {listing.moq} {listing.unit}
                  </strong>
                </span>
              )}
              <span>
                Condition: <strong className="text-[#0F172A]">{listing.condition}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#64748B]" />
                <span>
                  {listing.city}, {listing.country && listing.country !== 'India' ? listing.country : listing.state}
                </span>
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-col justify-between gap-3 border-t border-[#E2E8F0] pt-3 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-baseline gap-2">
                <p className="font-mono text-lg font-bold text-[#091729] tabular-nums">
                  {hasNumericPrice ? displayPrice : 'Price on Request'}
                </p>
                <span className="text-[11px] font-medium text-[#64748B]">
                  {hasNumericPrice
                    ? `${listing.priceUnit} · ${listing.negotiable ? 'Negotiable' : 'Fixed'}`
                    : 'Direct Quote'}
                </span>
              </div>
              <Link
                to={`/seller/${listing.sellerId}`}
                className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] hover:text-[#1E4FD6]"
              >
                {listing.sellerVerified && (
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0 text-[#B68A2D]"
                    aria-label="Verified Seller"
                  />
                )}
                <span className="truncate">{listing.sellerCompany}</span>
                {listing.sellerVerified && (
                  <span className="text-[11px] font-semibold text-[#B68A2D]">· Verified</span>
                )}
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                to={`/listing/${listing.id}`}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#091729] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6] whitespace-nowrap"
              >
                View Details
              </Link>
              <Link
                to={`/listing/${listing.id}#inquiry`}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#1E4FD6] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
              >
                <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                <span>Send Enquiry</span>
              </Link>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(9,23,41,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B68A2D]/60 hover:shadow-[0_14px_28px_-12px_rgba(9,23,41,0.14)]">
      {/* 4:3 Photo Frame */}
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#E2E8F0] bg-[#F6F8FB]">
        <Link to={`/listing/${listing.id}`} className="block h-full w-full">
          <AssetVisual
            imageUrl={listing.images[0]}
            title={listing.title}
            motif={listing.visualMotif}
            auctionCode={listing.listingCode}
            hsnCode={listing.hsnCode}
            className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>

        {promoBadge ? (
          <span
            className={`pointer-events-none absolute left-3 top-3 inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
              isSponsored
                ? 'bg-[#1E4FD6] text-white'
                : 'border border-[#C9972C]/50 bg-[#091729] text-[#E5D1A4]'
            }`}
          >
            {promoBadge}
          </span>
        ) : isExportReady ? (
          <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-md border border-[#C9972C]/40 bg-[#091729]/90 px-2 py-0.5 text-[10.5px] font-semibold text-[#E5D1A4]">
            <Globe className="h-3 w-3 text-[#C9972C]" />
            <span>{listing.tradeTerms && listing.tradeTerms !== 'Local' ? listing.tradeTerms : 'Export'}</span>
          </span>
        ) : null}

        <button
          type="button"
          onClick={() => toggleWatchlist(listing.id)}
          aria-label={watched ? 'Remove from wishlist' : 'Add to wishlist'}
          aria-pressed={watched}
          title={watched ? 'Saved in Wishlist' : 'Add to Wishlist'}
          className={`absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors duration-150 ${
            watched
              ? 'border-[#C9972C] bg-[#FBF6EA] text-[#B68A2D]'
              : 'border-white/75 bg-white/95 text-[#64748B] hover:border-[#1E4FD6] hover:text-[#1E4FD6]'
          }`}
        >
          <Heart className={`h-4 w-4 ${watched ? 'fill-current' : ''}`} />
        </button>

        {photoCount > 1 && (
          <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-[#091729]/85 px-2 py-0.5 font-mono text-[10px] font-medium text-white">
            <ImageIcon className="h-3 w-3" />
            <span>{photoCount}</span>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        {/* Category & Compare Toggle */}
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold text-[#1E4FD6]">
            {listing.categoryName}
          </span>
          <button
            type="button"
            onClick={() => toggleCompare(listing.id)}
            aria-label={compared ? 'Remove from compare' : 'Add to compare'}
            aria-pressed={compared}
            title={compared ? 'Remove from Compare' : 'Compare specifications'}
            className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold transition-colors ${
              compared
                ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E4FD6]'
                : 'border-[#E2E8F0] text-[#64748B] hover:border-[#2563EB]/40 hover:bg-[#F8FAFC] hover:text-[#0F233C]'
            }`}
          >
            {compared ? <Check className="h-3 w-3" /> : <Scale className="h-3 w-3" />}
            <span>{compared ? 'Added' : 'Compare'}</span>
          </button>
        </div>

        {/* Product Title */}
        <Link to={`/listing/${listing.id}`} className="mt-2 block">
          <h3 className="font-display text-[15px] font-bold leading-snug text-[#091729] transition-colors group-hover:text-[#1E4FD6] line-clamp-2">
            {listing.title}
          </h3>
        </Link>

        {/* Price Baseline */}
        <div className="mt-2.5 flex items-baseline justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
          <p className="font-mono text-[17px] font-bold leading-tight text-[#091729] tabular-nums">
            {hasNumericPrice ? displayPrice : 'Price on Request'}
          </p>
          <p className="truncate text-[11px] font-medium text-[#64748B]">
            {hasNumericPrice ? (
              <>
                {listing.priceUnit} ·{' '}
                <span className={listing.negotiable ? 'text-[#1E4FD6]' : 'text-[#334155]'}>
                  {listing.negotiable ? 'Negotiable' : 'Fixed'}
                </span>
              </>
            ) : (
              <span>Direct Quote</span>
            )}
          </p>
        </div>

        {/* Clean Specification Metadata */}
        <dl className="mt-2.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#64748B]">Quantity / MOQ</dt>
            <dd className="font-mono font-semibold text-[#0F172A] tabular-nums">
              {listing.quantity} {listing.unit}
              {listing.moq && listing.moq > 1 ? ` (MOQ ${listing.moq})` : ''}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#64748B]">Condition</dt>
            <dd className="truncate font-medium text-[#0F172A]">{listing.condition}</dd>
          </div>
          {(listing.manufacturer || listing.supplierType) && (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#64748B]">
                {listing.manufacturer ? 'Make' : 'Supplier Type'}
              </dt>
              <dd className="truncate font-medium text-[#0F172A]">
                {listing.manufacturer || listing.supplierType}
              </dd>
            </div>
          )}
          <div className="flex items-center gap-1.5 pt-0.5 text-[#64748B]">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
            <span className="truncate">
              {listing.city}, {listing.country && listing.country !== 'India' ? listing.country : listing.state}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <Link
              to={`/seller/${listing.sellerId}`}
              className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-[#0F172A] hover:text-[#1E4FD6]"
            >
              {listing.sellerVerified && (
                <ShieldCheck
                  className="h-3.5 w-3.5 shrink-0 text-[#B68A2D]"
                  aria-label="Verified Supplier"
                />
              )}
              <span className="truncate">{listing.sellerCompany}</span>
            </Link>
            {listing.sellerVerified && (
              <span className="shrink-0 text-[11px] font-semibold text-[#B68A2D]">
                Verified
              </span>
            )}
          </div>
        </dl>

        {/* Card Footer: View Details & Send Enquiry */}
        <div className="mt-auto pt-4">
          <div className="grid grid-cols-2 gap-2 border-t border-[#E2E8F0] pt-3">
            <Link
              to={`/listing/${listing.id}`}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#091729] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6] whitespace-nowrap"
            >
              View Details
            </Link>
            <Link
              to={`/listing/${listing.id}#inquiry`}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#1E4FD6] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0" />
              <span>Send Enquiry</span>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
};
