import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';

interface DemoBannerProps {
  className?: string;
}

export const DemoBanner: React.FC<DemoBannerProps> = ({ className = '' }) => {
  const { monetizationSettings, siteBannerText } = useMarketplace();

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs text-[#64748B] shadow-2xs ${className}`}
    >
      <div className="flex items-center gap-2">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1E4FD6]" />
        <span>
          <strong className="font-semibold text-[#0F172A]">
            {monetizationSettings.freeLaunchPhase
              ? 'GLOBAL E-MARKETPLACE · 100% Free Launch'
              : 'GLOBAL E-MARKETPLACE'}
            :
          </strong>{' '}
          {siteBannerText}
        </span>
      </div>
      <span className="font-mono text-[11px] font-medium text-[#0F233C]">
        Official E-Auctions Separate · EMD/STC Apply
      </span>
    </div>
  );
};
