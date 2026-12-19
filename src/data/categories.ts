import type { Category, OfficialAuctionService } from '../types/index.ts';

export const PRIMARY_CATEGORY_GROUPS = [
  'Ferrous Scrap',
  'Non-Ferrous Scrap',
  'E-Waste',
  'Plastic Scrap',
  'Paper Scrap',
  'Industrial Machinery',
  'Electrical Equipment',
  'Vehicles and Commercial Equipment',
  'Industrial Surplus',
  'Factory Assets',
  'Used Equipment',
  'Other Industrial Products',
] as const;

export const INDUSTRIAL_CATEGORIES: Category[] = [
  {
    id: 'cat-1',
    slug: 'ms-scrap',
    name: 'MS Scrap',
    primaryGroup: 'Ferrous Scrap',
    shortDesc: 'Mild steel CRCA sheet bundles, MS plates, angles, channels, and turning chips.',
    hsnChapter: '7204.41',
    lotCount: 18,
    motif: 'ferrous',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/scrap_crca_ms_coils_1796367282414.jpg',
    featuredSubcategories: ['CRCA Bundles', 'MS Plate Offcuts', 'MS Boring & Turnings'],
  },
  {
    id: 'cat-2',
    slug: 'gi-scrap',
    name: 'GI Scrap',
    primaryGroup: 'Ferrous Scrap',
    shortDesc: 'Galvanized iron sheet trimmings, GP coil ends, ducting, and wire scrap.',
    hsnChapter: '7204.49',
    lotCount: 11,
    motif: 'stainless',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/gi_galvanized_steel_bundles_1796747360258.jpg',
    featuredSubcategories: ['GI Sheet Trim', 'GP Coil Ends', 'GI Tower Angles'],
  },
  {
    id: 'cat-3',
    slug: 'hms-scrap',
    name: 'HMS Scrap',
    primaryGroup: 'Ferrous Scrap',
    shortDesc: 'Heavy Melting Scrap HMS-1 & HMS-2 (80:20), structural beams, and plant girders.',
    hsnChapter: '7204',
    lotCount: 22,
    motif: 'ferrous',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/scrap_ferrous_hms_1796366787578.jpg',
    featuredSubcategories: ['HMS-1 Heavy', 'HMS-2 Structural', 'Foundry Melting Steel'],
  },
  {
    id: 'cat-4',
    slug: 'copper',
    name: 'Copper Scrap',
    primaryGroup: 'Non-Ferrous Scrap',
    shortDesc: 'Millberry bright copper wire, busbars, armature windings, and copper turnings.',
    hsnChapter: '7404.00',
    lotCount: 15,
    motif: 'copper',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/asset_copper_scrap_1796240691704.jpg',
    featuredSubcategories: ['Millberry Wire', 'Birch / Cliff Copper', 'Busbar Offcuts'],
  },
  {
    id: 'cat-5',
    slug: 'aluminium',
    name: 'Aluminium Scrap',
    primaryGroup: 'Non-Ferrous Scrap',
    shortDesc: '6063 extrusion scrap, ACSR conductor wire, cast aluminium wheels, and tense/tabor.',
    hsnChapter: '7602.00',
    lotCount: 16,
    motif: 'aluminium',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/asset_aluminium_ingots_1796240692082.jpg',
    featuredSubcategories: ['6063 Extrusion', 'ACSR Conductor', 'Taint Tabor & Cast'],
  },
  {
    id: 'cat-6',
    slug: 'stainless-steel',
    name: 'Stainless Steel',
    primaryGroup: 'Ferrous Scrap',
    shortDesc: 'SS 304, SS 316L pharma vessel solids, sheet offcuts, condenser tubes, and turnings.',
    hsnChapter: '7204.21',
    lotCount: 12,
    motif: 'stainless',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/scrap_stainless_steel_1796366787929.jpg',
    featuredSubcategories: ['SS 316L Solids', 'SS 304 Sheet Trim', 'SS 202 / 430'],
  },
  {
    id: 'cat-7',
    slug: 'cable-scrap',
    name: 'Cable Scrap',
    primaryGroup: 'Non-Ferrous Scrap',
    shortDesc: 'Armoured XLPE underground power cables, PVC copper & aluminium cables.',
    hsnChapter: '8544 / 7404',
    lotCount: 13,
    motif: 'cable',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/scrap_cable_ewaste_1796366787573.jpg',
    featuredSubcategories: ['XLPE Armoured', 'PVC Copper Cable', 'Jelly-Filled Telecom'],
  },
  {
    id: 'cat-8',
    slug: 'e-waste',
    name: 'E-Waste',
    primaryGroup: 'E-Waste',
    shortDesc: 'CPCB-compliant IT servers, populated PCBs, telecom switchboards, and UPS units.',
    hsnChapter: '8549',
    lotCount: 9,
    motif: 'ewaste',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/scrap_ewaste_servers_1796367284953.jpg',
    featuredSubcategories: ['Server Racks', 'Populated PCBs', 'Office IT Hardware'],
  },
  {
    id: 'cat-9',
    slug: 'plastic',
    name: 'Plastic Scrap',
    primaryGroup: 'Plastic Scrap',
    shortDesc: 'HDPE drums & regrind, LDPE film bales, PP raffia, PVC pipes, and polymer purgings.',
    hsnChapter: '3915',
    lotCount: 14,
    motif: 'plastic',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/scrap_plastic_paper_1796366788301.jpg',
    featuredSubcategories: ['HDPE Regrind', 'LDPE Shrink Bales', 'PP & ABS Purgings'],
  },
  {
    id: 'cat-10',
    slug: 'paper',
    name: 'Paper Scrap',
    primaryGroup: 'Paper Scrap',
    shortDesc: 'OCC corrugated carton bales, kraft paper waste, duplex board trimmings, and office paper.',
    hsnChapter: '4707',
    lotCount: 10,
    motif: 'paper',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/scrap_paper_occ_bales_1796367285110.jpg',
    featuredSubcategories: ['OCC Carton Bales', 'Kraft Cuttings', 'Duplex Mill Waste'],
  },
  {
    id: 'cat-11',
    slug: 'battery',
    name: 'Batteries',
    primaryGroup: 'Other Industrial Products',
    shortDesc: 'Used lead-acid SMF/tubular batteries, EV lithium-ion modules, and DG battery banks.',
    hsnChapter: '8549.11',
    lotCount: 8,
    motif: 'battery',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/industrial_batteries_surplus_1796366788099.jpg',
    featuredSubcategories: ['Lead-Acid Industrial', 'UPS Battery Banks', 'Forklift Traction Cells'],
  },
  {
    id: 'cat-12',
    slug: 'machinery',
    name: 'Industrial Machinery',
    primaryGroup: 'Industrial Machinery',
    shortDesc: 'CNC turning centers, VMC mills, hydraulic presses, injection moulders, and lathes.',
    hsnChapter: '8458 / 8462',
    lotCount: 24,
    motif: 'machinery',
    listingType: 'machinery',
    imageUrl: '/src/assets/images/asset_cnc_lathe_1796240690876.jpg',
    featuredSubcategories: ['CNC & VMC Centers', 'Hydraulic Presses', 'Injection Moulders'],
  },
  {
    id: 'cat-13',
    slug: 'industrial-equipment',
    name: 'Industrial Equipment',
    primaryGroup: 'Factory Assets',
    shortDesc: 'Screw air compressors, chillers, boilers, EOT cranes, forklifts, and conveyor lines.',
    hsnChapter: '8414 / 8428',
    lotCount: 17,
    motif: 'logistics',
    listingType: 'equipment',
    imageUrl: '/src/assets/images/industrial_compressor_factory_1796366789036.jpg',
    featuredSubcategories: ['Air Compressors', 'Forklifts & Cranes', 'Boilers & Chillers'],
  },
  {
    id: 'cat-14',
    slug: 'electrical-items',
    name: 'Electrical Equipment',
    primaryGroup: 'Electrical Equipment',
    shortDesc: 'Distribution transformers, HT/LT switchgear panels, induction motors, and DG sets.',
    hsnChapter: '8504 / 8501',
    lotCount: 15,
    motif: 'electrical',
    listingType: 'equipment',
    imageUrl: '/src/assets/images/asset_power_transformer_1796240691109.jpg',
    featuredSubcategories: ['Power Transformers', 'HT/LT Switchgear', 'Motors & DG Sets'],
  },
  {
    id: 'cat-15',
    slug: 'surplus-materials',
    name: 'Surplus Materials',
    primaryGroup: 'Industrial Surplus',
    shortDesc: 'Unused OEM spares, prime steel coils, bearings, industrial valves, and fasteners.',
    hsnChapter: '7208 / 8482',
    lotCount: 13,
    motif: 'surplus',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/industrial_bearings_valves_surplus_1796747359802.jpg',
    featuredSubcategories: ['Prime Coil Stock', 'OEM Bearings & Valves', 'Non-Moving MRO'],
  },
  {
    id: 'cat-16',
    slug: 'factory-equipment',
    name: 'Factory Equipment',
    primaryGroup: 'Factory Assets',
    shortDesc: 'Complete production lines, pallet racking, dust collectors, welding booths, and lab gear.',
    hsnChapter: '8479 / 7308',
    lotCount: 11,
    motif: 'plant',
    listingType: 'equipment',
    imageUrl: '/src/assets/images/factory_forklift_crane_1796367284991.jpg',
    featuredSubcategories: ['Production Lines', 'Warehouse Racking', 'Plant Utilities'],
  },
  {
    id: 'cat-17',
    slug: 'vehicles-equipment',
    name: 'Vehicles & Commercial Equipment',
    primaryGroup: 'Vehicles and Commercial Equipment',
    shortDesc: 'Tipper trucks, reach stackers, hydra cranes, excavators, and plant utility fleets.',
    hsnChapter: '8704 / 8429',
    lotCount: 7,
    motif: 'vehicles',
    listingType: 'equipment',
    imageUrl: '/src/assets/images/factory_forklift_crane_1796367284991.jpg',
    featuredSubcategories: ['Commercial Tippers', 'Hydra & Mobile Cranes', 'Earthmoving & Forklifts'],
  },
  {
    id: 'cat-18',
    slug: 'used-equipment',
    name: 'Used Equipment',
    primaryGroup: 'Used Equipment',
    shortDesc: 'Operational pre-owned workshop lathes, welding rectifiers, testing rigs, and chillers.',
    hsnChapter: '8459 / 8515',
    lotCount: 9,
    motif: 'machinery',
    listingType: 'equipment',
    imageUrl: '/src/assets/images/heavy_lathe_turning_workshop_1796747359948.jpg',
    featuredSubcategories: ['Pre-Owned Workshop Gear', 'Welding & Fabrication', 'QA Testing Instruments'],
  },
  {
    id: 'cat-19',
    slug: 'other-industrial',
    name: 'Other Industrial Products',
    primaryGroup: 'Other Industrial Products',
    shortDesc: 'Industrial chemicals, packaging drums, refractories, wooden pallets, and MRO lots.',
    hsnChapter: '3824 / 4415',
    lotCount: 6,
    motif: 'logistics',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/surplus_warehouse_racking_1796367283209.jpg',
    featuredSubcategories: ['Packaging & IBC Totes', 'Refractory & Foundry', 'Misc Plant Consumables'],
  },
  {
    id: 'cat-20',
    slug: 'industrial-scrap',
    name: 'Industrial Scrap',
    primaryGroup: 'Ferrous Scrap',
    shortDesc: 'Mixed factory scrap, plant dismantling metal, stamping arisings, and bulk scrap lots.',
    hsnChapter: '7204 / 7404',
    lotCount: 14,
    motif: 'ferrous',
    listingType: 'scrap',
    imageUrl: '/src/assets/images/scrap_metal_yard_aerial_1796746741263.jpg',
    featuredSubcategories: ['Mixed Factory Scrap', 'Plant Arisings', 'Annual Scrap Lots'],
  },
  {
    id: 'cat-21',
    slug: 'cnc-machines',
    name: 'CNC Machines',
    primaryGroup: 'Industrial Machinery',
    shortDesc: 'CNC turning centers, VMC machining centers, CNC boring mills, and grinding units.',
    hsnChapter: '8458.11',
    lotCount: 11,
    motif: 'machinery',
    listingType: 'machinery',
    imageUrl: '/src/assets/images/cnc_vmc_machining_center_1796747360684.jpg',
    featuredSubcategories: ['CNC Turning Centers', 'VMC Milling Centers', 'CNC Boring & Grinding'],
  },
  {
    id: 'cat-22',
    slug: 'lathe-machines',
    name: 'Lathe Machines',
    primaryGroup: 'Industrial Machinery',
    shortDesc: 'All-geared center lathes, heavy-duty roll turning lathes, turret and capstan lathes.',
    hsnChapter: '8458.99',
    lotCount: 9,
    motif: 'machinery',
    listingType: 'machinery',
    imageUrl: '/src/assets/images/heavy_lathe_turning_workshop_1796747359948.jpg',
    featuredSubcategories: ['All-Geared Center Lathes', 'Heavy-Duty Roll Lathes', 'Turret & Capstan Lathes'],
  },
  {
    id: 'cat-23',
    slug: 'motors-transformers',
    name: 'Motors and Transformers',
    primaryGroup: 'Electrical Equipment',
    shortDesc: 'HT/LT induction motors, oil-cooled power transformers, and dry-type distribution units.',
    hsnChapter: '8501 / 8504',
    lotCount: 10,
    motif: 'electrical',
    listingType: 'equipment',
    imageUrl: '/src/assets/images/motors_switchgear_panel_1796746741774.jpg',
    featuredSubcategories: ['HT/LT Induction Motors', 'Oil-Cooled Transformers', 'Dry-Type Distribution Units'],
  },
  {
    id: 'cat-24',
    slug: 'construction-equipment',
    name: 'Construction Equipment',
    primaryGroup: 'Vehicles and Commercial Equipment',
    shortDesc: 'Excavators, wheel loaders, transit mixers, batching plants, tower and hydra cranes.',
    hsnChapter: '8429 / 8430',
    lotCount: 8,
    motif: 'vehicles',
    listingType: 'equipment',
    imageUrl: '/src/assets/images/construction_heavy_machinery_1796746741442.jpg',
    featuredSubcategories: ['Excavators & Loaders', 'Tower & Hydra Cranes', 'Batching Plants & Rollers'],
  },
  {
    id: 'cat-25',
    slug: 'commercial-assets',
    name: 'Commercial Assets',
    primaryGroup: 'Factory Assets',
    shortDesc: 'Industrial sheds, warehouse facilities, commercial HVAC, DG sets, and office assets.',
    hsnChapter: '8479 / 9406',
    lotCount: 6,
    motif: 'property',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/hero_scrap_warehouse_operations_1796747358739.jpg',
    featuredSubcategories: ['Industrial Sheds & Warehouses', 'Commercial HVAC & DG Sets', 'Plant Infrastructure'],
  },
  {
    id: 'cat-26',
    slug: 'industrial-tools',
    name: 'Industrial Tools',
    primaryGroup: 'Industrial Machinery',
    shortDesc: 'Carbide cutting inserts, pneumatic torque wrenches, CNC tool holders, and precision gauges.',
    hsnChapter: '8207 / 8467',
    lotCount: 9,
    motif: 'machinery',
    listingType: 'equipment',
    imageUrl: '/src/assets/images/cat_industrial_tools_1797169922885.jpg',
    featuredSubcategories: ['CNC Carbide Tooling', 'Pneumatic & Hydraulic Wrenches', 'Precision Metrology'],
  },
  {
    id: 'cat-27',
    slug: 'raw-materials',
    name: 'Raw Materials',
    primaryGroup: 'Industrial Surplus',
    shortDesc: 'Virgin polymer granules, alloy steel billets, copper cathodes, aluminium ingots, and chemicals.',
    hsnChapter: '7207 / 3901',
    lotCount: 14,
    motif: 'surplus',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/cat_raw_materials_1797169923873.jpg',
    featuredSubcategories: ['Polymer Resin & Granules', 'Steel Billets & Coils', 'Base Metal Ingots'],
  },
  {
    id: 'cat-28',
    slug: 'packaging-materials',
    name: 'Packaging Materials',
    primaryGroup: 'Other Industrial Products',
    shortDesc: '5-ply export corrugated boxes, HDPE drums, FIBC jumbo bags, stretch film, and steel strapping.',
    hsnChapter: '4819 / 3923',
    lotCount: 8,
    motif: 'logistics',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/cat_packaging_materials_1797169923518.jpg',
    featuredSubcategories: ['FIBC Jumbo Bags & Drums', 'Export Corrugated Cartons', 'Pallet Stretch & Strapping'],
  },
  {
    id: 'cat-miscellaneous-products',
    slug: 'miscellaneous-products',
    name: 'Other Products / Miscellaneous Products',
    primaryGroup: 'Other Industrial Products',
    shortDesc: 'Custom industrial products, specialized tools, plant consumables, spare lots, and multi-industry stock.',
    hsnChapter: '9999',
    lotCount: 0,
    motif: 'logistics',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/surplus_warehouse_racking_1796367283209.jpg',
    featuredSubcategories: [
      'Custom Industrial Products',
      'Plant MRO & Consumables',
      'Specialized Spares & Lots',
      'Unclassified Equipment',
    ],
  },
];

export const MISCELLANEOUS_CATEGORY: Category =
  INDUSTRIAL_CATEGORIES[INDUSTRIAL_CATEGORIES.length - 1];

export const REQUIRED_SYSTEM_CATEGORIES: Category[] = [MISCELLANEOUS_CATEGORY];

export function mergeSystemCategories(existingCategories: Category[]): Category[] {
  const result = existingCategories.map((c) => ({ ...c }));
  const seenIds = new Set(result.map((c) => String(c.id || '').toLowerCase()));
  const seenSlugs = new Set(result.map((c) => String(c.slug || '').toLowerCase()));

  for (const sysCat of REQUIRED_SYSTEM_CATEGORIES) {
    const idKey = sysCat.id.toLowerCase();
    const slugKey = sysCat.slug.toLowerCase();
    if (!seenIds.has(idKey) && !seenSlugs.has(slugKey)) {
      result.push({
        ...sysCat,
        featuredSubcategories: [...(sysCat.featuredSubcategories || [])],
      });
      seenIds.add(idKey);
      seenSlugs.add(slugKey);
    }
  }
  return result;
}

export function resolveCategoryFromList(
  rawInput: string | undefined | null,
  categories: Category[] = INDUSTRIAL_CATEGORIES
): Category | undefined {
  const pool = mergeSystemCategories(categories.length > 0 ? categories : INDUSTRIAL_CATEGORIES);
  const raw = String(rawInput || '').trim();
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  const slugified = lower
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const exact = pool.find(
    (c) =>
      c.slug.toLowerCase() === lower ||
      c.id.toLowerCase() === lower ||
      c.name.toLowerCase() === lower ||
      c.slug.toLowerCase() === slugified
  );
  if (exact) return exact;

  if (
    lower.includes('miscellaneous') ||
    lower === 'misc' ||
    lower.startsWith('misc ') ||
    lower.includes('other products') ||
    lower.includes('other product')
  ) {
    return pool.find((c) => c.slug === 'miscellaneous-products' || c.id === 'cat-miscellaneous-products');
  }

  return pool.find(
    (c) => c.name.toLowerCase().includes(lower) || lower.includes(c.name.toLowerCase())
  );
}

export const OFFICIAL_AUCTION_SERVICES: OfficialAuctionService[] = [
  {
    id: 'srv-eauctions',
    code: 'GEA-01',
    title: 'E-Auctions (English Forward & Dutch)',
    subtitle: 'Transparent multi-round industrial bidding',
    description:
      'Audit-compliant forward e-auctions for industrial corporations, PSUs, and corporate houses with automated anti-sniping time extensions and instant H1 ranking.',
    features: [
      'Dynamic auto-extension windows',
      'Parcel-wise & composite lot controls',
      'Automated Sale Intimation Letters',
    ],
    ctaLabel: 'View Auction Schedule',
    targetRoute: '/auctions#schedules',
  },
  {
    id: 'srv-escm',
    code: 'GEA-02',
    title: 'E-SCM Solutions',
    subtitle: 'End-to-end supply chain & scrap disposal workflows',
    description:
      'Digitized industrial supply chain management covering contract rate discovery, dispatch gate-passes, weighment reconciliation, and compliance reporting.',
    features: [
      'Annual scrap rate-contract workflows',
      'Weighbridge & lifting schedule tracking',
      'Multi-plant MIS & realization dashboards',
    ],
    ctaLabel: 'Request E-SCM Demo',
    targetRoute: '/contact',
  },
  {
    id: 'srv-emarketplace',
    code: 'GEA-03',
    title: 'E-Marketplace (Direct Buy & Sell)',
    subtitle: '100% Free B2B classifieds for launch phase',
    description:
      'Open OLX-style industrial classifieds connecting verified scrap traders, factories, and machinery dealers with zero listing fees or commissions.',
    features: [
      'Free product & photo publishing',
      'Direct buyer-to-seller inquiries',
      'City, category & HSN discovery',
    ],
    ctaLabel: 'Browse Free Marketplace',
    targetRoute: '/marketplace',
  },
  {
    id: 'srv-fara',
    code: 'GEA-04',
    title: 'FA / RA / Rank Auctions',
    subtitle: 'Forward, Reverse & Dynamic Rank bidding engines',
    description:
      'Purpose-built Forward Auctions (FA) for asset disposal, Reverse Auctions (RA) for cost-competitive procurement, and Rank Auctions displaying real-time L1/H1 position.',
    features: [
      'Forward Auction (FA) price maximization',
      'Reverse Auction (RA) vendor price reduction',
      'Dynamic Rank visibility without exposing rival names',
    ],
    ctaLabel: 'Explore FA / RA Formats',
    targetRoute: '/auctions#formats',
  },
  {
    id: 'srv-eprocurement',
    code: 'GEA-05',
    title: 'E-Procurement',
    subtitle: 'Sealed technical + commercial e-Tendering',
    description:
      'Two-envelope sealed e-Tendering and reverse procurement events for raw materials, MRO spares, logistics contracts, and turnkey plant services.',
    features: [
      'Technical pre-qualification & BOQ sheets',
      'Vendor comparative L1 evaluation',
      'Audit-logged negotiation trails',
    ],
    ctaLabel: 'Contact Procurement Desk',
    targetRoute: '/contact',
  },
  {
    id: 'srv-scrap-machinery',
    code: 'GEA-06',
    title: 'Industrial Scrap, Machinery & Salvage Auctions',
    subtitle: 'Ferrous, non-ferrous, CNC & insurance salvage',
    description:
      'Specialized asset valuation, lotting, inspection coordination, and liquidation of plant scrap, operational CNC machinery, and insurance salvage stock.',
    features: [
      'Physical yard cataloguing & HSN mapping',
      'CPCB / SPCB recycler verification',
      'Nationwide foundry & dealer reach',
    ],
    ctaLabel: 'Inspect Catalogues',
    targetRoute: '/auctions#catalogues',
  },
  {
    id: 'srv-eproperty',
    code: 'GEA-07',
    title: 'E-Property & Bank Auctions',
    subtitle: 'SARFAESI, NCLT & MIDC/GIDC industrial real estate',
    description:
      'Compliant online e-auctions for banks, ARCs, and Insolvency Professionals covering industrial plots, factory sheds, commercial assets, and secured collateral.',
    features: [
      'Statutory notice & EMD escrow alignment',
      'Land + plant composite bidding parcels',
      'Verified KYC & bank-grade audit logs',
    ],
    ctaLabel: 'View Bank Auction Terms',
    targetRoute: '/auctions#emd-stc',
  },
];

export const INDUSTRIAL_HUB_CITIES = [
  { city: 'Mumbai', state: 'Maharashtra' },
  { city: 'Pune', state: 'Maharashtra' },
  { city: 'Ahmedabad', state: 'Gujarat' },
  { city: 'Chennai', state: 'Tamil Nadu' },
  { city: 'Bengaluru', state: 'Karnataka' },
  { city: 'Faridabad', state: 'Haryana' },
  { city: 'Ludhiana', state: 'Punjab' },
  { city: 'Howrah', state: 'West Bengal' },
];
