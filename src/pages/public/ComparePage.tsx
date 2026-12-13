import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { AssetVisual } from '../../components/common/AssetVisual';
import { DemoBanner } from '../../components/common/DemoBanner';
import { SpecificationItem, VisualMotif } from '../../types';
import { formatINR } from '../../utils/formatters';

interface NormalizedCompareItem {
  id: string;
  kind: 'listing' | 'auction';
  code: string;
  title: string;
  categoryName: string;
  price: number;
  priceLabel: string;
  conditionOrFormat: string;
  quantityDisplay: string;
  location: string;
  sellerName: string;
  sellerVerified: boolean;
  hsnCode: string;
  imageUrl?: string;
  motif: VisualMotif;
  specifications: SpecificationItem[];
  detailPath: string;
}

export const ComparePage: React.FC = () => {
  const {
    listings,
    auctions,
    compareIds,
    toggleCompare,
    removeFromCompare,
    clearCompare,
  } = useMarketplace();
  const [differencesOnly, setDifferencesOnly] = useState(false);
  const [quickAddId, setQuickAddId] = useState('');

  const allItems: NormalizedCompareItem[] = useMemo(() => {
    const mkt: NormalizedCompareItem[] = listings
      .filter((l) => l.status === 'active')
      .map((l) => ({
        id: l.id,
        kind: 'listing',
        code: l.listingCode,
        title: l.title,
        categoryName: l.categoryName,
        price: l.price,
        priceLabel: `${l.priceUnit} (${l.negotiable ? 'Negotiable' : 'Fixed'})`,
        conditionOrFormat: l.condition,
        quantityDisplay: `${l.quantity} ${l.unit}`,
        location: `${l.city}, ${l.state}`,
        sellerName: l.sellerCompany,
        sellerVerified: l.sellerVerified,
        hsnCode: l.hsnCode || '—',
        imageUrl: l.images[0],
        motif: l.visualMotif,
        specifications: l.specifications,
        detailPath: `/listing/${l.id}`,
      }));

    const auc: NormalizedCompareItem[] = auctions
      .filter((a) => a.status !== 'pending_approval')
      .map((a) => ({
        id: a.id,
        kind: 'auction',
        code: a.auctionCode,
        title: a.title,
        categoryName: a.categoryName,
        price: a.currentBid,
        priceLabel: `Reserve / Bid (${a.status})`,
        conditionOrFormat: a.auctionFormat || 'Official E-Auction',
        quantityDisplay: `${a.quantity} ${a.unit}`,
        location: a.location,
        sellerName: a.sellerName,
        sellerVerified: a.sellerVerified,
        hsnCode: a.hsnCode || '—',
        imageUrl: a.imageUrl,
        motif: a.visualMotif,
        specifications: a.specifications,
        detailPath: `/auction/${a.id}`,
      }));

    return [...mkt, ...auc];
  }, [listings, auctions]);

  const selectedItems = useMemo(
    () =>
      compareIds
        .map((id) => allItems.find((item) => item.id === id))
        .filter((item): item is NormalizedCompareItem => Boolean(item)),
    [allItems, compareIds]
  );

  const unselectedItems = useMemo(
    () => allItems.filter((item) => !compareIds.includes(item.id)),
    [allItems, compareIds]
  );

  const lowestPrice = useMemo(() => {
    if (selectedItems.length < 2) return null;
    const min = Math.min(...selectedItems.map((i) => i.price));
    const max = Math.max(...selectedItems.map((i) => i.price));
    return min !== max ? min : null;
  }, [selectedItems]);

  const specLabels = useMemo(() => {
    const labels: string[] = [];
    const seen = new Set<string>();
    selectedItems.forEach((item) => {
      item.specifications.forEach((spec) => {
        if (!seen.has(spec.label)) {
          seen.add(spec.label);
          labels.push(spec.label);
        }
      });
    });
    return labels;
  }, [selectedItems]);

  const coreRows = [
    {
      key: 'price',
      label: 'Asking Price / Reserve',
      rawValue: (i: NormalizedCompareItem) => i.price,
      render: (i: NormalizedCompareItem) => (
        <div>
          <p className="font-mono text-base font-bold text-[#0F233C] tabular-nums">
            {formatINR(i.price)}
          </p>
          <p className="text-[11px] text-[#64748B]">{i.priceLabel}</p>
          {lowestPrice !== null && i.price === lowestPrice && (
            <span className="mt-1 inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
              <CheckCircle2 className="h-3 w-3" />
              <span>Lowest Price</span>
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'condition',
      label: 'Condition / Format',
      rawValue: (i: NormalizedCompareItem) => i.conditionOrFormat,
      render: (i: NormalizedCompareItem) => (
        <span className="text-xs font-medium text-[#0F172A]">{i.conditionOrFormat}</span>
      ),
    },
    {
      key: 'quantity',
      label: 'Available Quantity',
      rawValue: (i: NormalizedCompareItem) => i.quantityDisplay,
      render: (i: NormalizedCompareItem) => (
        <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
          {i.quantityDisplay}
        </span>
      ),
    },
    {
      key: 'location',
      label: 'City / Plant Location',
      rawValue: (i: NormalizedCompareItem) => i.location,
      render: (i: NormalizedCompareItem) => (
        <span className="text-xs text-[#0F172A]">{i.location}</span>
      ),
    },
    {
      key: 'hsn',
      label: 'HSN Code',
      rawValue: (i: NormalizedCompareItem) => i.hsnCode,
      render: (i: NormalizedCompareItem) => (
        <span className="font-mono text-xs text-[#64748B]">{i.hsnCode}</span>
      ),
    },
    {
      key: 'seller',
      label: 'Seller Organization',
      rawValue: (i: NormalizedCompareItem) => i.sellerName,
      render: (i: NormalizedCompareItem) => (
        <div className="text-xs">
          <p className="font-semibold text-[#0F172A]">{i.sellerName}</p>
          {i.sellerVerified && (
            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-emerald-700">
              <ShieldCheck className="h-3 w-3" />
              <span>Verified Business</span>
            </span>
          )}
        </div>
      ),
    },
    ...specLabels.map((label) => ({
      key: `spec-${label}`,
      label,
      rawValue: (i: NormalizedCompareItem) =>
        i.specifications.find((s) => s.label === label)?.value || '—',
      render: (i: NormalizedCompareItem) => {
        const match = i.specifications.find((s) => s.label === label);
        return (
          <span
            className={`text-xs ${
              match ? 'font-medium text-[#0F172A]' : 'text-[#64748B]'
            }`}
          >
            {match ? match.value : '—'}
          </span>
        );
      },
    })),
  ];

  const visibleRows = differencesOnly
    ? coreRows.filter((row) => {
        if (selectedItems.length <= 1) return true;
        return new Set(selectedItems.map((i) => String(row.rawValue(i)))).size > 1;
      })
    : coreRows;

  return (
    <div className="min-h-screen bg-[#F4F6F9] py-10">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-6 md:flex-row md:items-end">
          <div>
            <Link
              to="/marketplace"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4FD6] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Buy &amp; Sell Marketplace</span>
            </Link>
            <div className="mt-2 flex items-center gap-2.5">
              <Scale className="h-6 w-6 text-[#1E4FD6]" />
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F233C]">
                Compare Products Side-by-Side
              </h1>
            </div>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Evaluate asking prices, quantity, location, HSN, and technical specs across up to 4 products or official auction lots.
            </p>
          </div>

          {selectedItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              {selectedItems.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setDifferencesOnly((prev) => !prev)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                    differencesOnly
                      ? 'border-[#1E4FD6] bg-blue-50 text-[#1E4FD6]'
                      : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F4F6F9]'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>
                    {differencesOnly ? 'Showing Differences Only' : 'Highlight Differences'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={clearCompare}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#64748B] hover:bg-[#F4F6F9] hover:text-[#0F172A]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            </div>
          )}
        </div>

        <DemoBanner className="mb-6 rounded-lg" />

        {selectedItems.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 shadow-sm">
            <div className="mx-auto max-w-2xl text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] text-[#1E4FD6]">
                <Scale className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-display text-xl font-bold text-[#0F233C]">
                No Products Selected for Comparison
              </h2>
              <p className="mt-2 text-sm text-[#64748B]">
                Click Compare on any product listing or choose from available items below.
              </p>

              <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <select
                  value={quickAddId}
                  onChange={(e) => {
                    if (e.target.value) toggleCompare(e.target.value);
                    setQuickAddId('');
                  }}
                  className="h-10 w-full max-w-sm rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                >
                  <option value="">Select a product to compare...</option>
                  {allItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.code} · {item.title} ({formatINR(item.price)})
                    </option>
                  ))}
                </select>
                <Link
                  to="/marketplace"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
                >
                  <span>Browse Marketplace</span>
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-white">
                    <th className="sticky left-0 z-10 w-56 border-r border-[#E2E8F0] bg-[#F4F6F9] p-5 align-top">
                      <p className="font-display text-sm font-bold text-[#0F233C]">
                        Comparison Matrix
                      </p>
                      <p className="mt-1 text-xs font-normal text-[#64748B]">
                        Comparing {selectedItems.length} of 4 maximum items.
                      </p>
                    </th>

                    {selectedItems.map((item) => (
                      <th
                        key={item.id}
                        className="min-w-[240px] max-w-[300px] border-r border-[#E2E8F0] p-5 align-top font-normal"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              item.kind === 'auction'
                                ? 'bg-[#0F233C] text-white'
                                : 'border border-[#E2E8F0] bg-[#F4F6F9] text-[#0F172A]'
                            }`}
                          >
                            {item.kind === 'listing' ? 'Free Buy & Sell' : 'Official E-Auction'}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFromCompare(item.id)}
                            aria-label={`Remove ${item.title} from comparison`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E8F0] text-[#64748B] hover:bg-[#F4F6F9] hover:text-[#0F172A]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <Link
                          to={item.detailPath}
                          className="mt-3 block aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#E2E8F0]"
                        >
                          <AssetVisual
                            imageUrl={item.imageUrl}
                            title={item.title}
                            motif={item.motif}
                            auctionCode={item.code}
                            hsnCode={item.hsnCode}
                            className="h-full w-full"
                          />
                        </Link>

                        <p className="mt-3 font-mono text-[11px] font-semibold text-[#1E4FD6]">
                          {item.code} · {item.categoryName}
                        </p>
                        <Link
                          to={item.detailPath}
                          className="mt-1 block font-display text-sm font-bold leading-snug text-[#0F233C] hover:text-[#1E4FD6] line-clamp-2"
                        >
                          {item.title}
                        </Link>

                        <Link
                          to={item.detailPath}
                          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1E4FD6] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3]"
                        >
                          <span>View Details</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </th>
                    ))}

                    {selectedItems.length < 4 && (
                      <th className="min-w-[230px] bg-[#F4F6F9]/70 p-5 align-top font-normal">
                        <div className="flex h-full flex-col justify-between rounded-lg border border-dashed border-[#E2E8F0] bg-white p-4">
                          <div>
                            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F233C]">
                              <Plus className="h-4 w-4 text-[#1E4FD6]" />
                              <span>Add Product</span>
                            </div>
                            <p className="mt-1 text-xs text-[#64748B]">
                              {4 - selectedItems.length} slots open.
                            </p>
                          </div>
                          <select
                            value={quickAddId}
                            onChange={(e) => {
                              if (e.target.value) toggleCompare(e.target.value);
                              setQuickAddId('');
                            }}
                            className="mt-4 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#1E4FD6] focus:outline-none"
                          >
                            <option value="">Choose item...</option>
                            {unselectedItems.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.code} · {item.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr key={row.key} className="border-b border-[#E2E8F0] hover:bg-[#F4F6F9]/60">
                      <th className="sticky left-0 z-10 w-56 border-r border-[#E2E8F0] bg-white px-5 py-3.5 text-left text-xs font-semibold text-[#64748B]">
                        {row.label}
                      </th>
                      {selectedItems.map((item) => (
                        <td key={`${row.key}-${item.id}`} className="border-r border-[#E2E8F0] px-5 py-3.5 align-top">
                          {row.render(item)}
                        </td>
                      ))}
                      {selectedItems.length < 4 && (
                        <td className="bg-[#F4F6F9]/60 px-5 py-3.5 text-xs text-[#64748B]">—</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
