import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Minus,
  PackageCheck,
  Plus,
  Search,
} from 'lucide-react';
import { MarketplaceListing } from '../../types';
import { formatINR } from '../../utils/formatters';

interface SellerInventoryPanelProps {
  listings: MarketplaceListing[];
  onUpdateListing: (
    id: string,
    updates: Partial<
      Pick<MarketplaceListing, 'quantity' | 'minStockAlert' | 'price' | 'sku' | 'status'>
    >
  ) => Promise<MarketplaceListing>;
  onOpenEditModal: (listing: MarketplaceListing) => void;
  onOpenAddModal: () => void;
}

type StockFilter = 'all' | 'healthy' | 'low' | 'out' | 'draft' | 'paused' | 'sold';

export const SellerInventoryPanel: React.FC<SellerInventoryPanelProps> = ({
  listings,
  onUpdateListing,
  onOpenEditModal,
  onOpenAddModal,
}) => {
  const [filter, setFilter] = useState<StockFilter>('all');
  const [search, setSearch] = useState('');
  const [draftEdits, setDraftEdits] = useState<
    Record<string, { quantity: string; price: string; minStockAlert: string }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const metrics = useMemo(() => {
    let lowStock = 0;
    let outOfStock = 0;
    let totalUnits = 0;
    let inventoryValue = 0;
    let drafts = 0;
    for (const l of listings) {
      const thresh = l.minStockAlert ?? 2;
      if (l.status === 'draft') drafts++;
      if (l.quantity <= 0) {
        outOfStock++;
      } else if (l.quantity <= thresh && l.status === 'active') {
        lowStock++;
      }
      totalUnits += l.quantity || 0;
      if (l.status !== 'sold') {
        inventoryValue += l.price || 0;
      }
    }
    return {
      totalSkus: listings.length,
      lowStock,
      outOfStock,
      totalUnits,
      inventoryValue,
      drafts,
    };
  }, [listings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings.filter((l) => {
      const thresh = l.minStockAlert ?? 2;
      if (filter === 'healthy' && (l.quantity <= thresh || l.status !== 'active')) return false;
      if (filter === 'low' && (l.quantity <= 0 || l.quantity > thresh)) return false;
      if (filter === 'out' && l.quantity > 0) return false;
      if (filter === 'draft' && l.status !== 'draft') return false;
      if (filter === 'paused' && l.status !== 'paused') return false;
      if (filter === 'sold' && l.status !== 'sold') return false;
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.listingCode.toLowerCase().includes(q) ||
        (l.sku || '').toLowerCase().includes(q) ||
        l.categoryName.toLowerCase().includes(q)
      );
    });
  }, [listings, filter, search]);

  const getEditValues = (l: MarketplaceListing) =>
    draftEdits[l.id] || {
      quantity: String(l.quantity ?? 0),
      price: String(l.price ?? 0),
      minStockAlert: String(l.minStockAlert ?? 2),
    };

  const setField = (
    l: MarketplaceListing,
    key: 'quantity' | 'price' | 'minStockAlert',
    value: string
  ) => {
    const current = getEditValues(l);
    setDraftEdits((prev) => ({
      ...prev,
      [l.id]: { ...current, [key]: value },
    }));
  };

  const handleSaveRow = async (l: MarketplaceListing) => {
    const edit = getEditValues(l);
    const nextQty = Math.max(0, Number(edit.quantity || 0));
    const nextPrice = Math.max(0, Math.round(Number(edit.price || 0)));
    const nextMin = Math.max(0, Math.round(Number(edit.minStockAlert || 2)));
    setSavingId(l.id);
    setFeedback('');
    try {
      await onUpdateListing(l.id, {
        quantity: nextQty,
        price: nextPrice,
        minStockAlert: nextMin,
      });
      setFeedback(`Stock & pricing updated for ${l.listingCode}.`);
      setDraftEdits((prev) => {
        const copy = { ...prev };
        delete copy[l.id];
        return copy;
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleQuickStep = async (l: MarketplaceListing, delta: number) => {
    const nextQty = Math.max(0, (l.quantity || 0) + delta);
    setSavingId(l.id);
    setFeedback('');
    try {
      await onUpdateListing(l.id, { quantity: nextQty });
      setFeedback(`${l.listingCode} stock adjusted to ${nextQty} ${l.unit}.`);
    } finally {
      setSavingId(null);
    }
  };

  const handleStatusChange = async (
    l: MarketplaceListing,
    status: MarketplaceListing['status']
  ) => {
    setSavingId(l.id);
    setFeedback('');
    try {
      await onUpdateListing(l.id, { status });
      setFeedback(`${l.listingCode} status changed to ${status.toUpperCase()}.`);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Total Managed SKUs
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0F233C] tabular-nums">
            {metrics.totalSkus}
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            {metrics.totalUnits.toLocaleString('en-IN')} total stock units · {metrics.drafts} drafts
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Active Stock Valuation
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0F233C] tabular-nums">
            {formatINR(metrics.inventoryValue)}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">Combined unsold inventory value</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Low Stock Alerts
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {metrics.lowStock}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">Below configured minimum threshold</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Out of Stock / Zero Qty
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-red-700 tabular-nums">
            {metrics.outOfStock}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">Replenish stock or mark sold</p>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F233C]">
              Inventory &amp; Stock Control ({filtered.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Adjust live stock quantities, minimum stock thresholds, unit prices, and publish/draft status inline.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white hover:bg-[#183FA8] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add New Product SKU</span>
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All SKUs' },
                { id: 'healthy', label: 'In Stock' },
                { id: 'low', label: 'Low Stock' },
                { id: 'out', label: 'Out of Stock' },
                { id: 'draft', label: 'Drafts' },
                { id: 'paused', label: 'Paused' },
                { id: 'sold', label: 'Sold' },
              ] as { id: StockFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === tab.id
                    ? 'border-[#0F233C] bg-[#0F233C] text-white'
                    : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#64748B] hover:text-[#0F233C]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU, title, code..."
              className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {feedback && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#64748B]">
            No inventory items match the selected filter.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F4F6F9] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="px-3 py-3">Code / SKU</th>
                  <th className="px-3 py-3">Product &amp; Category</th>
                  <th className="px-3 py-3">Stock Quantity</th>
                  <th className="px-3 py-3">Alert Threshold</th>
                  <th className="px-3 py-3">Asking Price (₹)</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filtered.map((l) => {
                  const edit = getEditValues(l);
                  const isDirty = Boolean(draftEdits[l.id]);
                  const thresh = l.minStockAlert ?? 2;
                  const isOut = l.quantity <= 0;
                  const isLow = l.quantity > 0 && l.quantity <= thresh;

                  return (
                    <tr key={l.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-3 py-3 align-middle">
                        <p className="font-mono font-bold text-[#1E4FD6]">{l.listingCode}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          {l.sku || 'UNASSIGNED'}
                        </p>
                      </td>
                      <td className="px-3 py-3 align-middle max-w-[240px]">
                        <p className="truncate font-semibold text-[#0F233C]">{l.title}</p>
                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                          {l.categoryName} · {l.unit}
                        </p>
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingId === l.id || l.quantity <= 0}
                            onClick={() => handleQuickStep(l, -1)}
                            aria-label="Decrease quantity"
                            className="flex h-7 w-7 items-center justify-center rounded border border-[#E2E8F0] bg-[#F4F6F9] text-[#0F233C] hover:border-[#1E4FD6] disabled:opacity-40"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            value={edit.quantity}
                            onChange={(e) => setField(l, 'quantity', e.target.value)}
                            className="h-7 w-16 rounded border border-[#E2E8F0] bg-white px-2 text-center font-mono text-xs text-[#0F172A] tabular-nums focus:border-[#1E4FD6] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={savingId === l.id}
                            onClick={() => handleQuickStep(l, 1)}
                            aria-label="Increase quantity"
                            className="flex h-7 w-7 items-center justify-center rounded border border-[#E2E8F0] bg-[#F4F6F9] text-[#0F233C] hover:border-[#1E4FD6] disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <span className="text-[11px] text-[#64748B]">{l.unit}</span>
                        </div>
                        <div className="mt-1">
                          {isOut ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700">
                              <AlertTriangle className="h-3 w-3" /> Out of Stock
                            </span>
                          ) : isLow ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">
                              <AlertTriangle className="h-3 w-3" /> Low Stock (≤ {thresh})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                              <PackageCheck className="h-3 w-3" /> Healthy Stock
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <input
                          type="number"
                          min={0}
                          value={edit.minStockAlert}
                          onChange={(e) => setField(l, 'minStockAlert', e.target.value)}
                          className="h-7 w-16 rounded border border-[#E2E8F0] bg-white px-2 text-center font-mono text-xs text-[#0F172A] tabular-nums focus:border-[#1E4FD6] focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <input
                          type="number"
                          min={0}
                          value={edit.price}
                          onChange={(e) => setField(l, 'price', e.target.value)}
                          className="h-7 w-28 rounded border border-[#E2E8F0] bg-white px-2 font-mono text-xs text-[#0F172A] tabular-nums focus:border-[#1E4FD6] focus:outline-none"
                        />
                        <p className="mt-0.5 text-[10px] text-[#64748B]">{l.priceUnit}</p>
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <select
                          value={l.status}
                          disabled={savingId === l.id}
                          onChange={(e) =>
                            handleStatusChange(
                              l,
                              e.target.value as MarketplaceListing['status']
                            )
                          }
                          className="h-7 rounded border border-[#E2E8F0] bg-[#F4F6F9] px-2 text-[11px] font-semibold text-[#0F233C] focus:border-[#1E4FD6] focus:outline-none"
                        >
                          <option value="active">Active</option>
                          <option value="draft">Draft</option>
                          <option value="paused">Paused</option>
                          <option value="sold">Sold</option>
                        </select>
                      </td>
                      <td className="px-3 py-3 text-right align-middle">
                        <div className="flex items-center justify-end gap-1.5">
                          {isDirty && (
                            <button
                              type="button"
                              disabled={savingId === l.id}
                              onClick={() => handleSaveRow(l)}
                              className="h-7 rounded bg-[#1E4FD6] px-2.5 text-[11px] font-semibold text-white hover:bg-[#183FA8] disabled:opacity-50"
                            >
                              {savingId === l.id ? 'Saving...' : 'Save'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenEditModal(l)}
                            className="inline-flex h-7 items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2.5 text-[11px] font-semibold text-[#0F233C] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
