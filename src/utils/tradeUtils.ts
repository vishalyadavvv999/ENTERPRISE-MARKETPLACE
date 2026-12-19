export const FREE_LAUNCH_DURATION_LABEL = 'initial 2–3 months';
export const FREE_LAUNCH_SHORT_LABEL = 'First 2–3 Months Free';

export interface TradeCountryOption {
  name: string;
  code: string;
  region: string;
}

export const TRADE_COUNTRIES: TradeCountryOption[] = [
  { name: 'India', code: 'IN', region: 'South Asia' },
  { name: 'United Arab Emirates', code: 'AE', region: 'Middle East' },
  { name: 'Saudi Arabia', code: 'SA', region: 'Middle East' },
  { name: 'United States', code: 'US', region: 'North America' },
  { name: 'Germany', code: 'DE', region: 'Europe' },
  { name: 'United Kingdom', code: 'GB', region: 'Europe' },
  { name: 'Singapore', code: 'SG', region: 'Southeast Asia' },
  { name: 'Japan', code: 'JP', region: 'East Asia' },
  { name: 'Malaysia', code: 'MY', region: 'Southeast Asia' },
  { name: 'Qatar', code: 'QA', region: 'Middle East' },
  { name: 'Oman', code: 'OM', region: 'Middle East' },
  { name: 'South Korea', code: 'KR', region: 'East Asia' },
  { name: 'Netherlands', code: 'NL', region: 'Europe' },
  { name: 'Australia', code: 'AU', region: 'Oceania' },
];

export const CORE_DISCOVERY_COUNTRIES = [
  'India',
  'United Arab Emirates',
  'Saudi Arabia',
  'United States',
  'Germany',
  'United Kingdom',
  'Singapore',
  'Japan',
] as const;

export const TRADE_CURRENCIES = ['INR', 'USD', 'EUR', 'AED', 'GBP'] as const;
export type TradeCurrencyCode = (typeof TRADE_CURRENCIES)[number];

export interface CurrencyMeta {
  code: TradeCurrencyCode;
  symbol: string;
  label: string;
}

export const CURRENCY_META: Record<TradeCurrencyCode, CurrencyMeta> = {
  INR: { code: 'INR', symbol: '₹', label: 'INR (₹) — Indian Rupee' },
  USD: { code: 'USD', symbol: '$', label: 'USD ($) — US Dollar' },
  EUR: { code: 'EUR', symbol: '€', label: 'EUR (€) — Euro' },
  AED: { code: 'AED', symbol: 'AED', label: 'AED — UAE Dirham' },
  GBP: { code: 'GBP', symbol: '£', label: 'GBP (£) — British Pound' },
};

export interface IncotermOption {
  code: 'Local' | 'EXW' | 'FOB' | 'CIF' | 'CFR' | 'DDP';
  label: string;
  plainDescription: string;
}

export const INCOTERMS_OPTIONS: IncotermOption[] = [
  {
    code: 'Local',
    label: 'Local — Domestic Delivery / Pickup',
    plainDescription: 'Standard buyer pickup or domestic freight within the seller country.',
  },
  {
    code: 'EXW',
    label: 'EXW — Ex Works (Factory Pickup)',
    plainDescription: 'Buyer collects and arranges transport directly from seller premises.',
  },
  {
    code: 'FOB',
    label: 'FOB — Free on Board (Origin Port)',
    plainDescription: 'Seller delivers goods onto the export vessel at the port of loading.',
  },
  {
    code: 'CIF',
    label: 'CIF — Cost, Insurance & Freight',
    plainDescription: 'Seller covers export freight and marine insurance to destination port.',
  },
  {
    code: 'CFR',
    label: 'CFR — Cost & Freight',
    plainDescription: 'Seller pays sea freight to destination port; buyer arranges insurance.',
  },
  {
    code: 'DDP',
    label: 'DDP — Delivered Duty Paid',
    plainDescription: 'Seller handles shipping, export/import customs, and duties to buyer.',
  },
];

export interface PricePreset {
  id: string;
  label: string;
  min: string;
  max: string;
}

const INR_PRICE_PRESETS: PricePreset[] = [
  { id: 'inr-under-50k', label: 'Under ₹50K', min: '', max: '50000' },
  { id: 'inr-50k-5l', label: '₹50K – ₹5L', min: '50000', max: '500000' },
  { id: 'inr-5l-25l', label: '₹5L – ₹25L', min: '500000', max: '2500000' },
  { id: 'inr-25l-plus', label: '₹25L+', min: '2500000', max: '' },
];

export function getPricePresets(currency: string): PricePreset[] {
  const code = (currency || 'INR').toUpperCase();
  if (code === 'ALL' || code === 'INR') return INR_PRICE_PRESETS;
  const sym = code === 'EUR' ? '€' : code === 'GBP' ? '£' : code === 'AED' ? 'AED ' : '$';
  if (code === 'AED') {
    return [
      { id: 'aed-under-5k', label: `Under ${sym}5K`, min: '', max: '5000' },
      { id: 'aed-5k-50k', label: `${sym}5K – 50K`, min: '5000', max: '50000' },
      { id: 'aed-50k-250k', label: `${sym}50K – 250K`, min: '50000', max: '250000' },
      { id: 'aed-250k-plus', label: `${sym}250K+`, min: '250000', max: '' },
    ];
  }
  return [
    { id: `${code}-under-1k`, label: `Under ${sym}1K`, min: '', max: '1000' },
    { id: `${code}-1k-10k`, label: `${sym}1K – 10K`, min: '1000', max: '10000' },
    { id: `${code}-10k-50k`, label: `${sym}10K – 50K`, min: '10000', max: '50000' },
    { id: `${code}-50k-plus`, label: `${sym}50K+`, min: '50000', max: '' },
  ];
}

export interface ExportCapableListing {
  tradeTerms?: string;
  currency?: string;
  country?: string;
}

export function isExportListing(listing: ExportCapableListing): boolean {
  const terms = (listing.tradeTerms || '').trim();
  const currency = (listing.currency || '').trim().toUpperCase();
  const country = (listing.country || '').trim().toLowerCase();
  return (
    (terms.length > 0 && terms.toLowerCase() !== 'local') ||
    (currency.length > 0 && currency !== 'INR') ||
    (country.length > 0 && country !== 'india')
  );
}

export interface CountryCount {
  country: string;
  count: number;
}

export function getCountryCounts<T extends { country?: string }>(
  listings: T[],
  baseCountries: readonly string[] = CORE_DISCOVERY_COUNTRIES
): CountryCount[] {
  const countMap = new Map<string, number>();
  const canonicalName = new Map<string, string>();

  for (const name of baseCountries) {
    const key = name.trim().toLowerCase();
    if (!key) continue;
    canonicalName.set(key, name.trim());
    countMap.set(key, 0);
  }

  for (const item of listings) {
    const raw = (item.country || 'India').trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (!canonicalName.has(key)) {
      canonicalName.set(key, raw);
    }
    countMap.set(key, (countMap.get(key) || 0) + 1);
  }

  return Array.from(countMap.entries())
    .map(([key, count]) => ({ country: canonicalName.get(key) || key, count }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      const aIdx = baseCountries.findIndex((c) => c.toLowerCase() === a.country.toLowerCase());
      const bIdx = baseCountries.findIndex((c) => c.toLowerCase() === b.country.toLowerCase());
      if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
      if (aIdx !== -1) return -1;
      if (bIdx !== -1) return 1;
      return a.country.localeCompare(b.country);
    });
}

export interface SpecTemplate {
  id: string;
  label: string;
  fields: string[];
}

export const SPEC_TEMPLATES: Record<string, SpecTemplate> = {
  machinery: {
    id: 'machinery',
    label: 'Machinery Specs',
    fields: ['Make / Brand', 'Model / Year', 'Power / Voltage', 'Capacity / Rating', 'Operating Condition', 'Dimensions / Weight'],
  },
  scrap: {
    id: 'scrap',
    label: 'Scrap Metal Specs',
    fields: ['Material Grade', 'Purity / Composition', 'Form (Bale / Loose / Coil)', 'Thickness / Size', 'Moisture / Contamination', 'Packing / Loading'],
  },
  electrical: {
    id: 'electrical',
    label: 'Electrical Specs',
    fields: ['Make / Brand', 'Voltage Rating', 'kVA / kW Rating', 'Phase & Frequency', 'Insulation / IP Class', 'Test Report Available'],
  },
  raw_materials: {
    id: 'raw_materials',
    label: 'Raw Material Specs',
    fields: ['Grade / Standard', 'Form / Finish', 'Origin / Mill', 'Packaging Type', 'Shelf Life / Batch', 'Test Certificate'],
  },
  packaging: {
    id: 'packaging',
    label: 'Packaging Specs',
    fields: ['Material Type', 'Dimensions (L × W × H)', 'GSM / Thickness / Ply', 'Load Capacity', 'Color / Printing', 'Units per Bundle'],
  },
  chemicals: {
    id: 'chemicals',
    label: 'Chemical & Paint Specs',
    fields: ['CAS No. / Formula', 'Purity / Grade', 'Physical Form', 'Packaging (Drum / IBC / Bag)', 'Shelf Life', 'MSDS / COA Available'],
  },
  agriculture: {
    id: 'agriculture',
    label: 'Agri & Food Specs',
    fields: ['Variety / Grade', 'Moisture Content', 'Crop Year / Origin', 'Shelf Life', 'Packaging Size', 'FSSAI / Phytosanitary Cert.'],
  },
  it_tech: {
    id: 'it_tech',
    label: 'IT & Hardware Specs',
    fields: ['Brand / Model', 'Processor / Chipset', 'Memory / Storage', 'Connectivity / Ports', 'Condition / Refurb Grade', 'Warranty'],
  },
  automotive: {
    id: 'automotive',
    label: 'Automotive Specs',
    fields: ['OEM / Part Number', 'Vehicle Compatibility', 'Material / Alloy', 'Dimensions / Weight', 'Finish / Coating', 'Certification'],
  },
  construction: {
    id: 'construction',
    label: 'Construction Specs',
    fields: ['Grade / IS Standard', 'Size / Thickness / Diameter', 'Strength / Density', 'Brand / Mill', 'Packaging / Bundle Size', 'Test Certificate'],
  },
  general: {
    id: 'general',
    label: 'General Specs',
    fields: ['Make / Brand', 'Material / Grade', 'Size / Dimensions', 'Weight', 'Packaging', 'Warranty / Certification'],
  },
};

export function getSpecTemplatesForCategory(categorySlug: string): SpecTemplate[] {
  const slug = (categorySlug || '').toLowerCase();
  let primary: SpecTemplate = SPEC_TEMPLATES.general;
  if (slug.includes('chemical') || slug.includes('paint')) {
    primary = SPEC_TEMPLATES.chemicals;
  } else if (slug.includes('agriculture') || slug.includes('food')) {
    primary = SPEC_TEMPLATES.agriculture;
  } else if (slug.includes('it-tech') || slug.includes('technology')) {
    primary = SPEC_TEMPLATES.it_tech;
  } else if (slug.includes('auto') || slug.includes('vehicle')) {
    primary = SPEC_TEMPLATES.automotive;
  } else if (slug.includes('construction-material')) {
    primary = SPEC_TEMPLATES.construction;
  } else if (
    slug.includes('scrap') ||
    slug.includes('copper') ||
    slug.includes('aluminium') ||
    slug.includes('brass') ||
    slug.includes('iron') ||
    slug.includes('plastic') ||
    slug.includes('paper') ||
    slug.includes('e-waste')
  ) {
    primary = SPEC_TEMPLATES.scrap;
  } else if (slug.includes('steel') || slug.includes('metal') || slug.includes('mineral')) {
    primary = SPEC_TEMPLATES.raw_materials;
  } else if (
    slug.includes('electrical') ||
    slug.includes('cable') ||
    slug.includes('battery') ||
    slug.includes('motor') ||
    slug.includes('transformer')
  ) {
    primary = SPEC_TEMPLATES.electrical;
  } else if (
    slug.includes('machine') ||
    slug.includes('machinery') ||
    slug.includes('cnc') ||
    slug.includes('lathe') ||
    slug.includes('equipment') ||
    slug.includes('plant') ||
    slug.includes('tool') ||
    slug.includes('engineering')
  ) {
    primary = SPEC_TEMPLATES.machinery;
  } else if (slug.includes('packaging')) {
    primary = SPEC_TEMPLATES.packaging;
  } else if (slug.includes('raw') || slug.includes('surplus')) {
    primary = SPEC_TEMPLATES.raw_materials;
  }

  const ordered = [primary, ...Object.values(SPEC_TEMPLATES).filter((t) => t.id !== primary.id)];
  return ordered.slice(0, 4);
}
