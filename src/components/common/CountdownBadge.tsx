import React from 'react';
import { AuctionStatus } from '../../types';
import { CountdownTimer } from './CountdownTimer';

interface CountdownBadgeProps {
  targetIso: string;
  status: AuctionStatus;
  compact?: boolean;
}

export const CountdownBadge: React.FC<CountdownBadgeProps> = ({
  targetIso,
  status,
  compact = true,
}) => {
  return (
    <CountdownTimer
      targetDate={targetIso}
      status={status}
      variant={compact ? 'compact' : 'detailed'}
    />
  );
};
