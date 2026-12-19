import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  ExternalLink,
  Globe,
  Heart,
  Layers,
  LogOut,
  MapPin,
  Menu,
  PlusCircle,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { INDUSTRIAL_HUB_CITIES, PRIMARY_CATEGORY_GROUPS } from '../../data/categories';
import { BrandLogo } from '../common/BrandLogo';
import { Search } from '../common/Search';
import { getDashboardPath, isStaffRole, ROLE_LABELS } from '../../utils/rbac';
import { formatDateShort } from '../../utils/formatters';
import { TRADE_COUNTRIES } from '../../utils/tradeUtils';

const ENTERPRISE_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const HEADER_EXPORT_COUNTRIES = TRADE_COUNTRIES.slice(0, 10).map((c) => c.name);

export const Navbar: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const {
    categories,
    siteConfig,
    watchlist,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useMarketplace();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const megaRef = useRef<HTMLDivElement>(null);
  const megaTriggerRef = useRef<HTMLButtonElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const notifTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    setMegaOpen(false);
    setMobileOpen(false);
    setAccountMenuOpen(false);
    setNotifOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (megaRef.current && !megaRef.current.contains(target)) {
        setMegaOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (megaOpen) {
        setMegaOpen(false);
        megaTriggerRef.current?.focus();
      }
      if (accountMenuOpen) {
        setAccountMenuOpen(false);
        accountTriggerRef.current?.focus();
      }
      if (notifOpen) {
        setNotifOpen(false);
        notifTriggerRef.current?.focus();
      }
      if (mobileOpen) {
        setMobileOpen(false);
        mobileTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [megaOpen, accountMenuOpen, notifOpen, mobileOpen]);

  const portalPath = getDashboardPath(user?.role);

  const portalLabel =
    user?.role === 'admin'
      ? 'Admin Portal'
      : isStaffRole(user?.role)
      ? 'Staff Console'
      : user?.role === 'both'
      ? 'Buyer + Seller Portal'
      : user?.role === 'seller'
      ? 'Seller Portal'
      : 'Buyer Portal';

  const savedCount = isAuthenticated ? watchlist.length : 0;
  const unreadNotifCount = isAuthenticated ? notifications.filter((n) => !n.read).length : 0;

  const searchParams = new URLSearchParams(location.search);
  const searchType = searchParams.get('type');
  const searchCategory = searchParams.get('category');
  const isExporterFilter = searchParams.get('exporterOnly') === 'true';
  const activeCity = searchParams.get('city') || '';
  const activeCountry = searchParams.get('country') || '';

  const locationValue = activeCity
    ? `city:${activeCity}`
    : activeCountry
    ? `country:${activeCountry}`
    : 'all';

  const handleHeaderLocationChange = (value: string) => {
    const nextParams = new URLSearchParams(
      location.pathname === '/marketplace' ? location.search : ''
    );
    nextParams.delete('city');
    nextParams.delete('country');
    if (value.startsWith('city:')) {
      nextParams.set('city', value.slice(5));
    } else if (value.startsWith('country:')) {
      nextParams.set('country', value.slice(8));
    }
    const qs = nextParams.toString();
    navigate(qs ? `/marketplace?${qs}` : '/marketplace');
  };

  const isMachineryActive =
    location.pathname === '/marketplace' &&
    (searchType === 'machinery' || searchCategory === 'machinery');
  const isElectricalActive =
    location.pathname === '/marketplace' &&
    (searchCategory === 'electrical-items' || searchCategory === 'cable-scrap');
  const isScrapActive = location.pathname === '/marketplace' && searchType === 'scrap';
  const isGlobalTradeActive = location.pathname === '/marketplace' && isExporterFilter;
  const isMarketplaceAllActive =
    location.pathname === '/marketplace' &&
    !searchType &&
    !searchCategory &&
    !isExporterFilter;

  const externalAuctionUrl = siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in';

  const stripLinkClass = (active: boolean) =>
    `relative flex h-10 items-center text-[12.5px] font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 ${
      active ? 'text-white' : 'text-[#CBD5E1] hover:text-white'
    }`;

  const renderStripIndicator = (active: boolean) =>
    active ? (
      <motion.span
        layoutId={prefersReducedMotion ? undefined : 'nav-strip-indicator'}
        transition={{ duration: 0.2, ease: ENTERPRISE_EASE }}
        className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#C9972C]"
      />
    ) : null;

  return (
    <header className="sticky top-0 z-40 border-b border-[#0F233C]/20 bg-white shadow-[0_2px_12px_-4px_rgba(9,23,41,0.12)]">
      {/* Row 1: Primary Corporate Identity, Location, Wide Search & Utility Actions */}
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2.5 px-4 sm:h-16 sm:gap-3.5 sm:px-6 lg:px-8">
        <Link to="/" aria-label="GLOBAL E-MARKETPLACE Home" className="shrink-0">
          <BrandLogo variant="light" />
        </Link>

        {/* Global Location Selector */}
        <div className="hidden lg:flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 text-xs text-[#0F233C] transition-colors hover:border-[#1E4FD6]/50">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
          <select
            value={locationValue}
            onChange={(e) => handleHeaderLocationChange(e.target.value)}
            aria-label="Filter marketplace by location"
            className="max-w-[136px] bg-transparent pr-1 text-xs font-semibold text-[#0F233C] focus:outline-none"
          >
            <option value="all">All Locations</option>
            <optgroup label="Indian Industrial Hubs">
              {INDUSTRIAL_HUB_CITIES.map((item) => (
                <option key={item.city} value={`city:${item.city}`}>
                  {item.city}, {item.state}
                </option>
              ))}
            </optgroup>
            <optgroup label="Countries">
              {HEADER_EXPORT_COUNTRIES.map((country) => (
                <option key={country} value={`country:${country}`}>
                  {country}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {/* Prominent Wide Desktop Search Bar */}
        <div className="hidden min-w-0 flex-1 max-w-xl lg:block lg:max-w-2xl">
          <Search variant="header" />
        </div>

        {/* Utility Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/post-ad"
            className="hidden md:inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-3.5 text-xs font-semibold text-white ring-1 ring-[#C9972C]/35 shadow-[0_2px_8px_-2px_rgba(30,79,214,0.4)] transition-colors duration-150 hover:bg-[#1941B3] whitespace-nowrap shrink-0"
          >
            <PlusCircle className="h-3.5 w-3.5 text-[#F6E6BE]" />
            <span>Post Free Product</span>
          </Link>

          <Link
            to="/saved"
            aria-label={`Saved products (${savedCount})`}
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#334155] transition-colors duration-150 hover:border-[#1E4FD6]/50 hover:text-[#1E4FD6] whitespace-nowrap shrink-0"
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                savedCount > 0 ? 'fill-[#1E4FD6] text-[#1E4FD6]' : 'text-[#64748B]'
              }`}
            />
            <span className="hidden 2xl:inline">Wishlist</span>
            <span className="font-mono text-[11px] font-bold text-[#1E4FD6] tabular-nums">
              {savedCount}
            </span>
          </Link>

          {/* Notifications Bell Popover */}
          <div ref={notifRef} className="relative hidden sm:block shrink-0">
            <button
              ref={notifTriggerRef}
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label={`Notifications (${unreadNotifCount} unread)`}
              aria-expanded={notifOpen}
              className="relative inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#334155] transition-colors duration-150 hover:border-[#2563EB]/50 hover:text-[#1E4FD6] whitespace-nowrap"
            >
              <Bell className="h-3.5 w-3.5 text-[#64748B]" />
              {unreadNotifCount > 0 && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded bg-[#1E4FD6] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={prefersReducedMotion ? undefined : { opacity: 0, y: 6 }}
                  animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: 4 }}
                  transition={{ duration: 0.16, ease: ENTERPRISE_EASE }}
                  className="absolute right-0 top-11 z-50 w-80 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
                    <div>
                      <p className="text-xs font-bold text-[#0F233C]">Trade Alerts &amp; Updates</p>
                      <p className="text-[11px] text-[#64748B]">
                        {isAuthenticated
                          ? `${unreadNotifCount} unread marketplace notifications`
                          : 'Sign in to receive buyer & seller alerts'}
                      </p>
                    </div>
                    {isAuthenticated && unreadNotifCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllNotificationsRead()}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E4FD6] hover:underline"
                      >
                        <CheckCheck className="h-3 w-3" />
                        <span>Mark all</span>
                      </button>
                    )}
                  </div>

                  {!isAuthenticated ? (
                    <div className="p-4 text-center">
                      <p className="text-xs leading-relaxed text-[#64748B]">
                        Sign in to track buyer enquiries, RFQ quotations, and listing approvals in real time.
                      </p>
                      <div className="mt-3 flex items-center justify-center gap-2">
                        <Link
                          to="/login"
                          className="inline-flex h-8 items-center rounded-md bg-[#1E4FD6] px-3 text-xs font-semibold text-white hover:bg-[#1941B3]"
                        >
                          Sign In
                        </Link>
                        <Link
                          to="/register"
                          className="inline-flex h-8 items-center rounded-md border border-[#E2E8F0] px-3 text-xs font-semibold text-[#0F233C] hover:bg-[#F8FAFC]"
                        >
                          Register Free
                        </Link>
                      </div>
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#64748B]">
                      No notifications yet. Activity on your enquiries and listings will appear here.
                    </div>
                  ) : (
                    <div className="max-h-72 divide-y divide-[#E2E8F0] overflow-y-auto">
                      {notifications.slice(0, 8).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            markNotificationRead(item.id);
                            setNotifOpen(false);
                            if (item.targetRoute) {
                              navigate(item.targetRoute);
                            }
                          }}
                          className={`block w-full px-4 py-3 text-left transition-colors hover:bg-[#F8FAFC] ${
                            !item.read ? 'bg-[#EFF6FF]/50' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-[#0F233C]">{item.title}</p>
                            {!item.read && (
                              <span className="mt-1 h-2 w-2 shrink-0 rounded-sm bg-[#1E4FD6]" />
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[#64748B] line-clamp-2">
                            {item.message}
                          </p>
                          <p className="mt-1 font-mono text-[10px] text-[#94A3B8]">
                            {formatDateShort(item.timestamp)}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {!isAuthenticated ? (
            <div className="hidden sm:flex items-center gap-1.5">
              <Link
                to="/login"
                className="inline-flex h-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F233C] transition-colors duration-150 hover:border-[#1E4FD6]/50 hover:text-[#1E4FD6] whitespace-nowrap"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="inline-flex h-9 items-center justify-center rounded-lg bg-[#0F233C] px-3.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#1E4FD6] whitespace-nowrap"
              >
                Register
              </Link>
            </div>
          ) : (
            <div ref={accountRef} className="relative hidden sm:block">
              <button
                ref={accountTriggerRef}
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-expanded={accountMenuOpen}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0F233C] px-3.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#1E4FD6] whitespace-nowrap"
              >
                <UserIcon className="h-3.5 w-3.5 text-[#93C5FD]" />
                <span>{portalLabel}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    accountMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {accountMenuOpen && (
                  <motion.div
                    initial={prefersReducedMotion ? undefined : { opacity: 0, y: 6 }}
                    animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: 4 }}
                    transition={{ duration: 0.16, ease: ENTERPRISE_EASE }}
                    className="absolute right-0 top-11 z-50 w-64 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-xl"
                  >
                    <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                      <p className="truncate text-xs font-bold text-[#0F233C]">
                        {user?.name || 'Authorized Account'}
                      </p>
                      <p className="truncate text-[11px] text-[#64748B]">
                        {user?.companyName} · {user?.role ? ROLE_LABELS[user.role] : ''}
                      </p>
                    </div>
                    <div className="p-1.5">
                      <Link
                        to={portalPath}
                        className="flex items-center justify-between rounded-md px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F4F6F9] hover:text-[#1E4FD6]"
                      >
                        <span>Open {portalLabel}</span>
                        <span className="text-[11px] text-[#1E4FD6]">Dashboard →</span>
                      </Link>
                      <Link
                        to="/saved"
                        className="flex items-center justify-between rounded-md px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F4F6F9] hover:text-[#1E4FD6]"
                      >
                        <span>Saved Products ({savedCount})</span>
                      </Link>
                      {!isStaffRole(user?.role) && (
                        <Link
                          to="/post-ad"
                          className="flex items-center justify-between rounded-md px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F4F6F9] hover:text-[#1E4FD6]"
                        >
                          <span>Post Free Product</span>
                        </Link>
                      )}
                      <a
                        href={externalAuctionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between rounded-md px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F4F6F9] hover:text-[#1E4FD6]"
                      >
                        <span>Official E-Auctions</span>
                        <ExternalLink className="h-3 w-3 text-[#64748B]" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          void logout();
                        }}
                        className="mt-1 flex w-full items-center gap-2 border-t border-[#E2E8F0] px-3 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <button
            ref={mobileTriggerRef}
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0F233C] hover:bg-[#F4F6F9] lg:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Compact Search Strip (< lg) */}
      <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 sm:px-6 lg:hidden">
        <Search variant="mobile" />
      </div>

      {/* Row 2: Deep Navy Category & Navigation Strip with subtle gold accent rule */}
      <div className="relative hidden border-t border-[#B68A2D]/40 bg-[#091729] text-white lg:block">
        <div className="mx-auto flex h-10 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-4 xl:gap-5">
            {/* Mega-menu All Categories Trigger */}
            <div ref={megaRef} className="shrink-0">
              <button
                ref={megaTriggerRef}
                type="button"
                onClick={() => setMegaOpen((prev) => !prev)}
                aria-expanded={megaOpen}
                aria-label="Browse all industrial categories"
                className={`inline-flex h-7 items-center gap-2 rounded-md border px-2.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                  megaOpen
                    ? 'border-[#C9972C] bg-[#1E4FD6] text-white'
                    : 'border-[#25456D] bg-[#0F233C] text-white hover:border-[#C9972C]/70 hover:bg-[#152E4D]'
                }`}
              >
                <Layers className="h-3.5 w-3.5 text-[#E5D1A4]" />
                <span>All Categories</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    megaOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {megaOpen && (
                  <motion.div
                    initial={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                    animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: ENTERPRISE_EASE }}
                    className="absolute left-0 right-0 top-full z-50 border-b border-[#E2E8F0] bg-white text-[#0F172A] shadow-2xl"
                  >
                    <div className="mx-auto max-w-[1440px] px-6 py-6">
                      <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                        <div>
                          <p className="text-xs font-semibold text-[#7A5912]">
                            GLOBAL E-MARKETPLACE · An Initiative of Global E-Auction Pvt. Ltd.
                          </p>
                          <p className="text-sm font-semibold text-[#091729]">
                            Browse All {PRIMARY_CATEGORY_GROUPS.length} Main Categories — Machinery, Metals, Electrical, Automotive, Chemicals, Agriculture, IT, Scrap &amp; More
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <Link
                            to="/categories"
                            className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-semibold text-[#0F233C] hover:border-[#2563EB] hover:text-[#1E4FD6]"
                          >
                            All {categories.length} Categories
                          </Link>
                          <Link
                            to="/post-ad"
                            className="rounded-md bg-[#1E4FD6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1941B3]"
                          >
                            Post Free Product
                          </Link>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3.5 xl:grid-cols-4">
                        {PRIMARY_CATEGORY_GROUPS.map((group) => {
                          const matchedCats = categories.filter(
                            (c) => c.primaryGroup === group
                          );
                          return (
                            <div
                              key={group}
                              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                            >
                              <Link
                                to={`/marketplace?group=${encodeURIComponent(group)}`}
                                className="text-xs font-bold text-[#0F233C] hover:text-[#1E4FD6]"
                              >
                                {group}
                              </Link>
                              <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1">
                                {matchedCats.map((c) => (
                                  <Link
                                    key={c.id}
                                    to={`/marketplace?category=${encodeURIComponent(c.slug)}`}
                                    className="text-[11px] font-medium text-[#64748B] hover:text-[#1E4FD6]"
                                  >
                                    {c.name}
                                  </Link>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Clean Single-Line Marketplace & Global Trade Links */}
            <nav
              className="flex items-center gap-5 xl:gap-6"
              aria-label="Category and marketplace navigation"
            >
              <NavLink to="/" end className={({ isActive }) => stripLinkClass(isActive)}>
                {({ isActive }) => (
                  <>
                    <span>Home</span>
                    {renderStripIndicator(isActive)}
                  </>
                )}
              </NavLink>

              <Link to="/marketplace" className={stripLinkClass(isMarketplaceAllActive)}>
                <span>Marketplace</span>
                {renderStripIndicator(isMarketplaceAllActive)}
              </Link>

              <Link
                to="/marketplace?type=machinery"
                className={stripLinkClass(isMachineryActive)}
              >
                <span>Machinery</span>
                {renderStripIndicator(isMachineryActive)}
              </Link>

              <Link to="/marketplace?type=scrap" className={stripLinkClass(isScrapActive)}>
                <span>Metal Scrap</span>
                {renderStripIndicator(isScrapActive)}
              </Link>

              <Link
                to="/marketplace?category=electrical-items"
                className={stripLinkClass(isElectricalActive)}
              >
                <span>Electrical</span>
                {renderStripIndicator(isElectricalActive)}
              </Link>

              <Link
                to="/marketplace?exporterOnly=true"
                className={stripLinkClass(isGlobalTradeActive)}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-[#93C5FD]" />
                  <span>Global Trade</span>
                </span>
                {renderStripIndicator(isGlobalTradeActive)}
              </Link>

              <Link
                to="/categories"
                className={`hidden xl:flex ${stripLinkClass(location.pathname === '/categories')}`}
              >
                <span>Categories</span>
                {renderStripIndicator(location.pathname === '/categories')}
              </Link>
            </nav>
          </div>

          {/* Right Strip: Official E-Auctions Hub, Corporate Pages & External Portal */}
          <div className="flex items-center gap-4 shrink-0 border-l border-white/15 pl-4">
            <NavLink
              to="/auctions"
              className={({ isActive }) => stripLinkClass(isActive)}
            >
              {({ isActive }) => (
                <>
                  <span>Global E-Auctions</span>
                  {renderStripIndicator(isActive)}
                </>
              )}
            </NavLink>

            <a
              href={externalAuctionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden xl:inline-flex h-7 items-center gap-1.5 rounded-md border border-[#B68A2D]/55 bg-[#B68A2D]/15 px-2.5 text-xs font-semibold text-[#F6E6BE] transition-colors duration-150 hover:border-[#C9972C] hover:bg-[#B68A2D] hover:text-[#091729] whitespace-nowrap"
            >
              <span>globaleauctions.in</span>
              <ExternalLink className="h-3 w-3" />
            </a>

            <Link
              to="/about"
              className="hidden xl:inline-flex h-10 items-center text-xs font-medium text-[#CBD5E1] transition-colors hover:text-white whitespace-nowrap"
            >
              About
            </Link>

            <Link
              to="/contact"
              className="inline-flex h-10 items-center text-xs font-medium text-[#CBD5E1] transition-colors hover:text-white whitespace-nowrap"
            >
              Contact
            </Link>
          </div>
        </div>
      </div>

      {/* Animated Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
            animate={prefersReducedMotion ? undefined : { opacity: 1, height: 'auto' }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: ENTERPRISE_EASE }}
            className="overflow-hidden border-t border-[#E2E8F0] bg-white lg:hidden"
          >
            <nav className="flex max-h-[76vh] flex-col space-y-1 overflow-y-auto px-4 py-4">
              <div className="mb-2 flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <MapPin className="h-4 w-4 shrink-0 text-[#1E4FD6]" />
                <select
                  value={locationValue}
                  onChange={(e) => {
                    handleHeaderLocationChange(e.target.value);
                    setMobileOpen(false);
                  }}
                  aria-label="Select marketplace location"
                  className="w-full bg-transparent text-xs font-semibold text-[#0F233C] focus:outline-none"
                >
                  <option value="all">All Locations &amp; Countries</option>
                  {INDUSTRIAL_HUB_CITIES.map((item) => (
                    <option key={item.city} value={`city:${item.city}`}>
                      {item.city}, {item.state}
                    </option>
                  ))}
                  {HEADER_EXPORT_COUNTRIES.map((country) => (
                    <option key={country} value={`country:${country}`}>
                      {country}
                    </option>
                  ))}
                </select>
              </div>
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-semibold text-[#0F233C] hover:bg-[#F4F6F9]"
              >
                Home
              </Link>
              <Link
                to="/saved"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-semibold text-[#0F233C] hover:bg-[#F4F6F9]"
              >
                <span className="inline-flex items-center gap-2">
                  <Heart className="h-4 w-4 text-[#1E4FD6]" />
                  <span>Saved Wishlist</span>
                </span>
                <span className="font-mono text-xs font-bold text-[#1E4FD6]">{savedCount}</span>
              </Link>
              <Link
                to="/marketplace"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-semibold text-[#0F233C] hover:bg-[#F4F6F9]"
              >
                All Marketplace Products
              </Link>
              <Link
                to="/marketplace?exporterOnly=true"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-semibold text-[#1E4FD6] hover:bg-[#EFF6FF]"
              >
                International Trade &amp; Exporters
              </Link>
              <Link
                to="/marketplace?type=machinery"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-medium text-[#334155] hover:bg-[#F4F6F9]"
              >
                Industrial Machinery &amp; CNC
              </Link>
              <Link
                to="/marketplace?type=scrap"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-medium text-[#334155] hover:bg-[#F4F6F9]"
              >
                Metal Scrap &amp; Recycling
              </Link>
              <Link
                to="/categories"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-medium text-[#334155] hover:bg-[#F4F6F9]"
              >
                Browse All {categories.length} Categories
              </Link>
              <Link
                to="/post-ad"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-semibold text-[#1E4FD6] hover:bg-[#EFF6FF]"
              >
                Post Free Product
              </Link>
              <Link
                to="/auctions"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-semibold text-[#0F233C] hover:bg-[#F4F6F9]"
              >
                <span>Global E-Auctions Hub</span>
              </Link>
              <a
                href={externalAuctionUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium text-[#7A5912] hover:bg-[#FBF6EA]"
              >
                <span>Official Portal (globaleauctions.in)</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#B68A2D]" />
              </a>
              <Link
                to="/about"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-medium text-[#334155] hover:bg-[#F4F6F9]"
              >
                About Us
              </Link>
              <Link
                to="/pricing"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-medium text-[#334155] hover:bg-[#F4F6F9]"
              >
                Free Launch &amp; Pricing
              </Link>
              <Link
                to="/contact"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-semibold text-[#0F233C] hover:bg-[#F4F6F9]"
              >
                Contact Us
              </Link>

              <div className="grid grid-cols-2 gap-2 pt-3">
                <Link
                  to={isAuthenticated ? portalPath : '/login'}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center justify-center rounded-lg bg-[#1E4FD6] px-4 text-sm font-semibold text-white"
                >
                  {isAuthenticated ? portalLabel : 'Login'}
                </Link>
                {!isAuthenticated ? (
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] items-center justify-center rounded-lg bg-[#0F233C] px-4 text-sm font-semibold text-white"
                  >
                    Register Free
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      void logout();
                    }}
                    className="flex min-h-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-4 text-sm font-semibold text-[#0F233C]"
                  >
                    Sign Out
                  </button>
                )}
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
