import React from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  PlusCircle,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { buildTelHref, buildWhatsAppHref } from '../common/AdminContactCard';
import { BrandLogo } from '../common/BrandLogo';
import { getResolvedBrandTaglines } from '../../utils/brandingUtils';

const FOOTER_LINK_CLASS =
  'group inline-flex items-center gap-1.5 text-[13.5px] text-[#94A3B8] transition-colors duration-150 hover:text-white';

export const Footer: React.FC = () => {
  const { contactInfo, siteConfig } = useMarketplace();
  const externalAuctionUrl = siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in';
  const taglines = getResolvedBrandTaglines(siteConfig);

  return (
    <footer className="border-t-2 border-[#B68A2D]/50 bg-[#091729] text-[#CBD5E1]">
      <div className="mx-auto max-w-[1440px] px-4 pb-8 pt-12 sm:px-6 lg:px-8">
        {/* Top Enterprise Action Strip */}
        <div className="mb-12 flex flex-col justify-between gap-5 rounded-xl border border-[#1B3554] bg-[#0F233C] px-6 py-5 sm:px-7 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#E5D1A4]">
              An Initiative of Global E-Auction Pvt. Ltd. · Free Launch B2B Network (First 2–3 Months)
            </p>
            <h3 className="mt-1 font-display text-lg font-bold tracking-tight text-white sm:text-xl">
              {taglines.footer}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1] sm:text-[13px]">
              List industrial products free &amp; connect directly with domestic and international buyers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/post-ad"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#1941B3] whitespace-nowrap"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Post Free Product</span>
            </Link>
            <Link
              to="/auctions"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#B68A2D]/50 bg-[#B68A2D]/10 px-4 text-xs font-semibold text-[#F6E6BE] transition-colors duration-150 hover:bg-[#B68A2D]/20 whitespace-nowrap"
            >
              <span>E-Auction Hub</span>
            </Link>
            <a
              href={externalAuctionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-4 text-xs font-semibold text-white transition-colors duration-150 hover:border-[#60A5FA] hover:bg-white/10 whitespace-nowrap"
            >
              <span>globaleauctions.in</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#93C5FD]" />
            </a>
          </div>
        </div>

        {/* Main 4-Column Corporate Grid */}
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Column 1: Company Identity & Support Desk */}
          <div className="lg:col-span-5">
            <Link to="/" aria-label="GLOBAL E-MARKETPLACE Home" className="inline-block">
              <BrandLogo variant="dark" showInitiative />
            </Link>
            <p className="mt-4 max-w-md text-[13.5px] leading-relaxed text-[#94A3B8]">
              {siteConfig.aboutContent ||
                'GLOBAL E-MARKETPLACE connects manufacturers, industrial buyers, scrap recyclers, and exporters on a transparent B2B platform operated by Global E-Auction Pvt. Ltd.'}
            </p>

            {/* Registered Office & Support Desk Panel */}
            <div className="mt-5 max-w-md rounded-lg border border-[#1B3554] bg-[#0D1E35] p-4 space-y-2.5 text-xs text-[#CBD5E1]">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#C9972C]" />
                <span className="leading-relaxed text-[#CBD5E1]">{contactInfo.address}</span>
              </div>

              {(contactInfo.isApproved && contactInfo.enablePhone && contactInfo.phone) ||
              (contactInfo.isApproved &&
                contactInfo.enableWhatsapp &&
                contactInfo.whatsappNumber) ? (
                <div className="grid grid-cols-1 gap-2 border-t border-[#1B3554] pt-2.5 sm:grid-cols-2">
                  {contactInfo.isApproved && contactInfo.enablePhone && contactInfo.phone && (
                    <a
                      href={buildTelHref(contactInfo.phone)}
                      className="flex items-center gap-2 rounded-md border border-[#1B3554] bg-[#0F233C] px-2.5 py-2 text-[#E2E8F0] transition-colors hover:border-[#C9972C]/60 hover:text-white"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
                      <span className="truncate font-mono font-medium tabular-nums">
                        {contactInfo.phone}
                      </span>
                    </a>
                  )}
                  {contactInfo.isApproved &&
                    contactInfo.enableWhatsapp &&
                    contactInfo.whatsappNumber && (
                      <a
                        href={buildWhatsAppHref(contactInfo.whatsappNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 rounded-md border border-[#1B3554] bg-[#0F233C] px-2.5 py-2 text-[#E2E8F0] transition-colors hover:border-[#C9972C]/60 hover:text-white"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
                        <span className="truncate font-mono font-medium tabular-nums">
                          {contactInfo.whatsappNumber}
                        </span>
                      </a>
                    )}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1B3554] pt-2.5 text-[11.5px]">
                {contactInfo.isApproved && contactInfo.enableEmail && contactInfo.email && (
                  <a
                    href={`mailto:${contactInfo.email}`}
                    className="inline-flex items-center gap-2 text-[#CBD5E1] transition-colors hover:text-white"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
                    <span>{contactInfo.email}</span>
                  </a>
                )}
                {contactInfo.operatingHours && (
                  <span className="inline-flex items-center gap-1.5 text-[#94A3B8]">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                    <span>{contactInfo.operatingHours}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Column 2: Marketplace & Categories */}
          <div className="lg:col-span-2 lg:col-start-6">
            <h4 className="border-b border-[#B68A2D]/35 pb-2.5 font-display text-sm font-bold text-white">
              Marketplace
            </h4>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link to="/marketplace" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>All Industrial Products</span>
                </Link>
              </li>
              <li>
                <Link to="/marketplace?type=scrap" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Scrap &amp; Metals</span>
                </Link>
              </li>
              <li>
                <Link to="/marketplace?type=machinery" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Machinery &amp; CNC</span>
                </Link>
              </li>
              <li>
                <Link to="/post-ad" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Post Free Product</span>
                </Link>
              </li>
              <li>
                <Link to="/categories" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>All Categories</span>
                </Link>
              </li>
              <li>
                <Link to="/compare" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Compare Products</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Global Trade & Sourcing */}
          <div className="lg:col-span-3">
            <h4 className="border-b border-[#B68A2D]/35 pb-2.5 font-display text-sm font-bold text-white">
              International Trade &amp; Auctions
            </h4>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link to="/marketplace?exporterOnly=true" className={FOOTER_LINK_CLASS}>
                  <Globe className="h-3.5 w-3.5 text-[#60A5FA]" />
                  <span>Global Export Directory</span>
                </Link>
              </li>
              <li>
                <Link to="/marketplace?tradeTerms=FOB" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>FOB &amp; CIF Export Lots</span>
                </Link>
              </li>
              <li>
                <Link to="/dashboard/buyer?tab=requirements" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Post Buying Requirement (RFQ)</span>
                </Link>
              </li>
              <li>
                <Link to="/services" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Enterprise Trade Services</span>
                </Link>
              </li>
              <li>
                <Link to="/auctions" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Official E-Auctions Hub</span>
                </Link>
              </li>
              <li>
                <Link to="/sell-through-global" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Sell Assets via E-Auction</span>
                </Link>
              </li>
              <li>
                <a
                  href={externalAuctionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#E5D1A4] transition-colors hover:text-white"
                >
                  <span>Portal: globaleauctions.in</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#C9972C]" />
                </a>
              </li>
            </ul>
          </div>

          {/* Column 4: Company & Portals */}
          <div className="lg:col-span-2">
            <h4 className="border-b border-[#B68A2D]/35 pb-2.5 font-display text-sm font-bold text-white">
              Company
            </h4>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link to="/" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Home</span>
                </Link>
              </li>
              <li>
                <Link to="/about" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>About &amp; Governance</span>
                </Link>
              </li>
              <li>
                <Link to="/pricing" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Free Launch &amp; Pricing</span>
                </Link>
              </li>
              <li>
                <Link to="/contact" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Contact Us</span>
                </Link>
              </li>
              <li>
                <Link to="/login" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Account Login</span>
                </Link>
              </li>
              <li>
                <Link to="/register" className={FOOTER_LINK_CLASS}>
                  <ChevronRight className="h-3 w-3 text-[#C9972C] opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  <span>Free Registration</span>
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal & Governance Bar */}
        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-[#1B3554] pt-6 text-xs text-[#94A3B8] sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} Global E-Auction Pvt. Ltd. · GLOBAL E-MARKETPLACE. Registered
            Office: S-10, Star City Mall, Mayur Vihar Phase-I Extension, New Delhi – 110091.
          </p>
          <div className="flex flex-wrap items-center gap-5 shrink-0">
            <Link to="/about" className="transition-colors hover:text-white">
              Marketplace Governance
            </Link>
            <span aria-hidden="true" className="text-[#1B3554]">
              |
            </span>
            <Link to="/contact" className="transition-colors hover:text-white">
              Support Desk
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
