import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  Globe,
  ImagePlus,
  MapPin,
  Package,
  Plus,
  Save,
  Send,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { INDUSTRIAL_HUB_CITIES } from '../../data/categories';
import { uploadService } from '../../services/uploadService';
import {
  AttachmentFile,
  ListingCondition,
  MarketplaceListing,
  SpecificationItem,
} from '../../types';
import { formatINR } from '../../utils/formatters';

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

const CURRENCIES = ['INR', 'USD', 'EUR', 'AED', 'GBP'];
const TRADE_TERMS: NonNullable<MarketplaceListing['tradeTerms']>[] = [
  'Local',
  'EXW',
  'FOB',
  'CIF',
  'CFR',
  'DDP',
];
const COUNTRIES = [
  'India',
  'United Arab Emirates',
  'Saudi Arabia',
  'United States',
  'Germany',
  'United Kingdom',
  'Singapore',
  'Japan',
  'China',
  'Vietnam',
  'Indonesia',
  'Malaysia',
  'South Africa',
  'Kenya',
  'Brazil',
  'Other',
];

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

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [submittingMode, setSubmittingMode] = useState<'active' | 'draft' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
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
      setPrice(String(editingListing.price || ''));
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
    }
  }, [editingListing, prefill, user, categories]);

  const selectedCategory = categories.find((c) => c.slug === categorySlug);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError('');
    setUploadingPhoto(true);
    try {
      const urls: string[] = [];
      for (const file of files.slice(0, 6 - images.length)) {
        const url = await uploadService.uploadImage(file);
        urls.push(url);
      }
      setImages((prev) => [...prev, ...urls].slice(0, 6));
    } catch (err) {
      setError((err as { message?: string }).message || 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError('');
    setUploadingDoc(true);
    try {
      const uploaded: AttachmentFile[] = [];
      for (const file of files.slice(0, 6 - documents.length)) {
        const doc = await uploadService.uploadAttachment(file);
        uploaded.push(doc);
      }
      setDocuments((prev) => [...prev, ...uploaded].slice(0, 6));
    } catch (err) {
      setError((err as { message?: string }).message || 'Document upload failed.');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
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
      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        setError('Please enter a valid positive price before previewing.');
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
    const numericPrice = Number(price || 0);
    const numericQty = Math.max(0, Number(quantity || 0));
    const numericMoq = Math.max(1, Number(moq || 1));

    if (!title.trim() || title.trim().length < 5) {
      setError('Product title must be at least 5 characters.');
      setStep(1);
      return;
    }
    if (targetStatus === 'active') {
      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        setError('Asking price must be a positive number to publish live.');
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
        price: Math.round(Math.max(0, numericPrice)),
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
          { num: 1 as const, label: '1. Product & Photos' },
          { num: 2 as const, label: '2. Price, Trade & Specs' },
          { num: 3 as const, label: '3. Preview & Publish' },
        ].map((item) => {
          const active = step === item.num;
          const completed = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => {
                if (item.num < step) setStep(item.num);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#0F233C] text-white'
                  : completed
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'text-[#64748B]'
              }`}
            >
              {completed ? <Check className="h-3.5 w-3.5" /> : null}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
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
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">Subcategory</label>
              <input
                list="wizard-subcategories"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                placeholder="Select or type subcategory..."
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              />
              <datalist id="wizard-subcategories">
                {(selectedCategory?.featuredSubcategories || []).map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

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

          {/* Multi-photo & Datasheet Upload */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#0F233C]">
                    Product Photos ({images.length}/6)
                  </p>
                  <p className="text-[11px] text-[#64748B]">JPEG, PNG, WebP · Max 5 MB</p>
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
                      <img
                        src={url}
                        alt={`Product ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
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
                  <span>Upload clear machine or material yard photos to boost buyer trust.</span>
                </p>
              )}
            </div>

            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#0F233C]">
                    Datasheets &amp; Brochures ({documents.length}/6)
                  </p>
                  <p className="text-[11px] text-[#64748B]">PDF, DOCX, Image · Optional</p>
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
                  {documents.map((doc, idx) => (
                    <li
                      key={`${doc.url}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate font-medium text-[#0F233C]">{doc.name}</span>
                      <button
                        type="button"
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
                  Attach test reports, calibration certificates, or product brochures.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Price, Qty, MOQ, Location, International Trade & Specifications */}
      {step === 2 && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block font-semibold text-[#0F233C]">Currency *</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-semibold"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#0F233C]">
                Asking Price ({currency}) *
              </label>
              <input
                type="number"
                min={0}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="e.g., 450000"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono"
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
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="Unit / MT / Kg / Set"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              />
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
                onChange={(e) => setCity(e.target.value)}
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
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#0F233C]">Trade Terms (Incoterms)</label>
              <select
                value={tradeTerms}
                onChange={(e) =>
                  setTradeTerms(e.target.value as NonNullable<MarketplaceListing['tradeTerms']>)
                }
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              >
                {TRADE_TERMS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#0F233C]">HSN / HS Code</label>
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
              <label className="block font-semibold text-[#0F233C]">Delivery Lead Time</label>
              <input
                type="text"
                value={deliveryLeadTime}
                onChange={(e) => setDeliveryLeadTime(e.target.value)}
                placeholder="e.g., 7-14 Days"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#0F233C]">Country of Origin</label>
              <input
                type="text"
                value={countryOfOrigin}
                onChange={(e) => setCountryOfOrigin(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0F233C]">SKU / Internal Ref</label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                placeholder="Optional"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0F233C]">Plant / Yard Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Industrial Estate / Port"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#0F233C]">
              Product Description &amp; Trade Terms *
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe capacity, inspection availability, export packaging, loading terms, and compliance..."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
          </div>

          {/* Technical Specifications */}
          <div>
            <div className="flex items-center justify-between">
              <label className="font-semibold text-[#0F233C]">Technical Specifications</label>
              <button
                type="button"
                onClick={() => setSpecs((prev) => [...prev, { label: '', value: '' }])}
                className="inline-flex items-center gap-1 font-semibold text-[#1E4FD6] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </button>
            </div>
            <div className="mt-2 space-y-2">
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
                    className="col-span-6 h-8 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2.5"
                  />
                  <button
                    type="button"
                    onClick={() => setSpecs((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 flex items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-wrap gap-5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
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
          <div className="flex items-center gap-2 text-emerald-700 font-semibold">
            <CheckCircle2 className="h-4 w-4" />
            <span>Ready to Publish Free Listing · ₹0 Listing Fee · Zero Commission</span>
          </div>

          <div className="grid grid-cols-1 gap-5 rounded-xl border border-[#E2E8F0] bg-white p-5 md:grid-cols-3">
            <div className="space-y-2">
              {images.length > 0 ? (
                <img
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
                {images.length} photo(s) · {documents.length} attachment(s)
              </p>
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
                  {currency === 'INR'
                    ? formatINR(Number(price || 0))
                    : `${currency} ${Number(price || 0).toLocaleString()}`}
                </span>
                <span className="text-[#64748B]">
                  {priceUnit} · {negotiable ? 'Negotiable' : 'Fixed Price'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-[#475569] sm:grid-cols-3">
                <div className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#1E4FD6]" />
                  <span>
                    {city}, {state}, {country}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Globe className="h-3.5 w-3.5 text-[#1E4FD6]" />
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
