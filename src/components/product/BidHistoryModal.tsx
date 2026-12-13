import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, CheckCircle2, Clock, Gavel, History, X } from 'lucide-react';
import { AuctionLot } from '../../types';
import { formatDateTime, formatINR } from '../../utils/formatters';

interface BidHistoryModalProps {
  lot: AuctionLot;
  isOpen: boolean;
  onClose: () => void;
}

export const BidHistoryModal: React.FC<BidHistoryModalProps> = ({
  lot,
  isOpen,
  onClose,
}) => {
  const [sortOrder, setSortOrder] = useState<'chronological' | 'newest'>('chronological');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const orderedBids = useMemo(() => {
    const asc = [...lot.bidHistory].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    const enriched = asc.map((bid, index) => {
      const priorAmount = index === 0 ? lot.startingPrice : asc[index - 1].amount;
      const incrementDelta = bid.amount - priorAmount;
      return {
        ...bid,
        sequence: index + 1,
        incrementDelta,
        isHighest: index === asc.length - 1,
      };
    });

    return sortOrder === 'chronological' ? enriched : [...enriched].reverse();
  }, [lot.bidHistory, lot.startingPrice, sortOrder]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bid-history-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-[#0F233C] px-6 py-4 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-xs text-[#F29D38]">
              <History className="h-3.5 w-3.5 shrink-0" />
              <span>{lot.auctionCode}</span>
              <span>·</span>
              <span>{lot.categoryName}</span>
            </div>
            <h2
              id="bid-history-modal-title"
              className="mt-1 truncate font-display text-lg font-bold text-white"
            >
              Bid History &amp; Audit Trail
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#9FB0C4]">{lot.title}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close bid history modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 gap-3 border-b border-[#E2E8F0] bg-[#F4F6F9] px-6 py-3.5 sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-medium text-[#64748B]">Starting Reserve Price</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
              {formatINR(lot.startingPrice)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#64748B]">Current Highest Bid (H1)</p>
            <p className="mt-0.5 font-mono text-sm font-bold text-[#1E4FD6] tabular-nums">
              {formatINR(lot.currentBid)}
            </p>
          </div>
          <div className="flex items-center justify-between sm:block">
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">Recorded Bids</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F233C] tabular-nums">
                {lot.bidHistory.length} entries
              </p>
            </div>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-6 py-3">
          <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
            <Clock className="h-3.5 w-3.5 text-[#64748B]" />
            <span>
              Showing {orderedBids.length} recorded{' '}
              {orderedBids.length === 1 ? 'bid' : 'bids'} with exact timestamps
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              setSortOrder((prev) => (prev === 'chronological' ? 'newest' : 'chronological'))
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F4F6F9]"
          >
            <ArrowDownUp className="h-3.5 w-3.5 text-[#1E4FD6]" />
            <span>
              {sortOrder === 'chronological'
                ? 'Order: Chronological (Oldest → Latest)'
                : 'Order: Latest → Oldest'}
            </span>
          </button>
        </div>

        {/* Scrollable Bid History Table */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {orderedBids.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Gavel className="h-8 w-8 text-[#64748B]" />
              <p className="mt-3 text-sm font-semibold text-[#0F233C]">
                No Bids Placed Yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#64748B]">
                Opening reserve price is set at {formatINR(lot.startingPrice)}. Place the first demo bid to start the bidding log.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                    <th className="pb-2.5 pr-3 font-semibold">Seq</th>
                    <th className="pb-2.5 pr-3 font-semibold">Bidder Code &amp; Entity</th>
                    <th className="pb-2.5 pr-3 font-semibold">Timestamp</th>
                    <th className="pb-2.5 pr-3 text-right font-semibold">Increment</th>
                    <th className="pb-2.5 text-right font-semibold">Bid Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {orderedBids.map((b) => (
                    <tr
                      key={b.id}
                      className={b.isHighest ? 'bg-[#1E4FD6]/5' : 'hover:bg-[#F4F6F9]'}
                    >
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-[#64748B] tabular-nums">
                        #{b.sequence}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#0F233C]">
                            {b.bidderCode}
                          </span>
                          {b.isHighest && (
                            <span className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#1E4FD6]">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>H1 Highest</span>
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#64748B]">{b.bidderCompany}</p>
                      </td>
                      <td className="py-3 pr-3 font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatDateTime(b.timestamp)}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {b.incrementDelta >= 0
                          ? `+${formatINR(b.incrementDelta)}`
                          : formatINR(b.incrementDelta)}
                      </td>
                      <td className="py-3 text-right font-mono text-sm font-bold text-[#0F233C] tabular-nums whitespace-nowrap">
                        {formatINR(b.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4 border-t border-[#E2E8F0] bg-[#F4F6F9] px-6 py-3.5">
          <p className="text-[11px] text-[#64748B]">
            {lot.isSampleData
              ? 'Sample demonstration bid log · Timestamps and bidder codes reflect simulated session entries.'
              : 'Verified bid audit trail recorded on Global E-Auction.'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#1E4FD6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1941B3]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
