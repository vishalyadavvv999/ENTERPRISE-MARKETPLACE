import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, Target } from 'lucide-react';
import type { SiteConfig } from '../../types';
import { useMarketplace } from '../../context/MarketplaceContext';
import { getResolvedVisionMission } from '../../utils/brandingUtils';

const VISION_IMAGE_URL = '/src/assets/images/vision_global_trade_1797488408392.jpg';
const MISSION_IMAGE_URL = '/src/assets/images/mission_industrial_enterprise_1797488408210.jpg';

interface VisionMissionSectionProps {
  variant: 'compact' | 'full';
  siteConfigOverride?: Partial<SiteConfig>;
  className?: string;
}

const EditorialFrameImage: React.FC<{
  src: string;
  alt: string;
  fallbackLabel: string;
  icon: 'vision' | 'mission';
  className?: string;
}> = ({ src, alt, fallbackLabel, icon, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex h-full w-full flex-col items-center justify-center gap-3 bg-[#0F233C] p-6 text-center ${className}`}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#C9972C]/45 bg-[#091729]">
          {icon === 'vision' ? (
            <Compass className="h-6 w-6 text-[#E5D1A4]" />
          ) : (
            <Target className="h-6 w-6 text-[#E5D1A4]" />
          )}
        </div>
        <p className="font-display text-sm font-semibold tracking-wide text-[#E5D1A4]">
          {fallbackLabel}
        </p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover object-center ${className}`}
    />
  );
};

export const VisionMissionSection: React.FC<VisionMissionSectionProps> = ({
  variant,
  siteConfigOverride,
  className = '',
}) => {
  const { siteConfig } = useMarketplace();
  const { visionTitle, visionStatement, missionTitle, missionPoints } = getResolvedVisionMission(
    siteConfigOverride ?? siteConfig
  );

  if (variant === 'compact') {
    return (
      <section
        aria-labelledby="home-vision-mission-heading"
        className={`scroll-mt-36 border-b border-[#E2E8F0] bg-[#F6F8FB] py-12 lg:py-14 ${className}`}
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCE3ED] pb-4">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="h-px w-5 shrink-0 bg-[#B68A2D]" aria-hidden="true" />
                <p className="text-xs font-bold tracking-wider text-[#7A5912] uppercase">
                  Institutional Purpose
                </p>
              </div>
              <h2
                id="home-vision-mission-heading"
                className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#091729] sm:text-[28px]"
              >
                {visionTitle} &amp; {missionTitle.replace(/^Our\s+/i, '')}
              </h2>
            </div>

            <Link
              to="/about"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4FD6] hover:underline whitespace-nowrap"
            >
              <span>About Us &amp; Governance</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-7 grid grid-cols-1 overflow-hidden rounded-xl border border-[#DCE3ED] bg-white shadow-[0_1px_3px_rgba(9,23,41,0.04)] lg:grid-cols-12">
            {/* Vision Column */}
            <div className="flex flex-col border-t-2 border-t-[#C9972C] bg-[#091729] text-white lg:col-span-5">
              <div className="aspect-[16/9] w-full overflow-hidden border-b border-[#1B3554] bg-[#0F233C]">
                <EditorialFrameImage
                  src={VISION_IMAGE_URL}
                  alt="International maritime container port and gantry cranes illuminated at dusk, representing global industrial trade"
                  fallbackLabel="Global B2B Trade Network"
                  icon="vision"
                />
              </div>
              <div className="flex flex-1 flex-col justify-center p-6 sm:p-8">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#C9972C]/45 bg-[#0F233C]"
                    aria-hidden="true"
                  >
                    <Compass className="h-4.5 w-4.5 text-[#E5D1A4]" />
                  </span>
                  <h3 className="font-display text-xl font-bold tracking-tight text-white">
                    {visionTitle}
                  </h3>
                </div>
                <div className="my-4 h-px w-10 bg-[#C9972C]" aria-hidden="true" />
                <p className="text-[15px] leading-[1.72] text-[#F1F5F9] sm:text-base">
                  {visionStatement}
                </p>
              </div>
            </div>

            {/* Mission Column */}
            <div className="flex flex-col justify-center bg-white p-6 sm:p-8 lg:col-span-7 lg:px-10">
              <div className="flex items-center gap-3">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E5D1A4] bg-[#FBF6EA]"
                  aria-hidden="true"
                >
                  <Target className="h-4.5 w-4.5 text-[#7A5912]" />
                </span>
                <h3 className="font-display text-xl font-bold tracking-tight text-[#091729]">
                  {missionTitle}
                </h3>
              </div>

              <ol className="mt-6 divide-y divide-[#E2E8F0] border-t border-b border-[#E2E8F0]">
                {missionPoints.map((point, idx) => (
                  <li key={`${idx}-${point.slice(0, 24)}`} className="flex items-start gap-4 py-4">
                    <span className="w-7 shrink-0 pt-0.5 font-mono text-sm font-bold text-[#7A5912] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[14.5px] leading-relaxed text-[#1E293B] sm:text-[15px]">
                      {point}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="vision-mission"
      aria-labelledby="about-vision-mission-heading"
      className={`mt-14 scroll-mt-36 ${className}`}
    >
      <div className="border-b border-[#DCE3ED] pb-4">
        <div className="flex items-center gap-2.5">
          <span className="h-px w-6 shrink-0 bg-[#B68A2D]" aria-hidden="true" />
          <p className="text-xs font-bold tracking-wider text-[#7A5912] uppercase">
            Guiding Purpose · Global E-Auction Pvt. Ltd.
          </p>
        </div>
        <h2
          id="about-vision-mission-heading"
          className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-[#091729] sm:text-3xl"
        >
          {visionTitle} &amp; {missionTitle.replace(/^Our\s+/i, '')}
        </h2>
      </div>

      {/* Band 1: Our Vision */}
      <div className="mt-6 grid grid-cols-1 overflow-hidden rounded-xl border border-[#1B3554] border-t-2 border-t-[#C9972C] bg-[#091729] text-white lg:grid-cols-12">
        <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-6 lg:p-12">
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#C9972C]/45 bg-[#0F233C]"
              aria-hidden="true"
            >
              <Compass className="h-5 w-5 text-[#E5D1A4]" />
            </span>
            <span className="font-mono text-xs font-semibold tracking-wider text-[#E5D1A4] uppercase">
              01 · Direction
            </span>
          </div>

          <h3 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-white sm:text-[30px]">
            {visionTitle}
          </h3>
          <div className="my-5 h-px w-12 bg-[#C9972C]" aria-hidden="true" />
          <p className="text-base leading-[1.78] text-[#F1F5F9] sm:text-lg">
            {visionStatement}
          </p>
        </div>

        <div className="aspect-[16/9] w-full overflow-hidden bg-[#0F233C] lg:col-span-6 lg:aspect-auto lg:min-h-[360px]">
          <EditorialFrameImage
            src={VISION_IMAGE_URL}
            alt="International maritime container port and gantry cranes illuminated at dusk, representing global industrial trade"
            fallbackLabel="Global B2B Trade Network"
            icon="vision"
          />
        </div>
      </div>

      {/* Band 2: Our Mission */}
      <div className="mt-6 grid grid-cols-1 overflow-hidden rounded-xl border border-[#DCE3ED] bg-white lg:grid-cols-12">
        <div className="order-2 aspect-[16/9] w-full overflow-hidden bg-[#0F233C] lg:order-1 lg:col-span-5 lg:aspect-auto lg:min-h-[380px]">
          <EditorialFrameImage
            src={MISSION_IMAGE_URL}
            alt="Modern precision CNC manufacturing facility floor with industrial managers inspecting equipment"
            fallbackLabel="Empowering Industrial Enterprises"
            icon="mission"
          />
        </div>

        <div className="order-1 flex flex-col justify-center p-7 sm:p-10 lg:order-2 lg:col-span-7 lg:p-12">
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E5D1A4] bg-[#FBF6EA]"
              aria-hidden="true"
            >
              <Target className="h-5 w-5 text-[#7A5912]" />
            </span>
            <span className="font-mono text-xs font-semibold tracking-wider text-[#7A5912] uppercase">
              02 · Mandate
            </span>
          </div>

          <h3 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-[#091729] sm:text-[30px]">
            {missionTitle}
          </h3>
          <div className="my-5 h-px w-12 bg-[#B68A2D]" aria-hidden="true" />

          <ol className="divide-y divide-[#E2E8F0] border-t border-b border-[#E2E8F0]">
            {missionPoints.map((point, idx) => (
              <li key={`${idx}-${point.slice(0, 24)}`} className="flex items-start gap-4 py-4">
                <span className="w-8 shrink-0 pt-0.5 font-mono text-sm font-bold text-[#7A5912] tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="text-[15px] leading-relaxed text-[#0F172A] sm:text-base">
                  {point}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
};
