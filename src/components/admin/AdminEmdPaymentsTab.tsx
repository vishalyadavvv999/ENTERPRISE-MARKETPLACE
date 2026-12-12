import React, { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { EmdRecord, TransactionRecord } from '../../types';
import { formatDateShort, formatINR } from '../../utils/formatters';

interface AdminEmdPaymentsTabProps {
  emdRecords: EmdRecord[];
  transactions: TransactionRecord[];
  onUpdateEmdStatus: (
    emdId: string,
    status: EmdRecord['status'],
    notes?: string
  ) => Promise<EmdRecord>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminEmdPaymentsTab: React.FC<AdminEmdPaymentsTabProps> = ({
  emdRecords,
  transactions,
  onUpdateEmdStatus,
  onNotify,
  onError,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | EmdRecord['status']>('All');
  const [search, setSearch] = useState('');
  const [notesByEmd, setNotesByEmd] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredEmds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return emdRecords.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.referenceNo.toLowerCase().includes(q) ||
        r.companyName.toLowerCase().includes(q) ||
        r.auctionCode.toLowerCase().includes(q) ||
        r.auctionTitle.toLowerCase().includes(q)
      );
    });
  }, [emdRecords, statusFilter, search]);

  const handleAction = async (rec: EmdRecord, nextStatus: EmdRecord['status']) => {
    setBusyId(rec.id);
    try {
      const note = notesByEmd[rec.id] !== undefined ? notesByEmd[rec.id] : rec.notes;
      await onUpdateEmdStatus(rec.id, nextStatus, note);
      onNotify(`EMD ${rec.referenceNo} (${rec.companyName}) marked "${nextStatus}".`);
    } catch (err) {
      onError((err as { message?: string }).message || 'Unable to update EMD status.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Official Auction EMD Verification Ledger ({filteredEmds.length})
            </h2>
            <p className="text-xs text-[#667085]">
              Bidders must hold Verified Pre-Bid EMD before placing bids on Official E-Auction lots.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref no, company, lot code..."
              className="h-9 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] pl-9 pr-3 text-xs text-[#172B43] focus:border-[#2457C5] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {(['All', 'Pending', 'Verified', 'Refunded', 'Adjusted'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === status
                  ? 'border-[#10243A] bg-[#10243A] text-white'
                  : 'border-[#E5EAF0] bg-white text-[#172B43] hover:bg-[#F5F7FA]'
              }`}
            >
              {status} (
              {status === 'All'
                ? emdRecords.length
                : emdRecords.filter((r) => r.status === status).length}
              )
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5EAF0] text-xs text-[#667085]">
                <th className="pb-2.5 font-medium">Ref No &amp; Mode</th>
                <th className="pb-2.5 font-medium">Buyer Company</th>
                <th className="pb-2.5 font-medium">Lot</th>
                <th className="pb-2.5 font-medium">Status</th>
                <th className="pb-2.5 text-right font-medium">Amount</th>
                <th className="pb-2.5 font-medium pl-4">Admin Note</th>
                <th className="pb-2.5 text-right font-medium">Verification Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF0]">
              {filteredEmds.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-[#667085]">
                    No EMD deposit records found for this filter.
                  </td>
                </tr>
              ) : (
                filteredEmds.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-3">
                      <p className="font-mono text-xs font-semibold text-[#10243A]">
                        {r.referenceNo}
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        {r.paymentMode} · {formatDateShort(r.date)}
                      </p>
                    </td>
                    <td className="py-3 pr-3 text-xs font-medium text-[#172B43]">{r.companyName}</td>
                    <td className="py-3 pr-3">
                      <p className="font-mono text-xs font-semibold text-[#2457C5]">
                        {r.auctionCode}
                      </p>
                      <p className="max-w-[180px] truncate text-[11px] text-[#667085]">
                        {r.auctionTitle}
                      </p>
                    </td>
                    <td className="py-3 pr-3 text-xs font-semibold">
                      <span
                        className={
                          r.status === 'Verified'
                            ? 'text-emerald-700'
                            : r.status === 'Pending'
                            ? 'text-amber-700'
                            : r.status === 'Adjusted'
                            ? 'text-[#2457C5]'
                            : 'text-[#667085]'
                        }
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 text-right font-mono text-xs font-semibold text-[#10243A] tabular-nums">
                      {formatINR(r.amount)}
                    </td>
                    <td className="py-3 pl-4 pr-3">
                      <input
                        type="text"
                        value={notesByEmd[r.id] !== undefined ? notesByEmd[r.id] : r.notes || ''}
                        onChange={(e) =>
                          setNotesByEmd((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        placeholder="UTR / remarks..."
                        className="h-8 w-36 rounded-lg border border-[#E5EAF0] px-2 text-xs text-[#172B43]"
                      />
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {r.status !== 'Verified' && (
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => handleAction(r, 'Verified')}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#2457C5] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1D46A3] disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Verify</span>
                          </button>
                        )}
                        {r.status !== 'Adjusted' && (
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => handleAction(r, 'Adjusted')}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E5EAF0] px-2.5 py-1 text-xs font-medium text-[#172B43] hover:bg-[#F5F7FA] disabled:opacity-50"
                          >
                            <SlidersHorizontal className="h-3 w-3" />
                            <span>Adjust</span>
                          </button>
                        )}
                        {r.status !== 'Refunded' && (
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => handleAction(r, 'Refunded')}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E5EAF0] px-2.5 py-1 text-xs font-medium text-[#667085] hover:bg-[#F5F7FA] disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Refund</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <h2 className="mb-4 font-display text-lg font-bold text-[#10243A]">
          Official Auction Invoice Settlements ({transactions.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5EAF0] text-xs text-[#667085]">
                <th className="pb-2.5 font-medium">Invoice No</th>
                <th className="pb-2.5 font-medium">Buyer</th>
                <th className="pb-2.5 font-medium">Lot</th>
                <th className="pb-2.5 font-medium">Date</th>
                <th className="pb-2.5 font-medium">Status</th>
                <th className="pb-2.5 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF0]">
              {transactions.map((t) => (
                <tr key={t.id}>
                  <td className="py-3 font-mono text-xs font-semibold text-[#10243A]">
                    {t.invoiceNo}
                  </td>
                  <td className="py-3 text-xs text-[#172B43]">{t.companyName}</td>
                  <td className="py-3 font-mono text-xs text-[#2457C5]">{t.auctionCode}</td>
                  <td className="py-3 font-mono text-xs text-[#667085]">
                    {formatDateShort(t.date)}
                  </td>
                  <td className="py-3 text-xs text-[#172B43]">{t.status}</td>
                  <td className="py-3 text-right font-mono text-xs font-semibold text-[#10243A] tabular-nums">
                    {formatINR(t.totalAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
