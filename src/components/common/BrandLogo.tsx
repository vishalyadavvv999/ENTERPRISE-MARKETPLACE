import React from 'react';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  showTagline?: boolean;
  compact?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'light',
  showTagline = false,
  compact = false,
  className = '',
}) => {
  const isDarkBg = variant === 'dark';

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`shrink-0 ${compact ? 'h-8 w-8' : 'h-8 w-8 sm:h-9 sm:w-9'}`}
      >
        <rect
          x="0.5"
          y="0.5"
          width="35"
          height="35"
          rx="7"
          fill={isDarkBg ? '#132B4A' : '#0F233C'}
          stroke={isDarkBg ? '#294C77' : '#0F233C'}
        />
        <path
          d="M20.5 11H12.5C11.1193 11 10 12.1193 10 13.5V22.5C10 23.8807 11.1193 25 12.5 25H23.5C24.8807 25 26 23.8807 26 22.5V18H18.5"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        <path
          d="M18.5 14.5H26"
          stroke={isDarkBg ? '#60A5FA' : '#3B82F6'}
          strokeWidth="2.25"
          strokeLinecap="square"
        />
        <rect
          x="23"
          y="9.5"
          width="4"
          height="4"
          rx="0.75"
          fill={isDarkBg ? '#60A5FA' : '#3B82F6'}
        />
      </svg>

      <div className="flex flex-col leading-none">
        <span
          className={`inline-flex items-baseline gap-1.5 font-display font-extrabold tracking-[-0.01em] whitespace-nowrap ${
            compact ? 'text-[13px]' : 'text-[14px] sm:text-[15.5px]'
          } ${isDarkBg ? 'text-white' : 'text-[#0F233C]'}`}
        >
          <span>GLOBAL</span>
          <span className={isDarkBg ? 'text-[#60A5FA]' : 'text-[#1E4FD6]'}>
            E-MARKETPLACE
          </span>
        </span>
        {showTagline && (
          <span
            className={`mt-1 text-[11px] font-medium tracking-normal whitespace-nowrap ${
              isDarkBg ? 'text-[#94A3B8]' : 'text-[#64748B]'
            }`}
          >
            India&apos;s Industrial Marketplace for Smarter Trade
          </span>
        )}
      </div>
    </div>
  );
};
