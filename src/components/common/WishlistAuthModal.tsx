import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Heart, LogIn, UserPlus, X } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';

export const WishlistAuthModal: React.FC = () => {
  const { wishlistAuthPrompt, closeWishlistAuthPrompt, listings } = useMarketplace();
  const navigate = useNavigate();
  const location = useLocation();

  if (!wishlistAuthPrompt.open) return null;

  const targetListing = wishlistAuthPrompt.listingId
    ? listings.find((item) => item.id === wishlistAuthPrompt.listingId)
    : undefined;

  const currentPath = `${location.pathname}${location.search}`;

  const goToLogin = () => {
    const pendingWishlistId = wishlistAuthPrompt.listingId;
    closeWishlistAuthPrompt();
    navigate('/login', {
      state: { from: currentPath, pendingWishlistId },
    });
  };

  const goToRegister = () => {
    const pendingWishlistId = wishlistAuthPrompt.listingId;
    closeWishlistAuthPrompt();
    navigate('/register', {
      state: { from: currentPath, pendingWishlistId },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#091729]/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wishlist-auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1E4FD6]">
              <Heart className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="wishlist-auth-modal-title"
                className="font-display text-lg font-bold text-[#0F233C]"
              >
                Sign in to Save Products
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Wishlist items sync permanently with your business account.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeWishlistAuthPrompt}
            aria-label="Close sign in prompt"
            className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#F4F6F9] hover:text-[#0F233C]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {targetListing && (
          <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] font-medium text-[#64748B]">
              {targetListing.categoryName} · {targetListing.city}
            </p>
            <p className="mt-0.5 line-clamp-2 text-sm font-semibold text-[#0F233C]">
              {targetListing.title}
            </p>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={goToLogin}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#183FA8] whitespace-nowrap"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={goToRegister}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-[#0F233C] bg-white px-4 text-sm font-semibold text-[#0F233C] transition-colors hover:bg-[#0F233C]/5 whitespace-nowrap"
          >
            <UserPlus className="h-4 w-4" />
            <span>Register Free</span>
          </button>
        </div>
      </div>
    </div>
  );
};
