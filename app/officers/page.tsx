"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
  Download,
  CheckCircle2,
  Eye,
  KeyRound,
  MapPin,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  UserRoundCheck,
  X,
  XCircle,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";
import { StatusBadge, formatDate } from "@/components/ui/tpoms-command-kit";

type OfficerRole = {
  id?: string;
  name: string;
  label?: string;
  description?: string;
  usersCount?: number;
};

type OfficerJurisdiction = {
  id?: string;
  officerId?: string;
  scopeLevel?: string | null;
  regionId?: string | null;
  regionName?: string | null;
  councilId?: string | null;
  councilName?: string | null;
  wardId?: string | null;
  wardName?: string | null;
  localAreaId?: string | null;
  localAreaName?: string | null;
  roadId?: string | null;
  roadName?: string | null;
  canApproveProperties?: boolean;
  canVerifyGis?: boolean;
  canHandleClearance?: boolean;
  canConfirmMoveOut?: boolean;
  canViewRevenue?: boolean;
  canManageCompliance?: boolean;
};

type LocationOption = {
  id: string;
  name: string;
  code?: string | null;
};

type LocationOptions = {
  regions: LocationOption[];
  councils: LocationOption[];
  wards: LocationOption[];
  localAreas: LocationOption[];
  roads: LocationOption[];
};

type OfficerRow = {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  status?: string | null;
  role?: {
  id?: string;
  name?: string;
  description?: string | null;
  } | string | null;
  roleId?: string | null;
  jurisdiction?: OfficerJurisdiction | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  credentials?: {
  emailSent?: boolean;
  reason?: string;
  temporaryPassword?: string;
  };
};

type Notice = {
  type: "success" | "error" | "info";
  text: string;
};

type PaginatedOfficers = {
  items: OfficerRow[];
  meta: {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  };
};

const defaultMeta = {
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};


const OFFICER_ROLE_FALLBACK: OfficerRole[] = [
  { name: "NATIONAL_ADMIN", label: "National Admin", description: "National oversight and administration." },
  { name: "REGIONAL_OFFICER", label: "Regional Officer", description: "Regional monitoring and reporting." },
  { name: "DISTRICT_OFFICER", label: "District Officer", description: "District/council monitoring and verification." },
  { name: "COUNCIL_OFFICER", label: "Council Officer", description: "Council/LGA operations and levy support." },
  { name: "REGISTRY_OFFICER", label: "Registry Officer", description: "Registry center verification and exception handling." },
  { name: "FIELD_OFFICER", label: "Field Officer", description: "Field verification and GIS checks." },
  { name: "INSPECTOR", label: "Inspector", description: "Inspection and handover validation." },
  { name: "COMPLIANCE_OFFICER", label: "Compliance Officer", description: "Compliance alerts and risk follow-up." },
  { name: "TASK_FORCE", label: "Task Force", description: "Enforcement escalation and field action." },
  { name: "FINANCE_OFFICER", label: "Finance Officer", description: "Payment, WHT and levy monitoring." },
  { name: "TRA_OFFICER", label: "TRA Officer", description: "Tax reporting and revenue assurance support." },
  { name: "AUDITOR", label: "Auditor / Viewer", description: "Read-only oversight and audit visibility." },
  { name: "DATA_ENTRY_CLERK", label: "Data Entry Clerk", description: "Assisted registration and data capture." },
];

const statusOptions = ["ALL", "ACTIVE", "INACTIVE", "SUSPENDED"];

const initialJurisdiction = {
  scopeLevel: "NATIONAL",
  regionId: "",
  councilId: "",
  wardId: "",
  localAreaId: "",
  roadId: "",
  canApproveProperties: true,
  canVerifyGis: true,
  canHandleClearance: true,
  canConfirmMoveOut: true,
  canViewRevenue: false,
  canManageCompliance: false,
};

const initialForm = {
  fullName: "",
  email: "",
  phone: "",
  roleName: "REGISTRY_OFFICER",
  ...initialJurisdiction,
};

const emptyLocationOptions: LocationOptions = {
  regions: [],
  councils: [],
  wards: [],
  localAreas: [],
  roads: [],
};

export default function OfficersPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [officers, setOfficers] = useState<OfficerRow[]>([]);
  const [roles, setRoles] = useState<OfficerRole[]>(OFFICER_ROLE_FALLBACK);
  const [stats, setStats] = useState<Record<string, any>>({});

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState(defaultMeta);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [editing, setEditing] = useState<OfficerRow | null>(null);
  const [selected, setSelected] = useState<OfficerRow | null>(null);
  const [scopeOfficer, setScopeOfficer] = useState<OfficerRow | null>(null);
  const [scopeForm, setScopeForm] = useState(initialJurisdiction);
  const [locationOptions, setLocationOptions] = useState<LocationOptions>(emptyLocationOptions);
  const [loadingLocations, setLoadingLocations] = useState(false);

  useEffect(() => {
  const token = getToken();
  const auth = getAuthUser();

  if (!token || !auth) {
  router.replace("/");
  return;
  }

  const role = normalizeRole(auth.role);

  if (!["SUPER_ADMIN", "NATIONAL_ADMIN"].includes(role)) {
  router.replace("/dashboard");
  return;
  }

  setUser(auth);
  }, [router]);

  useEffect(() => {
  if (!user) return;
  load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, page]);

  useEffect(() => {
  if (!user) return;

  const timeout = window.setTimeout(() => {
  setPage(1);
  load(1);
  }, 350);

  return () => window.clearTimeout(timeout);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status, roleFilter]);

  useEffect(() => {
  if (!showForm && !scopeOfficer) return;

  const source = scopeOfficer ? scopeForm : form;
  loadLocationOptions(source).catch(() => undefined);
  }, [
  showForm,
  scopeOfficer,
  form.scopeLevel,
  form.regionId,
  form.councilId,
  form.wardId,
  form.localAreaId,
  scopeForm.scopeLevel,
  scopeForm.regionId,
  scopeForm.councilId,
  scopeForm.wardId,
  scopeForm.localAreaId,
  ]);

  async function load(nextPage = page) {
  setLoading(true);
  setNotice(null);

  try {
  const params = new URLSearchParams();
  params.set("page", String(nextPage));
  params.set("limit", "10");
  if (search.trim()) params.set("search", search.trim());
  if (status !== "ALL") params.set("status", status);
  if (roleFilter !== "ALL") params.set("role", roleFilter);

  const [rolesPayload, statsPayload, officersPayload] = await Promise.all([
  apiFetch<OfficerRole[]>("/officers/roles").catch(() => OFFICER_ROLE_FALLBACK),
  apiFetch<Record<string, any>>("/officers/stats").catch(() => ({})),
  apiFetch<PaginatedOfficers | OfficerRow[]>(`/officers?${params.toString()}`).catch(() => []),
  ]);

  setRoles(Array.isArray(rolesPayload) && rolesPayload.length ? rolesPayload : OFFICER_ROLE_FALLBACK);
  setStats(statsPayload || {});

  if (Array.isArray(officersPayload)) {
  setOfficers(officersPayload);
  setMeta({
  page: 1,
  limit: 10,
  total: officersPayload.length,
  totalPages: Math.max(1, Math.ceil(officersPayload.length / 10)),
  hasNextPage: officersPayload.length > 10,
  hasPreviousPage: false,
  });
  } else {
  setOfficers(officersPayload.items || []);
  setMeta(officersPayload.meta || defaultMeta);
  }
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load officers.",
  });
  } finally {
  setLoading(false);
  }
  }

  async function loadLocationOptions(source: typeof initialJurisdiction) {
  setLoadingLocations(true);
  try {
  const params = new URLSearchParams();
  if (source.regionId) params.set("regionId", source.regionId);
  if (source.councilId) params.set("councilId", source.councilId);
  if (source.wardId) params.set("wardId", source.wardId);
  if (source.localAreaId) params.set("localAreaId", source.localAreaId);

  const query = params.toString();
  const payload = await apiFetch<LocationOptions>(`/officers/location-options${query ? `?${query}` : ""}`);
  setLocationOptions(payload || emptyLocationOptions);
  } finally {
  setLoadingLocations(false);
  }
  }

  const filtered = officers;


  const summary = useMemo(() => {
  const source = officers;

  return {
  total: Number(stats.total ?? source.length),
  active: Number(stats.active ?? source.filter((item) => normalizeStatus(item.status) === "ACTIVE").length),
  inactive: Number(stats.inactive ?? source.filter((item) => normalizeStatus(item.status) === "INACTIVE").length),
  suspended: Number(stats.suspended ?? source.filter((item) => normalizeStatus(item.status) === "SUSPENDED").length),
  registry: Number(stats.registry ?? source.filter((item) => normalizeRole(roleNameOf(item)) === "REGISTRY_OFFICER").length),
  field: Number(stats.field ?? source.filter((item) => ["FIELD_OFFICER", "INSPECTOR"].includes(normalizeRole(roleNameOf(item)))).length),
  compliance: Number(stats.compliance ?? source.filter((item) => ["COMPLIANCE_OFFICER", "TASK_FORCE"].includes(normalizeRole(roleNameOf(item)))).length),
  finance: Number(stats.finance ?? source.filter((item) => ["FINANCE_OFFICER", "TRA_OFFICER"].includes(normalizeRole(roleNameOf(item)))).length),
  national: Number(stats.national ?? 0),
  scoped: Number(stats.scoped ?? 0),
  };
  }, [officers, stats]);

  if (!user) {
  return (
  <main className="flex min-h-screen items-center justify-center bg-[var(--tp-shell-bg)] text-white">
  Loading officers module...
  </main>
  );
  }

  function openCreate() {
  setEditing(null);
  setForm(initialForm);
  setShowForm(true);
  setNotice(null);
  }

  function openEdit(row: OfficerRow) {
  setEditing(row);
  setForm({
  fullName: row.fullName || "",
  email: row.email || "",
  phone: row.phone || "",
  roleName: normalizeRole(roleNameOf(row)) || "REGISTRY_OFFICER",
  ...jurisdictionToForm(row.jurisdiction),
  });
  setShowForm(true);
  setNotice(null);
  }

  function openScope(row: OfficerRow) {
  setScopeOfficer(row);
  setScopeForm(jurisdictionToForm(row.jurisdiction));
  setNotice(null);
  }

  async function submitForm(event: React.FormEvent) {
  event.preventDefault();
  setSaving(true);
  setNotice(null);

  try {
  const payload = {
  ...form,
  phone: normalizeTanzaniaPhone(form.phone),
  };

  const result = editing
  ? await apiFetch<OfficerRow>(`/officers/${editing.id}`, {
  method: "PATCH",
  body: JSON.stringify(payload),
  })
  : await apiFetch<OfficerRow>("/officers", {
  method: "POST",
  body: JSON.stringify(payload),
  });

  const emailSent = result.credentials?.emailSent;
  const temporaryPassword = result.credentials?.temporaryPassword;

  setNotice({
  type: "success",
  text: editing
  ? "Officer updated successfully."
  : emailSent
  ? "Officer account created and credentials email sent."
  : temporaryPassword
  ? `Officer created. SMTP did not send email; temp password: ${temporaryPassword}`
  : "Officer account created.",
  });

  setShowForm(false);
  setEditing(null);
  setForm(initialForm);
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to save officer.",
  });
  } finally {
  setSaving(false);
  }
  }

  async function submitScope(event: React.FormEvent) {
  event.preventDefault();
  if (!scopeOfficer) return;

  setSaving(true);
  setNotice(null);

  try {
  await apiFetch<OfficerRow>(`/officers/${scopeOfficer.id}/jurisdiction`, {
  method: "PATCH",
  body: JSON.stringify(scopeForm),
  });

  setNotice({ type: "success", text: "Officer jurisdiction and operational actions updated." });
  setScopeOfficer(null);
  setScopeForm(initialJurisdiction);
  await load();
  } catch (error) {
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Failed to save jurisdiction." });
  } finally {
  setSaving(false);
  }
  }

  async function toggleStatus(row: OfficerRow) {
  await runAction(`/officers/${row.id}/status`, "PATCH", "Officer status updated.");
  }

  async function suspend(row: OfficerRow) {
  await runAction(`/officers/${row.id}/suspend`, "PATCH", "Officer suspended.");
  }

  async function resetCredentials(row: OfficerRow) {
  const result = await runAction(`/officers/${row.id}/reset-credentials`, "PATCH", "Officer credentials reset.", true);

  const tempPassword = result?.credentials?.temporaryPassword;
  const emailSent = result?.credentials?.emailSent;

  if (tempPassword && !emailSent) {
  setNotice({ type: "success", text: `Credentials reset. SMTP did not send email; temp password: ${tempPassword}` });
  }
  }

  async function removeOfficer(row: OfficerRow) {
  const ok = window.confirm(`Archive officer ${row.fullName}?`);
  if (!ok) return;
  await runAction(`/officers/${row.id}`, "DELETE", "Officer archived.");
  }

  async function runAction(path: string, method: string, successText: string, returnPayload = false) {
  setSaving(true);
  setNotice(null);

  try {
  const payload = await apiFetch<any>(path, { method });
  setNotice({ type: "success", text: successText });
  await load();
  return returnPayload ? payload : null;
  } catch (error) {
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Action failed." });
  return null;
  } finally {
  setSaving(false);
  }
  }


  function exportVisibleOfficers() {
  const rows = officers.map((row) => ({
  ID: row.id,
  Name: row.fullName || "-",
  Email: row.email || "-",
  Phone: row.phone || "-",
  Role: formatRole(roleNameOf(row)),
  Scope: scopeLabel(row.jurisdiction?.scopeLevel),
  Jurisdiction: jurisdictionText(row.jurisdiction),
  Status: normalizeStatus(row.status),
  Created: formatDate(row.createdAt),
  }));

  const header = Object.keys(rows[0] || {
  ID: "",
  Name: "",
  Email: "",
  Phone: "",
  Role: "",
  Scope: "",
  Jurisdiction: "",
  Status: "",
  Created: "",
  });

  const csv = [
  header.join(","),
  ...rows.map((row) => header.map((key) => csvCell((row as Record<string, string>)[key])).join(",")),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `tpoms-officers-visible-page-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();

  window.URL.revokeObjectURL(url);
  }

  return (
  <TpomsAppShell
  user={user}
  activePath="/officers"
  title="Officers Governance & Field Command Center"
  subtitle="Production officer lifecycle, jurisdiction assignment, credentials, inspections, compliance and enforcement readiness."
  actions={
  <div className="flex flex-wrap items-center gap-3">
  <button
  onClick={exportVisibleOfficers}
  disabled={!officers.length}
  className="inline-flex items-center gap-2 rounded-2xl border border-[var(--tp-export-border)] bg-[var(--tp-export-surface)] px-4 py-3 text-sm font-black text-[var(--tp-export-text)] hover:bg-[var(--tp-export-hover)] disabled:opacity-60" > <Download size={17} />
  Export Page
  </button>
  <button
  onClick={() => load()}
  disabled={loading}
  className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-black text-white hover:bg-white/[0.07] disabled:opacity-60" > <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
  Refresh
  </button>
  <button
  onClick={openCreate}
  className="inline-flex items-center gap-2 rounded-2xl bg-[#0d919c] px-4 py-3 text-sm font-black text-white shadow-lg shadow-cyan-950/30 hover:bg-[#0b7f88]" > <Plus size={17} />
  Add Officer
  </button>
  </div>
  } > <div className="space-y-6">
  {notice && <NoticeBox notice={notice} onClose={() => setNotice(null)} />}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
  <Metric title="Total Officers" value={summary.total} icon={<UserCog size={20} />} />
  <Metric title="Active" value={summary.active} icon={<CheckCircle2 size={20} />} tone="emerald" />
  <Metric title="Suspended" value={summary.suspended} icon={<XCircle size={20} />} tone="red" />
  <Metric title="Registry Officers" value={summary.registry} icon={<BadgeCheck size={20} />} tone="cyan" />
  <Metric title="Field / Inspectors" value={summary.field} icon={<Activity size={20} />} tone="orange" />
  <Metric title="Compliance / Task Force" value={summary.compliance} icon={<AlertTriangle size={20} />} tone="red" />
  <Metric title="Finance / TRA" value={summary.finance} icon={<BriefcaseBusiness size={20} />} tone="emerald" />
  <Metric title="Inactive" value={summary.inactive} icon={<XCircle size={20} />} />
  </section>

  <section className="grid gap-4 xl:grid-cols-3">
  <ProductionInsight
  title="Scope Coverage"
  value={`${summary.scoped || 0}`}
  helper="Officers with configured jurisdiction records"
  icon={<MapPin size={18} />}
  />
  <ProductionInsight
  title="National Oversight"
  value={`${summary.national || 0}`}
  helper="National-level administrative and oversight officers"
  icon={<ShieldCheck size={18} />}
  />
  <ProductionInsight
  title="Field Readiness"
  value={`${summary.field + summary.compliance}`}
  helper="Inspection, compliance and enforcement operational capacity"
  icon={<Activity size={18} />}
  />
  </section>

  <section className="rounded-[28px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
  <div>
  <h2 className="text-xl font-black text-white">Officer Directory</h2>
  <p className="mt-1 max-w-3xl text-sm leading-6 text-[#9ca3af]">
  Manage official TPOMS users. Landlords and tenants remain in their own modules; this page is for government and operational officer accounts only.
  </p>
  </div>

  <div className="grid gap-3 md:grid-cols-3 xl:min-w-[760px]">
  <label className="relative block">
  <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8b8b8b]" size={18} />
  <input
  value={search}
  onChange={(event) => setSearch(event.target.value)}
  placeholder="Search name, email, phone, role..."
  className="h-12 w-full rounded-2xl border border-white/10 bg-[var(--tp-card-row)] pl-11 pr-4 text-sm font-bold text-white outline-none placeholder:text-[#666] focus:border-[#0d919c]"
  />
  </label>

  <select
  value={roleFilter}
  onChange={(event) => setRoleFilter(event.target.value)}
  className="h-12 rounded-2xl border border-white/10 bg-[var(--tp-card-row)] px-4 text-sm font-black text-white outline-none focus:border-[#0d919c]" > <option value="ALL">All Roles</option>
  {roles.map((role) => (
  <option key={role.name} value={role.name}>
  {roleLabel(role)}
  </option>
  ))}
  </select>

  <select
  value={status}
  onChange={(event) => setStatus(event.target.value)}
  className="h-12 rounded-2xl border border-white/10 bg-[var(--tp-card-row)] px-4 text-sm font-black text-white outline-none focus:border-[#0d919c]" > {statusOptions.map((item) => (
  <option key={item} value={item}>
  {item.replaceAll("_", " ")}
  </option>
  ))}
  </select>
  </div>
  </div>

  <div className="mt-5 overflow-hidden rounded-3xl border border-white/[0.06]">
  <div className="hidden grid-cols-[1.15fr_1fr_0.8fr_1fr_0.65fr_1.15fr] bg-[var(--tp-card-row)] px-5 py-4 text-xs font-black uppercase tracking-[0.18em] text-[#8b8b8b] xl:grid">
  <div>Officer</div>
  <div>Contact</div>
  <div>Role</div>
  <div>Jurisdiction</div>
  <div>Status</div>
  <div className="text-right">Actions</div>
  </div>

  {loading ? (
  <div className="space-y-3 p-5">
  {[1, 2, 3].map((item) => (
  <div key={item} className="h-20 animate-pulse rounded-3xl bg-white/[0.04]" />
  ))}
  </div>
  ) : filtered.length === 0 ? (
  <div className="p-8 text-center text-sm font-bold text-[#9ca3af]">
  No officer records found.
  </div>
  ) : (
  <div className="divide-y divide-white/[0.05]">
  {filtered.map((row) => (
  <div key={row.id} className="grid gap-4 px-5 py-5 text-sm text-white xl:grid-cols-[1.15fr_1fr_0.8fr_1fr_0.65fr_1.15fr] xl:items-center">
  <div className="flex items-center gap-3">
  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#61efff]">
  <UserRoundCheck size={21} />
  </div>
  <div>
  <div className="font-black">{row.fullName}</div>
  <div className="mt-1 text-xs font-bold text-[#8b8b8b]">Created {formatDate(row.createdAt)}</div>
  </div>
  </div>

  <div className="space-y-1 text-xs font-bold text-[#b9b9b9]">
  <div className="flex items-center gap-2"><Mail size={14} /> {row.email}</div>
  <div className="flex items-center gap-2"><Phone size={14} /> {row.phone || "-"}</div>
  </div>

  <div>
  <span className="inline-flex rounded-full bg-cyan-500/10 px-3 py-1 text-xs font-black text-cyan-200">
  {formatRole(roleNameOf(row))}
  </span>
  </div>

  <div className="text-xs font-bold text-[#b9b9b9]">
  <div className="inline-flex items-center gap-2 rounded-full bg-white/[0.04] px-3 py-1 text-white">
  <MapPin size={13} className="text-[#61efff]" />
  {scopeLabel(row.jurisdiction?.scopeLevel)}
  </div>
  <div className="mt-2 line-clamp-2 text-[#8b8b8b]">{jurisdictionText(row.jurisdiction)}</div>
  </div>

  <div>
  <StatusBadge value={row.status || "ACTIVE"} />
  </div>

  <div className="flex flex-wrap justify-start gap-2 xl:justify-end">
  <IconButton label="View" onClick={() => setSelected(row)} icon={<Eye size={15} />} />
  <IconButton label="Assign Scope" onClick={() => openScope(row)} icon={<SlidersHorizontal size={15} />} />
  <IconButton label="Edit" onClick={() => openEdit(row)} icon={<UserCog size={15} />} />
  <IconButton label="Reset" onClick={() => resetCredentials(row)} icon={<KeyRound size={15} />} disabled={saving} />
  <IconButton label={normalizeStatus(row.status) === "ACTIVE" ? "Disable" : "Activate"} onClick={() => toggleStatus(row)} icon={<ShieldCheck size={15} />} disabled={saving} />
  <IconButton label="Suspend" onClick={() => suspend(row)} icon={<XCircle size={15} />} disabled={saving} danger />
  <IconButton label="Archive" onClick={() => removeOfficer(row)} icon={<X size={15} />} disabled={saving} danger />
  </div>
  </div>
  ))}
  </div>
  )}
  </div>

  <OfficerPager
  meta={meta}
  onPage={(nextPage) => {
  setPage(nextPage);
  load(nextPage);
  }}
  />
  </section>

  <section className="grid gap-4 xl:grid-cols-3">
  {OFFICER_ROLE_FALLBACK.slice(0, 12).map((role) => (
  <div key={role.name} className="rounded-3xl bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex items-start justify-between gap-3">
  <div>
  <h3 className="text-sm font-black text-white">{role.label || formatRole(role.name)}</h3>
  <p className="mt-2 text-sm leading-6 text-[#9ca3af]">{role.description}</p>
  </div>
  <span className="rounded-full bg-white/[0.05] px-3 py-1 text-xs font-black text-[#0d919c]">
  {roles.find((item) => item.name === role.name)?.usersCount || officers.filter((item) => normalizeRole(roleNameOf(item)) === role.name).length}
  </span>
  </div>
  </div>
  ))}
  </section>
  </div>

  {showForm && (
  <Modal title={editing ? "Edit Officer" : "Add Officer"} onClose={() => setShowForm(false)}>
  <form onSubmit={submitForm} className="space-y-4">
  <div className="grid gap-4 md:grid-cols-2">
  <Field label="Full Name">
  <input
  value={form.fullName}
  onChange={(event) => setForm((prev) => ({ ...prev, fullName: event.target.value }))}
  required
  className="h-12 w-full rounded-2xl border border-white/10 bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none placeholder:text-[#666] focus:border-[#0d919c]"
  placeholder="e.g. Juma Mohamed"
  />
  </Field>

  <Field label="Email">
  <input
  type="email"
  value={form.email}
  onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
  required
  className="h-12 w-full rounded-2xl border border-white/10 bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none placeholder:text-[#666] focus:border-[#0d919c]"
  placeholder="officer@tpoms.go.tz"
  />
  </Field>

  <Field label="Phone Number">
  <input
  value={form.phone}
  onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
  className="h-12 w-full rounded-2xl border border-white/10 bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none placeholder:text-[#666] focus:border-[#0d919c]"
  placeholder="+255712000000"
  />
  <p className="mt-2 text-xs font-bold text-[#8b8b8b]">Tanzania format is normalized to +255XXXXXXXXX.</p>
  </Field>

  <Field label="Officer Role">
  <select
  value={form.roleName}
  onChange={(event) => setForm((prev) => ({ ...prev, roleName: event.target.value }))}
  className="h-12 w-full rounded-2xl border border-white/10 bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none placeholder:text-[#666] focus:border-[#0d919c]"
  required > {roles.map((role) => (
  <option key={role.name} value={role.name}>
  {roleLabel(role)}
  </option>
  ))}
  </select>
  </Field>
  </div>

  <JurisdictionFields
  value={form}
  onChange={(next) => setForm((prev) => ({ ...prev, ...next }))}
  options={locationOptions}
  loading={loadingLocations}
  />

  <div className="rounded-2xl border border-cyan-400/15 bg-cyan-400/10 p-4 text-sm leading-6 text-cyan-100">
  New officers receive temporary credentials by email and will be required to change password on first login where the auth flags are enabled.
  </div>

  <div className="flex justify-end gap-3 pt-2">
  <button type="button" onClick={() => setShowForm(false)} className="rounded-2xl border border-white/10 px-5 py-3 text-sm font-black text-white hover:bg-white/[0.06]">
  Cancel
  </button>
  <button type="submit" disabled={saving} className="rounded-2xl bg-[#0d919c] px-5 py-3 text-sm font-black text-white hover:bg-[#0b7f88] disabled:opacity-60">
  {saving ? "Saving..." : editing ? "Save Changes" : "Create Officer"}
  </button>
  </div>
  </form>
  </Modal>
  )}

  {scopeOfficer && (
  <Modal title={`Assign Jurisdiction - ${scopeOfficer.fullName}`} onClose={() => setScopeOfficer(null)} wide>
  <form onSubmit={submitScope} className="space-y-5">
  <JurisdictionFields
  value={scopeForm}
  onChange={(next) => setScopeForm((prev) => ({ ...prev, ...next }))}
  options={locationOptions}
  loading={loadingLocations}
  />
  <div className="flex justify-end gap-3 pt-2">
  <button type="button" onClick={() => setScopeOfficer(null)} className="rounded-2xl border border-white/10 px-5 py-3 text-sm font-black text-white hover:bg-white/[0.06]">
  Cancel
  </button>
  <button type="submit" disabled={saving} className="rounded-2xl bg-[#0d919c] px-5 py-3 text-sm font-black text-white hover:bg-[#0b7f88] disabled:opacity-60">
  {saving ? "Saving..." : "Save Jurisdiction"}
  </button>
  </div>
  </form>
  </Modal>
  )}

  {selected && (
  <Modal title="Officer Details" onClose={() => setSelected(null)} wide>
  <div className="space-y-5">
  <div className="rounded-3xl bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
  <div>
  <h3 className="text-xl font-black text-white">{selected.fullName}</h3>
  <p className="mt-1 text-sm font-bold text-[#9ca3af]">{formatRole(roleNameOf(selected))}</p>
  </div>
  <StatusBadge value={selected.status || "ACTIVE"} />
  </div>
  <div className="mt-5 grid gap-3 md:grid-cols-3">
  <Info label="Email" value={selected.email} />
  <Info label="Phone" value={selected.phone || "-"} />
  <Info label="Created" value={formatDate(selected.createdAt)} />
  </div>
  <div className="mt-4 grid gap-3 md:grid-cols-2">
  <Info label="Jurisdiction Level" value={scopeLabel(selected.jurisdiction?.scopeLevel)} />
  <Info label="Assigned Area" value={jurisdictionText(selected.jurisdiction)} />
  </div>
  </div>

  <div className="rounded-3xl bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06]">
  <h4 className="font-black text-white">Operational Access Summary</h4>
  <p className="mt-2 text-sm leading-6 text-[#9ca3af]">
  This officer uses the standard TPOMS role-based access control. Actual modules are controlled by sidebar permissions and backend guards; landlord/tenant private flows remain isolated.
  </p>
  </div>
  </div>
  </Modal>
  )}
  </TpomsAppShell>
  );
}


function JurisdictionFields({
  value,
  onChange,
  options,
  loading,
}: {
  value: typeof initialJurisdiction;
  onChange: (next: Partial<typeof initialJurisdiction>) => void;
  options: LocationOptions;
  loading?: boolean;
}) {
  const scope = normalizeRole(value.scopeLevel || "NATIONAL");

  function changeScope(nextScope: string) {
  onChange({
  scopeLevel: nextScope,
  regionId: "",
  councilId: "",
  wardId: "",
  localAreaId: "",
  roadId: "",
  });
  }

  return (
  <section className="rounded-3xl border border-white/[0.06] bg-[var(--tp-card-row)] p-5">
  <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
  <div>
  <h3 className="text-sm font-black uppercase tracking-[0.16em] text-white">Jurisdiction & Actions</h3>
  <p className="mt-1 text-xs font-bold text-[#8b8b8b]">Assign the officer to the exact operating area and enable only relevant operational actions.</p>
  </div>
  {loading && <span className="text-xs font-black text-cyan-200">Loading locations...</span>}
  </div>

  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
  <Field label="Scope Level">
  <select
  value={value.scopeLevel}
  onChange={(event) => changeScope(event.target.value)}
  className="h-12 w-full rounded-2xl border border-white/10 bg-[var(--tp-card-surface)] px-4 text-sm font-bold text-white outline-none focus:border-[#0d919c]" > <option value="NATIONAL">National</option>
  <option value="REGION">Region</option>
  <option value="COUNCIL">Council / District</option>
  <option value="WARD">Ward</option>
  <option value="LOCAL_AREA">Mtaa / Kijiji / Local Area</option>
  <option value="ROAD">Road / Street</option>
  </select>
  </Field>

  {scope !== "NATIONAL" && (
  <Field label="Region">
  <select
  value={value.regionId}
  onChange={(event) => onChange({ regionId: event.target.value, councilId: "", wardId: "", localAreaId: "", roadId: "" })}
  className="h-12 w-full rounded-2xl border border-white/10 bg-[var(--tp-card-surface)] px-4 text-sm font-bold text-white outline-none focus:border-[#0d919c]" > <option value="">Select region</option>
  {options.regions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
  </select>
  </Field>
  )}

  {!["NATIONAL", "REGION"].includes(scope) && (
  <Field label="Council / District">
  <select
  value={value.councilId}
  onChange={(event) => onChange({ councilId: event.target.value, wardId: "", localAreaId: "", roadId: "" })}
  className="h-12 w-full rounded-2xl border border-white/10 bg-[var(--tp-card-surface)] px-4 text-sm font-bold text-white outline-none focus:border-[#0d919c]"
  disabled={!value.regionId} > <option value="">Select council</option>
  {options.councils.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
  </select>
  </Field>
  )}

  {!["NATIONAL", "REGION", "COUNCIL"].includes(scope) && (
  <Field label="Ward">
  <select
  value={value.wardId}
  onChange={(event) => onChange({ wardId: event.target.value, localAreaId: "", roadId: "" })}
  className="h-12 w-full rounded-2xl border border-white/10 bg-[var(--tp-card-surface)] px-4 text-sm font-bold text-white outline-none focus:border-[#0d919c]"
  disabled={!value.councilId} > <option value="">Select ward</option>
  {options.wards.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
  </select>
  </Field>
  )}

  {["LOCAL_AREA", "ROAD"].includes(scope) && (
  <Field label="Mtaa / Kijiji / Local Area">
  <select
  value={value.localAreaId}
  onChange={(event) => onChange({ localAreaId: event.target.value, roadId: "" })}
  className="h-12 w-full rounded-2xl border border-white/10 bg-[var(--tp-card-surface)] px-4 text-sm font-bold text-white outline-none focus:border-[#0d919c]"
  disabled={!value.wardId} > <option value="">Select mtaa / kijiji</option>
  {options.localAreas.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
  </select>
  </Field>
  )}

  {scope === "ROAD" && (
  <Field label="Road / Street">
  <select
  value={value.roadId}
  onChange={(event) => onChange({ roadId: event.target.value })}
  className="h-12 w-full rounded-2xl border border-white/10 bg-[var(--tp-card-surface)] px-4 text-sm font-bold text-white outline-none focus:border-[#0d919c]"
  disabled={!value.localAreaId} > <option value="">Select road / street</option>
  {options.roads.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
  </select>
  </Field>
  )}
  </div>

  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
  <CheckField label="Approve / reject properties" checked={value.canApproveProperties} onChange={(checked) => onChange({ canApproveProperties: checked })} />
  <CheckField label="Verify GIS / field location" checked={value.canVerifyGis} onChange={(checked) => onChange({ canVerifyGis: checked })} />
  <CheckField label="Handle clearance exceptions" checked={value.canHandleClearance} onChange={(checked) => onChange({ canHandleClearance: checked })} />
  <CheckField label="Confirm move-out handover" checked={value.canConfirmMoveOut} onChange={(checked) => onChange({ canConfirmMoveOut: checked })} />
  <CheckField label="View revenue reports" checked={value.canViewRevenue} onChange={(checked) => onChange({ canViewRevenue: checked })} />
  <CheckField label="Manage compliance alerts" checked={value.canManageCompliance} onChange={(checked) => onChange({ canManageCompliance: checked })} />
  </div>
  </section>
  );
}

function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
  <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white/[0.04] p-4 text-sm font-black text-white ring-1 ring-white/[0.05] hover:bg-white/[0.06]">
  <input
  type="checkbox"
  checked={checked}
  onChange={(event) => onChange(event.target.checked)}
  className="h-5 w-5 accent-[#0d919c]"
  />
  {label}
  </label>
  );
}


function ProductionInsight({
  title,
  value,
  helper,
  icon,
}: {
  title: string;
  value: ReactNode;
  helper: string;
  icon: ReactNode;
}) {
  return (
  <div className="rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex items-center justify-between gap-4">
  <div>
  <p className="text-sm font-black text-white">{title}</p>
  <h3 className="mt-3 text-2xl font-black text-[#12d7e6]">{value}</h3>
  <p className="mt-1 text-xs font-bold text-[#9ca3af]">{helper}</p>
  </div>
  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#12d7e6]">
  {icon}
  </div>
  </div>
  </div>
  );
}

function OfficerPager({
  meta,
  onPage,
}: {
  meta: typeof defaultMeta;
  onPage: (page: number) => void;
}) {
  const start = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const end = Math.min(meta.page * meta.limit, meta.total);

  return (
  <div className="mt-5 flex flex-col gap-3 border-t border-white/[0.06] pt-5 md:flex-row md:items-center md:justify-between">
  <p className="text-sm font-bold text-[#9ca3af]">
  Showing <span className="font-black text-white">{start}-{end}</span> of{" "}
  <span className="font-black text-white">{meta.total.toLocaleString()}</span> officer records
  </p>

  <div className="flex items-center gap-2">
  <button
  onClick={() => onPage(Math.max(1, meta.page - 1))}
  disabled={!meta.hasPreviousPage}
  className="inline-flex h-10 items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-4 text-sm font-black text-white ring-1 ring-white/[0.06] disabled:cursor-not-allowed disabled:opacity-40" > <ChevronLeft size={16} />
  Prev
  </button>
  <span className="rounded-[14px] bg-[var(--tp-card-row)] px-4 py-2 text-sm font-black text-white ring-1 ring-white/[0.06]">
  {meta.page} / {meta.totalPages}
  </span>
  <button
  onClick={() => onPage(Math.min(meta.totalPages, meta.page + 1))}
  disabled={!meta.hasNextPage}
  className="inline-flex h-10 items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-4 text-sm font-black text-white ring-1 ring-white/[0.06] disabled:cursor-not-allowed disabled:opacity-40" > Next
  <ChevronRight size={16} />
  </button>
  </div>
  </div>
  );
}

function Metric({ title, value, icon, tone = "slate" }: { title: string; value: number; icon: ReactNode; tone?: "slate" | "emerald" | "cyan" | "orange" | "red" }) {
  const tones: Record<string, string> = {
  slate: "bg-white/[0.04] text-white",
  emerald: "bg-emerald-400/10 text-emerald-200",
  cyan: "bg-cyan-400/10 text-cyan-200",
  orange: "bg-orange-400/10 text-orange-200",
  red: "bg-red-400/10 text-red-200",
  };

  return (
  <div className="rounded-3xl bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex items-center justify-between gap-4">
  <div>
  <p className="text-xs font-black uppercase tracking-[0.18em] text-[#8b8b8b]">{title}</p>
  <p className="mt-3 text-3xl font-black text-white">{Number(value || 0).toLocaleString()}</p>
  </div>
  <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tones[tone]}`}>{icon}</div>
  </div>
  </div>
  );
}

function NoticeBox({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const palette = notice.type === "error" ? "border-red-500/20 bg-red-500/10 text-red-200" : notice.type === "info" ? "border-cyan-500/20 bg-cyan-500/10 text-cyan-200" : "border-emerald-500/20 bg-emerald-500/10 text-emerald-200";

  return (
  <div className={`flex items-start justify-between gap-4 rounded-2xl border p-4 text-sm font-bold ${palette}`}>
  <span>{notice.text}</span>
  <button onClick={onClose} className="rounded-lg p-1 hover:bg-white/10"><X size={16} /></button>
  </div>
  );
}

function IconButton({ label, icon, onClick, disabled, danger }: { label: string; icon: ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
  <button
  onClick={onClick}
  disabled={disabled}
  className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-black transition disabled:opacity-50 ${
  danger
  ? "bg-red-500/10 text-red-200 hover:bg-red-500/15"
  : "bg-white/[0.05] text-white hover:bg-white/[0.09]"
  }`} > {icon}
  {label}
  </button>
  );
}

function Modal({ title, children, onClose, wide }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className={`max-h-[92vh] w-full overflow-y-auto rounded-[30px] bg-[var(--tp-card-surface)] p-6 shadow-2xl ring-1 ring-white/10 ${wide ? "max-w-4xl" : "max-w-2xl"}`}>
  <div className="mb-5 flex items-center justify-between gap-4">
  <h2 className="text-xl font-black text-white">{title}</h2>
  <button onClick={onClose} className="rounded-2xl bg-white/[0.05] p-2 text-white hover:bg-white/[0.09]">
  <X size={18} />
  </button>
  </div>
  {children}
  </div>
  </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
  <label className="block">
  <span className="mb-2 block text-xs font-black uppercase tracking-[0.14em] text-[#8b8b8b]">{label}</span>
  {children}
  </label>
  );
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
  <div className="rounded-2xl bg-white/[0.04] p-4">
  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#8b8b8b]">{label}</p>
  <p className="mt-2 text-sm font-black text-white">{value}</p>
  </div>
  );
}

function normalizeRole(value?: string | null) {
  return String(value || "")
  .trim()
  .toUpperCase()
  .replace(/\s+/g, "_")
  .replace(/-+/g, "_");
}

function normalizeStatus(value?: string | null) {
  return normalizeRole(value || "ACTIVE");
}

function roleNameOf(row: OfficerRow) {
  if (typeof row.role === "string") return row.role;
  return row.role?.name || "";
}

function formatRole(value?: string | null) {
  return normalizeRole(value).replaceAll("_", " ");
}

function roleLabel(role: OfficerRole) {
  return role.label || formatRole(role.name);
}

function normalizeTanzaniaPhone(value: string) {
  const raw = value.trim();
  if (!raw) return "";

  let digits = raw.replace(/\D/g, "");

  if (digits.startsWith("0") && digits.length === 10) digits = `255${digits.slice(1)}`;
  if (/^[67]\d{8}$/.test(digits)) digits = `255${digits}`;

  if (digits.startsWith("255") && digits.length === 12) return `+${digits}`;
  return raw;
}


function jurisdictionToForm(jurisdiction?: OfficerJurisdiction | null) {
  return {
  ...initialJurisdiction,
  scopeLevel: normalizeRole(jurisdiction?.scopeLevel || "NATIONAL"),
  regionId: jurisdiction?.regionId || "",
  councilId: jurisdiction?.councilId || "",
  wardId: jurisdiction?.wardId || "",
  localAreaId: jurisdiction?.localAreaId || "",
  roadId: jurisdiction?.roadId || "",
  canApproveProperties: Boolean(jurisdiction?.canApproveProperties ?? initialJurisdiction.canApproveProperties),
  canVerifyGis: Boolean(jurisdiction?.canVerifyGis ?? initialJurisdiction.canVerifyGis),
  canHandleClearance: Boolean(jurisdiction?.canHandleClearance ?? initialJurisdiction.canHandleClearance),
  canConfirmMoveOut: Boolean(jurisdiction?.canConfirmMoveOut ?? initialJurisdiction.canConfirmMoveOut),
  canViewRevenue: Boolean(jurisdiction?.canViewRevenue ?? initialJurisdiction.canViewRevenue),
  canManageCompliance: Boolean(jurisdiction?.canManageCompliance ?? initialJurisdiction.canManageCompliance),
  };
}

function scopeLabel(scope?: string | null) {
  const value = normalizeRole(scope || "NATIONAL");
  if (value === "LOCAL_AREA") return "MTAA / KIJIJI";
  if (value === "ROAD") return "ROAD / STREET";
  return value.replaceAll("_", " ");
}

function jurisdictionText(jurisdiction?: OfficerJurisdiction | null) {
  if (!jurisdiction) return "Not assigned";
  const parts = [
  jurisdiction.regionName,
  jurisdiction.councilName,
  jurisdiction.wardName,
  jurisdiction.localAreaName,
  jurisdiction.roadName,
  ].filter(Boolean);
  return parts.length ? parts.join(" → ") : scopeLabel(jurisdiction.scopeLevel || "NATIONAL");
}


function csvCell(value: string) {
  const safe = String(value || "").replaceAll('"', '""');
  return `"${safe}"`;
}
