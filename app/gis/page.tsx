'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Building2,
  Download,
  Eye,
  FileWarning,
  Home,
  MapPinned,
  Navigation,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';

import { apiFetch } from '@/lib/api';
import { getAuthUser, getToken, type AuthUser } from '@/lib/auth';
import { normalizeRole } from '@/lib/rbac/permissions';
import { TpomsAppShell } from '@/components/layout/tpoms-app-shell';
import TpomsMapFilters, {
  type GisFilterState,
  type GisLayerState,
} from '@/components/maps/tpoms-map-filters';

const TpomsLiveMap = dynamic(() => import('@/components/maps/tpoms-live-map'), {
  ssr: false,
  loading: () => (
  <div className="flex h-[720px] items-center justify-center bg-[var(--tp-card-surface)] text-sm font-bold text-[#9ca3af]">
  Loading GIS map...
  </div>
  ),
});

const TpomsPropertyDrawer = dynamic(
  () => import('@/components/maps/tpoms-property-drawer'),
  { ssr: false },
);

type GisOverview = {
  properties: number;
  units: number;
  occupiedUnits: number;
  availableUnits: number;
  reservedUnits: number;
  alerts: number;
  councils: number;
  wards: number;
  roads: number;
  occupancyRate: number;
  highRiskZones: number;
  inspections: number;
};

export type PropertyPoint = {
  id: string;
  name: string;
  type?: string;
  houseNumber?: string;
  latitude: number;
  longitude: number;
  status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'ALERT' | 'INSPECTION' | string;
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
  reserved: number;
  activeOccupancies: number;
  activeAlerts: number;
  activeInspections: number;
  riskScore: number;
  complianceStatus: string;
  inspectionStatus: string;
  monthlyRentMin: number;
  monthlyRentMax: number;
  whtCoverage: number;
  levyCoverage: number;
};

type UnitDotSummary = {
  available: number;
  reserved: number;
  occupied: number;
  risk: number;
  inspection: number;
};

const emptyOverview: GisOverview = {
  properties: 0,
  units: 0,
  occupiedUnits: 0,
  availableUnits: 0,
  reservedUnits: 0,
  alerts: 0,
  councils: 0,
  wards: 0,
  roads: 0,
  occupancyRate: 0,
  highRiskZones: 0,
  inspections: 0,
};

const defaultFilters: GisFilterState = {
  search: '',
  council: 'ALL',
  ward: 'ALL',
  localArea: 'ALL',
  road: 'ALL',
  status: 'ALL',
  propertyType: 'ALL',
  alertLevel: 'ALL',
};

const defaultLayers: GisLayerState = {
  properties: true,
  heatmap: false,
  complianceAlerts: false,
  illegalOccupancy: false,
  inspectionRoutes: false,
  densityZones: false,
};

// TPOMS GIS DEMO PERFORMANCE MODE
// The database can contain thousands of records. Rendering every Leaflet marker/circle at once
// can freeze the browser during stakeholder demos. Stats and filters still use the full data;
// only the map layer is capped and prioritized for smooth presentation.
const GIS_DEMO_MAP_LIMIT = 750;
const GIS_DEMO_FILTERED_MAP_LIMIT = 1200;

function getGisMapRenderItems(items: PropertyPoint[], filters: GisFilterState): PropertyPoint[] {
  const hasActiveFilter = Boolean(
    filters.search.trim() ||
      filters.council !== 'ALL' ||
      filters.ward !== 'ALL' ||
      filters.localArea !== 'ALL' ||
      filters.road !== 'ALL' ||
      filters.status !== 'ALL' ||
      filters.propertyType !== 'ALL' ||
      filters.alertLevel !== 'ALL',
  );

  const limit = hasActiveFilter ? GIS_DEMO_FILTERED_MAP_LIMIT : GIS_DEMO_MAP_LIMIT;
  if (items.length <= limit) return items;

  return [...items]
    .sort((a, b) => {
      const scoreA = Number(a.activeAlerts || 0) * 1000 + Number(a.activeInspections || 0) * 500 + Number(a.riskScore || 0) * 10 + Number(a.units || 0);
      const scoreB = Number(b.activeAlerts || 0) * 1000 + Number(b.activeInspections || 0) * 500 + Number(b.riskScore || 0) * 10 + Number(b.units || 0);
      return scoreB - scoreA;
    })
    .slice(0, limit);
}


export default function GisPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [overview, setOverview] = useState<GisOverview>(emptyOverview);
  const [properties, setProperties] = useState<PropertyPoint[]>([]);
  const [selected, setSelected] = useState<PropertyPoint | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickPanelOpen, setQuickPanelOpen] = useState(false);
  const [filters, setFilters] = useState<GisFilterState>(defaultFilters);
  const [layers, setLayers] = useState<GisLayerState>(defaultLayers);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const role = normalizeRole(user?.role);

  useEffect(() => {
  const token = getToken();
  const auth = getAuthUser();

  if (!token || !auth) {
  router.replace('/');
  return;
  }

  setUser({ ...auth, role: normalizeRole(auth.role) });
  }, [router]);

  useEffect(() => {
  const q = searchParams.get('search');
  if (q) updateFilters({ search: q });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
  if (user) loadGis();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const filterOptions = useMemo(() => {
  const councils = unique(properties.map((item) => item.council));
  const wards = unique(
  properties
  .filter((item) => filters.council === 'ALL' || item.council === filters.council)
  .map((item) => item.ward),
  );
  const localAreas = unique(
  properties
  .filter((item) => filters.council === 'ALL' || item.council === filters.council)
  .filter((item) => filters.ward === 'ALL' || item.ward === filters.ward)
  .map((item) => item.localArea || '-'),
  );
  const roads = unique(
  properties
  .filter((item) => filters.council === 'ALL' || item.council === filters.council)
  .filter((item) => filters.ward === 'ALL' || item.ward === filters.ward)
  .filter((item) => filters.localArea === 'ALL' || (item.localArea || '-') === filters.localArea)
  .map((item) => item.road || '-'),
  );
  const propertyTypes = unique(properties.map((item) => item.type || '-'));

  return { councils, wards, localAreas, roads, propertyTypes };
  }, [properties, filters.council, filters.ward, filters.localArea]);

  const filteredProperties = useMemo(() => {
  const q = filters.search.trim().toLowerCase();

  return properties.filter((item) => {
  const searchable = [
  item.name,
  item.houseNumber,
  item.landlord,
  item.council,
  item.ward,
  item.localArea,
  item.road,
  item.status,
  item.type,
  item.address,
  item.complianceStatus,
  item.inspectionStatus,
  ]
  .filter(Boolean)
  .join(' ')
  .toLowerCase();

  const matchesSearch = !q || searchable.includes(q);
  const matchesCouncil = filters.council === 'ALL' || item.council === filters.council;
  const matchesWard = filters.ward === 'ALL' || item.ward === filters.ward;
  const matchesLocalArea = filters.localArea === 'ALL' || (item.localArea || '-') === filters.localArea;
  const matchesRoad = filters.road === 'ALL' || (item.road || '-') === filters.road;

  const matchesStatus =
  filters.status === 'ALL' ||
  item.status === filters.status ||
  (filters.status === 'AVAILABLE' && item.available > 0) ||
  (filters.status === 'RESERVED' && item.reserved > 0) ||
  (filters.status === 'OCCUPIED' && item.occupied > 0) ||
  (filters.status === 'ALERT' && item.activeAlerts > 0);

  const matchesType = filters.propertyType === 'ALL' || (item.type || '-') === filters.propertyType;

  const matchesAlert =
  filters.alertLevel === 'ALL' ||
  (filters.alertLevel === 'WITH_ALERTS' && Number(item.activeAlerts || 0) > 0) ||
  (filters.alertLevel === 'NO_ALERTS' && Number(item.activeAlerts || 0) === 0);

  return (
  matchesSearch &&
  matchesCouncil &&
  matchesWard &&
  matchesLocalArea &&
  matchesRoad &&
  matchesStatus &&
  matchesType &&
  matchesAlert
  );
  });
  }, [properties, filters]);

  const liveOverview = useMemo(() => computeOverview(filteredProperties), [filteredProperties]);

  const mapRenderProperties = useMemo(
    () => getGisMapRenderItems(filteredProperties, filters),
    [filteredProperties, filters],
  );

  const topLocations = useMemo(() => {
  const grouped = new Map<string, { units: number; occupied: number; alerts: number; risk: number }>();

  filteredProperties.forEach((item) => {
  const key = item.council || item.ward || 'Unknown Location';
  const current = grouped.get(key) || { units: 0, occupied: 0, alerts: 0, risk: 0 };
  current.units += item.units;
  current.occupied += item.occupied;
  current.alerts += item.activeAlerts;
  current.risk = Math.max(current.risk, item.riskScore);
  grouped.set(key, current);
  });

  return Array.from(grouped.entries())
  .map(([name, value]) => ({
  name,
  units: value.units,
  rate: value.units ? Math.round((value.occupied / value.units) * 100) : 0,
  alerts: value.alerts,
  risk: value.risk,
  }))
  .sort((a, b) => b.units - a.units)
  .slice(0, 5);
  }, [filteredProperties]);

  const selectedUnitSummary = useMemo(() => getUnitDotSummary(selected), [selected]);

  function updateFilters(next: Partial<GisFilterState>) {
  setFilters((prev) => {
  const updated = { ...prev, ...next };

  if ('council' in next) {
  updated.ward = 'ALL';
  updated.localArea = 'ALL';
  updated.road = 'ALL';
  }

  if ('ward' in next) {
  updated.localArea = 'ALL';
  updated.road = 'ALL';
  }

  if ('localArea' in next) {
  updated.road = 'ALL';
  }

  return updated;
  });
  }

  async function loadGis() {
  setLoading(true);
  setNotice(null);

  try {
  const payload = await loadGisPayload();
  const { overview: nextOverview, properties: nextProperties } = normalizeGisPayload(payload);

  setOverview({
  ...emptyOverview,
  ...nextOverview,
  properties: nextOverview?.properties ?? nextProperties.length,
  });
  setProperties(nextProperties);
  } catch (error) {
  setNotice(
  error instanceof Error
  ? `GIS API error: ${error.message}`
  : 'GIS API error: failed to load property intelligence.',
  );
  setOverview(emptyOverview);
  setProperties([]);
  } finally {
  setLoading(false);
  }
  }

  async function loadGisPayload() {
  const endpoints = [
  '/gis/intelligence',
  '/properties/gis',
  '/gis/properties',
  '/properties',
  ];

  let lastError: unknown = null;

  for (const endpoint of endpoints) {
  try {
  const payload = await apiFetch<any>(endpoint);
  if (payload) return payload;
  } catch (error) {
  lastError = error;
  }
  }

  throw lastError instanceof Error ? lastError : new Error('Unable to load GIS intelligence.');
  }

  function exportCsv() {
  const header = [
  'Property',
  'Landlord',
  'Council',
  'Ward',
  'Local Area',
  'Road',
  'Status',
  'Units',
  'Available',
  'Reserved',
  'Occupied',
  'Alerts',
  'Inspections',
  'Risk Score',
  'WHT Coverage',
  'Levy Coverage',
  'Latitude',
  'Longitude',
  ];

  const rows = filteredProperties.map((item) => [
  item.name,
  item.landlord,
  item.council,
  item.ward,
  item.localArea || '',
  item.road,
  item.status,
  item.units,
  item.available,
  item.reserved,
  item.occupied,
  item.activeAlerts,
  item.activeInspections,
  item.riskScore,
  item.whtCoverage,
  item.levyCoverage,
  item.latitude,
  item.longitude,
  ]);

  const csv = [header, ...rows]
  .map((line) => line.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(','))
  .join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `tpoms-gis-intelligence-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
  }

  if (!user) {
  return (
  <main className="flex min-h-screen items-center justify-center bg-[var(--tp-shell-bg)] text-white">
  Loading...
  </main>
  );
  }

  return (
  <TpomsAppShell
  user={user}
  activePath="/gis"
  title="GIS Property Intelligence"
  subtitle={`Home > GIS - Property → Unit → Occupancy → Compliance → Inspection → Enforcement - ${role}`}
  actions={
  <div className="flex flex-wrap items-center gap-3">
  <button
  type="button"
  onClick={exportCsv}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)]" > <Download size={16} />
  Export CSV
  </button>

  <button
  onClick={loadGis}
  disabled={loading}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0b828c] disabled:opacity-60" > <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
  {loading ? 'Refreshing...' : 'Refresh'}
  </button>
  </div>
  } > <div className="space-y-6">
  {notice && (
  <div className="flex items-start gap-3 rounded-[20px] bg-red-500/10 p-5 text-sm text-red-200 ring-1 ring-red-500/20">
  <AlertTriangle className="mt-0.5 shrink-0 text-red-300" size={18} />
  <div>
  <div className="font-black">GIS data could not load.</div>
  <p className="mt-1 text-red-100/75">{notice}</p>
  </div>
  </div>
  )}

  <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-5">
  <StatCard title="Properties" value={liveOverview.properties || overview.properties} icon={<Building2 size={22} />} tone="cyan" />
  <StatCard title="Units" value={liveOverview.units || overview.units} icon={<Home size={22} />} tone="blue" />
  <StatCard title="Occupied" value={liveOverview.occupiedUnits || overview.occupiedUnits} icon={<MapPinned size={22} />} tone="green" />
  <StatCard title="Available" value={liveOverview.availableUnits || overview.availableUnits} icon={<Home size={22} />} tone="yellow" />
  <StatCard title="Open Alerts" value={liveOverview.alerts || overview.alerts} icon={<ShieldAlert size={22} />} tone="red" />
  </section>

  <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
  <MiniIntel title="Reserved Units" value={liveOverview.reservedUnits || overview.reservedUnits} />
  <MiniIntel title="Occupancy Rate" value={`${liveOverview.occupancyRate || overview.occupancyRate || 0}%`} />
  <MiniIntel title="High Risk Zones" value={liveOverview.highRiskZones || overview.highRiskZones} />
  <MiniIntel title="Active Inspections" value={liveOverview.inspections || overview.inspections} />
  </section>

  <TpomsMapFilters
  filters={filters}
  layers={layers}
  options={filterOptions}
  totalProperties={properties.length}
  visibleProperties={filteredProperties.length}
  onFilterChange={updateFilters}
  onLayerChange={(next) => setLayers((prev) => ({ ...prev, ...next }))}
  onReset={() => {
  setFilters(defaultFilters);
  setLayers(defaultLayers);
  setSelected(null);
  setDrawerOpen(false);
  setQuickPanelOpen(false);
  }}
  />

  <section className="overflow-hidden rounded-[26px] bg-[var(--tp-card-surface)] ring-1 ring-white/[0.05]">
  <div className="border-b border-white/[0.05] bg-[var(--tp-card-row)] p-5">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-base font-black text-white">National GIS Occupancy Command Map</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Live property intelligence, unit status, risk hotspots, inspection routes and enforcement visibility.
  </p>
  </div>

  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
  <div className="relative w-full sm:w-[420px]">
  <Search
  size={16}
  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#0d919c]"
  />

  <input
  value={filters.search}
  onChange={(event) => updateFilters({ search: event.target.value })}
  placeholder="Live search property, road, landlord..."
  className="h-11 w-full rounded-[16px] border border-white/[0.05] bg-[var(--tp-control-surface)] pl-11 pr-4 text-sm text-white outline-none placeholder:text-[#8f8f8f] focus:border-[#0d919c]/50"
  />
  </div>

  <div className="rounded-[14px] bg-[#0d919c]/15 px-4 py-2 text-xs font-black text-[#12d7e6]">
  {filteredProperties.length.toLocaleString()} visible / {properties.length.toLocaleString()} total
  </div>
  </div>
  </div>
  </div>

  <div className="grid xl:grid-cols-[minmax(0,1fr)_320px]">
  <div className="relative min-h-[720px]">
  <TpomsLiveMap
  properties={mapRenderProperties}
  selected={selected}
  layers={layers}
  onSelect={(property) => {
  const normalized = normalizePropertyPoint(property) || property;
  setSelected(normalized);
  setQuickPanelOpen(true);
  setDrawerOpen(false);
  }}
  />

  {quickPanelOpen && selected && (
  <MapSideQuickPanel
  property={selected}
  summary={selectedUnitSummary}
  onClose={() => setQuickPanelOpen(false)}
  onOpenDetails={() => {
  setQuickPanelOpen(false);
  setDrawerOpen(true);
  }}
  />
  )}
  </div>

  <LocationRankPanel locations={topLocations} />
  </div>
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <h2 className="text-lg font-black text-white">GIS Intelligence Flow</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  This page keeps our idea while making the logic production-ready for TPOMIS.
  </p>

  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {[
  'Property coordinates power GIS readiness and field verification.',
  'PropertyUnit statuses drive available, reserved and occupied layers.',
  'OccupancyRecord creates live movement and density intelligence.',
  'ComplianceAlert creates red risk rings and enforcement hotspots.',
  'Inspection creates purple operational routing and verification layers.',
  'Payments/WHT/Levy show revenue coverage and leakage risk.',
  'Click marker opens side intelligence panel, no bottom scrolling.',
  'Future Mapbox/Leaflet can replace map rendering without changing business logic.',
  ].map((item) => (
  <div key={item} className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm font-black text-white">
  {item}
  </div>
  ))}
  </div>
  </section>

  <TpomsPropertyDrawer
  property={selected}
  open={drawerOpen}
  onClose={() => setDrawerOpen(false)}
  />
  </div>
  </TpomsAppShell>
  );
}

function normalizeGisPayload(payload: any): { overview: Partial<GisOverview>; properties: PropertyPoint[] } {
  const source = payload?.items || payload?.data || payload?.properties || payload?.records || payload;

  const rawProperties = Array.isArray(source) ? source : [];
  const properties = rawProperties
  .map(normalizePropertyPoint)
  .filter((item): item is PropertyPoint => Boolean(item));

  const payloadStats = payload?.stats || payload?.overview || {};

  return {
  overview: {
  ...payloadStats,
  properties: payloadStats.properties ?? properties.length,
  units: payloadStats.units ?? properties.reduce((sum, item) => sum + item.units, 0),
  occupiedUnits: payloadStats.occupiedUnits ?? properties.reduce((sum, item) => sum + item.occupied, 0),
  availableUnits: payloadStats.availableUnits ?? properties.reduce((sum, item) => sum + item.available, 0),
  reservedUnits: payloadStats.reservedUnits ?? properties.reduce((sum, item) => sum + item.reserved, 0),
  alerts: payloadStats.alerts ?? payloadStats.openAlerts ?? properties.reduce((sum, item) => sum + item.activeAlerts, 0),
  inspections: payloadStats.inspections ?? payloadStats.activeInspections ?? properties.reduce((sum, item) => sum + item.activeInspections, 0),
  },
  properties,
  };
}

function normalizePropertyPoint(item: any): PropertyPoint | null {
  if (!item) return null;

  const latitude = Number(item.latitude ?? item.lat ?? -6.8);
  const longitude = Number(item.longitude ?? item.lng ?? item.lon ?? 39.28);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  const units = Number(item.units ?? item.totalUnits ?? item.unitCount ?? 0);
  const occupied = Number(item.occupied ?? item.occupiedUnits ?? 0);
  const available = Number(item.available ?? item.availableUnits ?? 0);
  const reserved = Number(item.reserved ?? item.reservedUnits ?? 0);
  const activeAlerts = Number(item.activeAlerts ?? item.alerts ?? item.openAlerts ?? 0);
  const activeInspections = Number(item.activeInspections ?? item.inspections ?? 0);
  const riskScore = Number(item.riskScore ?? calculateRiskScore(units, occupied, activeAlerts, activeInspections));

  const status = deriveStatus({
  status: item.status || item.occupancyStatus,
  available,
  reserved,
  occupied,
  activeAlerts,
  activeInspections,
  riskScore,
  });

  return {
  id: String(item.id ?? item.propertyId ?? cryptoSafeId()),
  name: item.name || item.propertyName || item.title || 'Unnamed property',
  type: item.type || item.propertyType || '-',
  houseNumber: item.houseNumber || item.plotNumber || '-',
  latitude,
  longitude,
  status,
  verificationStatus: item.verificationStatus || 'PENDING',
  landlord: item.landlord || item.landlordName || item.landlord?.fullName || 'Unknown landlord',
  council: item.council || item.councilName || item.council?.name || '-',
  ward: item.ward || item.wardName || item.ward?.name || '-',
  localArea: item.localArea || item.localAreaName || item.localArea?.name || '-',
  road: item.road || item.roadName || item.road?.name || '-',
  address: item.address || item.mapAddress || '-',
  units,
  occupied,
  available,
  reserved,
  activeOccupancies: Number(item.activeOccupancies ?? occupied),
  activeAlerts,
  activeInspections,
  riskScore,
  complianceStatus: item.complianceStatus || (riskScore >= 60 ? 'HIGH_RISK' : 'NORMAL'),
  inspectionStatus: item.inspectionStatus || (activeInspections > 0 ? 'PENDING' : 'NONE'),
  monthlyRentMin: Number(item.monthlyRentMin ?? item.minRent ?? 0),
  monthlyRentMax: Number(item.monthlyRentMax ?? item.maxRent ?? item.monthlyRent ?? 0),
  whtCoverage: Number(item.whtCoverage ?? 0),
  levyCoverage: Number(item.levyCoverage ?? 0),
  };
}

function deriveStatus(input: {
  status?: string;
  available: number;
  reserved: number;
  occupied: number;
  activeAlerts: number;
  activeInspections: number;
  riskScore: number;
}) {
  const current = String(input.status || '').toUpperCase();

  if (input.riskScore >= 60 || input.activeAlerts > 0 || current === 'ALERT') return 'ALERT';
  if (input.activeInspections > 0 || current === 'INSPECTION') return 'INSPECTION';
  if (input.reserved > 0 || current === 'RESERVED') return 'RESERVED';
  if (input.available > 0 || current === 'AVAILABLE') return 'AVAILABLE';
  if (input.occupied > 0 || current === 'OCCUPIED') return 'OCCUPIED';

  return current || 'AVAILABLE';
}

function calculateRiskScore(units: number, occupied: number, alerts: number, inspections: number) {
  let score = alerts * 20 + inspections * 10;
  if (units > 0 && occupied / units >= 0.9) score += 15;
  return Math.max(0, Math.min(100, score));
}

function computeOverview(items: PropertyPoint[]): GisOverview {
  const councils = unique(items.map((item) => item.council));
  const wards = unique(items.map((item) => item.ward));
  const roads = unique(items.map((item) => item.road));
  const units = items.reduce((sum, item) => sum + item.units, 0);
  const occupiedUnits = items.reduce((sum, item) => sum + item.occupied, 0);

  return {
  properties: items.length,
  units,
  occupiedUnits,
  availableUnits: items.reduce((sum, item) => sum + item.available, 0),
  reservedUnits: items.reduce((sum, item) => sum + item.reserved, 0),
  alerts: items.reduce((sum, item) => sum + item.activeAlerts, 0),
  councils: councils.length,
  wards: wards.length,
  roads: roads.length,
  occupancyRate: units ? Math.round((occupiedUnits / units) * 100) : 0,
  highRiskZones: items.filter((item) => item.riskScore >= 60).length,
  inspections: items.reduce((sum, item) => sum + item.activeInspections, 0),
  };
}

function getUnitDotSummary(property: PropertyPoint | null): UnitDotSummary {
  if (!property) {
  return { available: 0, reserved: 0, occupied: 0, risk: 0, inspection: 0 };
  }

  return {
  available: property.available,
  reserved: property.reserved,
  occupied: property.occupied,
  risk: property.riskScore >= 60 ? Math.max(1, property.activeAlerts) : 0,
  inspection: property.activeInspections,
  };
}

function unique(values: Array<string | undefined | null>) {
  return Array.from(
  new Set(
  values
  .map((item) => String(item || '').trim())
  .filter((item) => item && item !== '-'),
  ),
  ).sort((a, b) => a.localeCompare(b));
}

function cryptoSafeId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `gis-${Math.random().toString(36).slice(2)}`;
}

function StatCard({ title, value, icon, tone }: any) {
  const tones: any = {
  cyan: 'bg-[#00343a] text-[#12d7e6]',
  yellow: 'bg-[#3a3312] text-[#fedb33]',
  green: 'bg-[#12341a] text-[#59c86b]',
  red: 'bg-red-500/15 text-red-300',
  blue: 'bg-[#003149] text-[#02b4fa]',
  };

  return (
  <div className="rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start justify-between">
  <div>
  <p className="text-sm text-[#9ca3af]">{title}</p>
  <h2 className="mt-3 text-[28px] font-black text-white">
  {Number(value || 0).toLocaleString()}
  </h2>
  </div>

  <div className={`flex h-12 w-12 items-center justify-center rounded-[16px] ${tones[tone]}`}>
  {icon}
  </div>
  </div>
  </div>
  );
}

function MiniIntel({ title, value }: { title: string; value: React.ReactNode }) {
  return (
  <div className="rounded-[20px] bg-[var(--tp-card-surface)] p-4 ring-1 ring-white/[0.05]">
  <div className="text-xs font-black uppercase text-[#9fb8c9]">{title}</div>
  <div className="mt-2 text-2xl font-black text-white">{value}</div>
  </div>
  );
}

function MapSideQuickPanel({
  property,
  summary,
  onClose,
  onOpenDetails,
}: {
  property: PropertyPoint;
  summary: UnitDotSummary;
  onClose: () => void;
  onOpenDetails: () => void;
}) {
  return (
  <aside className="absolute right-5 top-5 z-[500] w-[350px] max-w-[calc(100%-40px)] rounded-[24px] bg-[var(--tp-overlay-surface)] p-5 text-white shadow-2xl ring-1 ring-[#12d7e6]/20 backdrop-blur-xl">
  <div className="flex items-start justify-between gap-4">
  <div>
  <h3 className="text-lg font-black">{property.name}</h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  {property.council} - {property.ward} - {property.road}
  </p>
  </div>

  <button
  type="button"
  onClick={onClose}
  className="rounded-xl bg-white/5 p-2 text-[#9ca3af] transition hover:bg-white/10 hover:text-white" > <X size={16} />
  </button>
  </div>

  <div className="mt-5 grid grid-cols-2 gap-3">
  <Info title="Units" value={property.units} />
  <Info title="Occupied" value={property.occupied} />
  <Info title="Available" value={property.available} />
  <Info title="Reserved" value={property.reserved} />
  </div>

  <div className="mt-4 rounded-[18px] bg-[var(--tp-card-row)] p-4">
  <div className="text-xs uppercase text-[#9ca3af]">Unit-level dot summary</div>
  <div className="mt-3 grid grid-cols-5 gap-2 text-center">
  <DotInfo color="bg-emerald-500" label="Avl" value={summary.available} />
  <DotInfo color="bg-orange-500" label="Res" value={summary.reserved} />
  <DotInfo color="bg-cyan-500" label="Occ" value={summary.occupied} />
  <DotInfo color="bg-red-500" label="Risk" value={summary.risk} />
  <DotInfo color="bg-purple-500" label="Insp" value={summary.inspection} />
  </div>
  </div>

  <div className="mt-4 grid grid-cols-2 gap-3">
  <Info title="Alerts" value={property.activeAlerts} />
  <Info title="Inspections" value={property.activeInspections} />
  <Info title="Risk Score" value={`${property.riskScore}%`} />
  <Info title="WHT" value={`${property.whtCoverage}%`} />
  </div>

  <div className="mt-4 rounded-[18px] bg-[var(--tp-card-row)] p-4">
  <div className="text-xs uppercase text-[#9ca3af]">Landlord</div>
  <div className="mt-1 font-black text-white">{property.landlord}</div>

  <div className="mt-3 text-xs uppercase text-[#9ca3af]">Rent Range</div>
  <div className="mt-1 font-black text-[#12d7e6]">
  TZS {Number(property.monthlyRentMin || 0).toLocaleString()} - TZS {Number(property.monthlyRentMax || 0).toLocaleString()}
  </div>
  </div>

  <div className="mt-4 grid gap-2">
  <PanelAction label="Open full property drawer" onClick={onOpenDetails} />
  <PanelAction label="Open occupancy registry" />
  <PanelAction label="Launch inspection workflow" />
  {property.riskScore >= 60 && <PanelAction label="Escalate enforcement" danger />}
  </div>
  </aside>
  );
}

function DotInfo({ color, label, value }: { color: string; label: string; value: number }) {
  return (
  <div className="rounded-xl bg-[var(--tp-card-surface)] p-2">
  <span className={`mx-auto block h-2.5 w-2.5 rounded-full ${color}`} />
  <div className="mt-1 text-[10px] text-[#9ca3af]">{label}</div>
  <div className="font-black text-white">{value}</div>
  </div>
  );
}

function Info({ title, value }: { title: string; value: React.ReactNode }) {
  return (
  <div className="rounded-[16px] bg-[var(--tp-card-row)] p-3">
  <div className="text-[10px] uppercase text-[#9ca3af]">{title}</div>
  <div className="mt-1 text-lg font-black text-white">{value}</div>
  </div>
  );
}

function PanelAction({
  label,
  danger = false,
  onClick,
}: {
  label: string;
  danger?: boolean;
  onClick?: () => void;
}) {
  return (
  <button
  type="button"
  onClick={onClick}
  className={`flex w-full items-center justify-between rounded-[16px] px-4 py-3 text-sm font-black transition ${
  danger ? 'bg-red-500/10 text-red-200 hover:bg-red-500/20' : 'bg-[var(--tp-card-row)] text-white hover:bg-[var(--tp-control-hover)]'
  }`} > {label}
  <Eye size={15} />
  </button>
  );
}

function LocationRankPanel({
  locations,
}: {
  locations: { name: string; units: number; rate: number; alerts: number; risk: number }[];
}) {
  return (
  <div className="border-t border-white/[0.06] bg-[var(--tp-card-surface)] p-5 xl:border-l xl:border-t-0">
  <div className="mb-5 flex items-center justify-between">
  <div>
  <h3 className="text-lg font-black text-white">Top Occupancy Locations</h3>
  <p className="mt-1 text-xs text-[#9ca3af]">Council/ward pressure ranking</p>
  </div>
  <Navigation className="text-[#12d7e6]" size={20} />
  </div>

  <div className="space-y-3">
  {locations.map((item) => (
  <div key={item.name} className="flex items-center justify-between rounded-[18px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div>
  <div className="font-black text-white">{shortName(item.name)}</div>
  <div className="mt-1 text-sm text-[#9ca3af]">{item.units.toLocaleString()} Units</div>
  {item.alerts > 0 && <div className="mt-1 text-xs font-bold text-red-300">{item.alerts} alert(s)</div>}
  </div>
  <ProgressRing value={Math.max(item.rate, item.risk)} risk={item.risk >= 60} />
  </div>
  ))}

  {!locations.length && (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-5 text-sm text-[#9ca3af]">
  No location records.
  </div>
  )}
  </div>
  </div>
  );
}

function ProgressRing({ value, risk }: { value: number; risk: boolean }) {
  const safe = Math.max(0, Math.min(100, Number(value || 0)));
  const deg = safe * 3.6;
  const color = risk ? '#ff5c3b' : safe >= 80 ? '#ff8467' : safe >= 60 ? '#ffd93d' : '#12a6b3';

  return (
  <div
  className="grid h-[62px] w-[62px] place-items-center rounded-full"
  style={{ background: `conic-gradient(${color} ${deg}deg, #2b2b2b ${deg}deg)` }} > <div className="grid h-[48px] w-[48px] place-items-center rounded-full bg-[var(--tp-card-row)] text-sm font-black text-white">
  {safe}%
  </div>
  </div>
  );
}

function shortName(name: string) {
  return name.replace(' MUNICIPAL COUNCIL', '').replace(' CITY COUNCIL', '').replace(' DISTRICT COUNCIL', '');
}
