import type { Category, OfficialAuctionService, VisualMotif } from '../types/index.ts';

export const PRIMARY_CATEGORY_GROUPS = [
  'Industrial Machinery & Equipment',
  'Steel, Metals & Minerals',
  'Electrical & Electronics',
  'Automotive & Auto Components',
  'Chemicals & Paints',
  'Construction Materials',
  'Engineering Products',
  'Agriculture & Food Products',
  'Consumer Products',
  'Scrap & Surplus Materials',
  'IT & Technology',
  'Any Other Products',
] as const;

export type PrimaryCategoryGroup = (typeof PRIMARY_CATEGORY_GROUPS)[number];

export interface MainCategoryDefinition {
  name: PrimaryCategoryGroup;
  slug: string;
  shortDesc: string;
  hsnChapter: string;
  imageUrl: string;
  motif: VisualMotif;
  defaultCategorySlug: string;
}

export const MAIN_CATEGORY_DEFINITIONS: MainCategoryDefinition[] = [
  {
    name: 'Industrial Machinery & Equipment',
    slug: 'industrial-machinery-equipment',
    shortDesc: 'CNC machines, lathes, factory lines, compressors, cranes, and used equipment.',
    hsnChapter: '8458 / 8479',
    imageUrl: '/src/assets/images/asset_cnc_lathe_1796240690876.jpg',
    motif: 'machinery',
    defaultCategorySlug: 'machinery',
  },
  {
    name: 'Steel, Metals & Minerals',
    slug: 'steel-metals-minerals',
    shortDesc: 'Stainless steel, billets, coils, ingots, base metals, ores, and raw materials.',
    hsnChapter: '7207 / 7204',
    imageUrl: '/src/assets/images/scrap_stainless_steel_1796366787929.jpg',
    motif: 'stainless',
    defaultCategorySlug: 'steel-metals-minerals',
  },
  {
    name: 'Electrical & Electronics',
    slug: 'electrical-electronics',
    shortDesc: 'Transformers, HT/LT switchgear, motors, DG sets, cables, and industrial batteries.',
    hsnChapter: '8504 / 8501',
    imageUrl: '/src/assets/images/asset_power_transformer_1796240691109.jpg',
    motif: 'electrical',
    defaultCategorySlug: 'electrical-items',
  },
  {
    name: 'Automotive & Auto Components',
    slug: 'automotive-auto-components',
    shortDesc: 'OEM gears, brake systems, castings, spare parts, and commercial vehicles.',
    hsnChapter: '8704 / 8708',
    imageUrl: '/src/assets/images/cat_auto_components_1797665847806.jpg',
    motif: 'vehicles',
    defaultCategorySlug: 'auto-components',
  },
  {
    name: 'Chemicals & Paints',
    slug: 'chemicals-paints',
    shortDesc: 'Industrial chemicals, solvents, polymers, resins, adhesives, and coatings.',
    hsnChapter: '2800 / 3208',
    imageUrl: '/src/assets/images/cat_chemicals_paints_1797665845135.jpg',
    motif: 'surplus',
    defaultCategorySlug: 'chemicals-paints',
  },
  {
    name: 'Construction Materials',
    slug: 'construction-materials',
    shortDesc: 'TMT steel, cement, blocks, heavy construction machinery, and commercial assets.',
    hsnChapter: '2523 / 8429',
    imageUrl: '/src/assets/images/cat_construction_materials_1797665846149.jpg',
    motif: 'property',
    defaultCategorySlug: 'construction-materials',
  },
  {
    name: 'Engineering Products',
    slug: 'engineering-products',
    shortDesc: 'Precision tools, fasteners, valves, pumps, bearings, and machined components.',
    hsnChapter: '8207 / 8481',
    imageUrl: '/src/assets/images/cat_industrial_tools_1797169922885.jpg',
    motif: 'machinery',
    defaultCategorySlug: 'engineering-products',
  },
  {
    name: 'Agriculture & Food Products',
    slug: 'agriculture-food-products',
    shortDesc: 'Grains, pulses, spices, processed foods, edible oils, and agri commodities.',
    hsnChapter: '1001 / 2106',
    imageUrl: '/src/assets/images/cat_agriculture_food_1797665844558.jpg',
    motif: 'surplus',
    defaultCategorySlug: 'agriculture-food-products',
  },
  {
    name: 'Consumer Products',
    slug: 'consumer-products',
    shortDesc: 'Wholesale commercial goods, home essentials, textiles, and retail-ready stock.',
    hsnChapter: '9403 / 6302',
    imageUrl: '/src/assets/images/cat_consumer_products_1797665846356.jpg',
    motif: 'logistics',
    defaultCategorySlug: 'consumer-products',
  },
  {
    name: 'Scrap & Surplus Materials',
    slug: 'scrap-surplus-materials',
    shortDesc: 'Ferrous & non-ferrous scrap, e-waste, plastic, paper, and surplus MRO inventory.',
    hsnChapter: '7204 / 7404',
    imageUrl: '/src/assets/images/scrap_ferrous_hms_1796366787578.jpg',
    motif: 'ferrous',
    defaultCategorySlug: 'hms-scrap',
  },
  {
    name: 'IT & Technology',
    slug: 'it-technology',
    shortDesc: 'Enterprise servers, networking switches, workstations, storage, and hardware.',
    hsnChapter: '8471 / 8517',
    imageUrl: '/src/assets/images/cat_it_technology_1797665846117.jpg',
    motif: 'ewaste',
    defaultCategorySlug: 'it-technology',
  },
  {
    name: 'Any Other Products',
    slug: 'any-other-products',
    shortDesc: 'Packaging materials, custom products, specialized spares, and other categories.',
    hsnChapter: '9999',
    imageUrl: '/src/assets/images/surplus_warehouse_racking_1796367283209.jpg',
    motif: 'logistics',
    defaultCategorySlug: 'miscellaneous-products',
  },
];

const SLUG_TO_PRIMARY_GROUP: Record<string, PrimaryCategoryGroup> = {
  // 29 preserved core categories
  'ms-scrap': 'Scrap & Surplus Materials',
  'gi-scrap': 'Scrap & Surplus Materials',
  'hms-scrap': 'Scrap & Surplus Materials',
  copper: 'Scrap & Surplus Materials',
  aluminium: 'Scrap & Surplus Materials',
  'stainless-steel': 'Steel, Metals & Minerals',
  'cable-scrap': 'Scrap & Surplus Materials',
  'e-waste': 'Scrap & Surplus Materials',
  plastic: 'Scrap & Surplus Materials',
  paper: 'Scrap & Surplus Materials',
  battery: 'Electrical & Electronics',
  machinery: 'Industrial Machinery & Equipment',
  'industrial-equipment': 'Industrial Machinery & Equipment',
  'electrical-items': 'Electrical & Electronics',
  'surplus-materials': 'Scrap & Surplus Materials',
  'factory-equipment': 'Industrial Machinery & Equipment',
  'vehicles-equipment': 'Automotive & Auto Components',
  'used-equipment': 'Industrial Machinery & Equipment',
  'other-industrial': 'Any Other Products',
  'industrial-scrap': 'Scrap & Surplus Materials',
  'cnc-machines': 'Industrial Machinery & Equipment',
  'lathe-machines': 'Industrial Machinery & Equipment',
  'motors-transformers': 'Electrical & Electronics',
  'construction-equipment': 'Construction Materials',
  'commercial-assets': 'Construction Materials',
  'industrial-tools': 'Engineering Products',
  'raw-materials': 'Steel, Metals & Minerals',
  'packaging-materials': 'Any Other Products',
  'miscellaneous-products': 'Any Other Products',
  // 8 expanded sector categories
  'steel-metals-minerals': 'Steel, Metals & Minerals',
  'auto-components': 'Automotive & Auto Components',
  'chemicals-paints': 'Chemicals & Paints',
  'construction-materials': 'Construction Materials',
  'engineering-products': 'Engineering Products',
  'agriculture-food-products': 'Agriculture & Food Products',
  'consumer-products': 'Consumer Products',
  'it-technology': 'IT & Technology',
};

const LEGACY_PRIMARY_GROUP_MAP: Record<string, PrimaryCategoryGroup> = {
  'ferrous scrap': 'Scrap & Surplus Materials',
  'non-ferrous scrap': 'Scrap & Surplus Materials',
  'e-waste': 'Scrap & Surplus Materials',
  'plastic scrap': 'Scrap & Surplus Materials',
  'paper scrap': 'Scrap & Surplus Materials',
  'industrial surplus': 'Scrap & Surplus Materials',
  'industrial machinery': 'Industrial Machinery & Equipment',
  'factory assets': 'Industrial Machinery & Equipment',
  'used equipment': 'Industrial Machinery & Equipment',
  'electrical equipment': 'Electrical & Electronics',
  'vehicles and commercial equipment': 'Automotive & Auto Components',
  'other industrial products': 'Any Other Products',
};

/**
 * Normalizes both current and legacy Firestore `primaryGroup` strings onto
 * the 12 Director-approved main categories without mutating live records.
 */
export function normalizePrimaryCategoryGroup(
  rawGroup?: string | null,
  slug?: string | null
): PrimaryCategoryGroup {
  const cleanSlug = String(slug || '').trim().toLowerCase();
  if (cleanSlug && SLUG_TO_PRIMARY_GROUP[cleanSlug]) {
    return SLUG_TO_PRIMARY_GROUP[cleanSlug];
  }
  const cleanGroup = String(rawGroup || '').trim().toLowerCase();
  if (cleanGroup) {
    const exact = PRIMARY_CATEGORY_GROUPS.find((g) => g.toLowerCase() === cleanGroup);
    if (exact) return exact;
    if (LEGACY_PRIMARY_GROUP_MAP[cleanGroup]) {
      return LEGACY_PRIMARY_GROUP_MAP[cleanGroup];
    }
  }
  return 'Any Other Products';
}

export const INDUSTRIAL_CATEGORIES: Category[] = [
  {
    id: 'cat-1',
    slug: 'ms-scrap',
    name: 'MS Scrap',
    primaryGroup: 'Scrap & Surplus Materials',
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
    primaryGroup: 'Scrap & Surplus Materials',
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
    primaryGroup: 'Scrap & Surplus Materials',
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
    primaryGroup: 'Scrap & Surplus Materials',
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
    primaryGroup: 'Scrap & Surplus Materials',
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
    primaryGroup: 'Steel, Metals & Minerals',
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
    primaryGroup: 'Scrap & Surplus Materials',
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
    primaryGroup: 'Scrap & Surplus Materials',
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
    primaryGroup: 'Scrap & Surplus Materials',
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
    primaryGroup: 'Scrap & Surplus Materials',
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
    primaryGroup: 'Electrical & Electronics',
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
    primaryGroup: 'Industrial Machinery & Equipment',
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
    primaryGroup: 'Industrial Machinery & Equipment',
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
    primaryGroup: 'Electrical & Electronics',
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
    primaryGroup: 'Scrap & Surplus Materials',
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
    primaryGroup: 'Industrial Machinery & Equipment',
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
    primaryGroup: 'Automotive & Auto Components',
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
    primaryGroup: 'Industrial Machinery & Equipment',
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
    primaryGroup: 'Any Other Products',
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
    primaryGroup: 'Scrap & Surplus Materials',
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
    primaryGroup: 'Industrial Machinery & Equipment',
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
    primaryGroup: 'Industrial Machinery & Equipment',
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
    primaryGroup: 'Electrical & Electronics',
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
    primaryGroup: 'Construction Materials',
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
    primaryGroup: 'Construction Materials',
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
    primaryGroup: 'Engineering Products',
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
    primaryGroup: 'Steel, Metals & Minerals',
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
    primaryGroup: 'Any Other Products',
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
    primaryGroup: 'Any Other Products',
    shortDesc: 'Custom industrial or commercial products, specialized tools, spares, and any other subcategories.',
    hsnChapter: '9999',
    lotCount: 0,
    motif: 'logistics',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/surplus_warehouse_racking_1796367283209.jpg',
    featuredSubcategories: [
      'Custom Products & Subcategories',
      'Plant MRO & Consumables',
      'Specialized Spares & Lots',
      'Unclassified Equipment',
    ],
  },
];

export const PRESERVED_CORE_CATEGORY_IDS: readonly string[] = INDUSTRIAL_CATEGORIES.map((c) => c.id);

export const ADDITIONAL_SECTOR_CATEGORIES: Category[] = [
  {
    id: 'cat-steel-metals-minerals',
    slug: 'steel-metals-minerals',
    name: 'Steel, Metals & Minerals',
    primaryGroup: 'Steel, Metals & Minerals',
    shortDesc: 'HR/CR steel coils, structural plates, non-ferrous ingots, ferro-alloys, ores, and industrial minerals.',
    hsnChapter: '7208 / 2601',
    lotCount: 0,
    motif: 'stainless',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/scrap_stainless_steel_1796366787929.jpg',
    featuredSubcategories: ['HR/CR Coils & Sheets', 'Non-Ferrous Ingots', 'Industrial Minerals & Alloys'],
  },
  {
    id: 'cat-auto-components',
    slug: 'auto-components',
    name: 'Auto Components & Parts',
    primaryGroup: 'Automotive & Auto Components',
    shortDesc: 'Precision-machined gears, brake rotors, engine castings, fasteners, axles, and OEM auto spares.',
    hsnChapter: '8708',
    lotCount: 0,
    motif: 'vehicles',
    listingType: 'equipment',
    imageUrl: '/src/assets/images/cat_auto_components_1797665847806.jpg',
    featuredSubcategories: ['Transmission & Gears', 'Braking & Suspension', 'OEM Castings & Spares'],
  },
  {
    id: 'cat-chemicals-paints',
    slug: 'chemicals-paints',
    name: 'Chemicals & Paints',
    primaryGroup: 'Chemicals & Paints',
    shortDesc: 'Specialty chemicals, industrial solvents, epoxy coatings, paints, resins, pigments, and adhesives.',
    hsnChapter: '2800 / 3208',
    lotCount: 0,
    motif: 'surplus',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/cat_chemicals_paints_1797665845135.jpg',
    featuredSubcategories: ['Industrial Chemicals', 'Paints & Protective Coatings', 'Resins, Polymers & Adhesives'],
  },
  {
    id: 'cat-construction-materials',
    slug: 'construction-materials',
    name: 'Construction & Building Materials',
    primaryGroup: 'Construction Materials',
    shortDesc: 'TMT steel rebar, Portland cement, concrete blocks, tiles, structural pipes, and roofing sheets.',
    hsnChapter: '2523 / 7214',
    lotCount: 0,
    motif: 'property',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/cat_construction_materials_1797665846149.jpg',
    featuredSubcategories: ['TMT Rebar & Structural Steel', 'Cement & Aggregates', 'Blocks, Tiles & Roofing'],
  },
  {
    id: 'cat-engineering-products',
    slug: 'engineering-products',
    name: 'Engineering & Precision Products',
    primaryGroup: 'Engineering Products',
    shortDesc: 'Industrial valves, pumps, hydraulic fittings, bearings, gearboxes, fasteners, and custom fabrications.',
    hsnChapter: '8481 / 8482',
    lotCount: 0,
    motif: 'machinery',
    listingType: 'equipment',
    imageUrl: '/src/assets/images/industrial_bearings_valves_surplus_1796747359802.jpg',
    featuredSubcategories: ['Valves & Industrial Pumps', 'Bearings & Gearboxes', 'Fasteners & Precision Parts'],
  },
  {
    id: 'cat-agriculture-food',
    slug: 'agriculture-food-products',
    name: 'Agriculture & Food Products',
    primaryGroup: 'Agriculture & Food Products',
    shortDesc: 'Grains, rice, wheat, pulses, spices, edible oils, processed food ingredients, and agri inputs.',
    hsnChapter: '1001 / 2106',
    lotCount: 0,
    motif: 'surplus',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/cat_agriculture_food_1797665844558.jpg',
    featuredSubcategories: ['Grains, Rice & Pulses', 'Spices & Edible Oils', 'Processed Food & Agri Inputs'],
  },
  {
    id: 'cat-consumer-products',
    slug: 'consumer-products',
    name: 'Consumer Products',
    primaryGroup: 'Consumer Products',
    shortDesc: 'Bulk wholesale consumer goods, home & office essentials, appliances, textiles, and retail stock.',
    hsnChapter: '9403 / 6302',
    lotCount: 0,
    motif: 'logistics',
    listingType: 'surplus',
    imageUrl: '/src/assets/images/cat_consumer_products_1797665846356.jpg',
    featuredSubcategories: ['Wholesale FMCG & Essentials', 'Textiles & Apparel Lots', 'Home & Office Goods'],
  },
  {
    id: 'cat-it-technology',
    slug: 'it-technology',
    name: 'IT & Technology',
    primaryGroup: 'IT & Technology',
    shortDesc: 'Enterprise rack servers, network switches, laptops, workstations, CCTV, storage, and peripherals.',
    hsnChapter: '8471 / 8517',
    lotCount: 0,
    motif: 'ewaste',
    listingType: 'equipment',
    imageUrl: '/src/assets/images/cat_it_technology_1797665846117.jpg',
    featuredSubcategories: ['Servers & Storage Systems', 'Networking & Telecom', 'Workstations & Peripherals'],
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

/**
 * Merges the 29 preserved system categories (or Firestore category records) with
 * the 8 expanded sector categories and normalizes every category's `primaryGroup`
 * onto the 12 Director-approved main categories without modifying live Firestore.
 */
export function mergeMarketplaceCategories(
  existingCategories: Category[] = INDUSTRIAL_CATEGORIES
): Category[] {
  const base = existingCategories.length > 0 ? existingCategories : INDUSTRIAL_CATEGORIES;
  const mergedCore = mergeSystemCategories(base).map((c) => ({
    ...c,
    primaryGroup: normalizePrimaryCategoryGroup(c.primaryGroup, c.slug),
  }));
  const seenIds = new Set(mergedCore.map((c) => String(c.id || '').toLowerCase()));
  const seenSlugs = new Set(mergedCore.map((c) => String(c.slug || '').toLowerCase()));

  for (const extra of ADDITIONAL_SECTOR_CATEGORIES) {
    const idKey = extra.id.toLowerCase();
    const slugKey = extra.slug.toLowerCase();
    if (!seenIds.has(idKey) && !seenSlugs.has(slugKey)) {
      mergedCore.push({
        ...extra,
        primaryGroup: normalizePrimaryCategoryGroup(extra.primaryGroup, extra.slug),
        featuredSubcategories: [...(extra.featuredSubcategories || [])],
      });
      seenIds.add(idKey);
      seenSlugs.add(slugKey);
    }
  }
  return mergedCore;
}

export const ALL_MARKETPLACE_CATEGORIES: Category[] = mergeMarketplaceCategories(
  INDUSTRIAL_CATEGORIES
);

export function resolveCategoryFromList(
  rawInput: string | undefined | null,
  categories: Category[] = ALL_MARKETPLACE_CATEGORIES
): Category | undefined {
  const pool = mergeMarketplaceCategories(
    categories.length > 0 ? categories : ALL_MARKETPLACE_CATEGORIES
  );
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
    lower.includes('other product') ||
    lower === 'any other' ||
    lower.includes('any other product')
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
