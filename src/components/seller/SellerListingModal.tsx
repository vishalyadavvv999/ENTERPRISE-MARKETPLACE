import React from 'react';
import { X } from 'lucide-react';
import { MarketplaceListing } from '../../types';
import {
  ListingWizardPrefill,
  ProductPostingWizard,
} from './ProductPostingWizard';

export type ListingPrefillData = ListingWizardPrefill;

interface SellerListingModalProps {
  isOpen: boolean;
  editingListing?: MarketplaceListing | null;
  prefill?: ListingPrefillData | null;
  onClose: () => void;
  onSaved: (listing: MarketplaceListing) => void;
}

export const SellerListingModal: React.FC<SellerListingModalProps> = ({
  isOpen,
  editingListing,
  prefill,
  onClose,
  onSaved,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#091729]/65 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seller-listing-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#0F233C] px-6 py-4 text-white">
          <div>
            <h2 id="seller-listing-modal-title" className="font-display text-lg font-bold">
              {editingListing
                ? `Edit Product Listing · ${editingListing.listingCode}`
                : 'Post Industrial Product · 3-Step Wizard'}
            </h2>
            <p className="mt-0.5 text-xs text-[#CBD5E1]">
              Free during launch phase — domestic &amp; international trade specifications supported.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg border border-white/20 p-1.5 text-white hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <ProductPostingWizard
            editingListing={editingListing}
            prefill={prefill}
            onCancel={onClose}
            onSaved={(saved) => onSaved(saved)}
          />
        </div>
      </div>
    </div>
  );
};
