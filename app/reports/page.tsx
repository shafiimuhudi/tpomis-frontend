"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Home,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

type Overview = {
  landlords: number;
  properties: number;
  units: number;
  tenants: number;
  activeOccupancy: number;
  availableUnits: number;
  rentalRequests: number;
  pendingRequests: number;
  complianceAlerts: number;
  highPriorityAlerts: number;
};

type Pair = {
  status?: string | null;
  severity?: string | null;
  council?: string | null;
  ward?: string | null;
  count?: number | null;
  activeOccupancy?: number | null;
};

type ReportState = {
  overview: Overview;
  occupancyByStatus: Pair[];
  unitsByStatus: Pair[];
  propertiesByVerification: Pair[];
  tenantsByStatus: Pair[];
  requestsByStatus: Pair[];
  complianceBySeverity: Pair[];
  complianceByStatus: Pair[];
  propertiesByCouncil: Pair[];
  occupancyByWard: Pair[];
};

const emptyOverview: Overview = {
  landlords: 0,
  properties: 0,
  units: 0,
  tenants: 0,
  activeOccupancy: 0,
  availableUnits: 0,
  rentalRequests: 0,
  pendingRequests: 0,
  complianceAlerts: 0,
  highPriorityAlerts: 0,
};

const initialState: ReportState = {
  overview: emptyOverview,
  occupancyByStatus: [],
  unitsByStatus: [],
  propertiesByVerification: [],
  tenantsByStatus: [],
  requestsByStatus: [],
  complianceBySeverity: [],
  complianceByStatus: [],
  propertiesByCouncil: [],
  occupancyByWard: [],
};

export default function ReportsPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [reports, setReports] = useState<ReportState>(initialState);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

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
  loadReports();
  }, [user]);

  const derived = useMemo(() => {
  const occupied = reports.overview.activeOccupancy;
  const units = reports.overview.units;
  const available = reports.overview.availableUnits;
  const requestPressure = reports.overview.rentalRequests;
  const compliance = reports.overview.complianceAlerts;

  return {
  occupancyRate: percent(occupied, units),
  availabilityRate: percent(available, units),
  pendingShare: percent(reports.overview.pendingRequests, Math.max(requestPressure, 1)),
  complianceRisk: compliance > 0 ? percent(reports.overview.highPriorityAlerts, compliance) : 0,
  };
  }, [reports.overview]);

  async function loadReports() {
  setLoading(true);
  setNotice(null);

  const endpoints = [
  ["overview", "/reports/overview"],
  ["occupancyByStatus", "/reports/occupancy-by-status"],
  ["unitsByStatus", "/reports/units-by-status"],
  ["propertiesByVerification", "/reports/properties-by-verification"],
  ["tenantsByStatus", "/reports/tenants-by-status"],
  ["requestsByStatus", "/reports/rental-requests-by-status"],
  ["complianceBySeverity", "/reports/compliance-by-severity"],
  ["complianceByStatus", "/reports/compliance-by-status"],
  ["propertiesByCouncil", "/reports/properties-by-council"],
  ["occupancyByWard", "/reports/occupancy-by-ward"],
  ] as const;

  try {
  const results = await Promise.allSettled(
  endpoints.map(([, endpoint]) => apiFetch<any>(endpoint)),
  );

  const next: ReportState = { ...initialState, overview: { ...emptyOverview } };
  let failed = 0;

  results.forEach((result, index) => {
  const [key] = endpoints[index];

  if (result.status === "fulfilled") {
  if (key === "overview") {
  next.overview = normalizeOverview(result.value);
  } else {
  (next[key] as Pair[]) = normalizePairs(result.value);
  }
  } else {
  failed += 1;
  }
  });

  setReports(next);
  setLastUpdated(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));

  if (failed > 0) {
  setNotice({
  type: "error",
  text: `${failed} report section${failed > 1 ? "s" : ""} could not be loaded. Available data is still shown.`,
  });
  }
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load reports data.",
  });
  } finally {
  setLoading(false);
  }
  }

  async function downloadCsv() {
  setNotice(null);

  try {
  const token = getToken();
  const response = await fetch(`${API_URL}/reports/summary.csv`, {
  headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });

  if (!response.ok) throw new Error("Failed to export report CSV.");

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `tpoms-summary-report-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);

  setNotice({ type: "success", text: "Summary report exported successfully." });
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to export report CSV.",
  });
  }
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
  activePath="/reports"
  title="Reports & Analytics"
  subtitle="Operational reports, occupancy analytics and national intelligence summaries."
  actions={
  <div className="flex flex-wrap items-center gap-3">
  <button
  onClick={downloadCsv}
  className="inline-flex items-center gap-2 rounded-2xl bg-[var(--tp-card-row)] px-4 py-3 text-sm font-bold text-white ring-1 ring-white/[0.06] hover:bg-[var(--tp-control-hover)]" > <FileSpreadsheet size={17} />
  Export CSV
  </button>
  <button
  onClick={loadReports}
  disabled={loading}
  className="inline-flex items-center gap-2 rounded-2xl bg-[#0097a7] px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60" > <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
  {loading ? "Refreshing..." : "Refresh"}
  </button>
  </div>
  } > <div className="space-y-6">
  {notice && <Notice notice={notice} />}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
  <Metric title="Landlords" value={reports.overview.landlords} icon={<Building2 size={20} />} />
  <Metric title="Properties" value={reports.overview.properties} icon={<Home size={20} />} />
  <Metric title="Units" value={reports.overview.units} icon={<BarChart3 size={20} />} />
  <Metric title="Tenants" value={reports.overview.tenants} icon={<Users size={20} />} />
  <Metric title="Active Occupancy" value={reports.overview.activeOccupancy} icon={<CheckCircle2 size={20} />} />
  <Metric title="Available Units" value={reports.overview.availableUnits} icon={<Home size={20} />} accent="green" />
  <Metric title="Rental Requests" value={reports.overview.rentalRequests} icon={<FileSpreadsheet size={20} />} />
  <Metric title="Pending Requests" value={reports.overview.pendingRequests} icon={<TrendingUp size={20} />} accent="yellow" />
  <Metric title="Compliance Alerts" value={reports.overview.complianceAlerts} icon={<ShieldAlert size={20} />} accent="red" />
  <Metric title="High Priority" value={reports.overview.highPriorityAlerts} icon={<AlertTriangle size={20} />} accent="red" />
  </section>

  <section className="grid grid-cols-1 gap-4 xl:grid-cols-4">
  <SignalCard label="Occupancy Rate" value={derived.occupancyRate} note="Active occupancies against registered units." />
  <SignalCard label="Availability Rate" value={derived.availabilityRate} note="Units currently available for tenant request." />
  <SignalCard label="Pending Request Share" value={derived.pendingShare} note="Requests still waiting in workflow." />
  <SignalCard label="High Priority Risk" value={derived.complianceRisk} note="Critical/high alerts among all alerts." />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">National Intelligence Summary</h2>
  <p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
  Aggregated operational view across properties, tenants, requests, occupancy and compliance.
  </p>
  </div>
  <span className="rounded-full bg-cyan-500/10 px-3 py-1 text-xs font-black uppercase tracking-[0.18em] text-cyan-300">
  {lastUpdated ? `Updated ${lastUpdated}` : "Live Data"}
  </span>
  </div>

  <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
  <ReportCard title="Occupancy by Status" rows={reports.occupancyByStatus} labelKey="status" />
  <ReportCard title="Units by Status" rows={reports.unitsByStatus} labelKey="status" />
  <ReportCard title="Properties by Verification" rows={reports.propertiesByVerification} labelKey="status" />
  <ReportCard title="Tenants by Status" rows={reports.tenantsByStatus} labelKey="status" />
  <ReportCard title="Rental Requests by Status" rows={reports.requestsByStatus} labelKey="status" />
  <ReportCard title="Compliance by Severity" rows={reports.complianceBySeverity} labelKey="severity" />
  <ReportCard title="Compliance by Status" rows={reports.complianceByStatus} labelKey="status" />
  <ReportCard title="Properties by Council" rows={reports.propertiesByCouncil} labelKey="council" limit={8} />
  <ReportCard
  title="Active Occupancy by Ward"
  rows={reports.occupancyByWard}
  labelKey="ward"
  valueKey="activeOccupancy"
  limit={8}
  wide
  />
  </div>
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start gap-3">
  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-cyan-500/10 text-cyan-300">
  <Download size={20} />
  </div>
  <div>
  <h2 className="text-lg font-black text-white">Reports Production Logic</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Reports are read-only intelligence views. They do not alter rental requests, payments, occupancy, unit availability or compliance workflows.
  </p>
  </div>
  </div>

  <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
  <LogicStep index="1" text="Collect verified operational records from current modules." />
  <LogicStep index="2" text="Aggregate property, tenant, unit, request and occupancy counts." />
  <LogicStep index="3" text="Summarize compliance alerts for officer and admin oversight." />
  <LogicStep index="4" text="Export safe CSV summaries for reporting and presentation." />
  </div>
  </section>
  </div>
  </TpomsAppShell>
  );
}

function Metric({
  title,
  value,
  icon,
  accent = "cyan",
}: {
  title: string;
  value: number;
  icon: ReactNode;
  accent?: "cyan" | "green" | "yellow" | "red";
}) {
  const palette = {
  cyan: "text-cyan-300 bg-cyan-500/10",
  green: "text-emerald-300 bg-emerald-500/10",
  yellow: "text-yellow-300 bg-yellow-500/10",
  red: "text-red-300 bg-red-500/10",
  }[accent];

  return (
  <div className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start justify-between gap-3">
  <div>
  <div className="text-xs font-black uppercase tracking-[0.16em] text-[#9fb8c9]">{title}</div>
  <div className="mt-3 text-3xl font-black text-white">{formatNumber(value)}</div>
  </div>
  <div className={`grid h-11 w-11 place-items-center rounded-2xl ${palette}`}>{icon}</div>
  </div>
  </div>
  );
}

function SignalCard({ label, value, note }: { label: string; value: number; note: string }) {
  return (
  <div className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-center justify-between gap-3">
  <div className="text-xs font-black uppercase tracking-[0.16em] text-[#9fb8c9]">{label}</div>
  <div className="text-lg font-black text-white">{value}%</div>
  </div>
  <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/[0.06]">
  <div className="h-full rounded-full bg-[#0097a7]" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
  </div>
  <p className="mt-3 text-sm text-[#9ca3af]">{note}</p>
  </div>
  );
}

function ReportCard({
  title,
  rows,
  labelKey,
  valueKey = "count",
  limit = 6,
  wide = false,
}: {
  title: string;
  rows: Pair[];
  labelKey: keyof Pair;
  valueKey?: keyof Pair;
  limit?: number;
  wide?: boolean;
}) {
  const visibleRows = rows.slice(0, limit);
  const maxValue = Math.max(...visibleRows.map((row) => Number(row[valueKey] || 0)), 1);

  return (
  <div className={`rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.05] ${wide ? "xl:col-span-2" : ""}`}>
  <div className="flex items-center justify-between gap-3">
  <div>
  <h3 className="text-base font-black text-white">{title}</h3>
  <p className="mt-1 text-xs text-[#9ca3af]">Live aggregated platform data.</p>
  </div>
  <span className="rounded-full bg-cyan-500/10 px-3 py-1 text-xs font-black text-cyan-300">
  {formatNumber(rows.length)} item{rows.length === 1 ? "" : "s"}
  </span>
  </div>

  <div className="mt-5 space-y-4">
  {visibleRows.map((row, index) => {
  const label = String(row[labelKey] || "-").replaceAll("_", " ");
  const value = Number(row[valueKey] || 0);
  const width = Math.max(5, (value / maxValue) * 100);

  return (
  <div key={`${title}-${label}-${index}`}>
  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
  <span className="max-w-[75%] truncate font-bold text-[#d7dddb]">{label}</span>
  <span className="font-black text-white">{formatNumber(value)}</span>
  </div>
  <div className="h-3 overflow-hidden rounded-full bg-white/[0.06]">
  <div className="h-full rounded-full bg-[#0097a7]" style={{ width: `${width}%` }} />
  </div>
  </div>
  );
  })}

  {visibleRows.length === 0 && (
  <div className="rounded-2xl bg-[var(--tp-card-row)] p-4 text-sm text-[#9ca3af] ring-1 ring-white/[0.05]">
  No data available yet.
  </div>
  )}
  </div>
  </div>
  );
}

function LogicStep({ index, text }: { index: string; text: string }) {
  return (
  <div className="rounded-2xl bg-[var(--tp-card-row)] p-4 text-sm text-[#d7dddb] ring-1 ring-white/[0.05]">
  <span className="mr-2 text-cyan-300">{index}.</span>
  {text}
  </div>
  );
}

function Notice({ notice }: { notice: { type: "success" | "error"; text: string } }) {
  const className =
  notice.type === "success"
  ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-200"
  : "border-red-500/20 bg-red-500/10 text-red-200";

  return <div className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${className}`}>{notice.text}</div>;
}

function normalizeOverview(value: any): Overview {
  return {
  landlords: Number(value?.landlords || 0),
  properties: Number(value?.properties || 0),
  units: Number(value?.units || 0),
  tenants: Number(value?.tenants || 0),
  activeOccupancy: Number(value?.activeOccupancy || 0),
  availableUnits: Number(value?.availableUnits || 0),
  rentalRequests: Number(value?.rentalRequests || 0),
  pendingRequests: Number(value?.pendingRequests || 0),
  complianceAlerts: Number(value?.complianceAlerts || 0),
  highPriorityAlerts: Number(value?.highPriorityAlerts || 0),
  };
}

function normalizePairs(value: any): Pair[] {
  if (!Array.isArray(value)) return [];
  return value.map((row) => ({
  status: row?.status ?? null,
  severity: row?.severity ?? null,
  council: row?.council ?? null,
  ward: row?.ward ?? null,
  count: Number(row?.count || 0),
  activeOccupancy: Number(row?.activeOccupancy || 0),
  }));
}

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString();
}

function percent(value: number, total: number) {
  if (!total || total <= 0) return 0;
  return Math.round((Number(value || 0) / Number(total)) * 100);
}
