import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  GitCompareArrows,
  Heart,
  LogIn,
  Search,
  Store,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { ListingCard } from '../../components/marketplace/ListingCard';

export const SavedProductsPage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const { listings, watchlist, toggleWatchlist, compareIds, listingsLoading } = useMarketplace();
  const [filterText, setFilterText] = useState('');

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

  return (
    <div className="min-h-[75vh] bg-[#F4F6F9] py-8 sm:py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-5">
          <div>
            <p className="text-xs font-semibold text-[#1E4FD6]">Saved B2B Shortlist</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-[#0F233C] sm:text-3xl">
              Saved Industrial Products
            </h1>
            <p className="mt-1 text-sm text-[#64748B]">
              {isAuthenticated
                ? `Synced to ${user?.companyName || user?.name}'s account across sessions and devices.`
                : 'Sign in to access your persisted machinery, raw material, and scrap shortlist.'}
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
              Create a free business account or sign in to save industrial machinery, scrap lots, and verified supplier listings across logins.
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
      </div>
    </div>
  );
};
