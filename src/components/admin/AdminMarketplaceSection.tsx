import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Edit3,
  ExternalLink,
  Flag,
  FolderTree,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  Category,
  ListingReport,
  ListingType,
  MarketplaceListing,
  PurchaseRequirement,
} from '../../types';
import { AdminMarketplaceOverview, adminService } from '../../services/adminService';
import { UpdateListingPayload } from '../../services/listingService';
import { PRIMARY_CATEGORY_GROUPS, normalizePrimaryCategoryGroup } from '../../data/categories';
import { AdminReportedListingsTab } from './AdminReportedListingsTab';
import { formatDateTime, formatINR } from '../../utils/formatters';

interface AdminMarketplaceSectionProps {
  initialSubTab?: string;
  categories: Category[];
  listingReports: ListingReport[];
  onUpdateListing: (id: string, updates: UpdateListingPayload) => Promise<MarketplaceListing>;
  onDeleteListing: (id: string, permanent?: boolean) => Promise<void>;
  onAddCategory: (cat: Omit<Category, 'id' | 'lotCount'> & { lotCount?: number }) => Promise<Category>;
  onUpdateCategory: (id: string, updates: Partial<Category>) => Promise<Category>;
  onDeleteCategory: (id: string) => Promise<void>;
  onInitializeMiscCategory?: () => Promise<{
    created: boolean;
    alreadyExists: boolean;
    category: Category;
  }>;
  onUpdateRequirementStatus: (
    id: string,
    status: PurchaseRequirement['status']
  ) => Promise<PurchaseRequirement>;
  onDeleteRequirement: (id: string) => Promise<void>;
  onUpdateReport: (
    id: string,
    payload: {
      status: ListingReport['status'];
      adminNotes?: string;
      rejectListing?: boolean;
      pauseListing?: boolean;
    }
  ) => Promise<ListingReport>;
  onUpdateBusinessInquiryStatus: (
    id: string,
    payload: { status?: 'new' | 'reviewed' | 'resolved'; adminNotes?: string }
  ) => Promise<unknown>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

type MarketplaceSubTab =
  | 'listings'
  | 'pending_listings'
  | 'categories'
  | 'requirements'
  | 'enquiries'
  | 'reports';

export const AdminMarketplaceSection: React.FC<AdminMarketplaceSectionProps> = ({
  initialSubTab,
  categories,
  listingReports,
  onUpdateListing,
  onDeleteListing,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onInitializeMiscCategory,
  onUpdateRequirementStatus,
  onDeleteRequirement,
  onUpdateReport,
  onUpdateBusinessInquiryStatus,
  onNotify,
  onError,
}) => {
  const [subTab, setSubTab] = useState<MarketplaceSubTab>('listings');
  const [data, setData] = useState<AdminMarketplaceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [initializingMisc, setInitializingMisc] = useState(false);
  const [search, setSearch] = useState('');
  const [listingModFilter, setListingModFilter] = useState<
    'all' | 'pending' | 'approved' | 'rejected'
  >('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Listing edit modal
  const [editingListing, setEditingListing] = useState<MarketplaceListing | null>(null);
  const [editDraft, setEditDraft] = useState<{
    title: string;
    price: string;
    quantity: string;
    unit: string;
    status: MarketplaceListing['status'];
    moderationStatus: 'approved' | 'pending' | 'rejected';
    moderationNote: string;
    featured: boolean;
  }>({
    title: '',
    price: '',
    quantity: '',
    unit: 'Unit',
    status: 'active',
    moderationStatus: 'approved',
    moderationNote: '',
    featured: false,
  });

  // Category CRUD state
  const [catForm, setCatForm] = useState<{
    name: string;
    primaryGroup: string;
    hsnChapter: string;
    listingType: ListingType;
    shortDesc: string;
    subcategoriesText: string;
  }>({
    name: '',
    primaryGroup: PRIMARY_CATEGORY_GROUPS[0] || 'Industrial Machinery & Equipment',
    hsnChapter: '8479',
    listingType: 'machinery',
    shortDesc: '',
    subcategoriesText: '',
  });
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const ov = await adminService.getMarketplaceOverview();
      setData(ov);
    } catch (err) {
      onError((err as { message?: string }).message || 'Unable to load marketplace overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!initialSubTab) return;
    if (initialSubTab === 'pending_listings') {
      setSubTab('listings');
      setListingModFilter('pending');
      return;
    }
    const valid: MarketplaceSubTab[] = [
      'listings',
      'categories',
      'requirements',
      'enquiries',
      'reports',
    ];
    if (valid.includes(initialSubTab as MarketplaceSubTab)) {
      setSubTab(initialSubTab as MarketplaceSubTab);
    }
  }, [initialSubTab]);

  const allListings = useMemo(
    () => (data?.listings || []).filter((l) => !l.isDeleted),
    [data]
  );

  const filteredListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allListings.filter((l) => {
      const mod = l.moderationStatus || 'approved';
      if (listingModFilter !== 'all' && mod !== listingModFilter) return false;
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.listingCode.toLowerCase().includes(q) ||
        l.sellerCompany.toLowerCase().includes(q) ||
        l.sellerName.toLowerCase().includes(q) ||
        l.categoryName.toLowerCase().includes(q) ||
        l.city.toLowerCase().includes(q)
      );
    });
  }, [allListings, listingModFilter, search]);

  const filteredRequirements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.requirements || []).filter((r) => {
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.reqCode.toLowerCase().includes(q) ||
        r.buyerCompany.toLowerCase().includes(q) ||
        r.categoryName.toLowerCase().includes(q)
      );
    });
  }, [data, search]);

  const openEditModal = (listing: MarketplaceListing) => {
    setEditingListing(listing);
    setEditDraft({
      title: listing.title,
      price: String(listing.price),
      quantity: String(listing.quantity),
      unit: listing.unit,
      status: listing.status,
      moderationStatus: listing.moderationStatus || 'approved',
      moderationNote: listing.moderationNote || '',
      featured: Boolean(listing.featured),
    });
  };

  const handleSaveListingEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingListing) return;
    setBusyId(editingListing.id);
    try {
      await onUpdateListing(editingListing.id, {
        title: editDraft.title.trim(),
        price: Number(editDraft.price || 0),
        quantity: Number(editDraft.quantity || 0),
        unit: editDraft.unit.trim() || 'Unit',
        status: editDraft.status,
        moderationStatus: editDraft.moderationStatus,
        moderationNote: editDraft.moderationNote.trim(),
        featured: editDraft.featured,
      });
      setEditingListing(null);
      onNotify(`Updated listing ${editingListing.listingCode}.`);
      await loadData();
    } catch (err) {
      onError((err as { message?: string }).message || 'Unable to update listing.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateOrUpdateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const subs = catForm.subcategoriesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      if (editingCategory) {
        await onUpdateCategory(editingCategory.id, {
          name: catForm.name.trim(),
          primaryGroup: catForm.primaryGroup,
          hsnChapter: catForm.hsnChapter.trim(),
          listingType: catForm.listingType,
          shortDesc: catForm.shortDesc.trim(),
          featuredSubcategories: subs.length > 0 ? subs : [catForm.name.trim()],
        });
        onNotify(`Updated category "${catForm.name}".`);
        setEditingCategory(null);
      } else {
        await onAddCategory({
          name: catForm.name.trim(),
          slug: catForm.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          primaryGroup: catForm.primaryGroup,
          hsnChapter: catForm.hsnChapter.trim(),
          listingType: catForm.listingType,
          shortDesc: catForm.shortDesc.trim() || `Industrial ${catForm.name} products`,
          motif: 'machinery',
          featuredSubcategories: subs.length > 0 ? subs : [catForm.name.trim()],
        });
        onNotify(`Created category "${catForm.name}".`);
      }
      setCatForm({
        name: '',
        primaryGroup: PRIMARY_CATEGORY_GROUPS[0] || 'Industrial Machinery & Equipment',
        hsnChapter: '8479',
        listingType: 'machinery',
        shortDesc: '',
        subcategoriesText: '',
      });
      await loadData();
    } catch (err) {
      onError((err as { message?: string }).message || 'Category operation failed.');
    }
  };

  const pendingListingsCount = allListings.filter(
    (l) => (l.moderationStatus || 'approved') === 'pending'
  ).length;
  const openReportsCount = listingReports.filter((r) => r.status === 'open').length;

  return (
    <div className="space-y-5">
      {/* Header & Navigation Chips */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-lg font-bold text-[#0F233C]">
              Marketplace Management
            </h1>
            <p className="text-xs text-[#64748B]">
              Approve or moderate product listings, categories &amp; subcategories, buyer RFQs, enquiries, quotations, and reported fraud alerts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products, sellers, RFQs..."
                className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={loadData}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F233C] hover:bg-[#F4F6F9] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {[
            {
              id: 'listings',
              label: `Product Listings (${allListings.length}${pendingListingsCount ? ` · ${pendingListingsCount} pending` : ''})`,
              icon: <Package className="h-3.5 w-3.5" />,
            },
            {
              id: 'categories',
              label: `Categories & Subcategories (${categories.length})`,
              icon: <FolderTree className="h-3.5 w-3.5" />,
            },
            {
              id: 'requirements',
              label: `Buyer Requirements / RFQs (${data?.requirements.length ?? 0})`,
              icon: <ClipboardList className="h-3.5 w-3.5" />,
            },
            {
              id: 'enquiries',
              label: `Enquiries & Quotations (${(data?.productInquiries.length ?? 0) + (data?.businessInquiries.length ?? 0) + (data?.quotations.length ?? 0)})`,
              icon: <MessageSquare className="h-3.5 w-3.5" />,
            },
            {
              id: 'reports',
              label: `Reported Products (${openReportsCount} open)`,
              icon: <Flag className="h-3.5 w-3.5" />,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as MarketplaceSubTab)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === tab.id
                  ? 'border-[#0F233C] bg-[#0F233C] text-white'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 1. Listings & Approvals */}
      {subTab === 'listings' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${allListings.length})` },
                  {
                    id: 'pending',
                    label: `Pending Approval (${allListings.filter((l) => (l.moderationStatus || 'approved') === 'pending').length})`,
                  },
                  {
                    id: 'approved',
                    label: `Approved (${allListings.filter((l) => (l.moderationStatus || 'approved') === 'approved').length})`,
                  },
                  {
                    id: 'rejected',
                    label: `Rejected (${allListings.filter((l) => l.moderationStatus === 'rejected').length})`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setListingModFilter(f.id)}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                    listingModFilter === f.id
                      ? 'border-[#1E4FD6] bg-[#1E4FD6] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#334155]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="pb-3 pr-3 font-medium">Product</th>
                  <th className="pb-3 pr-3 font-medium">Posted By &amp; Time</th>
                  <th className="pb-3 pr-3 font-medium">Price &amp; Trade</th>
                  <th className="pb-3 pr-3 font-medium">Status</th>
                  <th className="pb-3 text-right font-medium">Moderation Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filteredListings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#64748B]">
                      No product listings match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredListings.map((l) => {
                    const modStatus = l.moderationStatus || 'approved';
                    return (
                      <tr key={l.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 pr-3 align-top">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-[#1E4FD6]">
                              {l.listingCode}
                            </span>
                            {l.featured && (
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                            )}
                          </div>
                          <Link
                            to={`/listing/${l.id}`}
                            className="mt-0.5 inline-flex items-center gap-1 font-semibold text-[#0F233C] hover:text-[#1E4FD6] hover:underline"
                          >
                            <span>{l.title}</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                          <p className="text-[11px] text-[#64748B]">
                            {l.categoryName}
                            {l.subcategory ? ` · ${l.subcategory}` : ''} · {l.quantity} {l.unit}
                          </p>
                        </td>

                        <td className="py-3 pr-3 align-top">
                          <p className="font-semibold text-[#0F233C]">{l.sellerCompany}</p>
                          <p className="text-[#475569]">
                            {l.sellerName} · {l.city}, {l.country || 'India'}
                          </p>
                          <p className="font-mono text-[11px] text-[#64748B] tabular-nums">
                            {formatDateTime(l.createdAt)}
                          </p>
                        </td>

                        <td className="py-3 pr-3 align-top tabular-nums">
                          <p className="font-mono font-semibold text-[#0F233C]">
                            {l.currency && l.currency !== 'INR'
                              ? `${l.currency} ${l.price.toLocaleString()}`
                              : formatINR(l.price)}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {l.priceUnit} · {l.tradeTerms || 'Local'}
                          </p>
                        </td>

                        <td className="py-3 pr-3 align-top">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-[11px] font-semibold capitalize ${
                              modStatus === 'approved'
                                ? 'bg-emerald-50 text-emerald-700'
                                : modStatus === 'pending'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {modStatus}
                          </span>
                          <p className="mt-1 text-[11px] capitalize text-[#64748B]">
                            Ad: {l.status} · {l.views} views · {l.inquiriesCount} enq
                          </p>
                        </td>

                        <td className="py-3 align-top text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {modStatus !== 'approved' && (
                              <button
                                type="button"
                                disabled={busyId === l.id}
                                onClick={async () => {
                                  setBusyId(l.id);
                                  try {
                                    await onUpdateListing(l.id, { moderationStatus: 'approved' });
                                    onNotify(`${l.listingCode} approved.`);
                                    await loadData();
                                  } catch (err) {
                                    onError((err as { message?: string }).message || 'Failed.');
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1E4FD6] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#183FA8]"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Approve</span>
                              </button>
                            )}
                            {modStatus !== 'rejected' && (
                              <button
                                type="button"
                                disabled={busyId === l.id}
                                onClick={async () => {
                                  setBusyId(l.id);
                                  try {
                                    await onUpdateListing(l.id, { moderationStatus: 'rejected' });
                                    onNotify(`${l.listingCode} rejected.`);
                                    await loadData();
                                  } catch (err) {
                                    onError((err as { message?: string }).message || 'Failed.');
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Reject</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(l)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#0F233C] hover:bg-[#F4F6F9]"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-[#1E4FD6]" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === l.id}
                              onClick={async () => {
                                setBusyId(l.id);
                                try {
                                  await onDeleteListing(l.id, false);
                                  onNotify(`${l.listingCode} moved to Recycle Bin.`);
                                  await loadData();
                                } catch (err) {
                                  onError((err as { message?: string }).message || 'Delete failed.');
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                              title="Move to Recycle Bin"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. Categories & Subcategories */}
      {subTab === 'categories' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateOrUpdateCategory}
            className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3"
          >
            <h2 className="font-display text-sm font-bold text-[#0F233C]">
              {editingCategory ? `Edit Category: ${editingCategory.name}` : 'Add Category & Subcategories'}
            </h2>
            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">Category Name *</label>
              <input
                type="text"
                required
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                placeholder="e.g., CNC Machining Centers"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">Main Category</label>
              <select
                value={catForm.primaryGroup}
                onChange={(e) => setCatForm({ ...catForm, primaryGroup: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs"
              >
                {PRIMARY_CATEGORY_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">Type</label>
                <select
                  value={catForm.listingType}
                  onChange={(e) =>
                    setCatForm({ ...catForm, listingType: e.target.value as ListingType })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs"
                >
                  <option value="machinery">Machinery</option>
                  <option value="scrap">Scrap</option>
                  <option value="equipment">Equipment</option>
                  <option value="surplus">Surplus</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">HSN Chapter</label>
                <input
                  type="text"
                  value={catForm.hsnChapter}
                  onChange={(e) => setCatForm({ ...catForm, hsnChapter: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">
                Subcategories (comma separated)
              </label>
              <input
                type="text"
                value={catForm.subcategoriesText}
                onChange={(e) => setCatForm({ ...catForm, subcategoriesText: e.target.value })}
                placeholder="VMC, HMC, CNC Turning, 5-Axis"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">Short Description</label>
              <textarea
                rows={2}
                value={catForm.shortDesc}
                onChange={(e) => setCatForm({ ...catForm, shortDesc: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-2.5 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1E4FD6] text-xs font-semibold text-white hover:bg-[#183FA8]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{editingCategory ? 'Update Category' : 'Add Category'}</span>
              </button>
              {editingCategory && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCategory(null);
                    setCatForm({
                      name: '',
                      primaryGroup: PRIMARY_CATEGORY_GROUPS[0] || 'Industrial Machinery & Equipment',
                      hsnChapter: '8479',
                      listingType: 'machinery',
                      shortDesc: '',
                      subcategoriesText: '',
                    });
                  }}
                  className="h-9 rounded-lg border border-[#E2E8F0] px-3 text-xs font-semibold text-[#0F233C]"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#0F233C]">
                Active Marketplace Categories ({categories.length})
              </h2>
              {onInitializeMiscCategory && (
                <button
                  type="button"
                  disabled={initializingMisc}
                  onClick={async () => {
                    setInitializingMisc(true);
                    try {
                      const res = await onInitializeMiscCategory();
                      if (res.created) {
                        onNotify(
                          `Initialized 29th category "${res.category.name}" (${res.category.id} / ${res.category.slug}) in Firestore.`
                        );
                      } else {
                        onNotify(
                          `Category "${res.category.name}" (${res.category.slug}) already exists in Firestore (no duplicate created).`
                        );
                      }
                      await loadData();
                    } catch (err) {
                      onError(
                        (err as { message?: string }).message ||
                          'Unable to initialize 29th category in Firestore.'
                      );
                    } finally {
                      setInitializingMisc(false);
                    }
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1E4FD6]/30 bg-[#EFF6FF] px-3 text-xs font-semibold text-[#1E4FD6] transition-colors hover:bg-[#1E4FD6] hover:text-white disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    {initializingMisc
                      ? 'Syncing 29th Category...'
                      : 'Initialize 29th Category in Firestore'}
                  </span>
                </button>
              )}
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#0F233C]">
                      {cat.name}{' '}
                      <span className="font-mono text-[11px] font-normal text-[#64748B]">
                        ({cat.slug} · HSN {cat.hsnChapter})
                      </span>
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Main Category: {normalizePrimaryCategoryGroup(cat.primaryGroup, cat.slug)} · Type: {cat.listingType}
                    </p>
                    <p className="mt-1 text-[11px] text-[#475569]">
                      Subcategories:{' '}
                      {(cat.featuredSubcategories || []).join(', ') || 'None defined'}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCategory(cat);
                        setCatForm({
                          name: cat.name,
                          primaryGroup: normalizePrimaryCategoryGroup(cat.primaryGroup, cat.slug),
                          hsnChapter: cat.hsnChapter,
                          listingType: cat.listingType,
                          shortDesc: cat.shortDesc,
                          subcategoriesText: (cat.featuredSubcategories || []).join(', '),
                        });
                      }}
                      className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#0F233C] hover:bg-[#F4F6F9]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await onDeleteCategory(cat.id);
                          onNotify(`Deleted category "${cat.name}".`);
                          await loadData();
                        } catch (err) {
                          onError((err as { message?: string }).message || 'Delete failed.');
                        }
                      }}
                      className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Buyer Requirements & RFQs */}
      {subTab === 'requirements' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="mb-4 font-display text-base font-bold text-[#0F233C]">
            Buyer Buying Requirements &amp; RFQs ({filteredRequirements.length})
          </h2>
          {filteredRequirements.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#64748B]">
              No buying requirements match the current search.
            </p>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {filteredRequirements.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-start justify-between gap-4 py-3.5 text-xs"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#1E4FD6]">{req.reqCode}</span>
                      <span className="font-semibold text-[#0F233C]">{req.title}</span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold capitalize ${
                          req.status === 'open'
                            ? 'bg-emerald-50 text-emerald-700'
                            : req.status === 'fulfilled'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <p className="text-[#475569]">{req.description}</p>
                    <p className="text-[11px] text-[#64748B]">
                      Buyer: <strong className="text-[#0F233C]">{req.buyerCompany}</strong> (
                      {req.buyerName}) · Qty: {req.quantity} {req.unit} · {req.city}, {req.state} ·{' '}
                      {formatDateTime(req.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['open', 'fulfilled', 'closed'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={req.status === st || busyId === req.id}
                        onClick={async () => {
                          setBusyId(req.id);
                          try {
                            await onUpdateRequirementStatus(req.id, st);
                            onNotify(`Updated ${req.reqCode} to ${st}.`);
                            await loadData();
                          } catch (err) {
                            onError((err as { message?: string }).message || 'Failed.');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold capitalize ${
                          req.status === st
                            ? 'border-[#0F233C] bg-[#0F233C] text-white'
                            : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F4F6F9]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={async () => {
                        setBusyId(req.id);
                        try {
                          await onDeleteRequirement(req.id);
                          onNotify(`Removed RFQ ${req.reqCode}.`);
                          await loadData();
                        } catch (err) {
                          onError((err as { message?: string }).message || 'Failed.');
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="rounded-lg border border-red-200 px-2 py-1 text-red-700 hover:bg-red-50"
                      title="Delete RFQ"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Enquiries & Quotations */}
      {subTab === 'enquiries' && (
        <div className="space-y-5">
          {/* Product Enquiries */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="mb-3 font-display text-sm font-bold text-[#0F233C]">
              Buyer-to-Seller Product Enquiries ({data?.productInquiries.length ?? 0})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                    <th className="pb-2.5 pr-3 font-medium">Product</th>
                    <th className="pb-2.5 pr-3 font-medium">Buyer (Enquirer)</th>
                    <th className="pb-2.5 pr-3 font-medium">Seller</th>
                    <th className="pb-2.5 pr-3 font-medium">Message &amp; Timestamp</th>
                    <th className="pb-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {(data?.productInquiries || []).map((inq) => (
                    <tr key={inq.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-mono font-semibold text-[#1E4FD6]">{inq.listingCode}</p>
                        <p className="text-[#0F233C]">{inq.listingTitle}</p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-[#0F233C]">{inq.buyerCompany}</p>
                        <p className="text-[#64748B]">
                          {inq.buyerName} · {inq.buyerEmail}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-[#475569]">{inq.sellerCompany}</td>
                      <td className="py-2.5 pr-3 max-w-xs">
                        <p className="line-clamp-2 text-[#0F172A]">{inq.message}</p>
                        <p className="mt-0.5 font-mono text-[10px] text-[#64748B]">
                          {formatDateTime(inq.createdAt)}
                        </p>
                      </td>
                      <td className="py-2.5 capitalize font-semibold text-[#0F233C]">
                        {inq.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* B2B Quotations */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="mb-3 font-display text-sm font-bold text-[#0F233C]">
              B2B Quotations ({data?.quotations.length ?? 0})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                    <th className="pb-2.5 pr-3 font-medium">Quote Code &amp; Product</th>
                    <th className="pb-2.5 pr-3 font-medium">Buyer</th>
                    <th className="pb-2.5 pr-3 font-medium">Seller</th>
                    <th className="pb-2.5 pr-3 font-medium">Qty / Price</th>
                    <th className="pb-2.5 pr-3 font-medium">Timestamp</th>
                    <th className="pb-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {(data?.quotations || []).map((q) => (
                    <tr key={q.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-mono font-semibold text-[#1E4FD6]">{q.quoteCode}</p>
                        <p className="text-[#0F233C]">{q.listingTitle}</p>
                      </td>
                      <td className="py-2.5 pr-3">{q.buyerCompany}</td>
                      <td className="py-2.5 pr-3">{q.sellerCompany}</td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">
                        {q.quantity} ·{' '}
                        {q.quotedUnitPrice
                          ? formatINR(q.quotedUnitPrice)
                          : q.requestedPrice
                          ? `Target ${formatINR(q.requestedPrice)}`
                          : 'Awaiting Quote'}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[#64748B]">
                        {formatDateTime(q.createdAt)}
                      </td>
                      <td className="py-2.5 capitalize font-semibold text-[#0F233C]">{q.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* General Business Contact Enquiries */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="mb-3 font-display text-sm font-bold text-[#0F233C]">
              Direct Contact / Business Enquiries ({data?.businessInquiries.length ?? 0})
            </h2>
            <div className="divide-y divide-[#F1F5F9]">
              {(data?.businessInquiries || []).map((inq) => (
                <div
                  key={inq.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#0F233C]">
                      {inq.companyName} · {inq.name} ({inq.email})
                    </p>
                    <p className="text-[#475569]">
                      Material: {inq.interestedMaterial} — {inq.inquiryMessage}
                    </p>
                    <p className="font-mono text-[10px] text-[#64748B]">
                      {formatDateTime(inq.createdAt)}
                    </p>
                  </div>
                  <select
                    value={inq.status}
                    onChange={async (e) => {
                      const next = e.target.value as 'new' | 'reviewed' | 'resolved';
                      try {
                        await onUpdateBusinessInquiryStatus(inq.id, { status: next });
                        onNotify(`Updated enquiry from ${inq.companyName} to ${next}.`);
                        await loadData();
                      } catch (err) {
                        onError((err as { message?: string }).message || 'Update failed.');
                      }
                    }}
                    className="h-8 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs font-semibold text-[#0F233C]"
                  >
                    <option value="new">New</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. Reported Products & Moderation */}
      {subTab === 'reports' && (
        <AdminReportedListingsTab
          reports={listingReports}
          onUpdateReport={onUpdateReport}
          onRefresh={loadData}
          onNotify={onNotify}
          onError={onError}
        />
      )}

      {/* Edit Listing Modal */}
      {editingListing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#091729]/65 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveListingEdit}
            className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between bg-[#0F233C] px-5 py-3.5 text-white rounded-t-xl">
              <h3 className="font-display text-sm font-bold">
                Edit &amp; Moderate Listing · {editingListing.listingCode}
              </h3>
              <button
                type="button"
                onClick={() => setEditingListing(null)}
                className="rounded p-1 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <div>
                <label className="block font-semibold text-[#0F233C]">Product Title</label>
                <input
                  type="text"
                  required
                  value={editDraft.title}
                  onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] px-3"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-[#0F233C]">Price</label>
                  <input
                    type="number"
                    value={editDraft.price}
                    onChange={(e) => setEditDraft({ ...editDraft, price: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] px-3 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0F233C]">Quantity</label>
                  <input
                    type="number"
                    value={editDraft.quantity}
                    onChange={(e) => setEditDraft({ ...editDraft, quantity: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] px-3 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0F233C]">Unit</label>
                  <input
                    type="text"
                    value={editDraft.unit}
                    onChange={(e) => setEditDraft({ ...editDraft, unit: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-[#0F233C]">Listing Status</label>
                  <select
                    value={editDraft.status}
                    onChange={(e) =>
                      setEditDraft({
                        ...editDraft,
                        status: e.target.value as MarketplaceListing['status'],
                      })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] px-2.5"
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="sold">Sold</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#0F233C]">Moderation</label>
                  <select
                    value={editDraft.moderationStatus}
                    onChange={(e) =>
                      setEditDraft({
                        ...editDraft,
                        moderationStatus: e.target.value as 'approved' | 'pending' | 'rejected',
                      })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] px-2.5"
                  >
                    <option value="approved">Approved</option>
                    <option value="pending">Pending Review</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">Moderation Note</label>
                <input
                  type="text"
                  value={editDraft.moderationNote}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, moderationNote: e.target.value })
                  }
                  placeholder="Optional note shown to seller..."
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] px-3"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold text-[#0F233C]">
                <input
                  type="checkbox"
                  checked={editDraft.featured}
                  onChange={(e) => setEditDraft({ ...editDraft, featured: e.target.checked })}
                />
                <span>Mark as Featured Product</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 rounded-b-xl">
              <button
                type="button"
                onClick={() => setEditingListing(null)}
                className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F233C]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editingListing.id}
                className="h-9 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white hover:bg-[#183FA8]"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
