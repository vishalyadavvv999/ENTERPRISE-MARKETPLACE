import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, CheckCircle2, Globe2, MapPin, ShieldCheck } from 'lucide-react';
import { HERO_PLANT_IMAGE } from '../../data/mockAuctions';
import { useMarketplace } from '../../context/MarketplaceContext';
import { VisionMissionSection } from '../../components/common/VisionMissionSection';

export const AboutPage: React.FC = () => {
  const { contactInfo, siteConfig } = useMarketplace();

  return (
    <div className="bg-[#F4F6F9] py-12">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#1E4FD6]">
              GLOBAL E-MARKETPLACE · Operated by Global E-Auction Pvt. Ltd.
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0F233C] sm:text-4xl">
              India&apos;s Industrial Marketplace for Smarter Trade
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[#475569]">
              {siteConfig.aboutContent?.trim() ||
                'Operated by Global E-Auction Pvt. Ltd., GLOBAL E-MARKETPLACE delivers a transparent, audit-ready digital platform where manufacturing plants, dealers, public sector undertakings, and financial institutions buy, sell, and liquidate industrial machinery, ferrous & non-ferrous scrap, and commercial assets.'}
            </p>
            <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-white p-4 text-xs text-[#0F172A]">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1E4FD6]" />
              <div>
                <p className="font-bold text-[#0F233C]">Registered Office</p>
                <p className="mt-0.5 leading-relaxed text-[#64748B]">{contactInfo.address}</p>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/marketplace"
                className="inline-flex h-10 items-center gap-2 rounded-md bg-[#1E4FD6] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1941B3]"
              >
                <span>Explore Marketplace</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex h-10 items-center rounded-md border border-[#E2E8F0] bg-white px-5 text-sm font-semibold text-[#0F172A] transition-colors hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
              >
                Partner With Us
              </Link>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white lg:col-span-6">
            <img
              src={HERO_PLANT_IMAGE}
              alt="Industrial manufacturing plant facility"
              referrerPolicy="no-referrer"
              className="h-72 w-full object-cover lg:h-full"
            />
          </div>
        </div>

        <VisionMissionSection variant="full" />

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            {
              icon: <ShieldCheck className="h-5 w-5 text-[#1E4FD6]" />,
              title: 'Audit-Ready Governance',
              desc: 'Every official auction generates timestamped bid logs, IP audit trails, GST/TCS breakups, and standardized EMD reconciliation.',
            },
            {
              icon: <Building2 className="h-5 w-5 text-[#1E4FD6]" />,
              title: 'Verified B2B Counterparties',
              desc: 'GSTIN, PAN, and CPCB/SPCB authorization checks help factories connect with qualified industrial recyclers and machinery buyers.',
            },
            {
              icon: <Globe2 className="h-5 w-5 text-[#1E4FD6]" />,
              title: 'Pan-India Hub Coverage',
              desc: 'Headquartered in New Delhi with operational coverage across NCR, Maharashtra, Gujarat, Tamil Nadu, Karnataka, Punjab, and West Bengal.',
            },
          ].map((pillar) => (
            <div
              key={pillar.title}
              className="rounded-lg border border-[#E2E8F0] bg-white p-6"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F4F6F9]">
                {pillar.icon}
              </div>
              <h2 className="mt-4 font-display text-lg font-bold text-[#0F233C]">
                {pillar.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#64748B]">{pillar.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-lg border border-[#E2E8F0] bg-white p-8">
          <h2 className="font-display text-xl font-bold text-[#0F233C]">
            Sectors &amp; Institutional Mandates
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              'Automotive & Precision Engineering OEMs',
              'Power Transmission & Substation Utilities',
              'Steel Mills, Foundries & Non-Ferrous Smelters',
              'SARFAESI & NCLT Insolvency Resolution Professionals',
              'Pharmaceutical & Chemical Process Plants',
              'Logistics, Warehousing & Heavy Construction Fleets',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-sm text-[#0F172A]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1E4FD6]" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
