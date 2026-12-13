import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, Download, ExternalLink, FileText, Search } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { AuctionCard } from '../../components/marketplace/AuctionCard';
import { DemoBanner } from '../../components/common/DemoBanner';
import { downloadTextFile, generateAuctionCatalogueText } from '../../utils/formatters';

export const UpcomingAuctionsPage: React.FC = () => {
  const { auctions, siteConfig } = useMarketplace();
  const externalAuctionUrl = siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in';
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
    <div className="min-h-screen bg-[#F4F6F9] py-10">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-6 md:flex-row md:items-end">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#1E4FD6]">
              <Calendar className="h-3.5 w-3.5 text-[#1E4FD6]" />
              <span>Official Scheduled Auctions &amp; Approved Catalogues</span>
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F233C]">
              Upcoming Industrial E-Auctions
            </h1>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Download official auction catalogues or spec sheets, coordinate yard inspections, and
              review STC terms prior to bidding on globaleauctions.in.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
              <Search className="h-4 w-4 shrink-0 text-[#64748B]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search upcoming lots..."
                className="w-full sm:w-52 text-sm text-[#0F172A] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/auctions"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0F233C] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6] whitespace-nowrap"
              >
                <span>Official Auctions Hub</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#93C5FD]" />
              </Link>
              <a
                href={externalAuctionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6] whitespace-nowrap"
              >
                <span>globaleauctions.in</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#1E4FD6]" />
              </a>
            </div>
          </div>
        </div>

        <DemoBanner className="my-6 rounded-lg" />

        {upcomingLots.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#64748B]">
            No upcoming auction lots match your search filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {upcomingLots.map((lot) => (
              <div key={lot.id} className="flex flex-col">
                <AuctionCard lot={lot} />
                {lot.catalogueFileUrl ? (
                  <a
                    href={lot.catalogueFileUrl}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#1E4FD6] transition-colors hover:bg-[#F4F6F9]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      Download Original Catalogue ({lot.catalogueFileName || 'Document'})
                    </span>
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
                    className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#1E4FD6]" />
                    <span>Download Lot Spec Sheet ({lot.auctionCode})</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
