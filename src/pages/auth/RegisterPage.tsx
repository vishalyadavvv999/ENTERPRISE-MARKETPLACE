import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, Globe, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { BrandLogo } from '../../components/common/BrandLogo';
import { PRIMARY_CATEGORY_GROUPS } from '../../data/categories';
import { getDashboardPath } from '../../utils/rbac';
import { getResolvedBrandTaglines } from '../../utils/brandingUtils';
import { TRADE_COUNTRIES } from '../../utils/tradeUtils';
import { formatAppErrorMessage } from '../../firebase';

const INDIA_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi NCR',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Other State / UT',
];

const REGISTER_COUNTRY_OPTIONS = [
  ...TRADE_COUNTRIES.map((c) => c.name),
  'Other International',
];

interface RegisterLocationState {
  from?: string;
  pendingWishlistId?: string;
}

export const RegisterPage: React.FC = () => {
  const { register, signInWithGoogle, profileSyncError } = useAuth();
  const { ensureWatchlistItem, siteConfig } = useMarketplace();
  const taglines = getResolvedBrandTaglines(siteConfig);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const locationState = (location.state as RegisterLocationState | null) || null;

  const parseRoleParam = (raw: string | null): 'buyer' | 'seller' | 'both' => {
    const v = (raw || '').trim().toLowerCase();
    if (v === 'seller' || v === 'both' || v === 'buyer') return v;
    return 'buyer';
  };

  const [form, setForm] = useState({
    role: parseRoleParam(searchParams.get('role')),
    name: '',
    email: '',
    phone: '',
    companyName: '',
    businessCategory: '',
    businessType: '',
    gstin: '',
    pan: '',
    city: '',
    state: 'Maharashtra',
    country: 'India',
    isExporter: false,
    iecCode: '',
    exportMarkets: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const paramRole = searchParams.get('role');
    if (paramRole) {
      const normalized = parseRoleParam(paramRole);
      setForm((prev) => (prev.role === normalized ? prev : { ...prev, role: normalized }));
    }
  }, [searchParams]);

  const isIndia = form.country === 'India';

  const composeBusinessType = () => {
    const parts = [form.businessCategory.trim(), form.businessType.trim()].filter(Boolean);
    return parts.join(' — ').slice(0, 160);
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'Authorized contact name is required.';
    if (!form.companyName.trim()) errs.companyName = 'Business / company name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      errs.email = 'Valid corporate email address required.';
    }
    const cleanPhone = form.phone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    if (
      !/^[+\d\s()-]{8,28}$/.test(cleanPhone) ||
      phoneDigits.length < 8 ||
      phoneDigits.length > 15
    ) {
      errs.phone = 'Enter a valid phone number (8–15 digits; include country code for international).';
    }
    const cleanTaxId = form.gstin.trim();
    if (cleanTaxId) {
      if (isIndia) {
        if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i.test(cleanTaxId)) {
          errs.gstin = 'Indian GSTIN must be 15 valid characters (e.g. 27AABCA4412M1Z5).';
        }
      } else if (!/^[A-Z0-9\s-]{4,20}$/i.test(cleanTaxId)) {
        errs.gstin = 'Tax Registration ID must be 4–20 letters, digits, or hyphens.';
      }
    }
    if (isIndia && form.pan.trim() && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(form.pan.trim())) {
      errs.pan = 'PAN must be 10 valid characters if entered (e.g. AABCA4412M).';
    }
    if (!form.city.trim()) errs.city = 'City is required.';
    if (form.password.length < 6) {
      errs.password = 'Password must be at least 6 characters.';
    }
    if (form.password !== form.confirmPassword) {
      errs.confirmPassword = 'Passwords do not match.';
    }
    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    try {
      const combinedBusinessType = composeBusinessType();
      const created = await register({
        role: form.role,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        companyName: form.companyName.trim(),
        businessType:
          combinedBusinessType ||
          (form.role === 'both'
            ? 'Integrated B2B Buyer & Seller'
            : form.role === 'seller'
            ? 'B2B Manufacturer / Supplier'
            : 'B2B Procurement Buyer'),
        gstin: form.gstin.trim().toUpperCase().slice(0, 20),
        pan: isIndia ? form.pan.trim().toUpperCase() : '',
        city: form.city.trim(),
        state: form.state.trim(),
        country: form.country.trim() || 'India',
        isExporter: form.isExporter,
        iecCode: form.iecCode.trim().toUpperCase() || undefined,
        exportMarkets: form.exportMarkets
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        password: form.password,
      });

      if (locationState?.pendingWishlistId) {
        await ensureWatchlistItem(locationState.pendingWishlistId).catch(() => {});
      }
      navigate(locationState?.from || getDashboardPath(created.role), { replace: true });
    } catch (err) {
      setServerError(
        formatAppErrorMessage(err, 'Unable to complete registration. Please retry.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleRegister = async () => {
    setServerError('');
    setLoading(true);
    try {
      const exportMarkets = form.exportMarkets
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await signInWithGoogle(form.role, {
        name: form.name.trim() || undefined,
        companyName: form.companyName.trim() || undefined,
        phone: form.phone.trim() || undefined,
        gstin: form.gstin.trim().toUpperCase().slice(0, 20) || undefined,
        pan: isIndia ? form.pan.trim().toUpperCase() || undefined : undefined,
        city: form.city.trim() || undefined,
        state: form.city.trim() ? form.state.trim() || undefined : undefined,
        country: form.country.trim() || 'India',
        businessType: composeBusinessType() || undefined,
        isExporter: form.isExporter || undefined,
        iecCode: form.iecCode.trim().toUpperCase() || undefined,
        exportMarkets: exportMarkets.length > 0 ? exportMarkets : undefined,
      });
      if (locationState?.pendingWishlistId) {
        await ensureWatchlistItem(locationState.pendingWishlistId).catch(() => {});
      }
      navigate(locationState?.from || getDashboardPath(created.role), { replace: true });
    } catch (err) {
      const rawMsg = (err as { message?: string }).message || '';
      if (!rawMsg.includes('popup-closed-by-user') && !rawMsg.includes('cancelled-popup-request')) {
        setServerError(
          formatAppErrorMessage(err, 'Google registration could not be completed. Please retry.')
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] py-10 sm:py-12">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <BrandLogo variant="light" showTagline />
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>100% Free Registration · Zero Listing Fees</span>
            </span>
          </div>

          <h1 className="font-display text-2xl font-extrabold text-[#0F233C]">
            Create Your GLOBAL E-MARKETPLACE Account
          </h1>
          <p className="mt-1 text-sm font-semibold text-[#7A5912]">
            {taglines.registration}
          </p>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Register free across domestic and international markets — create your company profile, list products, send enquiries, post purchase requirements, and request quotations.
          </p>

          {(Object.keys(errors).length > 0 || serverError || profileSyncError) && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {serverError ||
                  profileSyncError ||
                  'Please resolve the highlighted validation fields below.'}
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">Account Role *</label>
              <div className="mt-1.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {[
                  { id: 'buyer', label: 'Buyer (Search, Enquire & RFQ)' },
                  { id: 'seller', label: 'Seller (Profile & List Products)' },
                  { id: 'both', label: 'Buyer + Seller (Dual Trade)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={form.role === opt.id}
                    onClick={() =>
                      setForm({ ...form, role: opt.id as 'buyer' | 'seller' | 'both' })
                    }
                    className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                      form.role === opt.id
                        ? 'border-[#0F233C] bg-[#0F233C] text-white'
                        : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#0F172A] hover:bg-white hover:border-[#1E4FD6]/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 border-l-2 border-[#1E4FD6] bg-[#F8FAFC] px-3 py-1.5 text-[11.5px] text-[#334155]">
                {form.role === 'buyer'
                  ? 'Buyers can search products, contact sellers, submit enquiries, post purchase requirements (RFQs), and request quotations.'
                  : form.role === 'seller'
                  ? 'Sellers can create a company profile, publish products with photos, PDFs, and specifications free, and reply to buyer enquiries.'
                  : 'Dual Trade accounts can both publish products as a Seller and search, post RFQs, and request quotations as a Buyer from one dashboard.'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">
                  Authorized Contact Person *
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
                {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">
                  Company / Legal Firm Name *
                </label>
                <input
                  type="text"
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
                {errors.companyName && (
                  <p className="mt-1 text-xs text-red-600">{errors.companyName}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">
                  Corporate Email *
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
                {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">
                  Mobile / WhatsApp Number *
                </label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98200 12345"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
                {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">Country *</label>
                <select
                  value={form.country}
                  onChange={(e) => {
                    const nextCountry = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      country: nextCountry,
                      state:
                        nextCountry === 'India'
                          ? prev.state || 'Maharashtra'
                          : INDIA_STATES.includes(prev.state)
                          ? ''
                          : prev.state,
                      pan: nextCountry === 'India' ? prev.pan : '',
                    }));
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                >
                  {REGISTER_COUNTRY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">
                  State / Region {isIndia ? '' : '(Optional)'}
                </label>
                {isIndia ? (
                  <select
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  >
                    {INDIA_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    placeholder="Province / Emirate / State"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">City *</label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder={isIndia ? 'e.g. Pune, Mumbai, New Delhi' : 'e.g. Dubai, Munich, Singapore'}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
                {errors.city && <p className="mt-1 text-xs text-red-600">{errors.city}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">
                  Business Category {form.role === 'buyer' ? '(Optional)' : ''}
                </label>
                <select
                  value={form.businessCategory}
                  onChange={(e) => setForm({ ...form, businessCategory: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                >
                  <option value="">Select primary business category...</option>
                  {PRIMARY_CATEGORY_GROUPS.map((grp) => (
                    <option key={grp} value={grp}>
                      {grp}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">
                  GST or Tax Registration (If Applicable)
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                  placeholder={
                    isIndia ? '27AABCA4412M1Z5 (Optional)' : 'VAT / TRN / EIN / Tax ID (Optional)'
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-sm uppercase text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
                {errors.gstin && <p className="mt-1 text-xs text-red-600">{errors.gstin}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">
                  Specific Business Activity / Sub-Sector (Optional)
                </label>
                <input
                  type="text"
                  value={form.businessType}
                  onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                  placeholder="e.g. Manufacturer, OEM Distributor, Exporter, Trader"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
              </div>

              {isIndia && (
                <div className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
                  <label className="block text-xs font-semibold text-[#0F233C]">
                    PAN Number (Optional — India)
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={form.pan}
                    onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                    placeholder="AABCA4412M"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-sm uppercase text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  />
                  {errors.pan && <p className="mt-1 text-xs text-red-600">{errors.pan}</p>}
                </div>
              )}

              <div className="sm:col-span-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-3">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F233C]">
                    <Globe className="h-4 w-4 text-[#1E4FD6]" />
                    <span>International Export / Cross-Border Trade Business</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={form.isExporter}
                    onChange={(e) => setForm({ ...form, isExporter: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-[#1E4FD6]"
                  />
                </label>
                {form.isExporter && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F233C]">
                        IEC / Export Registration Code (Optional)
                      </label>
                      <input
                        type="text"
                        value={form.iecCode}
                        onChange={(e) => setForm({ ...form, iecCode: e.target.value.toUpperCase() })}
                        placeholder="e.g. 0516912345"
                        className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono text-xs uppercase text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F233C]">
                        Target Export Markets (comma separated)
                      </label>
                      <input
                        type="text"
                        value={form.exportMarkets}
                        onChange={(e) => setForm({ ...form, exportMarkets: e.target.value })}
                        placeholder="UAE, Europe, USA, Singapore"
                        className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs text-[#0F172A]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">
                  Password (Min 6 chars) *
                </label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-red-600">{errors.password}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">
                  Confirm Password *
                </label>
                <input
                  type="password"
                  value={form.confirmPassword}
                  onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
                {errors.confirmPassword && (
                  <p className="mt-1 text-xs text-red-600">{errors.confirmPassword}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2.5 text-xs text-[#64748B]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#1E4FD6]" />
              <span>
                You can update your company profile and upload optional GST/tax certificates or trade licenses inside your portal&apos;s Document &amp; KYC section after registration. Private KYC documents remain strictly confidential.
              </span>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] text-sm font-semibold text-white transition-colors hover:bg-[#183FA8] disabled:opacity-60"
            >
              <span>{loading ? 'Creating Business Account...' : 'Create Free Business Account'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#E2E8F0]" />
              <span className="mx-3 shrink-0 text-[11px] font-medium text-[#64748B]">
                or register instantly with Google
              </span>
              <div className="flex-grow border-t border-[#E2E8F0]" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleRegister}
              className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm font-semibold text-[#0F233C] transition-colors hover:border-[#091729] hover:bg-[#F8FAFC] disabled:opacity-60"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.05 21.2 7.21 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.03 14.03a7.17 7.17 0 0 1 0-4.06V6.83H1.02a12 12 0 0 0 0 10.34l4.01-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.79 0 3.4.62 4.67 1.82l3.5-3.5C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.8 1.02 6.83l4.01 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
                />
              </svg>
              <span>Continue with Google as {form.role === 'both' ? 'Buyer + Seller' : form.role === 'seller' ? 'Seller' : 'Buyer'}</span>
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#64748B]">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-[#1E4FD6] hover:underline">
              Sign In Here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
