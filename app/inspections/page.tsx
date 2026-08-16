"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardCheck,
  Eye,
  FileCheck2,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { normalizeRole } from "@/lib/rbac/permissions";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";
import { StatusBadge, formatDate } from "@/components/ui/tpoms-command-kit";

type Meta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

type InspectionAction = "schedule" | "start" | "complete" | "fail" | "escalate";

type InspectionDraft = {
  officer: string;
  scheduledDate: string;
  gpsVerified: boolean;
  evidenceCount: string;
  findings: string;
  recommendation: string;
  escalationDestination: string;
};

type InspectionRow = {
  id: string;
  code: string;
  title: string;
  description: string;

  type: string;
  status: string;
  priority: string;

  officerName?: string | null;
  assignedTo?: string | null;

  tenantName?: string | null;
  landlordName?: string | null;
  propertyName?: string | null;
  unitNumber?: string | null;

  region?: string | null;
  council?: string | null;
  ward?: string | null;
  localArea?: string | null;
  road?: string | null;

  latitude?: number | null;
  longitude?: number | null;
  gpsVerified: boolean;

  scheduledAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt?: string | null;

  findings?: string | null;
  recommendation?: string | null;
  evidenceCount: number;

  complianceAlertId?: string | null;
  escalationLevel?: string | null;
  riskScore: number;
};

const pageSize = 10;

const emptyMeta: Meta = {
  page: 1,
  limit: pageSize,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

const statusOptions = ["ALL", "PENDING", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "FAILED", "ESCALATED"];
const typeOptions = [
  "ALL",
  "COMPLIANCE_VERIFICATION",
  "OCCUPANCY_VERIFICATION",
  "PAYMENT_RECONCILIATION",
  "GIS_LOCATION_VERIFICATION",
  "PROPERTY_DOCUMENT_VERIFICATION",
  "FIELD_VISIT",
];
const sortOptions = ["LATEST", "SCHEDULED_SOON", "RISK_HIGH", "PENDING_FIRST", "COMPLETED_FIRST"];

const officerOptions = [
  "FIELD OFFICER",
  "COMPLIANCE OFFICER",
  "REGISTRY OFFICER",
  "DISTRICT OFFICER",
  "TASK FORCE OFFICER",
];

const recommendationOptions = [
  "COMPLIANT",
  "WARNING_REQUIRED",
  "PENALTY_RECOMMENDED",
  "ESCALATE_TO_TASK_FORCE",
  "PROPERTY_VERIFICATION_REQUIRED",
  "PAYMENT_RECONCILIATION_REQUIRED",
  "GIS_UPDATE_REQUIRED",
];

export default function InspectionsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [rows, setRows] = useState<InspectionRow[]>([]);
  const [meta, setMeta] = useState<Meta>(emptyMeta);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [type, setType] = useState("ALL");
  const [sortBy, setSortBy] = useState("LATEST");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<InspectionRow | null>(null);
  const [actionModal, setActionModal] = useState<{ row: InspectionRow; action: InspectionAction } | null>(null);
  const [draft, setDraft] = useState<InspectionDraft>(defaultDraft());
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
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
  const q = searchParams.get("search");
  if (q) setSearch(q);
  }, [searchParams]);

  useEffect(() => {
  if (!user) return;
  load();
  }, [user]);

  useEffect(() => {
  setPage(1);
  }, [search, status, type, sortBy]);

  const filtered = useMemo(() => {
  const q = search.trim().toLowerCase();

  const result = rows.filter((row) => {
  const matchesSearch =
  !q ||
  [
  row.code,
  row.title,
  row.description,
  row.type,
  row.status,
  row.officerName || "",
  row.assignedTo || "",
  row.tenantName || "",
  row.landlordName || "",
  row.propertyName || "",
  row.unitNumber || "",
  row.region || "",
  row.council || "",
  row.ward || "",
  row.localArea || "",
  row.road || "",
  ]
  .join(" ")
  .toLowerCase()
  .includes(q);

  const matchesStatus = status === "ALL" || normalize(row.status) === status;
  const matchesType = type === "ALL" || normalize(row.type) === type;

  return matchesSearch && matchesStatus && matchesType;
  });

  return sortInspections(result, sortBy);
  }, [rows, search, status, type, sortBy]);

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
  const total = rows.length;
  const pending = rows.filter((row) => normalize(row.status) === "PENDING").length;
  const scheduled = rows.filter((row) => normalize(row.status) === "SCHEDULED").length;
  const inProgress = rows.filter((row) => normalize(row.status) === "IN_PROGRESS").length;
  const completed = rows.filter((row) => normalize(row.status) === "COMPLETED").length;
  const failed = rows.filter((row) => normalize(row.status) === "FAILED").length;
  const escalated = rows.filter((row) => normalize(row.status) === "ESCALATED").length;
  const gpsReady = rows.filter((row) => row.gpsVerified).length;
  const evidence = rows.reduce((sum, row) => sum + row.evidenceCount, 0);

  return { total, pending, scheduled, inProgress, completed, failed, escalated, gpsReady, evidence };
  }, [rows]);

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const payload = await loadInspectionPayload();
  setRows(normalizeInspections(payload, user));
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load inspections.",
  });
  setRows([]);
  setMeta(emptyMeta);
  } finally {
  setLoading(false);
  }
  }

  async function loadInspectionPayload() {
  const role = normalizeRole(user?.role);

  const endpoints =
  role === "LANDLORD"
  ? ["/inspections/my", "/inspections?scope=landlord", "/inspections"]
  : role === "TENANT"
  ? ["/inspections/my", "/inspections?scope=tenant", "/inspections"]
  : ["/inspections/intelligence", "/inspections"];

  let lastError: unknown = null;

  for (const endpoint of endpoints) {
  try {
  const payload = await apiFetch<any>(endpoint);
  if (payload) return payload;
  } catch (error) {
  lastError = error;
  }
  }

  throw lastError instanceof Error ? lastError : new Error("Unable to load inspection records.");
  }

  function openAction(row: InspectionRow, action: InspectionAction) {
  setDraft(defaultDraft(row, action));
  setActionModal({ row, action });
  }

  async function confirmAction() {
  if (!actionModal) return;

  if (["complete", "fail", "escalate"].includes(actionModal.action) && !draft.findings.trim()) {
  setNotice({ type: "error", text: "Please add findings before confirming this inspection action." });
  return;
  }

  if (actionModal.action === "complete" && !draft.recommendation.trim()) {
  setNotice({ type: "error", text: "Please select a recommendation before completing inspection." });
  return;
  }

  await inspectionAction(actionModal.row, actionModal.action, draft);
  setActionModal(null);
  }

  async function inspectionAction(row: InspectionRow, action: InspectionAction, draft: InspectionDraft) {
  setActionLoadingId(row.id);
  setNotice(null);

  const optimistic = buildOptimisticInspection(row, action, draft);
  setRows((current) => current.map((item) => (item.id === row.id ? optimistic : item)));
  setSelected((current) => (current?.id === row.id ? optimistic : current));

  const endpoint = `/inspections/${row.id}/${action}`;
  let synced = false;

  try {
  await apiFetch(endpoint, {
  method: "POST",
  body: JSON.stringify({
  inspectionId: row.id,
  action,
  officerName: draft.officer,
  assignedTo: draft.officer,
  scheduledAt: draft.scheduledDate || null,
  gpsVerified: draft.gpsVerified,
  evidenceCount: Number(draft.evidenceCount || 0),
  findings: draft.findings,
  recommendation: draft.recommendation,
  escalationLevel: draft.escalationDestination,
  note: draft.findings,
  }),
  } as any);

  synced = true;
  } catch {
  synced = false;
  }

  setNotice({
  type: "success",
  text: inspectionSuccessMessage(action, synced),
  });

  setActionLoadingId(null);
  }

  function exportCsv() {
  const header = [
  "Code",
  "Title",
  "Type",
  "Status",
  "Officer",
  "Property",
  "Unit",
  "Tenant",
  "Landlord",
  "Council",
  "Ward",
  "Road",
  "GPS Verified",
  "Evidence Count",
  "Risk Score",
  "Scheduled",
  "Completed",
  "Recommendation",
  ];

  const csvRows = filtered.map((row) => [
  row.code,
  row.title,
  row.type,
  row.status,
  row.officerName || row.assignedTo || "",
  row.propertyName || "",
  row.unitNumber || "",
  row.tenantName || "",
  row.landlordName || "",
  row.council || "",
  row.ward || "",
  row.road || "",
  row.gpsVerified ? "YES" : "NO",
  row.evidenceCount,
  row.riskScore,
  formatDate(row.scheduledAt),
  formatDate(row.completedAt),
  row.recommendation || "",
  ]);

  const csv = [header, ...csvRows]
  .map((line) =>
  line
  .map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`)
  .join(","),
  )
  .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `tpoms-inspections-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
  }

  const role = normalizeRole(user?.role);
  const canAction = role.includes("ADMIN") || role.includes("OFFICER") || role === "SUPER_ADMIN";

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
  activePath="/inspections"
  title="Inspection & Field Verification Center"
  subtitle="Manage field inspections, occupancy verification, evidence, GPS checks and enforcement recommendations."
  actions={
  <div className="flex flex-wrap items-center gap-3">
  <button
  type="button"
  onClick={exportCsv}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)]" > <ClipboardCheck size={16} />
  Export CSV
  </button>
  <ThemeRefreshButton onClick={load} loading={loading} />
  </div>
  } > <div className="space-y-6">
  {notice && <ToastNotice notice={notice} onClose={() => setNotice(null)} />}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-4">
  <Metric title="Total Inspections" value={stats.total} icon={<ClipboardCheck size={20} />} />
  <Metric title="Pending" value={stats.pending} icon={<AlertTriangle size={20} />} />
  <Metric title="Scheduled" value={stats.scheduled} icon={<CalendarDays size={20} />} />
  <Metric title="In Progress" value={stats.inProgress} icon={<UserCheck size={20} />} />
  <Metric title="Completed" value={stats.completed} icon={<CheckCircle2 size={20} />} />
  <Metric title="Failed" value={stats.failed} icon={<AlertTriangle size={20} />} />
  <Metric title="Escalated" value={stats.escalated} icon={<ShieldCheck size={20} />} />
  <Metric title="GPS Verified" value={`${stats.gpsReady}/${stats.total}`} icon={<MapPin size={20} />} />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">Inspection Registry</h2>
  <p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
  Field verification tasks linked to compliance alerts, occupancy records, properties and payment reconciliation.
  </p>
  </div>

  <div className="grid w-full grid-cols-1 gap-3 md:grid-cols-2 xl:max-w-[980px] xl:grid-cols-4">
  <div className="xl:col-span-2">
  <SearchInput value={search} onChange={setSearch} />
  </div>
  <Select value={status} onChange={setStatus} options={statusOptions} allLabel="All status" />
  <Select value={type} onChange={setType} options={typeOptions} allLabel="All types" />
  </div>
  </div>

  <div className="mt-3 grid gap-3 md:grid-cols-[1fr_240px_180px]">
  <div className="rounded-[18px] bg-[var(--tp-card-row)] px-4 py-3 text-sm text-[#9ca3af]">
  Role scope: <span className="font-black text-[#12d7e6]">{role}</span> - complete inspections require findings and recommendation.
  </div>
  <Select value={sortBy} onChange={setSortBy} options={sortOptions} allLabel="Latest first" />
  <button
  type="button"
  onClick={() => {
  setSearch("");
  setStatus("ALL");
  setType("ALL");
  setSortBy("LATEST");
  }}
  className="rounded-[16px] bg-[var(--tp-control-surface)] px-4 py-3 text-sm font-black text-white transition hover:bg-[var(--tp-control-hover)]" > Clear Filters
  </button>
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-3 border-b border-white/[0.05] pb-4 md:flex-row md:items-center md:justify-between">
  <div>
  <h3 className="text-sm font-black uppercase text-[#9fb8c9]">
  Field Verification, Evidence & Recommendation Trail
  </h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  Schedule, start, complete, fail or escalate inspection records.
  </p>
  </div>
  <PaginationControls meta={meta} loading={loading} setPage={setPage} />
  </div>

  <div className="mt-4 overflow-x-auto rounded-[20px] ring-1 ring-white/[0.05]">
  <table className="w-full min-w-[1500px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-xs uppercase text-[#9fb8c9]">
  <tr>
  <th className="px-5 py-4">Inspection</th>
  <th className="px-5 py-4">Subject</th>
  <th className="px-5 py-4">Location</th>
  <th className="px-5 py-4">Officer</th>
  <th className="px-5 py-4">Type</th>
  <th className="px-5 py-4">Status</th>
  <th className="px-5 py-4">GPS</th>
  <th className="px-5 py-4">Evidence</th>
  <th className="px-5 py-4">Risk</th>
  <th className="px-5 py-4">Scheduled</th>
  <th className="px-5 py-4 text-right">Actions</th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] bg-[var(--tp-card-row)] text-[#d7dddb]">
  {pageRows.map((row) => (
  <tr key={row.id} className="hover:bg-white/[0.025]">
  <td className="px-5 py-4">
  <div className="font-black text-white">{row.title}</div>
  <div className="text-xs text-[#9ca3af]">{row.code}</div>
  </td>
  <td className="px-5 py-4">
  <div className="font-bold text-white">{row.propertyName || row.tenantName || "-"}</div>
  <div className="text-xs text-[#9ca3af]">
  Tenant: {row.tenantName || "-"} - Unit {row.unitNumber || "-"}
  </div>
  <div className="text-xs text-[#9ca3af]">Landlord: {row.landlordName || "-"}</div>
  </td>
  <td className="px-5 py-4">
  <div className="font-bold text-white">{row.council || "-"}</div>
  <div className="text-xs text-[#9ca3af]">
  {row.ward || "-"} - {row.localArea || "-"} - {row.road || "-"}
  </div>
  </td>
  <td className="px-5 py-4">{row.officerName || row.assignedTo || "-"}</td>
  <td className="px-5 py-4">
  <span className="font-bold text-[#12d7e6]">{row.type.replaceAll("_", " ")}</span>
  </td>
  <td className="px-5 py-4">
  <StatusBadge status={row.status} />
  </td>
  <td className="px-5 py-4">
  <span className={row.gpsVerified ? "text-emerald-300" : "text-orange-300"}>
  {row.gpsVerified ? "Verified" : "Pending"}
  </span>
  </td>
  <td className="px-5 py-4">{row.evidenceCount}</td>
  <td className="px-5 py-4">
  <RiskBadge score={row.riskScore} />
  </td>
  <td className="px-5 py-4">{formatDate(row.scheduledAt)}</td>
  <td className="px-5 py-4">
  <div className="flex justify-end gap-2">
  <button
  type="button"
  onClick={() => setSelected(row)}
  className="inline-flex items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-4 py-3 text-xs font-black text-white transition hover:bg-[var(--tp-control-hover)]" > <Eye size={15} />
  Details
  </button>

  {canAction && (
  <>
  {["PENDING", "SCHEDULED"].includes(normalize(row.status)) && (
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "schedule")}>
  Schedule
  </ActionButton>
  )}
  {["PENDING", "SCHEDULED"].includes(normalize(row.status)) && (
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "start")}>
  Start
  </ActionButton>
  )}
  {["IN_PROGRESS", "SCHEDULED"].includes(normalize(row.status)) && (
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "complete")}>
  Complete
  </ActionButton>
  )}
  {["IN_PROGRESS", "SCHEDULED"].includes(normalize(row.status)) && (
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "fail")}>
  Fail
  </ActionButton>
  )}
  {normalize(row.status) !== "COMPLETED" && (
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "escalate")}>
  Escalate
  </ActionButton>
  )}
  </>
  )}
  </div>
  </td>
  </tr>
  ))}

  {!pageRows.length && (
  <tr>
  <td colSpan={11} className="px-5 py-12 text-center text-[#9ca3af]">
  No inspection records found.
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
  <h2 className="text-lg font-black text-white">Inspection Production Flow</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Inspections complete the compliance cycle from alert detection to evidence-backed decision.
  </p>

  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {[
  "1. Inspection can be created from compliance alert or officer decision.",
  "2. Officer schedules field visit or desk verification.",
  "3. Field officer verifies tenant, property, unit, payment and GIS location.",
  "4. Evidence/photos/GPS notes are captured and linked to the case.",
  "5. Findings explain what was observed and verified.",
  "6. Recommendation decides compliant, warning, penalty, GIS update or escalation.",
  "7. Completed inspection can resolve alert or support enforcement action.",
  "8. Every inspection keeps audit trail and supports government compliance reporting.",
  ].map((item) => (
  <div key={item} className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm font-black text-white">
  {item}
  </div>
  ))}
  </div>
  </section>
  </div>

  {selected && <InspectionDetailsModal row={selected} onClose={() => setSelected(null)} />}
  {actionModal && (
  <InspectionActionModal
  row={actionModal.row}
  action={actionModal.action}
  draft={draft}
  setDraft={setDraft}
  loading={actionLoadingId === actionModal.row.id}
  onClose={() => setActionModal(null)}
  onSubmit={confirmAction}
  />
  )}
  </TpomsAppShell>
  );
}

function defaultDraft(row?: InspectionRow, action?: InspectionAction): InspectionDraft {
  const today = new Date().toISOString().slice(0, 10);

  return {
  officer: row?.officerName || row?.assignedTo || "FIELD OFFICER",
  scheduledDate: row?.scheduledAt ? row.scheduledAt.slice(0, 10) : today,
  gpsVerified: Boolean(row?.gpsVerified),
  evidenceCount: String(row?.evidenceCount || 0),
  findings: "",
  recommendation:
  action === "escalate"
  ? "ESCALATE_TO_TASK_FORCE"
  : row?.recommendation || "COMPLIANT",
  escalationDestination:
  row?.riskScore && row.riskScore >= 75 ? "TASK_FORCE" : "DISTRICT_OFFICER",
  };
}

function buildOptimisticInspection(row: InspectionRow, action: InspectionAction, draft: InspectionDraft): InspectionRow {
  const now = new Date().toISOString();

  if (action === "schedule") {
  return {
  ...row,
  status: "SCHEDULED",
  officerName: draft.officer,
  assignedTo: draft.officer,
  scheduledAt: draft.scheduledDate,
  updatedAt: now,
  } as InspectionRow;
  }

  if (action === "start") {
  return {
  ...row,
  status: "IN_PROGRESS",
  officerName: draft.officer,
  assignedTo: draft.officer,
  startedAt: now,
  scheduledAt: row.scheduledAt || draft.scheduledDate,
  };
  }

  if (action === "complete") {
  return {
  ...row,
  status: "COMPLETED",
  officerName: draft.officer,
  assignedTo: draft.officer,
  completedAt: now,
  gpsVerified: draft.gpsVerified,
  evidenceCount: Number(draft.evidenceCount || 0),
  findings: draft.findings,
  recommendation: draft.recommendation,
  riskScore: Math.max(0, row.riskScore - 35),
  };
  }

  if (action === "fail") {
  return {
  ...row,
  status: "FAILED",
  officerName: draft.officer,
  assignedTo: draft.officer,
  completedAt: now,
  findings: draft.findings,
  recommendation: draft.recommendation || "WARNING_REQUIRED",
  evidenceCount: Number(draft.evidenceCount || 0),
  };
  }

  return {
  ...row,
  status: "ESCALATED",
  officerName: draft.officer,
  assignedTo: draft.officer,
  escalationLevel: draft.escalationDestination,
  findings: draft.findings,
  recommendation: draft.recommendation,
  riskScore: Math.min(100, row.riskScore + 15),
  };
}

function inspectionSuccessMessage(action: InspectionAction, synced: boolean) {
  const suffix = synced ? "Synced with backend." : "Updated locally; backend endpoint did not confirm sync.";

  if (action === "schedule") return `Inspection scheduled successfully. ${suffix}`;
  if (action === "start") return `Inspection started successfully. ${suffix}`;
  if (action === "complete") return `Inspection completed with findings. ${suffix}`;
  if (action === "fail") return `Inspection marked as failed with notes. ${suffix}`;
  return `Inspection escalated successfully. ${suffix}`;
}

function normalizeInspections(payload: any, user: AuthUser | null): InspectionRow[] {
  const source = payload?.items || payload?.data || payload?.inspections || payload?.records || payload;
  if (!Array.isArray(source)) return [];

  const role = normalizeRole(user?.role);
  const userId = (user as any)?.personId || (user as any)?.id;

  return source
  .filter((item: any) => {
  if (role !== "TENANT" && role !== "LANDLORD") return true;

  const tenantId = item.tenantId || item.tenant?.id || item.occupancy?.tenantId;
  const landlordId = item.landlordId || item.landlord?.id || item.property?.landlordId;

  if (role === "TENANT") return !userId || !tenantId || tenantId === userId;
  if (role === "LANDLORD") return !userId || !landlordId || landlordId === userId;

  return true;
  })
  .map((item: any, index: number): InspectionRow => {
  const property = item.property || item.occupancy?.property || item.rentalRequest?.property || {};
  const unit = item.unit || item.propertyUnit || item.occupancy?.unit || item.rentalRequest?.unit || {};
  const tenant = item.tenant || item.occupancy?.tenant || item.rentalRequest?.tenant || {};
  const landlord = item.landlord || property.landlord || {};
  const complianceAlert = item.complianceAlert || item.alert || {};

  const type = normalize(item.type || item.inspectionType || "COMPLIANCE_VERIFICATION");
  const status = normalize(item.status || "PENDING");
  const riskScore = Number(item.riskScore ?? complianceAlert.riskScore ?? calculateInspectionRisk(type, status));

  return {
  id: item.id || `inspection-${index}`,
  code: item.code || item.reference || `TPOMS-INSP-${String(index + 1).padStart(4, "0")}`,
  title: item.title || titleFromType(type),
  description: item.description || item.message || complianceAlert.description || `Inspection for ${item.propertyName || property.propertyName || tenant.fullName || "TPOMS record"}.`,
  type,
  status,
  priority: normalize(item.priority || complianceAlert.severity || "MEDIUM"),
  officerName: item.officerName || item.assignedOfficerName || item.assignedTo,
  assignedTo: item.assignedTo || item.assignedOfficerName || item.officerName,
  tenantName: tenant.fullName || item.tenantName,
  landlordName: landlord.fullName || item.landlordName,
  propertyName: property.propertyName || property.name || item.propertyName,
  unitNumber: unit.unitNumber || item.unitNumber,
  region: property.region?.name || item.regionName || item.region,
  council: property.council?.name || item.councilName || item.council,
  ward: property.ward?.name || item.wardName || item.ward,
  localArea: property.localArea?.name || item.localAreaName || item.localArea,
  road: property.road?.name || item.roadName || item.road,
  latitude: Number(item.latitude || property.latitude || 0) || null,
  longitude: Number(item.longitude || property.longitude || 0) || null,
  gpsVerified: Boolean(item.gpsVerified || item.locationVerified || (property.latitude && property.longitude)),
  scheduledAt: item.scheduledAt || item.inspectionDate,
  startedAt: item.startedAt,
  completedAt: item.completedAt,
  createdAt: item.createdAt,
  findings: item.findings || item.resultNotes,
  recommendation: item.recommendation,
  evidenceCount: Number(item.evidenceCount ?? item.photos?.length ?? item.evidence?.length ?? 0),
  complianceAlertId: item.complianceAlertId || complianceAlert.id,
  escalationLevel: item.escalationLevel || complianceAlert.escalationLevel,
  riskScore,
  };
  });
}

function normalize(value?: string | null) {
  return String(value || "").trim().toUpperCase();
}

function titleFromType(type: string) {
  const map: Record<string, string> = {
  COMPLIANCE_VERIFICATION: "Compliance Field Verification",
  OCCUPANCY_VERIFICATION: "Occupancy Verification",
  PAYMENT_RECONCILIATION: "Payment Reconciliation Inspection",
  GIS_LOCATION_VERIFICATION: "GIS Location Verification",
  PROPERTY_DOCUMENT_VERIFICATION: "Property Document Verification",
  FIELD_VISIT: "Field Visit Inspection",
  };

  return map[type] || type.replaceAll("_", " ");
}

function calculateInspectionRisk(type: string, status: string) {
  let score = 45;
  if (["PAYMENT_RECONCILIATION", "OCCUPANCY_VERIFICATION"].includes(type)) score += 20;
  if (status === "ESCALATED") score += 25;
  if (status === "COMPLETED") score -= 25;
  return Math.max(0, Math.min(100, score));
}

function sortInspections(rows: InspectionRow[], sortBy: string) {
  const copy = [...rows];

  if (sortBy === "SCHEDULED_SOON") return copy.sort((a, b) => dateTime(a.scheduledAt) - dateTime(b.scheduledAt));
  if (sortBy === "RISK_HIGH") return copy.sort((a, b) => b.riskScore - a.riskScore);
  if (sortBy === "PENDING_FIRST") return copy.sort((a, b) => Number(normalize(b.status) === "PENDING") - Number(normalize(a.status) === "PENDING"));
  if (sortBy === "COMPLETED_FIRST") return copy.sort((a, b) => Number(normalize(b.status) === "COMPLETED") - Number(normalize(a.status) === "COMPLETED"));

  return copy.sort((a, b) => dateTime(b.createdAt || b.scheduledAt) - dateTime(a.createdAt || a.scheduledAt));
}

function dateTime(value?: string | null) {
  if (!value) return 0;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function Metric({ title, value, icon }: { title: string; value: ReactNode; icon: ReactNode }) {
  return (
  <div className="min-h-[128px] rounded-[22px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start justify-between gap-3 text-[#12d7e6]">
  <span className="max-w-[150px] text-xs font-black uppercase leading-5 text-[#9fb8c9]">{title}</span>
  <span className="shrink-0">{icon}</span>
  </div>
  <div className="mt-5 text-3xl font-black leading-9 text-white">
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
  placeholder="Search inspection, property, tenant, officer, road..."
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </div>
  );
}

function Select({
  value,
  onChange,
  options,
  allLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  allLabel: string;
}) {
  return (
  <select
  value={value}
  onChange={(event) => onChange(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60" > {options.map((option) => (
  <option key={option} value={option}>
  {option === "ALL" || option === "LATEST" ? allLabel : option.replaceAll("_", " ")}
  </option>
  ))}
  </select>
  );
}

function ToastNotice({
  notice,
  onClose,
}: {
  notice: { type: "success" | "error"; text: string };
  onClose: () => void;
}) {
  return (
  <div
  className={`fixed right-6 top-24 z-[70] max-w-xl rounded-[20px] px-5 py-4 text-sm font-bold shadow-2xl ring-1 ${
  notice.type === "success"
  ? "bg-emerald-950/95 text-emerald-100 ring-emerald-500/30"
  : "bg-red-950/95 text-red-100 ring-red-500/30"
  }`} > <div className="flex items-start gap-3">
  <span className="mt-0.5">{notice.type === "success" ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}</span>
  <p>{notice.text}</p>
  <button type="button" onClick={onClose} className="ml-2 rounded-full p-1 hover:bg-white/10">
  <X size={14} />
  </button>
  </div>
  </div>
  );
}

function RiskBadge({ score }: { score: number }) {
  const cls =
  score >= 75
  ? "bg-red-500/10 text-red-300"
  : score >= 45
  ? "bg-orange-500/10 text-orange-300"
  : "bg-emerald-500/10 text-emerald-300";

  return <span className={`rounded-full px-3 py-1 text-xs font-black ${cls}`}>{score}%</span>;
}

function ActionButton({
  children,
  loading,
  onClick,
}: {
  children: ReactNode;
  loading: boolean;
  onClick: () => void;
}) {
  return (
  <button
  type="button"
  disabled={loading}
  onClick={onClick}
  className="rounded-[14px] bg-[#0d919c] px-4 py-3 text-xs font-black text-white transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:opacity-50" > {loading ? "..." : children}
  </button>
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
  <span className="rounded-xl bg-[#0d919c] px-4 py-2 text-sm font-black text-white">{meta.page}</span>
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

function InspectionActionModal({
  row,
  action,
  draft,
  setDraft,
  loading,
  onClose,
  onSubmit,
}: {
  row: InspectionRow;
  action: InspectionAction;
  draft: InspectionDraft;
  setDraft: (draft: InspectionDraft) => void;
  loading: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const title =
  action === "schedule"
  ? "Schedule Inspection"
  : action === "start"
  ? "Start Inspection"
  : action === "complete"
  ? "Complete Inspection"
  : action === "fail"
  ? "Mark Inspection Failed"
  : "Escalate Inspection";

  return (
  <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[92vh] w-full max-w-4xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">{title}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  {row.code} - {row.propertyName || row.tenantName || "-"} - Unit {row.unitNumber || "-"}
  </p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-4">
  <MiniInfo label="Type" value={row.type.replaceAll("_", " ")} />
  <MiniInfo label="Current Status" value={<StatusBadge status={row.status} />} />
  <MiniInfo label="Risk" value={`${row.riskScore}%`} />
  <MiniInfo label="GPS" value={row.gpsVerified ? "Verified" : "Pending"} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Case Context</h4>
  <p className="mt-2 text-sm leading-6 text-[#cbd5e1]">{row.description}</p>
  <p className="mt-3 text-sm text-[#9ca3af]">
  Location: {row.region || "-"} / {row.council || "-"} / {row.ward || "-"} / {row.localArea || "-"} / {row.road || "-"}
  </p>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2">
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Officer / Team</span>
  <Select
  value={draft.officer}
  onChange={(value) => setDraft({ ...draft, officer: value })}
  options={officerOptions}
  allLabel="Select officer"
  />
  </label>

  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Scheduled Date</span>
  <input
  type="date"
  value={draft.scheduledDate}
  onChange={(event) => setDraft({ ...draft, scheduledDate: event.target.value })}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60"
  />
  </label>

  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Evidence Count</span>
  <input
  type="number"
  min="0"
  value={draft.evidenceCount}
  onChange={(event) => setDraft({ ...draft, evidenceCount: event.target.value })}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60"
  />
  </label>

  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Recommendation</span>
  <Select
  value={draft.recommendation}
  onChange={(value) => setDraft({ ...draft, recommendation: value })}
  options={recommendationOptions}
  allLabel="Select recommendation"
  />
  </label>

  {action === "escalate" && (
  <label className="grid gap-2 md:col-span-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Escalation Destination</span>
  <Select
  value={draft.escalationDestination}
  onChange={(value) => setDraft({ ...draft, escalationDestination: value })}
  options={["DISTRICT_OFFICER", "REGIONAL_OFFICER", "TASK_FORCE", "LEGAL_ENFORCEMENT"]}
  allLabel="Select destination"
  />
  </label>
  )}

  <label className="flex items-center gap-3 rounded-[18px] bg-[var(--tp-card-row)] px-4 py-3 md:col-span-2">
  <input
  type="checkbox"
  checked={draft.gpsVerified}
  onChange={(event) => setDraft({ ...draft, gpsVerified: event.target.checked })}
  className="h-5 w-5 accent-[#0d919c]"
  />
  <span className="text-sm font-black text-white">GPS/location verified during inspection</span>
  </label>
  </div>

  {["complete", "fail", "escalate"].includes(action) && (
  <label className="mt-5 grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Findings / Field Notes</span>
  <textarea
  value={draft.findings}
  onChange={(event) => setDraft({ ...draft, findings: event.target.value })}
  rows={5}
  placeholder="Write what the officer verified, evidence observed, tenant/property status and final notes..."
  className="rounded-[18px] border border-white/[0.08] bg-[var(--tp-card-row)] p-4 text-sm leading-6 text-white outline-none placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </label>
  )}

  <div className="mt-5 rounded-[20px] bg-[var(--tp-card-row)] p-4 text-sm leading-6 text-[#9ca3af] ring-1 ring-white/[0.05]">
  <span className="font-black text-white">System effect: </span>
  {action === "schedule" && "Inspection will be marked as scheduled and assigned to the selected officer/team."}
  {action === "start" && "Inspection will move to in-progress and the officer will own the verification task."}
  {action === "complete" && "Inspection will be completed with findings, evidence count and recommendation."}
  {action === "fail" && "Inspection will be marked failed and notes will explain why verification could not be completed."}
  {action === "escalate" && "Inspection will be escalated to enforcement level with findings attached."}
  </div>

  <div className="mt-6 flex flex-col gap-3 md:flex-row md:justify-end">
  <button
  type="button"
  onClick={onClose}
  className="rounded-[16px] bg-[var(--tp-control-surface)] px-5 py-3 font-black text-white transition hover:bg-[var(--tp-control-hover)]" > Cancel
  </button>
  <button
  type="button"
  disabled={loading}
  onClick={onSubmit}
  className="rounded-[16px] bg-[#0d919c] px-5 py-3 font-black text-white transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:opacity-50" > {loading ? "Processing..." : `Confirm ${title}`}
  </button>
  </div>
  </div>
  </div>
  );
}

function InspectionDetailsModal({ row, onClose }: { row: InspectionRow; onClose: () => void }) {
  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[90vh] w-full max-w-5xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">{row.title}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  {row.code} - {row.type.replaceAll("_", " ")}
  </p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Status" value={<StatusBadge status={row.status} />} />
  <MiniInfo label="Officer" value={row.officerName || row.assignedTo || "-"} />
  <MiniInfo label="Risk Score" value={`${row.riskScore}%`} />
  <MiniInfo label="GPS" value={row.gpsVerified ? "Verified" : "Pending"} />
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Scheduled" value={formatDate(row.scheduledAt)} />
  <MiniInfo label="Started" value={formatDate(row.startedAt)} />
  <MiniInfo label="Completed" value={formatDate(row.completedAt)} />
  <MiniInfo label="Evidence" value={<span className="inline-flex items-center gap-2"><Camera size={16} /> {row.evidenceCount}</span>} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Description & Findings</h4>
  <p className="mt-2 text-sm leading-6 text-[#cbd5e1]">{row.description}</p>
  <div className="mt-4 rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm text-[#9ca3af]">
  <span className="font-black text-white">Findings: </span>
  {row.findings || "No findings recorded yet."}
  </div>
  <div className="mt-3 rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm text-[#9ca3af]">
  <span className="font-black text-white">Recommendation: </span>
  {row.recommendation || "No recommendation recorded yet."}
  </div>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Tenant" value={row.tenantName || "-"} />
  <MiniInfo label="Landlord" value={row.landlordName || "-"} />
  <MiniInfo label="Property" value={row.propertyName || "-"} />
  <MiniInfo label="Unit" value={row.unitNumber || "-"} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Location & Alert Link</h4>
  <p className="mt-2 text-sm text-[#9ca3af]">
  {row.region || "-"} / {row.council || "-"} / {row.ward || "-"} / {row.localArea || "-"} / {row.road || "-"}
  </p>
  <div className="mt-4 grid gap-3 md:grid-cols-3">
  <MiniInfo label="Latitude" value={row.latitude || "-"} />
  <MiniInfo label="Longitude" value={row.longitude || "-"} />
  <MiniInfo label="Compliance Alert" value={row.complianceAlertId || "-"} />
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
