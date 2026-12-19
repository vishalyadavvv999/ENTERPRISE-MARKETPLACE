import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pause,
  Play,
  PlusCircle,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { useResolvedMediaUrl } from '../../services/mediaResolver';
import { WebsiteBannerSlide } from '../../types';
import { getResolvedBrandTaglines } from '../../utils/brandingUtils';

export interface HeroSlide {
  id: string;
  imageUrl: string;
  alt: string;
  themeLabel: string;
  headline: string;
  description: string;
  ctaLabel: string;
  ctaTo: string;
}

export const HERO_CAROUSEL_SLIDES: HeroSlide[] = [
  {
    id: 'factory',
    imageUrl: '/src/assets/images/hero_slide_factory_1796888078330.jpg',
    alt: 'Modern industrial manufacturing plant floor with steel trusses and assembly lines',
    themeLabel: 'Manufacturing Plants & Industrial Supply',
    headline: 'Global Industrial Marketplace for Smarter B2B Trade',
    description:
      'Connect directly with industrial manufacturers, scrap yards, OEM dealers, and international exporters during our initial 2–3 month free launch phase.',
    ctaLabel: 'Browse Marketplace',
    ctaTo: '/marketplace',
  },
  {
    id: 'machinery',
    imageUrl: '/src/assets/images/hero_slide_machinery_1796888078320.jpg',
    alt: 'Heavy industrial CNC machining centers and precision lathes on an engineering shop floor',
    themeLabel: 'Heavy Industrial Machinery & CNC Equipment',
    headline: 'Precision CNC, Lathes & Production Machinery',
    description:
      'Source operational CNC turning centers, VMC mills, hydraulic presses, and complete plant lines directly from approved industrial sellers.',
    ctaLabel: 'Explore Machinery',
    ctaTo: '/marketplace?type=machinery',
  },
  {
    id: 'scrap',
    imageUrl: '/src/assets/images/hero_slide_scrap_1796888077945.jpg',
    alt: 'Organized steel, copper, and aluminium metal scrap yard with sorted coils and ingots',
    themeLabel: 'Steel & Metal Scrap Exchange',
    headline: 'Direct Mill & Foundry Scrap Materials',
    description:
      'Trade CRCA steel bundles, HMS-1/2 structural scrap, Millberry copper, and aluminium ingots with transparent MOQs and direct seller contact.',
    ctaLabel: 'Explore Metal Scrap',
    ctaTo: '/marketplace?type=scrap',
  },
  {
    id: 'electrical',
    imageUrl: '/src/assets/images/hero_slide_electrical_1796892870132.jpg',
    alt: 'Industrial electrical substation transformers, HT switchgear panels, armoured copper cables, and induction motors',
    themeLabel: 'Electrical Equipment & Power Gear',
    headline: 'Power Transformers, Switchgear & Armoured Cables',
    description:
      'Discover tested HT/LT panels, distribution transformers, induction motors, and surplus XLPE copper cable lots for industrial projects.',
    ctaLabel: 'Explore Electrical',
    ctaTo: '/marketplace?category=electrical-items',
  },
  {
    id: 'logistics',
    imageUrl: '/src/assets/images/hero_slide_warehouse_1796888079462.jpg',
    alt: 'Industrial warehousing and international export logistics hub with crated equipment and forklifts',
    themeLabel: 'International Logistics & Export Corridors',
    headline: 'Global Warehousing, Freight & Export Trade',
    description:
      'Trade FOB, CIF, EXW, and domestic container lots across India, UAE, Europe, and Southeast Asia with GST and IEC company profiles.',
    ctaLabel: 'Global Trade Hub',
    ctaTo: '/marketplace?exporterOnly=true',
  },
];

const AUTO_SLIDE_INTERVAL_MS = 5000;
const ENTERPRISE_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface HeroCarouselProps {
  banners?: WebsiteBannerSlide[];
  variant?: 'full' | 'embedded';
}

const HeroSlideBackground: React.FC<{
  imageUrl: string;
  alt: string;
  isFirst: boolean;
  shouldEager: boolean;
  failed: boolean;
  onFail: () => void;
}> = ({ imageUrl, alt, isFirst, shouldEager, failed, onFail }) => {
  const { resolvedUrl } = useResolvedMediaUrl(imageUrl);
  if (failed || !resolvedUrl) return null;
  return (
    <img
      src={resolvedUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={shouldEager ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={isFirst ? 'high' : 'auto'}
      onError={onFail}
      className="h-full w-full object-cover object-center"
    />
  );
};

export const HeroCarousel: React.FC<HeroCarouselProps> = ({
  banners,
  variant = 'full',
}) => {
  const { siteConfig } = useMarketplace();
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isManuallyPaused, setIsManuallyPaused] = useState(false);
  const [failedSlides, setFailedSlides] = useState<Record<string, boolean>>({});
  const touchStartX = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const isEmbedded = variant === 'embedded';

  const slides: HeroSlide[] = useMemo(() => {
    const source = banners ?? siteConfig.banners ?? [];
    const active = source.filter((b) => b.active !== false && b.headline?.trim());
    if (active.length > 0) {
      return active.map((b) => ({
        id: b.id,
        imageUrl: b.imageUrl || HERO_CAROUSEL_SLIDES[0].imageUrl,
        alt: b.alt || b.headline,
        themeLabel: b.themeLabel || 'Industrial B2B Marketplace',
        headline: b.headline,
        description: b.description || siteConfig.siteTagline,
        ctaLabel: b.ctaLabel || 'Browse Marketplace',
        ctaTo: b.ctaTo || '/marketplace',
      }));
    }
    return HERO_CAROUSEL_SLIDES;
  }, [banners, siteConfig.banners, siteConfig.siteTagline]);

  const slideCount = slides.length;
  const safeIndex = activeSlide >= slideCount ? 0 : activeSlide;
  const currentSlide = slides[safeIndex] || slides[0];
  const externalAuctionUrl = siteConfig.externalAuctionUrl || 'https://www.globaleauctions.in';
  const taglines = useMemo(() => getResolvedBrandTaglines(siteConfig), [siteConfig]);

  const isAutoPlaying =
    !isPaused && !isManuallyPaused && !prefersReducedMotion && slideCount > 1;
  const nextIndex = slideCount > 0 ? (safeIndex + 1) % slideCount : 0;

  const goToNext = useCallback(() => {
    setActiveSlide((prev) => (prev + 1) % slideCount);
  }, [slideCount]);

  const goToPrev = useCallback(() => {
    setActiveSlide((prev) => (prev - 1 + slideCount) % slideCount);
  }, [slideCount]);

  const goToSlide = useCallback(
    (index: number) => {
      if (index >= 0 && index < slideCount && index !== safeIndex) {
        setActiveSlide(index);
      }
    },
    [slideCount, safeIndex]
  );

  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = window.setInterval(goToNext, AUTO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [safeIndex, isAutoPlaying, goToNext]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToNext();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const deltaX = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(deltaX) < 45) return;
    if (deltaX < 0) {
      goToNext();
    } else {
      goToPrev();
    }
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Global E-Marketplace Industrial Showcase"
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsPaused(false);
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={
        isEmbedded
          ? 'relative flex h-full min-h-[380px] flex-col justify-between overflow-hidden rounded-xl border border-[#1B3554] bg-[#091729] text-white shadow-[0_14px_34px_-16px_rgba(9,23,41,0.45)] lg:min-h-[436px]'
          : 'relative overflow-hidden bg-[#091729] text-white'
      }
    >
      {/* Layered Slides (Eager for first/active/next, lazy for remainder) */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {slides.map((slide, idx) => {
          const isActive = idx === safeIndex;
          const shouldEager = idx === 0 || isActive || idx === nextIndex;
          const hasFailed = Boolean(failedSlides[slide.id]);

          return (
            <motion.div
              key={slide.id}
              initial={false}
              animate={{ opacity: isActive ? 1 : 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.65, ease: ENTERPRISE_EASE }}
              className={`absolute inset-0 h-full w-full overflow-hidden bg-[#091729] ${
                isActive ? 'z-[2]' : 'z-[1]'
              }`}
            >
              <HeroSlideBackground
                imageUrl={slide.imageUrl}
                alt={slide.alt}
                isFirst={idx === 0}
                shouldEager={shouldEager}
                failed={hasFailed}
                onFail={() =>
                  setFailedSlides((prev) => ({
                    ...prev,
                    [slide.id]: true,
                  }))
                }
              />
            </motion.div>
          );
        })}
      </div>

      {/* Left-Aligned Deep Navy Gradient Scrim */}
      <div
        className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-r from-[#091729]/90 via-[#091729]/68 to-[#091729]/22"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-t from-[#091729]/75 via-transparent to-[#091729]/25"
        aria-hidden="true"
      />

      {/* Top Subtle Brushed-Gold Hairline & Corporate Context */}
      <div className="relative z-10 flex items-center justify-between gap-2 border-b border-white/10 px-5 pt-3.5 pb-2.5 sm:px-7">
        <span className="text-[11px] font-semibold tracking-wide text-[#E5D1A4]">
          An Initiative of Global E-Auction Pvt. Ltd.
        </span>
        <span className="hidden font-mono text-[11px] font-semibold text-[#93C5FD] sm:inline">
          Free Launch · First 2–3 Months
        </span>
      </div>

      {/* Embedded Prev/Next Arrows */}
      <button
        type="button"
        onClick={goToPrev}
        aria-label="Previous hero slide"
        className={`absolute top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg border border-white/25 bg-[#091729]/65 text-white backdrop-blur-[2px] transition-colors duration-150 hover:border-[#C9972C] hover:bg-[#091729]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9972C] md:inline-flex ${
          isEmbedded ? 'left-3' : 'left-4 xl:left-6'
        }`}
      >
        <ChevronLeft className="h-4.5 w-4.5" />
      </button>

      <button
        type="button"
        onClick={goToNext}
        aria-label="Next hero slide"
        className={`absolute top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg border border-white/25 bg-[#091729]/65 text-white backdrop-blur-[2px] transition-colors duration-150 hover:border-[#C9972C] hover:bg-[#091729]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9972C] md:inline-flex ${
          isEmbedded ? 'right-3' : 'right-4 xl:right-6'
        }`}
      >
        <ChevronRight className="h-4.5 w-4.5" />
      </button>

      {/* Main Content */}
      <div
        className={
          isEmbedded
            ? 'relative z-10 flex flex-1 flex-col justify-end px-5 pb-5 pt-6 sm:px-7 md:px-14'
            : 'relative z-10 mx-auto w-full max-w-[1440px] px-4 pb-6 pt-8 sm:px-6 md:px-16 lg:px-20'
        }
      >
        <div className={isEmbedded ? 'max-w-xl' : 'max-w-2xl'}>
          <div className="mb-2.5 flex items-center gap-2.5">
            <span className="h-px w-6 shrink-0 bg-[#C9972C]" aria-hidden="true" />
            <p className="font-display text-xs font-semibold tracking-[0.015em] text-[#F3E1B8] sm:text-[13px]">
              {taglines.hero}
            </p>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={currentSlide.id}
              initial={prefersReducedMotion ? undefined : { opacity: 0 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0 }}
              transition={{ duration: 0.22, ease: ENTERPRISE_EASE }}
            >
              <p className="text-[11.5px] font-semibold tracking-wide text-[#93C5FD]">
                {currentSlide.themeLabel}
              </p>

              <h1
                className={
                  isEmbedded
                    ? 'mt-1.5 font-display text-[clamp(1.55rem,2.45vw,2.25rem)] font-extrabold leading-[1.12] tracking-tight text-white [text-wrap:balance]'
                    : 'mt-2 font-display text-[clamp(1.85rem,3.2vw,2.8rem)] font-extrabold leading-[1.1] tracking-tight text-white [text-wrap:balance]'
                }
              >
                {currentSlide.headline}
              </h1>

              <p className="mt-2.5 max-w-lg text-[13.5px] leading-relaxed text-[#E2E8F0] sm:text-sm">
                {currentSlide.description}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Link
              to={currentSlide.ctaTo}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] px-4.5 text-xs font-semibold text-white shadow-[0_6px_16px_-4px_rgba(30,79,214,0.55)] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#1941B3] whitespace-nowrap sm:text-[13px]"
            >
              <span>{currentSlide.ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/post-ad"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#E5D1A4]/50 bg-[#091729]/65 px-4 text-xs font-semibold text-white backdrop-blur-[2px] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#C9972C] hover:bg-[#091729]/90 whitespace-nowrap sm:text-[13px]"
            >
              <PlusCircle className="h-3.5 w-3.5 text-[#E5D1A4]" />
              <span>Post Free Product</span>
            </Link>
            {!isEmbedded && (
              <a
                href={externalAuctionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 px-2 text-xs font-semibold text-[#E2E8F0] transition-colors hover:text-white whitespace-nowrap"
              >
                <span>Official E-Auctions</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#E5D1A4]" />
              </a>
            )}
          </div>
        </div>

        {/* Bottom Slider Controls */}
        <div className="mt-6 flex items-center justify-between gap-4 border-t border-white/15 pt-3.5">
          <p
            className="hidden min-w-0 truncate font-mono text-[11px] text-[#E2E8F0] sm:block"
            aria-live={isAutoPlaying ? 'off' : 'polite'}
            aria-atomic="true"
            title={`${String(safeIndex + 1).padStart(2, '0')} / ${String(slideCount).padStart(2, '0')} · ${currentSlide.themeLabel}`}
          >
            <span className="font-semibold text-[#E5D1A4]">
              {String(safeIndex + 1).padStart(2, '0')}
            </span>{' '}
            / {String(slideCount).padStart(2, '0')} · {currentSlide.themeLabel}
          </p>

          <div className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto sm:justify-end">
            <button
              type="button"
              onClick={goToPrev}
              aria-label="Previous slide"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/25 bg-[#091729]/65 text-white transition-colors hover:border-[#C9972C] md:hidden"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1.5" role="tablist" aria-label="Choose hero slide">
              {slides.map((slide, idx) => {
                const isActive = safeIndex === idx;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Slide ${idx + 1}: ${slide.themeLabel}`}
                    onClick={() => goToSlide(idx)}
                    className="group inline-flex min-h-[36px] items-center px-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9972C]"
                  >
                    <span className="relative block h-1.5 w-7 overflow-hidden rounded-sm bg-white/30 transition-colors group-hover:bg-white/55">
                      {isActive && (
                        <span
                          key={`progress-${slide.id}-${safeIndex}`}
                          className={`hero-progress-bar absolute inset-0 bg-[#C9972C] ${
                            !isAutoPlaying ? 'hero-progress-paused' : ''
                          }`}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {slideCount > 1 && (
              <button
                type="button"
                onClick={() => setIsManuallyPaused((prev) => !prev)}
                aria-pressed={isManuallyPaused}
                aria-label={isManuallyPaused ? 'Resume slideshow' : 'Pause slideshow'}
                title={isManuallyPaused ? 'Resume slideshow' : 'Pause slideshow'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/20 bg-[#091729]/60 text-[#E2E8F0] transition-colors hover:border-[#C9972C] hover:text-white"
              >
                {isManuallyPaused ? (
                  <Play className="h-3.5 w-3.5" />
                ) : (
                  <Pause className="h-3.5 w-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={goToNext}
              aria-label="Next slide"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/25 bg-[#091729]/65 text-white transition-colors hover:border-[#C9972C] md:hidden"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
