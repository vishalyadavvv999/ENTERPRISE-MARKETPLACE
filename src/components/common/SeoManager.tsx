import { useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { applySeoMeta, getSeoForRoute, SITE_NAME, useJsonLd } from '../../utils/seo';

export function SeoManager() {
  const { pathname } = useLocation();

  useEffect(() => {
    applySeoMeta(getSeoForRoute(pathname));
  }, [pathname]);

  const siteGraph = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';

    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': `${origin}/#organization`,
          name: SITE_NAME,
          url: origin || undefined,
          description:
            'One Marketplace. Endless Business Opportunities. International B2B industrial marketplace connecting buyers and sellers worldwide.',
        },
        {
          '@type': 'WebSite',
          '@id': `${origin}/#website`,
          name: SITE_NAME,
          url: origin || undefined,
          publisher: { '@id': `${origin}/#organization` },
          potentialAction: {
            '@type': 'SearchAction',
            target: {
              '@type': 'EntryPoint',
              urlTemplate: `${origin}/marketplace?q={search_term_string}`,
            },
            'query-input': 'required name=search_term_string',
          },
        },
      ],
    };
  }, []);

  useJsonLd('site-graph', siteGraph);

  return null;
}
