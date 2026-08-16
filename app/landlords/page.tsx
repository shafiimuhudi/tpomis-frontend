"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  Home,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  UserPlus,
  UserRound,
  WalletCards,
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

type LandlordRow = {
  id: string;
  fullName: string;
  phone?: string | null;
  email?: string | null;
  nidaNumber?: string | null;
  tinNumber?: string | null;
  address?: string | null;
  status?: string | null;
  createdAt?: string | null;

  propertiesCount?: number;
  unitsCount?: number;
  occupiedUnits?: number;
  availableUnits?: number;
  reservedUnits?: number;
  activeOccupancies?: number;
  rentalRequests?: number;
  pendingRequests?: number;
  approvedRequests?: number;
  totalRent?: number;
  whtAmount?: number;
  levyAmount?: number;
  totalPayable?: number;
  complianceAlerts?: number;
  inspections?: number;
  riskScore?: number;

  properties?: any[];
};

type CreateLandlordForm = {
  fullName: string;
  phone: string;
  email: string;
  nidaNumber: string;
  tinNumber: string;
  address: string;
};

type NidaValidationResponse = {
  valid: boolean;
  available: boolean;
  normalizedNida?: string;
  formattedNida?: string;
  dateOfBirth?: string;
  age?: number;
  duplicateScope?: string;
  message?: string;
};

type NidaClientValidation = {
  valid: boolean;
  normalized: string;
  formatted: string;
  dateOfBirth?: string;
  age?: number;
  message: string;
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

const statusOptions = ["ALL", "ACTIVE", "INACTIVE", "SUSPENDED", "BLACKLISTED"];
const riskOptions = ["ALL", "LOW", "MEDIUM", "HIGH"];

export default function LandlordsPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [landlords, setLandlords] = useState<LandlordRow[]>([]);
  const [meta, setMeta] = useState<Meta>(emptyMeta);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [risk, setRisk] = useState("ALL");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<LandlordRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [loading, setLoading] = useState(false);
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
  }, [search, status, risk]);

  const enriched = useMemo(() => enrichLandlords(landlords), [landlords]);

  const filtered = useMemo(() => {
  const q = search.trim().toLowerCase();

  return enriched.filter((row) => {
  const matchesSearch =
  !q ||
  [
  row.fullName,
  row.phone || "",
  row.email || "",
  row.nidaNumber || "",
  row.tinNumber || "",
  row.address || "",
  ]
  .join(" ")
  .toLowerCase()
  .includes(q);

  const matchesStatus = status === "ALL" || normalizeStatus(row.status) === status;
  const matchesRisk = risk === "ALL" || riskLevel(row.riskScore || 0) === risk;

  return matchesSearch && matchesStatus && matchesRisk;
  });
  }, [enriched, search, status, risk]);

  const pageRows = useMemo(() => {
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = (safePage - 1) * pageSize;

  setMeta({
  page: safePage,
  limit: pageSize,
  total,
  totalPages,
  hasNextPage: safePage < totalPages,
  hasPreviousPage: safePage > 1,
  });

  return filtered.slice(start, start + pageSize);
  }, [filtered, page]);

  const stats = useMemo(() => {
  const total = enriched.length;
  const active = enriched.filter((row) => normalizeStatus(row.status) === "ACTIVE").length;
  const suspended = enriched.filter((row) => normalizeStatus(row.status) === "SUSPENDED").length;
  const properties = enriched.reduce((sum, row) => sum + (row.propertiesCount || 0), 0);
  const units = enriched.reduce((sum, row) => sum + (row.unitsCount || 0), 0);
  const occupied = enriched.reduce((sum, row) => sum + (row.occupiedUnits || 0), 0);
  const available = enriched.reduce((sum, row) => sum + (row.availableUnits || 0), 0);
  const pendingRequests = enriched.reduce((sum, row) => sum + (row.pendingRequests || 0), 0);
  const wht = enriched.reduce((sum, row) => sum + (row.whtAmount || 0), 0);
  const levy = enriched.reduce((sum, row) => sum + (row.levyAmount || 0), 0);
  const alerts = enriched.reduce((sum, row) => sum + (row.complianceAlerts || 0), 0);
  const highRisk = enriched.filter((row) => riskLevel(row.riskScore || 0) === "HIGH").length;

  return {
  total,
  active,
  suspended,
  properties,
  units,
  occupied,
  available,
  pendingRequests,
  wht,
  levy,
  alerts,
  highRisk,
  };
  }, [enriched]);

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const payload = await loadLandlordsPayload();
  setLandlords(normalizeLandlords(payload));
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load landlords registry.",
  });
  setLandlords([]);
  setMeta(emptyMeta);
  } finally {
  setLoading(false);
  }
  }

  async function loadLandlordsPayload() {
  const endpoints = [
  "/landlords/intelligence",
  "/landlords?include=properties,units,occupancies,payments,alerts",
  "/landlords",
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

  throw lastError instanceof Error ? lastError : new Error("Unable to load landlord registry.");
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
  activePath="/landlords"
  title="Landlord Intelligence Registry"
  subtitle="Ownership, property stock, occupancy activity, revenue, WHT/levy and compliance visibility."
  actions={
  <div className="flex flex-wrap items-center gap-3">
  <button
  type="button"
  onClick={() => setCreateOpen(true)}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-emerald-600 px-5 text-sm font-black text-white shadow-lg shadow-emerald-950/20 transition hover:bg-emerald-500" > <UserPlus size={16} />
  Add Landlord
  </button>
  <ThemeRefreshButton onClick={load} loading={loading} />
  </div>
  } > <div className="space-y-6">
  {notice && <Notice notice={notice} />}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
  <Metric title="Landlords" value={stats.total} icon={<UserRound size={20} />} />
  <Metric title="Active" value={stats.active} icon={<CheckCircle2 size={20} />} />
  <Metric title="Properties" value={stats.properties} icon={<Building2 size={20} />} />
  <Metric title="Units" value={stats.units} icon={<Home size={20} />} />
  <Metric title="Occupied" value={stats.occupied} icon={<MapPin size={20} />} />
  <Metric title="Available" value={stats.available} icon={<Home size={20} />} />
  </section>

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
  <Metric title="Pending Requests" value={stats.pendingRequests} icon={<AlertTriangle size={20} />} />
  <Metric title="WHT 10%" value={money(stats.wht)} icon={<WalletCards size={20} />} />
  <Metric title="Levy 40%" value={money(stats.levy)} icon={<WalletCards size={20} />} />
  <Metric title="Compliance Alerts" value={stats.alerts} icon={<ShieldAlert size={20} />} />
  <Metric title="High Risk" value={stats.highRisk} icon={<ShieldAlert size={20} />} />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">Landlord Registry</h2>
  <p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
  Live operational records with ownership intelligence, request pipeline, payment
  responsibility and compliance monitoring.
  </p>
  </div>

  <div className="grid w-full grid-cols-1 gap-3 md:grid-cols-3 xl:max-w-[940px]">
  <SearchInput value={search} onChange={setSearch} />
  <select
  value={status}
  onChange={(event) => setStatus(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60" > {statusOptions.map((option) => (
  <option key={option} value={option}>
  {option === "ALL" ? "All status" : option}
  </option>
  ))}
  </select>
  <select
  value={risk}
  onChange={(event) => setRisk(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60" > {riskOptions.map((option) => (
  <option key={option} value={option}>
  {option === "ALL" ? "All risk levels" : `${option} risk`}
  </option>
  ))}
  </select>
  </div>
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-3 border-b border-white/[0.05] pb-4 md:flex-row md:items-center md:justify-between">
  <div>
  <h3 className="text-sm font-black uppercase text-[#9fb8c9]">
  Ownership & Compliance Intelligence
  </h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  Properties, units, occupancy status, payment taxes and compliance risk.
  </p>
  </div>
  <PaginationControls meta={meta} loading={loading} setPage={setPage} />
  </div>

  <div className="mt-4 overflow-x-auto rounded-[20px] ring-1 ring-white/[0.05]">
  <table className="w-full min-w-[1280px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-xs uppercase text-[#9fb8c9]">
  <tr>
  <th className="px-5 py-4">Landlord</th>
  <th className="px-5 py-4">Contact</th>
  <th className="px-5 py-4">Properties</th>
  <th className="px-5 py-4">Units</th>
  <th className="px-5 py-4">Occupied</th>
  <th className="px-5 py-4">Available</th>
  <th className="px-5 py-4">Pending</th>
  <th className="px-5 py-4">WHT</th>
  <th className="px-5 py-4">Levy</th>
  <th className="px-5 py-4">Risk</th>
  <th className="px-5 py-4">Status</th>
  <th className="px-5 py-4 text-right">Actions</th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] bg-[var(--tp-card-row)] text-[#d7dddb]">
  {pageRows.map((row) => (
  <tr key={row.id} className="hover:bg-white/[0.025]">
  <td className="px-5 py-4">
  <div className="font-black text-white">{row.fullName}</div>
  <div className="text-xs text-[#9ca3af]">
  NIN: {row.nidaNumber || "-"} - TIN: {row.tinNumber || "-"}
  </div>
  </td>
  <td className="px-5 py-4">
  <div className="flex items-center gap-2">
  <Phone size={14} className="text-[#12d7e6]" />
  {row.phone || "-"}
  </div>
  <div className="mt-1 flex items-center gap-2 text-xs text-[#9ca3af]">
  <Mail size={13} />
  {row.email || "-"}
  </div>
  </td>
  <td className="px-5 py-4 font-black text-white">{row.propertiesCount || 0}</td>
  <td className="px-5 py-4 font-black text-white">{row.unitsCount || 0}</td>
  <td className="px-5 py-4 text-[#12d7e6]">{row.occupiedUnits || 0}</td>
  <td className="px-5 py-4 text-emerald-300">{row.availableUnits || 0}</td>
  <td className="px-5 py-4 text-orange-300">{row.pendingRequests || 0}</td>
  <td className="px-5 py-4 text-orange-300">{money(row.whtAmount || 0)}</td>
  <td className="px-5 py-4 text-cyan-300">{money(row.levyAmount || 0)}</td>
  <td className="px-5 py-4">
  <RiskBadge score={row.riskScore || 0} />
  </td>
  <td className="px-5 py-4">
  <StatusBadge status={row.status || "ACTIVE"} />
  </td>
  <td className="px-5 py-4">
  <div className="flex justify-end">
  <button
  type="button"
  onClick={() => setSelected(row)}
  className="inline-flex items-center gap-2 rounded-[14px] bg-[#0d919c] px-4 py-3 text-xs font-black text-white transition hover:bg-[#0aa6b3]" > <Eye size={15} />
  Details
  </button>
  </div>
  </td>
  </tr>
  ))}

  {!pageRows.length && (
  <tr>
  <td colSpan={12} className="px-5 py-12 text-center text-[#9ca3af]">
  No landlord records found.
  </td>
  </tr>
  )}
  </tbody>
  </table>
  </div>

  <BottomPager meta={meta} loading={loading} setPage={setPage} />
  </div>
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <h2 className="text-lg font-black text-white">Landlord Intelligence Logic</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  This page validates landlord ownership, request responsibility, payment trail,
  tax/levy visibility and compliance readiness.
  </p>

  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {[
  "1. Landlord owns verified properties and units.",
  "2. Tenant requests are linked to landlord units.",
  "3. Approval triggers payment invoice with WHT 10% and levy 40%.",
  "4. Payment confirmation activates occupancy and locks audit trail.",
  "5. Occupied units leave marketplace until expected availability.",
  "6. Compliance alerts are attached to landlord/property/unit.",
  "7. Inspections and field verification support enforcement.",
  "8. National reports aggregate landlord revenue and compliance risk.",
  ].map((item) => (
  <div key={item} className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm font-black text-white">
  {item}
  </div>
  ))}
  </div>
  </section>
  </div>

  {createOpen && (
  <CreateLandlordModal
  existingLandlords={enriched}
  onClose={() => setCreateOpen(false)}
  onCreated={async (landlord) => {
  setCreateOpen(false);
  setNotice({
  type: "success",
  text: landlord?.portalAccount?.credentialsEmailSent
  ? "Landlord created successfully. Portal credentials have been sent by email."
  : landlord?.portalAccount?.temporaryPassword
  ? `Landlord created successfully. Email was not sent, temporary password: ${landlord.portalAccount.temporaryPassword}`
  : "Landlord created successfully.",
  });
  await load();
  }}
  />
  )}

  {selected && <LandlordDetailsModal landlord={selected} onClose={() => setSelected(null)} />}
  </TpomsAppShell>
  );
}

function normalizeLandlords(payload: any): LandlordRow[] {
  const source = payload?.items || payload?.data || payload?.landlords || payload;

  if (!Array.isArray(source)) return [];

  return source.map((item: any): LandlordRow => {
  const properties = item.properties || item.Property || [];
  const allUnits = properties.flatMap((property: any) => property.units || property.propertyUnits || []);

  const paymentRows =
  item.payments ||
  item.paymentTransactions ||
  properties.flatMap((property: any) =>
  (property.rentalRequests || []).flatMap((request: any) => request.payments || request.paymentTransactions || []),
  );

  const requests =
  item.rentalRequests ||
  properties.flatMap((property: any) =>
  (property.listings || property.propertyListings || []).flatMap((listing: any) => listing.rentalRequests || []),
  );

  const alerts =
  item.complianceAlerts ||
  properties.flatMap((property: any) => property.complianceAlerts || []);

  const occupiedUnits = allUnits.filter((unit: any) => normalizeStatus(unit.status) === "OCCUPIED").length;
  const availableUnits = allUnits.filter((unit: any) => normalizeStatus(unit.status) === "AVAILABLE").length;
  const reservedUnits = allUnits.filter((unit: any) => normalizeStatus(unit.status) === "RESERVED").length;
  const pendingRequests = requests.filter((request: any) =>
  ["PENDING", "PAYMENT_PENDING", "APPROVED"].includes(normalizeStatus(request.status)),
  ).length;

  const totalRent = paymentRows.reduce((sum: number, payment: any) => sum + amount(payment.rentAmount || payment.rentTotal), 0);
  const whtAmount = paymentRows.reduce(
  (sum: number, payment: any) =>
  sum +
  amount(payment.governmentLevy || payment.whtAmount || payment.rawResponse?.whtAmount),
  0,
  );
  const levyAmount = paymentRows.reduce(
  (sum: number, payment: any) =>
  sum +
  amount(payment.councilLevy || payment.levyAmount || payment.rawResponse?.firstMonthLevy),
  0,
  );
  const totalPayable = paymentRows.reduce((sum: number, payment: any) => sum + amount(payment.amount || payment.totalPayable), 0);

  const riskScore = calculateRiskScore({
  alerts: alerts.length,
  pendingRequests,
  occupiedUnits,
  units: allUnits.length,
  status: item.status,
  });

  return {
  id: item.id,
  fullName: item.fullName || item.name || "Unknown Landlord",
  phone: item.phone,
  email: item.email,
  nidaNumber: item.nidaNumber,
  tinNumber: item.tinNumber,
  address: item.address,
  status: item.status || "ACTIVE",
  createdAt: item.createdAt,
  propertiesCount: Number(item.propertiesCount ?? properties.length ?? 0),
  unitsCount: Number(item.unitsCount ?? allUnits.length ?? 0),
  occupiedUnits: Number(item.occupiedUnits ?? occupiedUnits ?? 0),
  availableUnits: Number(item.availableUnits ?? availableUnits ?? 0),
  reservedUnits: Number(item.reservedUnits ?? reservedUnits ?? 0),
  activeOccupancies: Number(item.activeOccupancies ?? occupiedUnits ?? 0),
  rentalRequests: Number(item.rentalRequestsCount ?? requests.length ?? 0),
  pendingRequests: Number(item.pendingRequests ?? pendingRequests ?? 0),
  approvedRequests: Number(item.approvedRequests ?? 0),
  totalRent: Number(item.totalRent ?? totalRent ?? 0),
  whtAmount: Number(item.whtAmount ?? whtAmount ?? 0),
  levyAmount: Number(item.levyAmount ?? levyAmount ?? 0),
  totalPayable: Number(item.totalPayable ?? totalPayable ?? 0),
  complianceAlerts: Number(item.complianceAlertsCount ?? alerts.length ?? 0),
  inspections: Number(item.inspectionsCount ?? 0),
  riskScore: Number(item.riskScore ?? riskScore ?? 0),
  properties,
  };
  });
}

function enrichLandlords(rows: LandlordRow[]) {
  return rows.map((row) => ({
  ...row,
  riskScore: row.riskScore ?? calculateRiskScore({
  alerts: row.complianceAlerts || 0,
  pendingRequests: row.pendingRequests || 0,
  occupiedUnits: row.occupiedUnits || 0,
  units: row.unitsCount || 0,
  status: row.status,
  }),
  }));
}

function calculateRiskScore(input: {
  alerts: number;
  pendingRequests: number;
  occupiedUnits: number;
  units: number;
  status?: string | null;
}) {
  let score = 0;

  score += Math.min(input.alerts * 18, 60);
  score += Math.min(input.pendingRequests * 4, 20);

  if (input.units > 0 && input.occupiedUnits === 0) score += 10;
  if (normalizeStatus(input.status) === "SUSPENDED") score += 25;
  if (normalizeStatus(input.status) === "BLACKLISTED") score += 50;

  return Math.min(score, 100);
}

function normalizeStatus(value?: string | null) {
  return String(value || "").trim().toUpperCase();
}

function riskLevel(score: number) {
  if (score >= 60) return "HIGH";
  if (score >= 30) return "MEDIUM";
  return "LOW";
}

function amount(value: any) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function money(value: number) {
  return `TZS ${Math.round(value || 0).toLocaleString()}`;
}

function formatDate(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString();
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

function SearchInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
  <div className="relative">
  <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#12d7e6]" />
  <input
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder="Search landlord, phone, email, NIN, TIN..."
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const normalized = normalizeStatus(status);
  const className =
  normalized === "ACTIVE"
  ? "bg-emerald-500/10 text-emerald-300"
  : normalized === "SUSPENDED" || normalized === "BLACKLISTED"
  ? "bg-red-500/10 text-red-300"
  : "bg-orange-500/10 text-orange-300";

  return (
  <span className={`rounded-full px-3 py-1 text-xs font-black ${className}`}>
  {normalized || "UNKNOWN"}
  </span>
  );
}

function RiskBadge({ score }: { score: number }) {
  const level = riskLevel(score);
  const className =
  level === "HIGH"
  ? "bg-red-500/10 text-red-300"
  : level === "MEDIUM"
  ? "bg-orange-500/10 text-orange-300"
  : "bg-emerald-500/10 text-emerald-300";

  return (
  <span className={`rounded-full px-3 py-1 text-xs font-black ${className}`}>
  {level} - {score}%
  </span>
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

const initialLandlordForm: CreateLandlordForm = {
  fullName: "",
  phone: "",
  email: "",
  nidaNumber: "",
  tinNumber: "",
  address: "",
};

function CreateLandlordModal({
  existingLandlords,
  onClose,
  onCreated,
}: {
  existingLandlords: LandlordRow[];
  onClose: () => void;
  onCreated: (landlord: any) => void | Promise<void>;
}) {
  const [form, setForm] = useState<CreateLandlordForm>(initialLandlordForm);
  const [checkingNida, setCheckingNida] = useState(false);
  const [nidaServer, setNidaServer] = useState<NidaValidationResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nidaClient = useMemo(() => validateNidaClient(form.nidaNumber), [form.nidaNumber]);
  const phoneValid = form.phone.replace(/\D/g, "").length >= 9;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const localDuplicate = useMemo(() => {
  if (!nidaClient.valid) return false;
  return existingLandlords.some(
  (landlord) => normalizeNida(landlord.nidaNumber || "") === nidaClient.normalized,
  );
  }, [existingLandlords, nidaClient.normalized, nidaClient.valid]);

  useEffect(() => {
  setNidaServer(null);

  if (!nidaClient.valid) {
  setCheckingNida(false);
  return;
  }

  if (localDuplicate) {
  setCheckingNida(false);
  setNidaServer({
  valid: true,
  available: false,
  normalizedNida: nidaClient.normalized,
  formattedNida: nidaClient.formatted,
  message: "This NIDA/NIN already exists in the loaded landlord registry.",
  });
  return;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(async () => {
  setCheckingNida(true);
  try {
  const payload = await apiFetch<NidaValidationResponse>(
  `/landlords/validate-nida?nidaNumber=${encodeURIComponent(nidaClient.normalized)}`,
  { signal: controller.signal },
  );
  setNidaServer(payload);
  } catch (err: any) {
  if (err?.name !== "AbortError") {
  setNidaServer({
  valid: nidaClient.valid,
  available: !localDuplicate,
  normalizedNida: nidaClient.normalized,
  formattedNida: nidaClient.formatted,
  message: "Format is valid. Server uniqueness check will be enforced when saving.",
  });
  }
  } finally {
  setCheckingNida(false);
  }
  }, 450);

  return () => {
  window.clearTimeout(timer);
  controller.abort();
  };
  }, [localDuplicate, nidaClient.formatted, nidaClient.normalized, nidaClient.valid]);

  function updateField(key: keyof CreateLandlordForm, value: string) {
  setError(null);
  setForm((current) => ({
  ...current,
  [key]: key === "nidaNumber" ? formatNida(value) : value,
  }));
  }

  async function submit() {
  setError(null);

  if (form.fullName.trim().length < 3) {
  setError("Enter the landlord full name.");
  return;
  }

  if (!phoneValid) {
  setError("Enter a valid phone number.");
  return;
  }

  if (!emailValid) {
  setError("Enter a valid email so the landlord receives credentials.");
  return;
  }

  if (!nidaClient.valid) {
  setError(nidaClient.message);
  return;
  }

  if (nidaServer && nidaServer.available === false) {
  setError(nidaServer.message || "NIDA/NIN already exists.");
  return;
  }

  setSubmitting(true);
  try {
  const created = await apiFetch<any>("/landlords", {
  method: "POST",
  body: JSON.stringify({
  fullName: form.fullName.trim(),
  phone: form.phone.trim(),
  email: form.email.trim().toLowerCase(),
  nidaNumber: nidaClient.normalized,
  tinNumber: form.tinNumber.trim() || undefined,
  address: form.address.trim() || undefined,
  status: "ACTIVE",
  }),
  });
  await onCreated(created);
  } catch (err) {
  setError(err instanceof Error ? err.message : "Failed to create landlord.");
  } finally {
  setSubmitting(false);
  }
  }

  const nidaOk = nidaClient.valid && !checkingNida && nidaServer?.available !== false;
  const disabled =
  submitting ||
  checkingNida ||
  form.fullName.trim().length < 3 ||
  !phoneValid ||
  !emailValid ||
  !nidaClient.valid ||
  nidaServer?.available === false;

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
  <div className="max-h-[92vh] w-full max-w-4xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">Add New Landlord</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Create a landlord registry record and send portal login credentials by email.
  </p>
  </div>
  <button
  type="button"
  onClick={onClose}
  disabled={submitting}
  className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)] disabled:opacity-50" > <X size={18} />
  </button>
  </div>

  <div className="mt-5 rounded-[20px] border border-[#12d7e6]/20 bg-[#0d919c]/10 p-4 text-sm text-[#c7f9ff]">
  <div className="flex gap-3">
  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#12d7e6]" />
  <div>
  <div className="font-black text-white">NIDA/NIN live validation is enabled</div>
  <p className="mt-1 text-[#9fb8c9]">
  Accepted format follows the Tanzania NIDA style: <strong>YYYYMMDD-#####-#####-##</strong>,
  example <strong>19501007-11101-00001-26</strong>. The value is stored as 20 digits and checked for duplicates.
  </p>
  </div>
  </div>
  </div>

  {error && (
  <div className="mt-4 rounded-[18px] bg-red-500/10 px-5 py-4 text-sm font-bold text-red-300 ring-1 ring-red-500/20">
  {error}
  </div>
  )}

  <div className="mt-5 grid gap-4 md:grid-cols-2">
  <FormField
  label="Full name"
  value={form.fullName}
  onChange={(value) => updateField("fullName", value)}
  placeholder="Example: Michael Test Landlord"
  required
  />
  <FormField
  label="Phone"
  value={form.phone}
  onChange={(value) => updateField("phone", value)}
  placeholder="Example: 0712000001"
  required
  />
  <FormField
  label="Email for credentials"
  value={form.email}
  onChange={(value) => updateField("email", value)}
  placeholder="landlord@example.com"
  required
  />
  <FormField
  label="TIN number"
  value={form.tinNumber}
  onChange={(value) => updateField("tinNumber", value)}
  placeholder="TIN-DSM-0001"
  />
  </div>

  <div className="mt-4">
  <label className="text-xs font-black uppercase text-[#9fb8c9]">
  NIN / NIDA Number <span className="text-red-300">*</span>
  </label>
  <div className="mt-2 flex flex-col gap-3 xl:flex-row xl:items-center">
  <input
  value={form.nidaNumber}
  onChange={(event) => updateField("nidaNumber", event.target.value)}
  placeholder="19501007-11101-00001-26"
  className="h-12 flex-1 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  <div
  className={`rounded-[14px] px-4 py-3 text-xs font-black ring-1 ${
  nidaOk
  ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20"
  : checkingNida
  ? "bg-cyan-500/10 text-cyan-300 ring-cyan-500/20"
  : "bg-orange-500/10 text-orange-300 ring-orange-500/20"
  }`} > {checkingNida ? "Checking uniqueness..." : nidaOk ? "Valid & available" : "Needs attention"}
  </div>
  </div>
  <div className="mt-2 flex flex-col gap-1 text-xs text-[#9ca3af] md:flex-row md:items-center md:justify-between">
  <span>{checkingNida ? "Checking registry records..." : nidaServer?.message || nidaClient.message}</span>
  {nidaClient.valid && (
  <span>
  DOB: {formatDob(nidaClient.dateOfBirth)} - Age: {nidaClient.age ?? "-"}
  </span>
  )}
  </div>
  </div>

  <div className="mt-4">
  <FormTextArea
  label="Address"
  value={form.address}
  onChange={(value) => updateField("address", value)}
  placeholder="Physical address / street / ward / council"
  />
  </div>

  <div className="mt-6 flex flex-col gap-3 border-t border-white/[0.06] pt-5 md:flex-row md:items-center md:justify-between">
  <div className="text-sm text-[#9ca3af]">
  On save, TPOMS creates a LANDLORD portal account and emails temporary credentials automatically.
  </div>
  <div className="flex gap-3">
  <button
  type="button"
  onClick={onClose}
  disabled={submitting}
  className="rounded-[15px] bg-[var(--tp-control-surface)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--tp-control-hover)] disabled:opacity-50" > Cancel
  </button>
  <button
  type="button"
  onClick={submit}
  disabled={disabled}
  className="inline-flex items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 py-3 text-sm font-black text-white transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:opacity-50" > {submitting ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
  Create & Email Credentials
  </button>
  </div>
  </div>
  </div>
  </div>
  );
}

function FormField({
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
  <span className="text-xs font-black uppercase text-[#9fb8c9]">
  {label} {required && <span className="text-red-300">*</span>}
  </span>
  <input
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder={placeholder}
  className="mt-2 h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </label>
  );
}

function FormTextArea({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
  <label className="block">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">{label}</span>
  <textarea
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder={placeholder}
  rows={3}
  className="mt-2 w-full resize-none rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 py-3 text-sm font-bold text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </label>
  );
}

function normalizeNida(value?: string | null) {
  return String(value || "").replace(/\D/g, "").slice(0, 20);
}

function formatNida(value: string) {
  const digits = normalizeNida(value);
  return [digits.slice(0, 8), digits.slice(8, 13), digits.slice(13, 18), digits.slice(18, 20)]
  .filter(Boolean)
  .join("-");
}

function validateNidaClient(value: string): NidaClientValidation {
  const normalized = normalizeNida(value);
  const formatted = formatNida(normalized);

  if (!normalized) {
  return { valid: false, normalized, formatted, message: "NIDA/NIN number is required." };
  }

  if (normalized.length !== 20) {
  return {
  valid: false,
  normalized,
  formatted,
  message: "NIDA/NIN must contain exactly 20 digits. Example: 19501007-11101-00001-26.",
  };
  }

  const dob = normalized.slice(0, 8);
  const year = Number(dob.slice(0, 4));
  const month = Number(dob.slice(4, 6));
  const day = Number(dob.slice(6, 8));
  const parsed = new Date(Date.UTC(year, month - 1, day));
  const validDate =
  parsed.getUTCFullYear() === year &&
  parsed.getUTCMonth() === month - 1 &&
  parsed.getUTCDate() === day;

  if (!validDate) {
  return {
  valid: false,
  normalized,
  formatted,
  message: "Invalid date of birth. First 8 digits must be YYYYMMDD.",
  };
  }

  const today = new Date();
  const todayUtc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  if (parsed.getTime() > todayUtc.getTime()) {
  return { valid: false, normalized, formatted, message: "Date of birth cannot be in the future." };
  }

  let age = todayUtc.getUTCFullYear() - year;
  const birthdayThisYear = new Date(Date.UTC(todayUtc.getUTCFullYear(), month - 1, day));
  if (todayUtc.getTime() < birthdayThisYear.getTime()) age -= 1;

  if (age < 18) {
  return {
  valid: false,
  normalized,
  formatted,
  dateOfBirth: dob,
  age,
  message: "Landlord must be 18 years or older based on NIDA/NIN date of birth.",
  };
  }

  if (age > 120) {
  return {
  valid: false,
  normalized,
  formatted,
  dateOfBirth: dob,
  age,
  message: "NIDA/NIN date of birth appears invalid. Please verify the first 8 digits.",
  };
  }

  return {
  valid: true,
  normalized,
  formatted,
  dateOfBirth: dob,
  age,
  message: "NIDA/NIN format is valid. Checking uniqueness...",
  };
}

function formatDob(value?: string) {
  if (!value || value.length !== 8) return "-";
  return `${value.slice(6, 8)}/${value.slice(4, 6)}/${value.slice(0, 4)}`;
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
  <div className="flex flex-col gap-3 border-t border-white/[0.05] px-4 py-4 md:flex-row md:items-center md:justify-between">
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

function LandlordDetailsModal({ landlord, onClose }: { landlord: LandlordRow; onClose: () => void }) {
  const propertyPreview = landlord.properties?.slice(0, 6) || [];

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[90vh] w-full max-w-5xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">{landlord.fullName}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Landlord intelligence profile - ownership, payments, occupancy and compliance.
  </p>
  </div>
  <button
  type="button"
  onClick={onClose}
  className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]" > <X size={18} />
  </button>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Phone" value={landlord.phone || "-"} />
  <MiniInfo label="Email" value={landlord.email || "-"} />
  <MiniInfo label="NIN" value={landlord.nidaNumber || "-"} />
  <MiniInfo label="TIN" value={landlord.tinNumber || "-"} />
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
  <MiniInfo label="Properties" value={landlord.propertiesCount || 0} />
  <MiniInfo label="Units" value={landlord.unitsCount || 0} />
  <MiniInfo label="Occupied" value={landlord.occupiedUnits || 0} />
  <MiniInfo label="Available" value={landlord.availableUnits || 0} />
  <MiniInfo label="Risk Score" value={`${landlord.riskScore || 0}%`} />
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-3">
  <MiniInfo label="Total Rent" value={money(landlord.totalRent || 0)} />
  <MiniInfo label="WHT 10%" value={money(landlord.whtAmount || 0)} />
  <MiniInfo label="First Month Levy 40%" value={money(landlord.levyAmount || 0)} />
  </div>

  <div className="mt-6 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Property Preview</h4>
  <div className="mt-4 grid gap-3 md:grid-cols-2">
  {propertyPreview.map((property: any) => (
  <div key={property.id} className="rounded-[18px] bg-[var(--tp-card-row)] p-4">
  <div className="font-black">{property.propertyName || property.name || "Property"}</div>
  <div className="mt-1 text-sm text-[#9ca3af]">
  {property.council?.name || property.councilName || "-"} - {property.ward?.name || property.wardName || "-"}
  </div>
  <div className="mt-3 flex flex-wrap gap-2">
  <span className="rounded-full bg-[#0d919c]/20 px-3 py-1 text-xs font-black text-[#12d7e6]">
  {property.propertyType || "PROPERTY"}
  </span>
  <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-black text-emerald-300">
  {property.verificationStatus || "VERIFIED"}
  </span>
  </div>
  </div>
  ))}

  {!propertyPreview.length && (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm text-[#9ca3af]">
  No property preview available from API payload.
  </div>
  )}
  </div>
  </div>
  </div>
  </div>
  );
}

function MiniInfo({ label, value }: { label: string; value: ReactNode }) {
  return (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4">
  <div className="text-xs font-black uppercase text-[#9fb8c9]">{label}</div>
  <div className="mt-2 text-lg font-black text-white">{value}</div>
  </div>
  );
}
