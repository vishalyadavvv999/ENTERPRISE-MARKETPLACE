import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, ExternalLink, Search } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { AuctionCard } from '../../components/marketplace/AuctionCard';
import { DemoBanner } from '../../components/common/DemoBanner';

export const LiveAuctionsPage: React.FC = () => {
  const { auctions, siteConfig } = useMarketplace();
  const externalAuctionUrl = siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in';
  const [query, setQuery] = useState('');

  const liveLots = useMemo(() => {
    const q = query.trim().toLowerCase();
    return auctions
      .filter((a) => a.status === 'live')
      .filter((a) =>
        q
          ? `${a.title} ${a.auctionCode} ${a.categoryName} ${a.location}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => new Date(a.closingDate).getTime() - new Date(b.closingDate).getTime());
  }, [auctions, query]);

  return (
    <div className="min-h-screen bg-[#F4F6F9] py-10">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#1E4FD6]">
              Official Global E-Auction Floor · {liveLots.length} Active Events
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F233C]">
              Live Official e-Auctions
            </h1>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Verified admin-scheduled official auction events. Official bidding executes via
              globaleauctions.in subject to KYC &amp; EMD terms.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
              <Search className="h-4 w-4 shrink-0 text-[#64748B]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter live lots..."
                className="w-full sm:w-52 text-sm text-[#0F172A] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/upcoming-auctions"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F4F6F9] whitespace-nowrap"
              >
                <span>Upcoming</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#1E4FD6]" />
              </Link>
              <a
                href={externalAuctionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0F233C] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6] whitespace-nowrap"
              >
                <span>globaleauctions.in</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#93C5FD]" />
              </a>
            </div>
          </div>
        </div>

        <DemoBanner className="my-6 rounded-lg" />

        {liveLots.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-12 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] text-[#1E4FD6]">
              <Calendar className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold text-[#0F233C]">
              No Live Auction Sessions Active Right Now
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-[#64748B]">
              GLOBAL E-AUCTION PRIVATE LIMITED displays strictly real, admin-scheduled auction
              sessions. Browse upcoming catalogues or trade directly on the 100% Free Buy &amp; Sell
              Marketplace.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/upcoming-auctions"
                className="rounded-lg bg-[#1E4FD6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1941B3]"
              >
                View Upcoming Auctions
              </Link>
              <Link
                to="/marketplace"
                className="rounded-lg border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F4F6F9]"
              >
                Browse Free Buy &amp; Sell Ads
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {liveLots.map((lot) => (
              <AuctionCard key={lot.id} lot={lot} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
