import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Send,
  UserCheck,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { buildTelHref, buildWhatsAppHref } from '../../components/common/AdminContactCard';

const GOOGLE_MAPS_DIRECTIONS_URL =
  'https://www.google.com/maps/search/?api=1&query=S-10+Star+City+Mall+District+Centre+Mayur+Vihar+Phase+1+Extension+New+Delhi+110091';

const OSM_EMBED_URL =
  'https://www.openstreetmap.org/export/embed.html?bbox=77.2875%2C28.5945%2C77.3025%2C28.6035&layer=mapnik&marker=28.5988%2C77.2950';

export const ContactPage: React.FC = () => {
  const { contactInfo, submitBusinessInquiry } = useMarketplace();

  const [form, setForm] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    interestedMaterial: '',
    inquiryMessage: '',
    website: '', // anti-spam honeypot
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const showPhone = contactInfo.isApproved && contactInfo.enablePhone && Boolean(contactInfo.phone);
  const showWhatsapp =
    contactInfo.isApproved && contactInfo.enableWhatsapp && Boolean(contactInfo.whatsappNumber);
  const showEmail = contactInfo.isApproved && contactInfo.enableEmail && Boolean(contactInfo.email);
  const activeChannelCount =
    (showPhone ? 1 : 0) + (showWhatsapp ? 1 : 0) + (showEmail ? 1 : 0);

  const buttonGridCols =
    activeChannelCount === 1
      ? 'grid-cols-1'
      : activeChannelCount === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-3';

  const validate = () => {
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = 'Full name is required (min 2 characters).';
    if (form.companyName.trim().length < 2) {
      errs.companyName = 'Company name is required (min 2 characters).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
      errs.email = 'Enter a valid email address.';
    }
    const phoneDigits = form.phone.replace(/\D/g, '');
    if (
      phoneDigits.length < 8 ||
      phoneDigits.length > 15 ||
      !/^[+\d\s()-]{8,24}$/.test(form.phone.trim())
    ) {
      errs.phone = 'Enter a valid phone number (8 to 15 digits).';
    }
    if (form.interestedMaterial.trim().length < 2) {
      errs.interestedMaterial = 'Please specify the interested material, machine, or service.';
    }
    if (form.inquiryMessage.trim().length < 10) {
      errs.inquiryMessage = 'Please provide at least 10 characters describing your inquiry.';
    }
    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      await submitBusinessInquiry({
        name: form.name.trim(),
        companyName: form.companyName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        interestedMaterial: form.interestedMaterial.trim(),
        inquiryMessage: form.inquiryMessage.trim(),
        sourcePage: 'Contact Us Page',
        website: form.website,
      });
      setSubmitted(true);
    } catch (err) {
      setSubmitError((err as { message?: string }).message || 'Unable to submit inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F5F7FA] py-12">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="border-b border-[#E5EAF0] pb-6">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#2457C5]">
            Authorized Support &amp; Mandate Desk
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#10243A]">
            Contact Global E-Auction Pvt. Ltd.
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#667085]">
            Connect with our auction operations desk, industrial buyer &amp; seller support team, or
            enterprise disposal consultants in New Delhi.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Official Corporate Details & Registered Address */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-lg border border-[#E5EAF0] bg-white p-6">
              <div className="border-b border-[#E5EAF0] pb-4">
                <h2 className="font-display text-lg font-bold text-[#10243A]">
                  Registered Corporate Office
                </h2>
                <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#2457C5]">
                  <UserCheck className="h-4 w-4" />
                  <span>{contactInfo.contactPersonName}</span>
                </p>
              </div>

              <div className="mt-5 space-y-4 text-sm">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2457C5]" />
                  <div>
                    <p className="font-semibold text-[#172B43]">Official Address</p>
                    <p className="mt-0.5 leading-relaxed text-[#667085]">
                      {contactInfo.address}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Globe className="mt-0.5 h-4 w-4 shrink-0 text-[#2457C5]" />
                  <div>
                    <p className="font-semibold text-[#172B43]">Official Website</p>
                    <a
                      href="https://www.globaleauctions.in"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#2457C5] hover:underline"
                    >
                      <span>https://www.globaleauctions.in</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                {contactInfo.isApproved ? (
                  <>
                    {showPhone && (
                      <div className="flex items-start gap-3">
                        <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#2457C5]" />
                        <div>
                          <p className="font-semibold text-[#172B43]">Business Phone</p>
                          <p className="font-mono text-[#667085] tabular-nums">
                            {contactInfo.phone}
                          </p>
                        </div>
                      </div>
                    )}

                    {showWhatsapp && (
                      <div className="flex items-start gap-3">
                        <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <div>
                          <p className="font-semibold text-[#172B43]">WhatsApp Business</p>
                          <p className="font-mono text-[#667085] tabular-nums">
                            {contactInfo.whatsappNumber}
                          </p>
                        </div>
                      </div>
                    )}

                    {showEmail && (
                      <div className="flex items-start gap-3">
                        <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#2457C5]" />
                        <div>
                          <p className="font-semibold text-[#172B43]">Business Email</p>
                          <p className="break-all text-[#667085]">{contactInfo.email}</p>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    Direct phone, WhatsApp, and email channels are currently awaiting company
                    authorization. Please submit your inquiry via the form.
                  </div>
                )}

                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#2457C5]" />
                  <div>
                    <p className="font-semibold text-[#172B43]">Operating Hours</p>
                    <p className="text-[#667085]">{contactInfo.operatingHours}</p>
                  </div>
                </div>
              </div>

              {activeChannelCount > 0 && (
                <div className={`mt-6 grid gap-2.5 border-t border-[#E5EAF0] pt-5 ${buttonGridCols}`}>
                  {showPhone && (
                    <a
                      href={buildTelHref(contactInfo.phone)}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-[#10243A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1A3554]"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#F29D38]" />
                      <span>Call Now</span>
                    </a>
                  )}
                  {showWhatsapp && (
                    <a
                      href={buildWhatsAppHref(contactInfo.whatsappNumber)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                  {showEmail && (
                    <a
                      href={`mailto:${contactInfo.email}`}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-xs font-semibold text-[#172B43] transition-colors hover:border-[#2457C5] hover:bg-white hover:text-[#2457C5]"
                    >
                      <Mail className="h-3.5 w-3.5 text-[#2457C5]" />
                      <span>Email</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Verified Registered Office Map Card */}
            <div className="overflow-hidden rounded-lg border border-[#E5EAF0] bg-white">
              <div className="flex items-center justify-between gap-2 border-b border-[#E5EAF0] px-5 py-3.5">
                <div>
                  <p className="text-xs font-bold text-[#10243A]">
                    Star City Mall · Mayur Vihar Phase-I Extension
                  </p>
                  <p className="text-[11px] text-[#667085]">
                    District Centre, New Delhi – 110091, India
                  </p>
                </div>
                <a
                  href={GOOGLE_MAPS_DIRECTIONS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E5EAF0] bg-[#F5F7FA] px-3 py-1.5 text-xs font-semibold text-[#2457C5] transition-colors hover:border-[#2457C5] hover:bg-white whitespace-nowrap"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  <span>Directions</span>
                </a>
              </div>
              <div className="h-56 w-full bg-[#F5F7FA]">
                <iframe
                  title="Global E-Auction Pvt. Ltd. Registered Office Map — Mayur Vihar Phase-I Extension, New Delhi"
                  src={OSM_EMBED_URL}
                  loading="lazy"
                  className="h-full w-full border-0"
                />
              </div>
            </div>
          </div>

          {/* Business Inquiry Form */}
          <div className="lg:col-span-7">
            <div className="rounded-lg border border-[#E5EAF0] bg-white p-6 sm:p-8">
              {submitted ? (
                <div className="py-12 text-center">
                  <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                  <h2 className="mt-4 font-display text-xl font-bold text-[#10243A]">
                    Inquiry Received by GLOBAL E-MARKETPLACE
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-sm text-[#667085]">
                    Thank you, {form.name}. Your inquiry from{' '}
                    <span className="font-semibold text-[#172B43]">{form.companyName}</span>{' '}
                    regarding{' '}
                    <span className="font-semibold text-[#172B43]">
                      {form.interestedMaterial}
                    </span>{' '}
                    has been securely logged for our operations team.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setForm({
                        name: '',
                        companyName: '',
                        email: '',
                        phone: '',
                        interestedMaterial: '',
                        inquiryMessage: '',
                        website: '',
                      });
                    }}
                    className="mt-6 rounded-md bg-[#2457C5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D46A3]"
                  >
                    Submit Another Inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="relative space-y-5" noValidate>
                  <div className="border-b border-[#E5EAF0] pb-4">
                    <h2 className="font-display text-lg font-bold text-[#10243A]">
                      Send Business Inquiry
                    </h2>
                    <p className="mt-1 text-xs text-[#667085]">
                      Share procurement requirements, asset disposal mandates, or auction catalogue
                      questions.
                    </p>
                  </div>

                  {submitError && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {submitError}
                    </div>
                  )}

                  {/* Anti-spam honeypot field */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
                  >
                    <label htmlFor="hp-contact-website">Website</label>
                    <input
                      id="hp-contact-website"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={form.website}
                      onChange={(e) => setForm({ ...form, website: e.target.value })}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#172B43]">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        className="mt-1.5 h-10 w-full rounded-md border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                      />
                      {errors.name && (
                        <p className="mt-1 text-xs text-red-600">{errors.name}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#172B43]">
                        Company Name *
                      </label>
                      <input
                        type="text"
                        value={form.companyName}
                        onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                        className="mt-1.5 h-10 w-full rounded-md border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                      />
                      {errors.companyName && (
                        <p className="mt-1 text-xs text-red-600">{errors.companyName}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#172B43]">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        className="mt-1.5 h-10 w-full rounded-md border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                      />
                      {errors.email && (
                        <p className="mt-1 text-xs text-red-600">{errors.email}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#172B43]">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        placeholder="+91 96505 16701"
                        className="mt-1.5 h-10 w-full rounded-md border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                      />
                      {errors.phone && (
                        <p className="mt-1 text-xs text-red-600">{errors.phone}</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#172B43]">
                      Interested Material / Machinery / Auction Service *
                    </label>
                    <input
                      type="text"
                      value={form.interestedMaterial}
                      onChange={(e) =>
                        setForm({ ...form, interestedMaterial: e.target.value })
                      }
                      placeholder="e.g., Copper Scrap Lot, CNC Lathe, Forward E-Auction Mandate"
                      className="mt-1.5 h-10 w-full rounded-md border border-[#E5EAF0] bg-[#F5F7FA] px-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                    />
                    {errors.interestedMaterial && (
                      <p className="mt-1 text-xs text-red-600">
                        {errors.interestedMaterial}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#172B43]">
                      Inquiry Message *
                    </label>
                    <textarea
                      rows={5}
                      value={form.inquiryMessage}
                      onChange={(e) =>
                        setForm({ ...form, inquiryMessage: e.target.value })
                      }
                      placeholder="Specify quantity, plant location, inspection schedule preference, or auction mandate details..."
                      className="mt-1.5 w-full rounded-md border border-[#E5EAF0] bg-[#F5F7FA] p-3 text-sm text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
                    />
                    {errors.inquiryMessage && (
                      <p className="mt-1 text-xs text-red-600">{errors.inquiryMessage}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#2457C5] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1D46A3] disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    <span>{submitting ? 'Submitting Inquiry...' : 'Send Inquiry'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
