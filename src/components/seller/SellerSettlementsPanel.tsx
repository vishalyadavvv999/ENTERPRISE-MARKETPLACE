import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  Building,
  CheckCircle2,
  Download,
  IndianRupee,
  Landmark,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { monetizationService } from '../../services/monetizationService';
import { RevenueTransaction, SellerEarningsSummary } from '../../types';
import {
  downloadTextFile,
  formatDateShort,
  formatDateTime,
  formatINR,
} from '../../utils/formatters';

interface SellerSettlementsPanelProps {
  myInvoices: RevenueTransaction[];
  onSettlePlatformInvoice: (tx: RevenueTransaction) => void;
}

export const SellerSettlementsPanel: React.FC<SellerSettlementsPanelProps> = ({
  myInvoices,
  onSettlePlatformInvoice,
}) => {
  const { user, updateBankAccount } = useAuth();
  const [earnings, setEarnings] = useState<SellerEarningsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Bank Account Form
  const [editingBank, setEditingBank] = useState(!user?.bankAccount);
  const [bankForm, setBankForm] = useState({
    accountHolderName: user?.bankAccount?.accountHolderName || user?.companyName || '',
    bankName: user?.bankAccount?.bankName || '',
    accountNumber: '',
    ifscCode: user?.bankAccount?.ifscCode || '',
    branchName: user?.bankAccount?.branchName || '',
    accountType: (user?.bankAccount?.accountType || 'current') as 'current' | 'savings',
    upiId: user?.bankAccount?.upiId || '',
  });
  const [savingBank, setSavingBank] = useState(false);
  const [bankFeedback, setBankFeedback] = useState('');
  const [bankError, setBankError] = useState('');

  // Payout Withdrawal Form
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutNotes, setPayoutNotes] = useState('');
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [payoutFeedback, setPayoutFeedback] = useState('');
  const [payoutError, setPayoutError] = useState('');

  const loadEarnings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await monetizationService.getSellerEarnings();
      setEarnings(data);
    } catch (err) {
      setError((err as { message?: string }).message || 'Unable to load earnings ledger.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEarnings();
  }, [loadEarnings]);

  useEffect(() => {
    if (user?.bankAccount) {
      setBankForm((prev) => ({
        ...prev,
        accountHolderName: user.bankAccount!.accountHolderName,
        bankName: user.bankAccount!.bankName,
        ifscCode: user.bankAccount!.ifscCode,
        branchName: user.bankAccount!.branchName || '',
        accountType: user.bankAccount!.accountType || 'current',
        upiId: user.bankAccount!.upiId || '',
      }));
      setEditingBank(false);
    }
  }, [user?.bankAccount]);

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setBankError('');
    setBankFeedback('');

    const ifsc = bankForm.ifscCode.trim().toUpperCase();
    const acctDigits = bankForm.accountNumber.replace(/\s+/g, '');

    if (bankForm.accountHolderName.trim().length < 3 || bankForm.bankName.trim().length < 3) {
      setBankError('Account holder name and bank name are required.');
      return;
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
      setBankError('Enter a valid 11-character IFSC code (e.g., HDFC0001234).');
      return;
    }
    if (!user?.bankAccount && !/^\d{9,18}$/.test(acctDigits)) {
      setBankError('Bank account number must be 9 to 18 digits.');
      return;
    }
    if (acctDigits && !/^\d{9,18}$/.test(acctDigits)) {
      setBankError('New bank account number must be 9 to 18 digits.');
      return;
    }

    setSavingBank(true);
    try {
      await updateBankAccount({
        accountHolderName: bankForm.accountHolderName.trim(),
        bankName: bankForm.bankName.trim(),
        ...(acctDigits ? { accountNumber: acctDigits } : {}),
        ifscCode: ifsc,
        branchName: bankForm.branchName.trim(),
        accountType: bankForm.accountType,
        upiId: bankForm.upiId.trim(),
      });
      setBankFeedback('Settlement bank account saved and linked to your Seller ID.');
      setBankForm((prev) => ({ ...prev, accountNumber: '' }));
      setEditingBank(false);
    } catch (err) {
      setBankError((err as { message?: string }).message || 'Unable to save bank account.');
    } finally {
      setSavingBank(false);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutError('');
    setPayoutFeedback('');
    const amt = Math.round(Number(payoutAmount || 0));
    if (!Number.isFinite(amt) || amt < 100) {
      setPayoutError('Minimum settlement withdrawal is ₹100.');
      return;
    }
    setRequestingPayout(true);
    try {
      const res = await monetizationService.requestSellerPayout({
        amountINR: amt,
        notes: payoutNotes.trim() || undefined,
      });
      setEarnings(res.earnings);
      setPayoutFeedback(
        `Settlement payout ${res.payout.payoutCode} for ${formatINR(res.payout.amountINR)} queued to ${res.payout.bankName} (${res.payout.accountNumberMasked}).`
      );
      setPayoutAmount('');
      setPayoutNotes('');
    } catch (err) {
      setPayoutError((err as { message?: string }).message || 'Unable to submit payout request.');
    } finally {
      setRequestingPayout(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Financial KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Gross Verified Sales
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0F233C] tabular-nums">
            {formatINR(earnings?.grossVerifiedSalesINR || 0)}
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            {earnings?.verifiedOrdersCount || 0} verified orders · GST{' '}
            {formatINR(earnings?.gstCollectedINR || 0)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Net Seller Earnings
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {formatINR(earnings?.netVerifiedEarningsINR || 0)}
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            Platform Fees: {formatINR(earnings?.platformFeesINR || 0)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Pending Escrow Orders
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {formatINR(earnings?.pendingEscrowINR || 0)}
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            {earnings?.pendingOrdersCount || 0} active orders awaiting buyer settlement
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Withdrawable Balance
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#1E4FD6] tabular-nums">
            {formatINR(earnings?.availableBalanceINR || 0)}
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            Settled: {formatINR(earnings?.totalSettledPayoutsINR || 0)}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Bank Account & Request Payout Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Corporate Settlement Bank Account */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-[#1E4FD6]" />
              <h3 className="font-display text-base font-bold text-[#0F233C]">
                Verified Corporate Bank Account (NEFT / RTGS Payouts)
              </h3>
            </div>
            {user?.bankAccount && !editingBank && (
              <button
                type="button"
                onClick={() => setEditingBank(true)}
                className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
              >
                Edit Bank Details
              </button>
            )}
          </div>

          {bankFeedback && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{bankFeedback}</span>
            </div>
          )}

          {!editingBank && user?.bankAccount ? (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-4 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-[11px] uppercase text-[#64748B]">Account Holder</p>
                  <p className="mt-0.5 font-bold text-[#0F233C]">
                    {user.bankAccount.accountHolderName}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase text-[#64748B]">Bank &amp; Branch</p>
                  <p className="mt-0.5 font-semibold text-[#0F233C]">
                    {user.bankAccount.bankName}
                    {user.bankAccount.branchName ? ` · ${user.bankAccount.branchName}` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase text-[#64748B]">
                    Account Number ({user.bankAccount.accountType.toUpperCase()})
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#0F233C] tabular-nums">
                    {user.bankAccount.accountNumberMasked}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase text-[#64748B]">IFSC Code</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#1E4FD6]">
                    {user.bankAccount.ifscCode}
                  </p>
                </div>
                {user.bankAccount.upiId && (
                  <div className="sm:col-span-2">
                    <p className="text-[11px] uppercase text-[#64748B]">Corporate UPI ID</p>
                    <p className="mt-0.5 font-mono font-semibold text-[#0F233C]">
                      {user.bankAccount.upiId}
                    </p>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
                <span>
                  Account number is masked on client views for financial security. Full details are securely retained for NEFT settlement.
                </span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveBank} className="mt-4 space-y-3">
              {bankError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {bankError}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0F233C]">
                    Account Holder / Beneficiary Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={bankForm.accountHolderName}
                    onChange={(e) =>
                      setBankForm((p) => ({ ...p, accountHolderName: e.target.value }))
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F233C]">
                    Bank Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={bankForm.bankName}
                    onChange={(e) => setBankForm((p) => ({ ...p, bankName: e.target.value }))}
                    placeholder="e.g. HDFC Bank / State Bank of India"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F233C]">
                    Account Number {user?.bankAccount ? '(Leave blank to keep existing)' : '*'}
                  </label>
                  <input
                    type="text"
                    required={!user?.bankAccount}
                    value={bankForm.accountNumber}
                    onChange={(e) =>
                      setBankForm((p) => ({ ...p, accountNumber: e.target.value }))
                    }
                    placeholder={
                      user?.bankAccount
                        ? `Current: ${user.bankAccount.accountNumberMasked}`
                        : '9 to 18 digits'
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F233C]">
                    IFSC Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={bankForm.ifscCode}
                    onChange={(e) =>
                      setBankForm((p) => ({ ...p, ifscCode: e.target.value.toUpperCase() }))
                    }
                    placeholder="e.g. HDFC0001234"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F233C]">
                    Branch City / Name
                  </label>
                  <input
                    type="text"
                    value={bankForm.branchName}
                    onChange={(e) =>
                      setBankForm((p) => ({ ...p, branchName: e.target.value }))
                    }
                    placeholder="e.g. Chakan MIDC, Pune"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F233C]">
                    Account Type
                  </label>
                  <select
                    value={bankForm.accountType}
                    onChange={(e) =>
                      setBankForm((p) => ({
                        ...p,
                        accountType: e.target.value === 'savings' ? 'savings' : 'current',
                      }))
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  >
                    <option value="current">Current Account (Corporate)</option>
                    <option value="savings">Savings Account (Proprietor)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#0F233C]">
                    Corporate UPI ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={bankForm.upiId}
                    onChange={(e) => setBankForm((p) => ({ ...p, upiId: e.target.value }))}
                    placeholder="e.g. company@hdfcbank"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="submit"
                  disabled={savingBank}
                  className="h-9 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white hover:bg-[#183FA8] disabled:opacity-60"
                >
                  {savingBank ? 'Saving Bank Details...' : 'Save Settlement Bank Account'}
                </button>
                {user?.bankAccount && (
                  <button
                    type="button"
                    onClick={() => setEditingBank(false)}
                    className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F233C] hover:bg-[#F4F6F9]"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}
        </div>

        {/* Request Settlement Payout */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <ArrowDownToLine className="h-4 w-4 text-[#1E4FD6]" />
              <h3 className="font-display text-base font-bold text-[#0F233C]">
                Request Settlement Payout
              </h3>
            </div>
            <button
              type="button"
              onClick={loadEarnings}
              disabled={loading}
              aria-label="Refresh ledger"
              className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#64748B] hover:border-[#1E4FD6] hover:text-[#0F233C]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-4">
            <p className="text-[11px] font-semibold uppercase text-[#64748B]">
              Available for NEFT Withdrawal
            </p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="font-mono text-2xl font-bold text-[#0F233C] tabular-nums">
                {formatINR(earnings?.availableBalanceINR || 0)}
              </span>
              {(earnings?.availableBalanceINR || 0) >= 100 && (
                <button
                  type="button"
                  onClick={() => setPayoutAmount(String(earnings?.availableBalanceINR || 0))}
                  className="rounded-md border border-[#1E4FD6]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1E4FD6] hover:bg-blue-50"
                >
                  Use Max
                </button>
              )}
            </div>
          </div>

          {payoutFeedback && (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {payoutFeedback}
            </div>
          )}
          {payoutError && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {payoutError}
            </div>
          )}

          <form onSubmit={handleRequestPayout} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">
                Withdrawal Amount (INR ₹)
              </label>
              <input
                type="number"
                min={100}
                max={earnings?.availableBalanceINR || undefined}
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                placeholder="Min ₹100"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F233C]">
                Remittance Remarks (Optional)
              </label>
              <input
                type="text"
                value={payoutNotes}
                onChange={(e) => setPayoutNotes(e.target.value)}
                placeholder="e.g. Monthly machinery settlement"
                className="mt-1 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={
                requestingPayout ||
                !user?.bankAccount ||
                (earnings?.availableBalanceINR || 0) < 100
              }
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F233C] px-4 text-xs font-semibold text-white hover:bg-[#1E4FD6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <IndianRupee className="h-3.5 w-3.5" />
              <span>
                {!user?.bankAccount
                  ? 'Save Bank Account First'
                  : requestingPayout
                  ? 'Submitting Payout...'
                  : 'Request NEFT Settlement'}
              </span>
            </button>
          </form>
        </div>
      </div>

      {/* Payout History */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <div className="mb-4 flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
          <Building className="h-4 w-4 text-[#1E4FD6]" />
          <h3 className="font-display text-base font-bold text-[#0F233C]">
            Settlement Payout History ({earnings?.payouts.length || 0})
          </h3>
        </div>
        {!earnings || earnings.payouts.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#64748B]">
            No settlement payout requests submitted yet. Once buyer orders are payment-verified, available earnings can be withdrawn to your linked corporate bank account.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F4F6F9] text-[11px] font-bold uppercase text-[#64748B]">
                  <th className="px-3 py-2.5">Payout Ref</th>
                  <th className="px-3 py-2.5">Destination Account</th>
                  <th className="px-3 py-2.5">Amount</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Requested On</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {earnings.payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-3 font-mono font-bold text-[#1E4FD6]">
                      {p.payoutCode}
                    </td>
                    <td className="px-3 py-3 text-[#0F233C]">
                      {p.bankName} · <span className="font-mono">{p.accountNumberMasked}</span> (
                      {p.ifscCode})
                    </td>
                    <td className="px-3 py-3 font-mono font-bold text-[#0F233C] tabular-nums">
                      {formatINR(p.amountINR)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          p.status === 'settled'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : p.status === 'rejected'
                            ? 'border-red-200 bg-red-50 text-red-700'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-[#64748B] tabular-nums">
                      {formatDateTime(p.requestedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Earnings & Platform Invoices */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <h3 className="border-b border-[#E2E8F0] pb-3 font-display text-base font-bold text-[#0F233C]">
            Order Sales Settlement Ledger ({earnings?.orders.length || 0})
          </h3>
          {!earnings || earnings.orders.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B]">
              No marketplace sales orders recorded yet.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#E2E8F0]">
              {earnings.orders.map((ord) => (
                <div key={ord.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-[#0F233C]">
                      {ord.orderCode} · {ord.buyerCompany}
                    </p>
                    <p className="truncate text-[#64748B]">{ord.listingTitle}</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                      Subtotal {formatINR(ord.subtotalINR)} + GST {formatINR(ord.gstAmountINR)} −
                      Fee {formatINR(ord.platformFeeINR)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-bold text-[#0F233C] tabular-nums">
                      {formatINR(ord.subtotalINR + ord.gstAmountINR - ord.platformFeeINR)}
                    </p>
                    <span
                      className={`mt-1 inline-block rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        ord.paymentStatus === 'verified'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {ord.paymentStatus}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <h3 className="border-b border-[#E2E8F0] pb-3 font-display text-base font-bold text-[#0F233C]">
            Platform Membership &amp; Promotion Invoices ({myInvoices.length})
          </h3>
          {myInvoices.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B]">
              No platform subscription or listing promotion invoices generated yet.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#E2E8F0]">
              {myInvoices.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-[#1E4FD6]">{inv.invoiceNo}</p>
                    <p className="truncate font-medium text-[#0F233C]">{inv.description}</p>
                    <p className="text-[11px] text-[#64748B] tabular-nums">
                      {formatDateShort(inv.createdAt)} · {formatINR(inv.totalAmountINR)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {inv.paymentStatus === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => onSettlePlatformInvoice(inv)}
                        className="rounded-lg bg-[#1E4FD6] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#183FA8]"
                      >
                        Pay / UTR
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            `${inv.invoiceNo.replace(/\//g, '-')}.txt`,
                            [
                              'GLOBAL E-AUCTION PRIVATE LIMITED — COMMERCIAL GST TAX INVOICE',
                              `Invoice No: ${inv.invoiceNo}`,
                              `Customer: ${inv.customerCompany} (${inv.customerEmail})`,
                              `Description: ${inv.description}`,
                              `Reference: ${inv.referenceCode}`,
                              `Base Amount: ${formatINR(inv.baseAmountINR)}`,
                              `GST (18%): ${formatINR(inv.gstAmountINR)}`,
                              `Total Paid: ${formatINR(inv.totalAmountINR)}`,
                              `Method: ${inv.paymentMethod}${inv.utrNumber ? ` · UTR ${inv.utrNumber}` : ''}`,
                              `Date: ${formatDateTime(inv.createdAt)}`,
                            ].join('\n')
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 py-1.5 font-semibold text-[#0F233C] hover:border-[#1E4FD6]"
                      >
                        <Download className="h-3 w-3" />
                        <span>GST Slip</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
