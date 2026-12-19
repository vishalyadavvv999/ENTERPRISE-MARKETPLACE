import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileText,
  Globe,
  ImagePlus,
  MapPin,
  Package,
  Plus,
  Save,
  Send,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import {
  INDUSTRIAL_HUB_CITIES,
  PRIMARY_CATEGORY_GROUPS,
  normalizePrimaryCategoryGroup,
} from '../../data/categories';
import { uploadService } from '../../services/uploadService';
import { openOrDownloadMedia } from '../../services/mediaResolver';
import { ResolvedImg } from '../common/ResolvedImg';
import {
  AttachmentFile,
  ListingCondition,
  MarketplaceListing,
  SpecificationItem,
} from '../../types';
import { formatMoney } from '../../utils/formatters';
import { isStaffRole } from '../../utils/rbac';
import {
  CURRENCY_META,
  FREE_LAUNCH_DURATION_LABEL,
  getSpecTemplatesForCategory,
  INCOTERMS_OPTIONS,
  TRADE_COUNTRIES,
  TRADE_CURRENCIES,
} from '../../utils/tradeUtils';

export interface ListingWizardPrefill {
  title?: string;
  categorySlug?: string;
  quantity?: number;
  unit?: string;
  city?: string;
  state?: string;
  description?: string;
  price?: number;
}

interface ProductPostingWizardProps {
  editingListing?: MarketplaceListing | null;
  prefill?: ListingWizardPrefill | null;
  onCancel?: () => void;
  onSaved: (listing: MarketplaceListing, targetStatus: 'active' | 'draft') => void;
}

const COUNTRIES = Array.from(
  new Set([
    ...TRADE_COUNTRIES.map((c) => c.name),
    'China',
    'Vietnam',
    'Indonesia',
    'South Africa',
    'Kenya',
    'Brazil',
    'Other',
  ])
);

const COMMON_UNITS = ['Unit', 'MT', 'Kg', 'Ton', 'Set', 'Piece', 'Lot', 'Box', 'Meter', 'Litre'];

export const ProductPostingWizard: React.FC<ProductPostingWizardProps> = ({
  editingListing,
  prefill,
  onCancel,
  onSaved,
}) => {
  const { user } = useAuth();
  const { categories, createListing, updateListing } = useMarketplace();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Basic Info & Photos
  const [title, setTitle] = useState('');
  const [categorySlug, setCategorySlug] = useState(categories[0]?.slug || 'machinery');
  const [subcategory, setSubcategory] = useState('');
  const [materialType, setMaterialType] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [supplierType, setSupplierType] = useState('Manufacturer');
  const [condition, setCondition] = useState<ListingCondition>('Used Operational');
  const [images, setImages] = useState<string[]>([]);
  const [documents, setDocuments] = useState<AttachmentFile[]>([]);

  // Step 2: Price, Qty, Location, International Trade & Specs
  const [price, setPrice] = useState('');
  const [priceOnRequest, setPriceOnRequest] = useState(false);
  const [currency, setCurrency] = useState('INR');
  const [priceUnit, setPriceUnit] = useState('Total Lot');
  const [negotiable, setNegotiable] = useState(true);
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('Unit');
  const [moq, setMoq] = useState('1');
  const [sku, setSku] = useState('');
  const [country, setCountry] = useState(user?.country || 'India');
  const [countryOfOrigin, setCountryOfOrigin] = useState(user?.country || 'India');
  const [city, setCity] = useState(user?.city || 'Pune');
  const [state, setState] = useState(user?.state || 'Maharashtra');
  const [location, setLocation] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [hsCode, setHsCode] = useState('');
  const [tradeTerms, setTradeTerms] =
    useState<NonNullable<MarketplaceListing['tradeTerms']>>('Local');
  const [deliveryLeadTime, setDeliveryLeadTime] = useState('7-14 Days');
  const [gstApplicable, setGstApplicable] = useState(true);
  const [description, setDescription] = useState('');
  const [specs, setSpecs] = useState<SpecificationItem[]>([
    { label: 'Make / Brand', value: '' },
    { label: 'Grade / Model', value: '' },
  ]);
  const [showPhonePublicly, setShowPhonePublicly] = useState(user?.showPhonePublicly !== false);
  const [showEmailPublicly, setShowEmailPublicly] = useState(user?.showEmailPublicly !== false);
  const [allowWhatsappContact, setAllowWhatsappContact] = useState(
    user?.allowWhatsappContact !== false
  );
  const [intlSectionOpen, setIntlSectionOpen] = useState(Boolean(user?.isExporter));

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [draggingPhoto, setDraggingPhoto] = useState(false);
  const [draggingDoc, setDraggingDoc] = useState(false);
  const [submittingMode, setSubmittingMode] = useState<'active' | 'draft' | null>(null);
  const [error, setError] = useState('');
  const initSignatureRef = useRef<string | null>(null);

  useEffect(() => {
    const signature = editingListing
      ? `edit:${editingListing.id}:${editingListing.updatedAt || ''}`
      : `new:${prefill?.title || ''}:${prefill?.categorySlug || ''}:${prefill?.price || ''}:${prefill?.quantity || ''}:${prefill?.unit || ''}:${prefill?.city || ''}:${prefill?.state || ''}:${prefill?.description || ''}`;
    if (initSignatureRef.current === signature) {
      return;
    }
    initSignatureRef.current = signature;

    setError('');
    setStep(1);
    if (editingListing) {
      setTitle(editingListing.title);
      setCategorySlug(editingListing.categorySlug);
      setSubcategory(editingListing.subcategory || '');
      setMaterialType(editingListing.materialType || '');
      setManufacturer(editingListing.manufacturer || '');
      setSupplierType(editingListing.supplierType || 'Manufacturer');
      setCondition(editingListing.condition);
      setImages(editingListing.images || []);
      setDocuments(editingListing.documents || []);
      setPrice(editingListing.price > 0 ? String(editingListing.price) : '');
      setPriceOnRequest(editingListing.price === 0);
      setCurrency(editingListing.currency || 'INR');
      setPriceUnit(editingListing.priceUnit || 'Total Lot');
      setNegotiable(editingListing.negotiable !== false);
      setQuantity(String(editingListing.quantity ?? 1));
      setUnit(editingListing.unit || 'Unit');
      setMoq(String(editingListing.moq ?? 1));
      setSku(editingListing.sku || '');
      setCountry(editingListing.country || user?.country || 'India');
      setCountryOfOrigin(editingListing.countryOfOrigin || editingListing.country || 'India');
      setCity(editingListing.city || user?.city || 'Pune');
      setState(editingListing.state || user?.state || 'Maharashtra');
      setLocation(editingListing.location || '');
      setHsnCode(editingListing.hsnCode || '');
      setHsCode(editingListing.hsCode || editingListing.hsnCode || '');
      setTradeTerms(editingListing.tradeTerms || 'Local');
      setDeliveryLeadTime(editingListing.deliveryLeadTime || '7-14 Days');
      setGstApplicable(editingListing.gstApplicable !== false);
      setDescription(editingListing.description || '');
      setSpecs(
        editingListing.specifications && editingListing.specifications.length > 0
          ? editingListing.specifications
          : [{ label: 'Make / Brand', value: '' }]
      );
      setShowPhonePublicly(editingListing.showPhonePublicly !== false);
      setShowEmailPublicly(editingListing.showEmailPublicly !== false);
      setAllowWhatsappContact(editingListing.allowWhatsappContact !== false);
      setIntlSectionOpen(
        Boolean(
          (editingListing.tradeTerms && editingListing.tradeTerms !== 'Local') ||
            (editingListing.currency && editingListing.currency !== 'INR') ||
            (editingListing.country && editingListing.country !== 'India') ||
            editingListing.hsnCode ||
            editingListing.hsCode
        )
      );
    } else {
      setTitle(prefill?.title || '');
      setCategorySlug(prefill?.categorySlug || categories[0]?.slug || 'machinery');
      setSubcategory('');
      setMaterialType('');
      setManufacturer('');
      setSupplierType(user?.isExporter ? 'Exporter' : 'Manufacturer');
      setCondition('Used Operational');
      setImages([]);
      setDocuments([]);
      setPrice(prefill?.price ? String(prefill.price) : '');
      setPriceOnRequest(false);
      setCurrency('INR');
      setPriceUnit('Total Lot');
      setNegotiable(true);
      setQuantity(prefill?.quantity ? String(prefill.quantity) : '1');
      setUnit(prefill?.unit || 'Unit');
      setMoq('1');
      setSku('');
      setCountry(user?.country || 'India');
      setCountryOfOrigin(user?.country || 'India');
      setCity(prefill?.city || user?.city || 'Pune');
      setState(prefill?.state || user?.state || 'Maharashtra');
      setLocation('');
      setHsnCode('');
      setHsCode('');
      setTradeTerms(user?.isExporter ? 'FOB' : 'Local');
      setDeliveryLeadTime('7-14 Days');
      setGstApplicable(true);
      setDescription(prefill?.description || '');
      setSpecs([
        { label: 'Make / Brand', value: '' },
        { label: 'Grade / Model', value: '' },
      ]);
      setShowPhonePublicly(user?.showPhonePublicly !== false);
      setShowEmailPublicly(user?.showEmailPublicly !== false);
      setAllowWhatsappContact(user?.allowWhatsappContact !== false);
      setIntlSectionOpen(
        Boolean(user?.isExporter || (user?.country && user.country !== 'India'))
      );
    }
  }, [editingListing, prefill, user, categories]);

  const selectedCategory = categories.find((c) => c.slug === categorySlug);
  const suggestedSpecTemplates = getSpecTemplatesForCategory(categorySlug);
  const activeIncoterm = INCOTERMS_OPTIONS.find((opt) => opt.code === tradeTerms);

  const uploadPhotoFiles = async (files: File[]) => {
    if (files.length === 0 || images.length >= 6) return;
    setError('');
    setUploadingPhoto(true);
    try {
      const urls: string[] = [];
      for (const file of files.slice(0, 6 - images.length)) {
        const url = await uploadService.uploadImage(file, {
          visibility: 'public',
          purpose: 'listing_public',
        });
        urls.push(url);
      }
      setImages((prev) => [...prev, ...urls].slice(0, 6));
    } catch (err) {
      setError((err as { message?: string }).message || 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await uploadPhotoFiles(files);
    e.target.value = '';
  };

  const uploadDocFiles = async (files: File[]) => {
    if (files.length === 0 || documents.length >= 6) return;
    setError('');
    setUploadingDoc(true);
    try {
      const uploaded: AttachmentFile[] = [];
      for (const file of files.slice(0, 6 - documents.length)) {
        const doc = await uploadService.uploadAttachment(file, {
          visibility: 'public',
          purpose: 'listing_doc_public',
        });
        uploaded.push(doc);
      }
      setDocuments((prev) => [...prev, ...uploaded].slice(0, 6));
    } catch (err) {
      setError((err as { message?: string }).message || 'Document upload failed.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await uploadDocFiles(files);
    e.target.value = '';
  };

  const setCoverPhoto = (idx: number) => {
    if (idx <= 0) return;
    setImages((prev) => {
      if (idx >= prev.length) return prev;
      const next = [...prev];
      const [chosen] = next.splice(idx, 1);
      return [chosen, ...next];
    });
  };

  const applySpecTemplate = (fields: string[]) => {
    setSpecs((prev) => {
      const existing = new Set(prev.map((s) => s.label.trim().toLowerCase()));
      const cleaned = prev.filter((s) => s.label.trim() || s.value.trim());
      const additions = fields
        .filter((label) => !existing.has(label.trim().toLowerCase()))
        .map((label) => ({ label, value: '' }));
      return [...cleaned, ...additions].slice(0, 25);
    });
  };

  const handleCityChange = (nextCity: string) => {
    setCity(nextCity);
    const matched = INDUSTRIAL_HUB_CITIES.find(
      (hub) => hub.city.toLowerCase() === nextCity.trim().toLowerCase()
    );
    if (matched) {
      setState(matched.state);
      if (!country) setCountry('India');
    }
  };

  const goNext = () => {
    setError('');
    if (step === 1) {
      if (!title.trim() || title.trim().length < 5) {
        setError('Please enter a clear product name (at least 5 characters).');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      const numericPrice = Number(price || 0);
      if (!priceOnRequest && (!Number.isFinite(numericPrice) || numericPrice <= 0)) {
        setError('Please enter a valid price, or enable "Price on Request".');
        return;
      }
      if (!city.trim() || !state.trim()) {
        setError('Please provide city and state / region.');
        return;
      }
      if (!description.trim() || description.trim().length < 10) {
        setError('Please add a brief description (at least 10 characters).');
        return;
      }
      setStep(3);
    }
  };

  const handleSave = async (targetStatus: 'active' | 'draft') => {
    setError('');
    const numericPrice = priceOnRequest ? 0 : Number(price || 0);
    const numericQty = Math.max(0, Number(quantity || 0));
    const numericMoq = Math.max(1, Number(moq || 1));

    if (!title.trim() || title.trim().length < 5) {
      setError('Product title must be at least 5 characters.');
      setStep(1);
      return;
    }
    if (targetStatus === 'active') {
      if (!priceOnRequest && (!Number.isFinite(numericPrice) || numericPrice <= 0)) {
        setError('Enter a positive asking price, or check "Price on Request" to publish.');
        setStep(2);
        return;
      }
      if (!description.trim() || description.trim().length < 10) {
        setError('Product description must be at least 10 characters to publish.');
        setStep(2);
        return;
      }
    }

    setSubmittingMode(targetStatus);
    try {
      const cleanSpecs = specs.filter((s) => s.label.trim() && s.value.trim());
      const payload = {
        title: title.trim(),
        categorySlug,
        subcategory: subcategory.trim() || undefined,
        materialType: materialType.trim() || undefined,
        manufacturer: manufacturer.trim() || undefined,
        supplierType: supplierType.trim() || undefined,
        condition,
        price: priceOnRequest ? 0 : Math.round(Math.max(0, numericPrice)),
        currency,
        priceUnit,
        negotiable,
        quantity: numericQty,
        unit: unit.trim() || 'Unit',
        moq: numericMoq,
        sku: sku.trim().toUpperCase() || undefined,
        country: country.trim() || 'India',
        countryOfOrigin: countryOfOrigin.trim() || country.trim() || 'India',
        city: city.trim(),
        state: state.trim(),
        location: location.trim() || `${city.trim()}, ${state.trim()}`,
        hsnCode: hsnCode.trim() || hsCode.trim() || undefined,
        hsCode: hsCode.trim() || hsnCode.trim() || undefined,
        tradeTerms,
        deliveryLeadTime: deliveryLeadTime.trim() || undefined,
        gstNumber: user?.gstin || undefined,
        gstApplicable,
        showPhonePublicly,
        showEmailPublicly,
        allowWhatsappContact,
        description: description.trim() || `${title.trim()} — industrial product listing`,
        specifications: cleanSpecs,
        images,
        documents,
        status: targetStatus,
      };

      const saved = editingListing
        ? await updateListing(editingListing.id, payload)
        : await createListing(payload);
      onSaved(saved, targetStatus);
    } catch (err) {
      setError((err as { message?: string }).message || 'Unable to save product listing.');
    } finally {
      setSubmittingMode(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 3-Step Indicator */}
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2">
        {[
          { num: 1 as const, short: '1. Product', label: '1. Product & Photos' },
          { num: 2 as const, short: '2. Price & Specs', label: '2. Price, Trade & Specs' },
          { num: 3 as const, short: '3. Preview', label: '3. Preview & Publish' },
        ].map((item) => {
          const active = step === item.num;
          const completed = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              aria-current={active ? 'step' : undefined}
              onClick={() => {
                if (item.num < step) setStep(item.num);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-semibold transition-colors sm:gap-2 sm:px-3 sm:text-xs ${
                active
                  ? 'bg-[#0F233C] text-white'
                  : completed
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'text-[#64748B]'
              }`}
            >
              {completed ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
              <span className="sm:hidden">{item.short}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {error}
        </div>
      )}

      {/* STEP 1: Name, Category, Photos */}
      {step === 1 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#0F233C]">
                Product / Material Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Haas VF-2 Vertical Machining Center or HMS 1&2 Steel Scrap (50 MT)"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">
                Write a plain, searchable title — include brand or grade, model or size, and lot quantity if helpful.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">Category *</label>
              <select
                value={categorySlug}
                onChange={(e) => {
                  setCategorySlug(e.target.value);
                  setSubcategory('');
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              >
                {PRIMARY_CATEGORY_GROUPS.map((group) => {
                  const groupCats = categories.filter(
                    (c) => normalizePrimaryCategoryGroup(c.primaryGroup, c.slug) === group
                  );
                  if (groupCats.length === 0) return null;
                  return (
                    <optgroup key={group} label={group}>
                      {groupCats.map((c) => (
                        <option key={c.id} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
              <p className="mt-1 text-[11px] text-[#64748B]">
                Can&apos;t find your exact product? Choose &ldquo;Other Products / Miscellaneous Products&rdquo; under Any Other Products and enter any custom product name, subcategory, and specs.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">
                Custom Subcategory / Product Type
              </label>
              <input
                list="wizard-subcategories"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                placeholder={
                  categorySlug === 'miscellaneous-products'
                    ? 'Enter any custom product type or subcategory...'
                    : 'Select or type custom subcategory...'
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              />
              <datalist id="wizard-subcategories">
                {(selectedCategory?.featuredSubcategories || []).map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            {categorySlug === 'miscellaneous-products' && (
              <div className="sm:col-span-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-[11px] text-[#0F233C]">
                <strong>Any Other Products — Other Products / Miscellaneous Products:</strong> Enter your custom product name and custom subcategory above, upload product photographs and optional PDF catalogues below, and add any custom technical specifications in Step 2 (HSN/HS Code is optional).
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">Condition *</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as ListingCondition)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              >
                <option value="New / Unused">New / Unused</option>
                <option value="Used Operational">Used Operational</option>
                <option value="Refurbished">Refurbished</option>
                <option value="Industrial Scrap / Arising">Industrial Scrap / Arising</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">
                Material Type / Grade (Optional)
              </label>
              <input
                type="text"
                value={materialType}
                onChange={(e) => setMaterialType(e.target.value)}
                placeholder="e.g., SS 316L, Copper 99.9%, Mild Steel"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">
                Manufacturer / Make (Optional)
              </label>
              <input
                type="text"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                placeholder="e.g., Mazak, Haas, Siemens, Bharat Forge"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">
                Supplier Type
              </label>
              <select
                value={supplierType}
                onChange={(e) => setSupplierType(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              >
                <option value="Manufacturer">Manufacturer</option>
                <option value="Trader">Trader</option>
                <option value="Exporter">Exporter</option>
                <option value="Recycler">Recycler</option>
                <option value="Distributor">Distributor</option>
              </select>
            </div>
          </div>

          {/* Multi-photo & Datasheet Upload (Drag & Drop Supported) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDraggingPhoto(true);
              }}
              onDragLeave={() => setDraggingPhoto(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDraggingPhoto(false);
                if (uploadingPhoto || images.length >= 6) return;
                const dropped = Array.from(e.dataTransfer.files || []).filter((f) =>
                  f.type.startsWith('image/')
                );
                void uploadPhotoFiles(dropped);
              }}
              className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
                draggingPhoto
                  ? 'border-[#1E4FD6] bg-[#EFF6FF]/60'
                  : 'border-[#CBD5E1] bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#0F233C]">
                    Product Photos ({images.length}/6)
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Drag &amp; drop or choose JPEG, PNG, WebP (auto-optimized)
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F233C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E4FD6]">
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>{uploadingPhoto ? 'Uploading...' : 'Add Photos'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={uploadingPhoto || images.length >= 6}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
              {images.length > 0 ? (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {images.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative aspect-square overflow-hidden rounded-lg border border-[#E2E8F0] bg-white"
                    >
                      <ResolvedImg
                        src={url}
                        alt={`Product photo ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {idx === 0 ? (
                        <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded bg-[#0F233C]/90 px-1.5 py-0.5 text-[10px] font-semibold text-[#F3E1B8]">
                          <Star className="h-2.5 w-2.5 fill-current" />
                          Cover
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setCoverPhoto(idx)}
                          className="absolute bottom-1 left-1 rounded bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F233C] shadow-xs hover:bg-[#1E4FD6] hover:text-white"
                        >
                          Set Cover
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove product photo ${idx + 1}`}
                        onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute right-1 top-1 rounded bg-[#0F233C]/85 p-1 text-white hover:bg-red-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[#64748B]">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>First photo appears as your main cover image in search results.</span>
                </p>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDraggingDoc(true);
              }}
              onDragLeave={() => setDraggingDoc(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDraggingDoc(false);
                if (uploadingDoc || documents.length >= 6) return;
                void uploadDocFiles(Array.from(e.dataTransfer.files || []));
              }}
              className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
                draggingDoc
                  ? 'border-[#1E4FD6] bg-[#EFF6FF]/60'
                  : 'border-[#CBD5E1] bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#0F233C]">
                    Catalogues &amp; Datasheets ({documents.length}/6)
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Drop PDF, DOCX (500 KB max), or Image · Optional
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6]">
                  <FileText className="h-3.5 w-3.5 text-[#1E4FD6]" />
                  <span>{uploadingDoc ? 'Uploading...' : 'Attach Docs'}</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,image/jpeg,image/png,image/webp"
                    multiple
                    disabled={uploadingDoc || documents.length >= 6}
                    onChange={handleDocUpload}
                    className="hidden"
                  />
                </label>
              </div>
              {documents.length > 0 ? (
                <ul className="mt-3 space-y-1.5">
                  {documents.map((docItem, idx) => (
                    <li
                      key={`${docItem.url}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          openOrDownloadMedia(docItem.url, docItem.name).catch((err) => {
                            setError(err instanceof Error ? err.message : 'Unable to open document.');
                          });
                        }}
                        className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium text-[#1E4FD6] hover:underline"
                      >
                        <span className="truncate">{docItem.name}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove document ${docItem.name}`}
                        onClick={() => setDocuments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[#64748B] hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[11px] text-[#64748B]">
                  Attach test reports, calibration certificates, or product catalogues.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Price, Qty, MOQ, Location, International Trade & Specifications */}
      {step === 2 && (
        <div className="space-y-5 text-xs">
          {/* Group 1: Pricing & Stock */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5">
              <div>
                <h3 className="font-display text-sm font-bold text-[#0F233C]">
                  Pricing &amp; Available Stock
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Enter a guide price or let buyers request a quote directly.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 font-semibold text-[#0F233C]">
                <input
                  type="checkbox"
                  checked={priceOnRequest}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setPriceOnRequest(checked);
                    if (checked) setPrice('');
                  }}
                />
                <span>Price on Request</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block font-semibold text-[#0F233C]">Currency *</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-semibold"
                >
                  {TRADE_CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {CURRENCY_META[c].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">
                  Asking Price ({currency}) {priceOnRequest ? '(Optional)' : '*'}
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={priceOnRequest}
                  value={priceOnRequest ? '' : price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder={priceOnRequest ? 'Buyers will ask for quote' : 'e.g., 450000'}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">Price Basis</label>
                <select
                  value={priceUnit}
                  onChange={(e) => setPriceUnit(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                >
                  <option value="Total Lot">Total Lot</option>
                  <option value="Total Machine">Total Machine</option>
                  <option value="Per MT">Per MT</option>
                  <option value="Per Kg">Per Kg</option>
                  <option value="Per Unit">Per Unit</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#0F233C]">Available Quantity *</label>
                <input
                  type="number"
                  min={0}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">Unit *</label>
                <input
                  list="wizard-units"
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Unit / MT / Kg / Set"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
                <datalist id="wizard-units">
                  {COMMON_UNITS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">
                  Minimum Order Qty (MOQ)
                </label>
                <input
                  type="number"
                  min={1}
                  value={moq}
                  onChange={(e) => setMoq(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-5 pt-1">
              <label className="flex items-center gap-2 font-medium text-[#0F233C]">
                <input
                  type="checkbox"
                  checked={negotiable}
                  onChange={(e) => setNegotiable(e.target.checked)}
                />
                <span>Negotiable Price</span>
              </label>
              <label className="flex items-center gap-2 font-medium text-[#0F233C]">
                <input
                  type="checkbox"
                  checked={gstApplicable}
                  onChange={(e) => setGstApplicable(e.target.checked)}
                />
                <span>GST Invoice Applicable</span>
              </label>
            </div>
          </div>

          {/* Group 2: Location & Delivery */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <div className="mb-3 border-b border-[#F1F5F9] pb-2.5">
              <h3 className="font-display text-sm font-bold text-[#0F233C]">
                Location &amp; Dispatch
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Where the product is available for inspection, pickup, or shipping. Picking an Indian hub auto-fills the state.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block font-semibold text-[#0F233C]">Country *</label>
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">City *</label>
                <input
                  list="wizard-cities"
                  value={city}
                  onChange={(e) => handleCityChange(e.target.value)}
                  placeholder="e.g., Pune, Mumbai, Dubai"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
                <datalist id="wizard-cities">
                  {INDUSTRIAL_HUB_CITIES.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city}, {c.state}
                    </option>
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">State / Region *</label>
                <input
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="e.g., Maharashtra"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#0F233C]">
                  Plant / Yard / Port Location (Optional)
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Industrial Estate, MIDC, Warehouse, or Port"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0F233C]">Delivery Lead Time</label>
                <input
                  type="text"
                  value={deliveryLeadTime}
                  onChange={(e) => setDeliveryLeadTime(e.target.value)}
                  placeholder="e.g., Ready Stock / 7-14 Days"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                />
              </div>
            </div>
          </div>

          {/* Group 3: Collapsible International Trade & Tax Codes (Optional) */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
            <button
              type="button"
              onClick={() => setIntlSectionOpen((prev) => !prev)}
              aria-expanded={intlSectionOpen}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left sm:px-5"
            >
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#1E4FD6]" />
                <div>
                  <span className="font-display text-sm font-bold text-[#0F233C]">
                    International Trade &amp; Tax Codes
                  </span>
                  <span className="ml-2 text-[11px] font-medium text-[#64748B]">
                    Optional · Terms: {tradeTerms}
                    {hsCode ? ` · HS ${hsCode}` : ''}
                  </span>
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 text-[#64748B] transition-transform ${
                  intlSectionOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {intlSectionOpen && (
              <div className="border-t border-[#E2E8F0] bg-white p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block font-semibold text-[#0F233C]">
                      Trade Terms (Incoterms)
                    </label>
                    <select
                      value={tradeTerms}
                      onChange={(e) =>
                        setTradeTerms(e.target.value as NonNullable<MarketplaceListing['tradeTerms']>)
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                    >
                      {INCOTERMS_OPTIONS.map((t) => (
                        <option key={t.code} value={t.code}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    {activeIncoterm && (
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        {activeIncoterm.plainDescription}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block font-semibold text-[#0F233C]">Country of Origin</label>
                    <input
                      type="text"
                      value={countryOfOrigin}
                      onChange={(e) => setCountryOfOrigin(e.target.value)}
                      placeholder="Where manufactured or sourced"
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#0F233C]">
                      HSN / HS Code (Optional)
                    </label>
                    <input
                      type="text"
                      value={hsCode}
                      onChange={(e) => {
                        setHsCode(e.target.value);
                        setHsnCode(e.target.value);
                      }}
                      placeholder="e.g., 845710"
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#0F233C]">
                      SKU / Internal Ref (Optional)
                    </label>
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value.toUpperCase())}
                      placeholder="Your stock or lot code"
                      className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block font-semibold text-[#0F233C]">
              Product Description &amp; Trade Notes *
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe condition, capacity, inspection availability, packaging, and loading or shipping notes..."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
          </div>

          {/* Technical Specifications with One-Click Templates */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="font-display text-sm font-bold text-[#0F233C]">
                  Technical Specifications (Optional)
                </label>
                <p className="text-[11px] text-[#64748B]">
                  Click a starter template below or add your own label-value rows.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSpecs((prev) => [...prev, { label: '', value: '' }])}
                className="inline-flex items-center gap-1 font-semibold text-[#1E4FD6] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {suggestedSpecTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applySpecTemplate(tpl.fields)}
                  className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#0F233C] transition-colors hover:border-[#1E4FD6] hover:bg-[#EFF6FF] hover:text-[#1E4FD6]"
                >
                  + {tpl.label}
                </button>
              ))}
            </div>

            <div className="mt-3 space-y-2">
              {specs.map((spec, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={spec.label}
                    onChange={(e) =>
                      setSpecs((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, label: e.target.value } : s))
                      )
                    }
                    placeholder="Attribute (e.g., Spindle Power)"
                    aria-label={`Specification attribute ${idx + 1}`}
                    className="col-span-5 h-8 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2.5"
                  />
                  <input
                    type="text"
                    value={spec.value}
                    onChange={(e) =>
                      setSpecs((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, value: e.target.value } : s))
                      )
                    }
                    placeholder="Value (e.g., 22 kW)"
                    aria-label={`Specification value ${idx + 1}`}
                    className="col-span-6 h-8 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2.5"
                  />
                  <button
                    type="button"
                    aria-label={`Remove specification row ${idx + 1}`}
                    onClick={() => setSpecs((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 flex items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Buyer Contact Visibility */}
          <div className="flex flex-wrap items-center gap-5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
            <span className="font-semibold text-[#0F233C]">Buyer Contact Options:</span>
            <label className="flex items-center gap-2 font-medium text-[#0F233C]">
              <input
                type="checkbox"
                checked={showPhonePublicly}
                onChange={(e) => setShowPhonePublicly(e.target.checked)}
              />
              <span>Show Phone</span>
            </label>
            <label className="flex items-center gap-2 font-medium text-[#0F233C]">
              <input
                type="checkbox"
                checked={showEmailPublicly}
                onChange={(e) => setShowEmailPublicly(e.target.checked)}
              />
              <span>Show Email</span>
            </label>
            <label className="flex items-center gap-2 font-medium text-[#0F233C]">
              <input
                type="checkbox"
                checked={allowWhatsappContact}
                onChange={(e) => setAllowWhatsappContact(e.target.checked)}
              />
              <span>WhatsApp Contact</span>
            </label>
          </div>
        </div>
      )}

      {/* STEP 3: Preview & Publish */}
      {step === 3 && (
        <div className="space-y-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-700 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Free Launch ({FREE_LAUNCH_DURATION_LABEL}) · ₹0 Listing Fee · Zero Commission
              </span>
            </div>
            {!isStaffRole(user?.role) && (
              <p className="pl-6 text-[11px] text-[#475569]">
                New submissions go through a quick Admin quality review before appearing in the public catalogue. You can track status anytime in My Listings.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 rounded-xl border border-[#E2E8F0] bg-white p-5 md:grid-cols-3">
            <div className="space-y-2">
              {images.length > 0 ? (
                <ResolvedImg
                  src={images[0]}
                  alt={title}
                  className="aspect-[4/3] w-full rounded-lg border border-[#E2E8F0] object-cover"
                />
              ) : (
                <div className="flex aspect-[4/3] w-full items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F4F6F9] text-[#64748B]">
                  <Package className="h-8 w-8" />
                </div>
              )}
              <p className="text-[11px] text-[#64748B]">
                {images.length} {images.length === 1 ? 'photo' : 'photos'} · {documents.length}{' '}
                {documents.length === 1 ? 'attachment' : 'attachments'}
              </p>
              {documents.length > 0 && (
                <ul className="space-y-1 pt-1">
                  {documents.map((d, i) => (
                    <li key={`${d.name}-${i}`} className="flex items-center gap-1.5 truncate text-[11px] text-[#334155]">
                      <FileText className="h-3 w-3 shrink-0 text-[#1E4FD6]" />
                      <span className="truncate">{d.name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="md:col-span-2 space-y-3">
              <div>
                <p className="font-mono text-[11px] font-semibold text-[#1E4FD6]">
                  {selectedCategory?.name}
                  {subcategory ? ` · ${subcategory}` : ''} · {condition}
                </p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#0F233C]">{title}</h3>
              </div>

              <div className="flex flex-wrap items-baseline gap-3 border-y border-[#F1F5F9] py-2.5">
                <span className="font-display text-xl font-bold text-[#0F233C] tabular-nums">
                  {priceOnRequest || Number(price || 0) <= 0
                    ? 'Price on Request'
                    : formatMoney(Number(price || 0), currency)}
                </span>
                <span className="text-[#64748B]">
                  {priceOnRequest || Number(price || 0) <= 0
                    ? 'Direct Quote'
                    : `${priceUnit} · ${negotiable ? 'Negotiable' : 'Fixed Price'}`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-[#475569] sm:grid-cols-3">
                <div className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                  <span>
                    {city}, {state}, {country}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Globe className="h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                  <span>
                    Terms: {tradeTerms} · Origin: {countryOfOrigin}
                  </span>
                </div>
                <div>
                  Qty: {quantity} {unit} · MOQ: {moq} {unit}
                </div>
                {hsCode && <div>HS/HSN: {hsCode}</div>}
                {deliveryLeadTime && <div>Lead Time: {deliveryLeadTime}</div>}
              </div>

              <p className="text-[#334155] leading-relaxed">{description}</p>

              {specs.some((s) => s.label.trim() && s.value.trim()) && (
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="mb-1.5 text-[11px] font-bold text-[#0F233C]">
                    Technical Specifications
                  </p>
                  <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                    {specs
                      .filter((s) => s.label.trim() && s.value.trim())
                      .map((s, i) => (
                        <div key={`${s.label}-${i}`} className="flex justify-between gap-2 text-[11px]">
                          <dt className="text-[#64748B]">{s.label}</dt>
                          <dd className="font-semibold text-[#0F172A] text-right">{s.value}</dd>
                        </div>
                      ))}
                  </dl>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Wizard Navigation Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
        <div className="flex gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F233C] hover:bg-[#F8FAFC]"
            >
              Cancel
            </button>
          )}
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F233C] hover:bg-[#F8FAFC]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={submittingMode !== null || uploadingPhoto || uploadingDoc}
            onClick={() => handleSave('draft')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#0F233C] bg-white px-4 text-xs font-semibold text-[#0F233C] hover:bg-[#0F233C]/5 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{submittingMode === 'draft' ? 'Saving...' : 'Save as Draft'}</span>
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={goNext}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-5 text-xs font-semibold text-white hover:bg-[#183FA8]"
            >
              <span>Next Step</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submittingMode !== null || uploadingPhoto || uploadingDoc}
              onClick={() => handleSave('active')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-5 text-xs font-semibold text-white hover:bg-[#183FA8] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {submittingMode === 'active'
                  ? 'Publishing...'
                  : editingListing
                  ? 'Save & Update Listing'
                  : 'Publish Free Product'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
