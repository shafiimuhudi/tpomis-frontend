'use client';

import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Home,
  MapPinned,
  ShieldAlert,
  UserRound,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';

export type TpomsDrawerProperty = {
  id: string;
  name: string;
  type?: string;
  latitude: number;
  longitude: number;
  status: string;
  verificationStatus?: string;
  landlord: string;
  council: string;
  ward: string;
  localArea?: string;
  road: string;
  address?: string;
  units: number;
  occupied: number;
  available: number;
  activeOccupancies: number;
  activeAlerts: number;
};

type Props = {
  property: TpomsDrawerProperty | null;
  open: boolean;
  onClose: () => void;
};

export default function TpomsPropertyDrawer({ property, open, onClose }: Props) {
  const router = useRouter();

  if (!open || !property) return null;

  function goTo(path: string) {
  onClose();
  router.push(path);
  }

  const occupancyRate = property.units
  ? Math.round((property.occupied / property.units) * 100)
  : 0;

  return (
  <div className="fixed inset-0 z-[99998]">
  <button
  type="button"
  aria-label="Close property drawer overlay"
  onClick={onClose}
  className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
  />

  <aside className="absolute right-0 top-0 h-full w-full max-w-[520px] overflow-y-auto border-l border-white/[0.06] bg-[var(--tp-card-row)] shadow-[0_30px_100px_rgba(0,0,0,0.65)]">
  <div className="sticky top-0 z-10 border-b border-white/[0.06] bg-[var(--tp-card-surface)] px-6 py-5 backdrop-blur-xl">
  <div className="flex items-start justify-between gap-4">
  <div>
  <div className="text-xs font-black uppercase tracking-[0.24em] text-[#12d7e6]">
  Property Intelligence
  </div>
  <h2 className="mt-2 text-xl font-black leading-tight text-white">
  {property.name}
  </h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  {property.council} - {property.ward} - {property.road}
  </p>
  </div>

  <button
  type="button"
  onClick={onClose}
  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-white/[0.05] text-[#9ca3af] hover:text-white" > <X size={18} />
  </button>
  </div>

  <div className="mt-5 flex flex-wrap gap-2">
  <Badge
  label={property.status}
  tone={property.status === 'ALERT' ? 'red' : property.status === 'OCCUPIED' ? 'cyan' : 'green'}
  />
  <Badge label={property.verificationStatus || 'VERIFICATION'} tone="blue" />
  {property.activeAlerts > 0 && <Badge label={`${property.activeAlerts} ALERTS`} tone="red" />}
  </div>
  </div>

  <div className="space-y-5 p-6">
  <section className="grid grid-cols-2 gap-4">
  <Stat label="Units" value={property.units} icon={<Building2 size={18} />} tone="cyan" />
  <Stat label="Occupied" value={property.occupied} icon={<Home size={18} />} tone="green" />
  <Stat label="Available" value={property.available} icon={<CheckCircle2 size={18} />} tone="blue" />
  <Stat label="Alerts" value={property.activeAlerts} icon={<ShieldAlert size={18} />} tone="red" />
  </section>

  <section className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.04]">
  <div className="mb-4 flex items-center justify-between">
  <h3 className="text-sm font-black text-white">Occupancy Health</h3>
  <span className="text-sm font-black text-[#12d7e6]">{occupancyRate}%</span>
  </div>
  <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
  <div
  className="h-full rounded-full bg-[#0d919c]"
  style={{ width: `${Math.min(100, occupancyRate)}%` }}
  />
  </div>
  <p className="mt-3 text-xs leading-relaxed text-[#9ca3af]">
  Current occupancy rate based on units mapped to this property.
  </p>
  </section>

  <section className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.04]">
  <h3 className="mb-4 text-sm font-black text-white">Property Profile</h3>
  <div className="space-y-3">
  <Detail icon={<UserRound size={15} />} label="Landlord" value={property.landlord} />
  <Detail icon={<MapPinned size={15} />} label="Council" value={property.council} />
  <Detail icon={<MapPinned size={15} />} label="Ward" value={property.ward} />
  <Detail icon={<MapPinned size={15} />} label="Local Area" value={property.localArea || '-'} />
  <Detail icon={<MapPinned size={15} />} label="Road" value={property.road || '-'} />
  <Detail icon={<MapPinned size={15} />} label="Coordinates" value={`${property.latitude}, ${property.longitude}`} />
  </div>
  </section>

  {property.activeAlerts > 0 && (
  <section className="rounded-[22px] border border-red-500/20 bg-red-500/10 p-5">
  <div className="flex items-center gap-2 text-sm font-black text-red-300">
  <AlertTriangle size={18} />
  Compliance Attention
  </div>
  <p className="mt-2 text-sm leading-relaxed text-red-100/75">
  This property has active compliance alerts. Officers should verify
  occupancy status, landlord records, tenant linkage and inspection
  history before marking it compliant.
  </p>
  </section>
  )}

  <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
  <ActionButton label="Open Property Profile" onClick={() => goTo(`/properties/${property.id}`)} />
  <ActionButton label="View Occupancy" onClick={() => goTo(`/occupancy?propertyId=${property.id}`)} />
  <ActionButton label="Assign Inspection" onClick={() => goTo(`/inspections?mode=create&propertyId=${property.id}`)} />
  <ActionButton label="Create Alert" danger={property.activeAlerts > 0} onClick={() => goTo(`/compliance-alerts?mode=create&propertyId=${property.id}`)} />
  </section>
  </div>
  </aside>
  </div>
  );
}

function Badge({ label, tone }: { label: string; tone: 'cyan' | 'green' | 'red' | 'blue' }) {
  const tones = {
  cyan: 'bg-[#0d919c]/15 text-[#12d7e6]',
  green: 'bg-[#59c86b]/15 text-[#59c86b]',
  red: 'bg-red-500/15 text-red-300',
  blue: 'bg-[#02b4fa]/15 text-[#02b4fa]',
  };

  return (
  <span className={`rounded-full px-3 py-1 text-[11px] font-black ${tones[tone]}`}>
  {label}
  </span>
  );
}

function Stat({ label, value, icon, tone }: any) {
  const tones: any = {
  cyan: 'bg-[#0d919c]/15 text-[#12d7e6]',
  green: 'bg-[#59c86b]/15 text-[#59c86b]',
  blue: 'bg-[#02b4fa]/15 text-[#02b4fa]',
  red: 'bg-red-500/15 text-red-300',
  };

  return (
  <div className="rounded-[20px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.04]">
  <div className="flex items-center justify-between">
  <span className="text-xs text-[#9ca3af]">{label}</span>
  <span className={`flex h-9 w-9 items-center justify-center rounded-[13px] ${tones[tone]}`}>
  {icon}
  </span>
  </div>
  <div className="mt-3 text-2xl font-black text-white">{Number(value || 0).toLocaleString()}</div>
  </div>
  );
}

function Detail({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
  <div className="flex items-center justify-between gap-4 border-b border-white/[0.05] pb-3 text-sm last:border-b-0 last:pb-0">
  <span className="flex items-center gap-2 text-[#9ca3af]">
  {icon}
  {label}
  </span>
  <span className="max-w-[230px] truncate text-right font-black text-white">{value}</span>
  </div>
  );
}

function ActionButton({ label, danger, onClick }: { label: string; danger?: boolean; onClick?: () => void }) {
  return (
  <button
  type="button"
  onClick={onClick}
  className={`h-12 rounded-[16px] text-sm font-black transition ${
  danger
  ? 'bg-red-500/15 text-red-300 hover:bg-red-500/25'
  : 'bg-[#0d919c]/15 text-[#12d7e6] hover:bg-[#0d919c]/25'
  }`} > {label}
  </button>
  );
}
