import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  Clock,
  GitCompareArrows,
  Heart,
  LogIn,
  Plus,
  Search,
  Store,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { ListingCard } from '../../components/marketplace/ListingCard';

export const SavedProductsPage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const {
    listings,
    watchlist,
    toggleWatchlist,
    compareIds,
    listingsLoading,
    savedSearches,
    recentSearches,
    toggleSavedSearch,
  } = useMarketplace();
  const [filterText, setFilterText] = useState('');
  const [newSearchTerm, setNewSearchTerm] = useState('');
  const [searchNotice, setSearchNotice] = useState('');

  const savedListings = useMemo(() => {
    const now = Date.now();
    const q = filterText.trim().toLowerCase();
    return listings.filter((item) => {
      if (!watchlist.includes(item.id)) return false;
      if (item.isDeleted || item.status !== 'active') return false;
      if ((item.moderationStatus || 'approved') !== 'approved') return false;
      if (item.expiresAt && Date.parse(item.expiresAt) < now) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q) ||
        item.sellerCompany.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q)
      );
    });
  }, [listings, watchlist, filterText]);

  const handleClearAll = () => {
    savedListings.forEach((item) => toggleWatchlist(item.id));
  };

  const handleSaveSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newSearchTerm.trim();
    if (!cleaned) return;
    const exists = savedSearches.some((s) => s.toLowerCase() === cleaned.toLowerCase());
    if (exists) {
      setSearchNotice(`"${cleaned}" is already in your saved searches.`);
      setNewSearchTerm('');
      return;
    }
    toggleSavedSearch(cleaned);
    setNewSearchTerm('');
    setSearchNotice(`Saved search "${cleaned}".`);
  };

  const unsavedRecentSearches = useMemo(
    () =>
      recentSearches.filter(
        (term) => !savedSearches.some((saved) => saved.toLowerCase() === term.toLowerCase())
      ),
    [recentSearches, savedSearches]
  );

  return (
    <div className="min-h-[75vh] bg-[#F4F6F9] py-8 sm:py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-5">
          <div>
            <p className="text-xs font-semibold text-[#1E4FD6]">Saved B2B Shortlist &amp; Searches</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-[#0F233C] sm:text-3xl">
              Saved Products &amp; Searches
            </h1>
            <p className="mt-1 text-sm text-[#64748B]">
              {isAuthenticated
                ? `Synced to ${user?.companyName || user?.name}'s account across sessions and devices.`
                : 'Manage saved searches locally in this browser, or sign in to sync your shortlist and searches across devices.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAuthenticated && savedListings.length > 0 && (
              <>
                <Link
                  to="/compare"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#1E4FD6] whitespace-nowrap"
                >
                  <GitCompareArrows className="h-4 w-4 text-[#1E4FD6]" />
                  <span className="tabular-nums">Compare ({compareIds.length}/3)</span>
                </Link>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Shortlist</span>
                </button>
              </>
            )}
            <Link
              to="/marketplace"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0F233C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6] whitespace-nowrap"
            >
              <Store className="h-4 w-4" />
              <span>Browse Marketplace</span>
            </Link>
          </div>
        </div>

        {!isAuthenticated ? (
          <div className="mx-auto mt-10 max-w-xl rounded-xl border border-[#E2E8F0] bg-white p-8 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1E4FD6]">
              <Heart className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold text-[#0F233C]">
              Sign In to View Your Wishlist
            </h2>
            <p className="mt-2 text-sm text-[#64748B]">
              Create a free business account or sign in to save industrial machinery, raw materials, and supplier listings across logins.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                to="/login"
                state={{ from: '/saved' }}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] px-5 text-sm font-semibold text-white hover:bg-[#183FA8] whitespace-nowrap"
              >
                <LogIn className="h-4 w-4" />
                <span>Sign In</span>
              </Link>
              <Link
                to="/register"
                state={{ from: '/saved' }}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#0F233C] bg-white px-5 text-sm font-semibold text-[#0F233C] hover:bg-[#0F233C]/5 whitespace-nowrap"
              >
                <UserPlus className="h-4 w-4" />
                <span>Register Free</span>
              </Link>
            </div>
          </div>
        ) : listingsLoading ? (
          <div className="mt-10 rounded-xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#64748B]">
            Loading your saved industrial products...
          </div>
        ) : watchlist.length === 0 ? (
          <div className="mx-auto mt-10 max-w-xl rounded-xl border border-[#E2E8F0] bg-white p-8 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F4F6F9] text-[#64748B]">
              <Heart className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold text-[#0F233C]">
              No Saved Products Yet
            </h2>
            <p className="mt-2 text-sm text-[#64748B]">
              Tap the heart icon on any industrial listing card or product details page to save it to your procurement shortlist.
            </p>
            <Link
              to="/marketplace"
              className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E4FD6] px-5 text-sm font-semibold text-white hover:bg-[#183FA8]"
            >
              <span>Explore Industrial Catalogue</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
              <p className="text-sm font-semibold text-[#0F233C] tabular-nums">
                {savedListings.length} saved product{savedListings.length === 1 ? '' : 's'}
              </p>
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter saved products..."
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-9 pr-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {savedListings.length === 0 ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
                No saved products match &ldquo;{filterText}&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {savedListings.map((listing) => (
                  <ListingCard key={listing.id} listing={listing} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Saved Searches & Recent Searches */}
        <section
          aria-labelledby="saved-searches-heading"
          className="mt-10 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A5912]">
                <Bookmark className="h-3.5 w-3.5" />
                <span>Procurement Shortcuts</span>
              </div>
              <h2
                id="saved-searches-heading"
                className="mt-1 font-display text-lg font-bold text-[#0F233C] sm:text-xl"
              >
                Saved Searches ({savedSearches.length})
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {isAuthenticated
                  ? 'Re-run frequent product searches in one click. Changes sync automatically with your account.'
                  : 'Saved searches are stored in this browser. Sign in to sync them across devices.'}
              </p>
            </div>

            <form
              onSubmit={handleSaveSearchSubmit}
              className="flex w-full max-w-md items-center gap-2"
            >
              <label htmlFor="new-saved-search" className="sr-only">
                Save a search keyword
              </label>
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <input
                  id="new-saved-search"
                  type="text"
                  value={newSearchTerm}
                  onChange={(e) => {
                    setNewSearchTerm(e.target.value);
                    if (searchNotice) setSearchNotice('');
                  }}
                  placeholder="e.g. CNC Lathe, Copper Scrap, Transformer"
                  className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-9 pr-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={!newSearchTerm.trim()}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#183FA8] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Save Search</span>
              </button>
            </form>
          </div>

          {searchNotice && (
            <p role="status" className="mt-3 text-xs font-medium text-[#1E4FD6]">
              {searchNotice}
            </p>
          )}

          {savedSearches.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-6 text-center text-xs text-[#64748B]">
              No saved searches yet. Add a keyword above or save any active filter from the Marketplace Catalogue.
            </div>
          ) : (
            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {savedSearches.map((term) => (
                <li
                  key={term}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5"
                >
                  <span className="truncate text-xs font-semibold text-[#0F233C]" title={term}>
                    {term}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Link
                      to={`/marketplace?q=${encodeURIComponent(term)}`}
                      className="inline-flex h-8 items-center gap-1 rounded-md bg-[#0F233C] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#1E4FD6]"
                    >
                      <span>Run Search</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        toggleSavedSearch(term);
                        setSearchNotice(`Removed "${term}" from saved searches.`);
                      }}
                      aria-label={`Remove saved search ${term}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#64748B] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {unsavedRecentSearches.length > 0 && (
            <div className="mt-6 border-t border-[#E2E8F0] pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
                <Clock className="h-3.5 w-3.5 text-[#64748B]" />
                <span>Recent Searches — Quick Save</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {unsavedRecentSearches.slice(0, 8).map((term) => (
                  <div
                    key={term}
                    className="inline-flex items-center overflow-hidden rounded-md border border-[#E2E8F0] bg-white text-xs"
                  >
                    <Link
                      to={`/marketplace?q=${encodeURIComponent(term)}`}
                      className="px-2.5 py-1.5 font-medium text-[#0F233C] transition-colors hover:bg-[#F4F6F9] hover:text-[#1E4FD6]"
                    >
                      {term}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        toggleSavedSearch(term);
                        setSearchNotice(`Saved search "${term}".`);
                      }}
                      aria-label={`Save recent search ${term}`}
                      className="border-l border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1.5 text-[11px] font-semibold text-[#1E4FD6] transition-colors hover:bg-[#EFF6FF]"
                    >
                      + Save
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
