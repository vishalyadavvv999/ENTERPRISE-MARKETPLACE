import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  Landmark,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { useAuth } from '../../context/AuthContext';
import { monetizationService } from '../../services/monetizationService';
import { RevenueTransaction } from '../../types';
import { formatINR } from '../../utils/formatters';

export interface CheckoutTarget {
  targetType: 'plan' | 'order' | 'campaign' | 'transaction';
  targetId: string;
  title: string;
  subtitle?: string;
}

interface CheckoutPaymentModalProps {
  isOpen: boolean;
  target: CheckoutTarget | null;
  onClose: () => void;
  onSuccess?: (tx: RevenueTransaction) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export const CheckoutPaymentModal: React.FC<CheckoutPaymentModalProps> = ({
  isOpen,
  target,
  onClose,
  onSuccess,
}) => {
  const { user, refreshProfile } = useAuth();
  const { paymentConfig, refreshMonetizationData } = useMarketplace();

  const [transaction, setTransaction] = useState<RevenueTransaction | null>(null);
  const [razorpayOrder, setRazorpayOrder] = useState<{
    id: string;
    amount: number;
    currency: string;
    keyId: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<'NEFT_RTGS' | 'UPI' | 'Razorpay'>(
    paymentConfig.razorpayConfigured ? 'Razorpay' : 'NEFT_RTGS'
  );
  const [utrNumber, setUtrNumber] = useState('');
  const [autoRenew, setAutoRenew] = useState(false);

  useEffect(() => {
    if (!isOpen || !target) {
      setTransaction(null);
      setRazorpayOrder(null);
      setError('');
      setSuccessMsg('');
      setUtrNumber('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    setSuccessMsg('');

    monetizationService
      .initCheckout({
        targetType: target.targetType,
        targetId: target.targetId,
        paymentMethod: paymentConfig.razorpayConfigured ? 'Razorpay' : 'NEFT_RTGS',
        autoRenew,
      })
      .then((res) => {
        if (cancelled) return;
        setTransaction(res.transaction);
        setRazorpayOrder(res.razorpayOrder);
        if (res.transaction.utrNumber) {
          setUtrNumber(res.transaction.utrNumber);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError((err as { message?: string }).message || 'Unable to initialize GST invoice.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, target]);

  if (!isOpen || !target) return null;

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transaction) return;
    setError('');
    if (utrNumber.trim().length < 6) {
      setError('Enter a valid Bank UTR / NEFT / RTGS / UPI reference number (min 6 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await monetizationService.submitPaymentUtr({
        transactionId: transaction.id,
        paymentMethod: paymentMethod === 'UPI' ? 'UPI' : 'NEFT_RTGS',
        utrNumber: utrNumber.trim().toUpperCase(),
        autoRenew,
      });
      setTransaction(res.transaction);
      setSuccessMsg(res.message);
      await refreshMonetizationData();
      onSuccess?.(res.transaction);
    } catch (err) {
      setError((err as { message?: string }).message || 'Unable to submit payment reference.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRazorpayPay = async () => {
    if (!transaction) return;
    setError('');
    setSubmitting(true);
    try {
      const init = await monetizationService.initCheckout({
        targetType: 'transaction',
        targetId: transaction.id,
        paymentMethod: 'Razorpay',
        autoRenew,
      });
      if (!init.razorpayOrder) {
        setError('Razorpay order could not be created. Please complete via Corporate NEFT / UPI UTR.');
        setSubmitting(false);
        return;
      }

      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Razorpay Checkout SDK.'));
          document.body.appendChild(script);
        });
      }

      if (!window.Razorpay) {
        throw new Error('Razorpay Checkout SDK unavailable.');
      }

      const orderData = init.razorpayOrder;
      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'GLOBAL E-AUCTION PRIVATE LIMITED',
        description: transaction.description,
        order_id: orderData.id,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        theme: { color: '#0F233C' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verified = await monetizationService.verifyRazorpayPayment({
              transactionId: transaction.id,
              ...response,
            });
            setTransaction(verified);
            setSuccessMsg(
              `Payment verified via Razorpay (${verified.gatewayPaymentId}). Entitlements & services activated immediately.`
            );
            await Promise.all([refreshMonetizationData(), refreshProfile()]);
            onSuccess?.(verified);
          } catch (verifyErr) {
            setError(
              (verifyErr as { message?: string }).message ||
                'Payment signature verification failed.'
            );
          } finally {
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => setSubmitting(false),
        },
      });
      rzp.open();
    } catch (err) {
      setError((err as { message?: string }).message || 'Unable to launch Razorpay Checkout.');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5EAF0] bg-white shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#0B1B30] bg-[#0F233C] px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#60A5FA]" />
            <div>
              <h2 className="font-display text-base font-bold">
                Tax Invoice &amp; Settlement Desk
              </h2>
              <p className="text-[11px] text-slate-300">
                GLOBAL E-AUCTION PRIVATE LIMITED · Authorized Corporate Billing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {loading ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-6 text-center text-xs text-[#667085]">
              Generating GST invoice breakup and payment settlement reference...
            </div>
          ) : error && !transaction ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">
              {error}
            </div>
          ) : transaction ? (
            <>
              {/* Invoice Summary */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] font-bold text-[#1E4FD6]">
                      INVOICE NO: {transaction.invoiceNo} · REF: {transaction.referenceCode}
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-[#172B43]">
                      {target.title}
                    </h3>
                    <p className="text-xs text-[#667085]">{transaction.description}</p>
                  </div>
                  <span
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase ${
                      transaction.paymentStatus === 'verified'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {transaction.paymentStatus === 'verified' ? 'Paid & Verified' : 'Awaiting Settlement'}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[#E2E8F0] pt-3 text-xs">
                  <div>
                    <p className="text-[11px] text-[#667085]">Base Fee</p>
                    <p className="font-mono font-semibold text-[#172B43] tabular-nums">
                      {formatINR(transaction.baseAmountINR)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#667085]">GST (18%)</p>
                    <p className="font-mono font-semibold text-[#172B43] tabular-nums">
                      {formatINR(transaction.gstAmountINR)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#667085]">Total Payable</p>
                    <p className="font-mono text-base font-bold text-[#0F233C] tabular-nums">
                      {formatINR(transaction.totalAmountINR)}
                    </p>
                  </div>
                </div>
              </div>

              {successMsg && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <span>Payment Recorded</span>
                  </div>
                  <p className="mt-1">{successMsg}</p>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              {transaction.paymentStatus !== 'verified' && (
                <>
                  {/* Payment Method Selector */}
                  <div>
                    <p className="mb-2 text-xs font-bold text-[#172B43]">
                      Choose Settlement Method
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {paymentConfig.razorpayConfigured && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('Razorpay')}
                          className={`flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-semibold transition-all ${
                            paymentMethod === 'Razorpay'
                              ? 'border-[#1E4FD6] bg-[#1E4FD6]/5 text-[#1E4FD6]'
                              : 'border-[#E2E8F0] bg-white text-[#172B43] hover:bg-[#F4F6F9]'
                          }`}
                        >
                          <CreditCard className="h-4 w-4 shrink-0" />
                          <div>
                            <p>Razorpay Gateway</p>
                            <p className="text-[10px] font-normal text-[#667085]">
                              Cards / NetBanking / UPI
                            </p>
                          </div>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('NEFT_RTGS')}
                        className={`flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-semibold transition-all ${
                          paymentMethod === 'NEFT_RTGS'
                            ? 'border-[#1E4FD6] bg-[#1E4FD6]/5 text-[#1E4FD6]'
                            : 'border-[#E2E8F0] bg-white text-[#172B43] hover:bg-[#F4F6F9]'
                        }`}
                      >
                        <Landmark className="h-4 w-4 shrink-0" />
                        <div>
                          <p>Corporate NEFT / RTGS</p>
                          <p className="text-[10px] font-normal text-[#667085]">
                            UTR Verification
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('UPI')}
                        className={`flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-semibold transition-all ${
                          paymentMethod === 'UPI'
                            ? 'border-[#1E4FD6] bg-[#1E4FD6]/5 text-[#1E4FD6]'
                            : 'border-[#E2E8F0] bg-white text-[#172B43] hover:bg-[#F4F6F9]'
                        }`}
                      >
                        <Building2 className="h-4 w-4 shrink-0" />
                        <div>
                          <p>Corporate UPI</p>
                          <p className="text-[10px] font-normal text-[#667085]">
                            UTR / Transaction Ref
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Auto-renew toggle for memberships */}
                  {(target.targetType === 'plan' || target.targetType === 'campaign') && (
                    <label className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-xs text-[#172B43]">
                      <input
                        type="checkbox"
                        checked={autoRenew}
                        onChange={(e) => setAutoRenew(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-[#1E4FD6]"
                      />
                      <span>
                        Enable auto-renewal reminder before expiry ({transaction.expiresAt?.slice(0, 10) || '30 days'})
                      </span>
                    </label>
                  )}

                  {paymentMethod === 'Razorpay' && paymentConfig.razorpayConfigured ? (
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                      <p className="text-xs text-[#667085]">
                        Instant verification via Razorpay Checkout ({razorpayOrder ? `Order ${razorpayOrder.id}` : 'Initializing'}). Server verifies cryptographic signature before unlocking benefits.
                      </p>
                      <button
                        type="button"
                        onClick={handleRazorpayPay}
                        disabled={submitting}
                        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] px-5 text-xs font-semibold text-white hover:bg-[#1D48A8] disabled:opacity-60"
                      >
                        <CreditCard className="h-4 w-4" />
                        <span>
                          {submitting
                            ? 'Connecting Razorpay...'
                            : `Pay ${formatINR(transaction.totalAmountINR)} Now via Razorpay`}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={handleSubmitUtr}
                      className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-4"
                    >
                      <div className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-3 text-xs text-[#172B43]">
                        <p className="font-bold text-[#0F233C]">
                          GLOBAL E-AUCTION Settlement Bank &amp; UPI Details
                        </p>
                        <p className="mt-1 text-[#667085]">{paymentConfig.bankDetails}</p>
                        {paymentConfig.upiId && (
                          <p className="mt-1 font-mono text-[11px] font-semibold text-[#1E4FD6]">
                            UPI ID: {paymentConfig.upiId}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-[#667085]">
                          {paymentConfig.gstBillingNote}
                        </p>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#172B43]">
                          Bank UTR / NEFT / UPI Transaction Reference *
                        </label>
                        <input
                          type="text"
                          required
                          value={utrNumber}
                          onChange={(e) => setUtrNumber(e.target.value)}
                          placeholder="e.g. HDFC5202612049981 or UPI432098112"
                          className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-xs text-[#172B43] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-[#667085]">
                          Admin accounts verifies UTR before activating paid packages or releasing escrow orders.
                        </p>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0F233C] px-5 text-xs font-semibold text-white hover:bg-[#1E4FD6] disabled:opacity-60 whitespace-nowrap"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>{submitting ? 'Recording UTR...' : 'Submit Payment UTR'}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#172B43] hover:bg-[#F4F6F9]"
                >
                  Print GST Invoice
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-[#0F233C] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
                >
                  Done
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
