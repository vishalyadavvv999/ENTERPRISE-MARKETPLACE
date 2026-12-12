import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BuyerDashboard } from '../buyer/BuyerDashboard';
import { SellerDashboard } from '../seller/SellerDashboard';

const BUYER_ONLY_TABS = new Set(['browse', 'saved', 'saved_products', 'requirements', 'profile']);
const SELLER_ONLY_TABS = new Set(['post_product', 'my_listings', 'company_profile']);

export const DualPortalPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const resolveInitialMode = (): 'seller' | 'buyer' => {
    const explicitMode = searchParams.get('mode');
    if (explicitMode === 'buyer' || explicitMode === 'seller') return explicitMode;
    const tab = searchParams.get('tab') || '';
    if (BUYER_ONLY_TABS.has(tab)) return 'buyer';
    if (SELLER_ONLY_TABS.has(tab)) return 'seller';
    return 'seller';
  };

  const [mode, setMode] = useState<'seller' | 'buyer'>(resolveInitialMode);

  useEffect(() => {
    const explicitMode = searchParams.get('mode');
    const tab = searchParams.get('tab') || '';
    if (explicitMode === 'buyer' || explicitMode === 'seller') {
      setMode(explicitMode);
    } else if (BUYER_ONLY_TABS.has(tab)) {
      setMode('buyer');
    } else if (SELLER_ONLY_TABS.has(tab)) {
      setMode('seller');
    }
  }, [searchParams]);

  const handleModeSwitch = (nextMode: 'seller' | 'buyer') => {
    setMode(nextMode);
    const next = new URLSearchParams(searchParams);
    next.set('mode', nextMode);
    next.delete('tab');
    setSearchParams(next, { replace: true });
  };

  const workspaceSwitcher = (
    <div
      className="inline-flex items-center rounded-lg border border-[#E5EAF0] bg-[#F5F7FA] p-0.5"
      role="tablist"
      aria-label="Dual trade workspace mode"
    >
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'seller'}
        onClick={() => handleModeSwitch('seller')}
        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
          mode === 'seller'
            ? 'bg-[#2457C5] text-white'
            : 'text-[#667085] hover:text-[#10243A]'
        }`}
      >
        Seller Mode
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'buyer'}
        onClick={() => handleModeSwitch('buyer')}
        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
          mode === 'buyer'
            ? 'bg-[#2457C5] text-white'
            : 'text-[#667085] hover:text-[#10243A]'
        }`}
      >
        Buyer Mode
      </button>
    </div>
  );

  if (mode === 'buyer') {
    return (
      <BuyerDashboard
        portalTitleOverride="Buyer + Seller Portal"
        dualWorkspaceSwitcher={workspaceSwitcher}
      />
    );
  }

  return (
    <SellerDashboard
      portalTitleOverride="Buyer + Seller Portal"
      dualWorkspaceSwitcher={workspaceSwitcher}
    />
  );
};
