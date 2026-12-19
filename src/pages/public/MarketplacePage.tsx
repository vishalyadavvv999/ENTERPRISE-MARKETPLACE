import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bookmark,
  ChevronLeft,
  Clock,
  ExternalLink,
  Factory,
  FolderOpen,
  Globe,
  Heart,
  LayoutGrid,
  List,
  MapPin,
  Package,
  PlusCircle,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import {
  INDUSTRIAL_HUB_CITIES,
  PRIMARY_CATEGORY_GROUPS,
  normalizePrimaryCategoryGroup,
} from '../../data/categories';
import { listingService, ListingFilterParams } from '../../services/listingService';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { Pagination } from '../../components/common/Pagination';
import { ListingCondition, ListingType, MarketplaceListing } from '../../types';
import { getResolvedBrandTaglines } from '../../utils/brandingUtils';
import { formatMoney } from '../../utils/formatters';
import { buildListingSpecificationText, isPublicApprovedListing } from '../../utils/listingUtils';
import {
  CURRENCY_META,
  getCountryCounts,
  getPricePresets,
  INCOTERMS_OPTIONS,
  isExportListing,
  TRADE_COUNTRIES,
  TRADE_CURRENCIES,
} from '../../utils/tradeUtils';

const PAGE_SIZE = 12;
const ENTERPRISE_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const COMMON_STATES = [
  'Maharashtra',
  'Gujarat',
  'Karnataka',
  'Tamil Nadu',
  'Telangana',
  'Haryana',
  'Delhi NCR',
  'West Bengal',
  'Punjab',
  'Uttar Pradesh',
  'Rajasthan',
  'Odisha',
  'Jharkhand',
];

const SUPPLIER_TYPE_OPTIONS = [
  'Manufacturer',
  'Trader',
  'Exporter',
  'Recycler',
  'Distributor',
];

interface FilterState {
  group: string;
  category: string;
  subcategory: string;
  productName: string;
  country: string;
  state: string;
  city: string;
  currency: string;
  tradeTerms: string;
  exporterOnly: boolean;
  type: 'all' | ListingType;
  condition: 'all' | ListingCondition;
  conditionGroup: 'all' | 'new' | 'used' | 'scrap';
  manufacturer: string;
  specification: string;
  supplierType: string;
  verifiedOnly: boolean;
  savedOnly: boolean;
  minPrice: string;
  maxPrice: string;
  minQuantity: string;
  maxMoq: string;
  recentDays: 'all' | '1' | '7' | '30';
}

const buildFiltersFromParams = (params: URLSearchParams): FilterState => {
  const typeParam = params.get('type');
  const validType: 'all' | ListingType =
    typeParam === 'scrap' ||
    typeParam === 'machinery' ||
    typeParam === 'equipment' ||
    typeParam === 'surplus'
      ? typeParam
      : 'all';

  const condGroupParam = params.get('conditionGroup');
  const validCondGroup: 'all' | 'new' | 'used' | 'scrap' =
    condGroupParam === 'new' || condGroupParam === 'used' || condGroupParam === 'scrap'
      ? condGroupParam
      : 'all';

  const recentParam = params.get('recentDays');
  const validRecent: 'all' | '1' | '7' | '30' =
    recentParam === '1' || recentParam === '7' || recentParam === '30' ? recentParam : 'all';

  return {
    group: params.get('group') || 'all',
    category: params.get('category') || 'all',
    subcategory: params.get('subcategory') || 'all',
    productName: params.get('productName') || '',
    country: params.get('country') || 'all',
    state: params.get('state') || 'all',
    city: params.get('city') || 'all',
    currency: params.get('currency') || 'all',
    tradeTerms: params.get('tradeTerms') || 'all',
    exporterOnly: params.get('exporterOnly') === 'true',
    type: validType,
    condition: (params.get('condition') as 'all' | ListingCondition) || 'all',
    conditionGroup: validCondGroup,
    manufacturer: params.get('manufacturer') || '',
    specification: params.get('spec') || '',
    supplierType: params.get('supplierType') || 'all',
    verifiedOnly: params.get('verified') === 'true',
    savedOnly: params.get('saved') === '1' || params.get('saved') === 'true',
    minPrice: params.get('minPrice') || '',
    maxPrice: params.get('maxPrice') || '',
    minQuantity: params.get('minQuantity') || '',
    maxMoq: params.get('maxMoq') || '',
    recentDays: validRecent,
  };
};

const EMPTY_FILTERS: FilterState = {
  group: 'all',
  category: 'all',
  subcategory: 'all',
  productName: '',
  country: 'all',
  state: 'all',
  city: 'all',
  currency: 'all',
  tradeTerms: 'all',
  exporterOnly: false,
  type: 'all',
  condition: 'all',
  conditionGroup: 'all',
  manufacturer: '',
  specification: '',
  supplierType: 'all',
  verifiedOnly: false,
  savedOnly: false,
  minPrice: '',
  maxPrice: '',
  minQuantity: '',
  maxMoq: '',
  recentDays: 'all',
};

type SortOption = 'relevance' | 'latest' | 'price_asc' | 'price_desc' | 'most_viewed';

export const MarketplacePage: React.FC = () => {
  const { user } = useAuth();
  const {
    listings,
    listingsLoading,
    listingsError,
    retryMarketplaceLoad,
    categories,
    compareIds,
    watchlist,
    openWishlistAuthPrompt,
    activeAdCampaigns,
    trackAdCampaignEvent,
    searchQuery,
    setSearchQuery,
    recentSearches,
    savedSearches,
    recordSearch,
    toggleSavedSearch,
    monetizationSettings,
    siteConfig,
  } = useMarketplace();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const taglines = useMemo(() => getResolvedBrandTaglines(siteConfig), [siteConfig]);

  const initialSortParam = searchParams.get('sort');
  const validInitialSort: SortOption =
    initialSortParam === 'relevance' ||
    initialSortParam === 'latest' ||
    initialSortParam === 'price_asc' ||
    initialSortParam === 'price_desc' ||
    initialSortParam === 'most_viewed'
      ? initialSortParam
      : searchParams.get('q')
      ? 'relevance'
      : 'latest';

  const [appliedFilters, setAppliedFilters] = useState<FilterState>(() =>
    buildFiltersFromParams(searchParams)
  );
  const [draftFilters, setDraftFilters] = useState<FilterState>(() =>
    buildFiltersFromParams(searchParams)
  );
  const [sortBy, setSortBy] = useState<SortOption>(validInitialSort);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [currentPage, setCurrentPage] = useState(1);
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Server-backed filtered records cache (synced seamlessly with activeBaseListings fallback)
  const [serverListings, setServerListings] = useState<MarketplaceListing[] | null>(null);
  const [isFetchingServer, setIsFetchingServer] = useState(false);

  // Search autocomplete suggestions dropdown
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Sync URL query params into state when user navigates via header/category/location links
  useEffect(() => {
    const next = buildFiltersFromParams(searchParams);
    setAppliedFilters(next);
    setDraftFilters(next);
    const sParam = searchParams.get('sort');
    if (
      sParam === 'relevance' ||
      sParam === 'latest' ||
      sParam === 'price_asc' ||
      sParam === 'price_desc' ||
      sParam === 'most_viewed'
    ) {
      setSortBy(sParam);
    }
    const qParam = searchParams.get('q') || '';
    setSearchQuery(qParam);
    if (qParam) recordSearch(qParam);
    setCurrentPage(1);
  }, [searchParams, setSearchQuery, recordSearch]);

  const activeBaseListings = useMemo(() => {
    const nowMs = Date.now();
    return listings.filter(
      (item) =>
        !item.isDeleted &&
        item.status === 'active' &&
        (item.moderationStatus || 'approved') === 'approved' &&
        (!item.expiresAt || Date.parse(item.expiresAt) >= nowMs)
    );
  }, [listings]);

  const syncUrlWithFilters = useCallback(
    (filters: FilterState, q: string, sort: SortOption) => {
      const next = new URLSearchParams();
      if (q.trim()) next.set('q', q.trim());
      if (filters.group !== 'all') next.set('group', filters.group);
      if (filters.category !== 'all') next.set('category', filters.category);
      if (filters.subcategory !== 'all') next.set('subcategory', filters.subcategory);
      if (filters.productName.trim()) next.set('productName', filters.productName.trim());
      if (filters.country !== 'all') next.set('country', filters.country);
      if (filters.state !== 'all') next.set('state', filters.state);
      if (filters.city !== 'all' && filters.city.trim()) next.set('city', filters.city.trim());
      if (filters.currency !== 'all') next.set('currency', filters.currency);
      if (filters.tradeTerms !== 'all') next.set('tradeTerms', filters.tradeTerms);
      if (filters.exporterOnly) next.set('exporterOnly', 'true');
      if (filters.type !== 'all') next.set('type', filters.type);
      if (filters.condition !== 'all') next.set('condition', filters.condition);
      if (filters.conditionGroup !== 'all') next.set('conditionGroup', filters.conditionGroup);
      if (filters.manufacturer.trim()) next.set('manufacturer', filters.manufacturer.trim());
      if (filters.specification.trim()) next.set('spec', filters.specification.trim());
      if (filters.supplierType !== 'all') next.set('supplierType', filters.supplierType);
      if (filters.verifiedOnly) next.set('verified', 'true');
      if (filters.savedOnly) next.set('saved', '1');
      if (filters.minPrice) next.set('minPrice', filters.minPrice);
      if (filters.maxPrice) next.set('maxPrice', filters.maxPrice);
      if (filters.minQuantity) next.set('minQuantity', filters.minQuantity);
      if (filters.maxMoq) next.set('maxMoq', filters.maxMoq);
      if (filters.recentDays !== 'all') next.set('recentDays', filters.recentDays);
      if (sort !== 'latest') next.set('sort', sort);
      setSearchParams(next, { replace: true });
    },
    [setSearchParams]
  );

  // Real backend API query whenever appliedFilters, searchQuery, or sortBy updates
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      const apiParams: ListingFilterParams = {
        sort: sortBy,
        status: 'active',
        moderationStatus: 'approved',
      };
      if (searchQuery.trim()) apiParams.q = searchQuery.trim();
      if (appliedFilters.productName.trim()) apiParams.productName = appliedFilters.productName.trim();
      if (appliedFilters.category !== 'all') apiParams.category = appliedFilters.category;
      if (appliedFilters.subcategory !== 'all') apiParams.subcategory = appliedFilters.subcategory;
      if (appliedFilters.type !== 'all') apiParams.listingType = appliedFilters.type;
      if (appliedFilters.city !== 'all' && appliedFilters.city.trim()) {
        apiParams.city = appliedFilters.city.trim();
      }
      if (appliedFilters.state !== 'all') apiParams.state = appliedFilters.state;
      if (appliedFilters.country !== 'all') apiParams.country = appliedFilters.country;
      if (appliedFilters.currency !== 'all') apiParams.currency = appliedFilters.currency;
      if (appliedFilters.tradeTerms !== 'all') apiParams.tradeTerms = appliedFilters.tradeTerms;
      if (appliedFilters.exporterOnly) apiParams.exporterOnly = true;
      if (appliedFilters.condition !== 'all') apiParams.condition = appliedFilters.condition;
      if (appliedFilters.conditionGroup !== 'all') {
        apiParams.conditionGroup = appliedFilters.conditionGroup;
      }
      if (appliedFilters.manufacturer.trim()) {
        apiParams.manufacturer = appliedFilters.manufacturer.trim();
      }
      if (appliedFilters.specification.trim()) {
        apiParams.specification = appliedFilters.specification.trim();
      }
      if (appliedFilters.supplierType !== 'all') {
        apiParams.supplierType = appliedFilters.supplierType;
      }
      if (appliedFilters.verifiedOnly) apiParams.verified = true;
      if (appliedFilters.minPrice) apiParams.minPrice = Number(appliedFilters.minPrice);
      if (appliedFilters.maxPrice) apiParams.maxPrice = Number(appliedFilters.maxPrice);
      if (appliedFilters.minQuantity) apiParams.minQuantity = Number(appliedFilters.minQuantity);
      if (appliedFilters.maxMoq) apiParams.maxMoq = Number(appliedFilters.maxMoq);
      if (appliedFilters.recentDays !== 'all') {
        apiParams.recentDays = Number(appliedFilters.recentDays);
      }

      setIsFetchingServer(true);
      listingService
        .list(apiParams)
        .then((rows) => {
          if (active) setServerListings(rows);
        })
        .catch(() => {
          if (active) setServerListings(null);
        })
        .finally(() => {
          if (active) setIsFetchingServer(false);
        });
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [appliedFilters, searchQuery, sortBy]);

  const cityOptions = useMemo(() => {
    const set = new Set<string>(INDUSTRIAL_HUB_CITIES.map((c) => c.city));
    activeBaseListings.forEach((l) => {
      if (l.city) set.add(l.city);
    });
    return Array.from(set).sort();
  }, [activeBaseListings]);

  const stateOptions = useMemo(() => {
    const set = new Set<string>(COMMON_STATES);
    activeBaseListings.forEach((l) => {
      if (l.state) set.add(l.state);
    });
    return Array.from(set).sort();
  }, [activeBaseListings]);

  const countryOptions = useMemo(() => {
    const set = new Set<string>(TRADE_COUNTRIES.map((c) => c.name));
    activeBaseListings.forEach((l) => {
      if (l.country) set.add(l.country);
      if (l.countryOfOrigin) set.add(l.countryOfOrigin);
    });
    return Array.from(set).sort();
  }, [activeBaseListings]);

  const countryDiscoveryCounts = useMemo(
    () => getCountryCounts(activeBaseListings).slice(0, 10),
    [activeBaseListings]
  );

  const pricePresets = useMemo(
    () => getPricePresets(draftFilters.currency),
    [draftFilters.currency]
  );

  const manufacturerSuggestions = useMemo(() => {
    const set = new Set<string>();
    activeBaseListings.forEach((l) => {
      if (l.manufacturer) set.add(l.manufacturer);
    });
    return Array.from(set).sort();
  }, [activeBaseListings]);

  const supplierTypeOptions = useMemo(() => {
    const set = new Set<string>(SUPPLIER_TYPE_OPTIONS);
    activeBaseListings.forEach((l) => {
      if (l.supplierType) set.add(l.supplierType);
    });
    return Array.from(set);
  }, [activeBaseListings]);

  const categoryCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    activeBaseListings.forEach((l) => {
      counts.set(l.categorySlug, (counts.get(l.categorySlug) || 0) + 1);
    });
    return counts;
  }, [activeBaseListings]);

  const draftGroupSlugsSet = useMemo(() => {
    if (draftFilters.group === 'all') return null;
    return new Set(
      categories
        .filter((c) => normalizePrimaryCategoryGroup(c.primaryGroup, c.slug) === draftFilters.group)
        .map((c) => c.slug)
    );
  }, [categories, draftFilters.group]);

  const appliedGroupSlugsSet = useMemo(() => {
    if (appliedFilters.group === 'all') return null;
    return new Set(
      categories
        .filter((c) => normalizePrimaryCategoryGroup(c.primaryGroup, c.slug) === appliedFilters.group)
        .map((c) => c.slug)
    );
  }, [categories, appliedFilters.group]);

  const subcategoryOptions = useMemo(() => {
    const set = new Set<string>();
    if (draftFilters.category !== 'all') {
      const cat = categories.find((c) => c.slug === draftFilters.category);
      cat?.featuredSubcategories?.forEach((sub) => set.add(sub));
      activeBaseListings.forEach((l) => {
        if (l.categorySlug === draftFilters.category && l.subcategory) set.add(l.subcategory);
      });
    } else if (draftGroupSlugsSet) {
      categories
        .filter((c) => draftGroupSlugsSet.has(c.slug))
        .forEach((c) => c.featuredSubcategories?.forEach((sub) => set.add(sub)));
      activeBaseListings.forEach((l) => {
        if (draftGroupSlugsSet.has(l.categorySlug) && l.subcategory) set.add(l.subcategory);
      });
    } else {
      activeBaseListings.forEach((l) => {
        if (l.subcategory) set.add(l.subcategory);
      });
    }
    return Array.from(set);
  }, [categories, activeBaseListings, draftFilters.category, draftGroupSlugsSet]);

  const trimmedQuery = searchQuery.trim();

  // Live Autocomplete Suggestions for Marketplace Search Box
  const autocompleteSuggestions = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    if (!q) {
      return { cats: [], cities: [], items: [] };
    }
    const cats = categories
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.hsnChapter.toLowerCase().includes(q) ||
          c.featuredSubcategories.some((s) => s.toLowerCase().includes(q))
      )
      .slice(0, 3);
    const cities = cityOptions.filter((c) => c.toLowerCase().includes(q)).slice(0, 3);
    const items = activeBaseListings
      .filter(
        (l) =>
          l.title.toLowerCase().includes(q) ||
          l.categoryName.toLowerCase().includes(q) ||
          l.listingCode.toLowerCase().includes(q) ||
          (l.manufacturer || '').toLowerCase().includes(q) ||
          l.city.toLowerCase().includes(q) ||
          (l.country || '').toLowerCase().includes(q) ||
          l.sellerCompany.toLowerCase().includes(q) ||
          buildListingSpecificationText(l).toLowerCase().includes(q)
      )
      .slice(0, 4);
    return { cats, cities, items };
  }, [trimmedQuery, categories, cityOptions, activeBaseListings]);

  const filteredListings = useMemo(() => {
    const source = serverListings ?? activeBaseListings;
    const q = trimmedQuery.toLowerCase();
    const pName = appliedFilters.productName.trim().toLowerCase();
    const mfgNeedle = appliedFilters.manufacturer.trim().toLowerCase();
    const specTokens = appliedFilters.specification
      .trim()
      .toLowerCase()
      .split(/[\s,]+/)
      .filter(Boolean);
    const cityNeedle =
      appliedFilters.city !== 'all' ? appliedFilters.city.trim().toLowerCase() : '';
    const minP = appliedFilters.minPrice ? Number(appliedFilters.minPrice) : 0;
    const cap = appliedFilters.maxPrice ? Number(appliedFilters.maxPrice) : 0;
    const minQ = appliedFilters.minQuantity ? Number(appliedFilters.minQuantity) : 0;
    const moqCap = appliedFilters.maxMoq ? Number(appliedFilters.maxMoq) : 0;
    const recentCutoffMs =
      appliedFilters.recentDays !== 'all'
        ? Date.now() - Number(appliedFilters.recentDays) * 24 * 60 * 60 * 1000
        : 0;
    const nowMs = Date.now();

    const list = source.filter((item) => {
      if (!isPublicApprovedListing(item, nowMs)) return false;
      if (appliedFilters.savedOnly && !watchlist.includes(item.id)) return false;
      if (appliedGroupSlugsSet && !appliedGroupSlugsSet.has(item.categorySlug)) return false;
      if (appliedFilters.category !== 'all' && item.categorySlug !== appliedFilters.category) {
        return false;
      }
      if (appliedFilters.subcategory !== 'all') {
        const subNeedle = appliedFilters.subcategory.toLowerCase();
        const itemSub = (item.subcategory || '').toLowerCase();
        if (itemSub !== subNeedle) {
          const keywords = subNeedle
            .split(/[\s/&,-]+/)
            .map((w) => w.trim())
            .filter((w) => w.length >= 3 && !['and', 'the', 'for', 'units', 'sets'].includes(w));
          const haySub = `${itemSub} ${item.title} ${item.materialType || ''} ${item.description}`.toLowerCase();
          if (keywords.length === 0 || !keywords.some((kw) => haySub.includes(kw))) {
            return false;
          }
        }
      }
      if (pName && !item.title.toLowerCase().includes(pName)) return false;
      if (
        cityNeedle &&
        !item.city.toLowerCase().includes(cityNeedle) &&
        !item.location.toLowerCase().includes(cityNeedle)
      ) {
        return false;
      }
      if (
        appliedFilters.state !== 'all' &&
        !item.state.toLowerCase().includes(appliedFilters.state.toLowerCase())
      ) {
        return false;
      }
      if (appliedFilters.country !== 'all') {
        const c = (item.country || 'India').toLowerCase();
        const origin = (item.countryOfOrigin || '').toLowerCase();
        if (
          c !== appliedFilters.country.toLowerCase() &&
          origin !== appliedFilters.country.toLowerCase()
        ) {
          return false;
        }
      }
      if (
        appliedFilters.currency !== 'all' &&
        (item.currency || 'INR') !== appliedFilters.currency
      ) {
        return false;
      }
      if (
        appliedFilters.tradeTerms !== 'all' &&
        (item.tradeTerms || 'Local') !== appliedFilters.tradeTerms
      ) {
        return false;
      }
      if (appliedFilters.exporterOnly && !isExportListing(item)) {
        return false;
      }
      if (appliedFilters.type !== 'all' && item.listingType !== appliedFilters.type) return false;
      if (
        appliedFilters.condition !== 'all' &&
        item.condition !== appliedFilters.condition
      ) {
        return false;
      }
      if (appliedFilters.conditionGroup !== 'all') {
        const condLower = (item.condition || '').toLowerCase();
        if (appliedFilters.conditionGroup === 'new' && !condLower.includes('new')) return false;
        if (
          appliedFilters.conditionGroup === 'used' &&
          !condLower.includes('used') &&
          !condLower.includes('refurb')
        ) {
          return false;
        }
        if (appliedFilters.conditionGroup === 'scrap' && !condLower.includes('scrap')) return false;
      }
      if (mfgNeedle) {
        const hayMfg = `${item.manufacturer || ''} ${item.sellerCompany} ${item.title} ${item.description}`.toLowerCase();
        if (!hayMfg.includes(mfgNeedle)) return false;
      }
      if (specTokens.length > 0) {
        const haySpec = `${buildListingSpecificationText(item)} ${item.title} ${item.description}`.toLowerCase();
        if (!specTokens.every((tok) => haySpec.includes(tok))) return false;
      }
      if (
        appliedFilters.supplierType !== 'all' &&
        (item.supplierType || '').toLowerCase() !== appliedFilters.supplierType.toLowerCase()
      ) {
        return false;
      }
      if (appliedFilters.verifiedOnly && !item.sellerVerified) return false;
      if (minP > 0 && item.price < minP) return false;
      if (cap > 0 && (item.price <= 0 || item.price > cap)) return false;
      if (minQ > 0 && item.quantity < minQ) return false;
      if (moqCap > 0 && (item.moq || 1) > moqCap) return false;
      if (recentCutoffMs > 0 && Date.parse(item.createdAt) < recentCutoffMs) return false;
      if (q) {
        const hay = `${item.listingCode} ${item.title} ${item.categoryName} ${
          item.subcategory || ''
        } ${item.materialType || ''} ${item.manufacturer || ''} ${item.supplierType || ''} ${
          item.city
        } ${item.state} ${item.location} ${item.country || ''} ${item.countryOfOrigin || ''} ${
          item.tradeTerms || ''
        } ${item.sellerCompany} ${item.description} ${buildListingSpecificationText(item)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (serverListings) return list;

    return [...list].sort((a, b) => {
      if (sortBy === 'relevance' && q) {
        const score = (item: MarketplaceListing) => {
          let s = item.sellerVerified ? 3 : 0;
          if (item.title.toLowerCase().includes(q)) s += 8;
          if (item.categoryName.toLowerCase().includes(q)) s += 4;
          if ((item.manufacturer || '').toLowerCase().includes(q)) s += 4;
          return s;
        };
        const diff = score(b) - score(a);
        if (diff !== 0) return diff;
      }
      if (sortBy === 'latest' && !monetizationSettings.freeLaunchPhase) {
        const rank = (item: typeof a) => {
          const sp =
            item.isSponsored &&
            (!item.sponsoredUntil || new Date(item.sponsoredUntil).getTime() > nowMs)
              ? 4
              : 0;
          const bo =
            item.boostedUntil && new Date(item.boostedUntil).getTime() > nowMs ? 3 : 0;
          const fe =
            item.featured &&
            (!item.featuredUntil || new Date(item.featuredUntil).getTime() > nowMs)
              ? 1
              : 0;
          return sp + bo + fe;
        };
        const diff = rank(b) - rank(a);
        if (diff !== 0) return diff;
      }
      if (sortBy === 'price_asc') {
        const pa = a.price > 0 ? a.price : Number.MAX_SAFE_INTEGER;
        const pb = b.price > 0 ? b.price : Number.MAX_SAFE_INTEGER;
        return pa - pb;
      }
      if (sortBy === 'price_desc') return b.price - a.price;
      if (sortBy === 'most_viewed') return (b.views || 0) - (a.views || 0);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [
    serverListings,
    activeBaseListings,
    appliedFilters,
    watchlist,
    appliedGroupSlugsSet,
    trimmedQuery,
    sortBy,
    monetizationSettings.freeLaunchPhase,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredListings.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedListings = filteredListings.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const hasPendingSidebarChanges = useMemo(() => {
    return JSON.stringify(draftFilters) !== JSON.stringify(appliedFilters);
  }, [draftFilters, appliedFilters]);

  const handleApplyFilters = () => {
    setAppliedFilters(draftFilters);
    setCurrentPage(1);
    setMobileFiltersOpen(false);
    syncUrlWithFilters(draftFilters, searchQuery, sortBy);
  };

  const applyImmediatePatch = (patch: Partial<FilterState>, nextSort?: SortOption) => {
    const updated: FilterState = { ...appliedFilters, ...patch };
    const resolvedSort = nextSort ?? sortBy;
    setDraftFilters(updated);
    setAppliedFilters(updated);
    if (nextSort) setSortBy(nextSort);
    setCurrentPage(1);
    syncUrlWithFilters(updated, searchQuery, resolvedSort);
  };

  const handleReset = () => {
    setSearchQuery('');
    setDraftFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setSortBy('latest');
    setCurrentPage(1);
    setSearchParams({}, { replace: true });
  };

  const matchingSponsoredAd = useMemo(() => {
    if (activeAdCampaigns.length === 0) return null;
    return (
      activeAdCampaigns.find(
        (ad) =>
          ad.placement === 'category_sponsored' &&
          (appliedFilters.category === 'all' || ad.categorySlug === appliedFilters.category)
      ) ||
      activeAdCampaigns.find((ad) => ad.placement === 'homepage_banner') ||
      activeAdCampaigns[0]
    );
  }, [activeAdCampaigns, appliedFilters.category]);

  const activeCategoryName =
    categories.find((c) => c.slug === appliedFilters.category)?.name ||
    (appliedFilters.group !== 'all' ? appliedFilters.group : `All ${categories.length} Categories`);

  const isSavedCurrent =
    trimmedQuery.length > 0 &&
    savedSearches.some((q) => q.toLowerCase() === trimmedQuery.toLowerCase());

  const activeFilterTags = useMemo(() => {
    const tags: { key: string; label: string; onClear: () => void }[] = [];
    if (appliedFilters.savedOnly) {
      tags.push({
        key: 'saved',
        label: 'Wishlist Only',
        onClear: () => applyImmediatePatch({ savedOnly: false }),
      });
    }
    if (appliedFilters.verifiedOnly) {
      tags.push({
        key: 'verified',
        label: 'Verified Suppliers',
        onClear: () => applyImmediatePatch({ verifiedOnly: false }),
      });
    }
    if (appliedFilters.productName.trim()) {
      tags.push({
        key: 'pname',
        label: `Product: ${appliedFilters.productName.trim()}`,
        onClear: () => applyImmediatePatch({ productName: '' }),
      });
    }
    if (appliedFilters.group !== 'all') {
      tags.push({
        key: 'group',
        label: appliedFilters.group,
        onClear: () => applyImmediatePatch({ group: 'all' }),
      });
    }
    if (appliedFilters.category !== 'all') {
      const name =
        categories.find((c) => c.slug === appliedFilters.category)?.name || appliedFilters.category;
      tags.push({
        key: 'cat',
        label: `Category: ${name}`,
        onClear: () => applyImmediatePatch({ category: 'all', subcategory: 'all' }),
      });
    }
    if (appliedFilters.subcategory !== 'all') {
      tags.push({
        key: 'sub',
        label: appliedFilters.subcategory,
        onClear: () => applyImmediatePatch({ subcategory: 'all' }),
      });
    }
    if (appliedFilters.country !== 'all') {
      tags.push({
        key: 'country',
        label: `Country: ${appliedFilters.country}`,
        onClear: () => applyImmediatePatch({ country: 'all' }),
      });
    }
    if (appliedFilters.state !== 'all') {
      tags.push({
        key: 'state',
        label: `State: ${appliedFilters.state}`,
        onClear: () => applyImmediatePatch({ state: 'all' }),
      });
    }
    if (appliedFilters.city !== 'all') {
      tags.push({
        key: 'city',
        label: `City: ${appliedFilters.city}`,
        onClear: () => applyImmediatePatch({ city: 'all' }),
      });
    }
    if (appliedFilters.currency !== 'all') {
      tags.push({
        key: 'currency',
        label: `Currency: ${appliedFilters.currency}`,
        onClear: () => applyImmediatePatch({ currency: 'all' }),
      });
    }
    if (appliedFilters.tradeTerms !== 'all') {
      tags.push({
        key: 'terms',
        label: `Terms: ${appliedFilters.tradeTerms}`,
        onClear: () => applyImmediatePatch({ tradeTerms: 'all' }),
      });
    }
    if (appliedFilters.exporterOnly) {
      tags.push({
        key: 'exporter',
        label: 'International / Export Lots',
        onClear: () => applyImmediatePatch({ exporterOnly: false }),
      });
    }
    if (appliedFilters.type !== 'all') {
      tags.push({
        key: 'type',
        label: `Type: ${appliedFilters.type}`,
        onClear: () => applyImmediatePatch({ type: 'all' }),
      });
    }
    if (appliedFilters.conditionGroup !== 'all') {
      tags.push({
        key: 'condGroup',
        label:
          appliedFilters.conditionGroup === 'new'
            ? 'New Products'
            : appliedFilters.conditionGroup === 'used'
            ? 'Used / Refurbished'
            : 'Industrial Scrap',
        onClear: () => applyImmediatePatch({ conditionGroup: 'all' }),
      });
    }
    if (appliedFilters.condition !== 'all') {
      tags.push({
        key: 'cond',
        label: appliedFilters.condition,
        onClear: () => applyImmediatePatch({ condition: 'all' }),
      });
    }
    if (appliedFilters.manufacturer.trim()) {
      tags.push({
        key: 'mfg',
        label: `Make: ${appliedFilters.manufacturer.trim()}`,
        onClear: () => applyImmediatePatch({ manufacturer: '' }),
      });
    }
    if (appliedFilters.specification.trim()) {
      tags.push({
        key: 'spec',
        label: `Spec: ${appliedFilters.specification.trim()}`,
        onClear: () => applyImmediatePatch({ specification: '' }),
      });
    }
    if (appliedFilters.supplierType !== 'all') {
      tags.push({
        key: 'stype',
        label: `Supplier: ${appliedFilters.supplierType}`,
        onClear: () => applyImmediatePatch({ supplierType: 'all' }),
      });
    }
    if (appliedFilters.minPrice || appliedFilters.maxPrice) {
      tags.push({
        key: 'price',
        label: `Price: ${appliedFilters.minPrice || '0'} – ${appliedFilters.maxPrice || 'Any'}`,
        onClear: () => applyImmediatePatch({ minPrice: '', maxPrice: '' }),
      });
    }
    if (appliedFilters.minQuantity) {
      tags.push({
        key: 'qty',
        label: `Min Stock: ${appliedFilters.minQuantity}`,
        onClear: () => applyImmediatePatch({ minQuantity: '' }),
      });
    }
    if (appliedFilters.maxMoq) {
      tags.push({
        key: 'moq',
        label: `Max MOQ: ${appliedFilters.maxMoq}`,
        onClear: () => applyImmediatePatch({ maxMoq: '' }),
      });
    }
    if (appliedFilters.recentDays !== 'all') {
      tags.push({
        key: 'recent',
        label:
          appliedFilters.recentDays === '1'
            ? 'Added: Last 24h'
            : `Added: Last ${appliedFilters.recentDays} Days`,
        onClear: () => applyImmediatePatch({ recentDays: 'all' }),
      });
    }
    return tags;
  }, [appliedFilters, categories]);

  const filterPanel = (
    <aside className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,35,60,0.04)]">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
        <div>
          <h2 className="font-display text-sm font-bold text-[#0F233C]">Filter Products</h2>
          <p className="text-[11px] text-[#64748B]">Configure criteria and click Apply</p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="text-xs font-semibold text-[#1E4FD6] hover:underline"
        >
          Clear All
        </button>
      </div>

      {/* Product Name & Manufacturer */}
      <div className="space-y-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">Product Name</label>
          <input
            type="text"
            value={draftFilters.productName}
            onChange={(e) => setDraftFilters({ ...draftFilters, productName: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleApplyFilters();
            }}
            placeholder="e.g. CNC Lathe, MS Scrap..."
            className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">
            Manufacturer / Make
          </label>
          <div className="relative mt-1">
            <Factory className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              list="manufacturer-options"
              value={draftFilters.manufacturer}
              onChange={(e) => setDraftFilters({ ...draftFilters, manufacturer: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleApplyFilters();
              }}
              placeholder="e.g. Mazak, Siemens, Kirloskar"
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
            <datalist id="manufacturer-options">
              {manufacturerSuggestions.map((mfg) => (
                <option key={mfg} value={mfg} />
              ))}
            </datalist>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">
            Product Specifications / Grade
          </label>
          <input
            type="text"
            value={draftFilters.specification}
            onChange={(e) => setDraftFilters({ ...draftFilters, specification: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleApplyFilters();
            }}
            placeholder="e.g. 415V, SS 316L, 50 HP, Fanuc"
            className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">Supplier Type</label>
          <select
            value={draftFilters.supplierType}
            onChange={(e) => setDraftFilters({ ...draftFilters, supplierType: e.target.value })}
            className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          >
            <option value="all">All Supplier Types</option>
            {supplierTypeOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Quick Verification & Trade Toggles */}
      <div className="space-y-2 border-b border-[#E2E8F0] pb-4">
        <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#1E4FD6]/40">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>Verified Suppliers Only</span>
          </span>
          <input
            type="checkbox"
            checked={draftFilters.verifiedOnly}
            onChange={(e) =>
              setDraftFilters({ ...draftFilters, verifiedOnly: e.target.checked })
            }
            className="h-4 w-4 rounded border-slate-300 text-[#1E4FD6]"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#1E4FD6]/40">
          <span className="inline-flex items-center gap-1.5">
            <Globe className="h-3.5 w-3.5 text-[#1E4FD6]" />
            <span>Export / International Trade</span>
          </span>
          <input
            type="checkbox"
            checked={draftFilters.exporterOnly}
            onChange={(e) =>
              setDraftFilters({ ...draftFilters, exporterOnly: e.target.checked })
            }
            className="h-4 w-4 rounded border-slate-300 text-[#1E4FD6]"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#1E4FD6]/40">
          <span className="inline-flex items-center gap-1.5">
            <Heart className="h-3.5 w-3.5 text-rose-600" />
            <span>Saved Wishlist ({user ? watchlist.length : 0})</span>
          </span>
          <input
            type="checkbox"
            checked={draftFilters.savedOnly}
            onChange={(e) => {
              if (!user && e.target.checked) {
                openWishlistAuthPrompt();
                return;
              }
              setDraftFilters({ ...draftFilters, savedOnly: e.target.checked });
            }}
            className="h-4 w-4 rounded border-slate-300 text-[#1E4FD6]"
          />
        </label>
      </div>

      {/* Category, Subcategory & Recency */}
      <div className="space-y-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">Main Category</label>
          <select
            value={draftFilters.group}
            onChange={(e) =>
              setDraftFilters({
                ...draftFilters,
                group: e.target.value,
                category: 'all',
                subcategory: 'all',
              })
            }
            className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          >
            <option value="all">All {PRIMARY_CATEGORY_GROUPS.length} Main Categories</option>
            {PRIMARY_CATEGORY_GROUPS.map((grp) => (
              <option key={grp} value={grp}>
                {grp}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">Product Category</label>
          <select
            value={draftFilters.category}
            onChange={(e) => {
              const nextSlug = e.target.value;
              const matched = categories.find((c) => c.slug === nextSlug);
              setDraftFilters({
                ...draftFilters,
                category: nextSlug,
                subcategory: 'all',
                group:
                  nextSlug === 'all'
                    ? draftFilters.group
                    : matched
                    ? normalizePrimaryCategoryGroup(matched.primaryGroup, matched.slug)
                    : draftFilters.group,
              });
            }}
            className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          >
            <option value="all">
              All{' '}
              {draftFilters.group === 'all'
                ? categories.length
                : categories.filter(
                    (c) => normalizePrimaryCategoryGroup(c.primaryGroup, c.slug) === draftFilters.group
                  ).length}{' '}
              Categories
            </option>
            {(draftFilters.group === 'all'
              ? PRIMARY_CATEGORY_GROUPS
              : [draftFilters.group]
            ).map((grp) => {
              const grpCats = categories.filter(
                (c) => normalizePrimaryCategoryGroup(c.primaryGroup, c.slug) === grp
              );
              if (grpCats.length === 0) return null;
              return (
                <optgroup key={grp} label={grp}>
                  {grpCats.map((cat) => (
                    <option key={cat.id} value={cat.slug}>
                      {cat.name} ({categoryCountMap.get(cat.slug) || 0})
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </div>

        {subcategoryOptions.length > 0 && (
          <div>
            <label className="block text-xs font-semibold text-[#0F233C]">Subcategory</label>
            <select
              value={draftFilters.subcategory}
              onChange={(e) => setDraftFilters({ ...draftFilters, subcategory: e.target.value })}
              className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            >
              <option value="all">All Subcategories</option>
              {subcategoryOptions.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">Recently Added</label>
          <div className="relative mt-1">
            <Clock className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <select
              value={draftFilters.recentDays}
              onChange={(e) =>
                setDraftFilters({
                  ...draftFilters,
                  recentDays: e.target.value as FilterState['recentDays'],
                })
              }
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            >
              <option value="all">Any Time</option>
              <option value="1">Last 24 Hours</option>
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
            </select>
          </div>
        </div>
      </div>

      {/* Location Filters: Country, State, City */}
      <div className="space-y-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">Country</label>
          <select
            value={draftFilters.country}
            onChange={(e) => setDraftFilters({ ...draftFilters, country: e.target.value })}
            className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          >
            <option value="all">All Countries</option>
            {countryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">State / Region</label>
          <select
            value={draftFilters.state}
            onChange={(e) => setDraftFilters({ ...draftFilters, state: e.target.value })}
            className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          >
            <option value="all">All States &amp; Regions</option>
            {stateOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">City / Location</label>
          <div className="relative mt-1">
            <MapPin className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              list="marketplace-city-options"
              value={draftFilters.city === 'all' ? '' : draftFilters.city}
              onChange={(e) =>
                setDraftFilters({
                  ...draftFilters,
                  city: e.target.value.trim() ? e.target.value : 'all',
                })
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleApplyFilters();
              }}
              placeholder="All cities or type any location..."
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-2.5 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
            <datalist id="marketplace-city-options">
              {cityOptions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        </div>
      </div>

      {/* Condition, New/Used, Trade Terms & Pricing/Quantity */}
      <div className="space-y-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">New &amp; Used Group</label>
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'new', label: 'New / Unused' },
                { id: 'used', label: 'Used / Refurb' },
                { id: 'scrap', label: 'Scrap Lots' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDraftFilters({ ...draftFilters, conditionGroup: opt.id })}
                className={`h-8 rounded-md border px-2 text-[11px] font-semibold transition-colors ${
                  draftFilters.conditionGroup === opt.id
                    ? 'border-[#0F233C] bg-[#0F233C] text-white'
                    : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#0F172A] hover:border-[#1E4FD6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F233C]">Exact Condition</label>
          <select
            value={draftFilters.condition}
            onChange={(e) =>
              setDraftFilters({
                ...draftFilters,
                condition: e.target.value as FilterState['condition'],
              })
            }
            className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
          >
            <option value="all">Any Condition</option>
            <option value="New / Unused">New / Unused</option>
            <option value="Used Operational">Used Operational</option>
            <option value="Refurbished">Refurbished</option>
            <option value="Industrial Scrap / Arising">Industrial Scrap / Arising</option>
          </select>
        </div>

        <div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">
                Min Price {draftFilters.currency !== 'all' ? `(${draftFilters.currency})` : ''}
              </label>
              <input
                type="number"
                min={0}
                value={draftFilters.minPrice}
                onChange={(e) => setDraftFilters({ ...draftFilters, minPrice: e.target.value })}
                placeholder="0"
                className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2 font-mono text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">
                Max Price {draftFilters.currency !== 'all' ? `(${draftFilters.currency})` : ''}
              </label>
              <input
                type="number"
                min={0}
                value={draftFilters.maxPrice}
                onChange={(e) => setDraftFilters({ ...draftFilters, maxPrice: e.target.value })}
                placeholder="Any"
                className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2 font-mono text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {pricePresets.map((preset) => {
              const isSelected =
                draftFilters.minPrice === preset.min && draftFilters.maxPrice === preset.max;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    setDraftFilters({
                      ...draftFilters,
                      minPrice: isSelected ? '' : preset.min,
                      maxPrice: isSelected ? '' : preset.max,
                    })
                  }
                  className={`rounded border px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                    isSelected
                      ? 'border-[#1E4FD6] bg-[#EFF6FF] text-[#1E4FD6]'
                      : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#1E4FD6]/50 hover:text-[#0F233C]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          {(draftFilters.minPrice || draftFilters.maxPrice) && draftFilters.currency === 'all' && (
            <p className="mt-1.5 text-[10.5px] leading-snug text-[#64748B]">
              Tip: select a currency below for exact cross-currency price filtering.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-semibold text-[#0F233C]">Min Qty Avail.</label>
            <input
              type="number"
              min={0}
              value={draftFilters.minQuantity}
              onChange={(e) => setDraftFilters({ ...draftFilters, minQuantity: e.target.value })}
              placeholder="e.g. 5"
              className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2 font-mono text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F233C]">Max MOQ</label>
            <input
              type="number"
              min={1}
              value={draftFilters.maxMoq}
              onChange={(e) => setDraftFilters({ ...draftFilters, maxMoq: e.target.value })}
              placeholder="Any MOQ"
              className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2 font-mono text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-semibold text-[#0F233C]">Currency</label>
            <select
              value={draftFilters.currency}
              onChange={(e) => setDraftFilters({ ...draftFilters, currency: e.target.value })}
              className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2 text-xs font-semibold text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            >
              <option value="all">All</option>
              {TRADE_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code} ({CURRENCY_META[code].symbol})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F233C]">Trade Terms</label>
            <select
              value={draftFilters.tradeTerms}
              onChange={(e) => setDraftFilters({ ...draftFilters, tradeTerms: e.target.value })}
              className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2 text-xs font-semibold text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            >
              <option value="all">All Terms</option>
              {INCOTERMS_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.code === 'Local' ? 'Local (Domestic)' : opt.code}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Explicit Apply Filters & Clear All Controls */}
      <div className="sticky bottom-0 z-10 -mx-5 -mb-5 space-y-2 rounded-b-lg border-t border-[#E2E8F0] bg-white px-5 pb-4 pt-3 shadow-[0_-6px_16px_rgba(15,35,60,0.06)]">
        <button
          type="button"
          onClick={handleApplyFilters}
          className={`flex h-10 w-full items-center justify-center rounded-md text-xs font-semibold text-white transition-colors ${
            hasPendingSidebarChanges
              ? 'bg-[#1E4FD6] hover:bg-[#183FA8]'
              : 'bg-[#0F233C] hover:bg-[#1E4FD6]'
          }`}
        >
          {hasPendingSidebarChanges ? 'Apply Changes' : 'Apply Filters'}
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="flex h-9 w-full items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
        >
          Clear All Filters
        </button>
      </div>

      {/* Clear separation notice linking Official E-Auctions externally */}
      <div className="rounded-xl border border-[#1B3554] border-t-2 border-t-[#B68A2D] bg-[#091729] p-4 text-white">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#E5D1A4]">
          <ExternalLink className="h-3.5 w-3.5 text-[#C9972C]" />
          <span>Official E-Auctions Portal</span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[#CBD5E1]">
          Looking for EMD-backed Forward, Reverse, or Bank SARFAESI auction catalogues?
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-3">
          <Link
            to="/auctions"
            className="text-xs font-semibold text-white hover:text-[#E5D1A4]"
          >
            Auction Hub →
          </Link>
          <a
            href={siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E5D1A4] hover:underline"
          >
            <span>globaleauctions.in</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen bg-[#F6F8FB]">
      {/* Crisp Enterprise Catalogue Header */}
      <div className="border-b border-[#E2E8F0] bg-white py-7">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <Link to="/" className="hover:text-[#1E4FD6]">
              Home
            </Link>
            <span>/</span>
            <span className="font-semibold text-[#091729]">Product Catalogue</span>
            {appliedFilters.category !== 'all' && (
              <>
                <span>/</span>
                <span className="font-semibold text-[#1E4FD6]">{activeCategoryName}</span>
              </>
            )}
          </div>

          <div className="mt-3 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-bold tracking-wide text-[#7A5912] uppercase">
                GLOBAL E-MARKETPLACE · Domestic &amp; International B2B Trade
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#091729] sm:text-3xl">
                Industrial Products &amp; Materials Catalogue
              </h1>
              <p className="mt-1 text-sm font-semibold text-[#7A5912] sm:text-[15px]">
                {taglines.marketplace}
              </p>
              <p className="mt-1.5 text-sm text-[#64748B]">
                Showing{' '}
                <span className="font-mono font-semibold text-[#091729] tabular-nums">
                  {filteredListings.length}
                </span>{' '}
                active products in {activeCategoryName}
                {appliedFilters.subcategory !== 'all' ? ` · ${appliedFilters.subcategory}` : ''}
                {appliedFilters.city !== 'all' ? ` · ${appliedFilters.city}` : ''}
                {appliedFilters.state !== 'all' ? ` · ${appliedFilters.state}` : ''}
                {appliedFilters.country !== 'all' ? ` · ${appliedFilters.country}` : ''}
                {isFetchingServer ? ' (updating...)' : '.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/categories"
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6] whitespace-nowrap"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#1E4FD6]" />
                <span>All {categories.length} Categories</span>
              </Link>
              <Link
                to="/post-ad"
                className="inline-flex h-10 items-center gap-2 rounded-md bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] whitespace-nowrap"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Post Free Product</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        {/* Country-Based Quick Discovery & Saved Searches Bar */}
        <div className="mb-3 flex items-center justify-between gap-3 overflow-x-auto rounded-md border border-[#E2E8F0] bg-white px-3 py-2 no-scrollbar">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#0F233C] whitespace-nowrap">
              <Globe className="h-3.5 w-3.5 text-[#1E4FD6]" />
              <span>Country:</span>
            </span>
            <button
              type="button"
              onClick={() => applyImmediatePatch({ country: 'all' })}
              className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                appliedFilters.country === 'all'
                  ? 'border-[#091729] bg-[#091729] text-white'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#1E4FD6]'
              }`}
            >
              All ({activeBaseListings.length})
            </button>
            {countryDiscoveryCounts.map((item) => {
              const active = appliedFilters.country.toLowerCase() === item.country.toLowerCase();
              return (
                <button
                  key={item.country}
                  type="button"
                  onClick={() => applyImmediatePatch({ country: active ? 'all' : item.country })}
                  className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#1E4FD6] bg-[#EFF6FF] text-[#1E4FD6]'
                      : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#1E4FD6]'
                  }`}
                >
                  {item.country}{' '}
                  <span className="font-mono text-[10px] opacity-80 tabular-nums">
                    ({item.count})
                  </span>
                </button>
              );
            })}
          </div>
          <Link
            to="/saved"
            className="hidden shrink-0 items-center gap-1 text-[11px] font-semibold text-[#1E4FD6] hover:underline whitespace-nowrap sm:inline-flex"
          >
            <Bookmark className="h-3 w-3" />
            <span>Saved Searches{savedSearches.length > 0 ? ` (${savedSearches.length})` : ''}</span>
          </Link>
        </div>

        {/* Search Autocomplete + Collapsible Filters Toggle + Sort + Wishlist + View Switcher Bar */}
        <div className="mb-4 flex flex-col gap-3 rounded-md border border-[#E2E8F0] bg-white p-3 lg:flex-row lg:items-center lg:justify-between">
          <div ref={searchWrapRef} className="relative flex-1">
            <div className="flex items-center gap-2.5 px-2">
              <Search className="h-4 w-4 shrink-0 text-[#64748B]" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSuggestionsOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                  setSuggestionsOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    recordSearch(searchQuery.trim());
                    setSuggestionsOpen(false);
                    syncUrlWithFilters(appliedFilters, searchQuery, sortBy);
                  } else if (e.key === 'Escape') {
                    setSuggestionsOpen(false);
                  }
                }}
                placeholder="Search products, manufacturers, specs, categories, cities, countries, or code..."
                aria-label="Search marketplace catalogue"
                className="h-9 w-full text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
              />
              {trimmedQuery && (
                <>
                  <button
                    type="button"
                    onClick={() => toggleSavedSearch(trimmedQuery)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold whitespace-nowrap ${
                      isSavedCurrent
                        ? 'border-[#1E4FD6] bg-[#1E4FD6] text-white'
                        : 'border-[#E2E8F0] text-[#0F172A] hover:border-[#1E4FD6]'
                    }`}
                  >
                    <Bookmark className="h-3 w-3" />
                    <span>{isSavedCurrent ? 'Saved' : 'Save Search'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      syncUrlWithFilters(appliedFilters, '', sortBy);
                    }}
                    className="text-[#64748B] hover:text-[#0F172A]"
                    aria-label="Clear search"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>

            {/* Live Autocomplete Dropdown */}
            {suggestionsOpen &&
              trimmedQuery &&
              (autocompleteSuggestions.cats.length > 0 ||
                autocompleteSuggestions.cities.length > 0 ||
                autocompleteSuggestions.items.length > 0) && (
                <div className="absolute left-0 right-0 top-11 z-40 overflow-hidden rounded-md border border-[#E2E8F0] bg-white shadow-xl">
                  <div className="max-h-96 divide-y divide-[#E2E8F0] overflow-y-auto">
                    {autocompleteSuggestions.cats.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[11px] font-semibold text-[#64748B]">
                          Matching Categories
                        </p>
                        <div className="flex flex-wrap gap-1.5 px-2 py-1">
                          {autocompleteSuggestions.cats.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                setSuggestionsOpen(false);
                                applyImmediatePatch({ category: cat.slug, subcategory: 'all' });
                              }}
                              className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 py-1 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                            >
                              <FolderOpen className="h-3 w-3 text-[#1E4FD6]" />
                              <span>{cat.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {autocompleteSuggestions.cities.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[11px] font-semibold text-[#64748B]">
                          Matching Locations
                        </p>
                        <div className="flex flex-wrap gap-1.5 px-2 py-1">
                          {autocompleteSuggestions.cities.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                setSuggestionsOpen(false);
                                applyImmediatePatch({ city: c });
                              }}
                              className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                            >
                              <MapPin className="h-3 w-3 text-[#1E4FD6]" />
                              <span>{c}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {autocompleteSuggestions.items.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[11px] font-semibold text-[#64748B]">
                          Direct Product Matches
                        </p>
                        {autocompleteSuggestions.items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              recordSearch(trimmedQuery);
                              setSuggestionsOpen(false);
                              navigate(`/listing/${item.id}`);
                            }}
                            className="flex w-full items-center justify-between gap-3 rounded px-2.5 py-2 text-left hover:bg-[#F4F6F9]"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-[#0F233C]">
                                {item.title}
                              </p>
                              <p className="truncate text-[11px] text-[#64748B]">
                                <Package className="mr-1 inline h-3 w-3 text-[#1E4FD6]" />
                                {item.categoryName} · {item.city}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-xs font-bold text-[#0F233C] tabular-nums">
                              {item.price > 0
                                ? formatMoney(item.price, item.currency || 'INR')
                                : 'Request Price'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-2.5 lg:border-l lg:border-t-0 lg:pl-3 lg:pt-0">
            <button
              type="button"
              onClick={() => setDesktopFiltersOpen((p) => !p)}
              aria-expanded={desktopFiltersOpen}
              className="hidden lg:inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1E4FD6] whitespace-nowrap"
            >
              {desktopFiltersOpen ? (
                <ChevronLeft className="h-3.5 w-3.5 text-[#1E4FD6]" />
              ) : (
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#1E4FD6]" />
              )}
              <span>{desktopFiltersOpen ? 'Hide Filters' : 'Show Filters'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((p) => !p)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#1E4FD6]" />
              <span>Filters</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!user) {
                  openWishlistAuthPrompt();
                  return;
                }
                applyImmediatePatch({ savedOnly: !appliedFilters.savedOnly });
              }}
              aria-pressed={appliedFilters.savedOnly}
              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                appliedFilters.savedOnly
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#1E4FD6]'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${
                  appliedFilters.savedOnly ? 'fill-current' : 'text-rose-500'
                }`}
              />
              <span>Wishlist ({user ? watchlist.length : 0})</span>
            </button>

            <Link
              to="/compare"
              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                compareIds.length > 0
                  ? 'border-[#1E4FD6] bg-[#1E4FD6]/10 text-[#1E4FD6]'
                  : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F4F6F9]'
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
              <span>Compare ({compareIds.length})</span>
            </Link>

            <div className="flex items-center gap-1.5">
              <label htmlFor="mkt-sort" className="text-xs font-medium text-[#64748B]">
                Sort:
              </label>
              <select
                id="mkt-sort"
                value={sortBy}
                onChange={(e) => {
                  const nextSort = e.target.value as SortOption;
                  setSortBy(nextSort);
                  setCurrentPage(1);
                  syncUrlWithFilters(appliedFilters, searchQuery, nextSort);
                }}
                className="h-9 rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              >
                <option value="latest">Latest Products</option>
                <option value="relevance">Relevance</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="most_viewed">Most Viewed</option>
              </select>
            </div>

            <div className="hidden items-center rounded-md border border-[#E2E8F0] bg-[#F4F6F9] p-0.5 sm:inline-flex">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
                className={`inline-flex h-7 w-7 items-center justify-center rounded transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white text-[#0F233C] shadow-2xs'
                    : 'text-[#64748B] hover:text-[#0F233C]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                className={`inline-flex h-7 w-7 items-center justify-center rounded transition-colors ${
                  viewMode === 'list'
                    ? 'bg-white text-[#0F233C] shadow-2xs'
                    : 'text-[#64748B] hover:text-[#0F233C]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Saved / Recent Search Quick Chips */}
        {(savedSearches.length > 0 || recentSearches.length > 0) && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] font-semibold text-[#64748B]">Quick Searches:</span>
            {savedSearches.slice(0, 4).map((term) => (
              <button
                key={`saved-${term}`}
                type="button"
                onClick={() => {
                  setSearchQuery(term);
                  setCurrentPage(1);
                  syncUrlWithFilters(appliedFilters, term, sortBy);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#1E4FD6]/30 bg-white px-2.5 py-1 font-semibold text-[#1E4FD6] hover:bg-[#1E4FD6]/5"
              >
                <Bookmark className="h-3 w-3" />
                <span>{term}</span>
              </button>
            ))}
            {recentSearches
              .filter((r) => !savedSearches.includes(r))
              .slice(0, 4)
              .map((term) => (
                <button
                  key={`rec-${term}`}
                  type="button"
                  onClick={() => {
                    setSearchQuery(term);
                    setCurrentPage(1);
                    syncUrlWithFilters(appliedFilters, term, sortBy);
                  }}
                  className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[#64748B] hover:border-[#1E4FD6] hover:text-[#0F172A]"
                >
                  {term}
                </button>
              ))}
          </div>
        )}

        {/* Active Filter Tags Strip */}
        {activeFilterTags.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#64748B]">Active Filters:</span>
            {activeFilterTags.map((tag) => (
              <button
                key={tag.key}
                type="button"
                onClick={() => tag.onClear()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#1E4FD6]/30 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F233C] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
              >
                <span>{tag.label}</span>
                <X className="h-3 w-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-semibold text-[#1E4FD6] hover:underline"
            >
              Clear All
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {desktopFiltersOpen && <div className="hidden lg:col-span-3 lg:block">{filterPanel}</div>}

          <AnimatePresence>
            {mobileFiltersOpen && (
              <motion.div
                initial={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
                animate={prefersReducedMotion ? undefined : { opacity: 1, height: 'auto' }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: ENTERPRISE_EASE }}
                className="overflow-hidden lg:hidden"
              >
                {filterPanel}
              </motion.div>
            )}
          </AnimatePresence>

          <div className={desktopFiltersOpen ? 'lg:col-span-9' : 'lg:col-span-12'}>
            {/* Asset Type + New/Used Quick Tabs */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-white p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Assets' },
                    { id: 'scrap', label: 'Scrap Metals' },
                    { id: 'machinery', label: 'Machinery & CNC' },
                    { id: 'equipment', label: 'Plant & Electrical' },
                    { id: 'surplus', label: 'Surplus Materials' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => applyImmediatePatch({ type: tab.id })}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      appliedFilters.type === tab.id
                        ? 'bg-[#0F233C] text-white'
                        : 'text-[#64748B] hover:bg-[#F4F6F9] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 border-t border-[#E2E8F0] pt-2 sm:border-l sm:border-t-0 sm:pl-2 sm:pt-0">
                {(
                  [
                    { id: 'all', label: 'All Conditions' },
                    { id: 'new', label: 'New' },
                    { id: 'used', label: 'Used' },
                  ] as const
                ).map((cg) => (
                  <button
                    key={cg.id}
                    type="button"
                    onClick={() => applyImmediatePatch({ conditionGroup: cg.id })}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      appliedFilters.conditionGroup === cg.id
                        ? 'bg-[#1E4FD6] text-white'
                        : 'text-[#64748B] hover:bg-[#F4F6F9] hover:text-[#0F172A]'
                    }`}
                  >
                    {cg.label}
                  </button>
                ))}
              </div>
            </div>

            {appliedFilters.category !== 'all' && subcategoryOptions.length > 0 && (
              <div className="mb-5 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#64748B]">Subcategories:</span>
                <button
                  type="button"
                  onClick={() => applyImmediatePatch({ subcategory: 'all' })}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    appliedFilters.subcategory === 'all'
                      ? 'border-[#0F233C] bg-[#0F233C] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#1E4FD6]'
                  }`}
                >
                  All in {activeCategoryName}
                </button>
                {subcategoryOptions.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => applyImmediatePatch({ subcategory: sub })}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      appliedFilters.subcategory === sub
                        ? 'border-[#1E4FD6] bg-[#1E4FD6] text-white'
                        : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#1E4FD6]'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}

            {!monetizationSettings.freeLaunchPhase && matchingSponsoredAd && (
              <Link
                to={matchingSponsoredAd.targetUrl || '/marketplace'}
                onClick={() => trackAdCampaignEvent(matchingSponsoredAd.id, 'click')}
                className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#2563EB]/30 bg-[#0F233C] px-5 py-4 text-white transition-colors hover:bg-[#17304F]"
              >
                <div className="min-w-0">
                  <span className="font-mono text-xs font-semibold text-[#93C5FD]">
                    Sponsored Partner · {matchingSponsoredAd.companyName}
                  </span>
                  <h3 className="mt-0.5 font-display text-sm font-bold text-white sm:text-base">
                    {matchingSponsoredAd.headline}
                  </h3>
                  {matchingSponsoredAd.subheadline && (
                    <p className="mt-0.5 text-xs text-slate-300">
                      {matchingSponsoredAd.subheadline}
                    </p>
                  )}
                </div>
                <span className="shrink-0 rounded-md bg-[#1E4FD6] px-3.5 py-2 text-xs font-semibold text-white">
                  Explore Supplier →
                </span>
              </Link>
            )}

            {(listingsLoading || isFetchingServer) && pagedListings.length === 0 ? (
              <div
                aria-label="Loading industrial listings"
                className={
                  desktopFiltersOpen
                    ? 'grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3'
                    : 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                }
              >
                {[1, 2, 3, 4, 5, 6].map((idx) => (
                  <div
                    key={idx}
                    className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-4"
                  >
                    <div className="skeleton-shimmer aspect-[4/3] w-full rounded-lg" />
                    <div className="skeleton-shimmer mt-4 h-4 w-3/4 rounded" />
                    <div className="skeleton-shimmer mt-2 h-3 w-1/2 rounded" />
                    <div className="skeleton-shimmer mt-5 h-8 w-full rounded-lg" />
                  </div>
                ))}
              </div>
            ) : listingsError && pagedListings.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-10 text-center">
                <h3 className="font-display text-lg font-bold text-[#091729]">
                  Unable to Load Marketplace Catalogue
                </h3>
                <p className="mt-2 text-sm text-[#64748B]">{listingsError}</p>
                <button
                  type="button"
                  onClick={() => void retryMarketplaceLoad()}
                  className="mt-5 inline-flex items-center rounded-lg bg-[#1E4FD6] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1941B3]"
                >
                  Retry
                </button>
              </div>
            ) : pagedListings.length === 0 ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-12 text-center">
                <h3 className="font-display text-lg font-bold text-[#091729]">
                  No matching industrial listings found
                </h3>
                <p className="mt-2 text-sm text-[#64748B]">
                  Try widening your location, category, manufacturer, MOQ, or price filters.
                </p>
                <button
                  type="button"
                  onClick={handleReset}
                  className="mt-5 inline-flex items-center rounded-lg bg-[#091729] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E4FD6]"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <>
                <div
                  className={`transition-opacity duration-150 ${
                    isFetchingServer ? 'opacity-85' : 'opacity-100'
                  } ${
                    viewMode === 'list'
                      ? 'space-y-4'
                      : desktopFiltersOpen
                      ? 'grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3'
                      : 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                  }`}
                >
                  {pagedListings.map((listing) => (
                    <ListingCard key={listing.id} listing={listing} layout={viewMode} />
                  ))}
                </div>
                <div className="mt-8">
                  <Pagination
                    currentPage={safePage}
                    totalPages={totalPages}
                    onPageChange={setCurrentPage}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
