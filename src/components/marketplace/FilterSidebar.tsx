import React from 'react';
import { RotateCcw } from 'lucide-react';
import { Category } from '../../types';

interface FilterSidebarProps {
  categories: Category[];
  selectedCategory: string;
  onCategoryChange: (slug: string) => void;
  selectedStatus: string;
  onStatusChange: (status: string) => void;
  selectedLocation: string;
  onLocationChange: (loc: string) => void;
  locations: string[];
  categoryCounts?: Map<string, number>;
  onReset: () => void;
}

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  categories,
  selectedCategory,
  onCategoryChange,
  selectedStatus,
  onStatusChange,
  selectedLocation,
  onLocationChange,
  locations,
  categoryCounts,
  onReset,
}) => {
  return (
    <aside className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <h2 className="font-display text-sm font-semibold text-[#0F172A]">
          Filter Industrial Lots
        </h2>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {/* Auction Status */}
      <div className="mt-5">
        <label className="block text-xs font-semibold text-slate-700">
          Auction Status
        </label>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          {[
            { value: 'all', label: 'All Lots' },
            { value: 'live', label: 'Live Now' },
            { value: 'upcoming', label: 'Upcoming' },
            { value: 'completed', label: 'Completed' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onStatusChange(opt.value)}
              className={`rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
                selectedStatus === opt.value
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Location Filter */}
      <div className="mt-6">
        <label
          htmlFor="location-filter"
          className="block text-xs font-semibold text-slate-700"
        >
          Plant / Yard Location
        </label>
        <select
          id="location-filter"
          value={selectedLocation}
          onChange={(e) => onLocationChange(e.target.value)}
          className="mt-2 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
        >
          <option value="all">All Industrial Hubs</option>
          {locations.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>
      </div>

      {/* 19 Categories */}
      <div className="mt-6">
        <label className="block text-xs font-semibold text-slate-700">
          Category ({categories.length})
        </label>
        <div className="mt-2.5 max-h-96 space-y-1 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={() => onCategoryChange('all')}
            className={`flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs font-medium transition-colors ${
              selectedCategory === 'all'
                ? 'bg-blue-50 text-[#2563EB]'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>All Industrial Categories</span>
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onCategoryChange(cat.slug)}
              className={`flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs transition-colors ${
                selectedCategory === cat.slug
                  ? 'bg-blue-50 font-semibold text-[#2563EB]'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'
              }`}
            >
              <span className="truncate">{cat.name}</span>
              {categoryCounts && (
                <span className="ml-2 font-mono text-[11px] text-slate-400 tabular-nums">
                  {categoryCounts.get(cat.slug) ?? 0}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
