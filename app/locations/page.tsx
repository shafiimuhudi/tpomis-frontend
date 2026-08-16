"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronUp,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  Search,
  Trees,
  X,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";

type Meta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

type RoadNode = {
  id: string;
  name: string;
  code?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  mapAddress?: string | null;
};

type LocalAreaNode = {
  id: string;
  name: string;
  code?: string | null;
  roads?: RoadNode[];
};

type WardNode = {
  id: string;
  name: string;
  code?: string | null;
  localAreas?: LocalAreaNode[];
};

type CouncilNode = {
  id: string;
  name: string;
  code?: string | null;
  wards?: WardNode[];
};

type RegionNode = {
  id: string;
  name: string;
  code?: string | null;
  councils?: CouncilNode[];
};

type FlatLocationRow = {
  id: string;
  region: string;
  council: string;
  ward: string;
  localArea: string;
  road: string;
  code?: string | null;
  mapAddress?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
};


type RoadForm = {
  name: string;
  code: string;
  regionId: string;
  councilId: string;
  wardId: string;
  localAreaId: string;
  latitude: string;
  longitude: string;
  mapAddress: string;
};

const roadInitialForm: RoadForm = {
  name: "",
  code: "",
  regionId: "",
  councilId: "",
  wardId: "",
  localAreaId: "",
  latitude: "",
  longitude: "",
  mapAddress: "",
};

const pageSize = 8;

const emptyMeta: Meta = {
  page: 1,
  limit: pageSize,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

export default function LocationsPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [regions, setRegions] = useState<RegionNode[]>([]);
  const [rows, setRows] = useState<FlatLocationRow[]>([]);
  const [meta, setMeta] = useState<Meta>(emptyMeta);

  const [search, setSearch] = useState("");
  const [selectedCouncil, setSelectedCouncil] = useState("ALL");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const [loading, setLoading] = useState(false);
  const [creatingRoad, setCreatingRoad] = useState(false);
  const [showRoadModal, setShowRoadModal] = useState(false);
  const [roadForm, setRoadForm] = useState<RoadForm>(roadInitialForm);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
  const token = getToken();
  const auth = getAuthUser();

  if (!token || !auth) {
  router.replace("/");
  return;
  }

  setUser(auth);
  }, [router]);

  useEffect(() => {
  if (!user) return;
  load();
  }, [user]);

  useEffect(() => {
  setPage(1);
  }, [search, selectedCouncil]);

  const flatRows = useMemo(() => flattenLocations(regions), [regions]);

  const councils = useMemo(() => {
  const list = regions.flatMap((region) => region.councils || []);
  return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [regions]);

  const canManageRoads = useMemo(() => {
  const role = String(user?.role || "")
  .trim()
  .toUpperCase()
  .replace(/\s+/g, "_");

  return [
  "SUPER_ADMIN",
  "NATIONAL_ADMIN",
  "REGIONAL_OFFICER",
  "DISTRICT_OFFICER",
  "COUNCIL_OFFICER",
  "REGISTRY_OFFICER",
  "FIELD_OFFICER",
  "DATA_ENTRY_CLERK",
  "LANDLORD",
  ].includes(role);
  }, [user]);

  const filteredRows = useMemo(() => {
  const q = search.trim().toLowerCase();

  return flatRows.filter((row) => {
  const matchesSearch =
  !q ||
  [
  row.region,
  row.council,
  row.ward,
  row.localArea,
  row.road,
  row.code || "",
  row.mapAddress || "",
  ]
  .join(" ")
  .toLowerCase()
  .includes(q);

  const matchesCouncil = selectedCouncil === "ALL" || row.council === selectedCouncil;

  return matchesSearch && matchesCouncil;
  });
  }, [flatRows, search, selectedCouncil]);

  useEffect(() => {
  const total = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = (safePage - 1) * pageSize;

  setRows(filteredRows.slice(start, start + pageSize));
  setMeta({
  page: safePage,
  limit: pageSize,
  total,
  totalPages,
  hasNextPage: safePage < totalPages,
  hasPreviousPage: safePage > 1,
  });
  }, [filteredRows, page]);

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const payload = await loadLocationsPayload();
  const normalized = normalizeLocationPayload(payload);

  setRegions(normalized);

  const defaultExpanded: Record<string, boolean> = {};
  normalized.forEach((region) => {
  defaultExpanded[`region-${region.id}`] = true;
  (region.councils || []).slice(0, 2).forEach((council) => {
  defaultExpanded[`council-${council.id}`] = true;
  });
  });
  setExpanded(defaultExpanded);
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load locations.",
  });
  setRegions([]);
  setRows([]);
  setMeta(emptyMeta);
  } finally {
  setLoading(false);
  }
  }

  async function submitRoad() {
  const name = roadForm.name.trim();

  if (!roadForm.localAreaId) {
  setNotice({ type: "error", text: "Select Region, Council, Ward and Area / Mtaa before adding a road." });
  return;
  }

  if (!name) {
  setNotice({ type: "error", text: "Road / Street name is required." });
  return;
  }

  setCreatingRoad(true);
  setNotice(null);

  try {
  const payload = await apiFetch<any>("/locations/roads", {
  method: "POST",
  body: JSON.stringify({
  name,
  code: roadForm.code.trim() || undefined,
  localAreaId: roadForm.localAreaId,
  latitude: roadForm.latitude.trim() || undefined,
  longitude: roadForm.longitude.trim() || undefined,
  mapAddress: roadForm.mapAddress.trim() || undefined,
  }),
  });

  const duplicateWarning = Array.isArray(payload?.duplicateWarning) && payload.duplicateWarning.length
  ? ` Similar existing record(s): ${payload.duplicateWarning.map((item: any) => item.name).join(", ")}.`
  : "";

  setNotice({
  type: "success",
  text: `${payload?.message || "Road / Street added successfully."}${duplicateWarning}`,
  });
  setRoadForm(roadInitialForm);
  setShowRoadModal(false);
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to add road/street.",
  });
  } finally {
  setCreatingRoad(false);
  }
  }

  async function loadLocationsPayload() {
  const endpoints = [
  "/locations/tree",
  "/locations/hierarchy",
  "/locations",
  "/regions?include=councils,wards,localAreas,roads",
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

  throw lastError instanceof Error ? lastError : new Error("Unable to load location hierarchy.");
  }

  function toggle(key: string) {
  setExpanded((current) => ({ ...current, [key]: !current[key] }));
  }

  const stats = useMemo(() => {
  const councilCount = regions.reduce((sum, region) => sum + (region.councils?.length || 0), 0);
  const wardCount = regions.reduce(
  (sum, region) =>
  sum +
  (region.councils || []).reduce((cSum, council) => cSum + (council.wards?.length || 0), 0),
  0,
  );
  const localAreaCount = regions.reduce(
  (sum, region) =>
  sum +
  (region.councils || []).reduce(
  (cSum, council) =>
  cSum +
  (council.wards || []).reduce((wSum, ward) => wSum + (ward.localAreas?.length || 0), 0),
  0,
  ),
  0,
  );

  return {
  regions: regions.length,
  councils: councilCount,
  wards: wardCount,
  localAreas: localAreaCount,
  roads: flatRows.length,
  };
  }, [regions, flatRows.length]);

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
  activePath="/locations"
  title="Location Registry"
  subtitle="National administrative hierarchy: Region → Council → Ward → Local Area / Mtaa → Road."
  actions={
  <div className="flex flex-wrap items-center gap-3">
  {canManageRoads && (
  <button
  type="button"
  onClick={() => setShowRoadModal(true)}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3]" > <Plus size={16} />
  Add Road / Street
  </button>
  )}
  <ThemeRefreshButton onClick={load} loading={loading} />
  </div>
  } > <div className="space-y-6">
  {notice && <Notice notice={notice} />}

  {showRoadModal && (
  <RoadRegistryModal
  form={roadForm}
  setForm={setRoadForm}
  locations={regions}
  creating={creatingRoad}
  onClose={() => setShowRoadModal(false)}
  onSubmit={submitRoad}
  />
  )}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
  <Metric title="Regions" value={stats.regions} icon={<MapPin size={20} />} />
  <Metric title="Councils" value={stats.councils} icon={<Trees size={20} />} />
  <Metric title="Wards" value={stats.wards} icon={<Navigation size={20} />} />
  <Metric title="Local Areas / Mitaa" value={stats.localAreas} icon={<MapPin size={20} />} />
  <Metric title="Roads" value={stats.roads} icon={<Navigation size={20} />} />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">National Location Hierarchy</h2>
  <p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
  National administrative hierarchy used by TPOMS for GIS, properties, occupancy and
  marketplace filtering. Dar es Salaam is currently loaded as Phase 1 pilot data.
  </p>
  </div>

  <div className="grid w-full grid-cols-1 gap-3 md:grid-cols-[minmax(320px,1fr)_280px] xl:max-w-[760px]">
  <SearchInput value={search} onChange={setSearch} placeholder="Search region, council, ward, road..." />
  <select
  value={selectedCouncil}
  onChange={(event) => setSelectedCouncil(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60" > <option value="ALL">All councils</option>
  {councils.map((council) => (
  <option key={council.id} value={council.name}>
  {council.name}
  </option>
  ))}
  </select>
  </div>
  </div>

  <div className="mt-5 space-y-5">
  <div className="rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-3 border-b border-white/[0.05] pb-4 md:flex-row md:items-center md:justify-between">
  <div>
  <h3 className="text-sm font-black uppercase text-[#9fb8c9]">Road-Level Registry</h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  Searchable Region / Council / Ward / Mtaa / Road records.
  </p>
  </div>
  <PaginationControls meta={meta} loading={loading} setPage={setPage} />
  </div>

  <div className="mt-4 overflow-x-auto rounded-[20px] ring-1 ring-white/[0.05]">
  <table className="w-full min-w-[1100px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-xs uppercase text-[#9fb8c9]">
  <tr>
  <th className="px-5 py-4">Region</th>
  <th className="px-5 py-4">Council</th>
  <th className="px-5 py-4">Ward</th>
  <th className="px-5 py-4">Local Area / Mtaa</th>
  <th className="px-5 py-4">Road</th>
  <th className="px-5 py-4">GIS</th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] bg-[var(--tp-card-row)] text-[#d7dddb]">
  {rows.map((row) => (
  <tr key={row.id} className="hover:bg-white/[0.025]">
  <td className="px-5 py-4 font-black text-white">{row.region}</td>
  <td className="px-5 py-4">{row.council}</td>
  <td className="px-5 py-4">{row.ward}</td>
  <td className="px-5 py-4">{row.localArea}</td>
  <td className="px-5 py-4 font-black text-[#12d7e6]">{row.road}</td>
  <td className="px-5 py-4">
  {row.latitude && row.longitude ? (
  <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-black text-emerald-300">
  Ready
  </span>
  ) : (
  <span className="rounded-full bg-orange-500/10 px-3 py-1 text-xs font-black text-orange-300">
  Pending
  </span>
  )}
  </td>
  </tr>
  ))}

  {!rows.length && (
  <tr>
  <td colSpan={6} className="px-5 py-10 text-center text-[#9ca3af]">
  No location records found.
  </td>
  </tr>
  )}
  </tbody>
  </table>
  </div>

  <BottomPager meta={meta} loading={loading} setPage={setPage} />
  </div>
  <div className="rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="mb-4 flex items-center justify-between">
  <h3 className="text-sm font-black text-white">Hierarchy Tree</h3>

  </div>

  <div className="max-h-[520px] space-y-3 overflow-auto pr-2">
  {regions.map((region) => {
  const regionKey = `region-${region.id}`;

  return (
  <div key={region.id} className="rounded-2xl bg-[var(--tp-card-row)] p-3">
  <TreeHeader
  title={region.name}
  subtitle={`${region.councils?.length || 0} councils`}
  open={Boolean(expanded[regionKey])}
  onClick={() => toggle(regionKey)}
  />

  {expanded[regionKey] && (
  <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
  {(region.councils || []).map((council) => {
  const councilKey = `council-${council.id}`;

  return (
  <div key={council.id} className="rounded-xl bg-[var(--tp-card-surface)] p-3">
  <TreeHeader
  title={council.name}
  subtitle={`${council.wards?.length || 0} wards`}
  open={Boolean(expanded[councilKey])}
  onClick={() => toggle(councilKey)}
  />

  {expanded[councilKey] && (
  <div className="mt-3 space-y-2">
  {(council.wards || []).map((ward) => (
  <div key={ward.id} className="rounded-xl bg-[var(--tp-card-row)] p-3">
  <div className="font-black text-white">{ward.name}</div>
  <div className="mt-2 space-y-2">
  {(ward.localAreas || []).map((area) => (
  <div key={area.id} className="rounded-lg bg-[var(--tp-card-row)] p-2 text-sm">
  <div className="font-bold text-[#d7dddb]">{area.name}</div>
  <div className="mt-1 flex flex-wrap gap-1">
  {(area.roads || []).map((road) => (
  <span
  key={road.id}
  className="rounded-full bg-[#0d919c]/20 px-2 py-1 text-xs font-bold text-[#12d7e6]" > {road.name}
  </span>
  ))}
  </div>
  </div>
  ))}
  </div>
  </div>
  ))}
  </div>
  )}
  </div>
  );
  })}
  </div>
  )}
  </div>
  );
  })}

  {!regions.length && (
  <div className="rounded-2xl bg-[var(--tp-card-row)] p-6 text-center text-sm text-[#9ca3af]">
  No location hierarchy found.
  </div>
  )}
  </div>
  </div>


  </div>
  </section>
  </div>
  </TpomsAppShell>
  );
}

function normalizeLocationPayload(payload: any): RegionNode[] {
  const source = payload?.items || payload?.data || payload?.regions || payload;

  if (Array.isArray(source) && source.length && source[0]?.councils) {
  return source;
  }

  if (Array.isArray(source) && source.length && source[0]?.region) {
  return buildTreeFromFlatRows(source);
  }

  if (Array.isArray(source) && source.length && source[0]?.name && source[0]?.wards) {
  return [
  {
  id: "dar-es-salaam",
  name: "DAR ES SALAAM",
  code: "DSM",
  councils: source,
  },
  ];
  }

  return [];
}

function buildTreeFromFlatRows(source: any[]): RegionNode[] {
  const regions = new Map<string, RegionNode>();

  for (const item of source) {
  const regionName = item.region?.name || item.regionName || item.region || "DAR ES SALAAM";
  const councilName = item.council?.name || item.councilName || item.council || "-";
  const wardName = item.ward?.name || item.wardName || item.ward || "-";
  const localAreaName = item.localArea?.name || item.localAreaName || item.localArea || item.street || "-";
  const roadName = item.road?.name || item.roadName || item.road || item.name || "-";

  const regionId = item.region?.id || regionName;
  const councilId = item.council?.id || `${regionId}-${councilName}`;
  const wardId = item.ward?.id || `${councilId}-${wardName}`;
  const localAreaId = item.localArea?.id || `${wardId}-${localAreaName}`;
  const roadId = item.road?.id || item.id || `${localAreaId}-${roadName}`;

  if (!regions.has(regionId)) {
  regions.set(regionId, { id: regionId, name: regionName, councils: [] });
  }

  const region = regions.get(regionId)!;

  let council = region.councils?.find((node) => node.id === councilId);
  if (!council) {
  council = { id: councilId, name: councilName, wards: [] };
  region.councils?.push(council);
  }

  let ward = council.wards?.find((node) => node.id === wardId);
  if (!ward) {
  ward = { id: wardId, name: wardName, localAreas: [] };
  council.wards?.push(ward);
  }

  let localArea = ward.localAreas?.find((node) => node.id === localAreaId);
  if (!localArea) {
  localArea = { id: localAreaId, name: localAreaName, roads: [] };
  ward.localAreas?.push(localArea);
  }

  if (!localArea.roads?.some((node) => node.id === roadId)) {
  localArea.roads?.push({
  id: roadId,
  name: roadName,
  code: item.road?.code || item.code,
  latitude: item.road?.latitude || item.latitude,
  longitude: item.road?.longitude || item.longitude,
  mapAddress: item.road?.mapAddress || item.mapAddress,
  });
  }
  }

  return Array.from(regions.values());
}

function flattenLocations(regions: RegionNode[]): FlatLocationRow[] {
  const rows: FlatLocationRow[] = [];

  for (const region of regions) {
  for (const council of region.councils || []) {
  for (const ward of council.wards || []) {
  for (const localArea of ward.localAreas || []) {
  for (const road of localArea.roads || []) {
  rows.push({
  id: road.id,
  region: region.name,
  council: council.name,
  ward: ward.name,
  localArea: localArea.name,
  road: road.name,
  code: road.code,
  latitude: road.latitude,
  longitude: road.longitude,
  mapAddress: road.mapAddress,
  });
  }
  }
  }
  }
  }

  return rows.sort((a, b) =>
  [a.region, a.council, a.ward, a.localArea, a.road]
  .join(" ")
  .localeCompare([b.region, b.council, b.ward, b.localArea, b.road].join(" ")),
  );
}

function Metric({ title, value, icon }: { title: string; value: ReactNode; icon: ReactNode }) {
  return (
  <div className="rounded-[22px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-center justify-between text-[#12d7e6]">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">{title}</span>
  {icon}
  </div>
  <div className="mt-4 text-2xl font-black text-white">
  {typeof value === "number" ? value.toLocaleString() : value}
  </div>
  </div>
  );
}

function ThemeRefreshButton({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  return (
  <button
  type="button"
  onClick={onClick}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3]" > <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
  Refresh
  </button>
  );
}

function SearchInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
  <div className="relative">
  <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#12d7e6]" />
  <input
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder={placeholder}
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </div>
  );
}

function TreeHeader({
  title,
  subtitle,
  open,
  onClick,
}: {
  title: string;
  subtitle: string;
  open: boolean;
  onClick: () => void;
}) {
  return (
  <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-3 text-left">
  <div>
  <div className="font-black text-white">{title}</div>
  <div className="text-xs text-[#9ca3af]">{subtitle}</div>
  </div>
  {open ? <ChevronUp size={16} className="text-[#12d7e6]" /> : <ChevronDown size={16} className="text-[#12d7e6]" />}
  </button>
  );
}

function Notice({ notice }: { notice: { type: "success" | "error"; text: string } }) {
  return (
  <div
  className={`rounded-[18px] px-5 py-4 text-sm font-bold ring-1 ${
  notice.type === "success"
  ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20"
  : "bg-red-500/10 text-red-300 ring-red-500/20"
  }`} > {notice.text}
  </div>
  );
}

function BottomPager({
  meta,
  loading,
  setPage,
}: {
  meta: Meta;
  loading: boolean;
  setPage: (page: number) => void;
}) {
  return (
  <div className="flex flex-col gap-3 border-t border-white/[0.05] px-5 py-4 md:flex-row md:items-center md:justify-between">
  <div className="text-sm text-[#9ca3af]">
  Showing page <span className="font-black text-white">{meta.page}</span> of{" "}
  <span className="font-black text-white">{meta.totalPages}</span> - {" "}
  <span className="font-black text-white">{meta.total.toLocaleString()}</span> entries
  </div>
  <PaginationControls meta={meta} loading={loading} setPage={setPage} />
  </div>
  );
}

function PaginationControls({
  meta,
  loading,
  setPage,
}: {
  meta: Meta;
  loading: boolean;
  setPage: (page: number) => void;
}) {
  return (
  <div className="flex items-center gap-2">
  <PagerButton disabled={loading || !meta.hasPreviousPage} onClick={() => setPage(1)}>
  <ChevronsLeft size={16} />
  </PagerButton>
  <PagerButton disabled={loading || !meta.hasPreviousPage} onClick={() => setPage(Math.max(1, meta.page - 1))}>
  <ChevronLeft size={16} />
  </PagerButton>
  <span className="rounded-xl bg-[#0d919c] px-4 py-2 text-sm font-black text-white">
  {meta.page}
  </span>
  <PagerButton disabled={loading || !meta.hasNextPage} onClick={() => setPage(Math.min(meta.totalPages, meta.page + 1))}>
  <ChevronRight size={16} />
  </PagerButton>
  <PagerButton disabled={loading || !meta.hasNextPage} onClick={() => setPage(meta.totalPages)}>
  <ChevronsRight size={16} />
  </PagerButton>
  </div>
  );
}

function PagerButton({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
  <button
  type="button"
  disabled={disabled}
  onClick={onClick}
  className="rounded-xl bg-[var(--tp-control-surface)] p-2 text-white transition hover:bg-[var(--tp-control-hover)] disabled:cursor-not-allowed disabled:opacity-40" > {children}
  </button>
  );
}

function RoadRegistryModal({
  form,
  setForm,
  locations,
  creating,
  onClose,
  onSubmit,
}: {
  form: RoadForm;
  setForm: (updater: RoadForm | ((current: RoadForm) => RoadForm)) => void;
  locations: RegionNode[];
  creating: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const selectedRegion = locations.find((item) => item.id === form.regionId) || null;
  const councils = selectedRegion?.councils || [];
  const selectedCouncil = councils.find((item) => item.id === form.councilId) || null;
  const wards = selectedCouncil?.wards || [];
  const selectedWard = wards.find((item) => item.id === form.wardId) || null;
  const localAreas = selectedWard?.localAreas || [];

  function update<K extends keyof RoadForm>(key: K, value: RoadForm[K]) {
  setForm((current) => ({ ...current, [key]: value }));
  }

  function selectRegion(value: string) {
  setForm((current) => ({
  ...current,
  regionId: value,
  councilId: "",
  wardId: "",
  localAreaId: "",
  }));
  }

  function selectCouncil(value: string) {
  setForm((current) => ({ ...current, councilId: value, wardId: "", localAreaId: "" }));
  }

  function selectWard(value: string) {
  setForm((current) => ({ ...current, wardId: value, localAreaId: "" }));
  }

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4">
  <div>
  <p className="text-xs font-black uppercase tracking-[0.32em] text-[#12d7e6]">GIS Road Registry</p>
  <h2 className="mt-2 text-xl font-black text-white">Add Road / Street</h2>
  <p className="mt-1 max-w-2xl text-sm text-[#9ca3af]">
  Add missing road or street records under the official TPOMS location hierarchy. Once saved,
  the road becomes selectable during property registration and GIS readiness checks.
  </p>
  </div>
  <button
  type="button"
  onClick={onClose}
  disabled={creating}
  className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)] disabled:opacity-50" > <X size={18} />
  </button>
  </div>

  <div className="mt-6 rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="mb-4">
  <h3 className="text-sm font-black uppercase text-[#9fb8c9]">Administrative Placement</h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  Road/Street records are attached to Area / Mtaa to prevent duplicates across wards and councils.
  </p>
  </div>

  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <ModalSelect
  label="Region"
  value={form.regionId}
  onChange={selectRegion}
  options={locations.map((item) => ({ id: item.id, name: item.name }))}
  required
  />
  <ModalSelect
  label="Council"
  value={form.councilId}
  onChange={selectCouncil}
  options={councils.map((item) => ({ id: item.id, name: item.name }))}
  disabled={!form.regionId}
  required
  />
  <ModalSelect
  label="Ward"
  value={form.wardId}
  onChange={selectWard}
  options={wards.map((item) => ({ id: item.id, name: item.name }))}
  disabled={!form.councilId}
  required
  />
  <ModalSelect
  label="Area / Mtaa"
  value={form.localAreaId}
  onChange={(value) => update("localAreaId", value)}
  options={localAreas.map((item) => ({ id: item.id, name: item.name }))}
  disabled={!form.wardId}
  required
  />
  </div>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2">
  <TextField
  label="Road / Street Name"
  value={form.name}
  onChange={(value) => update("name", value)}
  placeholder="Example: DAR LEAF ROAD / CCM MKANJI"
  required
  />
  <TextField
  label="Code"
  value={form.code}
  onChange={(value) => update("code", value)}
  placeholder="Optional code"
  />
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-3">
  <TextField
  label="Latitude"
  value={form.latitude}
  onChange={(value) => update("latitude", value)}
  placeholder="Optional e.g. -6.789691"
  />
  <TextField
  label="Longitude"
  value={form.longitude}
  onChange={(value) => update("longitude", value)}
  placeholder="Optional e.g. 39.257297"
  />
  <TextField
  label="Map Address"
  value={form.mapAddress}
  onChange={(value) => update("mapAddress", value)}
  placeholder="Optional address note"
  />
  </div>

  <div className="mt-6 rounded-[18px] bg-[#0d919c]/10 p-4 text-sm text-[#bdeff4] ring-1 ring-[#12d7e6]/15">
  <strong className="text-white">Duplicate guard:</strong> TPOMS checks existing roads in the same Area/Mtaa before saving.
  Similar records are flagged so officers can avoid duplicate GIS names.
  </div>

  <div className="mt-6 flex flex-wrap justify-end gap-3">
  <button
  type="button"
  onClick={onClose}
  disabled={creating}
  className="rounded-[15px] bg-[var(--tp-control-surface)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--tp-control-hover)] disabled:opacity-50" > Cancel
  </button>
  <button
  type="button"
  onClick={onSubmit}
  disabled={creating}
  className="rounded-[15px] bg-[#0d919c] px-5 py-3 text-sm font-black text-white transition hover:bg-[#0aa6b3] disabled:opacity-50" > {creating ? "Saving Road..." : "Save Road / Street"}
  </button>
  </div>
  </div>
  </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
  <label className="block">
  <span className="mb-2 block text-xs font-black uppercase tracking-[0.18em] text-[#9fb8c9]">
  {label} {required && <span className="text-red-300">*</span>}
  </span>
  <input
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder={placeholder}
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </label>
  );
}

function ModalSelect({
  label,
  value,
  onChange,
  options,
  disabled,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { id: string; name: string }[];
  disabled?: boolean;
  required?: boolean;
}) {
  return (
  <label className="block">
  <span className="mb-2 block text-xs font-black uppercase tracking-[0.18em] text-[#9fb8c9]">
  {label} {required && <span className="text-red-300">*</span>}
  </span>
  <select
  value={value}
  onChange={(event) => onChange(event.target.value)}
  disabled={disabled}
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60 disabled:cursor-not-allowed disabled:opacity-50" > <option value="">Select {label}</option>
  {options.map((option) => (
  <option key={option.id} value={option.id}>
  {option.name}
  </option>
  ))}
  </select>
  </label>
  );
}
