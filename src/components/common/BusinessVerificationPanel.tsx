import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Paperclip,
  ShieldCheck,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { enterpriseService } from '../../services/enterpriseService';
import { openOrDownloadMedia } from '../../services/mediaResolver';
import { uploadService } from '../../services/uploadService';
import { VerificationRequest } from '../../types';
import { formatDateTime } from '../../utils/formatters';

export const BusinessVerificationPanel: React.FC = () => {
  const { user } = useAuth();
  const [verificationStatus, setVerificationStatus] = useState<string>(
    user?.verificationStatus || (user?.status === 'verified' ? 'approved' : 'unverified')
  );
  const [requests, setRequests] = useState<VerificationRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const [companyName, setCompanyName] = useState(user?.companyName || '');
  const [gstin, setGstin] = useState(user?.gstin || '');
  const [address, setAddress] = useState(
    user?.city && user?.state ? `${user.city}, ${user.state}` : ''
  );
  const [documentUrls, setDocumentUrls] = useState<{ label: string; url: string }[]>([]);
  const [docLabel, setDocLabel] = useState('GST Registration Certificate');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    enterpriseService
      .getMyVerification()
      .then((res) => {
        setVerificationStatus(res.verificationStatus);
        setRequests(res.requests);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setUploading(true);
    try {
      const uploaded = await uploadService.uploadAttachment(file, {
        visibility: 'private',
        purpose: 'kyc_private',
      });
      setDocumentUrls((prev) => [
        ...prev,
        { label: docLabel.trim() || uploaded.name, url: uploaded.url },
      ]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: (err as { message?: string }).message || 'Document upload failed.',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (companyName.trim().length < 2 || gstin.trim().length < 5 || address.trim().length < 5) {
      setFeedback({
        type: 'error',
        text: 'Enter valid legal company name, GSTIN, and registered business address.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const { request } = await enterpriseService.submitVerification({
        companyName: companyName.trim(),
        gstin: gstin.trim().toUpperCase(),
        address: address.trim(),
        documentUrls,
      });
      setRequests((prev) => [request, ...prev]);
      setVerificationStatus('pending');
      setDocumentUrls([]);
      setFeedback({
        type: 'success',
        text: 'Business verification packet submitted for Admin review. Verified status is issued upon compliance approval.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: (err as { message?: string }).message || 'Unable to submit verification request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const isApproved = verificationStatus === 'approved' || user?.status === 'verified';

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F233C]">
              Business, GSTIN &amp; PAN KYC Verification
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Submit GSTIN, PAN, and corporate registration documents for verified B2B procurement and official e-auction eligibility.
            </p>
            {user?.pan && (
              <p className="mt-1.5 font-mono text-[11px] font-semibold text-[#0F233C]">
                Registered PAN: {user.pan} {user.gstin ? `· GSTIN: ${user.gstin}` : ''}
              </p>
            )}
          </div>

          {isApproved ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
              <ShieldCheck className="h-4 w-4" />
              <span>Verified Business</span>
            </span>
          ) : verificationStatus === 'pending' ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">
              <Clock className="h-4 w-4" />
              <span>Under Admin Review</span>
            </span>
          ) : verificationStatus === 'rejected' ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800">
              <XCircle className="h-4 w-4" />
              <span>Needs Resubmission</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 text-xs font-bold text-[#64748B]">
              <span>Unverified Account</span>
            </span>
          )}
        </div>

        {feedback && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-lg border px-4 py-3 text-xs ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {!isApproved && (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">
                  Registered Company Legal Name *
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F233C]">GSTIN *</label>
                <input
                  type="text"
                  required
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="27AAAAA0000A1Z5"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-sm uppercase text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#0F233C]">
                  Registered Office / Plant Address *
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F4F6F9] p-4 space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-semibold text-[#0F233C]">
                    Document Type (PDF, DOCX, or Image)
                  </label>
                  <select
                    value={docLabel}
                    onChange={(e) => setDocLabel(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#0F172A]"
                  >
                    <option value="GST Registration Certificate">GST Registration Certificate</option>
                    <option value="Company PAN / Incorporation">Company PAN / Incorporation</option>
                    <option value="CPCB / SPCB Recycler Authorization">
                      CPCB / SPCB Recycler Authorization
                    </option>
                    <option value="Factory / Trade License">Factory / Trade License</option>
                    <option value="Bank Cancelled Cheque / Mandate">
                      Bank Cancelled Cheque / Mandate
                    </option>
                  </select>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F233C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E4FD6] transition-colors">
                  <UploadCloud className="h-4 w-4 text-[#60A5FA]" />
                  <span>{uploading ? 'Uploading...' : 'Attach Document'}</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,image/jpeg,image/png,image/webp"
                    disabled={uploading || documentUrls.length >= 4}
                    onChange={handleDocUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {documentUrls.length > 0 && (
                <ul className="space-y-1.5">
                  {documentUrls.map((d, idx) => (
                    <li
                      key={`${d.url}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                    >
                      <span className="flex items-center gap-2 font-medium text-[#0F233C]">
                        <Paperclip className="h-3.5 w-3.5 text-[#1E4FD6]" />
                        <span>{d.label}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDocumentUrls((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[#64748B] hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || uploading}
              className="rounded-lg bg-[#1E4FD6] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#183FA8] disabled:opacity-60"
            >
              {submitting ? 'Submitting KYC Packet...' : 'Submit for Business Verification'}
            </button>
          </form>
        )}
      </div>

      {/* Submission History */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <h3 className="font-display text-base font-bold text-[#0F233C]">
          Verification Submission History
        </h3>
        {loading ? (
          <p className="mt-3 text-xs text-[#64748B]">Loading verification history...</p>
        ) : requests.length === 0 ? (
          <p className="mt-3 text-xs text-[#64748B]">
            No formal KYC submissions recorded yet for this account.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[#E2E8F0]">
            {requests.map((req) => (
              <div key={req.id} className="py-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#0F233C]">
                      {req.companyName} · <span className="font-mono">{req.gstin}</span>
                    </p>
                    <p className="text-[#64748B]">
                      Submitted {formatDateTime(req.submittedAt)}
                      {req.reviewedAt ? ` · Reviewed ${formatDateTime(req.reviewedAt)}` : ''}
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase ${
                      req.status === 'approved'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : req.status === 'rejected'
                        ? 'border-red-200 bg-red-50 text-red-700'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {req.status}
                  </span>
                </div>
                {req.reviewNotes && (
                  <p className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#0F172A]">
                    Admin Note: {req.reviewNotes}
                  </p>
                )}
                {req.documentUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {req.documentUrls.map((d, i) => (
                      <button
                        key={`${d.url}-${i}`}
                        type="button"
                        onClick={() => {
                          openOrDownloadMedia(d.url, d.label).catch((err) => {
                            setFeedback({
                              type: 'error',
                              text: err instanceof Error ? err.message : 'Unable to open document.',
                            });
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 py-1 font-medium text-[#1E4FD6] hover:border-[#1E4FD6]"
                      >
                        <span>{d.label}</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
