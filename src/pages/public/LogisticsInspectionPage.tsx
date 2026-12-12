import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, ShieldCheck, Truck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { AdminContactCard } from '../../components/common/AdminContactCard';
import { LogisticsRequest, LogisticsServiceType } from '../../types';

const SERVICE_TYPES: { id: LogisticsServiceType; title: string; desc: string }[] = [
  {
    id: 'Material Inspection',
    title: 'Pre-Purchase Material & Machine Inspection',
    desc: 'On-site weight estimation, purity/grade verification, and functional trial check.',
  },
  {
    id: 'Transportation',
    title: 'Heavy Freight & Industrial Transportation',
    desc: 'FTL trucks, flatbeds, and low-bed trailers for steel scrap and heavy machinery.',
  },
  {
    id: 'Loading & Unloading',
    title: 'Crane Rigging, Loading & Dismantling',
    desc: 'Hydraulic crane, forklift mobilization, and safe plant floor dismantling.',
  },
  {
    id: 'Warehousing',
    title: 'Bonded Yard & Temporary Warehousing',
    desc: 'Short-term covered and open yard storage near major industrial hubs.',
  },
  {
    id: 'Industrial Logistics',
    title: 'Turnkey Plant Relocation & Dispatch',
    desc: 'Multi-lot lifting coordination with weighbridge reconciliation and e-way compliance.',
  },
];

export const LogisticsInspectionPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { submitLogisticsRequest } = useMarketplace();

  const initialListingCode = searchParams.get('listingCode') || '';
  const initialAuctionCode = searchParams.get('auctionCode') || '';

  const [serviceType, setServiceType] = useState<LogisticsServiceType>('Material Inspection');
  const [companyName, setCompanyName] = useState(user?.companyName || '');
  const [contactPerson, setContactPerson] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [materialDetails, setMaterialDetails] = useState('');
  const [pickupLocation, setPickupLocation] = useState(
    user?.city && user?.state ? `${user.city}, ${user.state}` : ''
  );
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [listingCode, setListingCode] = useState(initialListingCode);
  const [auctionCode, setAuctionCode] = useState(initialAuctionCode);
  const [notes, setNotes] = useState('');
  const [website, setWebsite] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<LogisticsRequest | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (companyName.trim().length < 2 || contactPerson.trim().length < 2) {
      setError('Enter your company name and contact person.');
      return;
    }
    if (phone.trim().length < 7 || !email.includes('@')) {
      setError('Provide a valid phone number and email address.');
      return;
    }
    if (materialDetails.trim().length < 10 || !pickupLocation.trim()) {
      setError('Describe the material/equipment and specify the pickup/inspection location.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitLogisticsRequest({
        serviceType,
        companyName: companyName.trim(),
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        email: email.trim(),
        materialDetails: materialDetails.trim(),
        pickupLocation: pickupLocation.trim(),
        deliveryLocation: deliveryLocation.trim() || undefined,
        preferredDate: preferredDate || undefined,
        listingCode: listingCode.trim() || undefined,
        auctionCode: auctionCode.trim() || undefined,
        notes: notes.trim() || undefined,
        website,
      });
      setSubmitted(created);
    } catch (err) {
      setError((err as { message?: string }).message || 'Unable to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] pb-16">
      <section className="bg-[#10243A] py-12 text-white">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F29D38]">
              <Truck className="h-4 w-4" />
              <span>Industrial Logistics &amp; Yard Inspection</span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Request Material Inspection, Freight &amp; Rigging Support
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#C8D3E0]">
              Coordinate physical lot verification, weighbridge-verified scrap transport, crane
              loading, and warehouse staging across Indian industrial corridors.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-10 max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {submitted ? (
              <div className="rounded-xl border border-emerald-200 bg-white p-8 shadow-2xs">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="font-mono text-xs font-bold uppercase text-emerald-700">
                      Service Ticket Logged · {submitted.requestCode}
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-bold text-[#10243A]">
                      {submitted.serviceType} Request Confirmed
                    </h2>
                    <p className="mt-2 text-sm text-[#667085]">
                      Our operations team has received your dispatch/inspection schedule and will
                      reach out to {submitted.contactPerson} at {submitted.phone}.
                    </p>
                  </div>
                </div>

                <dl className="mt-6 grid grid-cols-1 gap-4 rounded-xl border border-[#E5EAF0] bg-[#F5F7FA] p-5 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[#667085]">Request Reference</dt>
                    <dd className="mt-0.5 font-mono font-bold text-[#10243A]">
                      {submitted.requestCode}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#667085]">Service Selected</dt>
                    <dd className="mt-0.5 font-semibold text-[#172B43]">{submitted.serviceType}</dd>
                  </div>
                  <div>
                    <dt className="text-[#667085]">Pickup / Yard Location</dt>
                    <dd className="mt-0.5 font-semibold text-[#172B43]">
                      {submitted.pickupLocation}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#667085]">Ticket Status</dt>
                    <dd className="mt-0.5 font-semibold text-[#2457C5]">{submitted.status}</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(null);
                    setMaterialDetails('');
                    setNotes('');
                  }}
                  className="mt-6 rounded-lg bg-[#2457C5] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1D46A3]"
                >
                  Submit Another Logistics Request
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="space-y-6 rounded-xl border border-[#E5EAF0] bg-white p-6 shadow-2xs sm:p-8"
              >
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#667085]">
                    1. Select Service Type *
                  </label>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {SERVICE_TYPES.map((svc) => (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => setServiceType(svc.id)}
                        className={`rounded-xl border p-4 text-left transition-colors ${
                          serviceType === svc.id
                            ? 'border-[#2457C5] bg-[#2457C5]/5'
                            : 'border-[#E5EAF0] bg-[#F5F7FA] hover:border-[#2457C5]/50'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#10243A]">{svc.title}</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#667085]">{svc.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#172B43]">
                      Company Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#172B43]">
                      Contact Person *
                    </label>
                    <input
                      type="text"
                      required
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#172B43]">Phone *</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-3 font-mono text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#172B43]">Email *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#172B43]">
                      Pickup / Inspection Location *
                    </label>
                    <input
                      type="text"
                      required
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                      placeholder="MIDC / GIDC / City, State"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#172B43]">
                      Delivery Location (If Freight)
                    </label>
                    <input
                      type="text"
                      value={deliveryLocation}
                      onChange={(e) => setDeliveryLocation(e.target.value)}
                      placeholder="Destination City / Plant"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#172B43]">
                      Preferred Inspection / Pickup Date
                    </label>
                    <input
                      type="date"
                      value={preferredDate}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#172B43]">
                        Listing Code
                      </label>
                      <input
                        type="text"
                        value={listingCode}
                        onChange={(e) => setListingCode(e.target.value)}
                        placeholder="IND-..."
                        className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-2.5 font-mono text-xs text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#172B43]">
                        Auction Code
                      </label>
                      <input
                        type="text"
                        value={auctionCode}
                        onChange={(e) => setAuctionCode(e.target.value)}
                        placeholder="GEA-..."
                        className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-2.5 font-mono text-xs text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#172B43]">
                    Material / Equipment Weight &amp; Dimensions *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={materialDetails}
                    onChange={(e) => setMaterialDetails(e.target.value)}
                    placeholder="Approximate tonnage, dimensions, crane capacity needed, or lab assay requirements..."
                    className="mt-1.5 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] p-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#172B43]">
                    Access / Gate Pass Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Safety PPE rules, weighbridge requirement, loading hours..."
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                  />
                </div>

                <input
                  type="text"
                  name="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  className="hidden"
                />

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E5EAF0] pt-5">
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#667085]">
                    <ClipboardCheck className="h-4 w-4 text-[#2457C5]" />
                    <span>Logged securely with Admin operations desk</span>
                  </span>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-11 items-center justify-center rounded-lg bg-[#2457C5] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1D46A3] disabled:opacity-60"
                  >
                    {submitting ? 'Submitting Ticket...' : 'Submit Logistics / Inspection Request'}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="space-y-6 lg:col-span-4">
            <div className="rounded-xl border border-[#E5EAF0] bg-white p-6">
              <div className="flex items-center gap-2 text-[#10243A]">
                <ShieldCheck className="h-5 w-5 text-[#2457C5]" />
                <h3 className="font-display text-base font-bold">Verified Dispatch Standards</h3>
              </div>
              <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#667085]">
                <li>• Pre-dispatch photographic &amp; weight verification for high-value lots.</li>
                <li>• Coordination for factory floor dismantling &amp; crane mobilization.</li>
                <li>• Direct linkage with your Marketplace Listing or Official Auction Lot code.</li>
              </ul>
            </div>

            <AdminContactCard
              variant="compact"
              sourcePage="Logistics & Inspection"
              listingCode={listingCode || undefined}
              auctionCode={auctionCode || undefined}
              heading="Logistics & Inspection Desk"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
