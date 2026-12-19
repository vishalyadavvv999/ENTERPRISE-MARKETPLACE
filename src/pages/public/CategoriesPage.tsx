import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search, X } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { PRIMARY_CATEGORY_GROUPS } from '../../data/categories';
import { AssetVisual } from '../../components/common/AssetVisual';
import { ScrollReveal } from '../../components/common/MotionPrimitives';

export const CategoriesPage: React.FC = () => {
  const { categories, listings, auctions } = useMarketplace();
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [categoryQuery, setCategoryQuery] = useState<string>('');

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

  const visibleCategories = useMemo(() => {
    const q = categoryQuery.trim().toLowerCase();
    return categories.filter((c) => {
      if (selectedGroup !== 'all' && c.primaryGroup !== selectedGroup) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        (c.primaryGroup || '').toLowerCase().includes(q) ||
        c.shortDesc.toLowerCase().includes(q) ||
        c.hsnChapter.toLowerCase().includes(q) ||
        c.featuredSubcategories.some((sub) => sub.toLowerCase().includes(q))
      );
    });
  }, [categories, selectedGroup, categoryQuery]);

  return (
    <div className="min-h-screen bg-[#F4F6F9] py-12">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="border-b border-[#E2E8F0] pb-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1E4FD6]">
                GLOBAL E-MARKETPLACE · Direct B2B Catalogue
              </p>
              <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F233C]">
                {PRIMARY_CATEGORY_GROUPS.length} Main Categories · {categories.length} Product Verticals
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[#64748B]">
                All 29 original industrial categories are preserved alongside 8 expanded B2B sectors
                across {PRIMARY_CATEGORY_GROUPS.length} main categories. Sellers may also post custom
                product names, specifications, and subcategories under{' '}
                <Link
                  to="/marketplace?category=miscellaneous-products"
                  className="font-semibold text-[#1E4FD6] hover:underline"
                >
                  Any Other Products
                </Link>
                .
              </p>
            </div>

            <div className="relative w-full lg:w-80">
              <label htmlFor="category-directory-search" className="sr-only">
                Filter industrial categories
              </label>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                id="category-directory-search"
                type="search"
                value={categoryQuery}
                onChange={(e) => setCategoryQuery(e.target.value)}
                placeholder="Filter by category, material, or HSN..."
                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-9 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1E4FD6] focus:outline-none"
              />
              {categoryQuery && (
                <button
                  type="button"
                  onClick={() => setCategoryQuery('')}
                  aria-label="Clear category filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F233C]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedGroup('all')}
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                selectedGroup === 'all'
                  ? 'border-[#0F233C] bg-[#0F233C] text-white'
                  : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#1E4FD6]'
              }`}
            >
              All {PRIMARY_CATEGORY_GROUPS.length} Main Categories
            </button>
            {PRIMARY_CATEGORY_GROUPS.map((group) => (
              <button
                key={group}
                type="button"
                onClick={() => setSelectedGroup(group)}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  selectedGroup === group
                    ? 'border-[#1E4FD6] bg-[#1E4FD6] text-white'
                    : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#1E4FD6]'
                }`}
              >
                {group}
              </button>
            ))}
          </div>

          {selectedGroup !== 'all' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DCE3ED] bg-white px-4 py-2.5 text-xs">
              <span className="font-medium text-[#334155]">
                Showing <strong className="text-[#0F233C]">{visibleCategories.length}</strong>{' '}
                {visibleCategories.length === 1 ? 'category' : 'categories'} under{' '}
                <strong className="text-[#0F233C]">{selectedGroup}</strong>
              </span>
              <Link
                to={`/marketplace?group=${encodeURIComponent(selectedGroup)}`}
                className="inline-flex items-center gap-1 font-semibold text-[#1E4FD6] hover:underline"
              >
                <span>Browse All {selectedGroup} Products</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>

        {visibleCategories.length === 0 ? (
          <div className="mt-8 rounded-xl border border-[#E2E8F0] bg-white p-10 text-center">
            <p className="text-sm font-semibold text-[#0F233C]">
              No categories matched &ldquo;{categoryQuery}&rdquo;
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Try a broader term or reset filters — misc. items can also be listed under{' '}
              <Link
                to="/marketplace?category=miscellaneous-products"
                className="font-semibold text-[#1E4FD6] hover:underline"
              >
                Other Products / Miscellaneous Products
              </Link>
              .
            </p>
            <button
              type="button"
              onClick={() => {
                setCategoryQuery('');
                setSelectedGroup('all');
              }}
              className="mt-4 rounded-lg bg-[#0F233C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
            >
              Show All {categories.length} Categories
            </button>
          </div>
        ) : (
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
                className="group flex flex-col overflow-hidden rounded-md border border-[#E2E8F0] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1E4FD6]/50 hover:shadow-[0_12px_28px_-14px_rgba(16,36,58,0.16)]"
              >
                <Link
                  to={`/marketplace?category=${cat.slug}`}
                  className="block aspect-[16/10] w-full overflow-hidden border-b border-[#E2E8F0]"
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
                      <span className="font-mono text-[#64748B]">HSN {cat.hsnChapter}</span>
                      <span className="font-mono font-semibold text-[#1E4FD6] tabular-nums">
                        {activeAds} {activeAds === 1 ? 'Product' : 'Products'}
                        {officialLots > 0 ? ` · ${officialLots} Auction` : ''}
                      </span>
                    </div>

                    {cat.primaryGroup && (
                      <p className="mt-2 text-[11px] font-semibold text-[#64748B]">
                        {cat.primaryGroup}
                      </p>
                    )}

                    <h2 className="mt-1 font-display text-base font-bold text-[#0F233C] group-hover:text-[#1E4FD6]">
                      {cat.name}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                      {cat.shortDesc}
                    </p>

                    <div className="mt-3 border-t border-[#E2E8F0] pt-3">
                      <p className="text-[11px] font-medium text-[#64748B]">Key Materials:</p>
                      <p className="mt-1 text-xs text-[#0F172A]">
                        {cat.featuredSubcategories.join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5">
                    <Link
                      to={`/marketplace?category=${cat.slug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4FD6] hover:underline"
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
        )}
      </div>
    </div>
  );
};
