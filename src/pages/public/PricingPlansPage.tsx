import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  CreditCard,
  Lock,
  Megaphone,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import {
  CheckoutPaymentModal,
  CheckoutTarget,
} from '../../components/common/CheckoutPaymentModal';
import { AdPlacement, PlanCategory, SubscriptionPlan } from '../../types';
import { formatINR } from '../../utils/formatters';
import { getDashboardPath } from '../../utils/rbac';

type CategoryTab =
  | 'all'
  | 'seller'
  | 'buyer'
  | 'packages'
  | 'promotions_ads'
  | 'enterprise';

const CATEGORY_TABS: { id: CategoryTab; label: string; matches: PlanCategory[] }[] = [
  { id: 'all', label: 'All Packages', matches: [] },
  {
    id: 'seller',
    label: 'Seller Memberships',
    matches: ['seller_membership'],
  },
  {
    id: 'buyer',
    label: 'Buyer Memberships',
    matches: ['buyer_membership'],
  },
  {
    id: 'packages',
    label: 'Listing & Bulk Packs',
    matches: ['listing_package', 'bulk_package'],
  },
  {
    id: 'promotions_ads',
    label: 'Promotions & Ads',
    matches: ['promotion', 'advertising'],
  },
  {
    id: 'enterprise',
    label: 'Business & Procurement',
    matches: ['business_membership', 'enterprise', 'procurement'],
  },
];

const FUTURE_REVENUE_STREAMS = [
  {
    code: '01',
    title: 'Premium product listings',
    description:
      'Optional priority placement, spotlight visibility, and featured boosts for approved supplier products after the free launch phase.',
  },
  {
    code: '02',
    title: 'Advertisements',
    description:
      'Corporate banner placements, category sponsorships, and featured company spotlights for domestic and international brands.',
  },
  {
    code: '03',
    title: 'Business subscriptions',
    description:
      'Optional tiered seller, buyer, and enterprise membership plans with expanded listing capacity and enhanced storefront tools.',
  },
  {
    code: '04',
    title: 'Lead generation services',
    description:
      'Structured access to verified buyer purchase requirements, targeted sourcing alerts, and assisted business matchmaking.',
  },
  {
    code: '05',
    title: 'Auction services',
    description:
      'Managed forward, reverse, scrap, surplus, and e-tendering services coordinated with Global E-Auction Pvt. Ltd. and globaleauctions.in.',
  },
];

export const PricingPlansPage: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const {
    plans,
    categories,
    paymentConfig,
    entitlements,
    myPlanRequests,
    myInvoices,
    requestPlanActivation,
    createAdCampaign,
    monetizationSettings,
  } = useMarketplace();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<CategoryTab>('all');
  const [requestingPlanId, setRequestingPlanId] = useState<string | null>(null);
  const [notesByPlan, setNotesByPlan] = useState<Record<string, string>>({});
  const [checkoutTarget, setCheckoutTarget] = useState<CheckoutTarget | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Industrial Ad Campaign Launch Form
  const [adPlacement, setAdPlacement] = useState<AdPlacement>('homepage_banner');
  const [adCategorySlug, setAdCategorySlug] = useState(categories[0]?.slug || 'machinery');
  const [adHeadline, setAdHeadline] = useState('');
  const [adSubheadline, setAdSubheadline] = useState('');
  const [adDurationDays, setAdDurationDays] = useState(30);
  const [creatingAd, setCreatingAd] = useState(false);

  const activePlans = useMemo(() => {
    const visible = plans.filter((p) => p.isActive);
    if (activeTab === 'all') return visible;
    const tabConfig = CATEGORY_TABS.find((t) => t.id === activeTab);
    if (!tabConfig) return visible;
    return visible.filter((p) =>
      p.planCategory ? tabConfig.matches.includes(p.planCategory) : activeTab === 'seller'
    );
  }, [plans, activeTab]);

  const handlePlanSelect = async (plan: SubscriptionPlan) => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: '/pricing' } });
      return;
    }
    setFeedback(null);
    if (plan.priceMonthlyINR === 0) {
      setRequestingPlanId(plan.id);
      try {
        const req = await requestPlanActivation(plan.id, notesByPlan[plan.id], false);
        setFeedback({
          type: 'success',
          text: `${req.planName} activated on your account immediately (₹0 Free Plan).`,
        });
      } catch (err) {
        setFeedback({
          type: 'error',
          text: (err as { message?: string }).message || 'Could not activate free plan.',
        });
      } finally {
        setRequestingPlanId(null);
      }
      return;
    }

    setCheckoutTarget({
      targetType: 'plan',
      targetId: plan.id,
      title: `${plan.name} (${plan.billingLabel})`,
    });
  };

  const handleCreateAdCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login', { state: { from: '/pricing' } });
      return;
    }
    setFeedback(null);
    if (adHeadline.trim().length < 6) {
      setFeedback({ type: 'error', text: 'Enter an ad campaign headline (minimum 6 characters).' });
      return;
    }
    setCreatingAd(true);
    try {
      const res = await createAdCampaign({
        placement: adPlacement,
        categorySlug: adPlacement === 'category_sponsored' ? adCategorySlug : undefined,
        headline: adHeadline.trim(),
        subheadline: adSubheadline.trim() || undefined,
        targetUrl: user ? `/seller/${user.id}` : '/marketplace',
        durationDays: adDurationDays,
      });
      setAdHeadline('');
      setAdSubheadline('');
      setCheckoutTarget({
        targetType: 'transaction',
        targetId: res.transaction.id,
        title: `Industrial Ad Campaign ${res.campaign.campaignCode}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: (err as { message?: string }).message || 'Unable to create advertising campaign.',
      });
    } finally {
      setCreatingAd(false);
    }
  };

  if (monetizationSettings.freeLaunchPhase || monetizationSettings.financialModulesEnabled === false) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] pb-16">
        <section className="bg-[#0F233C] py-12 text-white">
          <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F29D38]">
                <CheckCircle2 className="h-4 w-4" />
                <span>Initial 2–3 Month Launch Policy · 100% Free Buy &amp; Sell Marketplace</span>
              </div>
              <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Zero Listing Fees, Zero Commissions for the First 2–3 Months
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#C8D3E0]">
                GLOBAL E-AUCTION PRIVATE LIMITED has opened GLOBAL E-MARKETPLACE completely free for
                the initial 2–3 months for buyers, sellers, manufacturers, suppliers, and exporters
                across all 12 main categories. Registration, product listings, and buyer-seller
                interaction require no charges, EMD, or online payment.
              </p>
            </div>
          </div>
        </section>

        <div className="mx-auto mt-8 max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-2xs lg:col-span-8 sm:p-8">
              <h2 className="font-display text-xl font-bold text-[#0F233C]">
                Included Free for All Buyers &amp; Sellers
              </h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Registration, product listings, and buyer-seller interaction are 100% free during
                the initial 2–3 month launch period — no subscription fee, no EMD, and 0% commission.
              </p>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[
                  'Free Buyer & Seller Business Registration',
                  'Unlimited Product Listings Across All 12 Main Categories',
                  'Multi-Photo Uploads, PDF Catalogues & Spec Tables',
                  'Bulk CSV Catalogue Upload & Custom Product Entries',
                  'Direct Seller Contact, Enquiries, Follow-Ups & Quotations',
                  'Open Buyer Purchase Requirements (RFQs)',
                  'Side-by-Side Product Comparison & Watchlists',
                  'Business KYC & Storefront Profile Pages',
                ].map((item) => (
                  <div
                    key={item}
                    className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-3.5 text-xs font-semibold text-[#0F172A]"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E4FD6]" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  to="/post-ad"
                  className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1E4FD6] px-5 text-sm font-semibold text-white hover:bg-[#1941B3]"
                >
                  Post Free Product
                </Link>
                <Link
                  to="/marketplace"
                  className="inline-flex h-11 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-5 text-sm font-semibold text-[#0F172A] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                >
                  Browse Free Marketplace
                </Link>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-2xs lg:col-span-4">
              <div className="flex items-center gap-2 text-[#0F233C]">
                <ShieldCheck className="h-5 w-5 text-[#1E4FD6]" />
                <h3 className="font-display text-lg font-bold">Official E-Auction Rules</h3>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                While direct Buy &amp; Sell classifieds are 100% free, Official Forward Auctions,
                Reverse Auctions, and E-Tenders hosted by GLOBAL E-AUCTION PRIVATE LIMITED remain
                governed by strict compliance rules:
              </p>
              <ul className="mt-4 space-y-2.5 border-t border-[#E2E8F0] pt-4 text-xs text-[#0F172A]">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                  <span>Pre-Bid Earnest Money Deposit (EMD) &amp; Admin verification</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                  <span>Lot-specific Special Terms &amp; Conditions (STC)</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                  <span>Time-stamped H1/L1 bidding audit &amp; GST/TCS compliance</span>
                </li>
              </ul>
              <Link
                to="/auctions"
                className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#0F233C] px-4 text-xs font-semibold text-white hover:bg-[#162E4D]"
              >
                Explore Official E-Auctions
              </Link>
            </div>
          </div>

          {/* Future Revenue Model (Inactive — Pending Management Approval) */}
          <section
            id="revenue-model"
            className="mt-8 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-2xs sm:p-8"
          >
            <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-5 lg:flex-row lg:items-end">
              <div className="max-w-3xl">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#1E4FD6]">
                  Post-Launch Commercial Roadmap · Currently Disabled
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-[#0F233C] sm:text-2xl">
                  Future Revenue Model (Inactive — Pending Management Approval)
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] sm:text-sm">
                  Following the initial 2–3 month free launch period, GLOBAL E-MARKETPLACE is
                  structured to support five optional revenue streams. Every commercial stream below
                  is currently inactive, with no checkout or billing enabled.
                </p>
              </div>
              <p className="shrink-0 font-mono text-[11px] font-bold uppercase tracking-wide text-[#0F233C]">
                All 5 Streams · Inactive · ₹0 Charged Today
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
              {FUTURE_REVENUE_STREAMS.map((stream) => (
                <div
                  key={stream.code}
                  className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                >
                  <div>
                    <span className="font-mono text-[11px] font-bold text-[#1E4FD6]">
                      {stream.code}
                    </span>
                    <h3 className="mt-1.5 font-display text-sm font-bold text-[#0F233C]">
                      {stream.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                      {stream.description}
                    </p>
                  </div>
                  <p className="mt-4 border-t border-[#E2E8F0] pt-2.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Inactive · Pending Approval
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-4 py-3 text-xs text-[#334155]">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#0F233C]" />
              <p className="leading-relaxed">
                <strong className="text-[#0F233C]">Management Approval Required:</strong>{' '}
                Registration, product listings, and buyer-seller interaction remain 100% free during
                the initial 2–3 months. No charges are activated without management approval, and
                online payment gateways remain switched off until formally authorized.
              </p>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] pb-16">
      <section className="bg-[#0F233C] py-12 text-white">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F29D38]">
              <Sparkles className="h-4 w-4" />
              <span>Seller, Buyer, Business &amp; Enterprise Monetization</span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Marketplace Memberships, Promotions &amp; B2B Packages
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#C8D3E0]">
              Core marketplace accounts and up to {monetizationSettings.freeListingLimit ?? 10} active
              classifieds remain 100% FREE. Upgrade anytime for extra listing packs, Boost to Top
              visibility, Priority Buyer discovery, Verified Business profiles, or Corporate Advertising.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-8 max-w-[1440px] px-4 sm:px-6 lg:px-8">
        {/* Logged-in Entitlements Status Strip */}
        {isAuthenticated && entitlements && (
          <div className="mb-6 grid grid-cols-1 gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-2xs sm:grid-cols-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                Current Membership
              </p>
              <p className="mt-1 font-display text-sm font-bold text-[#0F233C]">
                {entitlements.subscriptionPlanName}
              </p>
              {entitlements.membershipExpiresAt && (
                <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-[#64748B]">
                  <Calendar className="h-3 w-3" />
                  Valid till {entitlements.membershipExpiresAt.slice(0, 10)}
                </p>
              )}
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                Active Listing Quota
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                {entitlements.activeListingsCount} / {entitlements.totalAllowedListings} Listings Used
              </p>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                {entitlements.remainingListings} remaining slots available
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                Extra Credits &amp; Badges
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-[#1E4FD6] tabular-nums">
                +{entitlements.extraListingCredits} Paid Credits
              </p>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                {entitlements.isPriorityBuyer ? 'Priority Buyer Active' : 'Standard Inquiry Queue'}
                {entitlements.isFeaturedProfile ? ' · Featured Company' : ''}
              </p>
            </div>
            <div className="flex items-center sm:justify-end">
              <Link
                to={getDashboardPath(user?.role)}
                className="inline-flex h-9 items-center rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 text-xs font-semibold text-[#0F172A] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
              >
                Manage Invoices &amp; Boosts →
              </Link>
            </div>
          </div>
        )}

        {feedback && (
          <div
            className={`mb-6 flex items-start gap-2.5 rounded-xl border p-4 text-sm ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Package Category Filter Tabs */}
        <div className="mb-6 flex flex-wrap gap-2">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-[#0F233C] text-white'
                  : 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#1E4FD6] hover:text-[#1E4FD6]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Plan Cards Grid */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {activePlans.map((plan) => {
            const existingReq = myPlanRequests.find((r) => r.planId === plan.id);
            const isCurrent = user?.subscriptionPlanId === plan.id;
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-xl border bg-white p-6 shadow-2xs ${
                  plan.isPopular ? 'border-[#1E4FD6] ring-1 ring-[#1E4FD6]/20' : 'border-[#E2E8F0]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold uppercase text-[#64748B]">
                      {plan.code}
                    </span>
                    {plan.isPopular && (
                      <span className="text-[11px] font-bold uppercase tracking-wide text-[#1E4FD6]">
                        Recommended
                      </span>
                    )}
                  </div>

                  <h2 className="mt-2 font-display text-xl font-bold text-[#0F233C]">
                    {plan.name}
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">{plan.tagline}</p>

                  <div className="mt-5 flex items-baseline gap-1.5 border-y border-[#E2E8F0] py-4">
                    <span className="font-mono text-2xl font-extrabold text-[#0F233C] tabular-nums">
                      {plan.priceMonthlyINR === 0 ? '₹0' : formatINR(plan.priceMonthlyINR)}
                    </span>
                    <span className="text-xs text-[#64748B]">/ {plan.billingLabel}</span>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs text-[#64748B]">
                    <div className="flex items-center justify-between">
                      <span>Target Segment</span>
                      <span className="font-semibold text-[#0F172A]">{plan.targetAudience}</span>
                    </div>
                    {plan.maxActiveListings > 0 && (
                      <div className="flex items-center justify-between">
                        <span>Active Listings</span>
                        <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                          Up to {plan.maxActiveListings}
                        </span>
                      </div>
                    )}
                    {Boolean(plan.extraListingCredits) && (
                      <div className="flex items-center justify-between">
                        <span>Bonus Listing Credits</span>
                        <span className="font-mono font-bold text-[#1E4FD6] tabular-nums">
                          +{plan.extraListingCredits} listings
                        </span>
                      </div>
                    )}
                    {plan.featuredSlots > 0 && (
                      <div className="flex items-center justify-between">
                        <span>Featured Slots</span>
                        <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                          {plan.featuredSlots}
                        </span>
                      </div>
                    )}
                  </div>

                  <ul className="mt-4 space-y-2 border-t border-[#E2E8F0] pt-4 text-xs text-[#0F172A]">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 space-y-2.5 border-t border-[#E2E8F0] pt-4">
                  <input
                    type="text"
                    value={notesByPlan[plan.id] || ''}
                    onChange={(e) =>
                      setNotesByPlan((prev) => ({ ...prev, [plan.id]: e.target.value }))
                    }
                    placeholder="Optional GSTIN or billing reference..."
                    className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  />

                  {isCurrent && plan.priceMonthlyINR === 0 ? (
                    <div className="flex h-10 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800">
                      Active Free Plan
                    </div>
                  ) : existingReq && existingReq.status === 'awaiting_payment' ? (
                    <button
                      type="button"
                      onClick={() =>
                        setCheckoutTarget({
                          targetType: existingReq.revenueTransactionId ? 'transaction' : 'plan',
                          targetId: existingReq.revenueTransactionId || plan.id,
                          title: `${plan.name} Invoice Settlement`,
                        })
                      }
                      className="h-10 w-full rounded-lg border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Pending Settlement · Submit UTR / Pay Now
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={requestingPlanId === plan.id}
                      onClick={() => handlePlanSelect(plan)}
                      className={`h-10 w-full rounded-lg text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                        plan.priceMonthlyINR === 0
                          ? 'bg-[#0F233C] text-white hover:bg-[#162E4D]'
                          : 'bg-[#1E4FD6] text-white hover:bg-[#1941B3]'
                      }`}
                    >
                      {requestingPlanId === plan.id
                        ? 'Activating...'
                        : plan.priceMonthlyINR === 0
                        ? 'Activate Free Plan'
                        : 'Select & Generate GST Invoice'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Launch Corporate Industrial Ad Campaign Builder */}
        <div className="mt-12 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-2xs sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1E4FD6]">
                <Megaphone className="h-4 w-4" />
                <span>Industrial Advertising &amp; Category Sponsorship</span>
              </div>
              <h2 className="mt-1 font-display text-xl font-bold text-[#0F233C]">
                Book Homepage Banner, Category Sponsor or Featured Profile Campaign
              </h2>
            </div>
            <span className="font-mono text-xs font-semibold text-[#64748B]">
              Starts at {formatINR(monetizationSettings.adBannerPriceINR ?? 7999)} / 30 days
            </span>
          </div>

          <form onSubmit={handleCreateAdCampaign} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                Ad Placement *
              </label>
              <select
                value={adPlacement}
                onChange={(e) => setAdPlacement(e.target.value as AdPlacement)}
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs font-semibold text-[#0F172A]"
              >
                <option value="homepage_banner">Homepage Partner Banner</option>
                <option value="category_sponsored">Sponsored Category Placement</option>
                <option value="featured_company_profile">Featured Company Profile Spotlight</option>
                <option value="procurement_spotlight">Enterprise Procurement Banner</option>
              </select>
            </div>

            {adPlacement === 'category_sponsored' && (
              <div className="md:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                  Target Category
                </label>
                <select
                  value={adCategorySlug}
                  onChange={(e) => setAdCategorySlug(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs font-semibold text-[#0F172A]"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={adPlacement === 'category_sponsored' ? 'md:col-span-4' : 'md:col-span-5'}>
              <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                Campaign Headline *
              </label>
              <input
                type="text"
                required
                value={adHeadline}
                onChange={(e) => setAdHeadline(e.target.value)}
                placeholder="e.g., ISO Certified Copper & Brass Scrap Processors in West India"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs text-[#0F172A]"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#0F172A]">Duration</label>
              <select
                value={adDurationDays}
                onChange={(e) => setAdDurationDays(Number(e.target.value))}
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs font-semibold text-[#0F172A]"
              >
                <option value={15}>15 Days</option>
                <option value={30}>30 Days</option>
                <option value={90}>90 Days</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={creatingAd}
                className="h-10 w-full rounded-lg bg-[#0F233C] px-4 text-xs font-semibold text-white hover:bg-[#1E4FD6] disabled:opacity-60 whitespace-nowrap"
              >
                {creatingAd ? 'Creating...' : 'Create & Pay'}
              </button>
            </div>

            <div className="md:col-span-12">
              <input
                type="text"
                value={adSubheadline}
                onChange={(e) => setAdSubheadline(e.target.value)}
                placeholder="Optional sub-headline: monthly capacity, minimum lot tonnage, GST dispatch cities..."
                className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs text-[#0F172A]"
              />
            </div>
          </form>
        </div>

        {/* Payment & GST Billing Note + My Recent Invoices */}
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 lg:col-span-7">
            <div className="flex items-center gap-2 text-[#0F233C]">
              <CreditCard className="h-5 w-5 text-[#1E4FD6]" />
              <h2 className="font-display text-lg font-bold">
                Billing, Corporate GST Invoice &amp; Activation Process
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
              Paid promotional slots, memberships, and advertising packages are billed via{' '}
              <strong className="text-[#0F172A]">
                {paymentConfig.razorpayConfigured ? 'Razorpay & Corporate NEFT/RTGS' : paymentConfig.provider}
              </strong>
              . Every paid activation issues an itemized GST Tax Invoice and awaits cryptographic Razorpay signature
              or Admin UTR verification.
            </p>
            <dl className="mt-4 space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-4 text-xs">
              <div>
                <dt className="font-semibold text-[#0F172A]">Settlement Instructions</dt>
                <dd className="mt-0.5 text-[#64748B]">{paymentConfig.bankDetails}</dd>
              </div>
              {paymentConfig.upiId && (
                <div>
                  <dt className="font-semibold text-[#0F172A]">Corporate UPI ID</dt>
                  <dd className="mt-0.5 font-mono text-[#0F233C]">{paymentConfig.upiId}</dd>
                </div>
              )}
              <div>
                <dt className="font-semibold text-[#0F172A]">GST Compliance</dt>
                <dd className="mt-0.5 text-[#64748B]">{paymentConfig.gstBillingNote}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 lg:col-span-5">
            <div className="flex items-center gap-2 text-[#0F233C]">
              <ShieldCheck className="h-5 w-5 text-[#1E4FD6]" />
              <h2 className="font-display text-lg font-bold">My Recent Invoices &amp; Requests</h2>
            </div>
            {!isAuthenticated ? (
              <div className="mt-4 text-xs text-[#64748B]">
                <p>Sign in to view your active plan or settle pending invoices.</p>
                <Link
                  to="/login"
                  state={{ from: '/pricing' }}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1941B3]"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  <span>Sign In to View Invoices</span>
                </Link>
              </div>
            ) : myInvoices.length === 0 && myPlanRequests.length === 0 ? (
              <p className="mt-4 text-xs text-[#64748B]">
                No paid invoices recorded yet. Free Marketplace publishing remains active for all
                registered businesses.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {myInvoices.slice(0, 5).map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0F172A]">{inv.description}</p>
                      <p className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {inv.invoiceNo} · {formatINR(inv.totalAmountINR)}
                      </p>
                    </div>
                    {inv.paymentStatus === 'pending' ? (
                      <button
                        type="button"
                        onClick={() =>
                          setCheckoutTarget({
                            targetType: 'transaction',
                            targetId: inv.id,
                            title: inv.description,
                          })
                        }
                        className="shrink-0 rounded-md bg-[#1E4FD6] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1941B3]"
                      >
                        Pay / UTR
                      </button>
                    ) : (
                      <span className="shrink-0 font-semibold capitalize text-emerald-700">
                        {inv.paymentStatus}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <CheckoutPaymentModal
        isOpen={Boolean(checkoutTarget)}
        target={checkoutTarget}
        onClose={() => setCheckoutTarget(null)}
      />
    </div>
  );
};
