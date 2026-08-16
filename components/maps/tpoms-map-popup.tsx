'use client';

import {
  AlertTriangle,
  Building2,
  Home,
  MapPinned,
  ShieldAlert,
  UserRound,
} from 'lucide-react';

export type TpomsMapProperty = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  status: string;
  landlord: string;
  council: string;
  ward: string;
  localArea?: string;
  road: string;
  units: number;
  occupied: number;
  available: number;
  activeAlerts: number;
  activeOccupancies: number;
  verificationStatus?: string;
};

type Props = {
  property: TpomsMapProperty;
  onOpenDetails?: (property: TpomsMapProperty) => void;
};

export function TpomsMapPopup({ property, onOpenDetails }: Props) {
  const isAlert = property.status === 'ALERT';

  return (
  <div className="w-[285px] overflow-hidden rounded-[18px] bg-[var(--tp-card-row)] text-[#d7dddb] shadow-2xl">
  <div
  className={`px-4 py-3 ${
  isAlert ? 'bg-red-500/15' : 'bg-[#0d919c]/15'
  }`} > <div className="flex items-start justify-between gap-3">
  <div>
  <div className="text-sm font-black text-white">{property.name}</div>
  <div className="mt-1 text-xs text-[#9ca3af]">
  {property.council} - {property.ward}
  </div>
  </div>

  <span
  className={`rounded-full px-2 py-1 text-[10px] font-black ${
  isAlert
  ? 'bg-red-500/20 text-red-300'
  : property.status === 'OCCUPIED'
  ? 'bg-[#0d919c]/20 text-[#12d7e6]'
  : 'bg-[#59c86b]/20 text-[#59c86b]'
  }`} > {property.status}
  </span>
  </div>
  </div>

  <div className="space-y-3 p-4">
  <Info icon={<UserRound size={14} />} label="Landlord" value={property.landlord} />
  <Info icon={<MapPinned size={14} />} label="Road" value={property.road || '-'} />
  <Info icon={<Building2 size={14} />} label="Units" value={`${property.units}`} />

  <div className="grid grid-cols-3 gap-2">
  <Mini label="Occupied" value={property.occupied} tone="cyan" />
  <Mini label="Available" value={property.available} tone="green" />
  <Mini label="Alerts" value={property.activeAlerts} tone="red" />
  </div>

  {isAlert && (
  <div className="rounded-[14px] border border-red-500/20 bg-red-500/10 p-3">
  <div className="flex items-center gap-2 text-xs font-black text-red-300">
  <ShieldAlert size={14} />
  Compliance attention required
  </div>
  <p className="mt-1 text-[11px] leading-relaxed text-red-100/70">
  This property has active compliance alerts and may require
  verification or enforcement action.
  </p>
  </div>
  )}

  <button
  type="button"
  onClick={() => onOpenDetails?.(property)}
  className="mt-1 flex h-10 w-full items-center justify-center gap-2 rounded-[14px] bg-[#0d919c] text-xs font-black text-white hover:bg-[#0b828c]" > <Home size={14} />
  Open Property Intelligence
  </button>
  </div>
  </div>
  );
}

function Info({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
  <div className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-2 text-xs">
  <span className="flex items-center gap-2 text-[#9ca3af]">
  {icon}
  {label}
  </span>
  <span className="max-w-[160px] truncate text-right font-black text-white">
  {value}
  </span>
  </div>
  );
}

function Mini({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'cyan' | 'green' | 'red';
}) {
  const tones = {
  cyan: 'bg-[#0d919c]/15 text-[#12d7e6]',
  green: 'bg-[#59c86b]/15 text-[#59c86b]',
  red: 'bg-red-500/15 text-red-300',
  };

  return (
  <div className={`rounded-[13px] p-2 text-center ${tones[tone]}`}>
  <div className="text-sm font-black">{Number(value || 0).toLocaleString()}</div>
  <div className="mt-0.5 text-[10px] font-bold opacity-80">{label}</div>
  </div>
  );
}
