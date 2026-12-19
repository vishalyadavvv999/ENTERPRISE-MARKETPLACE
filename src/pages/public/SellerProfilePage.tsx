import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { authService } from '../../services/authService';
import { MarketplaceListing, SellerPublicProfile } from '../../types';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { buildTelHref } from '../../components/common/AdminContactCard';
import { SITE_NAME, useJsonLd, usePageSeo } from '../../utils/seo';
import { formatDateShort } from '../../utils/formatters';

function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export const SellerProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [seller, setSeller] = useState<SellerPublicProfile | null>(null);
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError('');
    authService
      .getSellerPublicProfile(id)
      .then((res) => {
        setSeller(res.seller);
        setListings(res.listings);
      })
      .catch((err) => {
        setError((err as { message?: string }).message || 'Seller profile not found.');
      })
      .finally(() => setLoading(false));
  }, [id]);

  const locationText = useMemo(() => {
    if (!seller) return '';
    return [seller.city, seller.state, seller.country].filter(Boolean).join(', ');
  }, [seller]);

  const memberSinceLabel = useMemo(() => {
    if (!seller?.joinedDate) return '';
    const parsed = Date.parse(seller.joinedDate);
    if (!Number.isFinite(parsed)) return '';
    return formatDateShort(seller.joinedDate);
  }, [seller?.joinedDate]);

  usePageSeo(
    seller
      ? {
          title: `${seller.companyName} — Seller Profile | ${SITE_NAME}`,
          description:
            seller.aboutCompany?.trim().slice(0, 155) ||
            `View ${seller.companyName}${locationText ? ` (${locationText})` : ''} and ${listings.length} active industrial product${listings.length === 1 ? '' : 's'} on ${SITE_NAME}.`,
          canonicalPath: `/seller/${seller.id}`,
          ogType: 'profile',
        }
      : null
  );

  const organizationJsonLd = useMemo(() => {
    if (!seller) return null;
    const origin =
      typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    return {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: seller.companyName,
      url: origin ? `${origin}/seller/${seller.id}` : undefined,
      description: seller.aboutCompany || undefined,
      foundingDate: seller.yearEstablished || undefined,
      address:
        seller.city || seller.state || seller.country
          ? {
              '@type': 'PostalAddress',
              addressLocality: seller.city || undefined,
              addressRegion: seller.state || undefined,
              addressCountry: seller.country || undefined,
            }
          : undefined,
    };
  }, [seller]);

  useJsonLd('seller-organization', organizationJsonLd);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-16 text-center text-sm text-[#64748B]">
        Loading seller business profile...
      </div>
    );
  }

  if (error || !seller) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#0F233C]">
          Seller Profile Unavailable
        </h1>
        <p className="mt-2 text-sm text-[#64748B]">{error}</p>
        <Link
          to="/marketplace"
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#1E4FD6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1941B3]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Marketplace</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] py-10">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <Link
          to="/marketplace"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4FD6] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Free Buy &amp; Sell Marketplace</span>
        </Link>

        {/* Seller Header Banner */}
        <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-2.5">
                {seller.isFeaturedProfile && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#0F233C] px-2.5 py-0.5 text-xs font-semibold text-[#F29D38]">
                    Featured Corporate Profile
                  </span>
                )}
                {seller.isExporter && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#1E4FD6]/30 bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-semibold text-[#1E4FD6]">
                    <Globe className="h-3.5 w-3.5" />
                    <span>
                      {seller.status === 'verified' ? 'Verified Exporter' : 'International Exporter'}
                    </span>
                  </span>
                )}
                {seller.status === 'verified' ? (
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>KYC &amp; Business Verified</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 py-0.5 text-xs font-semibold text-[#64748B]">
                    <span>Registered Supplier</span>
                  </span>
                )}
                {seller.businessType && (
                  <span className="text-xs font-medium text-[#64748B]">
                    {seller.businessType}
                  </span>
                )}
              </div>

              <h1 className="mt-3 font-display text-2xl font-extrabold text-[#0F233C] sm:text-3xl">
                {seller.companyName}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
                {seller.name && (
                  <span className="flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-[#1E4FD6]" />
                    <span>Primary Contact: {seller.name}</span>
                  </span>
                )}
                {locationText && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#1E4FD6]" />
                    <span>{locationText}</span>
                  </span>
                )}
                {seller.yearEstablished && (
                  <span className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#64748B]" />
                    <span>Est. {seller.yearEstablished}</span>
                  </span>
                )}
                {seller.gstin && (
                  <span className="font-mono text-[#0F172A]">GSTIN: {seller.gstin}</span>
                )}
                {seller.iecCode && (
                  <span className="font-mono text-[#0F172A]">IEC: {seller.iecCode}</span>
                )}
              </div>

              {seller.aboutCompany && (
                <p className="mt-4 text-sm leading-relaxed text-[#0F172A]">{seller.aboutCompany}</p>
              )}

              {seller.exportMarkets && seller.exportMarkets.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0F233C]">
                    <Globe className="h-3.5 w-3.5 text-[#1E4FD6]" />
                    <span>Export Markets:</span>
                  </span>
                  {seller.exportMarkets.map((mkt) => (
                    <span
                      key={mkt}
                      className="rounded border border-[#1E4FD6]/25 bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-medium text-[#1E4FD6]"
                    >
                      {mkt}
                    </span>
                  ))}
                </div>
              )}

              {seller.categoriesHandled.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {seller.categoriesHandled.map((cat) => (
                    <span
                      key={cat}
                      className="rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 py-1 text-xs font-medium text-[#0F172A]"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row lg:w-60 lg:flex-col">
              {seller.phone && seller.showPhonePublicly !== false && (
                <a
                  href={buildTelHref(seller.phone)}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0F233C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#162E4D]"
                >
                  <Phone className="h-4 w-4 text-[#F29D38]" />
                  <span>Call {seller.phone}</span>
                </a>
              )}
              {seller.phone &&
                seller.showPhonePublicly !== false &&
                seller.allowWhatsappContact !== false && (
                  <a
                    href={buildWhatsAppUrl(
                      seller.phone,
                      `Hello ${seller.companyName}, I viewed your business profile on GLOBAL E-MARKETPLACE.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>WhatsApp Seller</span>
                  </a>
                )}
              {seller.email && seller.showEmailPublicly !== false && (
                <a
                  href={`mailto:${seller.email}`}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F4F6F9]"
                >
                  <Mail className="h-4 w-4 text-[#1E4FD6]" />
                  <span>Email Business</span>
                </a>
              )}
              {(!seller.phone || seller.showPhonePublicly === false) &&
                (!seller.email || seller.showEmailPublicly === false) && (
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2.5 text-xs text-[#64748B]">
                    Direct phone/email hidden by seller privacy settings. Open any active listing below to send a direct B2B inquiry.
                  </div>
                )}
            </div>
          </div>

          {/* Compact Company Snapshot Bar (live profile fields only) */}
          <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-5 sm:grid-cols-4 lg:grid-cols-5">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-[#64748B]">Verification Status</dt>
              <dd className="mt-0.5 text-xs font-semibold text-[#0F233C]">
                {seller.status === 'verified' ? 'KYC Verified' : 'Registered'}
              </dd>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-[#64748B]">Location</dt>
              <dd className="mt-0.5 truncate text-xs font-semibold text-[#0F233C]" title={locationText || 'Not specified'}>
                {locationText || 'Not specified'}
              </dd>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-[#64748B]">Active Products</dt>
              <dd className="mt-0.5 font-mono text-xs font-bold text-[#0F233C] tabular-nums">
                {listings.length} {listings.length === 1 ? 'Listing' : 'Listings'}
              </dd>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-[#64748B]">Trade Scope</dt>
              <dd className="mt-0.5 text-xs font-semibold text-[#0F233C]">
                {seller.isExporter ? 'Export & Domestic' : 'Domestic Trade'}
              </dd>
            </div>
            {memberSinceLabel && (
              <div className="col-span-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 sm:col-span-1">
                <dt className="text-[11px] font-medium text-[#64748B]">Member Since</dt>
                <dd className="mt-0.5 font-mono text-xs font-semibold text-[#0F233C] tabular-nums">
                  {memberSinceLabel}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Active Listings */}
        <div className="mt-10">
          <h2 className="font-display text-xl font-bold text-[#0F233C]">
            Active Listings by {seller.companyName} ({listings.length})
          </h2>
          {listings.length === 0 ? (
            <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#64748B] shadow-sm">
              No active free marketplace ads currently listed by this seller.
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {listings.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
