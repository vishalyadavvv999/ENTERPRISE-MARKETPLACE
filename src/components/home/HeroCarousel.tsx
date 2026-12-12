import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Layers,
  MapPin,
  PlusCircle,
  Search,
} from 'lucide-react';
import { INDUSTRIAL_HUB_CITIES } from '../../data/categories';
import { useMarketplace } from '../../context/MarketplaceContext';
import { Category, WebsiteBannerSlide } from '../../types';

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
    themeLabel: 'Global B2B Industrial Trade',
    headline: "GLOBAL E-MARKETPLACE for Domestic & Export Trade",
    description:
      'Connect directly with verified manufacturers, scrap yards, OEM dealers, and international exporters during our 100% free launch phase.',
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
      'Source operational CNC turning centers, VMC mills, hydraulic presses, and turnkey plant lines directly from verified manufacturers.',
    ctaLabel: 'Explore Machinery',
    ctaTo: '/marketplace?type=machinery',
  },
  {
    id: 'scrap',
    imageUrl: '/src/assets/images/hero_slide_scrap_1796888077945.jpg',
    alt: 'Organized steel, copper, and aluminium metal scrap yard with sorted coils and ingots',
    themeLabel: 'Steel & Metal Scrap Materials',
    headline: 'Direct Mill & Foundry Scrap Exchange',
    description:
      'Trade CRCA steel bundles, HMS-1/2 structural scrap, Millberry copper, and aluminium ingots with multi-currency pricing and transparent MOQs.',
    ctaLabel: 'Browse Metal Scrap',
    ctaTo: '/marketplace?type=scrap',
  },
  {
    id: 'electrical',
    imageUrl: '/src/assets/images/hero_slide_electrical_1796892870132.jpg',
    alt: 'Industrial electrical substation transformers, HT switchgear panels, armoured copper cables, and induction motors',
    themeLabel: 'Industrial Electrical Equipment & Cables',
    headline: 'Power Transformers, Switchgear & Armoured Cables',
    description:
      'Discover tested HT/LT panels, distribution transformers, induction motors, and surplus XLPE copper cables for industrial projects.',
    ctaLabel: 'Explore Electrical',
    ctaTo: '/marketplace?category=electrical-items',
  },
  {
    id: 'construction',
    imageUrl: '/src/assets/images/hero_slide_construction_1796888079308.jpg',
    alt: 'Heavy construction equipment including hydraulic excavators, cranes, and diesel generators',
    themeLabel: 'International Export & Heavy Equipment',
    headline: 'Heavy Fleet, Cranes & International Export Trade',
    description:
      'Trade FOB, CIF, EXW, and domestic lots across India, UAE, Europe, and Southeast Asia with verified GST/KYC business profiles.',
    ctaLabel: 'Global Export Lots',
    ctaTo: '/marketplace?exporterOnly=true',
  },
];

const AUTO_SLIDE_INTERVAL_MS = 5000;
const ENTERPRISE_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface HeroCarouselProps {
  categories: Category[];
  banners?: WebsiteBannerSlide[];
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  selectedCity: string;
  onSelectedCityChange: (value: string) => void;
  selectedCat: string;
  onSelectedCatChange: (value: string) => void;
  onSearchSubmit: (e: React.FormEvent) => void;
}

export const HeroCarousel: React.FC<HeroCarouselProps> = ({
  categories,
  banners,
  searchQuery,
  onSearchQueryChange,
  selectedCity,
  onSelectedCityChange,
  selectedCat,
  onSelectedCatChange,
  onSearchSubmit,
}) => {
  const { siteConfig } = useMarketplace();
  const [activeSlide, setActiveSlide] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isPaused, setIsPaused] = useState(false);
  const [failedSlides, setFailedSlides] = useState<Record<string, boolean>>({});
  const touchStartX = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();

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

  const goToNext = useCallback(() => {
    setDirection(1);
    setActiveSlide((prev) => (prev + 1) % slideCount);
  }, [slideCount]);

  const goToPrev = useCallback(() => {
    setDirection(-1);
    setActiveSlide((prev) => (prev - 1 + slideCount) % slideCount);
  }, [slideCount]);

  const goToSlide = useCallback(
    (index: number) => {
      if (index >= 0 && index < slideCount && index !== safeIndex) {
        setDirection(index > safeIndex ? 1 : -1);
        setActiveSlide(index);
      }
    },
    [slideCount, safeIndex]
  );

  useEffect(() => {
    if (isPaused || prefersReducedMotion || slideCount <= 1) return;
    const timer = window.setInterval(goToNext, AUTO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [safeIndex, isPaused, goToNext, prefersReducedMotion, slideCount]);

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
      className="relative overflow-hidden bg-[#0F233C] text-white"
    >
      {/* Pre-mounted Layered Slides */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {slides.map((slide, idx) => {
          const isActive = idx === safeIndex;
          const hasFailed = Boolean(failedSlides[slide.id]);
          const offsetDirection = idx === safeIndex ? 0 : direction * -20;

          return (
            <motion.div
              key={slide.id}
              initial={false}
              animate={
                prefersReducedMotion
                  ? { opacity: isActive ? 1 : 0 }
                  : {
                      opacity: isActive ? 1 : 0,
                      x: isActive ? 0 : offsetDirection,
                      scale: isActive ? 1 : 1.02,
                    }
              }
              transition={{ duration: 0.65, ease: ENTERPRISE_EASE }}
              style={{ zIndex: isActive ? 2 : 1 }}
              className="absolute inset-0 h-full w-full overflow-hidden bg-[#0F233C]"
            >
              {!hasFailed && (
                <img
                  src={slide.imageUrl}
                  alt={slide.alt}
                  referrerPolicy="no-referrer"
                  loading="eager"
                  decoding="async"
                  fetchPriority={idx === 0 ? 'high' : 'auto'}
                  onError={() =>
                    setFailedSlides((prev) => ({
                      ...prev,
                      [slide.id]: true,
                    }))
                  }
                  className="h-full w-full object-cover object-center"
                />
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Measured Contrast Scrim */}
      <div
        className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-r from-[#091729]/95 via-[#0F233C]/82 to-[#0F233C]/35"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-t from-[#091729]/90 via-transparent to-[#091729]/40"
        aria-hidden="true"
      />

      {/* Desktop Navigation Arrows */}
      <button
        type="button"
        onClick={goToPrev}
        aria-label="Previous hero slide"
        className="absolute left-3 top-[40%] z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg border border-white/25 bg-[#091729]/70 text-white transition-colors duration-150 hover:border-[#60A5FA] hover:bg-[#0F233C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA] md:inline-flex xl:left-5"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      <button
        type="button"
        onClick={goToNext}
        aria-label="Next hero slide"
        className="absolute right-3 top-[40%] z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg border border-white/25 bg-[#091729]/70 text-white transition-colors duration-150 hover:border-[#60A5FA] hover:bg-[#0F233C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA] md:inline-flex xl:right-5"
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      {/* Main Hero Content & Text Entrance */}
      <div className="relative z-10 mx-auto max-w-[1440px] px-4 pb-8 pt-10 sm:px-6 md:px-16 lg:px-20 lg:pb-10 lg:pt-14">
        <div className="min-h-[240px] max-w-2xl sm:min-h-[250px]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={currentSlide.id}
              initial={prefersReducedMotion ? undefined : { opacity: 0, y: 10 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.32, ease: ENTERPRISE_EASE }}
            >
              <p className="text-xs font-semibold tracking-wide text-[#93C5FD] sm:text-sm">
                {siteConfig.logoText || 'GLOBAL E-MARKETPLACE'} · {currentSlide.themeLabel}
              </p>

              <h1 className="mt-2.5 font-display text-[clamp(2rem,3.6vw,3.25rem)] font-extrabold leading-[1.08] tracking-tight text-white [text-wrap:balance]">
                {currentSlide.headline}
              </h1>

              <p className="mt-3.5 max-w-xl text-base leading-relaxed text-[#CBD5E1] sm:text-[16.5px]">
                {currentSlide.description}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to={currentSlide.ctaTo}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] px-5 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#1941B3] whitespace-nowrap"
            >
              <span>{currentSlide.ctaLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/post-ad"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/30 bg-[#091729]/65 px-4 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-white/15 whitespace-nowrap"
            >
              <PlusCircle className="h-4 w-4 text-[#93C5FD]" />
              <span>Post Free Product</span>
            </Link>
            <a
              href={externalAuctionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 px-2.5 text-sm font-semibold text-[#E2E8F0] transition-colors hover:text-[#93C5FD] whitespace-nowrap"
            >
              <span>Official E-Auctions</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#93C5FD]" />
            </a>
          </div>
        </div>

        {/* Procurement Search Dock */}
        <form
          onSubmit={onSearchSubmit}
          className="mt-7 grid grid-cols-1 gap-2 rounded-lg border border-[#E2E8F0] bg-white p-2 shadow-[0_16px_38px_-14px_rgba(9,23,41,0.45)] md:grid-cols-12"
        >
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-3 md:col-span-3 md:border-b-0 md:border-r">
            <MapPin className="h-4 w-4 shrink-0 text-[#1E4FD6]" />
            <select
              value={selectedCity}
              onChange={(e) => onSelectedCityChange(e.target.value)}
              aria-label="Filter by city"
              className="h-10 w-full bg-transparent text-sm font-semibold text-[#0F172A] focus:outline-none"
            >
              <option value="all">All Locations &amp; Hubs</option>
              {INDUSTRIAL_HUB_CITIES.map((item) => (
                <option key={item.city} value={item.city}>
                  {item.city}, {item.state}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-3 md:col-span-3 md:border-b-0 md:border-r">
            <Layers className="h-4 w-4 shrink-0 text-[#1E4FD6]" />
            <select
              value={selectedCat}
              onChange={(e) => onSelectedCatChange(e.target.value)}
              aria-label="Select industrial category"
              className="h-10 w-full bg-transparent text-sm font-semibold text-[#0F172A] focus:outline-none"
            >
              <option value="all">All {categories.length} Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 px-3 md:col-span-3 lg:col-span-4">
            <Search className="h-4 w-4 shrink-0 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Search CNC lathes, MS scrap, transformers, FOB/CIF export lots..."
              className="h-10 w-full bg-transparent text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#1E4FD6] px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1941B3] md:col-span-3 lg:col-span-2 whitespace-nowrap"
          >
            <Search className="h-4 w-4" />
            <span>Search Products</span>
          </button>
        </form>

        {/* Bottom Slider Controls */}
        <div className="mt-5 flex items-center justify-between gap-4">
          <p className="hidden font-mono text-xs text-[#CBD5E1] sm:block" aria-live="polite">
            {String(safeIndex + 1).padStart(2, '0')} / {String(slideCount).padStart(2, '0')} ·{' '}
            {currentSlide.themeLabel}
          </p>

          <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
            <button
              type="button"
              onClick={goToPrev}
              aria-label="Previous slide"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/25 bg-[#091729]/65 text-white transition-colors hover:border-[#60A5FA] hover:bg-[#0F233C] md:hidden"
            >
              <ChevronLeft className="h-5 w-5" />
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
                    className="group inline-flex min-h-[44px] items-center px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA]"
                  >
                    <span className="relative block h-1.5 w-7 overflow-hidden rounded-sm bg-white/30 transition-colors group-hover:bg-white/55">
                      {isActive && (
                        <motion.span
                          layoutId={prefersReducedMotion ? undefined : 'hero-slide-active-bar'}
                          transition={{ duration: 0.24, ease: ENTERPRISE_EASE }}
                          className="absolute inset-0 bg-[#60A5FA]"
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={goToNext}
              aria-label="Next slide"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/25 bg-[#091729]/65 text-white transition-colors hover:border-[#60A5FA] hover:bg-[#0F233C] md:hidden"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
