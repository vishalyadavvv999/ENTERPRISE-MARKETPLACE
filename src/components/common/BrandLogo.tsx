import React from 'react';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  showTagline?: boolean;
  showInitiative?: boolean;
  compact?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'light',
  showTagline = false,
  showInitiative = false,
  compact = false,
  className = '',
}) => {
  const isDarkBg = variant === 'dark';

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`shrink-0 ${compact ? 'h-8 w-8' : 'h-9 w-9 sm:h-10 sm:w-10'}`}
      >
        <rect
          x="0.75"
          y="0.75"
          width="38.5"
          height="38.5"
          rx="8"
          fill={isDarkBg ? '#0F233C' : '#091729'}
          stroke={isDarkBg ? '#C9972C' : '#1E4FD6'}
          strokeOpacity={isDarkBg ? '0.55' : '0.28'}
          strokeWidth="1.25"
        />
        {/* Outer gold precision corner trim */}
        <path
          d="M27 5.5H33.5V12"
          stroke="#C9972C"
          strokeWidth="1.75"
          strokeLinecap="square"
        />
        {/* Architectural G Monogram */}
        <path
          d="M22.5 12H13.5C11.8431 12 10.5 13.3431 10.5 15V25C10.5 26.6569 11.8431 28 13.5 28H26.5C28.1569 28 29.5 26.6569 29.5 25V20H20.5"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        {/* Trade Nexus Vector Bar */}
        <path
          d="M20.5 16H29"
          stroke={isDarkBg ? '#60A5FA' : '#3B82F6'}
          strokeWidth="2.4"
          strokeLinecap="square"
        />
        <rect
          x="25.5"
          y="10.5"
          width="4"
          height="4"
          rx="0.75"
          fill="#C9972C"
        />
      </svg>

      <div className="flex flex-col leading-none">
        <span
          className={`inline-flex items-baseline gap-1.5 font-display font-extrabold tracking-[-0.015em] whitespace-nowrap ${
            compact ? 'text-[13.5px]' : 'text-[15px] sm:text-[16.5px]'
          } ${isDarkBg ? 'text-white' : 'text-[#091729]'}`}
        >
          <span>GLOBAL</span>
          <span className={isDarkBg ? 'text-[#60A5FA]' : 'text-[#1E4FD6]'}>
            E-MARKETPLACE
          </span>
        </span>
        {(showInitiative || showTagline) && (
          <span
            className={`mt-1 text-[10.5px] font-semibold tracking-wide whitespace-nowrap ${
              isDarkBg ? 'text-[#E5D1A4]' : 'text-[#7A5912]'
            }`}
          >
            {showInitiative
              ? 'An Initiative of Global E-Auction Pvt. Ltd.'
              : 'An Initiative of Global E-Auction Pvt. Ltd.'}
          </span>
        )}
      </div>
    </div>
  );
};
