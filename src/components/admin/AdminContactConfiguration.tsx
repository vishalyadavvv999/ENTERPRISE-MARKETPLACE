import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Mail,
  MessageCircle,
  Phone,
  RotateCcw,
  Save,
} from 'lucide-react';
import { AdminContactInfo } from '../../types';
import { buildTelHref, buildWhatsAppHref } from '../common/AdminContactCard';
import { formatDateTime } from '../../utils/formatters';
import { formatAppErrorMessage } from '../../firebase';

interface AdminContactConfigurationProps {
  initialConfig: AdminContactInfo;
  onSave: (updates: Partial<AdminContactInfo>) => Promise<AdminContactInfo>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const AdminContactConfiguration: React.FC<AdminContactConfigurationProps> = ({
  initialConfig,
  onSave,
}) => {
  const [form, setForm] = useState<AdminContactInfo>(initialConfig);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setForm(initialConfig);
    setErrors({});
  }, [initialConfig]);

  const validate = (): Record<string, string> => {
    const nextErrors: Record<string, string> = {};
    const contactPersonName = form.contactPersonName.trim();
    const phone = form.phone.trim();
    const whatsappNumber = form.whatsappNumber.trim();
    const email = form.email.trim();
    const address = form.address.trim();
    const operatingHours = form.operatingHours.trim();

    if (contactPersonName.length < 2 || contactPersonName.length > 120) {
      nextErrors.contactPersonName = 'Enter a contact person or desk name (2–120 characters).';
    }

    const phoneDigits = phone.replace(/\D/g, '');
    if (
      phoneDigits.length < 8 ||
      phoneDigits.length > 15 ||
      !/^[+\d\s()-]{8,40}$/.test(phone)
    ) {
      nextErrors.phone = 'Enter a valid business phone number (8–15 digits).';
    }

    const waDigits = whatsappNumber.replace(/\D/g, '');
    if (
      waDigits.length < 10 ||
      waDigits.length > 15 ||
      !/^[+\d\s()-]{10,40}$/.test(whatsappNumber)
    ) {
      nextErrors.whatsappNumber =
        'Enter a valid WhatsApp number with country code (10–15 digits, e.g., 919650516701).';
    }

    if (!EMAIL_REGEX.test(email) || email.length > 120) {
      nextErrors.email = 'Enter a valid business email address.';
    }

    if (address.length < 5 || address.length > 320) {
      nextErrors.address = 'Enter a valid company address (5–320 characters).';
    }

    if (operatingHours.length > 120) {
      nextErrors.operatingHours = 'Operating hours must be 120 characters or fewer.';
    }

    return nextErrors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setFeedback({
        type: 'error',
        text: 'Please correct the highlighted fields before saving configuration.',
      });
      return;
    }

    setSaving(true);
    try {
      await onSave({
        contactPersonName: form.contactPersonName.trim(),
        phone: form.phone.trim(),
        whatsappNumber: form.whatsappNumber.trim(),
        email: form.email.trim().toLowerCase(),
        address: form.address.trim(),
        operatingHours: form.operatingHours.trim(),
        enablePhone: form.enablePhone,
        enableWhatsapp: form.enableWhatsapp,
        enableEmail: form.enableEmail,
        isApproved: form.isApproved,
      });
      setFeedback({
        type: 'success',
        text: 'Admin Contact Configuration saved securely and synced across the website.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: formatAppErrorMessage(
          err,
          'Unable to save contact configuration. Please verify your entries.'
        ),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm(initialConfig);
    setErrors({});
    setFeedback(null);
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F233C]">
            Admin Contact Configuration
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Configure official company phone, WhatsApp, email, and address details displayed across
            the Homepage, Contact Us page, Footer, Product Details, and Official Auction pages.
          </p>
          {initialConfig.updatedAt && (
            <p className="mt-1 text-[11px] text-[#64748B]">
              Last saved: {formatDateTime(initialConfig.updatedAt)}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={buildTelHref(form.phone)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F4F6F9]"
          >
            <Phone className="h-3.5 w-3.5 text-[#1E4FD6]" />
            <span>Test Call Link</span>
          </a>
          <a
            href={buildWhatsAppHref(form.whatsappNumber)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Test WhatsApp Link</span>
          </a>
          <a
            href={`mailto:${form.email.trim()}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F4F6F9]"
          >
            <Mail className="h-3.5 w-3.5 text-[#1E4FD6]" />
            <span>Test Email Link</span>
          </a>
        </div>
      </div>

      {feedback && (
        <div
          className={`mt-4 flex items-center gap-2 rounded-md border px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <div>
          <label
            htmlFor="admin-contact-person"
            className="block text-xs font-semibold text-slate-700"
          >
            Contact Person / Desk Name *
          </label>
          <input
            id="admin-contact-person"
            type="text"
            maxLength={120}
            value={form.contactPersonName}
            onChange={(e) => {
              setForm({ ...form, contactPersonName: e.target.value });
              if (errors.contactPersonName) setErrors({ ...errors, contactPersonName: '' });
            }}
            className={`mt-1 h-10 w-full rounded-md border px-3 text-sm focus:outline-none ${
              errors.contactPersonName
                ? 'border-red-400 focus:border-red-500'
                : 'border-slate-300 focus:border-[#1E4FD6]'
            }`}
          />
          {errors.contactPersonName && (
            <p className="mt-1 text-xs text-red-600">{errors.contactPersonName}</p>
          )}
        </div>

        <div>
          <label htmlFor="admin-contact-phone" className="block text-xs font-semibold text-slate-700">
            Business Contact Phone *
          </label>
          <input
            id="admin-contact-phone"
            type="tel"
            maxLength={40}
            value={form.phone}
            onChange={(e) => {
              setForm({ ...form, phone: e.target.value });
              if (errors.phone) setErrors({ ...errors, phone: '' });
            }}
            placeholder="9650516701"
            className={`mt-1 h-10 w-full rounded-md border px-3 font-mono text-sm focus:outline-none ${
              errors.phone
                ? 'border-red-400 focus:border-red-500'
                : 'border-slate-300 focus:border-[#1E4FD6]'
            }`}
          />
          {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
        </div>

        <div>
          <label
            htmlFor="admin-contact-whatsapp"
            className="block text-xs font-semibold text-slate-700"
          >
            WhatsApp Number (with Country Code) *
          </label>
          <input
            id="admin-contact-whatsapp"
            type="tel"
            maxLength={40}
            value={form.whatsappNumber}
            onChange={(e) => {
              setForm({ ...form, whatsappNumber: e.target.value });
              if (errors.whatsappNumber) setErrors({ ...errors, whatsappNumber: '' });
            }}
            placeholder="919650516701"
            className={`mt-1 h-10 w-full rounded-md border px-3 font-mono text-sm focus:outline-none ${
              errors.whatsappNumber
                ? 'border-red-400 focus:border-red-500'
                : 'border-slate-300 focus:border-[#1E4FD6]'
            }`}
          />
          {errors.whatsappNumber && (
            <p className="mt-1 text-xs text-red-600">{errors.whatsappNumber}</p>
          )}
        </div>

        <div>
          <label htmlFor="admin-contact-email" className="block text-xs font-semibold text-slate-700">
            Business Email Address *
          </label>
          <input
            id="admin-contact-email"
            type="email"
            maxLength={120}
            value={form.email}
            onChange={(e) => {
              setForm({ ...form, email: e.target.value });
              if (errors.email) setErrors({ ...errors, email: '' });
            }}
            placeholder="globaleauction47@gmail.com"
            className={`mt-1 h-10 w-full rounded-md border px-3 text-sm focus:outline-none ${
              errors.email
                ? 'border-red-400 focus:border-red-500'
                : 'border-slate-300 focus:border-[#1E4FD6]'
            }`}
          />
          {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="admin-contact-address"
            className="block text-xs font-semibold text-slate-700"
          >
            Company Address *
          </label>
          <input
            id="admin-contact-address"
            type="text"
            maxLength={320}
            value={form.address}
            onChange={(e) => {
              setForm({ ...form, address: e.target.value });
              if (errors.address) setErrors({ ...errors, address: '' });
            }}
            className={`mt-1 h-10 w-full rounded-md border px-3 text-sm focus:outline-none ${
              errors.address
                ? 'border-red-400 focus:border-red-500'
                : 'border-slate-300 focus:border-[#1E4FD6]'
            }`}
          />
          {errors.address && <p className="mt-1 text-xs text-red-600">{errors.address}</p>}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="admin-contact-hours" className="block text-xs font-semibold text-slate-700">
            Operating Hours
          </label>
          <input
            id="admin-contact-hours"
            type="text"
            maxLength={120}
            value={form.operatingHours}
            onChange={(e) => {
              setForm({ ...form, operatingHours: e.target.value });
              if (errors.operatingHours) setErrors({ ...errors, operatingHours: '' });
            }}
            className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm focus:border-[#1E4FD6] focus:outline-none"
          />
          {errors.operatingHours && (
            <p className="mt-1 text-xs text-red-600">{errors.operatingHours}</p>
          )}
        </div>

        {/* Contact Channel Preferences & Company Approval */}
        <div className="sm:col-span-2 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-4">
          <p className="text-xs font-bold text-[#0F233C]">
            Contact Preferences &amp; Company Authorization
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Choose which contact channels are displayed publicly and confirm company authorization.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#0F172A]">
              <input
                type="checkbox"
                checked={form.enablePhone}
                onChange={(e) => setForm({ ...form, enablePhone: e.target.checked })}
              />
              <span>Enable Phone (Call Now)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#0F172A]">
              <input
                type="checkbox"
                checked={form.enableWhatsapp}
                onChange={(e) => setForm({ ...form, enableWhatsapp: e.target.checked })}
              />
              <span>Enable WhatsApp</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#0F172A]">
              <input
                type="checkbox"
                checked={form.enableEmail}
                onChange={(e) => setForm({ ...form, enableEmail: e.target.checked })}
              />
              <span>Enable Email</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
              <input
                type="checkbox"
                checked={form.isApproved}
                onChange={(e) => setForm({ ...form, isApproved: e.target.checked })}
              />
              <span>Authorized Company Approval</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E4FD6] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#183FA8] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving Settings...' : 'Save Contact Configuration'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F4F6F9]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </form>
    </div>
  );
};
