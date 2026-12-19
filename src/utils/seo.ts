import { useEffect } from 'react';

export interface SeoMeta {
  title: string;
  description: string;
  robots?: string;
  canonicalPath?: string;
  ogType?: 'website' | 'product' | 'profile';
}

export const SITE_NAME = 'GLOBAL E-MARKETPLACE';

export const DEFAULT_SEO: SeoMeta = {
  title: 'GLOBAL E-MARKETPLACE | Global Industrial B2B Trade',
  description:
    'One Marketplace. Endless Business Opportunities. Connect buyers and sellers worldwide across 29 industrial categories. Free launch for the initial 2–3 months.',
  robots: 'index, follow',
  canonicalPath: '/',
  ogType: 'website',
};

const STATIC_ROUTE_SEO: Record<string, SeoMeta> = {
  '/': DEFAULT_SEO,
  '/marketplace': {
    title: 'Marketplace Catalogue | GLOBAL E-MARKETPLACE',
    description:
      'Where Businesses Meet Opportunities. Browse approved industrial machinery, raw materials, surplus stock, and 29 product categories with global filters.',
    robots: 'index, follow',
    canonicalPath: '/marketplace',
  },
  '/categories': {
    title: 'All 29 Industrial Categories | GLOBAL E-MARKETPLACE',
    description:
      'Explore all 29 B2B product categories on GLOBAL E-MARKETPLACE, including machinery, metals, electricals, logistics, and Other Products / Miscellaneous Products.',
    robots: 'index, follow',
    canonicalPath: '/categories',
  },
  '/about': {
    title: 'About Us — Vision & Mission | GLOBAL E-MARKETPLACE',
    description:
      'Learn about GLOBAL E-MARKETPLACE, our Director-approved Vision and Mission, and how we connect B2B buyers, sellers, and exporters worldwide.',
    robots: 'index, follow',
    canonicalPath: '/about',
  },
  '/services': {
    title: 'Trade Services & Inspection | GLOBAL E-MARKETPLACE',
    description:
      'Discover industrial sourcing, supplier discovery, logistics coordination, and asset inspection services powered by GLOBAL E-MARKETPLACE.',
    robots: 'index, follow',
    canonicalPath: '/services',
  },
  '/contact': {
    title: 'Contact Us | GLOBAL E-MARKETPLACE',
    description:
      'Reach the GLOBAL E-MARKETPLACE trade desk for buyer assistance, seller onboarding, institutional partnerships, and marketplace support.',
    robots: 'index, follow',
    canonicalPath: '/contact',
  },
  '/pricing': {
    title: 'Free Launch Policy & Plans | GLOBAL E-MARKETPLACE',
    description:
      'List products, browse categories, and send buyer enquiries at ₹0 during the initial 2–3 month free launch phase with no commission or EMD required.',
    robots: 'index, follow',
    canonicalPath: '/pricing',
  },
  '/auctions': {
    title: 'Industrial Auctions — Global E-Auction | GLOBAL E-MARKETPLACE',
    description:
      'Explore official industrial auction integration with Global E-Auction alongside direct B2B marketplace listings.',
    robots: 'index, follow',
    canonicalPath: '/auctions',
  },
  '/live-auctions': {
    title: 'Live Auctions | GLOBAL E-MARKETPLACE',
    description:
      'View active industrial auctions integrated via official Global E-Auction channels.',
    robots: 'index, follow',
    canonicalPath: '/live-auctions',
  },
  '/upcoming-auctions': {
    title: 'Upcoming Auctions | GLOBAL E-MARKETPLACE',
    description:
      'Browse scheduled industrial auctions and upcoming asset disposal events through official Global E-Auction channels.',
    robots: 'index, follow',
    canonicalPath: '/upcoming-auctions',
  },
  '/saved': {
    title: 'Saved Products & Searches | GLOBAL E-MARKETPLACE',
    description:
      'Manage your shortlisted industrial products and saved marketplace searches for faster B2B procurement.',
    robots: 'noindex, follow',
    canonicalPath: '/saved',
  },
  '/compare': {
    title: 'Compare Products | GLOBAL E-MARKETPLACE',
    description:
      'Compare specifications, pricing, locations, and trade terms side by side across shortlisted industrial listings.',
    robots: 'noindex, follow',
    canonicalPath: '/compare',
  },
  '/post-ad': {
    title: 'Post a Product Free | GLOBAL E-MARKETPLACE',
    description:
      'List your industrial machinery, raw materials, or business products in three simple steps. Free launch listing for the initial 2–3 months.',
    robots: 'index, follow',
    canonicalPath: '/post-ad',
  },
  '/bulk-upload': {
    title: 'Bulk Product Upload | GLOBAL E-MARKETPLACE',
    description:
      'Prepare and upload multiple industrial catalogue listings efficiently on GLOBAL E-MARKETPLACE.',
    robots: 'noindex, nofollow',
    canonicalPath: '/bulk-upload',
  },
  '/sell-through-global': {
    title: 'Sell Through Global | GLOBAL E-MARKETPLACE',
    description:
      'Partner with GLOBAL E-MARKETPLACE to reach domestic and international B2B buyers for surplus assets, machinery, and industrial inventory.',
    robots: 'index, follow',
    canonicalPath: '/sell-through-global',
  },
  '/logistics-inspection': {
    title: 'Logistics & Inspection Support | GLOBAL E-MARKETPLACE',
    description:
      'Request pre-dispatch asset inspection and industrial logistics guidance for domestic and export B2B transactions.',
    robots: 'index, follow',
    canonicalPath: '/logistics-inspection',
  },
  '/login': {
    title: 'Sign In | GLOBAL E-MARKETPLACE',
    description:
      'Sign in to your GLOBAL E-MARKETPLACE buyer or seller account to manage enquiries, RFQs, listings, and quotations.',
    robots: 'noindex, nofollow',
    canonicalPath: '/login',
  },
  '/register': {
    title: 'Create Business Account | GLOBAL E-MARKETPLACE',
    description:
      'Discover Products. Connect Businesses. Grow Globally. Register free as a Buyer, Seller, or Buyer + Seller during our initial 2–3 month free launch.',
    robots: 'index, follow',
    canonicalPath: '/register',
  },
};

export function getSeoForRoute(pathname: string): SeoMeta {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';

  if (normalized.startsWith('/dashboard') || normalized.startsWith('/admin') || normalized.startsWith('/management-review')) {
    return {
      title: `Account Dashboard | ${SITE_NAME}`,
      description: 'Private workspace for managing GLOBAL E-MARKETPLACE listings, enquiries, and settings.',
      robots: 'noindex, nofollow',
      canonicalPath: normalized,
      ogType: 'website',
    };
  }

  const exact = STATIC_ROUTE_SEO[normalized];
  if (exact) {
    return { ogType: 'website', ...exact };
  }

  if (normalized.startsWith('/listing/')) {
    return {
      title: `Product Details | ${SITE_NAME}`,
      description:
        'Review technical specifications, supplier details, photos, and submit a direct enquiry or quotation request on GLOBAL E-MARKETPLACE.',
      robots: 'index, follow',
      canonicalPath: normalized,
      ogType: 'product',
    };
  }

  if (normalized.startsWith('/seller/')) {
    return {
      title: `Seller Profile | ${SITE_NAME}`,
      description:
        'View supplier company profile, location, trade scope, and active approved industrial listings on GLOBAL E-MARKETPLACE.',
      robots: 'index, follow',
      canonicalPath: normalized,
      ogType: 'profile',
    };
  }

  if (normalized.startsWith('/auction/')) {
    return {
      title: `Auction Lot Details | ${SITE_NAME}`,
      description: 'View official industrial auction lot details on GLOBAL E-MARKETPLACE.',
      robots: 'index, follow',
      canonicalPath: normalized,
      ogType: 'product',
    };
  }

  return {
    ...DEFAULT_SEO,
    canonicalPath: normalized,
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function applySeoMeta(meta: SeoMeta): void {
  if (typeof document === 'undefined') return;

  const title = meta.title.trim() || DEFAULT_SEO.title;
  const description = meta.description.trim() || DEFAULT_SEO.description;
  const robots = meta.robots || 'index, follow';
  const ogType = meta.ogType || 'website';
  const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const path = meta.canonicalPath || (typeof window !== 'undefined' ? window.location.pathname : '/');
  const canonicalUrl = origin ? `${origin}${path.startsWith('/') ? path : `/${path}`}` : path;

  document.title = title;
  upsertMeta('name', 'description', description);
  upsertMeta('name', 'robots', robots);
  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description);
  if (canonicalUrl) {
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertCanonical(canonicalUrl);
  }
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description);
}

export function usePageSeo(meta: SeoMeta | null): void {
  const title = meta?.title ?? '';
  const description = meta?.description ?? '';
  const robots = meta?.robots ?? '';
  const canonicalPath = meta?.canonicalPath ?? '';
  const ogType = meta?.ogType ?? 'website';

  useEffect(() => {
    if (!meta || !title) return;
    applySeoMeta({
      title,
      description,
      robots: robots || 'index, follow',
      canonicalPath: canonicalPath || undefined,
      ogType,
    });
  }, [Boolean(meta), title, description, robots, canonicalPath, ogType]);
}

export function useJsonLd(id: string, schema: Record<string, unknown> | null): void {
  const serialized = schema ? JSON.stringify(schema).replace(/</g, '\\u003c') : '';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const selector = `script[type="application/ld+json"][data-seo-id="${id}"]`;
    const existing = document.head.querySelector(selector);

    if (!serialized) {
      if (existing) existing.remove();
      return;
    }

    let script = existing as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-seo-id', id);
      document.head.appendChild(script);
    }
    script.textContent = serialized;

    return () => {
      const current = document.head.querySelector(selector);
      if (current) current.remove();
    };
  }, [id, serialized]);
}
