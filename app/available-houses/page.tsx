"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Bath,
  BedDouble,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  Home,
  Image as ImageIcon,
  MapPin,
  MapPinned,
  RefreshCw,
  Search,
  ShieldCheck,
  WalletCards,
  X,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { normalizeRole } from "@/lib/rbac/permissions";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";
import { StatusBadge, formatDate, money } from "@/components/ui/tpoms-command-kit";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
const pageSize = 12;
const paymentCycles = [3, 6, 9, 12];

const availabilityOptions = ["ALL", "AVAILABLE", "RESERVED", "OCCUPIED", "EXPECTED_SOON"];
const propertyTypeOptions = ["ALL", "HOUSE", "APARTMENT", "SINGLE_ROOM", "MIXED_USE", "SHOP", "OFFICE", "HOSTEL", "OTHER"];
const sortOptions = ["BEST_MATCH", "CHEAPEST", "EXPENSIVE", "AVAILABLE_NOW", "EXPECTED_SOON", "GIS_READY", "PHOTOS_FIRST"];

type Meta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

type AvailableHousesStats = {
  availableNow: number;
  approvedProperties: number;
  listings: number;
  reserved: number;
  expectedSoon: number;
  occupied: number;
  gisReady: number;
};

type TenantMarketplaceOverview = {
  pendingRequests: number;
  activeOccupancy: number;
  totalRequests: number;
  unreadNotifications: number;
};

type MarketplaceRow = {
  id: string;
  listingId?: string | null;
  propertyId?: string | null;
  unitId?: string | null;
  propertyName: string;
  unitNumber: string;
  propertyType?: string | null;
  unitType?: string | null;
  monthlyRent: number;
  availabilityStatus: string;
  listingStatus?: string | null;
  unitStatus?: string | null;
  verificationStatus?: string | null;
  expectedAvailableDate?: string | null;
  landlordName?: string | null;
  landlordPhone?: string | null;
  region?: string | null;
  council?: string | null;
  ward?: string | null;
  localArea?: string | null;
  road?: string | null;
  mapAddress?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  gisReady: boolean;
  isReservable: boolean;
  coverImageUrl?: string | null;
  unitImageUrls?: string[];
  imagePlaceholderType?: string | null;
  paymentCycleMonths?: number | null;
  paidCycleMonths?: number | null;
  paymentStatus?: string | null;
  paidAmount?: number | null;
  paidRentAmount?: number | null;
  paidWht?: number | null;
  paidLevy?: number | null;
  rentTotal?: number | null;
  withholdingTax?: number | null;
  totalPayable?: number | null;
  occupancyStartDate?: string | null;
  occupancyEndDate?: string | null;
};

const emptyStats: AvailableHousesStats = {
  availableNow: 0,
  approvedProperties: 0,
  listings: 0,
  reserved: 0,
  expectedSoon: 0,
  occupied: 0,
  gisReady: 0,
};

const emptyTenantMarketplaceOverview: TenantMarketplaceOverview = {
  pendingRequests: 0,
  activeOccupancy: 0,
  totalRequests: 0,
  unreadNotifications: 0,
};

export default function AvailableHousesPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [rows, setRows] = useState<MarketplaceRow[]>([]);
  const [backendStats, setBackendStats] = useState<AvailableHousesStats>(emptyStats);
  const [tenantOverview, setTenantOverview] = useState<TenantMarketplaceOverview>(emptyTenantMarketplaceOverview);

  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("ALL");
  const [council, setCouncil] = useState("ALL");
  const [ward, setWard] = useState("ALL");
  const [localArea, setLocalArea] = useState("ALL");
  const [road, setRoad] = useState("ALL");
  const [availability, setAvailability] = useState("AVAILABLE");
  const [propertyType, setPropertyType] = useState("ALL");
  const [sortBy, setSortBy] = useState("BEST_MATCH");
  const [maxRent, setMaxRent] = useState("");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<MarketplaceRow | null>(null);
  const [requestUnit, setRequestUnit] = useState<MarketplaceRow | null>(null);
  const [cycleMonths, setCycleMonths] = useState(3);
  const [moveInDate, setMoveInDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [message, setMessage] = useState("");

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [actionPanel, setActionPanel] = useState<{ row: MarketplaceRow; action: "REQUESTS" | "GIS" | "INSPECT" } | null>(null);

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
  }, [search, region, council, ward, localArea, road, availability, propertyType, sortBy, maxRent]);

  useEffect(() => {
  setCouncil("ALL");
  setWard("ALL");
  setLocalArea("ALL");
  setRoad("ALL");
  }, [region]);

  useEffect(() => {
  setWard("ALL");
  setLocalArea("ALL");
  setRoad("ALL");
  }, [council]);

  useEffect(() => {
  setLocalArea("ALL");
  setRoad("ALL");
  }, [ward]);

  useEffect(() => {
  setRoad("ALL");
  }, [localArea]);

  const isTenant = normalizeRole(user?.role) === "TENANT";
  const locationOptions = useMemo(() => buildLocationOptions(rows), [rows]);
  const stats = useMemo(() => deriveMarketplaceStats(rows, backendStats), [rows, backendStats]);

  const filtered = useMemo(() => {
  const q = search.trim().toLowerCase();
  const rentLimit = Number(maxRent || 0);

  return sortMarketplaceRows(
  rows.filter((row) => {
  const state = effectiveAvailability(row);
  const matchesSearch =
  !q ||
  [
  row.propertyName,
  row.unitNumber,
  row.propertyType,
  row.unitType,
  row.landlordName,
  row.region,
  row.council,
  row.ward,
  row.localArea,
  row.road,
  row.mapAddress,
  ]
  .filter(Boolean)
  .join(" ")
  .toLowerCase()
  .includes(q);

  return (
  matchesSearch &&
  (region === "ALL" || row.region === region) &&
  (council === "ALL" || row.council === council) &&
  (ward === "ALL" || row.ward === ward) &&
  (localArea === "ALL" || row.localArea === localArea) &&
  (road === "ALL" || row.road === road) &&
  (availability === "ALL" || state === availability) &&
  (propertyType === "ALL" || normalize(row.propertyType || row.unitType || row.imagePlaceholderType) === propertyType) &&
  (!rentLimit || row.monthlyRent <= rentLimit)
  );
  }),
  sortBy,
  );
  }, [rows, search, region, council, ward, localArea, road, availability, propertyType, maxRent, sortBy]);

  const meta = useMemo<Meta>(() => {
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);

  return {
  page: safePage,
  limit: pageSize,
  total,
  totalPages,
  hasNextPage: safePage < totalPages,
  hasPreviousPage: safePage > 1,
  };
  }, [filtered.length, page]);

  const pageRows = useMemo(() => {
  const start = (meta.page - 1) * pageSize;
  return filtered.slice(start, start + pageSize);
  }, [filtered, meta.page]);

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const role = normalizeRole(user?.role);
  const [statsPayload, payload, tenantPayload] = await Promise.all([
  loadStatsPayload(),
  loadMarketplacePayload(),
  role === "TENANT" ? loadTenantOverviewPayload() : Promise.resolve(null),
  ]);

  setBackendStats(normalizeStats(statsPayload));
  setRows(normalizeMarketplaceRows(payload));
  setTenantOverview(role === "TENANT" ? normalizeTenantOverview(tenantPayload) : emptyTenantMarketplaceOverview);
  } catch (error) {
  setRows([]);
  setBackendStats(emptyStats);
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Failed to load available houses." });
  } finally {
  setLoading(false);
  }
  }

  async function loadStatsPayload() {
  try {
  return await apiFetch<any>("/available-houses/stats");
  } catch {
  return null;
  }
  }

  async function loadMarketplacePayload() {
  const endpoints = [
  "/available-houses/intelligence?availability=ALL&status=ALL&includeReserved=true&includeOccupied=true&includeExpected=true",
  "/available-houses?availability=ALL&status=ALL&includeReserved=true&includeOccupied=true&includeExpected=true",
  "/available-houses/intelligence",
  "/available-houses",
  "/property-listings/public?availability=ALL&status=ALL",
  "/property-listings?availability=ALL&status=ALL",
  "/properties",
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

  throw lastError instanceof Error ? lastError : new Error("Unable to load marketplace.");
  }

  async function loadTenantOverviewPayload() {
  try {
  return await apiFetch<any>("/dashboard/tenant-overview");
  } catch {
  return null;
  }
  }

  function clearFilters() {
  setSearch("");
  setRegion("ALL");
  setCouncil("ALL");
  setWard("ALL");
  setLocalArea("ALL");
  setRoad("ALL");
  setAvailability("AVAILABLE");
  setPropertyType("ALL");
  setSortBy("BEST_MATCH");
  setMaxRent("");
  setPage(1);
  }

  function openWorkflowAction(row: MarketplaceRow, action: "REQUESTS" | "GIS" | "INSPECT") {
  setActionPanel({ row, action });
  const actionLabel = action === "REQUESTS" ? "linked rental requests" : action === "GIS" ? "GIS readiness" : "inspection follow-up";
  setNotice({ type: "success", text: `${actionLabel} opened for ${row.propertyName} - Unit ${row.unitNumber || "-"}.` });
  }

  function openPropertyRecord(row: MarketplaceRow) {
  if (!row.propertyId) {
  setNotice({ type: "error", text: "Property record is not linked to this unit yet." });
  return;
  }
  router.push(`/properties/${row.propertyId}`);
  }

  function startRequest(row: MarketplaceRow) {
  if (!row.isReservable) {
  setNotice({ type: "error", text: "This unit is not currently reservable. Refresh the page or choose an available unit." });
  return;
  }

  setRequestUnit(row);
  setCycleMonths(3);
  setMoveInDate(new Date().toISOString().slice(0, 10));
  setMessage(`I am interested in ${row.propertyName}, Unit ${row.unitNumber}. Please review my request.`);
  }

  async function submitRequest() {
  if (!requestUnit) return;

  setSubmitting(true);
  setNotice(null);

  try {
  if (!requestUnit.isReservable) {
  setNotice({ type: "error", text: "Selected unit is no longer available. Please refresh and choose another available unit." });
  await load();
  return;
  }

  await apiFetch("/rental-requests", {
  method: "POST",
  body: JSON.stringify({
  listingId: requestUnit.listingId || undefined,
  propertyId: requestUnit.propertyId,
  unitId: requestUnit.unitId,
  paymentCycleMonths: cycleMonths,
  desiredMoveInDate: moveInDate,
  message: message || undefined,
  }),
  } as any);

  setNotice({ type: "success", text: "Rental request submitted successfully. The unit is now reserved pending approval and payment." });
  setRequestUnit(null);
  setMessage("");
  await load();
  } catch (error) {
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Failed to submit rental request." });
  } finally {
  setSubmitting(false);
  }
  }

  if (!user) {
  return <main className="flex min-h-screen items-center justify-center bg-[var(--tp-shell-bg)] text-white">Loading...</main>;
  }

  return (
  <TpomsAppShell
  user={user}
  activePath="/available-houses"
  title={isTenant ? "Available Houses Marketplace" : "Available Houses Intelligence"}
  subtitle={
  isTenant
  ? "Verified houses, payment preview and request workflow."
  : "Operational view of approved available units, reservation status, payment preview and occupancy intelligence."
  }
  actions={<RefreshButton loading={loading} onClick={load} />} > <div className="space-y-7">
  {notice && <Notice notice={notice} />}

  <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1.35fr_0.65fr]">
  <div className="relative overflow-hidden rounded-[30px] border border-white/[0.06] bg-[radial-gradient(circle_at_top_right,rgba(18,215,230,0.20),transparent_34%),linear-gradient(135deg,rgba(13,145,156,0.12),rgba(0,0,0,0.16))] p-6 shadow-2xl shadow-black/20">
  <div className="absolute right-[-80px] top-[-120px] h-72 w-72 rounded-full bg-[#12d7e6]/10 blur-3xl" />
  <div className="relative">
  <span className="inline-flex rounded-full bg-[#12d7e6]/10 px-3 py-1 text-xs font-black uppercase tracking-wide text-[#12d7e6] ring-1 ring-[#12d7e6]/20">
  Verified Unit Intelligence
  </span>
  <h2 className="mt-4 max-w-4xl text-2xl font-black leading-tight text-white md:text-3xl">
  {isTenant
  ? "Browse verified houses, view rent preview and submit a clean rental request."
  : "Monitor available houses with live cards, photos, payment logic and actionable workflow buttons."}
  </h2>
  <p className="mt-3 max-w-4xl text-sm leading-6 text-[#a8b5bd]">
  This admin view is for decision and follow-up actions. Officers can open the property record, inspect related requests, check GIS readiness and verify unit status without using tenant reserve actions.
  </p>
  <div className="mt-5 flex flex-wrap gap-2">
  {[
  "Approved properties only",
  "Unit photos visible",
  "WHT 10% preview",
  "Levy 40% first month",
  "Payment-gated occupancy",
  "GIS-ready filtering",
  ].map((item) => (
  <span key={item} className="rounded-full bg-[var(--tp-card-surface)] px-3 py-2 text-xs font-black text-white ring-1 ring-white/[0.06]">
  {item}
  </span>
  ))}
  </div>
  </div>
  </div>

  <div className="rounded-[30px] bg-[var(--tp-card-surface)] p-6 ring-1 ring-white/[0.06]">
  <div className="flex items-start justify-between gap-4">
  <div>
  <p className="text-xs font-black uppercase tracking-wide text-[#9fb8c9]">Inventory Focus</p>
  <h3 className="mt-2 text-2xl font-black text-white">{filtered.length.toLocaleString()}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">matching units from current filters</p>
  </div>
  <div className="rounded-2xl bg-[#0d919c]/15 p-3 text-[#12d7e6] ring-1 ring-[#12d7e6]/20">
  <Search size={22} />
  </div>
  </div>
  <div className="mt-5 grid gap-3">
  <FocusRow label="Available now" value={stats.availableNow} tone="green" />
  <FocusRow label="Reserved" value={stats.reserved} tone="orange" />
  <FocusRow label="Occupied / intelligence" value={stats.occupied} tone="cyan" />
  </div>
  </div>
  </section>


  {isTenant && (
  <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
  <MiniInfo label="My pending requests" value={tenantOverview.pendingRequests.toLocaleString()} />
  <MiniInfo label="My active occupancy" value={tenantOverview.activeOccupancy > 0 ? "Active" : "Not Assigned"} />
  <MiniInfo label="My total requests" value={tenantOverview.totalRequests.toLocaleString()} />
  </section>
  )}

  <section className="overflow-hidden rounded-[30px] bg-[var(--tp-card-surface)] ring-1 ring-white/[0.06]">
  <div className="border-b border-white/[0.06] bg-[var(--tp-card-row)] px-6 py-5">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">{isTenant ? "Smart Rental Marketplace" : "Available Houses Operational Workbench"}</h2>
  <p className="mt-1 max-w-4xl text-sm text-[#9ca3af]">
  Search by Region â†’ Council â†’ Ward â†’ Area/Mtaa â†’ Road. Admin users get an action register with direct workflow buttons; tenant users can request eligible available units.
  </p>
  </div>
  <div className="flex flex-wrap gap-2">
  <span className="rounded-full bg-[#0d919c]/20 px-3 py-2 text-xs font-black text-[#12d7e6]">Live DB filtering</span>
  <span className="rounded-full bg-[var(--tp-control-surface)] px-3 py-2 text-xs font-black text-white">{filtered.length.toLocaleString()} result(s)</span>
  </div>
  </div>
  </div>

  <div className="grid gap-4 p-6">
  <SearchInput value={search} onChange={setSearch} />
  <AvailabilityTabs value={availability} onChange={setAvailability} stats={stats} />

  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  <Select value={region} onChange={setRegion} options={["ALL", ...locationOptions.regions]} allLabel="All Region" />
  <Select value={council} onChange={setCouncil} options={["ALL", ...locationOptions.councils(region)]} allLabel="All Council" />
  <Select value={ward} onChange={setWard} options={["ALL", ...locationOptions.wards(region, council)]} allLabel="All Ward" />
  <Select value={localArea} onChange={setLocalArea} options={["ALL", ...locationOptions.localAreas(region, council, ward)]} allLabel="All Area / Mtaa" />
  <Select value={road} onChange={setRoad} options={["ALL", ...locationOptions.roads(region, council, ward, localArea)]} allLabel="All Road / Street" />
  <Select value={propertyType} onChange={setPropertyType} options={propertyTypeOptions} allLabel="All Property Types" />
  <Select value={availability} onChange={setAvailability} options={availabilityOptions} allLabel="All Availability" />
  <Select value={sortBy} onChange={setSortBy} options={sortOptions} allLabel="Best Match" />
  </div>

  <div className="grid gap-3 md:grid-cols-[1fr_240px]">
  <input
  value={maxRent}
  onChange={(event) => setMaxRent(event.target.value)}
  type="number"
  min="0"
  placeholder="Optional max monthly rent e.g. 500000"
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  <button type="button" onClick={clearFilters} className="rounded-[16px] bg-[var(--tp-control-surface)] px-4 py-3 text-sm font-black text-white transition hover:bg-[var(--tp-control-hover)]">
  Clear Filters
  </button>
  </div>
  </div>

  {!isTenant && (
  <div className="border-t border-white/[0.06] p-5">
  <div className="rounded-[26px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
  <div>
  <h3 className="text-sm font-black uppercase tracking-wide text-[#9fb8c9]">Officer Action Map</h3>
  <p className="mt-1 max-w-4xl text-xs leading-5 text-[#9ca3af]">
  This is not a public marketplace for administrators. It is an operational workbench for available-house intelligence: open the verified property, review linked rental requests, check GIS readiness, and trigger inspection follow-up from the same row.
  </p>
  </div>
  <div className="grid grid-cols-2 gap-2 text-xs font-black md:grid-cols-4">
  <ActionLegend label="View intelligence" />
  <ActionLegend label="Linked requests" />
  <ActionLegend label="GIS verification" />
  <ActionLegend label="Inspection queue" />
  </div>
  </div>
  </div>
  </div>
  )}

  <div className="rounded-[26px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-3 border-b border-white/[0.05] pb-4 md:flex-row md:items-center md:justify-between">
  <div>
  <h3 className="text-sm font-black uppercase tracking-wide text-[#9fb8c9]">Available Houses Action Register</h3>
  <p className="mt-1 text-xs text-[#9ca3af]">Approved unit records with payment preview, availability status and mapped officer actions.</p>
  </div>
  <PaginationControls meta={meta} loading={loading} setPage={setPage} />
  </div>

  <div className="mt-4 overflow-x-auto rounded-[22px] ring-1 ring-white/[0.06]">
  <table className="w-full min-w-[1180px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-[11px] uppercase tracking-wide text-[#9fb8c9]">
  <tr>
  <th className="px-5 py-4">Property / Unit</th>
  <th className="px-5 py-4">Location</th>
  <th className="px-5 py-4">Type</th>
  <th className="px-5 py-4">Monthly Rent</th>
  <th className="px-5 py-4">Payment / Preview</th>
  <th className="px-5 py-4">Availability</th>
  <th className="px-5 py-4">Expected Date</th>
  <th className="px-5 py-4">GIS</th>
  <th className="px-5 py-4 text-right">Actions</th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] bg-[var(--tp-card-row)] text-[#d7dddb]">
  {pageRows.map((row) => {
  const state = effectiveAvailability(row);
  return (
  <tr key={`table-${row.id}`} className="group cursor-pointer transition hover:bg-white/[0.035]" onClick={() => setSelected(row)}>
  <td className="px-5 py-4">
  <div className="flex items-center gap-3">
  <Thumb row={row} />
  <div>
  <div className="font-black text-white">{row.propertyName}</div>
  <div className="text-xs text-[#9ca3af]">Unit {row.unitNumber || "-"}</div>
  <div className="mt-1 text-xs text-[#9ca3af]">Landlord: {row.landlordName || "-"}</div>
  </div>
  </div>
  </td>
  <td className="px-5 py-4">
  <div className="font-bold text-white">{row.region || "-"} / {row.council || "-"}</div>
  <div className="text-xs text-[#9ca3af]">{row.ward || "-"} - {row.localArea || "-"} - {row.road || "-"}</div>
  </td>
  <td className="px-5 py-4">{clean(row.propertyType || row.unitType || "OTHER")}</td>
  <td className="px-5 py-4 font-black text-white">{money(row.monthlyRent)}</td>
  <td className="px-5 py-4"><PaymentIntelligenceCell row={row} state={state} /></td>
  <td className="px-5 py-4"><StatusBadge status={state} /></td>
  <td className="px-5 py-4"><ExpectedDateCell row={row} state={state} /></td>
  <td className="px-5 py-4"><GisBadge ready={row.gisReady} /></td>
  <td className="px-5 py-4" onClick={(event) => event.stopPropagation()}>
  <div className="flex min-w-[360px] flex-wrap justify-end gap-2">
  <button type="button" onClick={() => setSelected(row)} className="inline-flex items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-3 py-2.5 text-xs font-black text-white transition hover:bg-[var(--tp-control-hover)]">
  <Eye size={15} /> Details
  </button>
  {isTenant ? (
  <button type="button" disabled={!row.isReservable} onClick={() => startRequest(row)} className="inline-flex items-center gap-2 rounded-[14px] bg-[#0d919c] px-3 py-2.5 text-xs font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:bg-[var(--tp-control-hover)] disabled:text-[#8b9399] disabled:shadow-none">
  Request
  </button>
  ) : (
  <>
  <button type="button" disabled={!row.propertyId} onClick={() => openPropertyRecord(row)} className="inline-flex items-center gap-2 rounded-[14px] bg-[#0d919c] px-3 py-2.5 text-xs font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:bg-[var(--tp-control-hover)] disabled:text-[#8b9399] disabled:shadow-none">
  Open Property
  </button>
  <button type="button" onClick={() => openWorkflowAction(row, "REQUESTS")} className="inline-flex items-center gap-2 rounded-[14px] border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-xs font-black text-white transition hover:bg-white/[0.08]">
  Requests
  </button>
  <button type="button" onClick={() => openWorkflowAction(row, "GIS")} className="inline-flex items-center gap-2 rounded-[14px] border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-xs font-black text-white transition hover:bg-white/[0.08]">
  GIS
  </button>
  <button type="button" onClick={() => openWorkflowAction(row, "INSPECT")} className="inline-flex items-center gap-2 rounded-[14px] border border-amber-300/20 bg-amber-300/10 px-3 py-2.5 text-xs font-black text-amber-100 transition hover:bg-amber-300/15">
  Inspect
  </button>
  </>
  )}
  </div>
  </td>
  </tr>
  );
  })}

  {!pageRows.length && (
  <tr>
  <td colSpan={9} className="px-5 py-12 text-center text-[#9ca3af]">
  No available-house records found for the selected filters.
  </td>
  </tr>
  )}
  </tbody>
  </table>
  </div>

  <BottomPager meta={meta} loading={loading} setPage={setPage} />
  </div>
  </section>

  <section className="rounded-[30px] bg-[var(--tp-card-surface)] p-6 ring-1 ring-white/[0.06]">
  <h2 className="text-lg font-black text-white">Available Houses Operational Logic</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">This admin page stays operational: records are shown in a control table with mapped actions, while tenant users can still submit requests where eligible.</p>
  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {[
  "Only approved properties enter trusted available-house visibility.",
  "Available units can be requested by tenants only.",
  "Reserved units are locked during approval/payment window.",
  "Occupied units remain visible for intelligence but cannot be reserved.",
  "Request preview shows rent, WHT 10% and first-month levy 40%.",
  "Payment confirmation activates occupancy and removes unit from availability.",
  "GIS-ready records support location search, inspections and compliance verification.",
  "Officer/admin users act through mapped workflow buttons; tenants submit requests only where eligible.",
  ].map((item, index) => (
  <div key={item} className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm font-bold text-white ring-1 ring-white/[0.04]">
  <span className="mr-2 text-[#12d7e6]">{index + 1}.</span>{item}
  </div>
  ))}
  </div>
  </section>
  </div>

  {selected && <DetailsModal row={selected} isTenant={isTenant} onClose={() => setSelected(null)} onRequest={() => startRequest(selected)} onOpenProperty={() => openPropertyRecord(selected)} />}

  {requestUnit && (
  <RequestModal
  row={requestUnit}
  cycleMonths={cycleMonths}
  setCycleMonths={setCycleMonths}
  moveInDate={moveInDate}
  setMoveInDate={setMoveInDate}
  message={message}
  setMessage={setMessage}
  submitting={submitting}
  onClose={() => setRequestUnit(null)}
  onSubmit={submitRequest}
  />
  )}

  {actionPanel && (
  <WorkflowActionPanel
  action={actionPanel.action}
  row={actionPanel.row}
  onClose={() => setActionPanel(null)}
  onOpenProperty={() => openPropertyRecord(actionPanel.row)}
  onOpenModule={(path) => router.push(path)}
  />
  )}
  </TpomsAppShell>
  );
}

function normalizeStats(payload: any): AvailableHousesStats {
  if (!payload) return emptyStats;

  return {
  availableNow: Number(payload.availableNow ?? payload.availableUnits ?? payload.totalAvailable ?? 0),
  approvedProperties: Number(payload.approvedProperties ?? payload.verifiedProperties ?? 0),
  listings: Number(payload.listings ?? payload.totalListings ?? payload.totalVisibleUnits ?? payload.availableListings ?? payload.totalAvailable ?? 0),
  reserved: Number(payload.reserved ?? payload.reservedUnits ?? 0),
  expectedSoon: Number(payload.expectedSoon ?? payload.expectedAvailable ?? 0),
  occupied: Number(payload.occupied ?? payload.occupiedUnits ?? 0),
  gisReady: Number(payload.gisReady ?? 0),
  };
}

function normalizeTenantOverview(payload: any): TenantMarketplaceOverview {
  if (!payload) return emptyTenantMarketplaceOverview;

  const requests = payload.requests || {};
  const occupancy = payload.occupancy || {};
  const notifications = payload.notifications || {};

  return {
  pendingRequests: Number(requests.pending ?? 0),
  activeOccupancy: Number(occupancy.activeCount ?? (occupancy.current ? 1 : 0)),
  totalRequests: Number(requests.total ?? 0),
  unreadNotifications: Number(notifications.unread ?? 0),
  };
}

function normalizeMarketplaceRows(payload: any): MarketplaceRow[] {
  const source = payload?.items || payload?.data || payload?.listings || payload?.properties || payload;
  if (!Array.isArray(source)) return [];

  const rows: MarketplaceRow[] = [];

  for (const item of source) {
  const looksLikeProperty = Array.isArray(item.units || item.propertyUnits);
  const units = looksLikeProperty ? item.units || item.propertyUnits || [] : [item.unit || item.propertyUnit || item];

  for (const unit of units) {
  const property = item.property || item;
  const listing = item.listing || unit.listing || unit.listings?.[0] || item;
  const monthlyRent = amount(unit.monthlyRent || listing.monthlyRent || item.monthlyRent || item.rentAmount);
  if (!monthlyRent) continue;

  const verificationStatus = property.verificationStatus || item.verificationStatus || unit.verificationStatus || "APPROVED";
  const exactListingStatus = item.listingStatus || listing.status || unit.listingStatus || null;
  const exactUnitStatus = item.unitStatus || unit.unitStatus || unit.status || null;
  const expectedDate = futureExpectedDate(item.expectedAvailableDate || listing.expectedAvailableDate || unit.expectedAvailableDate || unit.availableFrom);
  const rawAvailability = item.availabilityStatus || listing.availabilityStatus || unit.availabilityStatus || exactUnitStatus || exactListingStatus || item.status;
  const availabilityStatus = mapAvailability(rawAvailability, expectedDate);

  const backendReservable =
  typeof item.isReservable === "boolean"
  ? item.isReservable
  : typeof unit.isReservable === "boolean"
  ? unit.isReservable
  : typeof listing.isReservable === "boolean"
  ? listing.isReservable
  : null;

  const derivedReservable =
  normalize(verificationStatus) === "APPROVED" &&
  availabilityStatus === "AVAILABLE" &&
  !["RESERVED", "OCCUPIED", "PENDING", "APPROVED", "PAYMENT_PENDING"].includes(normalize(exactListingStatus || "")) &&
  !["RESERVED", "OCCUPIED"].includes(normalize(exactUnitStatus || ""));

  const imageUrls = imageArray(item.unitImageUrls || unit.imageUrls || unit.unitImageUrls || listing.unitImageUrls || item.imageUrls);
  const coverImageUrl = item.coverImageUrl || unit.coverImageUrl || listing.coverImageUrl || imageUrls[0] || null;

  rows.push({
  id: `${item.listingId || listing.listingId || listing.id || item.id || "listing"}-${item.unitId || unit.unitId || unit.id || unit.unitNumber || "unit"}`,
  listingId: item.listingId || listing.listingId || listing.id || null,
  propertyId: item.propertyId || property.propertyId || property.id || null,
  unitId: item.unitId || unit.unitId || unit.id || null,
  propertyName: property.propertyName || property.name || item.title || item.propertyName || "Verified rental property",
  unitNumber: unit.unitNumber || unit.name || item.unitNumber || "MAIN",
  propertyType: property.propertyType || item.propertyType || unit.unitType || item.imagePlaceholderType,
  unitType: unit.unitType || item.unitType,
  monthlyRent,
  availabilityStatus,
  listingStatus: exactListingStatus,
  unitStatus: exactUnitStatus,
  verificationStatus,
  expectedAvailableDate: expectedDate,
  landlordName: property.landlord?.fullName || item.landlord?.fullName || item.landlordName,
  landlordPhone: property.landlord?.phone || item.landlord?.phone || item.landlordPhone,
  region: property.region?.name || item.regionName || item.region,
  council: property.council?.name || item.councilName || item.council,
  ward: property.ward?.name || item.wardName || item.ward,
  localArea: property.localArea?.name || item.localAreaName || item.localArea,
  road: property.road?.name || item.roadName || item.road,
  mapAddress: property.mapAddress || item.mapAddress,
  latitude: property.latitude || item.latitude,
  longitude: property.longitude || item.longitude,
  bedrooms: numberOrNull(unit.bedrooms ?? item.bedrooms),
  bathrooms: numberOrNull(unit.bathrooms ?? item.bathrooms),
  gisReady: Boolean(item.gisReady ?? ((property.latitude || item.latitude) && (property.longitude || item.longitude))),
  isReservable: Boolean(backendReservable ?? derivedReservable),
  coverImageUrl,
  unitImageUrls: imageUrls,
  imagePlaceholderType: item.imagePlaceholderType || property.propertyType || unit.unitType,
  paymentCycleMonths: numberOrNull(item.paymentCycleMonths || listing.paymentCycleMonths || unit.paymentCycleMonths),
  paidCycleMonths: numberOrNull(item.paidCycleMonths || listing.paidCycleMonths || unit.paidCycleMonths),
  paymentStatus: item.paymentStatus || listing.paymentStatus || unit.paymentStatus || null,
  paidAmount: numberOrNull(item.paidAmount || listing.paidAmount || unit.paidAmount),
  paidRentAmount: numberOrNull(item.paidRentAmount || listing.paidRentAmount || unit.paidRentAmount),
  paidWht: numberOrNull(item.paidWht || listing.paidWht || unit.paidWht),
  paidLevy: numberOrNull(item.paidLevy || listing.paidLevy || unit.paidLevy),
  rentTotal: numberOrNull(item.rentTotal || listing.rentTotal || unit.rentTotal),
  withholdingTax: numberOrNull(item.withholdingTax || listing.withholdingTax || unit.withholdingTax),
  totalPayable: numberOrNull(item.totalPayable || listing.totalPayable || unit.totalPayable),
  occupancyStartDate: item.occupancyStartDate || listing.occupancyStartDate || unit.occupancyStartDate || null,
  occupancyEndDate: item.occupancyEndDate || listing.occupancyEndDate || unit.occupancyEndDate || null,
  });
  }
  }

  return rows;
}

function imageArray(value: any): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter((item) => typeof item === "string" && item.trim()).map((item) => item.trim());
  if (typeof value === "string") {
  try {
  return imageArray(JSON.parse(value));
  } catch {
  return value.trim() ? [value.trim()] : [];
  }
  }
  return [];
}

function deriveMarketplaceStats(rows: MarketplaceRow[], fallback: AvailableHousesStats): AvailableHousesStats {
  if (!rows.length) return fallback;

  const derived = rows.reduce(
  (summary, row) => {
  const state = effectiveAvailability(row);
  summary.listings += 1;
  if (state === "AVAILABLE") summary.availableNow += 1;
  if (state === "RESERVED") summary.reserved += 1;
  if (state === "OCCUPIED") summary.occupied += 1;
  if (state === "EXPECTED_SOON") summary.expectedSoon += 1;
  if (normalize(row.verificationStatus) === "APPROVED") summary.approvedProperties += 1;
  if (row.gisReady) summary.gisReady += 1;
  return summary;
  },
  { availableNow: 0, approvedProperties: 0, listings: 0, reserved: 0, expectedSoon: 0, occupied: 0, gisReady: 0 },
  );

  return { ...fallback, ...derived };
}

function buildLocationOptions(rows: MarketplaceRow[]) {
  const unique = (values: (string | null | undefined)[]) => Array.from(new Set(values.filter(Boolean) as string[])).sort((a, b) => a.localeCompare(b));

  return {
  regions: unique(rows.map((row) => row.region)),
  councils: (region: string) => unique(rows.filter((row) => region === "ALL" || row.region === region).map((row) => row.council)),
  wards: (region: string, council: string) =>
  unique(rows.filter((row) => (region === "ALL" || row.region === region) && (council === "ALL" || row.council === council)).map((row) => row.ward)),
  localAreas: (region: string, council: string, ward: string) =>
  unique(
  rows
  .filter((row) => (region === "ALL" || row.region === region) && (council === "ALL" || row.council === council) && (ward === "ALL" || row.ward === ward))
  .map((row) => row.localArea),
  ),
  roads: (region: string, council: string, ward: string, localArea: string) =>
  unique(
  rows
  .filter(
  (row) =>
  (region === "ALL" || row.region === region) &&
  (council === "ALL" || row.council === council) &&
  (ward === "ALL" || row.ward === ward) &&
  (localArea === "ALL" || row.localArea === localArea),
  )
  .map((row) => row.road),
  ),
  };
}

function locationLabel(row: MarketplaceRow) {
  return [row.region, row.council, row.ward, row.localArea, row.road, row.mapAddress]
  .filter(Boolean)
  .join(" / ");
}

function sortMarketplaceRows(rows: MarketplaceRow[], sortBy: string) {
  const copy = [...rows];

  if (sortBy === "CHEAPEST") return copy.sort((a, b) => a.monthlyRent - b.monthlyRent);
  if (sortBy === "EXPENSIVE") return copy.sort((a, b) => b.monthlyRent - a.monthlyRent);
  if (sortBy === "AVAILABLE_NOW") return copy.sort((a, b) => Number(b.isReservable) - Number(a.isReservable));
  if (sortBy === "EXPECTED_SOON") return copy.sort((a, b) => Number(effectiveAvailability(b) === "EXPECTED_SOON") - Number(effectiveAvailability(a) === "EXPECTED_SOON"));
  if (sortBy === "GIS_READY") return copy.sort((a, b) => Number(b.gisReady) - Number(a.gisReady));
  if (sortBy === "PHOTOS_FIRST") return copy.sort((a, b) => Number(Boolean(b.coverImageUrl || b.unitImageUrls?.length)) - Number(Boolean(a.coverImageUrl || a.unitImageUrls?.length)));

  return copy.sort((a, b) => {
  const scoreA = Number(a.isReservable) * 6 + Number(Boolean(a.coverImageUrl || a.unitImageUrls?.length)) * 3 + Number(a.gisReady) * 2 - a.monthlyRent / 1_000_000;
  const scoreB = Number(b.isReservable) * 6 + Number(Boolean(b.coverImageUrl || b.unitImageUrls?.length)) * 3 + Number(b.gisReady) * 2 - b.monthlyRent / 1_000_000;
  return scoreB - scoreA;
  });
}

function HouseCard({ row, isTenant, onDetails, onRequest, onOpenProperty }: { row: MarketplaceRow; isTenant: boolean; onDetails: () => void; onRequest: () => void; onOpenProperty: () => void }) {
  const state = effectiveAvailability(row);
  const preview = paymentPreview(row.monthlyRent, 3);

  return (
  <article className="group overflow-hidden rounded-[28px] border border-white/[0.08] bg-[var(--tp-card-row)] shadow-xl shadow-black/20 transition hover:-translate-y-1 hover:border-[#12d7e6]/25 hover:bg-[var(--tp-card-hover)]">
  <PropertyVisual row={row} />
  <div className="p-5">
  <div className="flex items-start justify-between gap-3">
  <div className="min-w-0">
  <div className="text-[10px] font-black uppercase tracking-[0.24em] text-[#12d7e6]">{clean(row.propertyType || row.unitType || "Rental Unit")}</div>
  <h3 className="mt-2 line-clamp-2 text-xl font-black leading-tight text-white">{row.propertyName}</h3>
  <p className="mt-1 text-xs font-bold text-[#9ca3af]">Unit {row.unitNumber || "-"}</p>
  </div>
  <StatusBadge status={state} />
  </div>

  <div className="mt-4 flex flex-wrap gap-2">
  <Pill icon={<MapPin size={13} />} text={[row.council, row.ward].filter(Boolean).join(" / ") || "Location pending"} />
  <Pill icon={<WalletCards size={13} />} text={money(row.monthlyRent)} />
  </div>

  <div className="mt-4 grid grid-cols-3 gap-2">
  <MiniSpec icon={<BedDouble size={15} />} label="Beds" value={row.bedrooms ?? "-"} />
  <MiniSpec icon={<Bath size={15} />} label="Baths" value={row.bathrooms ?? "-"} />
  <MiniSpec icon={<MapPinned size={15} />} label="GIS" value={row.gisReady ? "Ready" : "Pending"} />
  </div>

  <div className="mt-5 rounded-[18px] bg-black/15 p-4 ring-1 ring-white/[0.05]">
  <div className="flex items-start justify-between gap-3">
  <div>
  <div className="text-[10px] font-black uppercase tracking-[0.16em] text-[#9fb8c9]">3M payable preview</div>
  <div className="mt-1 text-lg font-black text-white">{money(preview.totalPayable)}</div>
  </div>
  <div className="text-right text-xs leading-5 text-[#9ca3af]">
  <div>WHT {money(preview.whtAmount)}</div>
  <div>Levy {money(preview.levy40)}</div>
  </div>
  </div>
  </div>

  <div className="mt-5 flex gap-2">
  <button type="button" onClick={onDetails} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm font-black text-white transition hover:bg-white/[0.09]">
  <Eye size={16} /> Details
  </button>
  {isTenant ? (
  <button type="button" disabled={!row.isReservable} onClick={onRequest} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#12d7e6] px-4 py-3 text-sm font-black text-[#061b20] transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#8b9399]">
  Request
  </button>
  ) : (
  <button type="button" disabled={!row.propertyId} onClick={onOpenProperty} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#12d7e6] px-4 py-3 text-sm font-black text-[#061b20] transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#8b9399]">
  Open Property
  </button>
  )}
  </div>
  </div>
  </article>
  );
}

function PropertyVisual({ row }: { row: MarketplaceRow }) {
  const imageUrl = row.coverImageUrl || row.unitImageUrls?.[0] || null;
  const type = normalize(row.propertyType || row.unitType || row.imagePlaceholderType);
  const visual = placeholderVisual(type);

  if (imageUrl) {
  return (
  <div className="relative h-56 overflow-hidden bg-slate-950">
  <img src={absoluteUploadUrl(imageUrl)} alt={row.propertyName} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
  <VisualBadges row={row} />
  </div>
  );
  }

  return (
  <div className={`relative h-56 overflow-hidden ${visual.className}`}>
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(255,255,255,0.20),transparent_32%),radial-gradient(circle_at_80%_20%,rgba(34,211,238,0.18),transparent_30%)]" />
  <div className="absolute inset-x-5 bottom-5 rounded-[24px] border border-white/15 bg-black/35 p-4 backdrop-blur-md">
  <div className="flex items-center gap-3">
  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/14 text-white ring-1 ring-white/15">{visual.icon}</div>
  <div>
  <div className="text-[10px] font-black uppercase tracking-[0.18em] text-white/70">{visual.label}</div>
  <div className="text-base font-black text-white">Verified rental unit</div>
  </div>
  </div>
  </div>
  <VisualBadges row={row} />
  </div>
  );
}

function VisualBadges({ row }: { row: MarketplaceRow }) {
  return (
  <div className="absolute left-4 right-4 top-4 flex items-start justify-between gap-3">
  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/95 px-3 py-1.5 text-xs font-black text-emerald-950 shadow-lg">
  <ShieldCheck size={14} /> Verified
  </span>
  <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-xs font-black text-white backdrop-blur">
  <ImageIcon size={14} /> {row.coverImageUrl || row.unitImageUrls?.length ? "Photo" : "Placeholder"}
  </span>
  </div>
  );
}

function Thumb({ row }: { row: MarketplaceRow }) {
  const imageUrl = row.coverImageUrl || row.unitImageUrls?.[0] || null;

  if (imageUrl) {
  return <img src={absoluteUploadUrl(imageUrl)} alt={row.propertyName} className="h-14 w-16 rounded-2xl object-cover ring-1 ring-white/[0.08]" />;
  }

  return (
  <div className="flex h-14 w-16 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#12d7e6] ring-1 ring-[#12d7e6]/10">
  <Home size={20} />
  </div>
  );
}

function DetailsModal({ row, isTenant, onClose, onRequest, onOpenProperty }: { row: MarketplaceRow; isTenant: boolean; onClose: () => void; onRequest: () => void; onOpenProperty: () => void }) {
  const previews = [3, 6, 12].map((cycle) => ({ cycle, ...paymentPreview(row.monthlyRent, cycle) }));
  const state = effectiveAvailability(row);

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
  <div className="max-h-[90vh] w-full max-w-6xl overflow-y-auto rounded-[32px] border border-white/[0.10] bg-[var(--tp-card-surface)] text-white shadow-2xl shadow-black/50">
  <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.08] bg-[var(--tp-card-surface)] p-5 backdrop-blur">
  <div>
  <div className="text-xs font-black uppercase tracking-[0.22em] text-[#12d7e6]">Available house details</div>
  <h3 className="mt-1 text-2xl font-black text-white">{row.propertyName}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">Unit {row.unitNumber} - {row.council || "-"} - {row.ward || "-"}</p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={20} />
  </button>
  </div>

  <div className="grid gap-5 p-5 lg:grid-cols-[0.9fr_1.1fr]">
  <PropertyVisual row={row} />

  <div className="space-y-5">
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Monthly Rent" value={money(row.monthlyRent)} />
  <MiniInfo label="Availability" value={<StatusBadge status={state} />} />
  <MiniInfo label="Property Type" value={clean(row.propertyType || row.unitType || "Rental Unit")} />
  <MiniInfo label="GIS" value={row.gisReady ? "READY" : "PENDING"} />
  </div>

  <div className="rounded-[24px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06]">
  <h4 className="font-black text-white">Location Intelligence</h4>
  <p className="mt-2 text-sm leading-7 text-[#9ca3af]">{[row.region, row.council, row.ward, row.localArea, row.road].filter(Boolean).join(" / ") || row.mapAddress || "Location pending"}</p>
  <p className="mt-2 text-xs text-[#9ca3af]">Coordinates: {row.latitude || "-"}, {row.longitude || "-"}</p>
  </div>

  <div className="rounded-[24px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06]">
  <h4 className="font-black text-white">Payment Preview</h4>
  <div className="mt-4 grid gap-3 md:grid-cols-3">
  {previews.map((preview) => (
  <div key={preview.cycle} className="rounded-2xl bg-white/[0.05] p-4 ring-1 ring-white/[0.06]">
  <div className="text-xs font-black uppercase tracking-[0.14em] text-[#9fb8c9]">{preview.cycle} months</div>
  <div className="mt-2 text-lg font-black text-white">{money(preview.totalPayable)}</div>
  <div className="mt-2 text-xs text-[#9ca3af]">Rent {money(preview.rentTotal)}</div>
  <div className="text-xs text-orange-300">WHT {money(preview.whtAmount)}</div>
  <div className="text-xs text-cyan-300">Levy {money(preview.levy40)}</div>
  </div>
  ))}
  </div>
  </div>

  <div className="flex flex-col gap-3 sm:flex-row">
  {isTenant ? (
  <button type="button" disabled={!row.isReservable} onClick={onRequest} className="inline-flex flex-1 items-center justify-center rounded-2xl bg-[#12d7e6] px-5 py-4 text-sm font-black text-[#061b20] transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#8b9399]">
  Request This Unit
  </button>
  ) : (
  <button type="button" disabled={!row.propertyId} onClick={onOpenProperty} className="inline-flex flex-1 items-center justify-center rounded-2xl bg-[#12d7e6] px-5 py-4 text-sm font-black text-[#061b20] transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#8b9399]">
  Open Property Record
  </button>
  )}
  <button type="button" onClick={onClose} className="inline-flex items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] px-5 py-4 text-sm font-black text-white transition hover:bg-white/[0.09]">
  Close
  </button>
  </div>
  </div>
  </div>
  </div>
  </div>
  );
}

function WorkflowActionPanel({
  row,
  action,
  onClose,
  onOpenProperty,
  onOpenModule,
}: {
  row: MarketplaceRow;
  action: "REQUESTS" | "GIS" | "INSPECT";
  onClose: () => void;
  onOpenProperty: () => void;
  onOpenModule: (path: string) => void;
}) {
  const isRequests = action === "REQUESTS";
  const isGis = action === "GIS";
  const title = isRequests ? "Linked Rental Requests" : isGis ? "GIS Verification" : "Inspection Follow-up";
  const description = isRequests
  ? "Review tenant interest, request history and reservation/payment progression for this property unit."
  : isGis
  ? "Confirm that this available-house record has reliable location hierarchy, road/street context and coordinates before public or officer use."
  : "Prepare field verification or inspection follow-up without changing the unit availability status from this screen.";
  const modulePath = isRequests
  ? `/rental-requests?search=${encodeURIComponent(row.propertyName || row.unitNumber || "")}`
  : isGis
  ? `/gis-map?search=${encodeURIComponent(locationLabel(row))}`
  : `/inspections?search=${encodeURIComponent(row.propertyName || row.unitNumber || "")}`;
  const state = effectiveAvailability(row);
  const preview = paymentPreview(row.monthlyRent, 3);

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
  <div className="w-full max-w-4xl overflow-hidden rounded-[30px] border border-white/[0.10] bg-[var(--tp-card-surface)] text-white shadow-2xl shadow-black/50">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] bg-[var(--tp-card-row)] p-6">
  <div>
  <div className="text-xs font-black uppercase tracking-[0.22em] text-[#12d7e6]">Available houses workflow action</div>
  <h3 className="mt-2 text-2xl font-black text-white">{title}</h3>
  <p className="mt-2 max-w-2xl text-sm leading-6 text-[#9ca3af]">{description}</p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={20} />
  </button>
  </div>

  <div className="grid gap-5 p-6 lg:grid-cols-[0.9fr_1.1fr]">
  <div className="space-y-4">
  <MiniInfo label="Property / Unit" value={`${row.propertyName} - Unit ${row.unitNumber || "-"}`} />
  <MiniInfo label="Current availability" value={<StatusBadge status={state} />} />
  <MiniInfo label="Location" value={locationLabel(row) || "Location pending"} />
  <MiniInfo label="GIS readiness" value={row.gisReady ? "READY" : "PENDING"} />
  </div>

  <div className="rounded-[24px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06]">
  <h4 className="text-sm font-black uppercase tracking-wide text-[#9fb8c9]">Workflow checklist</h4>
  <div className="mt-4 grid gap-3">
  {(isRequests
  ? [
  "Check if the unit has duplicate or competing tenant requests.",
  "Confirm request status before allowing follow-up or payment progression.",
  "Use property and unit reference to trace tenant request activity.",
  ]
  : isGis
  ? [
  "Verify Region, Council, Ward, Mtaa and Road/Street hierarchy.",
  "Confirm coordinates or map address where available.",
  "Flag records that need field location cleanup.",
  ]
  : [
  "Create or review inspection follow-up for the unit.",
  "Confirm availability status before field action.",
  "Use inspection results to support compliance and listing accuracy.",
  ]
  ).map((item) => (
  <div key={item} className="flex gap-3 rounded-2xl bg-white/[0.04] p-3 text-sm text-[#d7dddb] ring-1 ring-white/[0.05]">
  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#12d7e6]" />
  <span>{item}</span>
  </div>
  ))}
  </div>

  <div className="mt-5 grid gap-3 sm:grid-cols-3">
  <MiniInfo label="Monthly Rent" value={money(row.monthlyRent)} />
  <MiniInfo label="3M WHT 10%" value={money(preview.whtAmount)} />
  <MiniInfo label="First Month Levy 40%" value={money(preview.levy40)} />
  </div>
  </div>
  </div>

  <div className="flex flex-col gap-3 border-t border-white/[0.08] p-6 sm:flex-row sm:justify-end">
  <button type="button" onClick={onClose} className="rounded-2xl border border-white/10 bg-white/[0.05] px-5 py-3 text-sm font-black text-white transition hover:bg-white/[0.09]">
  Keep on this page
  </button>
  <button type="button" onClick={onOpenProperty} className="rounded-2xl bg-[var(--tp-control-surface)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--tp-control-hover)]">
  Open Property Record
  </button>
  <button type="button" onClick={() => onOpenModule(modulePath)} className="rounded-2xl bg-[#0d919c] px-5 py-3 text-sm font-black text-white transition hover:bg-[#0aa6b3]">
  Open {isRequests ? "Requests" : isGis ? "GIS Map" : "Inspections"}
  </button>
  </div>
  </div>
  </div>
  );
}

function RequestModal({
  row,
  cycleMonths,
  setCycleMonths,
  moveInDate,
  setMoveInDate,
  message,
  setMessage,
  submitting,
  onClose,
  onSubmit,
}: {
  row: MarketplaceRow;
  cycleMonths: number;
  setCycleMonths: (value: number) => void;
  moveInDate: string;
  setMoveInDate: (value: string) => void;
  message: string;
  setMessage: (value: string) => void;
  submitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const preview = paymentPreview(row.monthlyRent, cycleMonths);

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="w-full max-w-3xl rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">Start Rental Request</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">{row.propertyName} - Unit {row.unitNumber}</p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2">
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Payment Cycle</span>
  <select value={cycleMonths} onChange={(event) => setCycleMonths(Number(event.target.value))} className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none">
  {paymentCycles.map((cycle) => <option key={cycle} value={cycle}>{cycle} months</option>)}
  </select>
  </label>
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Desired Move-in Date</span>
  <input type="date" value={moveInDate} onChange={(event) => setMoveInDate(event.target.value)} className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none" />
  </label>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-4">
  <MiniInfo label={`${cycleMonths}M Rent Total`} value={money(preview.rentTotal)} />
  <MiniInfo label="WHT 10%" value={money(preview.whtAmount)} />
  <MiniInfo label="Levy 40% First Month" value={money(preview.levy40)} />
  <MiniInfo label="Total Payable" value={money(preview.totalPayable)} />
  </div>

  <label className="mt-5 grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Message</span>
  <textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={4} className="rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] p-4 text-sm text-white outline-none placeholder:text-[#7d8790]" />
  </label>

  <div className="mt-6 flex justify-end gap-3">
  <button type="button" onClick={onClose} className="rounded-[16px] bg-[var(--tp-control-surface)] px-5 py-3 font-black text-white">Cancel</button>
  <button type="button" disabled={submitting} onClick={onSubmit} className="rounded-[16px] bg-[#0d919c] px-5 py-3 font-black text-white transition hover:bg-[#0aa6b3] disabled:opacity-50">
  {submitting ? "Submitting..." : "Submit Request"}
  </button>
  </div>
  </div>
  </div>
  );
}

function PaymentIntelligenceCell({ row, state }: { row: MarketplaceRow; state: string }) {
  const cycle = inferCycleMonths(row);
  const previewMonths = cycle || 3;
  const preview = paymentPreview(row.monthlyRent, previewMonths);
  const paidAmount = numberOrNull(row.paidAmount);
  const totalPayable = numberOrNull(row.totalPayable);
  const rentTotal = numberOrNull(row.rentTotal || row.paidRentAmount);
  const wht = numberOrNull(row.paidWht || row.withholdingTax);
  const levy = numberOrNull(row.paidLevy);

  if (state === "OCCUPIED") {
  return (
  <div>
  <div className="font-black text-white">{cycle ? `${cycle}M Paid Cycle` : "Paid / Active"}</div>
  <div className="text-xs text-emerald-300">{paidAmount ? `Paid ${money(paidAmount)}` : totalPayable ? `Total ${money(totalPayable)}` : "Occupancy active"}</div>
  {rentTotal ? <div className="text-xs text-[#9ca3af]">Rent {money(rentTotal)}</div> : null}
  </div>
  );
  }

  if (state === "RESERVED") {
  return (
  <div>
  <div className="font-black text-white">{cycle ? `${cycle}M Reserved` : "Reserved"}</div>
  <div className="text-xs text-orange-300">Pending approval / payment</div>
  {totalPayable ? <div className="text-xs text-cyan-300">Expected {money(totalPayable)}</div> : null}
  </div>
  );
  }

  return (
  <div>
  <div className="font-black text-white">{money(preview.totalPayable)}</div>
  <div className="text-xs text-[#9ca3af]">{previewMonths}M move-in preview</div>
  <div className="text-xs text-orange-300">WHT {money(wht || preview.whtAmount)}</div>
  <div className="text-xs text-cyan-300">Levy {money(levy || preview.levy40)}</div>
  </div>
  );
}

function paymentPreview(monthlyRent: number, months: number) {
  const safeMonthlyRent = amount(monthlyRent);
  const safeMonths = [3, 6, 9, 12].includes(Number(months)) ? Number(months) : 3;
  const rentTotal = Math.round(safeMonthlyRent * safeMonths);
  const whtAmount = Math.round(rentTotal * 0.1);
  const levy40 = Math.round(safeMonthlyRent * 0.4);
  const totalPayable = rentTotal + whtAmount + levy40;
  return { rentTotal, whtAmount, levy40, totalPayable };
}

function inferCycleMonths(row: MarketplaceRow) {
  const explicit = numberOrNull(row.paidCycleMonths || row.paymentCycleMonths);
  if (explicit) return explicit;

  const start = parseDateOnly(row.occupancyStartDate);
  const end = parseDateOnly(row.occupancyEndDate);
  if (!start || !end) return null;

  const months = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 30)));
  return months;
}

function mapAvailability(status: string, expectedDate?: string | null) {
  const normalized = normalize(status);
  const validFutureDate = futureExpectedDate(expectedDate);

  if (["RESERVED", "BOOKED", "PENDING", "PAYMENT_PENDING"].includes(normalized)) return "RESERVED";
  if (["OCCUPIED", "ACTIVE_OCCUPANCY", "CURRENT_OCCUPANCY"].includes(normalized)) return validFutureDate ? "EXPECTED_SOON" : "OCCUPIED";
  if (["EXPECTED_AVAILABLE", "VACATING_SOON", "NOTICE_GIVEN"].includes(normalized)) return validFutureDate ? "EXPECTED_SOON" : "AVAILABLE";
  if (validFutureDate && !["AVAILABLE", "VACANT"].includes(normalized)) return "EXPECTED_SOON";
  return "AVAILABLE";
}

function effectiveAvailability(row: MarketplaceRow) {
  return mapAvailability(row.availabilityStatus || row.listingStatus || row.unitStatus || "", row.expectedAvailableDate);
}

function parseDateOnly(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function todayDateOnly() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function futureExpectedDate(value?: string | null) {
  const dateOnly = parseDateOnly(value);
  if (!dateOnly) return null;
  return dateOnly.getTime() < todayDateOnly().getTime() ? null : value || null;
}

function ExpectedDateCell({ row, state }: { row: MarketplaceRow; state: string }) {
  const validDate = futureExpectedDate(row.expectedAvailableDate);

  if (validDate) {
  return (
  <div>
  <div className="font-bold text-white">{formatDate(validDate)}</div>
  <div className="text-xs text-[#9ca3af]">{daysUntilLabel(validDate)}</div>
  </div>
  );
  }

  if (state === "AVAILABLE") return <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-black text-emerald-300">Available now</span>;
  return <span className="text-[#6b7280]">-</span>;
}

function daysUntilLabel(value: string) {
  const dateOnly = parseDateOnly(value);
  if (!dateOnly) return "";
  const diff = Math.ceil((dateOnly.getTime() - todayDateOnly().getTime()) / (1000 * 60 * 60 * 24));
  if (diff <= 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return `${diff} days left`;
}

function absoluteUploadUrl(value?: string | null) {
  if (!value) return "";
  if (/^(https?:|data:|blob:)/i.test(value)) return value;
  return `${API_URL}${value.startsWith("/") ? value : `/${value}`}`;
}

function placeholderVisual(type?: string | null): { className: string; icon: ReactNode; label: string } {
  const normalized = normalize(type);
  if (normalized.includes("APARTMENT")) return { className: "bg-gradient-to-br from-slate-900 via-cyan-950 to-slate-950", icon: <Building2 size={22} />, label: "Apartment" };
  if (normalized.includes("SHOP") || normalized.includes("COMMERCIAL") || normalized.includes("OFFICE")) return { className: "bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-950", icon: <Building2 size={22} />, label: "Business Unit" };
  if (normalized.includes("HOSTEL") || normalized.includes("ROOM")) return { className: "bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950", icon: <Home size={22} />, label: "Room" };
  return { className: "bg-gradient-to-br from-slate-900 via-cyan-950 to-emerald-950", icon: <Home size={22} />, label: "House" };
}

function normalize(value?: string | null) {
  return String(value || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
}

function clean(value?: string | null) {
  return normalize(value).replaceAll("_", " ") || "-";
}

function amount(value: any) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function numberOrNull(value: any) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function MiniInfo({ label, value }: { label: string; value: ReactNode }) {
  return (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.04]">
  <div className="text-xs font-black uppercase text-[#9fb8c9]">{label}</div>
  <div className="mt-2 text-lg font-black text-white">{value}</div>
  </div>
  );
}

function Metric({ title, value, icon }: { title: string; value: ReactNode; icon: ReactNode }) {
  return (
  <div className="group min-h-[116px] rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.06] transition hover:-translate-y-0.5 hover:bg-[var(--tp-card-hover)] hover:ring-[#12d7e6]/20">
  <div className="flex items-start justify-between gap-4">
  <span className="text-[11px] font-black uppercase tracking-wide text-[#9fb8c9]">{title}</span>
  <span className="rounded-2xl bg-[#0d919c]/10 p-2 text-[#12d7e6] ring-1 ring-[#12d7e6]/10 transition group-hover:bg-[#0d919c]/20">{icon}</span>
  </div>
  <div className="mt-5 text-3xl font-black tracking-tight text-white">{typeof value === "number" ? value.toLocaleString() : value}</div>
  </div>
  );
}

function ActionLegend({ label }: { label: string }) {
  return (
  <span className="rounded-2xl border border-white/[0.07] bg-black/20 px-3 py-2 text-center text-[#d7dddb]">
  {label}
  </span>
  );
}

function FocusRow({ label, value, tone }: { label: string; value: number; tone: "green" | "orange" | "cyan" }) {
  const cls = tone === "green" ? "bg-emerald-500/10 text-emerald-300" : tone === "orange" ? "bg-orange-500/10 text-orange-300" : "bg-[#12d7e6]/10 text-[#12d7e6]";

  return (
  <div className="flex items-center justify-between rounded-[18px] bg-[var(--tp-card-row)] px-4 py-3 ring-1 ring-white/[0.04]">
  <span className="text-sm font-bold text-[#b5c0c8]">{label}</span>
  <span className={`rounded-full px-3 py-1 text-sm font-black ${cls}`}>{Number(value || 0).toLocaleString()}</span>
  </div>
  );
}

function Pill({ icon, text }: { icon: ReactNode; text: string }) {
  return (
  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-[#cbd5e1] ring-1 ring-white/[0.06]">
  {icon}
  {text}
  </span>
  );
}

function MiniSpec({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
  <div className="rounded-2xl bg-white/[0.05] p-3 ring-1 ring-white/[0.06]">
  <div className="flex items-center gap-2 text-[#9fb8c9]">{icon}<span className="text-[10px] font-black uppercase tracking-wide">{label}</span></div>
  <div className="mt-1 text-sm font-black text-white">{value}</div>
  </div>
  );
}

function GisBadge({ ready }: { ready: boolean }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-black ${ready ? "bg-emerald-500/10 text-emerald-300" : "bg-orange-500/10 text-orange-300"}`}>{ready ? "READY" : "PENDING"}</span>;
}

function Notice({ notice }: { notice: { type: "success" | "error"; text: string } }) {
  return (
  <div className={`rounded-[18px] px-5 py-4 text-sm font-bold ring-1 ${notice.type === "success" ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20" : "bg-red-500/10 text-red-300 ring-red-500/20"}`}>
  {notice.text}
  </div>
  );
}

function SearchInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
  <div className="relative">
  <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#12d7e6]" />
  <input value={value} onChange={(event) => onChange(event.target.value)} placeholder="Search property, unit, road, ward, council, landlord..." className="min-h-12 w-full rounded-[18px] border border-white/[0.08] bg-[var(--tp-card-row)] py-3 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/70 focus:ring-4 focus:ring-[#12d7e6]/5" />
  </div>
  );
}

function Select({ value, onChange, options, allLabel }: { value: string; onChange: (value: string) => void; options: string[]; allLabel: string }) {
  return (
  <select value={value} onChange={(event) => onChange(event.target.value)} className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition hover:border-white/[0.14] focus:border-[#12d7e6]/70 focus:ring-4 focus:ring-[#12d7e6]/5">
  {options.map((option) => <option key={option} value={option}>{option === "ALL" || option === "BEST_MATCH" ? allLabel : clean(option)}</option>)}
  </select>
  );
}

function AvailabilityTabs({ value, onChange, stats }: { value: string; onChange: (value: string) => void; stats: AvailableHousesStats }) {
  const tabs = [
  { value: "AVAILABLE", label: "Available", count: stats.availableNow },
  { value: "RESERVED", label: "Reserved", count: stats.reserved },
  { value: "OCCUPIED", label: "Occupied", count: stats.occupied },
  { value: "EXPECTED_SOON", label: "Expected Soon", count: stats.expectedSoon },
  { value: "ALL", label: "All Units", count: stats.listings },
  ];

  return (
  <div className="flex gap-2 overflow-x-auto rounded-[20px] bg-[var(--tp-card-row)] p-2 ring-1 ring-white/[0.05]">
  {tabs.map((tab) => {
  const active = value === tab.value;
  return (
  <button key={tab.value} type="button" onClick={() => onChange(tab.value)} className={`flex min-w-max items-center gap-2 rounded-[16px] px-4 py-3 text-xs font-black transition ${active ? "bg-[#0d919c] text-white shadow-lg shadow-cyan-950/20" : "bg-[var(--tp-card-row)] text-[#b8c2ca] hover:bg-[var(--tp-control-hover)] hover:text-white"}`}>
  <span>{tab.label}</span>
  <span className={`rounded-full px-2 py-0.5 ${active ? "bg-white/20 text-white" : "bg-[var(--tp-card-row)] text-[#9fb8c9]"}`}>{Number(tab.count || 0).toLocaleString()}</span>
  </button>
  );
  })}
  </div>
  );
}

function RefreshButton({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  return (
  <button type="button" onClick={onClick} className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3]">
  <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
  </button>
  );
}

function EmptyState({ availability }: { availability: string }) {
  return (
  <div className="rounded-[26px] border border-dashed border-white/[0.12] bg-[var(--tp-card-row)] p-10 text-center">
  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[#0d919c]/15 text-[#12d7e6] ring-1 ring-[#12d7e6]/15"><Home size={28} /></div>
  <h3 className="mt-4 text-lg font-black text-white">No houses found</h3>
  <p className="mt-2 text-sm text-[#9ca3af]">No {clean(availability).toLowerCase()} records match the current filters. Clear filters or refresh to reload the latest units.</p>
  </div>
  );
}

function CardSkeletonGrid() {
  return (
  <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
  {Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-[420px] animate-pulse rounded-[28px] bg-white/[0.05] ring-1 ring-white/[0.06]" />)}
  </div>
  );
}

function BottomPager({ meta, loading, setPage }: { meta: Meta; loading: boolean; setPage: (page: number) => void }) {
  return (
  <div className="flex flex-col gap-3 border-t border-white/[0.05] px-4 py-4 md:flex-row md:items-center md:justify-between">
  <div className="text-sm text-[#9ca3af]">Showing page <span className="font-black text-white">{meta.page}</span> of <span className="font-black text-white">{meta.totalPages}</span> - <span className="font-black text-white">{meta.total.toLocaleString()}</span> entries</div>
  <PaginationControls meta={meta} loading={loading} setPage={setPage} />
  </div>
  );
}

function PaginationControls({ meta, loading, setPage }: { meta: Meta; loading: boolean; setPage: (page: number) => void }) {
  return (
  <div className="flex items-center gap-2">
  <PagerButton disabled={loading || !meta.hasPreviousPage} onClick={() => setPage(1)}><ChevronsLeft size={16} /></PagerButton>
  <PagerButton disabled={loading || !meta.hasPreviousPage} onClick={() => setPage(Math.max(1, meta.page - 1))}><ChevronLeft size={16} /></PagerButton>
  <span className="rounded-xl bg-[#0d919c] px-4 py-2 text-sm font-black text-white">{meta.page}</span>
  <PagerButton disabled={loading || !meta.hasNextPage} onClick={() => setPage(Math.min(meta.totalPages, meta.page + 1))}><ChevronRight size={16} /></PagerButton>
  <PagerButton disabled={loading || !meta.hasNextPage} onClick={() => setPage(meta.totalPages)}><ChevronsRight size={16} /></PagerButton>
  </div>
  );
}

function PagerButton({ children, disabled, onClick }: { children: ReactNode; disabled: boolean; onClick: () => void }) {
  return <button type="button" disabled={disabled} onClick={onClick} className="rounded-xl bg-[var(--tp-control-surface)] p-2 text-white transition hover:bg-[var(--tp-control-hover)] disabled:cursor-not-allowed disabled:opacity-40">{children}</button>;
}
