"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock3,
  Copy,
  Database,
  Download,
  Eye,
  Filter,
  GitBranch,
  History,
  Layers3,
  ListChecks,
  MapPinned,
  MonitorSmartphone,
  Navigation,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldAlert,
  Wifi,
  UserRound,
  X,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getClientAuditContext, requestGpsAuditLocation } from "@/lib/audit-context";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";
import { formatDateTime } from "@/components/ui/tpoms-command-kit";

type AuditStats = {
  total?: number;
  today?: number;
  users?: number;
  entityTypes?: number;
};

type EntityTypeRow = {
  entityType: string;
  count: number;
};

type AuditLog = {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  description?: string | null;
  ipAddress?: string | null;
  metadata?: any;
  createdAt: string;
  performedBy?: {
  id?: string;
  fullName?: string;
  email?: string;
  role?: string | { name?: string } | null;
  } | null;
};


type AuditMetadata = {
  ip?: {
  address?: string | null;
  forwardedFor?: string | null;
  realIp?: string | null;
  cloudflareIp?: string | null;
  source?: string | null;
  } | null;
  device?: {
  type?: string | null;
  browser?: string | null;
  os?: string | null;
  userAgent?: string | null;
  } | null;
  client?: {
  timezone?: string | null;
  language?: string | null;
  screen?: string | null;
  viewport?: string | null;
  platform?: string | null;
  mobile?: string | boolean | null;
  hardwareConcurrency?: string | number | null;
  deviceMemory?: string | number | null;
  capturedAt?: string | null;
  } | null;
  location?: {
  source?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  accuracy?: number | string | null;
  altitude?: number | string | null;
  heading?: number | string | null;
  speed?: number | string | null;
  capturedAt?: string | null;
  } | null;
  security?: {
  capturedAt?: string | null;
  hasGps?: boolean | null;
  hasForwardedIp?: boolean | null;
  } | null;
};

type ViewMode = "table" | "timeline" | "actors" | "entities" | "risk";

const pageSize = 10;

const ADMIN_CONTEXT_TOOL_ROLES = new Set([
  "SUPER_ADMIN",
  "NATIONAL_ADMIN",
  "AUDITOR",
]);

const viewModes: Array<{ id: ViewMode; label: string; icon: ReactNode }> = [
  { id: "table", label: "Table View", icon: <ListChecks size={16} /> },
  { id: "timeline", label: "Timeline", icon: <History size={16} /> },
  { id: "actors", label: "Actors", icon: <UserRound size={16} /> },
  { id: "entities", label: "Entities", icon: <Layers3 size={16} /> },
  { id: "risk", label: "Risk View", icon: <ShieldAlert size={16} /> },
];

export default function AuditLogsPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [stats, setStats] = useState<AuditStats>({});
  const [entityTypes, setEntityTypes] = useState<EntityTypeRow[]>([]);

  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [search, setSearch] = useState("");
  const [entityType, setEntityType] = useState("ALL");
  const [action, setAction] = useState("ALL");
  const [actor, setActor] = useState("ALL");
  const [risk, setRisk] = useState("ALL");
  const [datePreset, setDatePreset] = useState("ALL");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
  setPage(1);
  }, [search, entityType, action, actor, risk, datePreset, viewMode]);

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const params = new URLSearchParams();
  if (search.trim()) params.set("search", search.trim());
  if (entityType !== "ALL") params.set("entityType", entityType);
  if (action !== "ALL") params.set("action", action);

  const [listPayload, statPayload, entityPayload] = await Promise.all([
  apiFetch<AuditLog[]>(`/audit-logs${params.toString() ? `?${params.toString()}` : ""}`),
  apiFetch<AuditStats>("/audit-logs/stats").catch(() => ({})),
  apiFetch<EntityTypeRow[]>("/audit-logs/entity-types").catch(() => []),
  ]);

  const items = Array.isArray(listPayload) ? listPayload : [];
  setLogs(items);
  setStats(statPayload || {});
  setEntityTypes(Array.isArray(entityPayload) ? entityPayload : []);
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load audit logs.",
  });
  setLogs([]);
  setStats({});
  setEntityTypes([]);
  } finally {
  setLoading(false);
  }
  }

  const actionOptions = useMemo(() => {
  const unique = new Set(logs.map((log) => normalizeText(log.action)).filter(Boolean));
  return Array.from(unique).sort();
  }, [logs]);

  const actorOptions = useMemo(() => {
  const unique = new Set(
  logs.map((log) => log.performedBy?.fullName || log.performedBy?.email || "System").filter(Boolean),
  );
  return Array.from(unique).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
  const q = search.trim().toLowerCase();

  return logs.filter((log) => {
  const entityMatch = entityType === "ALL" || normalizeText(log.entityType) === entityType;
  const actionMatch = action === "ALL" || normalizeText(log.action) === action;
  const actorName = log.performedBy?.fullName || log.performedBy?.email || "System";
  const actorMatch = actor === "ALL" || actorName === actor;
  const riskMatch = risk === "ALL" || riskLevel(log) === risk;
  const dateMatch = matchesDatePreset(log.createdAt, datePreset);

  if (!q) return entityMatch && actionMatch && actorMatch && riskMatch && dateMatch;

  const haystack = [
  log.action,
  log.entityType,
  log.entityId,
  log.description,
  log.ipAddress,
  actorName,
  log.performedBy?.email,
  roleOf(log),
  riskLevel(log),
  categoryOf(log.action),
  ]
  .filter(Boolean)
  .join(" ")
  .toLowerCase();

  return entityMatch && actionMatch && actorMatch && riskMatch && dateMatch && haystack.includes(q);
  });
  }, [logs, search, entityType, action, actor, risk, datePreset]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedLogs = filteredLogs.slice((safePage - 1) * pageSize, safePage * pageSize);

  const canUseAdminContextTools = Boolean(
  user?.role && ADMIN_CONTEXT_TOOL_ROLES.has(String(user.role).toUpperCase()),
  );

  const summary = useMemo(() => {
  const todayCount = filteredLogs.filter((log) => isToday(log.createdAt)).length;
  const actorCount = new Set(
  filteredLogs.map((log) => log.performedBy?.email || log.performedBy?.fullName || "System"),
  ).size;
  const entityCount = new Set(filteredLogs.map((log) => normalizeText(log.entityType))).size;
  const highRisk = filteredLogs.filter((log) => ["HIGH", "CRITICAL"].includes(riskLevel(log))).length;
  const mostActiveActor = rankBy(filteredLogs, (log) => log.performedBy?.fullName || log.performedBy?.email || "System")[0];
  const mostChangedEntity = rankBy(filteredLogs, (log) => formatAction(log.entityType))[0];

  return {
  total: Number(stats.total ?? logs.length),
  visible: filteredLogs.length,
  today: Number(stats.today ?? todayCount),
  users: Number(stats.users ?? actorCount),
  entityTypes: Number(stats.entityTypes ?? entityCount),
  highRisk,
  mostActiveActor,
  mostChangedEntity,
  };
  }, [filteredLogs, logs.length, stats]);
  const groupedByDay = useMemo(() => groupByDay(filteredLogs), [filteredLogs]);
  const actorRanks = useMemo(
  () => rankBy(filteredLogs, (log) => log.performedBy?.fullName || log.performedBy?.email || "System"),
  [filteredLogs],
  );
  const entityRanks = useMemo(() => rankBy(filteredLogs, (log) => formatAction(log.entityType)), [filteredLogs]);
  const riskItems = useMemo(
  () => filteredLogs.filter((log) => ["HIGH", "CRITICAL"].includes(riskLevel(log))),
  [filteredLogs],
  );

  function openDetails(log: AuditLog) {
  setSelectedLog(log);
  setDetailsOpen(true);
  }

  function exportVisibleCsv() {
  const rows = filteredLogs.map((log) => ({
  Date: formatDateTime(log.createdAt),
  Category: categoryOf(log.action),
  Risk: riskLevel(log),
  Action: formatAction(log.action),
  Entity: formatAction(log.entityType),
  EntityID: log.entityId || "-",
  Actor: log.performedBy?.fullName || "System",
  Email: log.performedBy?.email || "-",
  Role: formatAction(roleOf(log)),
  IP: log.ipAddress || "-",
  Description: log.description || "-",
  }));

  const header = Object.keys(rows[0] || {
  Date: "",
  Category: "",
  Risk: "",
  Action: "",
  Entity: "",
  EntityID: "",
  Actor: "",
  Email: "",
  Role: "",
  IP: "",
  Description: "",
  });

  const csv = [
  header.join(","),
  ...rows.map((row) =>
  header.map((key) => csvCell((row as Record<string, string>)[key])).join(","),
  ),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `tpoms-audit-intelligence-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();

  window.URL.revokeObjectURL(url);
  }


  async function captureDeviceContext() {
  setLoading(true);
  setNotice(null);

  try {
  await apiFetch<AuditLog>("/audit-logs/context", {
  method: "POST",
  body: JSON.stringify({
  action: "AUDIT_DEVICE_CONTEXT_CAPTURED",
  entityType: "AuditLog",
  description: "Officer captured IP and device context from Audit Intelligence Center.",
  client: getClientAuditContext(),
  }),
  });

  setNotice({ type: "success", text: "IP and device context captured successfully." });
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to capture device context.",
  });
  } finally {
  setLoading(false);
  }
  }

  async function captureGpsContext() {
  setLoading(true);
  setNotice(null);

  try {
  const location = await requestGpsAuditLocation();

  await apiFetch<AuditLog>("/audit-logs/context", {
  method: "POST",
  body: JSON.stringify({
  action: "AUDIT_GPS_CONTEXT_CAPTURED",
  entityType: "AuditLog",
  description: "Officer captured GPS location context from Audit Intelligence Center.",
  client: getClientAuditContext(),
  location,
  }),
  });

  setNotice({ type: "success", text: "GPS location context captured successfully." });
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text:
  error instanceof Error
  ? error.message
  : "Failed to capture GPS location. Browser permission may be required.",
  });
  } finally {
  setLoading(false);
  }
  }

  if (!user) {
  return (
  <main className="flex min-h-screen items-center justify-center bg-[var(--tp-shell-bg)] text-[var(--tp-text-normal)]">
  Loading...
  </main>
  );
  }

  return (
  <TpomsAppShell
  user={user}
  activePath="/audit-logs"
  title="Audit Intelligence Center"
  subtitle="Production audit trail for user actions, entity history, compliance decisions and system accountability."
  actions={
  <div className="flex flex-wrap items-center gap-3">
  {canUseAdminContextTools && (
  <>
  <button
  type="button"
  onClick={captureDeviceContext}
  disabled={loading}
  title="Admin/security context test. Production user actions are captured automatically."
  className="flex h-11 items-center gap-2 rounded-[15px] border border-[var(--tp-export-border)] bg-[var(--tp-export-surface)] px-5 text-sm font-black text-[var(--tp-export-text)] transition hover:bg-[var(--tp-export-hover)] disabled:bg-[var(--tp-disabled-surface)] disabled:text-[var(--tp-disabled-text)] disabled:opacity-80" > <MonitorSmartphone size={16} />
  Device Check
  </button>

  <button
  type="button"
  onClick={captureGpsContext}
  disabled={loading}
  title="Admin/security GPS check-in. Field GPS should be captured from inspection/enforcement workflows."
  className="flex h-11 items-center gap-2 rounded-[15px] border border-[var(--tp-export-border)] bg-[var(--tp-export-surface)] px-5 text-sm font-black text-[var(--tp-export-text)] transition hover:bg-[var(--tp-export-hover)] disabled:bg-[var(--tp-disabled-surface)] disabled:text-[var(--tp-disabled-text)] disabled:opacity-80" > <MapPinned size={16} />
  GPS Check-in
  </button>
  </>
  )}

  <button
  type="button"
  onClick={exportVisibleCsv}
  disabled={!filteredLogs.length}
  className="flex h-11 items-center gap-2 rounded-[15px] border border-[var(--tp-export-border)] bg-[var(--tp-export-surface)] px-5 text-sm font-black text-[var(--tp-export-text)] transition hover:bg-[var(--tp-export-hover)] disabled:bg-[var(--tp-disabled-surface)] disabled:text-[var(--tp-disabled-text)] disabled:opacity-80" > <Download size={16} />
  Export CSV
  </button>

  <button
  type="button"
  onClick={load}
  disabled={loading}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3] disabled:opacity-60" > <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
  Refresh
  </button>
  </div>
  } > <div className="space-y-6">
  {notice && <Notice notice={notice} />}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
  <Metric title="Total Logs" value={summary.total} helper={`${summary.visible.toLocaleString()} visible`} icon={<Activity size={20} />} />
  <Metric title="Today" value={summary.today} helper="new events" icon={<Clock3 size={20} />} />
  <Metric title="Actors" value={summary.users} helper={summary.mostActiveActor?.label || "tracked users"} icon={<UserRound size={20} />} />
  <Metric title="Entities" value={summary.entityTypes} helper={summary.mostChangedEntity?.label || "covered modules"} icon={<Database size={20} />} />
  <Metric title="High Risk" value={summary.highRisk} helper="requires attention" icon={<ShieldAlert size={20} />} />
  </section>

  <section className="rounded-[28px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">Audit Views & Filters</h2>
  <p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
  Switch between table, timeline, actor, entity and risk views without losing traceability context.
  </p>
  {canUseAdminContextTools && (
  <p className="mt-2 text-xs font-bold text-[#9ca3af]">
  Admin context tools are visible only to SUPER_ADMIN, NATIONAL_ADMIN and AUDITOR. User actions should be captured automatically in production workflows.
  </p>
  )}
  </div>
  
  <div className="flex flex-wrap gap-2">
  {viewModes.map((view) => (
  <button
  key={view.id}
  type="button"
  onClick={() => setViewMode(view.id)}
  className={`inline-flex items-center gap-2 rounded-[14px] px-4 py-2 text-xs font-black transition ${
  viewMode === view.id
  ? "bg-[#0d919c] text-white"
  : "bg-[var(--tp-control-surface)] text-[#12d7e6] ring-1 ring-white/[0.05] hover:bg-[var(--tp-control-hover)]"
  }`} > {view.icon}
  {view.label}
  </button>
  ))}
  </div>
  </div>

  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-6">
  <div className="xl:col-span-2">
  <SearchInput value={search} onChange={setSearch} placeholder="Search action, user, entity, IP..." />
  </div>

  <Select value={entityType} onChange={setEntityType}>
  <option value="ALL">All entities</option>
  {entityTypes.map((item) => (
  <option key={item.entityType} value={normalizeText(item.entityType)}>
  {formatAction(item.entityType)} ({item.count})
  </option>
  ))}
  </Select>

  <Select value={action} onChange={setAction}>
  <option value="ALL">All actions</option>
  {actionOptions.map((item) => (
  <option key={item} value={item}>
  {formatAction(item)}
  </option>
  ))}
  </Select>

  <Select value={actor} onChange={setActor}>
  <option value="ALL">All actors</option>
  {actorOptions.map((item) => (
  <option key={item} value={item}>
  {item}
  </option>
  ))}
  </Select>

  <Select value={risk} onChange={setRisk}>
  <option value="ALL">All risk</option>
  <option value="LOW">Low risk</option>
  <option value="MEDIUM">Medium risk</option>
  <option value="HIGH">High risk</option>
  <option value="CRITICAL">Critical risk</option>
  </Select>

  <Select value={datePreset} onChange={setDatePreset}>
  <option value="ALL">All dates</option>
  <option value="TODAY">Today</option>
  <option value="7D">Last 7 days</option>
  <option value="30D">Last 30 days</option>
  </Select>
  </div>
  </section>

  {viewMode === "table" && (
  <AuditTable
  logs={pagedLogs}
  total={filteredLogs.length}
  page={safePage}
  totalPages={totalPages}
  loading={loading}
  onPage={setPage}
  onDetails={openDetails}
  />
  )}

  {viewMode === "timeline" && (
  <TimelineView groups={groupedByDay} onDetails={openDetails} />
  )}

  {viewMode === "actors" && (
  <RankView
  title="Actor Activity"
  subtitle="Most active users and officers across the visible audit trail."
  icon={<UserRound size={18} />}
  items={actorRanks}
  total={filteredLogs.length}
  />
  )}

  {viewMode === "entities" && (
  <RankView
  title="Entity Activity"
  subtitle="Most changed modules and entity types in the visible audit trail."
  icon={<Database size={18} />}
  items={entityRanks}
  total={filteredLogs.length}
  />
  )}

  {viewMode === "risk" && (
  <RiskView logs={riskItems} onDetails={openDetails} />
  )}

  <section className="grid gap-5 xl:grid-cols-[1fr_0.8fr]">
  <div className="rounded-[28px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <h2 className="text-lg font-black text-white">Entity Breakdown</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">Audit volume by system entity and operational module.</p>

  <div className="mt-5 grid gap-3 md:grid-cols-2">
  {entityTypes.slice(0, 10).map((item) => (
  <EntityBar key={item.entityType} item={item} max={Math.max(...entityTypes.map((row) => row.count), 1)} />
  ))}

  {!entityTypes.length && (
  <EmptyState text="No entity audit data yet." />
  )}
  </div>
  </div>

  <div className="rounded-[28px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start justify-between gap-4">
  <div>
  <h2 className="text-lg font-black text-white">Selected Trace</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">Quick context for the selected audit event.</p>
  </div>
  {selectedLog && (
  <button
  type="button"
  onClick={() => {
  setSelectedLog(null);
  setDetailsOpen(false);
  }}
  className="rounded-xl bg-[var(--tp-control-surface)] p-2 text-[#12d7e6]" > <X size={16} />
  </button>
  )}
  </div>

  {!selectedLog ? (
  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5 text-sm font-bold text-[#9ca3af] ring-1 ring-white/[0.05]">
  No audit record selected.
  </div>
  ) : (
  <div className="mt-5 space-y-4">
  <div className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start justify-between gap-3">
  <div>
  <h3 className="text-base font-black text-white">{formatAction(selectedLog.action)}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">{selectedLog.description || "No description provided."}</p>
  </div>
  <RiskBadge risk={riskLevel(selectedLog)} />
  </div>
  </div>

  <InfoGrid
  items={[
  ["Category", categoryOf(selectedLog.action)],
  ["Entity Type", formatAction(selectedLog.entityType)],
  ["Actor", selectedLog.performedBy?.fullName || "System"],
  ["Role", formatAction(roleOf(selectedLog))],
  ["IP Address", contextIp(selectedLog)],
  ["Device", deviceLabel(selectedLog)],
  ["Location", locationLabel(selectedLog)],
  ["Created", formatDateTime(selectedLog.createdAt)],
  ]}
  />

  <button
  type="button"
  onClick={() => setDetailsOpen(true)}
  className="w-full rounded-2xl bg-[#0d919c] px-5 py-3 text-sm font-black text-white transition hover:bg-[#0aa6b3]" > Open Full Trace
  </button>
  </div>
  )}
  </div>
  </section>

  {detailsOpen && selectedLog && (
  <AuditDetailsModal log={selectedLog} onClose={() => setDetailsOpen(false)} />
  )}
  </div>
  </TpomsAppShell>
  );
}

function AuditTable({
  logs,
  total,
  page,
  totalPages,
  loading,
  onPage,
  onDetails,
}: {
  logs: AuditLog[];
  total: number;
  page: number;
  totalPages: number;
  loading: boolean;
  onPage: (page: number) => void;
  onDetails: (log: AuditLog) => void;
}) {
  return (
  <section className="rounded-[28px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">System Audit Trail</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">Production-grade searchable audit table.</p>
  </div>
  <div className="inline-flex items-center gap-2 rounded-full bg-[#0d919c]/10 px-3 py-2 text-xs font-black text-[#12d7e6]">
  <Filter size={14} />
  {total.toLocaleString()} visible records
  </div>
  </div>

  <div className="mt-5 overflow-hidden rounded-[22px] ring-1 ring-white/[0.05]">
  <div className="overflow-x-auto">
  <table className="w-full min-w-[1380px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-xs uppercase tracking-[0.08em] text-[#9fb8c9]">
  <tr>
  <th className="px-4 py-4">Activity</th>
  <th className="px-4 py-4">Category</th>
  <th className="px-4 py-4">Entity</th>
  <th className="px-4 py-4">Performed By</th>
  <th className="px-4 py-4">Role</th>
  <th className="px-4 py-4">Risk</th>
  <th className="px-4 py-4">IP</th>
  <th className="px-4 py-4">Device</th>
  <th className="px-4 py-4">Location</th>
  <th className="px-4 py-4">Time</th>
  <th className="px-4 py-4 text-right">Action</th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] bg-[var(--tp-card-surface)] text-[#d7dddb]">
  {logs.map((log) => (
  <tr key={log.id} className="transition hover:bg-white/[0.025]">
  <td className="px-4 py-4">
  <div className="font-black text-white">{formatAction(log.action)}</div>
  <div className="mt-1 max-w-[320px] truncate text-xs text-[#9ca3af]">
  {log.description || "No description provided."}
  </div>
  </td>
  <td className="px-4 py-4">
  <CategoryBadge category={categoryOf(log.action)} />
  </td>
  <td className="px-4 py-4">
  <div className="font-black text-white">{formatAction(log.entityType)}</div>
  <div className="mt-1 max-w-[180px] truncate text-xs text-[#9ca3af]">{log.entityId || "-"}</div>
  </td>
  <td className="px-4 py-4">
  <div className="font-black text-white">{log.performedBy?.fullName || "System"}</div>
  <div className="mt-1 text-xs text-[#9ca3af]">{log.performedBy?.email || "-"}</div>
  </td>
  <td className="px-4 py-4">{formatAction(roleOf(log))}</td>
  <td className="px-4 py-4"><RiskBadge risk={riskLevel(log)} /></td>
  <td className="px-4 py-4 font-bold">{contextIp(log)}</td>
  <td className="px-4 py-4">{deviceLabel(log)}</td>
  <td className="px-4 py-4">{locationLabel(log)}</td>
  <td className="px-4 py-4">{formatDateTime(log.createdAt)}</td>
  <td className="px-4 py-4 text-right">
  <div className="flex justify-end gap-2">
  <button
  type="button"
  onClick={() => onDetails(log)}
  className="inline-flex items-center gap-2 rounded-xl bg-[var(--tp-control-surface)] px-3 py-2 text-xs font-black text-[#12d7e6] ring-1 ring-white/[0.05] transition hover:bg-[var(--tp-control-hover)]" > <Eye size={14} />
  Details
  </button>
  <button
  type="button"
  onClick={() => copyAuditTrace(log)}
  className="inline-flex items-center gap-2 rounded-xl bg-[var(--tp-control-surface)] px-3 py-2 text-xs font-black text-[#12d7e6] ring-1 ring-white/[0.05] transition hover:bg-[var(--tp-control-hover)]" > <Copy size={14} />
  Copy
  </button>
  </div>
  </td>
  </tr>
  ))}

  {!logs.length && (
  <tr>
  <td colSpan={11} className="px-4 py-12 text-center text-[#9ca3af]">
  {loading ? "Loading audit logs..." : "No audit logs found."}
  </td>
  </tr>
  )}
  </tbody>
  </table>
  </div>

  <div className="flex flex-col gap-3 border-t border-white/[0.05] px-4 py-4 md:flex-row md:items-center md:justify-between">
  <div className="text-sm text-[#9ca3af]">
  Showing page <span className="font-black text-white">{page}</span> of{" "}
  <span className="font-black text-white">{totalPages}</span> - {" "}
  <span className="font-black text-white">{total.toLocaleString()}</span> records
  </div>
  <Pagination page={page} totalPages={totalPages} loading={loading} onPage={onPage} />
  </div>
  </div>
  </section>
  );
}

function TimelineView({ groups, onDetails }: { groups: Array<{ day: string; items: AuditLog[] }>; onDetails: (log: AuditLog) => void }) {
  return (
  <section className="rounded-[28px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <h2 className="text-lg font-black text-white">Audit Timeline</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">Chronological view of system actions and operational events.</p>

  <div className="mt-6 space-y-6">
  {groups.map((group) => (
  <div key={group.day}>
  <div className="mb-3 inline-flex rounded-full bg-[#0d919c]/10 px-3 py-1 text-xs font-black text-[#12d7e6]">
  {group.day} - {group.items.length} events
  </div>

  <div className="space-y-3 border-l border-white/[0.08] pl-5">
  {group.items.map((log) => (
  <button
  key={log.id}
  type="button"
  onClick={() => onDetails(log)}
  className="block w-full rounded-[20px] bg-[var(--tp-card-row)] p-4 text-left ring-1 ring-white/[0.05] transition hover:bg-[var(--tp-card-hover)]" > <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
  <div>
  <div className="font-black text-white">{formatAction(log.action)}</div>
  <div className="mt-1 text-sm text-[#9ca3af]">{log.description || log.entityType}</div>
  </div>
  <div className="flex flex-wrap gap-2">
  <CategoryBadge category={categoryOf(log.action)} />
  <RiskBadge risk={riskLevel(log)} />
  </div>
  </div>
  <div className="mt-3 text-xs font-bold text-[#9ca3af]">
  {formatDateTime(log.createdAt)} - {log.performedBy?.fullName || "System"} - {formatAction(log.entityType)}
  </div>
  </button>
  ))}
  </div>
  </div>
  ))}

  {!groups.length && <EmptyState text="No timeline events found." />}
  </div>
  </section>
  );
}

function RankView({
  title,
  subtitle,
  icon,
  items,
  total,
}: {
  title: string;
  subtitle: string;
  icon: ReactNode;
  items: Array<{ label: string; count: number }>;
  total: number;
}) {
  return (
  <section className="rounded-[28px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-center gap-3">
  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0d919c]/10 text-[#12d7e6]">
  {icon}
  </span>
  <div>
  <h2 className="text-lg font-black text-white">{title}</h2>
  <p className="text-sm text-[#9ca3af]">{subtitle}</p>
  </div>
  </div>

  <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
  {items.map((item) => {
  const pct = Math.max(4, Math.round((item.count / Math.max(total, 1)) * 100));
  return (
  <div key={item.label} className="rounded-[20px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="flex items-center justify-between gap-4">
  <span className="font-black text-white">{item.label}</span>
  <span className="text-sm font-black text-[#12d7e6]">{item.count}</span>
  </div>
  <div className="mt-3 h-2 rounded-full bg-[var(--tp-control-surface)]">
  <div className="h-full rounded-full bg-[#0d919c]" style={{ width: `${pct}%` }} />
  </div>
  </div>
  );
  })}

  {!items.length && <EmptyState text="No ranking data available." />}
  </div>
  </section>
  );
}

function RiskView({ logs, onDetails }: { logs: AuditLog[]; onDetails: (log: AuditLog) => void }) {
  return (
  <section className="rounded-[28px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <h2 className="text-lg font-black text-white">Risk & Compliance View</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">High-risk audit events requiring review, escalation or supervisory awareness.</p>

  <div className="mt-5 grid gap-3">
  {logs.map((log) => (
  <button
  key={log.id}
  type="button"
  onClick={() => onDetails(log)}
  className="rounded-[20px] bg-[var(--tp-card-row)] p-4 text-left ring-1 ring-white/[0.05] transition hover:bg-[var(--tp-card-hover)]" > <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
  <div>
  <div className="font-black text-white">{formatAction(log.action)}</div>
  <div className="mt-1 text-sm text-[#9ca3af]">{log.description || "Risk event without description."}</div>
  <div className="mt-2 text-xs font-bold text-[#9ca3af]">
  {log.performedBy?.fullName || "System"} - {formatAction(log.entityType)} - {formatDateTime(log.createdAt)}
  </div>
  </div>
  <RiskBadge risk={riskLevel(log)} />
  </div>
  </button>
  ))}

  {!logs.length && <EmptyState text="No high-risk audit records in current filters." />}
  </div>
  </section>
  );
}

function AuditDetailsModal({ log, onClose }: { log: AuditLog; onClose: () => void }) {
  return (
  <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
  <div className="w-full max-w-4xl overflow-hidden rounded-[30px] bg-[var(--tp-card-surface)] shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] p-6">
  <div>
  <div className="inline-flex items-center rounded-full bg-[#0d919c]/10 px-3 py-1 text-xs font-black uppercase tracking-[0.14em] text-[#12d7e6]">
  Production Audit Trace
  </div>
  <h3 className="mt-3 text-2xl font-black text-white">{formatAction(log.action)}</h3>
  <p className="mt-1 max-w-2xl text-sm leading-6 text-[#9ca3af]">
  {log.description || "No description provided for this audit record."}
  </p>
  </div>

  <button
  type="button"
  onClick={onClose}
  className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-[#12d7e6] transition hover:bg-[var(--tp-control-hover)]"
  aria-label="Close audit details" > <X size={18} />
  </button>
  </div>

  <div className="grid gap-4 p-6 md:grid-cols-2">
  <InfoCard label="Category" value={categoryOf(log.action)} />
  <InfoCard label="Risk Level" value={<RiskBadge risk={riskLevel(log)} />} />
  <InfoCard label="Entity Type" value={formatAction(log.entityType)} />
  <InfoCard label="Entity ID" value={log.entityId || "-"} />
  <InfoCard label="Performed By" value={log.performedBy?.fullName || "System"} />
  <InfoCard label="Email" value={log.performedBy?.email || "-"} />
  <InfoCard label="Role" value={formatAction(roleOf(log))} />
  <InfoCard label="IP Address" value={contextIp(log)} />
  <InfoCard label="Device" value={deviceLabel(log)} />
  <InfoCard label="Browser / OS" value={browserOsLabel(log)} />
  <InfoCard label="Location" value={locationLabel(log)} />
  <InfoCard label="Client Timezone" value={metadataOf(log).client?.timezone || "-"} />
  <InfoCard label="Screen / Viewport" value={screenLabel(log)} />
  <InfoCard label="Created At" value={formatDateTime(log.createdAt)} />
  <InfoCard label="Record ID" value={log.id || "-"} />
  </div>

  <div className="border-t border-white/[0.06] bg-[var(--tp-card-row)] px-6 py-4">
  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-end">
  <button
  type="button"
  onClick={() => copyAuditTrace(log)}
  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--tp-control-surface)] px-5 py-3 text-sm font-black text-[#12d7e6] ring-1 ring-white/[0.05] transition hover:bg-[var(--tp-control-hover)]" > <Copy size={16} />
  Copy Trace
  </button>
  <button
  type="button"
  onClick={onClose}
  className="rounded-2xl bg-[#0d919c] px-5 py-3 text-sm font-black text-white transition hover:bg-[#0aa6b3]" > Close
  </button>
  </div>
  </div>
  </div>
  </div>
  );
}

function Metric({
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
  <div className="rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-center justify-between text-[#12d7e6]">
  <span className="text-xs font-black uppercase tracking-[0.12em] text-[#9fb8c9]">{title}</span>
  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0d919c]/10">
  {icon}
  </span>
  </div>
  <div className="mt-4 text-2xl font-black text-white">
  {typeof value === "number" ? value.toLocaleString() : value}
  </div>
  <div className="mt-1 truncate text-xs font-bold text-[#9ca3af]">{helper}</div>
  </div>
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
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-control-surface)] pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </div>
  );
}

function Select({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
  <select
  value={value}
  onChange={(event) => onChange(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-control-surface)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60" > {children}
  </select>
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

function Pagination({
  page,
  totalPages,
  loading,
  onPage,
}: {
  page: number;
  totalPages: number;
  loading: boolean;
  onPage: (page: number) => void;
}) {
  return (
  <div className="flex items-center gap-2">
  <PagerButton disabled={loading || page <= 1} onClick={() => onPage(1)}>{'«'}</PagerButton>
  <PagerButton disabled={loading || page <= 1} onClick={() => onPage(Math.max(1, page - 1))}>
  â€¹
  </PagerButton>
  <span className="rounded-xl bg-[#0d919c] px-4 py-2 text-sm font-black text-white">{page}</span>
  <PagerButton disabled={loading || page >= totalPages} onClick={() => onPage(Math.min(totalPages, page + 1))}>{'>'}</PagerButton>
  <PagerButton disabled={loading || page >= totalPages} onClick={() => onPage(totalPages)}>{'»'}</PagerButton>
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
  className="rounded-xl bg-[var(--tp-control-surface)] px-3 py-2 text-sm font-black text-white transition hover:bg-[var(--tp-control-hover)] disabled:cursor-not-allowed disabled:opacity-40" > {children}
  </button>
  );
}

function EntityBar({ item, max }: { item: EntityTypeRow; max: number }) {
  const pct = Math.max(6, Math.round((item.count / Math.max(max, 1)) * 100));

  return (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="flex items-center justify-between gap-4">
  <span className="font-black text-white">{formatAction(item.entityType)}</span>
  <span className="text-sm font-black text-[#12d7e6]">{item.count}</span>
  </div>
  <div className="mt-3 h-2 rounded-full bg-[var(--tp-control-surface)]">
  <div className="h-full rounded-full bg-[#0d919c]" style={{ width: `${pct}%` }} />
  </div>
  </div>
  );
}

function InfoGrid({ items }: { items: Array<[string, ReactNode]> }) {
  return (
  <div className="grid gap-3 md:grid-cols-2">
  {items.map(([label, value]) => (
  <InfoCard key={label} label={label} value={value} />
  ))}
  </div>
  );
}

function InfoCard({ label, value }: { label: string; value: ReactNode }) {
  return (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="text-[11px] font-black uppercase tracking-[0.12em] text-[#9fb8c9]">{label}</div>
  <div className="mt-2 break-words font-black text-white">{value}</div>
  </div>
  );
}

function CategoryBadge({ category }: { category: string }) {
  return (
  <span className="rounded-full bg-[#0d919c]/10 px-3 py-1 text-xs font-black text-[#12d7e6]">
  {category}
  </span>
  );
}

function RiskBadge({ risk }: { risk: string }) {
  const palette =
  risk === "CRITICAL"
  ? "bg-red-500/10 text-red-300 ring-red-500/20"
  : risk === "HIGH"
  ? "bg-orange-500/10 text-orange-300 ring-orange-500/20"
  : risk === "MEDIUM"
  ? "bg-yellow-500/10 text-yellow-300 ring-yellow-500/20"
  : "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20";

  return (
  <span className={`rounded-full px-3 py-1 text-xs font-black ring-1 ${palette}`}>
  {risk}
  </span>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
  <div className="rounded-[20px] bg-[var(--tp-card-row)] p-5 text-sm font-bold text-[#9ca3af] ring-1 ring-white/[0.05]">
  {text}
  </div>
  );
}


function metadataOf(log: AuditLog): AuditMetadata {
  return (log.metadata || {}) as AuditMetadata;
}

function contextIp(log: AuditLog) {
  return metadataOf(log).ip?.address || log.ipAddress || "-";
}

function deviceLabel(log: AuditLog) {
  const device = metadataOf(log).device;

  if (!device) return "-";

  return [device.type, device.browser].filter(Boolean).join(" - ") || "-";
}

function browserOsLabel(log: AuditLog) {
  const device = metadataOf(log).device;

  if (!device) return "-";

  return [device.browser, device.os].filter(Boolean).join(" / ") || "-";
}

function locationLabel(log: AuditLog) {
  const location = metadataOf(log).location;

  if (!location?.latitude || !location?.longitude) return "No GPS";

  return `${Number(location.latitude).toFixed(5)}, ${Number(location.longitude).toFixed(5)}${
  location.accuracy ? ` - Â±${Math.round(Number(location.accuracy))}m` : ""
  }`;
}

function screenLabel(log: AuditLog) {
  const client = metadataOf(log).client;

  if (!client) return "-";

  return [client.screen, client.viewport].filter(Boolean).join(" / ") || "-";
}


function roleOf(log: AuditLog) {
  const role = log.performedBy?.role;
  if (!role) return "System";
  if (typeof role === "string") return role;
  return role.name || "System";
}

function categoryOf(action?: string | null) {
  const value = normalizeText(action);

  if (value.includes("PAYMENT") || value.includes("TAX") || value.includes("LEVY") || value.includes("WHT")) return "Payment";
  if (value.includes("OCCUP") || value.includes("MOVE") || value.includes("HANDOVER")) return "Occupancy";
  if (value.includes("COMPLIANCE") || value.includes("ALERT") || value.includes("ENFORCE")) return "Compliance";
  if (value.includes("INSPECT") || value.includes("VERIFY") || value.includes("GIS")) return "Verification";
  if (value.includes("LOGIN") || value.includes("ACCESS") || value.includes("ROLE") || value.includes("USER")) return "Access";
  if (value.includes("CREATE") || value.includes("REGISTER")) return "Create";
  if (value.includes("UPDATE") || value.includes("EDIT")) return "Update";
  if (value.includes("DELETE") || value.includes("REMOVE") || value.includes("SUSPEND") || value.includes("BLACKLIST")) return "Critical";

  return "System";
}

function riskLevel(log: AuditLog) {
  const value = `${normalizeText(log.action)} ${normalizeText(log.description)} ${normalizeText(log.entityType)}`;

  if (
  value.includes("DELETE") ||
  value.includes("REMOVE") ||
  value.includes("BLACKLIST") ||
  value.includes("FRAUD") ||
  value.includes("BREACH")
  ) {
  return "CRITICAL";
  }

  if (
  value.includes("SUSPEND") ||
  value.includes("REJECT") ||
  value.includes("FAILED") ||
  value.includes("ESCALATE") ||
  value.includes("BLOCK")
  ) {
  return "HIGH";
  }

  if (
  value.includes("UPDATE") ||
  value.includes("EDIT") ||
  value.includes("PAYMENT") ||
  value.includes("APPROVE") ||
  value.includes("CONFIRM")
  ) {
  return "MEDIUM";
  }

  return "LOW";
}

function formatAction(value?: string | null) {
  return String(value || "-")
  .replaceAll("_", " ")
  .replaceAll("-", " ")
  .toLowerCase()
  .replace(/\b\w/g, (char) => char.toUpperCase());
}

function normalizeText(value?: string | null) {
  return String(value || "").trim().toUpperCase();
}

function isToday(value?: string | null) {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;

  const now = new Date();

  return (
  date.getFullYear() === now.getFullYear() &&
  date.getMonth() === now.getMonth() &&
  date.getDate() === now.getDate()
  );
}

function matchesDatePreset(value: string, preset: string) {
  if (preset === "ALL") return true;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);

  if (preset === "TODAY") return isToday(value);
  if (preset === "7D") return diffDays <= 7;
  if (preset === "30D") return diffDays <= 30;

  return true;
}

function groupByDay(items: AuditLog[]) {
  const map = new Map<string, AuditLog[]>();

  items.forEach((item) => {
  const day = new Date(item.createdAt).toLocaleDateString("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  });

  map.set(day, [...(map.get(day) || []), item]);
  });

  return Array.from(map.entries()).map(([day, grouped]) => ({ day, items: grouped }));
}

function rankBy(items: AuditLog[], pick: (log: AuditLog) => string) {
  const map = new Map<string, number>();

  items.forEach((item) => {
  const label = pick(item) || "Unknown";
  map.set(label, (map.get(label) || 0) + 1);
  });

  return Array.from(map.entries())
  .map(([label, count]) => ({ label, count }))
  .sort((a, b) => b.count - a.count);
}

function csvCell(value: string) {
  const safe = String(value || "").replaceAll('"', '""');
  return `"${safe}"`;
}

function copyAuditTrace(log: AuditLog) {
  const payload = [
  `Category: ${categoryOf(log.action)}`,
  `Risk: ${riskLevel(log)}`,
  `Action: ${formatAction(log.action)}`,
  `Entity: ${formatAction(log.entityType)}`,
  `Entity ID: ${log.entityId || "-"}`,
  `Actor: ${log.performedBy?.fullName || "System"}`,
  `Email: ${log.performedBy?.email || "-"}`,
  `Role: ${formatAction(roleOf(log))}`,
  `IP: ${contextIp(log)}`,
  `Device: ${deviceLabel(log)}`,
  `Location: ${locationLabel(log)}`,
  `Timezone: ${metadataOf(log).client?.timezone || "-"}`,
  `Created: ${formatDateTime(log.createdAt)}`,
  `Description: ${log.description || "-"}`,
  ].join("\n");

  navigator.clipboard?.writeText(payload).catch(() => undefined);
}

