import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardCopy,
  FileSpreadsheet,
  Gavel,
  Paperclip,
  Printer,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { uploadService } from '../../services/uploadService';
import { openOrDownloadMedia } from '../../services/mediaResolver';
import { AdminContactCard } from '../../components/common/AdminContactCard';
import { AttachmentFile, AuctionLead } from '../../types';
import { getDashboardPath } from '../../utils/rbac';

export const SellThroughGlobalPage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const { categories, submitAuctionLead, monetizationSettings } = useMarketplace();

  const [companyName, setCompanyName] = useState(user?.companyName || '');
  const [contactPerson, setContactPerson] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [gstNumber, setGstNumber] = useState(user?.gstin || '');
  const [materialCategory, setMaterialCategory] = useState(
    categories[0]?.name || 'Industrial Machinery'
  );
  const [auctionTypeRequested, setAuctionTypeRequested] = useState<
    | 'Forward Auction (FA)'
    | 'Reverse Auction (RA)'
    | 'Industrial Scrap Auction'
    | 'Machinery Auction'
  >('Forward Auction (FA)');
  const [materialDescription, setMaterialDescription] = useState('');
  const [estimatedQuantity, setEstimatedQuantity] = useState('');
  const [unit, setUnit] = useState('MT');
  const [location, setLocation] = useState(
    user?.city && user?.state ? `${user.city}, ${user.state}` : ''
  );
  const [expectedValue, setExpectedValue] = useState('');
  const [remarks, setRemarks] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot
  const [attachments, setAttachments] = useState<AttachmentFile[]>([]);

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedLead, setSubmittedLead] = useState<AuctionLead | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const selectedFeePercent =
    auctionTypeRequested === 'Reverse Auction (RA)'
      ? monetizationSettings.reverseAuctionFeePercent ?? 2.0
      : auctionTypeRequested === 'Industrial Scrap Auction'
      ? monetizationSettings.scrapAuctionFeePercent ?? 2.5
      : auctionTypeRequested === 'Machinery Auction'
      ? monetizationSettings.machineryAuctionFeePercent ?? 2.0
      : monetizationSettings.forwardAuctionFeePercent ?? 2.5;

  const setupFeeINR = monetizationSettings.auctionListingSetupFeeINR ?? 4999;

  const handleAttachmentSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError('');
    setUploading(true);
    try {
      const uploaded: AttachmentFile[] = [];
      for (const f of files.slice(0, 5 - attachments.length)) {
        const res = await uploadService.uploadAttachment(f, {
          visibility: 'private',
          purpose: 'auction_lead_private',
        });
        uploaded.push(res);
      }
      setAttachments((prev) => [...prev, ...uploaded].slice(0, 5));
    } catch (err) {
      setError((err as { message?: string }).message || 'Attachment upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (companyName.trim().length < 2 || contactPerson.trim().length < 2) {
      setError('Enter your company name and primary contact person.');
      return;
    }
    if (phone.trim().length < 7) {
      setError('Enter a valid contact phone number.');
      return;
    }
    if (!email.includes('@')) {
      setError('Enter a valid corporate email address.');
      return;
    }
    if (materialDescription.trim().length < 15) {
      setError('Describe the assets, machinery, or scrap lot (minimum 15 characters).');
      return;
    }
    if (!estimatedQuantity.trim() || !location.trim()) {
      setError('Provide estimated quantity and plant / yard location.');
      return;
    }

    setSubmitting(true);
    try {
      const lead = await submitAuctionLead({
        companyName: companyName.trim(),
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        email: email.trim(),
        gstNumber: gstNumber.trim() || undefined,
        materialCategory: materialCategory.trim(),
        materialDescription: materialDescription.trim(),
        estimatedQuantity: estimatedQuantity.trim(),
        unit: unit.trim() || 'Unit',
        location: location.trim(),
        expectedValue: expectedValue.trim() || undefined,
        attachments,
        remarks: remarks.trim() || undefined,
        auctionTypeRequested,
        website,
      });
      setSubmittedLead(lead);
    } catch (err) {
      setError((err as { message?: string }).message || 'Unable to submit auction mandate request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySummary = () => {
    if (!submittedLead) return;
    const summary = [
      `GLOBAL E-AUCTION PRIVATE LIMITED — Asset Liquidation Mandate`,
      `Reference: ${submittedLead.leadCode}`,
      `Company: ${submittedLead.companyName}`,
      `Contact: ${submittedLead.contactPerson} (${submittedLead.phone})`,
      `Category: ${submittedLead.materialCategory}`,
      `Quantity: ${submittedLead.estimatedQuantity} ${submittedLead.unit}`,
      `Location: ${submittedLead.location}`,
    ].join('\n');
    navigator.clipboard?.writeText(summary).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] pb-16">
      {/* Dark Navy Hero Banner */}
      <section className="bg-[#0F233C] py-12 text-white">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F29D38]">
                <Gavel className="h-4 w-4" />
                <span>GLOBAL E-AUCTION PRIVATE LIMITED · Managed Liquidation</span>
              </div>
              <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Sell Plant Assets, Scrap &amp; Surplus Through Official E-Auctions
              </h1>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#C8D3E0]">
                Need full-service asset valuation, cataloguing, buyer mobilization, EMD collection,
                and regulated Forward (FA), Reverse (RA), or Rank Auction execution? Submit your
                inventory details below for a direct mandate proposal from GLOBAL E-AUCTION PRIVATE LIMITED.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/15 bg-white/5 p-5 text-xs lg:col-span-4">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F29D38]" />
                <div>
                  <p className="font-bold text-white">End-to-End Auction Execution</p>
                  <p className="mt-0.5 text-[#C8D3E0]">
                    Yard inspection, lot preparation, STC drafting &amp; H1 price discovery.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#F29D38]" />
                <div>
                  <p className="font-bold text-white">Prefer Direct Free Listing?</p>
                  <p className="mt-0.5 text-[#C8D3E0]">
                    List machinery or scrap directly on the{' '}
                    <Link to="/post-ad" className="font-semibold text-white underline">
                      Free Buy &amp; Sell Marketplace
                    </Link>{' '}
                    with ₹0 commission.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-10 max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Form or Confirmation */}
          <div className="lg:col-span-8">
            {submittedLead ? (
              <div className="rounded-xl border border-emerald-200 bg-white p-8 shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="font-mono text-xs font-bold uppercase text-emerald-700">
                      Mandate Request Logged · {submittedLead.leadCode}
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-bold text-[#0F233C]">
                      Thank You — Your Auction Request Is Under Review
                    </h2>
                    <p className="mt-2 text-sm text-[#64748B]">
                      Our corporate auction coordination desk will review your material catalogue and
                      contact {submittedLead.contactPerson} at {submittedLead.phone} / {submittedLead.email}.
                    </p>
                  </div>
                </div>

                <dl className="mt-6 grid grid-cols-1 gap-4 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-5 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[#64748B]">Reference Code</dt>
                    <dd className="mt-0.5 font-mono font-bold text-[#0F233C]">
                      {submittedLead.leadCode}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Company Name</dt>
                    <dd className="mt-0.5 font-semibold text-[#0F172A]">
                      {submittedLead.companyName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Material Category</dt>
                    <dd className="mt-0.5 font-semibold text-[#0F172A]">
                      {submittedLead.materialCategory}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Estimated Quantity</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#0F172A] tabular-nums">
                      {submittedLead.estimatedQuantity} {submittedLead.unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Site Location</dt>
                    <dd className="mt-0.5 font-semibold text-[#0F172A]">
                      {submittedLead.location}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Auction Format &amp; Service Schedule</dt>
                    <dd className="mt-0.5 font-semibold text-[#0F172A]">
                      {submittedLead.auctionTypeRequested || 'Forward Auction (FA)'} ·{' '}
                      {submittedLead.serviceFeePercent ?? selectedFeePercent}% mandate fee
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Current Status</dt>
                    <dd className="mt-0.5 font-semibold text-[#1E4FD6]">{submittedLead.status}</dd>
                  </div>
                </dl>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                  >
                    <ClipboardCopy className="h-3.5 w-3.5" />
                    <span>{copiedCode ? 'Copied Summary' : 'Copy Reference Summary'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print Receipt</span>
                  </button>
                  {isAuthenticated && (
                    <Link
                      to={getDashboardPath(user?.role)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1941B3]"
                    >
                      <span>Track in Dashboard</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedLead(null);
                      setMaterialDescription('');
                      setEstimatedQuantity('');
                      setExpectedValue('');
                      setRemarks('');
                      setAttachments([]);
                    }}
                    className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
                  >
                    Submit Another Request
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="space-y-6 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-2xs sm:p-8"
              >
                <div className="border-b border-[#E2E8F0] pb-4">
                  <h2 className="font-display text-xl font-bold text-[#0F233C]">
                    Submit Inventory for E-Auction Liquidation
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Share company details, tentative quantities, and asset photos/inventories (PDF, DOCX, or images).
                  </p>
                </div>

                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Company / Organization Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="e.g., Bharat Forge Industries Ltd."
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Authorized Contact Person *
                    </label>
                    <input
                      type="text"
                      required
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      placeholder="Full Name & Designation"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Phone / Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Official Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="procurement@company.com"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      GSTIN (Optional)
                    </label>
                    <input
                      type="text"
                      value={gstNumber}
                      onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                      placeholder="27AAAAA0000A1Z5"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Material / Asset Category *
                    </label>
                    <select
                      value={materialCategory}
                      onChange={(e) => setMaterialCategory(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.name}>
                          {cat.name}
                        </option>
                      ))}
                      <option value="Complete Plant / Bank Asset">Complete Plant / Bank Asset</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Estimated Quantity *
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        type="text"
                        required
                        value={estimatedQuantity}
                        onChange={(e) => setEstimatedQuantity(e.target.value)}
                        placeholder="e.g., 120"
                        className="h-10 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                      />
                      <select
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                        className="h-10 w-28 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                      >
                        <option value="MT">MT</option>
                        <option value="Kg">Kg</option>
                        <option value="Units">Units</option>
                        <option value="Lots">Lots</option>
                        <option value="Plant">Plant</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Estimated / Reserve Value (Optional)
                    </label>
                    <input
                      type="text"
                      value={expectedValue}
                      onChange={(e) => setExpectedValue(e.target.value)}
                      placeholder="e.g., ₹45 Lakhs – ₹60 Lakhs"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Preferred Official E-Auction Format *
                    </label>
                    <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-4">
                      {(
                        [
                          'Forward Auction (FA)',
                          'Reverse Auction (RA)',
                          'Industrial Scrap Auction',
                          'Machinery Auction',
                        ] as const
                      ).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setAuctionTypeRequested(fmt)}
                          className={`rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                            auctionTypeRequested === fmt
                              ? 'border-[#1E4FD6] bg-[#1E4FD6]/10 text-[#1E4FD6]'
                              : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#0F172A] hover:bg-white'
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 font-mono text-[11px] text-[#0F172A]">
                      Published Mandate Rate: <strong>{selectedFeePercent}%</strong> of realization value + ₹
                      {setupFeeINR.toLocaleString('en-IN')} lot cataloguing setup fee (GST extra, billed only on mandate sign-off).
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Plant / Warehouse / Yard Location *
                    </label>
                    <input
                      type="text"
                      required
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="City, Industrial Area, State"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Material &amp; Asset Description *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={materialDescription}
                    onChange={(e) => setMaterialDescription(e.target.value)}
                    placeholder="Describe scrap grades, machine makes/years, working condition, preferred auction timeline, and lifting constraints..."
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Attachments */}
                <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F4F6F9] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-[#0F233C]">
                        Attach Material List, Packing Sheet, or Asset Photos (Optional · Max 5 files)
                      </p>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        Supported: JPEG, PNG, WebP (up to 10 MB auto-optimized) and PDF/DOCX (up to 500 KB each).
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F233C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#162E4D]">
                      <UploadCloud className="h-4 w-4 text-[#F29D38]" />
                      <span>{uploading ? 'Uploading...' : 'Attach Files'}</span>
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.docx,image/jpeg,image/png,image/webp"
                        disabled={uploading || attachments.length >= 5}
                        onChange={handleAttachmentSelect}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {attachments.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {attachments.map((file, idx) => (
                        <li
                          key={file.url}
                          className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              void openOrDownloadMedia(file.url, file.name).catch((err) => {
                                setError(
                                  (err as { message?: string }).message ||
                                    'Unable to open private attachment.'
                                );
                              })
                            }
                            className="flex items-center gap-2 truncate text-left text-[#0F172A] hover:text-[#1E4FD6]"
                          >
                            <Paperclip className="h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
                            <span className="truncate font-medium underline-offset-2 hover:underline">
                              {file.name}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="ml-3 text-[#64748B] hover:text-red-600"
                            aria-label="Remove attachment"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Additional Remarks / Inspection Preferences (Optional)
                  </label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="e.g., Prefer Forward Auction format; site inspection available Mon–Fri"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Honeypot */}
                <input
                  type="text"
                  name="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  className="hidden"
                />

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-5">
                  <p className="text-xs text-[#64748B]">
                    Reviewed directly by the GLOBAL E-AUCTION PRIVATE LIMITED commercial desk.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting || uploading}
                    className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1E4FD6] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1941B3] disabled:opacity-60"
                  >
                    {submitting ? 'Submitting Request...' : 'Submit Auction Mandate Request'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Right Sidebar */}
          <div className="space-y-6 lg:col-span-4">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
              <h3 className="font-display text-base font-bold text-[#0F233C]">
                How Managed E-Auctions Work
              </h3>
              <ol className="mt-4 space-y-3 text-xs leading-relaxed text-[#64748B]">
                <li>
                  <strong className="text-[#0F172A]">1. Inventory Intake:</strong> Share asset specs,
                  approximate quantities, and yard locations using this mandate form.
                </li>
                <li>
                  <strong className="text-[#0F172A]">2. Inspection &amp; Cataloguing:</strong> Our
                  team coordinates physical inspection, HSN/GST checks, and lot scheduling.
                </li>
                <li>
                  <strong className="text-[#0F172A]">3. Targeted Bidder Activation:</strong>{' '}
                  Pre-screened buyers register with Pre-Bid EMD ahead of live FA/RA/Rank bidding.
                </li>
                <li>
                  <strong className="text-[#0F172A]">4. H1 Award &amp; Lifting:</strong> Sale
                  intimation issued immediately upon seller approval for controlled dispatch.
                </li>
              </ol>
            </div>

            <AdminContactCard
              variant="compact"
              sourcePage="Sell Through Global E-Auction"
              heading="Corporate Liquidation Desk"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
