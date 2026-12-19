import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  Clock,
  FolderOpen,
  Gavel,
  Globe,
  MapPin,
  Package,
  Search as SearchIcon,
  X,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { INDUSTRIAL_HUB_CITIES } from '../../data/categories';
import { formatINR, formatMoney } from '../../utils/formatters';
import { TRADE_COUNTRIES } from '../../utils/tradeUtils';

export interface SearchProps {
  variant?: 'navbar' | 'header' | 'mobile';
  onNavigate?: () => void;
}

type SearchResultEntry =
  | { type: 'category'; id: string; slug: string; name: string }
  | {
      type: 'listing';
      id: string;
      code: string;
      title: string;
      categoryName: string;
      city: string;
      price: number;
      priceUnit: string;
    }
  | {
      type: 'auction';
      id: string;
      code: string;
      title: string;
      categoryName: string;
      currentBid: number;
      status: string;
    };

export const Search: React.FC<SearchProps> = ({
  variant = 'navbar',
  onNavigate,
}) => {
  const {
    categories,
    searchQuery,
    setSearchQuery,
    searchListings,
    searchAuctions,
    recentSearches,
    savedSearches,
    recordSearch,
    toggleSavedSearch,
  } = useMarketplace();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const trimmed = searchQuery.trim();

  const matchingCategories = useMemo(() => {
    if (!trimmed) return [];
    const q = trimmed.toLowerCase();
    return categories
      .filter(
        (cat) =>
          cat.name.toLowerCase().includes(q) ||
          cat.slug.toLowerCase().includes(q) ||
          (cat.primaryGroup || '').toLowerCase().includes(q) ||
          cat.hsnChapter.toLowerCase().includes(q) ||
          cat.featuredSubcategories.some((s) => s.toLowerCase().includes(q))
      )
      .slice(0, 3);
  }, [categories, trimmed]);

  const matchingCities = useMemo(() => {
    if (!trimmed) return [];
    const q = trimmed.toLowerCase();
    return INDUSTRIAL_HUB_CITIES.filter(
      (c) => c.city.toLowerCase().includes(q) || c.state.toLowerCase().includes(q)
    ).slice(0, 3);
  }, [trimmed]);

  const matchingCountries = useMemo(() => {
    if (!trimmed) return [];
    const q = trimmed.toLowerCase();
    return TRADE_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase() === q ||
        c.region.toLowerCase().includes(q)
    ).slice(0, 3);
  }, [trimmed]);

  const matchingListings = useMemo(() => {
    if (!trimmed) return [];
    return searchListings(trimmed).slice(0, 5);
  }, [searchListings, trimmed]);

  const matchingAuctions = useMemo(() => {
    if (!trimmed) return [];
    return searchAuctions(trimmed).slice(0, 3);
  }, [searchAuctions, trimmed]);

  const flatResults: SearchResultEntry[] = useMemo(() => {
    const entries: SearchResultEntry[] = [];
    for (const cat of matchingCategories) {
      entries.push({ type: 'category', id: cat.id, slug: cat.slug, name: cat.name });
    }
    for (const lst of matchingListings) {
      entries.push({
        type: 'listing',
        id: lst.id,
        code: lst.listingCode,
        title: lst.title,
        categoryName: lst.categoryName,
        city: lst.city,
        price: lst.price,
        priceUnit: lst.priceUnit,
      });
    }
    for (const lot of matchingAuctions) {
      entries.push({
        type: 'auction',
        id: lot.id,
        code: lot.auctionCode,
        title: lot.title,
        categoryName: lot.categoryName,
        currentBid: lot.currentBid,
        status: lot.status,
      });
    }
    return entries;
  }, [matchingCategories, matchingListings, matchingAuctions]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [trimmed]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (variant !== 'navbar' && variant !== 'header') return;
    const handleGlobalShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', handleGlobalShortcut);
    return () => window.removeEventListener('keydown', handleGlobalShortcut);
  }, [variant]);

  const goToUrl = (url: string, queryToRecord?: string) => {
    if (queryToRecord) {
      recordSearch(queryToRecord);
    } else if (trimmed) {
      recordSearch(trimmed);
    }
    setOpen(false);
    setActiveIndex(-1);
    onNavigate?.();
    navigate(url);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeIndex >= 0 && flatResults[activeIndex]) {
      const selected = flatResults[activeIndex];
      if (selected.type === 'category') {
        goToUrl(`/marketplace?category=${encodeURIComponent(selected.slug)}`, selected.name);
      } else if (selected.type === 'listing') {
        goToUrl(`/listing/${selected.id}`, selected.title);
      } else {
        goToUrl(`/auction/${selected.id}`, selected.title);
      }
      return;
    }

    if (trimmed) {
      goToUrl(`/marketplace?q=${encodeURIComponent(trimmed)}`, trimmed);
    } else {
      goToUrl('/marketplace');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!open || flatResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatResults.length - 1 : prev - 1));
    }
  };

  const isSavedCurrent =
    trimmed.length > 0 &&
    savedSearches.some((q) => q.toLowerCase() === trimmed.toLowerCase());

  return (
    <div
      ref={containerRef}
      className={`relative ${
        variant === 'mobile'
          ? 'w-full'
          : variant === 'header'
          ? 'w-full'
          : 'w-56 xl:w-64'
      }`}
    >
      <form onSubmit={handleSubmit} role="search" aria-label="Global marketplace search">
        {variant === 'header' ? (
          <div className="flex h-10 w-full items-center overflow-hidden rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] shadow-[0_1px_2px_rgba(9,23,41,0.04)] transition-all duration-150 focus-within:border-[#1E4FD6] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1E4FD6]/15">
            <SearchIcon className="ml-3.5 h-4 w-4 shrink-0 text-[#64748B]" />
            <input
              ref={inputRef}
              type="search"
              value={searchQuery}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search products, manufacturers, specs, categories, countries..."
              aria-label="Search products, manufacturers, specifications, categories, cities, countries, or official auctions"
              aria-expanded={open}
              aria-autocomplete="list"
              className="h-full w-full bg-transparent px-3 text-[13px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear search query"
                className="mr-1.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#64748B] hover:text-[#0F233C]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="pointer-events-none mr-2 hidden rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#64748B] xl:inline-block">
                ⌘K
              </kbd>
            )}
            <button
              type="submit"
              className="inline-flex h-full shrink-0 items-center justify-center gap-1.5 bg-[#091729] px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#1E4FD6] whitespace-nowrap"
            >
              <span>Search</span>
            </button>
          </div>
        ) : (
          <div className="relative flex items-center">
            <SearchIcon className="pointer-events-none absolute left-3 h-4 w-4 text-[#64748B]" />
            <input
              ref={inputRef}
              type="search"
              value={searchQuery}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search products, specs, brands..."
              aria-label="Search products, manufacturers, specifications, categories, cities, countries, or official auctions"
              aria-expanded={open}
              aria-autocomplete="list"
              className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-8 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-colors focus:border-[#2563EB] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear search query"
                className="absolute right-2.5 text-[#64748B] hover:text-[#0F233C]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              variant === 'navbar' && (
                <kbd className="pointer-events-none absolute right-2 hidden rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#64748B] xl:inline-block">
                  ⌘K
                </kbd>
              )
            )}
          </div>
        )}
      </form>

      {/* Empty-query smart dropdown: recent & saved searches */}
      {open && !trimmed && (recentSearches.length > 0 || savedSearches.length > 0) && (
        <div
          className={`absolute z-50 mt-2 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-xl ${
            variant === 'mobile' || variant === 'header'
              ? 'left-0 right-0'
              : 'right-0 w-[380px] max-w-[92vw]'
          }`}
        >
          <div className="divide-y divide-[#E2E8F0] p-2">
            {savedSearches.length > 0 && (
              <div className="pb-2">
                <p className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                  Saved Searches
                </p>
                <div className="space-y-0.5">
                  {savedSearches.slice(0, 4).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        setSearchQuery(q);
                        goToUrl(`/marketplace?q=${encodeURIComponent(q)}`, q);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F4F6F9]"
                    >
                      <Bookmark className="h-3.5 w-3.5 text-[#1E4FD6]" />
                      <span className="truncate">{q}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {recentSearches.length > 0 && (
              <div className="pt-2">
                <p className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                  Recent Searches
                </p>
                <div className="space-y-0.5">
                  {recentSearches.slice(0, 5).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        setSearchQuery(q);
                        goToUrl(`/marketplace?q=${encodeURIComponent(q)}`, q);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-[#64748B] hover:bg-[#F4F6F9] hover:text-[#0F172A]"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span className="truncate">{q}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {open && trimmed && (
        <div
          className={`absolute z-50 mt-2 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-xl ${
            variant === 'mobile' || variant === 'header'
              ? 'left-0 right-0'
              : 'right-0 w-[440px] max-w-[92vw]'
          }`}
        >
          {flatResults.length === 0 && matchingCities.length === 0 && matchingCountries.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <p className="text-xs font-medium text-[#0F172A]">
                No products, categories, or catalogues match &ldquo;{trimmed}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => goToUrl(`/marketplace?q=${encodeURIComponent(trimmed)}`, trimmed)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#1E4FD6] hover:underline"
              >
                <span>Search full Marketplace</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="max-h-[440px] divide-y divide-[#E2E8F0] overflow-y-auto">
              {matchingCategories.length > 0 && (
                <div className="p-2">
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold text-[#64748B]">
                    Categories
                  </p>
                  <div className="space-y-0.5">
                    {matchingCategories.map((cat, idx) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          goToUrl(`/marketplace?category=${encodeURIComponent(cat.slug)}`, cat.name)
                        }
                        className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs ${
                          activeIndex === idx
                            ? 'bg-[#EFF6FF] text-[#1E4FD6]'
                            : 'text-[#0F172A] hover:bg-[#F4F6F9]'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate font-medium">
                          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                          <span className="truncate">{cat.name}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchingCities.length > 0 && (
                <div className="p-2">
                  <p className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                    Industrial Hubs
                  </p>
                  <div className="flex flex-wrap gap-1.5 px-2 py-1">
                    {matchingCities.map((c) => (
                      <button
                        key={c.city}
                        type="button"
                        onClick={() =>
                          goToUrl(`/marketplace?city=${encodeURIComponent(c.city)}`, c.city)
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:border-[#2563EB]"
                      >
                        <MapPin className="h-3 w-3 text-[#1E4FD6]" />
                        {c.city}, {c.state}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchingCountries.length > 0 && (
                <div className="p-2">
                  <p className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                    Countries &amp; Trade Regions
                  </p>
                  <div className="flex flex-wrap gap-1.5 px-2 py-1">
                    {matchingCountries.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() =>
                          goToUrl(`/marketplace?country=${encodeURIComponent(c.name)}`, c.name)
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:border-[#2563EB]"
                      >
                        <Globe className="h-3 w-3 text-[#1E4FD6]" />
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchingListings.length > 0 && (
                <div className="p-2">
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold text-[#64748B]">
                    Marketplace Products
                  </p>
                  <div className="space-y-0.5">
                    {matchingListings.map((lst, idx) => {
                      const flatIdx = matchingCategories.length + idx;
                      return (
                        <button
                          key={lst.id}
                          type="button"
                          onClick={() => goToUrl(`/listing/${lst.id}`, lst.title)}
                          className={`flex w-full items-start justify-between gap-3 rounded-md px-2.5 py-2 text-left ${
                            activeIndex === flatIdx ? 'bg-[#EFF6FF]' : 'hover:bg-[#F4F6F9]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-[11px]">
                              <Package className="h-3 w-3 shrink-0 text-[#1E4FD6]" />
                              <span className="font-mono font-semibold text-[#1E4FD6]">
                                {lst.listingCode}
                              </span>
                              <span className="text-[#94A3B8]">·</span>
                              <span className="truncate text-[#64748B]">
                                {lst.city}
                                {lst.country && lst.country !== 'India' ? `, ${lst.country}` : ''}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs font-semibold text-[#0F172A]">
                              {lst.title}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-mono text-xs font-semibold text-[#0F233C] tabular-nums">
                              {lst.price > 0
                                ? formatMoney(lst.price, lst.currency || 'INR')
                                : 'Price on Request'}
                            </p>
                            <p className="text-[10px] text-[#64748B]">{lst.priceUnit}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchingAuctions.length > 0 && (
                <div className="p-2">
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold text-[#64748B]">
                    Official E-Auction Catalogues
                  </p>
                  <div className="space-y-0.5">
                    {matchingAuctions.map((lot, idx) => {
                      const flatIdx = matchingCategories.length + matchingListings.length + idx;
                      return (
                        <button
                          key={lot.id}
                          type="button"
                          onClick={() => goToUrl(`/auction/${lot.id}`, lot.title)}
                          className={`flex w-full items-start justify-between gap-3 rounded-md px-2.5 py-2 text-left ${
                            activeIndex === flatIdx ? 'bg-[#EFF6FF]' : 'hover:bg-[#F4F6F9]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-[11px]">
                              <Gavel className="h-3 w-3 shrink-0 text-[#0F233C]" />
                              <span className="font-mono font-semibold text-[#0F233C]">
                                {lot.auctionCode}
                              </span>
                              <span className="text-[#94A3B8]">·</span>
                              <span className="truncate text-[#64748B]">{lot.categoryName}</span>
                            </div>
                            <p className="mt-0.5 truncate text-xs font-semibold text-[#0F172A]">
                              {lot.title}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-mono text-xs font-semibold text-[#0F233C] tabular-nums">
                              {formatINR(lot.currentBid)}
                            </p>
                            <p className="text-[10px] capitalize text-[#64748B]">{lot.status}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 bg-[#F8FAFC] p-2">
                <button
                  type="button"
                  onClick={() => goToUrl(`/marketplace?q=${encodeURIComponent(trimmed)}`, trimmed)}
                  className="flex flex-1 items-center justify-between rounded-md px-2.5 py-2 text-xs font-semibold text-[#1E4FD6] hover:bg-[#EFF6FF]"
                >
                  <span className="truncate">
                    View all results for &ldquo;{trimmed}&rdquo;
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleSavedSearch(trimmed)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold ${
                    isSavedCurrent
                      ? 'border-[#1E4FD6] bg-[#1E4FD6] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#0F233C] hover:border-[#2563EB]'
                  }`}
                >
                  <Bookmark className="h-3 w-3" />
                  <span>{isSavedCurrent ? 'Saved' : 'Save'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
