import React from 'react';
import { Clock } from 'lucide-react';
import { useCountdown } from '../../hooks/useCountdown';
import { AuctionStatus } from '../../types';

export interface CountdownTimerProps {
  targetDate: string;
  status?: AuctionStatus;
  variant?: 'compact' | 'detailed';
  label?: string;
  surface?: 'light' | 'dark';
}

export const CountdownTimer: React.FC<CountdownTimerProps> = ({
  targetDate,
  status = 'live',
  variant = 'compact',
  label,
  surface = 'light',
}) => {
  const { days, hours, minutes, seconds, isExpired, formatted } =
    useCountdown(targetDate);

  const isClosed = status === 'completed' || (status === 'live' && isExpired);
  const isUrgent = status === 'live' && !isExpired && days === 0 && hours < 1;
  const isDark = surface === 'dark';

  if (status === 'pending_approval') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium tabular-nums ${
          isDark ? 'text-[#F29D38]' : 'text-amber-700'
        }`}
      >
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>Awaiting Approval</span>
      </span>
    );
  }

  if (variant === 'detailed') {
    if (isClosed) {
      return (
        <div
          className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 ${
            isDark
              ? 'border-white/15 bg-white/10 text-white'
              : 'border-[#E5EAF0] bg-white'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              isDark ? 'text-[#9FB0C4]' : 'text-[#667085]'
            }`}
          >
            <Clock className={`h-4 w-4 ${isDark ? 'text-[#9FB0C4]' : 'text-[#667085]'}`} />
            <span>{label || 'Auction Status'}</span>
          </span>
          <span
            className={`font-mono text-xs font-semibold ${
              isDark ? 'text-white' : 'text-[#172B43]'
            }`}
          >
            Bidding Closed
          </span>
        </div>
      );
    }

    const pad = (n: number) => String(n).padStart(2, '0');
    const units = [
      { key: 'Days', value: pad(days) },
      { key: 'Hours', value: pad(hours) },
      { key: 'Mins', value: pad(minutes) },
      { key: 'Secs', value: pad(seconds) },
    ];

    return (
      <div>
        {label && (
          <div className="mb-2.5 flex items-center justify-between text-xs">
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                isDark ? 'text-slate-200' : 'text-[#667085]'
              }`}
            >
              <Clock
                className={`h-3.5 w-3.5 ${
                  isUrgent
                    ? 'text-[#F29D38]'
                    : status === 'live'
                    ? isDark
                      ? 'text-[#F29D38]'
                      : 'text-[#2457C5]'
                    : isDark
                    ? 'text-[#9FB0C4]'
                    : 'text-[#667085]'
                }`}
              />
              <span>{label}</span>
            </span>
            {isUrgent && (
              <span
                className={`font-mono text-[11px] font-semibold ${
                  isDark ? 'text-[#F29D38]' : 'text-amber-700'
                }`}
              >
                Closing Soon
              </span>
            )}
          </div>
        )}

        <div
          className="grid grid-cols-4 gap-2"
          aria-label={`Time remaining: ${formatted}`}
        >
          {units.map((u) => (
            <div
              key={u.key}
              className={`flex flex-col items-center rounded-lg border py-2 ${
                isDark
                  ? 'border-white/15 bg-[#17324F]'
                  : 'border-[#E5EAF0] bg-white'
              }`}
            >
              <span
                className={`font-mono text-lg font-bold leading-none tabular-nums ${
                  isUrgent
                    ? 'text-[#F29D38]'
                    : isDark
                    ? 'text-white'
                    : 'text-[#10243A]'
                }`}
              >
                {u.value}
              </span>
              <span
                className={`mt-1 text-[10px] font-medium ${
                  isDark ? 'text-[#9FB0C4]' : 'text-[#667085]'
                }`}
              >
                {u.key}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Compact inline variant for marketplace cards & dashboard tables
  if (isClosed) {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[#667085] tabular-nums">
        <Clock className="h-3.5 w-3.5 shrink-0 text-[#667085]" />
        <span>Closed</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium tabular-nums ${
        isUrgent
          ? 'text-amber-700'
          : status === 'live'
          ? 'text-[#10243A]'
          : 'text-[#667085]'
      }`}
    >
      <Clock
        className={`h-3.5 w-3.5 shrink-0 ${
          isUrgent
            ? 'text-[#F29D38]'
            : status === 'live'
            ? 'text-[#2457C5]'
            : 'text-[#667085]'
        }`}
      />
      <span>
        {status === 'upcoming' ? 'Opens in ' : ''}
        {formatted}
      </span>
    </span>
  );
};
