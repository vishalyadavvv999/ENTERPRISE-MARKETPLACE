import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { PRIMARY_CATEGORY_GROUPS } from '../../data/categories';
import { AssetVisual } from '../../components/common/AssetVisual';
import { ScrollReveal } from '../../components/common/MotionPrimitives';

export const CategoriesPage: React.FC = () => {
  const { categories, listings, auctions } = useMarketplace();
  const [selectedGroup, setSelectedGroup] = useState<string>('all');

  const activeApprovedListings = useMemo(() => {
    const nowMs = Date.now();
    return listings.filter(
      (l) =>
        !l.isDeleted &&
        l.status === 'active' &&
        (l.moderationStatus || 'approved') === 'approved' &&
        (!l.expiresAt || Date.parse(l.expiresAt) >= nowMs)
    );
  }, [listings]);

  const visibleCategories =
    selectedGroup === 'all'
      ? categories
      : categories.filter((c) => c.primaryGroup === selectedGroup);

  return (
    <div className="min-h-screen bg-[#F5F7FA] py-12">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="border-b border-[#E5EAF0] pb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2457C5]">
            GLOBAL E-MARKETPLACE · Direct B2B Catalogue
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#10243A]">
            {categories.length} Industrial Buy &amp; Sell Categories
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#667085]">
            Browse all {categories.length} specialized industrial scrap, non-ferrous metal,
            machinery, commercial vehicle, electrical, and factory equipment verticals — direct
            buyer-to-seller contact with transparent specifications.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedGroup('all')}
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                selectedGroup === 'all'
                  ? 'border-[#10243A] bg-[#10243A] text-white'
                  : 'border-[#E5EAF0] bg-white text-[#172B43] hover:border-[#2457C5]'
              }`}
            >
              All 12 Industry Groups
            </button>
            {PRIMARY_CATEGORY_GROUPS.map((group) => (
              <button
                key={group}
                type="button"
                onClick={() => setSelectedGroup(group)}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  selectedGroup === group
                    ? 'border-[#2457C5] bg-[#2457C5] text-white'
                    : 'border-[#E5EAF0] bg-white text-[#172B43] hover:border-[#2457C5]'
                }`}
              >
                {group}
              </button>
            ))}
          </div>
        </div>

        <ScrollReveal className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {visibleCategories.map((cat) => {
            const activeAds = activeApprovedListings.filter(
              (l) => l.categorySlug === cat.slug
            ).length;
            const officialLots = auctions.filter(
              (a) => a.categorySlug === cat.slug && a.status !== 'pending_approval'
            ).length;

            return (
              <div
                key={cat.id}
                className="group flex flex-col overflow-hidden rounded-md border border-[#E5EAF0] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#2457C5]/50 hover:shadow-[0_12px_28px_-14px_rgba(16,36,58,0.16)]"
              >
                <Link
                  to={`/marketplace?category=${cat.slug}`}
                  className="block aspect-[16/10] w-full overflow-hidden border-b border-[#E5EAF0]"
                >
                  <AssetVisual
                    imageUrl={cat.imageUrl}
                    title={cat.name}
                    motif={cat.motif}
                    auctionCode={`HSN ${cat.hsnChapter.slice(0, 4)}`}
                    className="h-full w-full"
                  />
                </Link>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-[#667085]">HSN {cat.hsnChapter}</span>
                      <span className="font-mono font-semibold text-[#2457C5] tabular-nums">
                        {activeAds} {activeAds === 1 ? 'Product' : 'Products'}
                        {officialLots > 0 ? ` · ${officialLots} Auction` : ''}
                      </span>
                    </div>

                    {cat.primaryGroup && (
                      <p className="mt-2 text-[11px] font-semibold text-[#667085]">
                        {cat.primaryGroup}
                      </p>
                    )}

                    <h2 className="mt-1 font-display text-base font-bold text-[#10243A] group-hover:text-[#2457C5]">
                      {cat.name}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#667085]">
                      {cat.shortDesc}
                    </p>

                    <div className="mt-3 border-t border-[#E5EAF0] pt-3">
                      <p className="text-[11px] font-medium text-[#667085]">Key Materials:</p>
                      <p className="mt-1 text-xs text-[#172B43]">
                        {cat.featuredSubcategories.join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5">
                    <Link
                      to={`/marketplace?category=${cat.slug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2457C5] hover:underline"
                    >
                      <span>Browse {cat.name}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </ScrollReveal>
      </div>
    </div>
  );
};
