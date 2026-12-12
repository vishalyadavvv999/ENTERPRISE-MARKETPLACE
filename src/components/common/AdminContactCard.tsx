import React, { useState } from 'react';
import {
  CheckCircle2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { useAuth } from '../../context/AuthContext';

export function buildTelHref(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.startsWith('+')) {
    const digits = trimmed.slice(1).replace(/\D/g, '');
    return digits ? `tel:+${digits}` : `tel:${trimmed}`;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return `tel:${trimmed}`;
  if (digits.length === 10) {
    return `tel:+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `tel:+${digits}`;
  }
  return `tel:${digits}`;
}

export function buildWhatsAppHref(whatsappNumber: string, prefillText?: string): string {
  const rawDigits = whatsappNumber.replace(/\D/g, '');
  const digits = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
  const base = `https://wa.me/${digits}`;
  return prefillText ? `${base}?text=${encodeURIComponent(prefillText)}` : base;
}

interface AdminContactCardProps {
  variant?: 'compact' | 'card' | 'sidebar';
  sourcePage?: string;
  defaultMaterial?: string;
  auctionCode?: string;
  listingCode?: string;
  heading?: string;
}

export const AdminContactCard: React.FC<AdminContactCardProps> = ({
  variant = 'card',
  sourcePage = 'Website',
  defaultMaterial = '',
  auctionCode,
  listingCode,
  heading = 'GLOBAL E-MARKETPLACE Desk & Support',
}) => {
  const { contactInfo, submitBusinessInquiry } = useMarketplace();
  const { user } = useAuth();

  const [formOpen, setFormOpen] = useState(variant === 'card');
  const [name, setName] = useState(user?.name || '');
  const [companyName, setCompanyName] = useState(user?.companyName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [interestedMaterial, setInterestedMaterial] = useState(defaultMaterial);
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [website, setWebsite] = useState(''); // anti-spam honeypot
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sentSuccess, setSentSuccess] = useState(false);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedName = name.trim();
    const trimmedCompany = companyName.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();
    const trimmedMaterial = interestedMaterial.trim();
    const trimmedMessage = inquiryMessage.trim();
    const phoneDigits = trimmedPhone.replace(/\D/g, '');

    if (trimmedName.length < 2 || trimmedCompany.length < 2 || trimmedMaterial.length < 2) {
      setError('Please enter your name, company name, and interested material.');
      return;
    }
    if (
      phoneDigits.length < 8 ||
      phoneDigits.length > 15 ||
      !/^[+\d\s()-]{8,24}$/.test(trimmedPhone)
    ) {
      setError('Please enter a valid 8 to 15 digit phone number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (trimmedMessage.length < 10) {
      setError('Please enter at least 10 characters in your inquiry message.');
      return;
    }

    setSubmitting(true);
    try {
      await submitBusinessInquiry({
        name: trimmedName,
        companyName: trimmedCompany,
        phone: trimmedPhone,
        email: trimmedEmail,
        interestedMaterial: trimmedMaterial,
        inquiryMessage: trimmedMessage,
        sourcePage,
        auctionCode,
        listingCode,
        website,
      });
      setSentSuccess(true);
      setInquiryMessage('');
    } catch (err) {
      setError((err as { message?: string }).message || 'Unable to submit inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,35,60,0.04)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#0F233C]">{heading}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#64748B]">
            <UserCheck className="h-3.5 w-3.5 text-[#1E4FD6]" />
            <span>{contactInfo.contactPersonName}</span>
          </p>
        </div>
        {variant !== 'card' && (
          <button
            type="button"
            onClick={() => {
              setFormOpen((prev) => !prev);
              setSentSuccess(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E4FD6]/40 bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1E4FD6] transition-colors hover:bg-[#1E4FD6] hover:text-white"
          >
            {formOpen ? <X className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
            <span>{formOpen ? 'Close Form' : 'Send Inquiry'}</span>
          </button>
        )}
      </div>

      {/* Authorized Contact Details */}
      {contactInfo.isApproved ? (
        <div className="mt-4 space-y-2.5 text-xs text-[#0F172A]">
          {showPhone && (
            <div className="flex items-start gap-2.5">
              <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
              <span className="font-mono font-semibold text-[#0F233C] tabular-nums">
                {contactInfo.phone}
              </span>
            </div>
          )}
          {showWhatsapp && (
            <div className="flex items-start gap-2.5">
              <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
              <span className="font-mono font-semibold text-[#0F233C] tabular-nums">
                WhatsApp: {contactInfo.whatsappNumber}
              </span>
            </div>
          )}
          {showEmail && (
            <div className="flex items-start gap-2.5">
              <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E4FD6]" />
              <span className="break-all font-semibold text-[#0F233C]">{contactInfo.email}</span>
            </div>
          )}
          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B]" />
            <span className="leading-relaxed text-[#64748B]">{contactInfo.address}</span>
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          Direct contact channels are pending company authorization. You may still submit an inquiry below.
        </div>
      )}

      {/* Direct Action Links */}
      {activeChannelCount > 0 && (
        <div className={`mt-4 grid gap-2 ${buttonGridCols}`}>
          {showPhone && (
            <a
              href={buildTelHref(contactInfo.phone)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#0F233C] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1E4FD6]"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Call Now</span>
            </a>
          )}
          {showWhatsapp && (
            <a
              href={buildWhatsAppHref(contactInfo.whatsappNumber)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#1E4FD6] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </a>
          )}
          {showEmail && (
            <a
              href={`mailto:${contactInfo.email}`}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F233C] transition-colors hover:border-[#2563EB] hover:bg-white hover:text-[#1E4FD6]"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Email</span>
            </a>
          )}
        </div>
      )}

      {/* Saved Business Inquiry Form */}
      {formOpen && (
        <div className="mt-5 border-t border-[#E2E8F0] pt-4">
          {sentSuccess ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                <span>Inquiry Submitted to GLOBAL E-MARKETPLACE Desk</span>
              </div>
              <p className="mt-1 text-emerald-800">
                Your inquiry has been securely saved for our team. You will receive a response via
                your provided contact details.
              </p>
              <button
                type="button"
                onClick={() => setSentSuccess(false)}
                className="mt-2 font-semibold text-emerald-900 underline"
              >
                Send another inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="relative space-y-3" noValidate>
              <p className="text-xs font-bold text-[#0F233C]">
                Send Direct Business Inquiry
              </p>
              {error && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                  {error}
                </p>
              )}
              {/* Anti-spam honeypot field */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
              >
                <label htmlFor={`hp-site-${sourcePage}`}>Company Website</label>
                <input
                  id={`hp-site-${sourcePage}`}
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your Full Name *"
                  className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Company Name *"
                  className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
                <input
                  type="tel"
                  required
                  maxLength={24}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone Number *"
                  className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
                <input
                  type="email"
                  required
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Business Email *"
                  className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>
              <input
                type="text"
                required
                maxLength={160}
                value={interestedMaterial}
                onChange={(e) => setInterestedMaterial(e.target.value)}
                placeholder="Interested Material / Machinery / Auction Lot *"
                className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
              <textarea
                rows={3}
                required
                maxLength={2000}
                value={inquiryMessage}
                onChange={(e) => setInquiryMessage(e.target.value)}
                placeholder="Share your requirement, quantity, inspection query, or callback request (min 10 chars)..."
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3] disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? 'Submitting...' : 'Submit Inquiry'}</span>
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
