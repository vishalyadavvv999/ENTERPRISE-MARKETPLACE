import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronRight,
  LogOut,
  Menu,
  X,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { ROLE_LABELS } from '../../utils/rbac';
import { BrandLogo } from '../common/BrandLogo';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number | string;
  section?: string;
}

interface DashboardLayoutProps {
  portalTitle: string;
  navItems: SidebarNavItem[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  children: React.ReactNode;
  primaryAction?: React.ReactNode;
  headerSearch?: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  portalTitle,
  navItems,
  activeTab,
  onTabChange,
  children,
  primaryAction,
  headerSearch,
}) => {
  const { user, logout } = useAuth();
  const { notifications, markNotificationRead, markAllNotificationsRead } = useMarketplace();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const navigate = useNavigate();

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeItem = navItems.find((i) => i.id === activeTab);

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-[#F6F8FB] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#1B3554] bg-[#091729] text-slate-200 lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-[#B68A2D]/35 px-4">
          <Link to="/" aria-label="GLOBAL E-MARKETPLACE Home" className="min-w-0">
            <BrandLogo variant="dark" compact />
          </Link>
        </div>

        <div className="border-b border-white/10 bg-[#0D1E35] px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-semibold text-[#E5D1A4]">
              {portalTitle}
            </p>
            {user && (
              <span className="shrink-0 rounded border border-[#C9972C]/45 bg-[#B68A2D]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#E5D1A4]">
                {ROLE_LABELS[user.role]}
              </span>
            )}
          </div>
          <p className="mt-1.5 truncate text-sm font-bold text-white">
            {user?.companyName}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-400">
            {user?.name} · {user?.city}
          </p>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
          {navItems.map((item, idx) => {
            const active = item.id === activeTab;
            const prevSection = idx > 0 ? navItems[idx - 1].section : undefined;
            const showSection = Boolean(item.section && item.section !== prevSection);
            return (
              <React.Fragment key={item.id}>
                {showSection && (
                  <p
                    className={`px-3 text-[11px] font-semibold tracking-wide text-slate-400/90 ${
                      idx === 0 ? 'pb-1.5 pt-0.5' : 'pb-1.5 pt-5'
                    }`}
                  >
                    {item.section}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                    active
                      ? 'bg-[#1E4FD6] text-white shadow-xs ring-1 ring-[#C9972C]/45'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge !== 0 && (
                    <span
                      className={`ml-2 rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-white/5 text-[#E5D1A4]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="border-t border-white/10 bg-[#071120] p-4">
          <p className="mb-2.5 text-[10px] font-medium tracking-wide text-[#E5D1A4]/80">
            An Initiative of Global E-Auction Pvt. Ltd.
          </p>
          <div className="flex items-center justify-between">
            <Link
              to="/marketplace"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Marketplace</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#091729]/70 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-[#091729] text-slate-200">
            <div className="flex h-16 items-center justify-between border-b border-[#B68A2D]/35 px-5">
              <span className="font-display text-sm font-bold text-[#E5D1A4]">
                {portalTitle}
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Close portal navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-white/10 bg-[#0D1E35] px-5 py-3">
              <p className="truncate text-xs font-bold text-white">{user?.companyName}</p>
              <p className="truncate text-[11px] text-slate-400">
                {user?.name} · {user?.city}
              </p>
            </div>
            <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
              {navItems.map((item, idx) => {
                const active = item.id === activeTab;
                const prevSection = idx > 0 ? navItems[idx - 1].section : undefined;
                const showSection = Boolean(item.section && item.section !== prevSection);
                return (
                  <React.Fragment key={item.id}>
                    {showSection && (
                      <p
                        className={`px-3 text-[11px] font-semibold tracking-wide text-slate-400/90 ${
                          idx === 0 ? 'pb-1.5 pt-0.5' : 'pb-1.5 pt-4'
                        }`}
                      >
                        {item.section}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onTabChange(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] font-medium ${
                        active
                          ? 'bg-[#1E4FD6] text-white'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge !== undefined && item.badge !== 0 && (
                        <span className="font-mono text-xs tabular-nums">{item.badge}</span>
                      )}
                    </button>
                  </React.Fragment>
                );
              })}
            </nav>
            <div className="space-y-2 border-t border-white/10 p-4">
              <Link
                to="/marketplace"
                onClick={() => setSidebarOpen(false)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 py-2 text-xs font-medium text-slate-300 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Public Marketplace</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 py-2 text-xs font-medium text-white hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#091729] hover:bg-[#F6F8FB] lg:hidden"
              aria-label="Open portal navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 text-sm text-[#64748B] min-w-0">
              <span className="hidden sm:inline whitespace-nowrap">{portalTitle}</span>
              <ChevronRight className="hidden h-4 w-4 shrink-0 text-slate-400 sm:inline" />
              <span className="truncate font-semibold text-[#091729]">
                {activeItem?.label || 'Overview'}
              </span>
            </div>
          </div>

          {headerSearch && (
            <div className="hidden xl:block flex-1 max-w-md px-2">{headerSearch}</div>
          )}

          <div className="flex items-center gap-2.5 shrink-0">
            {primaryAction}

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0F233C] transition-colors hover:bg-[#F4F6F9]"
                aria-label="Toggle notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded bg-[#1E4FD6] px-1 font-mono text-[10px] font-semibold text-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                    <span className="text-xs font-semibold text-[#0F233C]">
                      Notifications ({unreadCount} unread)
                    </span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-xs font-semibold text-[#1E4FD6] hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 divide-y divide-[#E2E8F0] overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-[#64748B]">
                        No notifications right now.
                      </p>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <div
                          key={n.id}
                          className={`px-4 py-3 text-xs ${
                            n.read
                              ? 'bg-white text-[#64748B]'
                              : n.type === 'outbid'
                              ? 'bg-amber-50/70 text-[#0F233C]'
                              : 'bg-blue-50/50 text-[#0F233C]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold">{n.title}</p>
                            {n.type === 'outbid' && (
                              <span className="shrink-0 text-[11px] font-semibold text-amber-800">
                                Outbid
                              </span>
                            )}
                            {n.type === 'price_alert' && (
                              <span className="shrink-0 text-[11px] font-semibold text-[#1E4FD6]">
                                Price Alert
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[#64748B]">{n.message}</p>
                          {n.targetRoute ? (
                            <Link
                              to={n.targetRoute}
                              onClick={() => {
                                markNotificationRead(n.id);
                                setNotifOpen(false);
                              }}
                              className="mt-1.5 inline-block font-semibold text-[#1E4FD6] hover:underline"
                            >
                              {n.type === 'outbid'
                                ? 'Inspect Lot & Counter-Bid →'
                                : n.type === 'price_alert'
                                ? 'Inspect Matching Lot →'
                                : 'View Details →'}
                            </Link>
                          ) : !n.read ? (
                            <button
                              type="button"
                              onClick={() => markNotificationRead(n.id)}
                              className="mt-1.5 inline-block font-semibold text-[#1E4FD6] hover:underline"
                            >
                              Mark read
                            </button>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-x-hidden p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
};
