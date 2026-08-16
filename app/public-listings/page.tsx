"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bath,
  BedDouble,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Filter,
  Home,
  Image as ImageIcon,
  LocateFixed,
  LogIn,
  MapPin,
  MapPinned,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  WalletCards,
  X,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
const pageSize = 12;
const propertyTypeOptions = ["ALL", "HOUSE", "APARTMENT", "ROOM", "COMMERCIAL", "OFFICE", "HOSTEL"];
const sortOptions = ["BEST_MATCH", "CHEAPEST", "EXPENSIVE", "GIS_READY"];
const rentRanges = ["ALL", "UNDER_250K", "250K_1M", "ABOVE_1M"] as const;

type RentRange = (typeof rentRanges)[number];

type PublicListing = {
  id: string;
  listingId?: string | null;
  propertyId?: string | null;
  unitId?: string | null;
  propertyName: string;
  unitNumber?: string | null;
  propertyType?: string | null;
  unitType?: string | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  monthlyRent: number;
  availabilityStatus?: string | null;
  listingStatus?: string | null;
  verificationStatus?: string | null;
  expectedAvailableDate?: string | null;
  gisReady?: boolean;
  isReservable?: boolean;
  region?: string | null;
  council?: string | null;
  ward?: string | null;
  localArea?: string | null;
  road?: string | null;
  mapAddress?: string | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  coverImageUrl?: string | null;
  unitImageUrls?: string[];
  imagePlaceholderType?: string | null;
};

type Notice = { type: "success" | "error" | "info"; text: string } | null;

export default function PublicListingsPortalPage() {
  const router = useRouter();
  const [rows, setRows] = useState<PublicListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice>(null);
  const [selected, setSelected] = useState<PublicListing | null>(null);
  const [handoff, setHandoff] = useState<PublicListing | null>(null);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const [search, setSearch] = useState("");
  const [locationKeyword, setLocationKeyword] = useState("");
  const [selectedRegion, setSelectedRegion] = useState("ALL");
  const [selectedCouncil, setSelectedCouncil] = useState("ALL");
  const [selectedWard, setSelectedWard] = useState("ALL");
  const [selectedStreet, setSelectedStreet] = useState("ALL");
  const [propertyType, setPropertyType] = useState("ALL");
  const [rentRange, setRentRange] = useState<RentRange>("ALL");
  const [sortBy, setSortBy] = useState("BEST_MATCH");
  const [page, setPage] = useState(1);

  useEffect(() => {
  load();
  }, []);

  useEffect(() => {
  setPage(1);
  }, [search, locationKeyword, selectedRegion, selectedCouncil, selectedWard, selectedStreet, propertyType, rentRange, sortBy]);

  useEffect(() => {
  setSelectedCouncil("ALL");
  setSelectedWard("ALL");
  setSelectedStreet("ALL");
  }, [selectedRegion]);

  useEffect(() => {
  setSelectedWard("ALL");
  setSelectedStreet("ALL");
  }, [selectedCouncil]);

  useEffect(() => {
  setSelectedStreet("ALL");
  }, [selectedWard]);

  const locationOptions = useMemo(
  () => buildLocationHierarchyOptions(rows, {
  region: selectedRegion,
  council: selectedCouncil,
  ward: selectedWard,
  }),
  [rows, selectedRegion, selectedCouncil, selectedWard],
  );

  const filtered = useMemo(() => {
  const q = search.trim().toLowerCase();
  const locQ = locationKeyword.trim().toLowerCase();

  const result = rows.filter((row) => {
  const type = normalizeType(row.propertyType || row.unitType || row.imagePlaceholderType);
  const locationHaystack = buildLocationHaystack(row);
  const haystack = [
  row.propertyName,
  row.unitNumber,
  row.propertyType,
  row.unitType,
  row.region,
  row.council,
  row.ward,
  row.localArea,
  row.road,
  row.mapAddress,
  ]
  .filter(Boolean)
  .join(" ")
  .toLowerCase();

  return (
  (!q || haystack.includes(q)) &&
  (!locQ || locationHaystack.toLowerCase().includes(locQ)) &&
  matchesOption(row.region, selectedRegion) &&
  matchesOption(row.council, selectedCouncil) &&
  matchesOption(row.ward, selectedWard) &&
  matchesStreetOption(row, selectedStreet) &&
  (propertyType === "ALL" || type === propertyType) &&
  rentMatches(Number(row.monthlyRent || 0), rentRange)
  );
  });

  return sortRows(result, sortBy);
  }, [rows, search, locationKeyword, selectedRegion, selectedCouncil, selectedWard, selectedStreet, propertyType, rentRange, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const stats = useMemo(() => deriveStats(rows), [rows]);

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const payload = await publicApiFetch<any>("/tz-public-listings");
  setRows(normalizeRows(payload));
  } catch (error) {
  setRows([]);
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load public listings.",
  });
  } finally {
  setLoading(false);
  }
  }

  function startRequest(row: PublicListing) {
  const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;

  if (typeof window !== "undefined") {
  sessionStorage.setItem(
  "tpomsPublicListingIntent",
  JSON.stringify({
  listingId: row.listingId || row.id,
  propertyId: row.propertyId,
  unitId: row.unitId,
  source: "/public-listings",
  propertyName: row.propertyName,
  unitNumber: row.unitNumber,
  capturedAt: new Date().toISOString(),
  }),
  );
  }

  if (token) {
  router.push("/available-houses");
  return;
  }

  setHandoff(row);
  }

  function clearFilters() {
  setSearch("");
  setLocationKeyword("");
  setSelectedRegion("ALL");
  setSelectedCouncil("ALL");
  setSelectedWard("ALL");
  setSelectedStreet("ALL");
  setPropertyType("ALL");
  setRentRange("ALL");
  setSortBy("BEST_MATCH");
  setPage(1);
  }

  const filters = (
  <FiltersPanel
  locationKeyword={locationKeyword}
  setLocationKeyword={setLocationKeyword}
  selectedRegion={selectedRegion}
  setSelectedRegion={setSelectedRegion}
  selectedCouncil={selectedCouncil}
  setSelectedCouncil={setSelectedCouncil}
  selectedWard={selectedWard}
  setSelectedWard={setSelectedWard}
  selectedStreet={selectedStreet}
  setSelectedStreet={setSelectedStreet}
  locationOptions={locationOptions}
  propertyType={propertyType}
  setPropertyType={setPropertyType}
  rentRange={rentRange}
  setRentRange={setRentRange}
  sortBy={sortBy}
  setSortBy={setSortBy}
  stats={stats}
  resultCount={filtered.length}
  onClear={clearFilters}
  />
  );

  return (
  <main className="min-h-screen bg-[#151716] text-white">
  <div className="pointer-events-none fixed inset-0 overflow-hidden">
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_14%_12%,rgba(8,167,181,0.12),transparent_24%),radial-gradient(circle_at_90%_10%,rgba(16,185,129,0.09),transparent_20%),linear-gradient(rgba(255,255,255,0.018)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.018)_1px,transparent_1px)] bg-[size:auto,auto,42px_42px,42px_42px]" />
  </div>

  <section className="relative mx-auto flex w-full max-w-[1900px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8">
  <header className="rounded-[30px] border border-white/[0.06] bg-[#1d201f]/95 p-4 shadow-2xl shadow-black/30 backdrop-blur-xl">
  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
  <div className="flex items-center gap-4">
  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#08a7b5]/15 text-[#24d7e8] ring-1 ring-[#08a7b5]/25">
  <ShieldCheck size={24} />
  </div>
  <div>
  <div className="text-[11px] font-black uppercase tracking-[0.35em] text-[#24d7e8]">TPOMS Public Portal</div>
  <h1 className="mt-1 text-2xl font-black tracking-tight text-white md:text-3xl">Public Rental Listings</h1>
  <p className="mt-1 text-sm text-slate-400">Browse verified available houses. Login only when you are ready to request.</p>
  </div>
  </div>

  <div className="flex flex-col gap-3 md:flex-row md:items-center">
  <label className="relative w-full md:w-[380px]">
  <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
  <input
  value={search}
  onChange={(event) => setSearch(event.target.value)}
  placeholder="Search house, area or unit..."
  className="h-12 w-full rounded-2xl border border-white/[0.06] bg-[#252525] py-3 pl-11 pr-4 text-sm font-semibold text-white outline-none transition placeholder:text-slate-500 focus:border-[#08a7b5]/50 focus:bg-[#292c2b]"
  />
  </label>
  <div className="grid grid-cols-2 gap-3 md:flex">
  <button
  type="button"
  onClick={() => setShowMobileFilters(true)}
  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/[0.07] bg-[#252525] px-4 py-3 text-sm font-black text-white transition hover:border-[#08a7b5]/40 hover:bg-[#2a2d2c] lg:hidden" > <Filter size={16} /> Filters
  </button>
  <button
  type="button"
  onClick={load}
  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/[0.07] bg-[#252525] px-4 py-3 text-sm font-black text-white transition hover:border-[#08a7b5]/40 hover:bg-[#2a2d2c]" > <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
  </button>
  <button
  type="button"
  onClick={() => router.push("/")}
  className="col-span-2 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#08a7b5] px-5 py-3 text-sm font-black text-white shadow-lg shadow-cyan-950/30 transition hover:bg-[#10c4d2] md:col-span-1" > <LogIn size={16} /> Tenant / Landlord Login
  </button>
  </div>
  </div>
  </div>
  </header>

  <section className="grid gap-5 lg:grid-cols-[300px_1fr] 2xl:grid-cols-[320px_1fr]">
  <aside className="hidden lg:block lg:sticky lg:top-5 lg:self-start">{filters}</aside>

  <div className="min-w-0 rounded-[32px] border border-white/[0.06] bg-[#202322]/95 p-4 shadow-2xl shadow-black/25 backdrop-blur-xl sm:p-5">
  <div className="mb-5 flex flex-col gap-4 rounded-[26px] border border-white/[0.05] bg-[#191b1a] p-4 md:flex-row md:items-center md:justify-between">
  <div>
  <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-[#24d7e8]">
  <Sparkles size={14} /> Verified Houses
  </div>
  <h2 className="mt-2 text-2xl font-black text-white">Showing {filtered.length.toLocaleString()} results</h2>
  <p className="mt-1 text-sm text-slate-400">Only public-safe property and unit information is visible here.</p>
  </div>

  <div className="flex flex-wrap items-center gap-2">
  <StatusChip icon={<CheckCircle2 size={14} />} text="Verified records" />
  <StatusChip icon={<Home size={14} />} text="Available units" />
  <StatusChip icon={<ShieldCheck size={14} />} text="Private data hidden" />
  </div>
  </div>

  {notice && (
  <div className={`mb-5 rounded-[22px] border px-5 py-4 text-sm font-bold ${notice.type === "error" ? "border-red-400/30 bg-red-500/10 text-red-100" : "border-cyan-300/20 bg-cyan-400/10 text-cyan-100"}`}>
  {notice.text}
  </div>
  )}

  <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
  {loading && Array.from({ length: 8 }).map((_, index) => <ListingSkeleton key={index} />)}

  {!loading && pageRows.map((row) => (
  <ListingCard key={`${row.id}-${row.unitId}`} row={row} onDetails={() => setSelected(row)} onRequest={() => startRequest(row)} />
  ))}
  </section>

  {!loading && !pageRows.length && (
  <section className="rounded-[28px] border border-white/[0.06] bg-[#191b1a] p-10 text-center shadow-2xl shadow-black/20">
  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-white/[0.06] text-slate-300">
  <Home size={30} />
  </div>
  <h3 className="mt-5 text-2xl font-black text-white">No verified houses found</h3>
  <p className="mx-auto mt-2 max-w-xl text-sm leading-7 text-slate-400">
  Try changing the filters. The public portal only shows approved properties with units that are available for rent.
  </p>
  <button type="button" onClick={clearFilters} className="mt-6 rounded-2xl bg-[#08a7b5] px-5 py-3 text-sm font-black text-white transition hover:bg-[#10c4d2]">
  Clear all filters
  </button>
  </section>
  )}

  {filtered.length > pageSize && (
  <div className="mt-6 flex items-center justify-center gap-2 pb-1">
  <PaginationButton disabled={safePage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
  <ChevronLeft size={16} /> Prev
  </PaginationButton>
  {paginationWindow(safePage, totalPages).map((item) =>
  item === "..." ? (
  <span key={`${item}-${safePage}`} className="rounded-xl px-3 py-2 text-sm font-bold text-slate-500">...</span>
  ) : (
  <button
  key={item}
  type="button"
  onClick={() => setPage(Number(item))}
  className={`h-10 min-w-10 rounded-xl px-3 text-sm font-black transition ${safePage === item ? "bg-[#08a7b5] text-white" : "bg-[#191b1a] text-slate-300 ring-1 ring-white/[0.06] hover:bg-[#252525]"}`} > {item}
  </button>
  ),
  )}
  <PaginationButton disabled={safePage >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>
  Next <ChevronRight size={16} />
  </PaginationButton>
  </div>
  )}

  {filtered.length > pageSize && <div className="mt-2 text-center text-xs font-semibold text-slate-500">Page {safePage} of {totalPages}</div>}
  </div>
  </section>
  </section>

  {showMobileFilters && (
  <div className="fixed inset-0 z-50 bg-black/70 p-4 backdrop-blur-sm lg:hidden">
  <div className="ml-auto h-full max-w-md overflow-y-auto rounded-[30px] border border-white/[0.08] bg-[#191b1a] p-4 shadow-2xl shadow-black/60">
  <div className="mb-4 flex items-center justify-between">
  <div>
  <div className="text-[11px] font-black uppercase tracking-[0.24em] text-[#24d7e8]">Filters</div>
  <h3 className="text-xl font-black text-white">Refine results</h3>
  </div>
  <button type="button" onClick={() => setShowMobileFilters(false)} className="rounded-2xl bg-white/[0.06] p-3 text-slate-300 hover:bg-white/[0.1] hover:text-white">
  <X size={20} />
  </button>
  </div>
  {filters}
  </div>
  </div>
  )}

  {selected && <DetailsModal row={selected} onClose={() => setSelected(null)} onRequest={() => startRequest(selected)} />}
  {handoff && <RequestHandoffModal row={handoff} onClose={() => setHandoff(null)} onLogin={() => router.push("/")} />}
  </main>
  );
}

function FiltersPanel({
  locationKeyword,
  setLocationKeyword,
  selectedRegion,
  setSelectedRegion,
  selectedCouncil,
  setSelectedCouncil,
  selectedWard,
  setSelectedWard,
  selectedStreet,
  setSelectedStreet,
  locationOptions,
  propertyType,
  setPropertyType,
  rentRange,
  setRentRange,
  sortBy,
  setSortBy,
  stats,
  resultCount,
  onClear,
}: {
  locationKeyword: string;
  setLocationKeyword: (value: string) => void;
  selectedRegion: string;
  setSelectedRegion: (value: string) => void;
  selectedCouncil: string;
  setSelectedCouncil: (value: string) => void;
  selectedWard: string;
  setSelectedWard: (value: string) => void;
  selectedStreet: string;
  setSelectedStreet: (value: string) => void;
  locationOptions: ReturnType<typeof buildLocationHierarchyOptions>;
  propertyType: string;
  setPropertyType: (value: string) => void;
  rentRange: RentRange;
  setRentRange: (value: RentRange) => void;
  sortBy: string;
  setSortBy: (value: string) => void;
  stats: ReturnType<typeof deriveStats>;
  resultCount: number;
  onClear: () => void;
}) {
  return (
  <div className="rounded-[30px] border border-white/[0.06] bg-[#191b1a]/95 p-5 shadow-2xl shadow-black/25 backdrop-blur-xl">
  <div className="flex items-start justify-between gap-4">
  <div>
  <h2 className="text-xl font-black text-white">Filters</h2>
  <p className="mt-1 text-sm text-slate-400">Showing {resultCount.toLocaleString()} matching units</p>
  </div>
  <button type="button" onClick={onClear} className="rounded-full bg-white/[0.05] px-3 py-1.5 text-xs font-black text-[#24d7e8] ring-1 ring-white/[0.06] hover:bg-white/[0.08]">
  Clear all
  </button>
  </div>

  <div className="mt-6 space-y-5">
  <FilterBlock title="Location Search">
  <label className="relative block">
  <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
  <input
  value={locationKeyword}
  onChange={(event) => setLocationKeyword(event.target.value)}
  placeholder="Search region, council, ward, street..."
  className="h-12 w-full rounded-2xl border border-white/[0.06] bg-[#252525] py-3 pl-11 pr-4 text-sm font-bold text-white outline-none transition placeholder:text-slate-500 focus:border-[#08a7b5]/50"
  />
  </label>
  <div className="mt-3 grid gap-3">
  <FilterSelect value={selectedRegion} onChange={setSelectedRegion} options={locationOptions.regions} label="Region" />
  <FilterSelect value={selectedCouncil} onChange={setSelectedCouncil} options={locationOptions.councils} label="Council / District" disabled={locationOptions.councils.length <= 1} />
  <FilterSelect value={selectedWard} onChange={setSelectedWard} options={locationOptions.wards} label="Ward" disabled={locationOptions.wards.length <= 1} />
  <FilterSelect value={selectedStreet} onChange={setSelectedStreet} options={locationOptions.streets} label="Street / Mtaa" disabled={locationOptions.streets.length <= 1} />
  </div>
  </FilterBlock>

  <FilterBlock title="Property Type">
  <FilterSelect
  value={propertyType}
  onChange={setPropertyType}
  options={propertyTypeOptions.map((option) => ({ value: option, label: option === "ALL" ? "All types" : clean(option) }))}
  label="Property type"
  />
  </FilterBlock>

  <FilterBlock title="Rent Range">
  <div className="grid grid-cols-2 gap-2">
  {rentRanges.map((range) => (
  <button
  key={range}
  type="button"
  onClick={() => setRentRange(range)}
  className={`rounded-2xl px-3 py-3 text-xs font-black transition ${rentRange === range ? "bg-[#08a7b5] text-white shadow-lg shadow-cyan-950/25" : "bg-[#252525] text-slate-300 ring-1 ring-white/[0.06] hover:bg-[#2b2b2b]"}`} > {rentRangeLabel(range)}
  </button>
  ))}
  </div>
  </FilterBlock>

  <FilterBlock title="Sort By">
  <FilterSelect
  value={sortBy}
  onChange={setSortBy}
  options={sortOptions.map((option) => ({ value: option, label: sortLabel(option) }))}
  label="Sort"
  />
  </FilterBlock>
  </div>

  <div className="mt-6 rounded-[24px] border border-white/[0.05] bg-[#202322] p-4">
  <div className="mb-4 text-sm font-black text-white">Results summary</div>
  <div className="grid grid-cols-3 gap-3">
  <SideMetric label="Units" value={stats.available.toLocaleString()} icon={<Home size={16} />} />
  <SideMetric label="Props" value={stats.properties.toLocaleString()} icon={<Building2 size={16} />} />
  <SideMetric label="GIS" value={stats.gisReady.toLocaleString()} icon={<MapPinned size={16} />} />
  </div>
  </div>

  <div className="mt-5 space-y-3 rounded-[24px] border border-white/[0.05] bg-[#202322] p-4">
  <div className="flex items-start gap-3">
  <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-2xl bg-[#08a7b5]/12 text-[#24d7e8] ring-1 ring-[#08a7b5]/20">
  <ShieldCheck size={17} />
  </div>
  <div>
  <div className="text-sm font-black text-white">Public-safe access</div>
  <p className="mt-1 text-xs leading-5 text-slate-400">Only approved rental data is visible. Tenant records and verification notes stay protected.</p>
  </div>
  </div>
  </div>
  </div>
  );
}

function ListingCard({ row, onDetails, onRequest }: { row: PublicListing; onDetails: () => void; onRequest: () => void }) {
  const type = normalizeType(row.propertyType || row.unitType || row.imagePlaceholderType);

  return (
  <article className="group flex min-h-full flex-col overflow-hidden rounded-[26px] border border-white/[0.06] bg-[#191b1a] shadow-xl shadow-black/20 transition duration-200 hover:-translate-y-0.5 hover:border-[#08a7b5]/35 hover:bg-[#1d201f]">
  <PropertyVisual row={row} compact />

  <div className="flex min-h-0 flex-1 flex-col justify-between p-4">
  <div>
  <div className="mb-3 flex items-start justify-between gap-3">
  <div className="min-w-0">
  <div className="text-[10px] font-black uppercase tracking-[0.24em] text-[#24d7e8]">{type.replaceAll("_", " ")}</div>
  <h3 className="mt-2 line-clamp-2 text-lg font-black leading-tight text-white">{row.propertyName || "Verified rental unit"}</h3>
  <p className="mt-1 text-xs font-bold text-slate-400">Unit {row.unitNumber || "-"}</p>
  </div>
  <span className="shrink-0 rounded-full bg-emerald-400/10 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-[0.12em] text-emerald-300 ring-1 ring-emerald-300/20">
  For rent
  </span>
  </div>

  <div className="space-y-2">
  <InfoPill icon={<MapPin size={14} />} text={shortLocation(row)} />
  <InfoPill icon={<WalletCards size={14} />} text={`${money(row.monthlyRent)} / month`} />
  </div>

  <div className="mt-4 grid grid-cols-3 gap-2">
  <MiniSpec icon={<BedDouble size={15} />} label="Beds" value={row.bedrooms ?? "-"} />
  <MiniSpec icon={<Bath size={15} />} label="Baths" value={row.bathrooms ?? "-"} />
  <MiniSpec icon={<LocateFixed size={15} />} label="GIS" value={row.gisReady ? "Ready" : "Basic"} />
  </div>
  </div>

  <div className="mt-5 border-t border-white/[0.06] pt-4">
  <div className="mb-3 flex items-end justify-between gap-3">
  <div>
  <div className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">Rent preview</div>
  <div className="mt-1 text-lg font-black text-white">{money(row.monthlyRent)}</div>
  </div>
  <span className="rounded-full bg-[#08a7b5]/10 px-3 py-1 text-[10px] font-black uppercase text-[#24d7e8] ring-1 ring-[#08a7b5]/20">Available</span>
  </div>
  <div className="grid grid-cols-2 gap-2">
  <button
  type="button"
  onClick={onDetails}
  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/[0.07] bg-[#242625] px-4 py-3 text-sm font-black text-white transition hover:bg-[#2b2b2b]" > <Eye size={15} /> Details
  </button>
  <button
  type="button"
  onClick={onRequest}
  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#08a7b5] px-4 py-3 text-sm font-black text-white shadow-lg shadow-cyan-950/25 transition hover:bg-[#10c4d2]" > Request <ArrowRight size={15} />
  </button>
  </div>
  </div>
  </div>
  </article>
  );
}

function PropertyVisual({ row, compact = false }: { row: PublicListing; compact?: boolean }) {
  const imageUrl = row.coverImageUrl || row.unitImageUrls?.[0] || null;
  const type = normalizeType(row.propertyType || row.unitType || row.imagePlaceholderType);
  const visual = placeholderVisual(type);

  return (
  <div className={`relative overflow-hidden bg-[#111312] ${compact ? "aspect-[16/10]" : "min-h-[220px] md:h-full"}`}>
  {imageUrl ? (
  <img src={absoluteUploadUrl(imageUrl)} alt={row.propertyName} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
  ) : (
  <div className={`absolute inset-0 ${visual.className}`}>
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(255,255,255,0.18),transparent_32%),radial-gradient(circle_at_80%_20%,rgba(8,167,181,0.24),transparent_30%)]" />
  <div className="absolute inset-x-4 bottom-4 rounded-[24px] border border-white/10 bg-black/25 p-4 backdrop-blur-md">
  <div className="flex items-center gap-3">
  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/12 text-white ring-1 ring-white/15">{visual.icon}</div>
  <div>
  <div className="text-[10px] font-black uppercase tracking-[0.18em] text-white/65">{visual.label}</div>
  <div className="text-base font-black text-white">Verified rental unit</div>
  </div>
  </div>
  </div>
  </div>
  )}
  <VisualBadges row={row} />
  </div>
  );
}

function VisualBadges({ row }: { row: PublicListing }) {
  return (
  <div className="absolute left-4 right-4 top-4 flex items-start justify-between gap-3">
  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/95 px-3 py-1.5 text-[11px] font-black text-emerald-950 shadow-lg">
  <ShieldCheck size={13} /> Verified
  </span>
  <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-black text-white backdrop-blur">
  <ImageIcon size={13} /> {row.coverImageUrl || row.unitImageUrls?.length ? "Photo" : "Placeholder"}
  </span>
  </div>
  );
}

function DetailsModal({ row, onClose, onRequest }: { row: PublicListing; onClose: () => void; onRequest: () => void }) {
  const previews = [3, 6, 12].map((cycle) => ({ cycle, ...paymentPreview(Number(row.monthlyRent || 0), cycle) }));

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
  <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-[32px] border border-white/[0.08] bg-[#191b1a] shadow-2xl shadow-black/60">
  <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.06] bg-[#191b1a]/95 p-5 backdrop-blur">
  <div>
  <div className="text-[11px] font-black uppercase tracking-[0.22em] text-[#24d7e8]">Public listing details</div>
  <h3 className="mt-1 text-2xl font-black text-white">{row.propertyName}</h3>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-white/[0.06] p-3 text-slate-300 transition hover:bg-white/[0.1] hover:text-white">
  <X size={20} />
  </button>
  </div>

  <div className="grid gap-5 p-5 lg:grid-cols-[0.9fr_1.1fr]">
  <PropertyVisual row={row} />

  <div className="space-y-5">
  <div className="grid gap-3 sm:grid-cols-2">
  <DetailTile label="Unit" value={row.unitNumber || "-"} />
  <DetailTile label="Monthly rent" value={money(row.monthlyRent)} />
  <DetailTile label="Property type" value={clean(row.propertyType || row.unitType || "Rental unit")} />
  <DetailTile label="Availability" value="Available now" />
  <DetailTile label="Bedrooms" value={String(row.bedrooms ?? "-")} />
  <DetailTile label="Bathrooms" value={String(row.bathrooms ?? "-")} />
  </div>

  <div className="rounded-[26px] bg-[#202322] p-5 ring-1 ring-white/[0.06]">
  <div className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-[0.18em] text-[#24d7e8]">
  <MapPin size={16} /> Location summary
  </div>
  <p className="text-sm leading-7 text-slate-300">{longLocation(row)}</p>
  <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/[0.05] px-4 py-2 text-xs font-black text-slate-300 ring-1 ring-white/[0.06]">
  <MapPinned size={15} /> GIS status: {row.gisReady ? "Ready" : "Basic"}
  </div>
  </div>

  <div className="rounded-[26px] bg-[#202322] p-5 ring-1 ring-white/[0.06]">
  <div className="mb-4 flex items-center gap-2 text-sm font-black uppercase tracking-[0.18em] text-[#24d7e8]">
  <WalletCards size={16} /> Payment preview
  </div>
  <div className="grid gap-3 md:grid-cols-3">
  {previews.map((preview) => (
  <div key={preview.cycle} className="rounded-2xl bg-white/[0.04] p-4 ring-1 ring-white/[0.06]">
  <div className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">{preview.cycle} months</div>
  <div className="mt-2 text-lg font-black text-white">{money(preview.totalPayable)}</div>
  <div className="mt-2 text-xs text-slate-400">Rent {money(preview.rentTotal)}</div>
  <div className="text-xs text-orange-200">WHT {money(preview.whtAmount)}</div>
  <div className="text-xs text-cyan-200">Levy {money(preview.levy40)}</div>
  </div>
  ))}
  </div>
  </div>

  <div className="flex flex-col gap-3 sm:flex-row">
  <button type="button" onClick={onRequest} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#08a7b5] px-5 py-4 text-sm font-black text-white shadow-lg shadow-cyan-950/25 transition hover:bg-[#10c4d2]">
  Request This Unit
  <ArrowRight size={17} />
  </button>
  <button type="button" onClick={onClose} className="inline-flex items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.05] px-5 py-4 text-sm font-black text-white transition hover:bg-white/[0.09]">
  Close
  </button>
  </div>
  </div>
  </div>
  </div>
  </div>
  );
}

function RequestHandoffModal({ row, onClose, onLogin }: { row: PublicListing; onClose: () => void; onLogin: () => void }) {
  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
  <div className="w-full max-w-xl rounded-[32px] border border-white/[0.08] bg-[#191b1a] p-6 shadow-2xl shadow-black/60">
  <div className="flex items-start justify-between gap-4">
  <div>
  <div className="inline-flex items-center gap-2 rounded-full bg-[#08a7b5]/10 px-3 py-1.5 text-[11px] font-black uppercase tracking-[0.18em] text-[#24d7e8] ring-1 ring-[#08a7b5]/20">
  <LogIn size={14} /> Login required
  </div>
  <h3 className="mt-4 text-2xl font-black text-white">Continue as a registered tenant</h3>
  <p className="mt-3 text-sm leading-7 text-slate-300">
  To request <b className="text-white">{row.propertyName}</b> Unit <b className="text-white">{row.unitNumber || "-"}</b>, please login. Your selection will continue through tenant clearance, landlord approval and payment confirmation.
  </p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-white/[0.06] p-3 text-slate-300 transition hover:bg-white/[0.1] hover:text-white">
  <X size={20} />
  </button>
  </div>

  <div className="mt-6 rounded-3xl bg-[#202322] p-4 text-sm leading-7 text-slate-300 ring-1 ring-white/[0.06]">
  <b className="text-[#24d7e8]">Public portal rule:</b> Visitors can browse houses first. Formal requests require tenant login so records, screening and occupancy workflow remain protected.
  </div>

  <div className="mt-6 flex flex-col gap-3 sm:flex-row">
  <button type="button" onClick={onLogin} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#08a7b5] px-5 py-4 text-sm font-black text-white transition hover:bg-[#10c4d2]">
  Go to Login
  <ArrowRight size={17} />
  </button>
  <button type="button" onClick={onClose} className="inline-flex items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.05] px-5 py-4 text-sm font-black text-white transition hover:bg-white/[0.09]">
  Keep browsing
  </button>
  </div>
  </div>
  </div>
  );
}

function FilterBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
  <div>
  <div className="mb-3 text-sm font-black text-slate-200">{title}</div>
  {children}
  </div>
  );
}

function FilterSelect({
  value,
  onChange,
  options,
  label,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  label: string;
  disabled?: boolean;
}) {
  return (
  <select
  aria-label={label}
  value={value}
  disabled={disabled}
  onChange={(event) => onChange(event.target.value)}
  className="h-12 w-full rounded-2xl border border-white/[0.06] bg-[#252525] px-4 py-3 text-sm font-bold text-white outline-none transition focus:border-[#08a7b5]/50 disabled:cursor-not-allowed disabled:opacity-55" > {options.map((option) => (
  <option key={option.value} value={option.value}>
  {option.label}
  </option>
  ))}
  </select>
  );
}

function SideMetric({ label, value, icon }: { label: string; value: string; icon: ReactNode }) {
  return (
  <div className="rounded-2xl bg-[#252525] p-3 text-center ring-1 ring-white/[0.06]">
  <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-xl bg-[#08a7b5]/10 text-[#24d7e8]">{icon}</div>
  <div className="mt-2 text-lg font-black text-white">{value}</div>
  <div className="mt-1 text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">{label}</div>
  </div>
  );
}

function InfoPill({ icon, text }: { icon: ReactNode; text: string }) {
  return (
  <span className="inline-flex max-w-full items-center gap-2 rounded-xl bg-[#252525] px-3 py-2 text-xs font-bold text-slate-200 ring-1 ring-white/[0.06]">
  <span className="text-[#24d7e8]">{icon}</span>
  <span className="truncate">{text}</span>
  </span>
  );
}

function MiniSpec({ icon, label, value }: { icon: ReactNode; label: string; value: string | number }) {
  return (
  <div className="rounded-2xl bg-[#222524] p-3 ring-1 ring-white/[0.06]">
  <div className="flex items-center gap-2 text-slate-400">
  {icon}
  <span className="text-[10px] font-black uppercase tracking-[0.16em]">{label}</span>
  </div>
  <div className="mt-1 text-sm font-black text-white">{value}</div>
  </div>
  );
}

function DetailTile({ label, value }: { label: string; value: string }) {
  return (
  <div className="rounded-2xl bg-[#202322] p-4 ring-1 ring-white/[0.06]">
  <div className="text-[11px] font-black uppercase tracking-[0.16em] text-slate-500">{label}</div>
  <div className="mt-1 text-base font-black text-white">{value}</div>
  </div>
  );
}

function StatusChip({ icon, text }: { icon: ReactNode; text: string }) {
  return (
  <span className="inline-flex items-center gap-2 rounded-full bg-[#252525] px-3 py-2 text-xs font-black text-slate-300 ring-1 ring-white/[0.06]">
  <span className="text-[#24d7e8]">{icon}</span>
  {text}
  </span>
  );
}

function ListingSkeleton() {
  return (
  <div className="flex animate-pulse flex-col overflow-hidden rounded-[26px] border border-white/[0.06] bg-[#191b1a]">
  <div className="aspect-[16/10] bg-white/[0.06]" />
  <div className="space-y-4 p-4">
  <div className="h-4 w-24 rounded bg-white/[0.07]" />
  <div className="h-7 w-3/4 rounded bg-white/[0.07]" />
  <div className="space-y-2">
  <div className="h-9 rounded-xl bg-white/[0.07]" />
  <div className="h-9 rounded-xl bg-white/[0.07]" />
  </div>
  <div className="grid grid-cols-3 gap-2">
  <div className="h-14 rounded-2xl bg-white/[0.07]" />
  <div className="h-14 rounded-2xl bg-white/[0.07]" />
  <div className="h-14 rounded-2xl bg-white/[0.07]" />
  </div>
  <div className="grid grid-cols-2 gap-2">
  <div className="h-11 rounded-2xl bg-white/[0.07]" />
  <div className="h-11 rounded-2xl bg-white/[0.07]" />
  </div>
  </div>
  </div>
  );
}

function PaginationButton({ children, disabled, onClick }: { children: ReactNode; disabled: boolean; onClick: () => void }) {
  return (
  <button
  type="button"
  disabled={disabled}
  onClick={onClick}
  className="inline-flex items-center gap-1 rounded-xl bg-[#191b1a] px-4 py-2.5 text-sm font-black text-slate-300 ring-1 ring-white/[0.06] transition hover:bg-[#252525] disabled:cursor-not-allowed disabled:opacity-40" > {children}
  </button>
  );
}

async function publicApiFetch<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { cache: "no-store" });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
  throw new Error(data?.message || "Request failed");
  }

  return data as T;
}

function normalizeRows(payload: any): PublicListing[] {
  const items = Array.isArray(payload) ? payload : payload?.data || payload?.items || payload?.results || [];

  if (!Array.isArray(items)) return [];

  return items
  .map((item: any) => ({
  ...item,
  id: String(item.id || item.listingId || item.unitId || cryptoRandomId()),
  propertyName: item.propertyName || item.title || "Verified rental unit",
  unitNumber: item.unitNumber || item.unit || "-",
  monthlyRent: Number(item.monthlyRent || item.rent || 0),
  unitImageUrls: Array.isArray(item.unitImageUrls) ? item.unitImageUrls : [],
  gisReady: Boolean(item.gisReady),
  isReservable: item.isReservable !== false,
  }))
  .filter((item: PublicListing) => item.monthlyRent >= 0);
}

function deriveStats(rows: PublicListing[]) {
  return {
  available: rows.length,
  properties: new Set(rows.map((row) => row.propertyId).filter(Boolean)).size || rows.length,
  gisReady: rows.filter((row) => row.gisReady).length,
  };
}

function buildLocationHierarchyOptions(
  rows: PublicListing[],
  selected: { region: string; council: string; ward: string },
) {
  const regionRows = rows;
  const councilRows = rows.filter((row) => matchesOption(row.region, selected.region));
  const wardRows = councilRows.filter((row) => matchesOption(row.council, selected.council));
  const streetRows = wardRows.filter((row) => matchesOption(row.ward, selected.ward));

  return {
  regions: buildOptions(regionRows.map((row) => row.region), "All regions"),
  councils: buildOptions(councilRows.map((row) => row.council), "All councils"),
  wards: buildOptions(wardRows.map((row) => row.ward), "All wards"),
  streets: buildOptions(streetRows.map((row) => streetValue(row)), "All streets / mtaa"),
  };
}

function buildOptions(values: Array<string | null | undefined>, allLabel: string) {
  const options = new Map<string, string>();

  values.forEach((value) => {
  const normalized = optionValue(value);
  if (!normalized) return;
  options.set(normalized, optionLabel(value));
  });

  return [
  { value: "ALL", label: allLabel },
  ...Array.from(options.entries())
  .sort((a, b) => a[1].localeCompare(b[1]))
  .map(([value, label]) => ({ value, label })),
  ];
}

function optionValue(value?: string | null) {
  return String(value || "").trim().replace(/\s+/g, " ").toUpperCase();
}

function optionLabel(value?: string | null) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function matchesOption(value: string | null | undefined, selected: string) {
  return selected === "ALL" || optionValue(value) === selected;
}

function matchesStreetOption(row: PublicListing, selected: string) {
  if (selected === "ALL") return true;
  return optionValue(streetValue(row)) === selected || optionValue(row.road) === selected || optionValue(row.localArea) === selected;
}

function streetValue(row: PublicListing) {
  return row.road || row.localArea || row.mapAddress || "";
}

function buildLocationHaystack(row: PublicListing) {
  return [row.region, row.council, row.ward, row.localArea, row.road, row.mapAddress].filter(Boolean).join(" ");
}

function sortRows(rows: PublicListing[], sortBy: string) {
  const copy = [...rows];

  if (sortBy === "CHEAPEST") return copy.sort((a, b) => Number(a.monthlyRent || 0) - Number(b.monthlyRent || 0));
  if (sortBy === "EXPENSIVE") return copy.sort((a, b) => Number(b.monthlyRent || 0) - Number(a.monthlyRent || 0));
  if (sortBy === "GIS_READY") return copy.sort((a, b) => Number(Boolean(b.gisReady)) - Number(Boolean(a.gisReady)));

  return copy.sort((a, b) => {
  const scoreA = Number(Boolean(a.gisReady)) + Number(Boolean(a.coverImageUrl || a.unitImageUrls?.length));
  const scoreB = Number(Boolean(b.gisReady)) + Number(Boolean(b.coverImageUrl || b.unitImageUrls?.length));
  return scoreB - scoreA || String(a.propertyName).localeCompare(String(b.propertyName));
  });
}

function rentMatches(monthlyRent: number, range: RentRange) {
  if (range === "UNDER_250K") return monthlyRent < 250000;
  if (range === "250K_1M") return monthlyRent >= 250000 && monthlyRent <= 1000000;
  if (range === "ABOVE_1M") return monthlyRent > 1000000;
  return true;
}

function rentRangeLabel(range: RentRange) {
  const labels: Record<RentRange, string> = {
  ALL: "All rent",
  UNDER_250K: "< 250K",
  "250K_1M": "250K - 1M",
  ABOVE_1M: "> 1M",
  };
  return labels[range];
}

function sortLabel(sortBy: string) {
  const labels: Record<string, string> = {
  BEST_MATCH: "Best match",
  CHEAPEST: "Lowest rent",
  EXPENSIVE: "Highest rent",
  GIS_READY: "GIS ready first",
  };
  return labels[sortBy] || clean(sortBy);
}

function normalizeType(value?: string | null) {
  const normalized = String(value || "HOUSE").toUpperCase().replace(/[\s-]+/g, "_");
  if (normalized.includes("APARTMENT")) return "APARTMENT";
  if (normalized.includes("ROOM") || normalized.includes("SINGLE")) return "ROOM";
  if (normalized.includes("SHOP") || normalized.includes("COMMERCIAL")) return "COMMERCIAL";
  if (normalized.includes("OFFICE")) return "OFFICE";
  if (normalized.includes("HOSTEL")) return "HOSTEL";
  return "HOUSE";
}

function placeholderVisual(type: string) {
  const iconClass = "h-6 w-6";
  const visuals: Record<string, { label: string; className: string; icon: ReactNode }> = {
  APARTMENT: { label: "Apartment", className: "bg-gradient-to-br from-slate-800 via-cyan-900 to-slate-950", icon: <Building2 className={iconClass} /> },
  ROOM: { label: "Room / Unit", className: "bg-gradient-to-br from-emerald-950 via-teal-900 to-slate-950", icon: <BedDouble className={iconClass} /> },
  COMMERCIAL: { label: "Commercial", className: "bg-gradient-to-br from-amber-950 via-orange-900 to-slate-950", icon: <Building2 className={iconClass} /> },
  OFFICE: { label: "Office", className: "bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950", icon: <Building2 className={iconClass} /> },
  HOSTEL: { label: "Hostel", className: "bg-gradient-to-br from-purple-950 via-fuchsia-950 to-slate-950", icon: <BedDouble className={iconClass} /> },
  HOUSE: { label: "House", className: "bg-gradient-to-br from-cyan-950 via-slate-900 to-emerald-950", icon: <Home className={iconClass} /> },
  };

  return visuals[type] || visuals.HOUSE;
}

function shortLocation(row: PublicListing) {
  return [row.council || row.region, row.ward || row.localArea || row.road].filter(Boolean).join(" / ") || row.mapAddress || "Location pending";
}

function longLocation(row: PublicListing) {
  return [row.region, row.council, row.ward, row.localArea, row.road].filter(Boolean).join(" / ") || row.mapAddress || "Location summary pending.";
}

function getLocationKey(row: PublicListing) {
  return [row.region, row.council, row.ward].filter(Boolean).join("__") || "LOCATION_PENDING";
}

function absoluteUploadUrl(url?: string | null) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function paymentPreview(monthlyRent: number, cycleMonths: number) {
  const rentTotal = monthlyRent * cycleMonths;
  const whtAmount = rentTotal * 0.1;
  const levy40 = monthlyRent * 0.4;
  const totalPayable = rentTotal + whtAmount + levy40;

  return { rentTotal, whtAmount, levy40, totalPayable };
}

function money(value?: number | string | null) {
  const amount = Number(value || 0);
  return `TZS ${amount.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function clean(value?: string | null) {
  return String(value || "-").replaceAll("_", " ");
}

function cryptoRandomId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function paginationWindow(current: number, total: number): Array<number | "..."> {
  if (total <= 5) return Array.from({ length: total }, (_, index) => index + 1);

  const pages = new Set<number>([1, total, current, Math.max(1, current - 1), Math.min(total, current + 1)]);
  const sorted = Array.from(pages).sort((a, b) => a - b);
  const result: Array<number | "..."> = [];

  sorted.forEach((pageNumber, index) => {
  if (index > 0 && pageNumber - Number(sorted[index - 1]) > 1) result.push("...");
  result.push(pageNumber);
  });

  return result;
}
