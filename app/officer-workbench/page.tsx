"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileWarning,
  Home,
  ListChecks,
  Loader2,
  MapPinned,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  TimerReset,
  UserCheck,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { normalizeRole } from "@/lib/rbac/permissions";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";
import { StatusBadge, formatDate } from "@/components/ui/tpoms-command-kit";

type WorkbenchStats = {
  totalProperties?: number;
  pendingProperties?: number;
  approvedProperties?: number;
  availableUnits?: number;
  pendingRentalRequests?: number;
  openComplianceAlerts?: number;
  pendingInspections?: number;
};

type WorkbenchItem = Record<string, any>;

type WorkbenchResponse = {
  role?: string;
  scope?: {
  label?: string;
  isAssigned?: boolean;
  isNationalScope?: boolean;
  scope?: Record<string, any>;
  };
  stats?: WorkbenchStats;
  workflowMap?: Array<{
  key: QueueKey;
  label: string;
  route: string;
  action: string;
  }>;
  workQueues?: Partial<Record<QueueKey, WorkbenchItem[]>>;
  message?: string | null;
};

type QueueKey =
  | "pendingProperties"
  | "pendingRentalRequests"
  | "complianceAlerts"
  | "inspections";

type QueueDefinition = {
  key: QueueKey;
  title: string;
  shortTitle: string;
  description: string;
  icon: any;
  route: string;
  empty: string;
};

const officerRoles = new Set([
  "SUPER_ADMIN",
  "NATIONAL_ADMIN",
  "REGIONAL_OFFICER",
  "DISTRICT_OFFICER",
  "COUNCIL_OFFICER",
  "REGISTRY_OFFICER",
  "FIELD_OFFICER",
  "INSPECTOR",
  "COMPLIANCE_OFFICER",
  "TASK_FORCE",
  "FINANCE_OFFICER",
  "TRA_OFFICER",
  "AUDITOR",
  "DATA_ENTRY_CLERK",
]);

const queueDefinitions: QueueDefinition[] = [
  {
  key: "pendingProperties",
  title: "Pending Property Approvals",
  shortTitle: "Properties",
  description:
  "Verify ownership, location/GIS, landlord linkage and approval readiness within this jurisdiction.",
  icon: Building2,
  route: "/properties",
  empty: "No pending property approvals in this officer scope.",
  },
  {
  key: "pendingRentalRequests",
  title: "Pending Rental Requests",
  shortTitle: "Requests",
  description:
  "Track tenant applications, automated clearance, landlord decision and payment progression.",
  icon: UserCheck,
  route: "/rental-requests",
  empty: "No pending rental requests in this officer scope.",
  },
  {
  key: "complianceAlerts",
  title: "Compliance Alerts",
  shortTitle: "Alerts",
  description:
  "Review evidence, assign officer, inspect, escalate or resolve compliance issues.",
  icon: ShieldAlert,
  route: "/compliance-alerts",
  empty: "No open compliance alerts in this officer scope.",
  },
  {
  key: "inspections",
  title: "Inspections / Field Verification",
  shortTitle: "Inspections",
  description:
  "Open inspections, confirm assignments and update field verification findings.",
  icon: ClipboardCheck,
  route: "/inspections",
  empty: "No pending inspections in this officer scope.",
  },
];

function toNumber(value: any) {
  const n = Number(value || 0);
  return Number.isFinite(n) ? n : 0;
}

function compactText(...values: any[]) {
  return values.filter(Boolean).join(" / ") || "-";
}

function readItemText(item: WorkbenchItem) {
  return [
  item.propertyName,
  item.name,
  item.title,
  item.alertCode,
  item.inspectionCode,
  item.tenantName,
  item.landlordName,
  item.location,
  item.council,
  item.ward,
  item.road,
  item.status,
  item.severity,
  item.workflowType,
  item.workflowStage,
  ]
  .filter(Boolean)
  .join(" ")
  .toLowerCase();
}

function priorityClasses(value?: string) {
  const priority = String(value || "NORMAL").toUpperCase();
  if (priority === "HIGH") return "bg-red-500/10 text-red-200 ring-red-500/20";
  if (priority === "MEDIUM")
  return "bg-amber-500/10 text-amber-200 ring-amber-500/20";
  return "bg-cyan-500/10 text-[#12d7e6] ring-cyan-500/20";
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  route,
}: {
  title: string;
  value: number | string;
  subtitle: string;
  icon: any;
  route?: string;
}) {
  const router = useRouter();
  return (
  <button
  type="button"
  onClick={() => route && router.push(route)}
  className="group min-h-[128px] rounded-[22px] bg-[var(--tp-card-surface)] p-5 text-left ring-1 ring-white/[0.05] transition hover:-translate-y-0.5 hover:bg-[#10191b] hover:ring-[#12d7e6]/20" > <div className="flex items-start justify-between gap-3 text-[#12d7e6]">
  <span className="max-w-[170px] text-xs font-black uppercase leading-5 tracking-[0.12em] text-[#9fb8c9]">
  {title}
  </span>
  <span className="shrink-0 rounded-[15px] bg-[#0d919c]/10 p-2 text-[#12d7e6] ring-1 ring-[#12d7e6]/10">
  <Icon className="h-5 w-5" />
  </span>
  </div>
  <div className="mt-5 text-3xl font-black leading-9 text-white">
  {typeof value === "number" ? value.toLocaleString() : value}
  </div>
  <div className="mt-2 flex items-center justify-between gap-3">
  <p className="text-xs font-semibold text-[#7d8790]">{subtitle}</p>
  {route ? (
  <ArrowRight className="h-4 w-4 text-[#12d7e6] opacity-0 transition group-hover:opacity-100" />
  ) : null}
  </div>
  </button>
  );
}

function QueueRow({
  item,
  title,
  subtitle,
  meta,
  status,
}: {
  item: WorkbenchItem;
  title: string;
  subtitle?: string;
  meta?: string;
  status?: string;
}) {
  const router = useRouter();
  const href = item.actionHref || item.secondaryHref || "#";
  return (
  <div
  role="button"
  tabIndex={0}
  onClick={() => href !== "#" && router.push(href)}
  onKeyDown={(event) => {
  if ((event.key === "Enter" || event.key === " ") && href !== "#")
  router.push(href);
  }}
  className="group rounded-[18px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05] transition hover:-translate-y-0.5 hover:bg-[#10191b] hover:ring-[#12d7e6]/25" > <div className="flex items-start justify-between gap-3">
  <div className="min-w-0">
  <div className="mb-2 flex flex-wrap items-center gap-2">
  {item.workflowType ? (
  <span className="rounded-full bg-[#0d919c]/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-[#12d7e6] ring-1 ring-[#12d7e6]/10">
  {item.workflowType}
  </span>
  ) : null}
  {item.priority ? (
  <span
  className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] ring-1 ${priorityClasses(item.priority)}`} > {item.priority}
  </span>
  ) : null}
  </div>
  <p className="truncate text-sm font-black text-white">
  {title || "-"}
  </p>
  {subtitle ? (
  <p className="mt-1 text-xs leading-5 text-[#9ca3af]">{subtitle}</p>
  ) : null}
  {meta ? (
  <p className="mt-1 text-xs font-semibold text-[#7d8790]">{meta}</p>
  ) : null}
  {item.workflowStage || item.workflowReason ? (
  <div className="mt-3 rounded-[14px] bg-black/20 p-3 ring-1 ring-white/[0.04]">
  {item.workflowStage ? (
  <p className="text-xs font-black text-[#d7dee5]">
  {item.workflowStage}
  </p>
  ) : null}
  {item.workflowReason ? (
  <p className="mt-1 text-xs leading-5 text-[#8292a0]">
  {item.workflowReason}
  </p>
  ) : null}
  </div>
  ) : null}
  </div>
  <div className="flex shrink-0 flex-col items-end gap-2">
  {status ? <StatusBadge value={status} /> : null}
  <ExternalLink className="h-4 w-4 text-[#12d7e6] opacity-0 transition group-hover:opacity-100" />
  </div>
  </div>
  <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[0.05] pt-3">
  <button
  type="button"
  onClick={(event) => {
  event.stopPropagation();
  if (item.actionHref) router.push(item.actionHref);
  }}
  className="rounded-[13px] bg-[#08b7c9] px-4 py-2 text-xs font-black text-[#061012] transition hover:bg-[#25d5e5]" > {item.primaryAction || "Open workflow"}
  </button>
  {item.secondaryHref ? (
  <button
  type="button"
  onClick={(event) => {
  event.stopPropagation();
  router.push(item.secondaryHref);
  }}
  className="rounded-[13px] bg-[var(--tp-control-surface)] px-4 py-2 text-xs font-black text-[#d7dee5] ring-1 ring-white/[0.06] transition hover:bg-white/[0.06]" > {item.secondaryAction || "View module"}
  </button>
  ) : null}
  </div>
  </div>
  );
}

function WorkQueue({
  definition,
  items,
  render,
}: {
  definition: QueueDefinition;
  items: WorkbenchItem[];
  render: (item: WorkbenchItem) => any;
}) {
  const router = useRouter();
  const Icon = definition.icon;
  return (
  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="mb-5 flex items-start justify-between gap-4 border-b border-white/[0.05] pb-4">
  <div className="flex items-start gap-3">
  <div className="rounded-[16px] bg-[var(--tp-control-surface)] p-3 text-[#12d7e6] ring-1 ring-white/[0.05]">
  <Icon className="h-5 w-5" />
  </div>
  <div>
  <h2 className="text-base font-black text-white">
  {definition.title}
  </h2>
  <p className="mt-1 max-w-2xl text-sm leading-6 text-[#9ca3af]">
  {definition.description}
  </p>
  </div>
  </div>
  <button
  type="button"
  onClick={() => router.push(definition.route)}
  className="flex items-center gap-2 rounded-full bg-[var(--tp-control-surface)] px-3 py-1 text-xs font-black text-[#12d7e6] ring-1 ring-white/[0.06] transition hover:bg-[#0d919c]/20" > {items.length}
  <ArrowRight className="h-3.5 w-3.5" />
  </button>
  </div>

  {items.length ? (
  <div className="space-y-3">
  {items.map((item, index) => (
  <div key={item.id || index}>{render(item)}</div>
  ))}
  </div>
  ) : (
  <div className="rounded-[20px] border border-dashed border-white/[0.08] bg-[var(--tp-card-row)] p-5 text-sm font-semibold text-[#9ca3af]">
  {definition.empty}
  </div>
  )}
  </section>
  );
}

export default function OfficerWorkbenchPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [data, setData] = useState<WorkbenchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeQueue, setActiveQueue] = useState<QueueKey | "all">("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
  const token = getToken();
  const auth = getAuthUser();

  if (!token || !auth) {
  router.replace("/");
  return;
  }

  const normalized = normalizeRole(auth.role);
  if (!officerRoles.has(normalized)) {
  router.replace("/dashboard");
  return;
  }

  setUser({ ...auth, role: normalized });
  }, [router]);

  async function load() {
  setLoading(true);
  setError(null);

  try {
  const response = await apiFetch<WorkbenchResponse>("/officer-workbench");
  setData(response || {});
  } catch (err: any) {
  setError(err?.message || "Failed to load officer workbench.");
  } finally {
  setLoading(false);
  }
  }

  useEffect(() => {
  if (!user) return;
  load();
  }, [user]);

  const stats = data?.stats || {};
  const queues = data?.workQueues || {};
  const role = normalizeRole(user?.role);
  const scopeLabel = data?.scope?.label || "Loading assigned scope...";
  const isAssigned = Boolean(
  data?.scope?.isAssigned || data?.scope?.isNationalScope,
  );
  const scopeLevel = String(
  data?.scope?.scope?.scopeLevel ||
  (data?.scope?.isNationalScope ? "NATIONAL" : "UNASSIGNED"),
  );
  const lastUpdated = useMemo(() => new Date().toLocaleTimeString(), [data]);

  const queueCounts = useMemo(() => {
  return queueDefinitions.reduce(
  (acc, definition) => ({
  ...acc,
  [definition.key]: (queues[definition.key] || []).length,
  }),
  {} as Record<QueueKey, number>,
  );
  }, [queues]);

  const filteredQueues = useMemo(() => {
  const term = search.trim().toLowerCase();
  const result: Partial<Record<QueueKey, WorkbenchItem[]>> = {};
  for (const definition of queueDefinitions) {
  const source = queues[definition.key] || [];
  result[definition.key] = term
  ? source.filter((item) => readItemText(item).includes(term))
  : source;
  }
  return result;
  }, [queues, search]);

  const visibleDefinitions = queueDefinitions.filter(
  (definition) => activeQueue === "all" || activeQueue === definition.key,
  );
  const totalWorkflowItems = queueDefinitions.reduce(
  (sum, definition) => sum + (queues[definition.key] || []).length,
  0,
  );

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
  activePath="/officer-workbench"
  title="Officer Workbench"
  subtitle="Home > Officer operations - Dynamic workflow queues mapped by scope, task type and next action"
  actions={
  <div className="flex flex-wrap items-center gap-3">
  <span className="hidden rounded-[15px] bg-[var(--tp-control-surface)] px-4 py-3 text-xs font-black uppercase tracking-[0.12em] text-[#9fb8c9] ring-1 ring-white/[0.06] md:inline-flex">
  Updated {lastUpdated}
  </span>
  <button
  type="button"
  onClick={load}
  disabled={loading}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:opacity-60" > {loading ? (
  <Loader2 className="h-4 w-4 animate-spin" />
  ) : (
  <RefreshCw className="h-4 w-4" />
  )}
  Refresh Queue
  </button>
  </div>
  } > <div className="space-y-6">
  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
  <div className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start gap-3">
  <div className="rounded-[16px] bg-[#0d919c]/10 p-3 text-[#12d7e6] ring-1 ring-[#12d7e6]/20">
  <MapPinned className="h-5 w-5" />
  </div>
  <div className="min-w-0">
  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#9fb8c9]">
  Assigned Jurisdiction
  </p>
  <h2 className="mt-2 text-lg font-black text-white">
  {scopeLabel}
  </h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Role:{" "}
  <span className="font-black text-[#12d7e6]">{role}</span> - Scope level:{" "}
  <span className="font-black text-white">{scopeLevel}</span>
  </p>
  </div>
  </div>
  </div>

  <div className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start gap-3">
  <div
  className={`rounded-[16px] p-3 ring-1 ${isAssigned ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20" : "bg-amber-500/10 text-amber-300 ring-amber-500/20"}`} > {isAssigned ? (
  <CheckCircle2 className="h-5 w-5" />
  ) : (
  <AlertTriangle className="h-5 w-5" />
  )}
  </div>
  <div>
  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#9fb8c9]">
  Scope Status
  </p>
  <p className="mt-2 text-sm font-semibold leading-6 text-[#d7dee5]">
  {isAssigned
  ? "Officer scope is active. Work queues are filtered by jurisdiction and mapped to clickable operational workflows."
  : data?.message ||
  "Officer has no assigned jurisdiction yet. Super Admin should assign scope first."}
  </p>
  </div>
  </div>
  </div>
  </div>
  </section>

  {error ? (
  <div className="rounded-[22px] bg-red-500/10 p-5 text-sm font-bold text-red-200 ring-1 ring-red-500/20">
  {error}
  </div>
  ) : null}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
  <StatCard
  title="Total Properties"
  value={toNumber(stats.totalProperties)}
  subtitle="Within officer scope"
  icon={Building2}
  route="/properties"
  />
  <StatCard
  title="Pending Approval"
  value={toNumber(stats.pendingProperties)}
  subtitle="Need registry action"
  icon={FileWarning}
  route="/properties"
  />
  <StatCard
  title="Available Units"
  value={toNumber(stats.availableUnits)}
  subtitle="Approved available units"
  icon={Home}
  route="/available-houses"
  />
  <StatCard
  title="Pending Requests"
  value={toNumber(stats.pendingRentalRequests)}
  subtitle="Tenant requests in scope"
  icon={UserCheck}
  route="/rental-requests"
  />
  <StatCard
  title="Open Alerts"
  value={toNumber(stats.openComplianceAlerts)}
  subtitle="Compliance follow-up"
  icon={AlertTriangle}
  route="/compliance-alerts"
  />
  <StatCard
  title="Pending Inspections"
  value={toNumber(stats.pendingInspections)}
  subtitle="Field / inspection queue"
  icon={ClipboardCheck}
  route="/inspections"
  />
  <StatCard
  title="Approved Properties"
  value={toNumber(stats.approvedProperties)}
  subtitle="Verified registry assets"
  icon={ShieldCheck}
  route="/properties"
  />
  <StatCard
  title="Scope Level"
  value={isAssigned ? scopeLevel : "0"}
  subtitle="Operational jurisdiction"
  icon={MapPinned}
  route="/officers"
  />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 border-b border-white/[0.05] pb-5 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <div className="flex items-center gap-3">
  <div className="rounded-[16px] bg-[#0d919c]/10 p-3 text-[#12d7e6] ring-1 ring-[#12d7e6]/10">
  <ListChecks className="h-5 w-5" />
  </div>
  <div>
  <h2 className="text-lg font-black text-white">
  Dynamic Workflow Center
  </h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  {totalWorkflowItems.toLocaleString()} active workflow
  item(s). Click any row to open the mapped module and
  continue the action.
  </p>
  </div>
  </div>
  </div>
  <div className="flex flex-col gap-3 md:flex-row md:items-center">
  <div className="relative w-full md:w-[320px]">
  <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7d8790]" />
  <input
  value={search}
  onChange={(event) => setSearch(event.target.value)}
  placeholder="Search workflow, property, tenant, alert..."
  className="h-12 w-full rounded-[16px] bg-[var(--tp-control-surface)] pl-11 pr-4 text-sm font-semibold text-white outline-none ring-1 ring-white/[0.06] transition placeholder:text-[#6b7580] focus:ring-[#12d7e6]/40"
  />
  </div>
  </div>
  </div>

  <div className="mt-5 flex flex-wrap gap-2">
  <button
  type="button"
  onClick={() => setActiveQueue("all")}
  className={`rounded-full px-4 py-2 text-xs font-black uppercase tracking-[0.1em] ring-1 transition ${
  activeQueue === "all"
  ? "bg-[#08b7c9] text-[#061012] ring-[#08b7c9]"
  : "bg-[var(--tp-control-surface)] text-[#9fb8c9] ring-white/[0.06] hover:text-white"
  }`} > All - {totalWorkflowItems}
  </button>
  {queueDefinitions.map((definition) => {
  const active = activeQueue === definition.key;
  return (
  <button
  key={definition.key}
  type="button"
  onClick={() => setActiveQueue(definition.key)}
  className={`rounded-full px-4 py-2 text-xs font-black uppercase tracking-[0.1em] ring-1 transition ${
  active
  ? "bg-[#08b7c9] text-[#061012] ring-[#08b7c9]"
  : "bg-[var(--tp-control-surface)] text-[#9fb8c9] ring-white/[0.06] hover:text-white"
  }`} > {definition.shortTitle} - {queueCounts[definition.key] || 0}
  </button>
  );
  })}
  </div>
  </section>

  {loading ? (
  <div className="rounded-[26px] bg-[var(--tp-card-surface)] p-10 text-center text-sm font-bold text-[#9ca3af] ring-1 ring-white/[0.05]">
  Loading officer jurisdiction queue...
  </div>
  ) : (
  <section className="grid gap-5 xl:grid-cols-2">
  {visibleDefinitions.map((definition) => (
  <WorkQueue
  key={definition.key}
  definition={definition}
  items={filteredQueues[definition.key] || []}
  render={(item) => {
  if (definition.key === "pendingProperties") {
  return (
  <QueueRow
  item={item}
  title={item.propertyName || item.name || "Property"}
  subtitle={compactText(
  item.location,
  item.council,
  item.ward,
  item.road,
  )}
  meta={`Landlord: ${item.landlordName || "-"} - Units: ${toNumber(item.units).toLocaleString()}`}
  status={
  item.verificationStatus || item.status || "PENDING"
  }
  />
  );
  }

  if (definition.key === "pendingRentalRequests") {
  return (
  <QueueRow
  item={item}
  title={
  item.tenantName || item.fullName || "Tenant request"
  }
  subtitle={compactText(
  item.propertyName,
  item.unitNumber ? `Unit ${item.unitNumber}` : null,
  )}
  meta={`Requested: ${formatDate(item.requestedAt || item.createdAt)}${item.clearanceStatus ? ` - Clearance: ${item.clearanceStatus}` : ""}`}
  status={item.status || "PENDING"}
  />
  );
  }

  if (definition.key === "complianceAlerts") {
  return (
  <QueueRow
  item={item}
  title={
  item.title || item.alertCode || "Compliance alert"
  }
  subtitle={compactText(
  item.propertyName,
  item.tenantName,
  item.location,
  )}
  meta={`Created: ${formatDate(item.createdAt)}`}
  status={item.severity || item.status || "OPEN"}
  />
  );
  }

  return (
  <QueueRow
  item={item}
  title={item.inspectionCode || item.title || "Inspection"}
  subtitle={
  item.propertyName ||
  item.location ||
  "Property inspection"
  }
  meta={`Scheduled: ${formatDate(item.scheduledDate || item.createdAt)}`}
  status={item.status || "PENDING"}
  />
  );
  }}
  />
  ))}
  </section>
  )}
  </div>
  </TpomsAppShell>
  );
}
