import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Download, Search, ArrowRight } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { AuctionCard } from '../../components/marketplace/AuctionCard';
import { DemoBanner } from '../../components/common/DemoBanner';

export const UpcomingAuctionsPage: React.FC = () => {
  const { auctions } = useMarketplace();
  const [query, setQuery] = useState('');

  const upcomingLots = useMemo(() => {
    const q = query.trim().toLowerCase();
    return auctions
      .filter((a) => a.status === 'upcoming')
      .filter((a) =>
        q
          ? `${a.title} ${a.auctionCode} ${a.categoryName} ${a.location} ${a.lotNumber || ''}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
  }, [auctions, query]);

  return (
    <div className="min-h-screen bg-[#F5F7FA] py-10">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5EAF0] pb-6 md:flex-row md:items-end">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#2457C5]">
              <Calendar className="h-3.5 w-3.5 text-[#F29D38]" />
              <span>Official Scheduled Auctions &amp; Approved Catalogues</span>
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#10243A]">
              Upcoming Industrial E-Auctions
            </h1>
            <p className="mt-1.5 text-sm text-[#667085]">
              Download original auction catalogues, schedule yard inspections, and complete EMD registration before bidding opens.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-[#E5EAF0] bg-white px-3 py-2">
              <Search className="h-4 w-4 text-[#667085]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search upcoming lots..."
                className="w-52 text-sm text-[#172B43] focus:outline-none"
              />
            </div>
            <Link
              to="/auctions"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#10243A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1A3554] whitespace-nowrap"
            >
              <span>Official Auctions Hub</span>
              <ArrowRight className="h-4 w-4 text-[#F29D38]" />
            </Link>
          </div>
        </div>

        <DemoBanner className="my-6 rounded-lg" />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {upcomingLots.map((lot) => (
            <div key={lot.id} className="flex flex-col">
              <AuctionCard lot={lot} />
              {lot.catalogueFileUrl && (
                <a
                  href={lot.catalogueFileUrl}
                  className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5EAF0] bg-white px-3 py-2 text-xs font-semibold text-[#2457C5] transition-colors hover:bg-[#F5F7FA]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    Download Original Catalogue ({lot.catalogueFileName || 'Document'})
                  </span>
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
