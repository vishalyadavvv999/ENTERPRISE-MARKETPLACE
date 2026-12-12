import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertCircle, ArrowRight, Scale, Trash2, X } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { formatINR } from '../../utils/formatters';

interface TrayItem {
  id: string;
  code: string;
  title: string;
  price: number;
}

export const CompareTray: React.FC = () => {
  const {
    listings,
    auctions,
    compareIds,
    compareLimitNotice,
    dismissCompareLimitNotice,
    removeFromCompare,
    clearCompare,
  } = useMarketplace();
  const location = useLocation();

  if (location.pathname === '/compare') {
    return null;
  }

  const selectedItems: TrayItem[] = compareIds
    .map((id): TrayItem | null => {
      const lst = listings.find((l) => l.id === id);
      if (lst) {
        return { id: lst.id, code: lst.listingCode, title: lst.title, price: lst.price };
      }
      const lot = auctions.find((a) => a.id === id);
      if (lot) {
        return { id: lot.id, code: lot.auctionCode, title: lot.title, price: lot.currentBid };
      }
      return null;
    })
    .filter((item): item is TrayItem => Boolean(item));

  if (selectedItems.length === 0 && !compareLimitNotice) {
    return null;
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E5EAF0] bg-white/95 shadow-[0_-8px_30px_rgba(16,36,58,0.12)] backdrop-blur-sm">
      <div className="mx-auto max-w-[1440px] px-4 py-3 sm:px-6 lg:px-8">
        {compareLimitNotice && (
          <div className="mb-2.5 flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#F29D38]" />
              <span>{compareLimitNotice}</span>
            </div>
            <button
              type="button"
              onClick={dismissCompareLimitNotice}
              aria-label="Dismiss compare limit notice"
              className="text-amber-800 hover:text-amber-950"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3 overflow-x-auto pb-1 lg:pb-0">
            <div className="flex shrink-0 items-center gap-2 pr-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10243A] text-white">
                <Scale className="h-4 w-4 text-[#F29D38]" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#10243A] whitespace-nowrap">
                  Compare Products
                </p>
                <p className="font-mono text-[11px] text-[#667085] tabular-nums whitespace-nowrap">
                  {selectedItems.length} / 4 selected
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {selectedItems.map((item) => (
                <div
                  key={item.id}
                  className="flex w-52 shrink-0 items-center justify-between gap-2 rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[10px] font-semibold text-[#2457C5]">
                      {item.code} · {formatINR(item.price)}
                    </p>
                    <p className="truncate text-xs font-semibold text-[#172B43]">
                      {item.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCompare(item.id)}
                    aria-label={`Remove ${item.title} from comparison`}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#667085] hover:bg-white hover:text-[#172B43]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={clearCompare}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5EAF0] bg-white px-3 text-xs font-semibold text-[#667085] hover:bg-[#F5F7FA] hover:text-[#172B43] whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>

            <Link
              to="/compare"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2457C5] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1D46A3] whitespace-nowrap"
            >
              <span>
                Compare {selectedItems.length}{' '}
                {selectedItems.length === 1 ? 'Product' : 'Products'}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
