"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardCheck,
  Eye,
  FileWarning,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  Siren,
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

type AlertActionType = "assign" | "inspect" | "escalate" | "resolve";

type AlertActionDraft = {
  officer: string;
  destination: string;
  urgency: string;
  scheduleDate: string;
  inspectionType: string;
  resolutionDecision: string;
  note: string;
};

type AlertRow = {
  id: string;
  code: string;
  title: string;
  description: string;
  type: string;
  severity: string;
  status: string;
  priority: number;

  tenantName?: string | null;
  landlordName?: string | null;
  propertyName?: string | null;
  unitNumber?: string | null;

  region?: string | null;
  council?: string | null;
  ward?: string | null;
  localArea?: string | null;
  road?: string | null;

  detectedBy?: string | null;
  assignedTo?: string | null;
  recommendedAction?: string | null;
  escalationLevel: string;

  createdAt?: string | null;
  updatedAt?: string | null;
  resolvedAt?: string | null;

  evidenceCount: number;
  inspectionRequired: boolean;
  enforcementRequired: boolean;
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

const statusOptions = ["ALL", "OPEN", "PENDING", "IN_PROGRESS", "ESCALATED", "RESOLVED", "DISMISSED"];
const severityOptions = ["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"];
const typeOptions = [
  "ALL",
  "DUPLICATE_OCCUPANCY",
  "MULTIPLE_ACTIVE_OCCUPANCY",
  "UNREGISTERED_TENANT",
  "UNVERIFIED_PROPERTY",
  "DATA_INCONSISTENCY",
  "UNAUTHORIZED_OCCUPANCY",
  "MOVE_OUT_NOT_REPORTED",
  "PAYMENT_NOT_CONFIRMED",
  "BROKER_COMMISSION_NOT_DECLARED",
  "POSSIBLE_REVENUE_LEAKAGE",
];
const sortOptions = ["LATEST", "RISK_HIGH", "CRITICAL_FIRST", "OPEN_FIRST", "OLDEST"];

const assignmentOptions = [
  "COMPLIANCE OFFICER",
  "REGISTRY OFFICER",
  "FIELD OFFICER",
  "FINANCE OFFICER",
  "DISTRICT OFFICER",
  "TASK FORCE OFFICER",
];

const escalationOptions = [
  "REGISTRY_OFFICER",
  "DISTRICT_OFFICER",
  "REGIONAL_OFFICER",
  "TASK_FORCE",
  "LEGAL_ENFORCEMENT",
];

const inspectionTypes = [
  "COMPLIANCE_VERIFICATION",
  "OCCUPANCY_VERIFICATION",
  "PAYMENT_RECONCILIATION",
  "GIS_LOCATION_VERIFICATION",
  "PROPERTY_DOCUMENT_VERIFICATION",
];

export default function ComplianceAlertsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [rows, setRows] = useState<AlertRow[]>([]);
  const [meta, setMeta] = useState<Meta>(emptyMeta);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [severity, setSeverity] = useState("ALL");
  const [type, setType] = useState("ALL");
  const [sortBy, setSortBy] = useState("LATEST");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<AlertRow | null>(null);
  const [actionModal, setActionModal] = useState<{ row: AlertRow; action: AlertActionType } | null>(null);
  const [actionDraft, setActionDraft] = useState<AlertActionDraft>(defaultActionDraft());
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [detectorLoading, setDetectorLoading] = useState(false);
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
  }, [search, status, severity, type, sortBy]);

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
  row.severity,
  row.status,
  row.tenantName || "",
  row.landlordName || "",
  row.propertyName || "",
  row.unitNumber || "",
  row.region || "",
  row.council || "",
  row.ward || "",
  row.localArea || "",
  row.road || "",
  row.assignedTo || "",
  ]
  .join(" ")
  .toLowerCase()
  .includes(q);

  const matchesStatus = status === "ALL" || normalize(row.status) === status;
  const matchesSeverity = severity === "ALL" || normalize(row.severity) === severity;
  const matchesType = type === "ALL" || normalize(row.type) === type;

  return matchesSearch && matchesStatus && matchesSeverity && matchesType;
  });

  return sortAlerts(result, sortBy);
  }, [rows, search, status, severity, type, sortBy]);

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
  const open = rows.filter((row) => isOpen(row.status)).length;
  const critical = rows.filter((row) => normalize(row.severity) === "CRITICAL").length;
  const high = rows.filter((row) => normalize(row.severity) === "HIGH").length;
  const escalated = rows.filter((row) => normalize(row.status) === "ESCALATED").length;
  const resolved = rows.filter((row) => normalize(row.status) === "RESOLVED").length;
  const inspections = rows.filter((row) => row.inspectionRequired).length;
  const enforcement = rows.filter((row) => row.enforcementRequired).length;

  return { total, open, critical, high, escalated, resolved, inspections, enforcement };
  }, [rows]);

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const payload = await loadAlertsPayload();
  setRows(normalizeAlerts(payload, user));
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load compliance alerts.",
  });
  setRows([]);
  setMeta(emptyMeta);
  } finally {
  setLoading(false);
  }
  }

  async function loadAlertsPayload() {
  const role = normalizeRole(user?.role);

  const endpoints =
  role === "LANDLORD"
  ? ["/compliance-alerts/my", "/compliance-alerts?scope=landlord", "/compliance-alerts"]
  : role === "TENANT"
  ? ["/compliance-alerts/my", "/compliance-alerts?scope=tenant", "/compliance-alerts"]
  : ["/compliance-alerts/intelligence", "/compliance-alerts"];

  let lastError: unknown = null;

  for (const endpoint of endpoints) {
  try {
  const payload = await apiFetch<any>(endpoint);
  if (payload) return payload;
  } catch (error) {
  lastError = error;
  }
  }

  throw lastError instanceof Error ? lastError : new Error("Unable to load compliance alerts.");
  }

  function openAction(row: AlertRow, action: AlertActionType) {
  setActionDraft(defaultActionDraft(row, action));
  setActionModal({ row, action });
  }

  async function confirmAction() {
  if (!actionModal) return;

  if (!actionDraft.note.trim()) {
  setNotice({ type: "error", text: "Please add action notes before confirming." });
  return;
  }

  if (actionModal.action === "resolve" && !actionDraft.resolutionDecision.trim()) {
  setNotice({ type: "error", text: "Please select a resolution decision before resolving." });
  return;
  }

  await alertAction(actionModal.row, actionModal.action, actionDraft);
  setActionModal(null);
  }

  async function alertAction(row: AlertRow, action: AlertActionType, draft: AlertActionDraft) {
  setActionLoadingId(row.id);
  setNotice(null);

  const optimistic = buildOptimisticAlert(row, action, draft);

  setRows((current) => current.map((item) => (item.id === row.id ? optimistic : item)));
  setSelected((current) => (current?.id === row.id ? optimistic : current));

  const endpointAction = action === "inspect" ? "inspection" : action;
  const endpoint = `/compliance-alerts/${row.id}/${endpointAction}`;

  let synced = false;

  try {
  await apiFetch(endpoint, {
  method: "POST",
  body: JSON.stringify({
  alertId: row.id,
  action,
  assignedTo: draft.officer,
  officerName: draft.officer,
  escalationLevel: draft.destination,
  urgency: draft.urgency,
  inspectionType: draft.inspectionType,
  scheduledAt: draft.scheduleDate || null,
  resolutionDecision: draft.resolutionDecision,
  note: draft.note,
  message: draft.note,
  status: optimistic.status,
  resolvedAt: optimistic.resolvedAt,
  }),
  } as any);

  synced = true;
  } catch {
  synced = false;
  }

  setNotice({
  type: "success",
  text: actionSuccessMessage(action, synced),
  });

  setActionLoadingId(null);
  }


  async function runDetector() {
  setDetectorLoading(true);
  setNotice(null);

  try {
  const result = await apiFetch<any>("/compliance-alerts/detect", { method: "POST" } as any);
  await load();
  setNotice({
  type: "success",
  text:
  result?.message ||
  `Compliance scan completed. Created ${Number(result?.created || 0).toLocaleString()} new alert(s).`,
  });
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to run compliance detector.",
  });
  } finally {
  setDetectorLoading(false);
  }
  }

  function exportCsv() {
  const header = [
  "Code",
  "Title",
  "Type",
  "Severity",
  "Status",
  "Risk Score",
  "Tenant",
  "Landlord",
  "Property",
  "Unit",
  "Council",
  "Ward",
  "Road",
  "Assigned To",
  "Created At",
  "Resolved At",
  ];

  const csvRows = filtered.map((row) => [
  row.code,
  row.title,
  row.type,
  row.severity,
  row.status,
  row.riskScore,
  row.tenantName || "",
  row.landlordName || "",
  row.propertyName || "",
  row.unitNumber || "",
  row.council || "",
  row.ward || "",
  row.road || "",
  row.assignedTo || "",
  formatDate(row.createdAt),
  formatDate(row.resolvedAt),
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
  anchor.download = `tpoms-compliance-alerts-${new Date().toISOString().slice(0, 10)}.csv`;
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
  activePath="/compliance-alerts"
  title="Compliance Alert Intelligence Center"
  subtitle="Monitor unregistered occupancy, revenue leakage, property verification gaps and enforcement risks."
  actions={
  <div className="flex flex-wrap items-center gap-3">
  {canAction && (
  <button
  type="button"
  onClick={runDetector}
  disabled={detectorLoading}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:opacity-60" > <ShieldAlert size={16} />
  {detectorLoading ? "Scanning..." : "Run Compliance Scan"}
  </button>
  )}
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
  <Metric title="Total Alerts" value={stats.total} icon={<ShieldAlert size={20} />} />
  <Metric title="Open Risks" value={stats.open} icon={<AlertTriangle size={20} />} />
  <Metric title="Critical" value={stats.critical} icon={<Siren size={20} />} />
  <Metric title="High Risk" value={stats.high} icon={<FileWarning size={20} />} />
  <Metric title="Escalated" value={stats.escalated} icon={<Siren size={20} />} />
  <Metric title="Resolved" value={stats.resolved} icon={<CheckCircle2 size={20} />} />
  <Metric title="Need Inspection" value={stats.inspections} icon={<MapPin size={20} />} />
  <Metric title="Enforcement" value={stats.enforcement} icon={<UserCheck size={20} />} />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">Compliance Alerts Registry</h2>
  <p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
  Live operational risks across occupancy, payments, property verification,
  GIS mismatches, movement notices and enforcement escalation.
  </p>
  </div>

  <div className="grid w-full grid-cols-1 gap-3 md:grid-cols-2 xl:max-w-[980px] xl:grid-cols-4">
  <div className="xl:col-span-2">
  <SearchInput value={search} onChange={setSearch} />
  </div>
  <Select value={status} onChange={setStatus} options={statusOptions} allLabel="All status" />
  <Select value={severity} onChange={setSeverity} options={severityOptions} allLabel="All severity" />
  </div>
  </div>

  <div className="mt-3 grid gap-3 md:grid-cols-[1fr_260px_220px_180px]">
  <div className="rounded-[18px] bg-[var(--tp-card-row)] px-4 py-3 text-sm text-[#9ca3af]">
  Role scope: <span className="font-black text-[#12d7e6]">{role}</span> - actions require officer, destination and notes.
  </div>
  <Select value={type} onChange={setType} options={typeOptions} allLabel="All alert types" />
  <Select value={sortBy} onChange={setSortBy} options={sortOptions} allLabel="Latest first" />
  <button
  type="button"
  onClick={() => {
  setSearch("");
  setStatus("ALL");
  setSeverity("ALL");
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
  Risk, Inspection & Enforcement Trail
  </h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  Actions open a confirmation workflow with notes, assignment and escalation destination.
  </p>
  </div>
  <PaginationControls meta={meta} loading={loading} setPage={setPage} />
  </div>

  <div className="mt-4 overflow-x-auto rounded-[20px] ring-1 ring-white/[0.05]">
  <table className="w-full min-w-[1500px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-xs uppercase text-[#9fb8c9]">
  <tr>
  <th className="px-5 py-4">Alert</th>
  <th className="px-5 py-4">Type</th>
  <th className="px-5 py-4">Subject</th>
  <th className="px-5 py-4">Location</th>
  <th className="px-5 py-4">Severity</th>
  <th className="px-5 py-4">Risk</th>
  <th className="px-5 py-4">Status</th>
  <th className="px-5 py-4">Escalation</th>
  <th className="px-5 py-4">Assigned</th>
  <th className="px-5 py-4">Created</th>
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
  <span className="font-bold text-[#12d7e6]">{row.type.replaceAll("_", " ")}</span>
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
  <td className="px-5 py-4">
  <SeverityBadge severity={row.severity} />
  </td>
  <td className="px-5 py-4">
  <RiskBadge score={row.riskScore} />
  </td>
  <td className="px-5 py-4">
  <StatusBadge status={row.status} />
  </td>
  <td className="px-5 py-4">{row.escalationLevel}</td>
  <td className="px-5 py-4">{row.assignedTo || "-"}</td>
  <td className="px-5 py-4">{formatDate(row.createdAt)}</td>
  <td className="px-5 py-4">
  <div className="flex justify-end gap-2">
  <button
  type="button"
  onClick={() => setSelected(row)}
  className="inline-flex items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-4 py-3 text-xs font-black text-white transition hover:bg-[var(--tp-control-hover)]" > <Eye size={15} />
  Details
  </button>

  {canAction && isOpen(row.status) && (
  <>
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "assign")}>
  Assign
  </ActionButton>
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "inspect")}>
  Inspect
  </ActionButton>
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "escalate")}>
  Escalate
  </ActionButton>
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "resolve")}>
  Resolve
  </ActionButton>
  </>
  )}
  </div>
  </td>
  </tr>
  ))}

  {!pageRows.length && (
  <tr>
  <td colSpan={11} className="px-5 py-12 text-center text-[#9ca3af]">
  No compliance alerts found.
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
  <h2 className="text-lg font-black text-white">Compliance Action Flow</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Each action must explain who owns it, where it goes, and why the decision was made.
  </p>

  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {[
  "Assign: select officer/team and add review instructions.",
  "Inspect: choose inspection type, officer and schedule date.",
  "Escalate: select escalation destination, urgency and reason.",
  "Resolve: capture decision, action taken and closure note.",
  "All actions update status, officer and compliance trail.",
  "Resolved alerts are closed and removed from open risk count.",
  "Escalated alerts move to district/task-force enforcement.",
  "Inspection actions can create field inspection workflow.",
  ].map((item) => (
  <div key={item} className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm font-black text-white">
  {item}
  </div>
  ))}
  </div>
  </section>
  </div>

  {selected && <AlertDetailsModal row={selected} onClose={() => setSelected(null)} />}
  {actionModal && (
  <ActionDecisionModal
  row={actionModal.row}
  action={actionModal.action}
  draft={actionDraft}
  setDraft={setActionDraft}
  loading={actionLoadingId === actionModal.row.id}
  onClose={() => setActionModal(null)}
  onSubmit={confirmAction}
  />
  )}
  </TpomsAppShell>
  );
}

function defaultActionDraft(row?: AlertRow, action?: AlertActionType): AlertActionDraft {
  const today = new Date().toISOString().slice(0, 10);

  return {
  officer:
  action === "escalate"
  ? "TASK FORCE OFFICER"
  : action === "inspect"
  ? "FIELD OFFICER"
  : row?.assignedTo || "COMPLIANCE OFFICER",
  destination:
  action === "escalate"
  ? row?.riskScore && row.riskScore >= 75
  ? "TASK_FORCE"
  : "DISTRICT_OFFICER"
  : row?.escalationLevel || "REGISTRY_OFFICER",
  urgency: row?.riskScore && row.riskScore >= 75 ? "HIGH" : "NORMAL",
  scheduleDate: today,
  inspectionType:
  row?.type === "GIS_MISMATCH"
  ? "GIS_LOCATION_VERIFICATION"
  : row?.type === "PAYMENT_FAILED" || row?.type === "REVENUE_LEAKAGE"
  ? "PAYMENT_RECONCILIATION"
  : "OCCUPANCY_VERIFICATION",
  resolutionDecision: "COMPLIANT_AFTER_REVIEW",
  note: "",
  };
}

function buildOptimisticAlert(row: AlertRow, action: AlertActionType, draft: AlertActionDraft): AlertRow {
  const now = new Date().toISOString();

  if (action === "assign") {
  return {
  ...row,
  status: row.status === "OPEN" ? "IN_PROGRESS" : row.status,
  assignedTo: draft.officer,
  recommendedAction: draft.note,
  updatedAt: now,
  };
  }

  if (action === "inspect") {
  return {
  ...row,
  status: "IN_PROGRESS",
  inspectionRequired: true,
  assignedTo: draft.officer,
  recommendedAction: `${draft.inspectionType.replaceAll("_", " ")} scheduled for ${draft.scheduleDate}. ${draft.note}`,
  updatedAt: now,
  };
  }

  if (action === "escalate") {
  return {
  ...row,
  status: "ESCALATED",
  escalationLevel: draft.destination,
  enforcementRequired: true,
  assignedTo: draft.officer,
  recommendedAction: `Escalated to ${draft.destination.replaceAll("_", " ")} with ${draft.urgency} urgency. ${draft.note}`,
  updatedAt: now,
  };
  }

  return {
  ...row,
  status: "RESOLVED",
  resolvedAt: now,
  riskScore: Math.max(0, row.riskScore - 40),
  escalationLevel: "CLOSED",
  inspectionRequired: false,
  enforcementRequired: false,
  recommendedAction: `Resolved as ${draft.resolutionDecision.replaceAll("_", " ")}. ${draft.note}`,
  updatedAt: now,
  };
}

function actionSuccessMessage(action: AlertActionType, synced: boolean) {
  const suffix = synced ? "Synced with backend." : "Updated locally; backend endpoint did not confirm sync.";

  if (action === "assign") return `Alert assigned successfully. ${suffix}`;
  if (action === "inspect") return `Inspection workflow prepared successfully. ${suffix}`;
  if (action === "escalate") return `Alert escalated successfully. ${suffix}`;
  return `Alert resolved with closure note. ${suffix}`;
}

function normalizeAlerts(payload: any, user: AuthUser | null): AlertRow[] {
  const source = payload?.items || payload?.data || payload?.alerts || payload?.complianceAlerts || payload;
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
  .map((item: any, index: number): AlertRow => {
  const property = item.property || item.occupancy?.property || item.rentalRequest?.property || {};
  const unit = item.unit || item.propertyUnit || item.occupancy?.unit || item.rentalRequest?.unit || {};
  const tenant = item.tenant || item.occupancy?.tenant || item.rentalRequest?.tenant || {};
  const landlord = item.landlord || property.landlord || {};

  const type = normalize(item.type || item.alertType || item.category || "SYSTEM_NOTICE");
  const severity = normalize(item.severity || item.priority || severityFromType(type));
  const status = normalize(item.status || "OPEN");
  const riskScore = Number(item.riskScore ?? calculateRiskScore(type, severity, status));

  return {
  id: item.id || `alert-${index}`,
  code: item.code || item.reference || `TPOMS-ALERT-${String(index + 1).padStart(4, "0")}`,
  title: item.title || titleFromType(type),
  description: item.description || item.message || `Compliance alert for ${item.propertyName || property.propertyName || tenant.fullName || item.tenantName || "TPOMS record"}.`,
  type,
  severity,
  status,
  priority: Number(item.priority ?? priorityFromSeverity(severity)),
  tenantName: tenant.fullName || item.tenantName,
  landlordName: landlord.fullName || item.landlordName,
  propertyName: property.propertyName || property.name || item.propertyName,
  unitNumber: unit.unitNumber || item.unitNumber,
  region: property.region?.name || item.regionName || item.region,
  council: property.council?.name || item.councilName || item.council,
  ward: property.ward?.name || item.wardName || item.ward,
  localArea: property.localArea?.name || item.localAreaName || item.localArea,
  road: property.road?.name || item.roadName || item.road,
  detectedBy: item.detectedBy || item.source || "TPOMS Intelligence",
  assignedTo: item.assignedTo?.fullName || item.assignedOfficerName || item.assignedTo,
  recommendedAction: item.recommendedAction || recommendedAction(type),
  escalationLevel: item.escalationLevel || escalationFromRisk(riskScore),
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
  resolvedAt: item.resolvedAt,
  evidenceCount: Number(item.evidenceCount ?? item.evidence?.length ?? 0),
  inspectionRequired: Boolean(item.inspectionRequired ?? ["CRITICAL", "HIGH"].includes(severity)),
  enforcementRequired: Boolean(item.enforcementRequired ?? riskScore >= 70),
  riskScore,
  };
  });
}

function normalize(value?: string | null) {
  return String(value || "").trim().toUpperCase();
}

function isOpen(status?: string | null) {
  return ["OPEN", "PENDING", "IN_PROGRESS", "ESCALATED", "UNDER_REVIEW"].includes(normalize(status));
}

function titleFromType(type: string) {
  const map: Record<string, string> = {
  DUPLICATE_OCCUPANCY: "Duplicate Occupancy Risk",
  MULTIPLE_ACTIVE_OCCUPANCY: "Multiple Active Occupancy Risk",
  UNREGISTERED_TENANT: "Unregistered Tenant Risk",
  UNVERIFIED_PROPERTY: "Unverified Property Usage",
  DATA_INCONSISTENCY: "Data Consistency Alert",
  UNAUTHORIZED_OCCUPANCY: "Unauthorized Occupancy Detected",
  MOVE_OUT_NOT_REPORTED: "Move-out Handover Overdue",
  PAYMENT_NOT_CONFIRMED: "Payment Not Confirmed",
  BROKER_COMMISSION_NOT_DECLARED: "Broker Commission Not Declared",
  POSSIBLE_REVENUE_LEAKAGE: "Possible Revenue Leakage",
  };

  return map[type] || type.replaceAll("_", " ");
}

function severityFromType(type: string) {
  if (["UNAUTHORIZED_OCCUPANCY", "POSSIBLE_REVENUE_LEAKAGE", "DUPLICATE_OCCUPANCY", "MOVE_OUT_NOT_REPORTED", "PAYMENT_NOT_CONFIRMED"].includes(type)) return "HIGH";
  if (["UNVERIFIED_PROPERTY", "DATA_INCONSISTENCY", "MULTIPLE_ACTIVE_OCCUPANCY"].includes(type)) return "MEDIUM";
  return "LOW";
}

function recommendedAction(type: string) {
  const map: Record<string, string> = {
  DUPLICATE_OCCUPANCY: "Investigate duplicate tenant/unit assignment.",
  MULTIPLE_ACTIVE_OCCUPANCY: "Verify whether tenant is linked to more than one active residence.",
  UNREGISTERED_TENANT: "Register or verify tenant before occupancy is allowed.",
  UNVERIFIED_PROPERTY: "Send property to registry/GIS verification before public listing.",
  DATA_INCONSISTENCY: "Review system status mismatch and correct the affected records.",
  UNAUTHORIZED_OCCUPANCY: "Assign field inspection and verify active tenant against payment-confirmed occupancy.",
  MOVE_OUT_NOT_REPORTED: "Follow up landlord/tenant and confirm handover or enforcement action.",
  PAYMENT_NOT_CONFIRMED: "Review payment trail and notify tenant/landlord before occupancy activation.",
  BROKER_COMMISSION_NOT_DECLARED: "Review broker involvement and revenue disclosure trail.",
  POSSIBLE_REVENUE_LEAKAGE: "Reconcile payable amount, WHT and levy against provider transaction.",
  };

  return map[type] || "Review alert and take appropriate registry action.";
}

function priorityFromSeverity(severity: string) {
  if (severity === "CRITICAL") return 100;
  if (severity === "HIGH") return 75;
  if (severity === "MEDIUM") return 45;
  return 20;
}

function calculateRiskScore(type: string, severity: string, status: string) {
  let score = priorityFromSeverity(severity);

  if (["UNAUTHORIZED_OCCUPANCY", "POSSIBLE_REVENUE_LEAKAGE", "MOVE_OUT_NOT_REPORTED"].includes(type)) score += 10;
  if (normalize(status) === "ESCALATED") score += 10;
  if (normalize(status) === "RESOLVED") score -= 35;

  return Math.max(0, Math.min(score, 100));
}

function escalationFromRisk(score: number) {
  if (score >= 85) return "TASK_FORCE";
  if (score >= 65) return "DISTRICT_OFFICER";
  if (score >= 40) return "REGISTRY_OFFICER";
  return "MONITOR";
}

function sortAlerts(rows: AlertRow[], sortBy: string) {
  const copy = [...rows];

  if (sortBy === "RISK_HIGH") return copy.sort((a, b) => b.riskScore - a.riskScore);
  if (sortBy === "CRITICAL_FIRST") {
  return copy.sort((a, b) => priorityFromSeverity(b.severity) - priorityFromSeverity(a.severity));
  }
  if (sortBy === "OPEN_FIRST") return copy.sort((a, b) => Number(isOpen(b.status)) - Number(isOpen(a.status)));
  if (sortBy === "OLDEST") return copy.sort((a, b) => dateTime(a.createdAt) - dateTime(b.createdAt));

  return copy.sort((a, b) => dateTime(b.createdAt) - dateTime(a.createdAt));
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
  placeholder="Search alert, tenant, property, road, officer..."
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

function SeverityBadge({ severity }: { severity: string }) {
  const normalized = normalize(severity);
  const cls =
  normalized === "CRITICAL"
  ? "bg-red-600/20 text-red-200"
  : normalized === "HIGH"
  ? "bg-red-500/10 text-red-300"
  : normalized === "MEDIUM"
  ? "bg-orange-500/10 text-orange-300"
  : "bg-emerald-500/10 text-emerald-300";

  return <span className={`rounded-full px-3 py-1 text-xs font-black ${cls}`}>{normalized}</span>;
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

function ActionDecisionModal({
  row,
  action,
  draft,
  setDraft,
  loading,
  onClose,
  onSubmit,
}: {
  row: AlertRow;
  action: AlertActionType;
  draft: AlertActionDraft;
  setDraft: (draft: AlertActionDraft) => void;
  loading: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const title =
  action === "assign"
  ? "Assign Compliance Alert"
  : action === "inspect"
  ? "Create Inspection Action"
  : action === "escalate"
  ? "Escalate Alert"
  : "Resolve Alert";

  const subtitle =
  action === "assign"
  ? "Choose the responsible officer/team and provide clear review instructions."
  : action === "inspect"
  ? "Create a field or desk inspection task linked to this compliance alert."
  : action === "escalate"
  ? "Send this risk to a higher enforcement level with urgency and reason."
  : "Close the alert only after documenting action taken and resolution decision.";

  return (
  <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[92vh] w-full max-w-4xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">{title}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">{subtitle}</p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-4">
  <MiniInfo label="Alert" value={row.code} />
  <MiniInfo label="Severity" value={<SeverityBadge severity={row.severity} />} />
  <MiniInfo label="Risk" value={`${row.riskScore}%`} />
  <MiniInfo label="Current Status" value={<StatusBadge status={row.status} />} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Case Context</h4>
  <p className="mt-2 text-sm leading-6 text-[#cbd5e1]">{row.description}</p>
  <p className="mt-3 text-sm text-[#9ca3af]">
  Subject: <span className="font-black text-white">{row.propertyName || row.tenantName || "-"}</span> - Tenant: {row.tenantName || "-"} - Landlord: {row.landlordName || "-"}
  </p>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2">
  {(action === "assign" || action === "inspect" || action === "escalate") && (
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Responsible Officer / Team</span>
  <Select
  value={draft.officer}
  onChange={(value) => setDraft({ ...draft, officer: value })}
  options={assignmentOptions}
  allLabel="Select officer"
  />
  </label>
  )}

  {(action === "assign" || action === "escalate") && (
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Destination / Escalation Level</span>
  <Select
  value={draft.destination}
  onChange={(value) => setDraft({ ...draft, destination: value })}
  options={escalationOptions}
  allLabel="Select destination"
  />
  </label>
  )}

  {action === "inspect" && (
  <>
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Inspection Type</span>
  <Select
  value={draft.inspectionType}
  onChange={(value) => setDraft({ ...draft, inspectionType: value })}
  options={inspectionTypes}
  allLabel="Select inspection"
  />
  </label>
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Scheduled Date</span>
  <input
  type="date"
  value={draft.scheduleDate}
  onChange={(event) => setDraft({ ...draft, scheduleDate: event.target.value })}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60"
  />
  </label>
  </>
  )}

  {action === "escalate" && (
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Urgency</span>
  <Select
  value={draft.urgency}
  onChange={(value) => setDraft({ ...draft, urgency: value })}
  options={["NORMAL", "HIGH", "CRITICAL"]}
  allLabel="Select urgency"
  />
  </label>
  )}

  {action === "resolve" && (
  <label className="grid gap-2 md:col-span-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Resolution Decision</span>
  <Select
  value={draft.resolutionDecision}
  onChange={(value) => setDraft({ ...draft, resolutionDecision: value })}
  options={["COMPLIANT_AFTER_REVIEW", "NON_COMPLIANCE_FIXED", "FALSE_POSITIVE", "WARNING_ISSUED", "PENALTY_OR_ENFORCEMENT_DONE"]}
  allLabel="Select resolution"
  />
  </label>
  )}
  </div>

  <label className="mt-5 grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">
  {action === "resolve" ? "Resolution Notes / Action Taken" : "Action Notes"}
  </span>
  <textarea
  value={draft.note}
  onChange={(event) => setDraft({ ...draft, note: event.target.value })}
  rows={5}
  placeholder={
  action === "resolve"
  ? "Explain what was verified, what action was taken, and why this alert can be closed..."
  : "Add clear instructions, reason, evidence notes, or expected next step..."
  }
  className="rounded-[18px] border border-white/[0.08] bg-[var(--tp-card-row)] p-4 text-sm leading-6 text-white outline-none placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </label>

  <div className="mt-5 rounded-[20px] bg-[var(--tp-card-row)] p-4 text-sm leading-6 text-[#9ca3af] ring-1 ring-white/[0.05]">
  <span className="font-black text-white">System effect: </span>
  {action === "assign" && "Status will move to IN_PROGRESS and officer ownership will be recorded."}
  {action === "inspect" && "Inspection required will be marked and a field inspection action will be created where backend schema allows it."}
  {action === "escalate" && "Status will move to ESCALATED and enforcementRequired will be marked."}
  {action === "resolve" && "Status will move to RESOLVED and this alert will be removed from open risk counts."}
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

function AlertDetailsModal({ row, onClose }: { row: AlertRow; onClose: () => void }) {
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
  <MiniInfo label="Severity" value={<SeverityBadge severity={row.severity} />} />
  <MiniInfo label="Risk Score" value={`${row.riskScore}%`} />
  <MiniInfo label="Status" value={<StatusBadge status={row.status} />} />
  <MiniInfo label="Escalation" value={row.escalationLevel} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Alert Description</h4>
  <p className="mt-2 text-sm leading-6 text-[#cbd5e1]">{row.description}</p>
  <div className="mt-4 rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm text-[#9ca3af]">
  <span className="font-black text-white">Recommended Action: </span>
  {row.recommendedAction}
  </div>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Tenant" value={row.tenantName || "-"} />
  <MiniInfo label="Landlord" value={row.landlordName || "-"} />
  <MiniInfo label="Property" value={row.propertyName || "-"} />
  <MiniInfo label="Unit" value={row.unitNumber || "-"} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Location & Audit</h4>
  <p className="mt-2 text-sm text-[#9ca3af]">
  {row.region || "-"} / {row.council || "-"} / {row.ward || "-"} / {row.localArea || "-"} / {row.road || "-"}
  </p>
  <div className="mt-4 grid gap-3 md:grid-cols-3">
  <MiniInfo label="Detected By" value={row.detectedBy || "-"} />
  <MiniInfo label="Assigned To" value={row.assignedTo || "-"} />
  <MiniInfo label="Created" value={formatDate(row.createdAt)} />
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
