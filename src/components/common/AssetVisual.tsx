import React, { useEffect, useState } from 'react';
import { VisualMotif } from '../../types';
import { useResolvedMediaUrl } from '../../services/mediaResolver';

interface AssetVisualProps {
  imageUrl?: string;
  title: string;
  motif: VisualMotif;
  auctionCode: string;
  hsnCode?: string;
  className?: string;
  priority?: boolean;
}

const MOTIF_STYLES: Record<
  VisualMotif,
  { accent: string; bg: string; gridStroke: string; code: string; label: string }
> = {
  machinery: {
    accent: '#2563EB',
    bg: 'from-slate-900 to-slate-800',
    gridStroke: 'rgba(148,163,184,0.16)',
    code: 'CNC / PRESS',
    label: 'Heavy Production Machinery',
  },
  ferrous: {
    accent: '#64748B',
    bg: 'from-slate-800 to-slate-900',
    gridStroke: 'rgba(148,163,184,0.14)',
    code: 'FE / HMS',
    label: 'Ferrous & Structural Steel',
  },
  copper: {
    accent: '#D97706',
    bg: 'from-stone-900 to-slate-900',
    gridStroke: 'rgba(217,119,6,0.18)',
    code: 'CU-99.9%',
    label: 'Electrolytic Copper Lot',
  },
  aluminium: {
    accent: '#38BDF8',
    bg: 'from-slate-800 to-slate-950',
    gridStroke: 'rgba(56,189,248,0.15)',
    code: 'AL-6063',
    label: 'Aluminium Extrusion & Ingot',
  },
  stainless: {
    accent: '#94A3B8',
    bg: 'from-slate-900 to-zinc-900',
    gridStroke: 'rgba(203,213,225,0.14)',
    code: 'SS-316L',
    label: 'Austenitic Stainless Alloy',
  },
  ewaste: {
    accent: '#10B981',
    bg: 'from-slate-900 to-emerald-950',
    gridStroke: 'rgba(16,185,129,0.16)',
    code: 'CPCB-EW',
    label: 'Authorized IT & PCB Lot',
  },
  electrical: {
    accent: '#2563EB',
    bg: 'from-slate-900 to-blue-950',
    gridStroke: 'rgba(59,130,246,0.18)',
    code: 'HT / kVA',
    label: 'Substation & Switchgear',
  },
  plant: {
    accent: '#3B82F6',
    bg: 'from-slate-900 to-slate-800',
    gridStroke: 'rgba(59,130,246,0.16)',
    code: 'TURNKEY',
    label: 'Complete Industrial Line',
  },
  surplus: {
    accent: '#6366F1',
    bg: 'from-slate-900 to-indigo-950',
    gridStroke: 'rgba(99,102,241,0.16)',
    code: 'OEM-MRO',
    label: 'Unused Surplus Inventory',
  },
  bank: {
    accent: '#0284C7',
    bg: 'from-slate-900 to-sky-950',
    gridStroke: 'rgba(14,165,233,0.16)',
    code: 'SARFAESI',
    label: 'Secured Recovery Asset',
  },
  property: {
    accent: '#0F766E',
    bg: 'from-slate-900 to-teal-950',
    gridStroke: 'rgba(20,184,166,0.16)',
    code: 'IND-PLOT',
    label: 'Industrial Shed & Land',
  },
  vehicles: {
    accent: '#EA580C',
    bg: 'from-slate-900 to-stone-900',
    gridStroke: 'rgba(234,88,12,0.16)',
    code: 'FLEET-CV',
    label: 'Commercial & Mining Fleet',
  },
  logistics: {
    accent: '#2563EB',
    bg: 'from-slate-800 to-slate-950',
    gridStroke: 'rgba(148,163,184,0.16)',
    code: 'MHE / LOG',
    label: 'Material Handling System',
  },
  plastic: {
    accent: '#0EA5E9',
    bg: 'from-slate-900 to-cyan-950',
    gridStroke: 'rgba(14,165,233,0.16)',
    code: 'HDPE / PP',
    label: 'Polymer & Regrind Bale',
  },
  cable: {
    accent: '#F59E0B',
    bg: 'from-slate-900 to-neutral-900',
    gridStroke: 'rgba(245,158,11,0.16)',
    code: 'XLPE-ARM',
    label: 'Armoured Power Cable Lot',
  },
  paper: {
    accent: '#CA8A04',
    bg: 'from-stone-900 to-slate-900',
    gridStroke: 'rgba(202,138,4,0.16)',
    code: 'OCC / KRAFT',
    label: 'Corrugated & Paper Bale Lot',
  },
  battery: {
    accent: '#16A34A',
    bg: 'from-slate-900 to-zinc-950',
    gridStroke: 'rgba(22,163,74,0.16)',
    code: 'PB-VRLA',
    label: 'Industrial Lead-Acid & UPS Bank',
  },
};

export const AssetVisual: React.FC<AssetVisualProps> = ({
  imageUrl,
  title,
  motif,
  auctionCode,
  hsnCode,
  className = '',
  priority = false,
}) => {
  const { resolvedUrl } = useResolvedMediaUrl(imageUrl);
  const [imgFailed, setImgFailed] = useState(false);
  const spec = MOTIF_STYLES[motif] || MOTIF_STYLES.machinery;

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl, imageUrl]);

  if (resolvedUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={resolvedUrl}
          alt={title}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden bg-gradient-to-br ${spec.bg} p-4 text-white ${className}`}
      role="img"
      aria-label={`${title} technical specification visual`}
    >
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id={`grid-${auctionCode}`}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke={spec.gridStroke}
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${auctionCode})`} />
        <circle
          cx="82%"
          cy="34%"
          r="54"
          fill="none"
          stroke={spec.accent}
          strokeOpacity="0.35"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
        <circle
          cx="82%"
          cy="34%"
          r="32"
          fill="none"
          stroke={spec.accent}
          strokeOpacity="0.6"
          strokeWidth="1.5"
        />
        <path
          d="M 62% 34% L 96% 34% M 82% 8% L 82% 62%"
          stroke={spec.accent}
          strokeOpacity="0.35"
          strokeWidth="1"
        />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-[11px] font-mono tracking-wider text-slate-300">
        <span>{auctionCode}</span>
        {hsnCode && <span>HSN {hsnCode}</span>}
      </div>

      <div className="relative z-10 mt-auto">
        <div
          className="mb-1.5 inline-block border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[11px] font-medium tracking-wider text-white"
        >
          {spec.code}
        </div>
        <p className="text-xs font-medium text-slate-300 line-clamp-1">{spec.label}</p>
      </div>
    </div>
  );
};
