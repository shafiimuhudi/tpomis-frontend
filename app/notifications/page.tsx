"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock3,
  Download,
  Eye,
  FileText,
  Mail,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Wifi,
  X,
  XCircle,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { normalizeRole } from "@/lib/rbac/permissions";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";
import { StatusBadge, formatDate, formatDateTime } from "@/components/ui/tpoms-command-kit";

type Meta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

type NotificationRow = {
  id: string;
  recipientName?: string | null;
  recipientPhone?: string | null;
  recipientEmail?: string | null;
  channel?: string | null;
  type?: string | null;
  status?: string | null;
  title?: string | null;
  message?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  sentAt?: string | null;
  readAt?: string | null;
  metadata?: Record<string, any> | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

type PaginatedNotifications = {
  items: NotificationRow[];
  meta: Meta;
};

type StatsPayload = {
  total?: number;
  pending?: number;
  sent?: number;
  delivered?: number;
  failed?: number;
  read?: number;
  unread?: number;
  sms?: number;
  email?: number;
  inApp?: number;
  whatsapp?: number;
  deliveryRate?: number;
  failureRate?: number;
};

type Notice = {
  type: "success" | "error" | "info";
  text: string;
};

type ViewMode = "REGISTRY" | "CHANNELS" | "WORKFLOW" | "HEALTH";

const pageSize = 10;
const operationalRoles = new Set([
  "SUPER_ADMIN",
  "NATIONAL_ADMIN",
  "AUDITOR",
  "REGISTRY_OFFICER",
  "DISTRICT_OFFICER",
  "REGIONAL_OFFICER",
  "COMPLIANCE_OFFICER",
  "TASK_FORCE",
  "FINANCE_OFFICER",
  "TRA_OFFICER",
]);

const emptyMeta: Meta = {
  page: 1,
  limit: pageSize,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

const notificationTypes = [
  "ALL",
  "RENTAL_REQUEST_SUBMITTED",
  "RENTAL_REQUEST_APPROVED",
  "RENTAL_REQUEST_REJECTED",
  "PAYMENT_PENDING",
  "PAYMENT_CONFIRMED",
  "COMPLIANCE_ALERT_CREATED",
  "INSPECTION_ASSIGNED",
  "INSPECTION_COMPLETED",
  "SYSTEM_NOTICE",
  "TENANT_CREDENTIALS_CREATED",
  "MOVE_OUT_NOTICE_SUBMITTED",
  "UNIT_EXPECTED_AVAILABLE",
  "OCCUPANCY_RENEWAL_DUE",
];

export default function NotificationsPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [stats, setStats] = useState<StatsPayload>({});
  const [meta, setMeta] = useState<Meta>(emptyMeta);

  const [tab, setTab] = useState<ViewMode>("REGISTRY");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [channel, setChannel] = useState("ALL");
  const [type, setType] = useState("ALL");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [selected, setSelected] = useState<NotificationRow | null>(null);

  const currentRole = normalizeRole(user?.role);
  const canOperate = operationalRoles.has(currentRole);
  const canGenerate = ["SUPER_ADMIN", "NATIONAL_ADMIN"].includes(currentRole);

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
  const timeout = window.setTimeout(() => {
  setDebouncedSearch(search.trim());
  setPage(1);
  }, 350);

  return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
  if (!user) return;
  load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, debouncedSearch, status, channel, type, page]);

  useEffect(() => {
  setPage(1);
  }, [status, channel, type, tab]);

  async function load(nextPage = page) {
  setLoading(true);
  setNotice(null);

  try {
  const params = new URLSearchParams();
  params.set("page", String(nextPage));
  params.set("limit", String(pageSize));
  if (debouncedSearch) params.set("search", debouncedSearch);
  if (status !== "ALL") params.set("status", status);
  if (channel !== "ALL") params.set("channel", channel);
  if (type !== "ALL") params.set("type", type);

  const [listPayload, statPayload] = await Promise.all([
  apiFetch<PaginatedNotifications | NotificationRow[]>(`/notifications?${params.toString()}`),
  apiFetch<StatsPayload>("/notifications/stats").catch(() => ({})),
  ]);

  const normalized = normalizeList(listPayload, nextPage, pageSize);
  setRows(normalized.items);
  setMeta(normalized.meta);
  setStats(statPayload || {});
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load notifications.",
  });
  setRows([]);
  setMeta(emptyMeta);
  } finally {
  setLoading(false);
  }
  }

  async function markRead(row: NotificationRow) {
  setActing(true);
  setNotice(null);

  try {
  await apiFetch(`/notifications/${row.id}/read`, { method: "PATCH" });
  setNotice({ type: "success", text: "Notification marked as read." });
  await load();
  } catch (error) {
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Failed to mark notification as read." });
  } finally {
  setActing(false);
  }
  }

  async function markVisibleRead() {
  if (!rows.length) return;
  setActing(true);
  setNotice(null);

  try {
  await apiFetch("/notifications/mark-visible-read", {
  method: "PATCH",
  body: JSON.stringify({ ids: rows.map((row) => row.id) }),
  });
  setNotice({ type: "success", text: "Visible notifications marked as read." });
  await load();
  } catch (error) {
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Failed to mark visible notifications as read." });
  } finally {
  setActing(false);
  }
  }

  async function retryNotification(row: NotificationRow) {
  setActing(true);
  setNotice(null);

  try {
  await apiFetch(`/notifications/${row.id}/retry`, { method: "PATCH" });
  setNotice({ type: "success", text: "Notification returned to pending delivery queue." });
  await load();
  } catch (error) {
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Failed to retry notification." });
  } finally {
  setActing(false);
  }
  }

  async function generateFromLiveData() {
  setActing(true);
  setNotice(null);

  try {
  const payload = await apiFetch<{ created?: number }>("/notifications/generate", { method: "POST" });
  setNotice({ type: "success", text: `${payload?.created ?? 0} workflow notification(s) generated from live data.` });
  await load();
  } catch (error) {
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Failed to generate notifications." });
  } finally {
  setActing(false);
  }
  }

  function exportVisibleCsv() {
  const exportRows = rows.map((row) => ({
  ID: row.id,
  Title: row.title || "-",
  Recipient: row.recipientName || "-",
  Email: row.recipientEmail || "-",
  Phone: row.recipientPhone || "-",
  Channel: notificationChannel(row),
  Type: notificationType(row),
  Status: notificationStatus(row),
  Entity: [row.entityType, row.entityId].filter(Boolean).join(" / "),
  Created: formatDateTime(row.createdAt),
  SentAt: formatDateTime(row.sentAt),
  ReadAt: formatDateTime(row.readAt),
  }));

  const header = Object.keys(exportRows[0] || {
  ID: "",
  Title: "",
  Recipient: "",
  Email: "",
  Phone: "",
  Channel: "",
  Type: "",
  Status: "",
  Entity: "",
  Created: "",
  SentAt: "",
  ReadAt: "",
  });

  const csv = [
  header.join(","),
  ...exportRows.map((row) => header.map((key) => csvCell((row as Record<string, string>)[key])).join(",")),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `tpoms-notifications-visible-page-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();

  window.URL.revokeObjectURL(url);
  }

  const summary = useMemo(() => {
  const total = Number(stats.total ?? meta.total ?? 0);
  const pending = Number(stats.pending ?? 0);
  const sent = Number(stats.sent ?? stats.delivered ?? 0);
  const failed = Number(stats.failed ?? 0);
  const read = Number(stats.read ?? 0);
  const unread = Number(stats.unread ?? pending + sent);

  return {
  total,
  pending,
  sent,
  failed,
  read,
  unread,
  sms: Number(stats.sms ?? 0),
  email: Number(stats.email ?? 0),
  inApp: Number(stats.inApp ?? 0),
  whatsapp: Number(stats.whatsapp ?? 0),
  deliveryRate: Number(stats.deliveryRate ?? Math.round(((sent + read) / Math.max(total, 1)) * 100)),
  failureRate: Number(stats.failureRate ?? Math.round((failed / Math.max(total, 1)) * 100)),
  };
  }, [stats, meta.total]);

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
  activePath="/notifications"
  title="Notifications Delivery & Workflow Center"
  subtitle="Production notification registry, delivery health, workflow alerts, credentials and operational communication trace."
  actions={
  <div className="flex flex-wrap items-center gap-3">
  <button
  type="button"
  onClick={exportVisibleCsv}
  disabled={!rows.length}
  className="flex h-11 items-center gap-2 rounded-[15px] border border-[var(--tp-export-border)] bg-[var(--tp-export-surface)] px-5 text-sm font-black text-[var(--tp-export-text)] transition hover:bg-[var(--tp-export-hover)] disabled:bg-[var(--tp-disabled-surface)] disabled:text-[var(--tp-disabled-text)] disabled:opacity-80" > <Download size={16} />
  Export Page
  </button>

  {canGenerate && (
  <button
  type="button"
  onClick={generateFromLiveData}
  disabled={acting}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)] disabled:opacity-70" > <Sparkles size={16} />
  Generate Live Alerts
  </button>
  )}

  <button
  type="button"
  onClick={() => load()}
  disabled={loading}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3] disabled:opacity-70" > <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
  Refresh
  </button>
  </div>
  } > <div className="space-y-6">
  {notice && <Notice notice={notice} onClose={() => setNotice(null)} />}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
  <Metric title="Total" value={summary.total} icon={<Bell size={20} />} />
  <Metric title="Unread" value={summary.unread} icon={<MessageSquare size={20} />} tone="amber" />
  <Metric title="Sent" value={summary.sent} icon={<CheckCircle2 size={20} />} tone="green" />
  <Metric title="Failed" value={summary.failed} icon={<XCircle size={20} />} tone="red" />
  <Metric title="Read" value={summary.read} icon={<Eye size={20} />} />
  <Metric title="Delivery Rate" value={`${summary.deliveryRate}%`} icon={<Activity size={20} />} tone="green" />
  </section>

  <section className="grid gap-4 xl:grid-cols-4">
  <InsightCard title="In-App" value={summary.inApp} helper="Portal/system notifications" icon={<Bell size={18} />} />
  <InsightCard title="Email" value={summary.email} helper="Credential and workflow email trail" icon={<Mail size={18} />} />
  <InsightCard title="SMS" value={summary.sms} helper="Mobile alert channel" icon={<Smartphone size={18} />} />
  <InsightCard title="WhatsApp" value={summary.whatsapp} helper="Future integrated channel readiness" icon={<Wifi size={18} />} />
  </section>

  <section className="rounded-[28px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05] md:p-6">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div className="inline-flex w-fit rounded-[18px] bg-[var(--tp-card-row)] p-1 ring-1 ring-white/[0.06]">
  <TabButton active={tab === "REGISTRY"} onClick={() => setTab("REGISTRY")} icon={<FileText size={16} />}>Registry</TabButton>
  <TabButton active={tab === "CHANNELS"} onClick={() => setTab("CHANNELS")} icon={<Send size={16} />}>Channels</TabButton>
  <TabButton active={tab === "WORKFLOW"} onClick={() => setTab("WORKFLOW")} icon={<Clock3 size={16} />}>Workflow</TabButton>
  <TabButton active={tab === "HEALTH"} onClick={() => setTab("HEALTH")} icon={<AlertTriangle size={16} />}>Health</TabButton>
  </div>

  <div className="grid w-full gap-3 md:grid-cols-[minmax(260px,1fr)_150px_160px_220px] xl:w-[980px]">
  <SearchInput value={search} onChange={setSearch} placeholder="Search title, recipient, entity, phone, email..." />
  <Select value={status} onChange={setStatus}>
  <option value="ALL">All Status</option>
  <option value="PENDING">Pending</option>
  <option value="SENT">Sent</option>
  <option value="FAILED">Failed</option>
  <option value="READ">Read</option>
  </Select>
  <Select value={channel} onChange={setChannel}>
  <option value="ALL">All Channels</option>
  <option value="IN_APP">In App</option>
  <option value="EMAIL">Email</option>
  <option value="SMS">SMS</option>
  <option value="WHATSAPP">WhatsApp</option>
  </Select>
  <Select value={type} onChange={setType}>
  {notificationTypes.map((option) => (
  <option key={option} value={option}>{option === "ALL" ? "All Types" : humanize(option)}</option>
  ))}
  </Select>
  </div>
  </div>

  {tab === "REGISTRY" && (
  <>
  <div className="mt-5 flex flex-col gap-3 rounded-[18px] bg-[var(--tp-card-row)] px-4 py-3 ring-1 ring-white/[0.05] md:flex-row md:items-center md:justify-between">
  <div className="text-sm font-bold text-[#9ca3af]">
  Showing <span className="font-black text-white">{meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1}-{Math.min(meta.page * meta.limit, meta.total)}</span> of{" "}
  <span className="font-black text-white">{meta.total.toLocaleString()}</span> notifications
  </div>
  <div className="flex flex-wrap items-center gap-2">
  <button
  type="button"
  onClick={markVisibleRead}
  disabled={!rows.length || acting}
  className="rounded-xl bg-[var(--tp-control-surface)] px-4 py-2 text-xs font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)] disabled:opacity-50" > Mark Visible Read
  </button>
  <PaginationControls meta={meta} loading={loading || acting} setPage={setPage} />
  </div>
  </div>

  <NotificationsTable
  rows={rows}
  loading={loading}
  acting={acting}
  canOperate={canOperate}
  onView={setSelected}
  onMarkRead={markRead}
  onRetry={retryNotification}
  />

  <BottomPager meta={meta} loading={loading || acting} setPage={setPage} />
  </>
  )}

  {tab === "CHANNELS" && <ChannelPanel summary={summary} />}
  {tab === "WORKFLOW" && <WorkflowPanel canGenerate={canGenerate} onGenerate={generateFromLiveData} acting={acting} />}
  {tab === "HEALTH" && <HealthPanel summary={summary} rows={rows} />}
  </section>

  {selected && <NotificationDetails row={selected} onClose={() => setSelected(null)} />}
  </div>
  </TpomsAppShell>
  );
}

function NotificationsTable({
  rows,
  loading,
  acting,
  canOperate,
  onView,
  onMarkRead,
  onRetry,
}: {
  rows: NotificationRow[];
  loading: boolean;
  acting: boolean;
  canOperate: boolean;
  onView: (row: NotificationRow) => void;
  onMarkRead: (row: NotificationRow) => void;
  onRetry: (row: NotificationRow) => void;
}) {
  return (
  <div className="mt-4 overflow-x-auto rounded-[22px] border border-white/[0.06] bg-[var(--tp-card-row)]">
  <table className="w-full min-w-[1240px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-xs uppercase text-[#9fb8c9]">
  <tr>
  <Th>Notification</Th>
  <Th>Recipient</Th>
  <Th>Status</Th>
  <Th>Channel</Th>
  <Th>Type</Th>
  <Th>Entity</Th>
  <Th>Created</Th>
  <Th align="right">Actions</Th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] text-[#d7dddb]">
  {loading ? (
  <tr>
  <td colSpan={8} className="px-4 py-12 text-center text-sm font-bold text-[#9ca3af]">
  <RefreshCw className="mx-auto mb-3 animate-spin text-[#12d7e6]" size={28} />
  Loading notification delivery records...
  </td>
  </tr>
  ) : rows.length ? (
  rows.map((row) => {
  const status = notificationStatus(row);

  return (
  <tr key={row.id} className="hover:bg-white/[0.025]">
  <Td>
  <div className="max-w-[360px]">
  <p className="font-black text-white">{row.title || "-"}</p>
  <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#9ca3af]">{row.message || "-"}</p>
  </div>
  </Td>
  <Td>
  <div>
  <p className="font-black text-white">{row.recipientName || "-"}</p>
  <p className="mt-1 text-xs font-bold text-[#9ca3af]">{row.recipientEmail || row.recipientPhone || "No direct contact"}</p>
  </div>
  </Td>
  <Td><StatusBadge value={status} /></Td>
  <Td><ChannelBadge value={notificationChannel(row)} /></Td>
  <Td>{humanize(notificationType(row))}</Td>
  <Td>
  <div className="max-w-[220px]">
  <p className="font-black text-white">{row.entityType || "-"}</p>
  <p className="truncate text-xs text-[#777]">{row.entityId || "-"}</p>
  </div>
  </Td>
  <Td>{formatDate(row.createdAt)}</Td>
  <Td align="right">
  <div className="flex justify-end gap-2">
  <button
  type="button"
  onClick={() => onView(row)}
  className="rounded-xl bg-[var(--tp-control-surface)] px-3 py-2 text-xs font-black text-[#12d7e6] ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)]" > <Eye size={14} className="mr-1 inline" /> Details
  </button>
  {status !== "READ" && (
  <button
  type="button"
  onClick={() => onMarkRead(row)}
  disabled={acting}
  className="rounded-xl bg-[#0d919c] px-3 py-2 text-xs font-black text-white transition hover:bg-[#0aa6b3] disabled:opacity-60" > Mark Read
  </button>
  )}
  {canOperate && status === "FAILED" && (
  <button
  type="button"
  onClick={() => onRetry(row)}
  disabled={acting}
  className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-black text-amber-300 ring-1 ring-amber-400/15 transition hover:bg-amber-500/15 disabled:opacity-60" > <RotateCcw size={14} className="mr-1 inline" /> Retry
  </button>
  )}
  </div>
  </Td>
  </tr>
  );
  })
  ) : (
  <tr>
  <td colSpan={8} className="px-4 py-12 text-center text-sm font-bold text-[#9ca3af]">
  No notifications found for the selected filters.
  </td>
  </tr>
  )}
  </tbody>
  </table>
  </div>
  );
}

function ChannelPanel({ summary }: { summary: ReturnType<typeof buildSummaryPlaceholder> }) {
  const channels = [
  { label: "In App", value: summary.inApp, icon: <Bell size={18} />, helper: "Portal alerts and workflow messages" },
  { label: "Email", value: summary.email, icon: <Mail size={18} />, helper: "Credentials, notices and confirmations" },
  { label: "SMS", value: summary.sms, icon: <Smartphone size={18} />, helper: "Mobile operational reminders" },
  { label: "WhatsApp", value: summary.whatsapp, icon: <Wifi size={18} />, helper: "Future messaging channel readiness" },
  ];

  return (
  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  {channels.map((channel) => (
  <div key={channel.label} className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex items-center justify-between gap-4">
  <div>
  <p className="text-sm font-black text-white">{channel.label}</p>
  <h3 className="mt-3 text-3xl font-black text-[#12d7e6]">{channel.value.toLocaleString()}</h3>
  <p className="mt-2 text-xs font-bold leading-5 text-[#9ca3af]">{channel.helper}</p>
  </div>
  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#12d7e6]">
  {channel.icon}
  </div>
  </div>
  </div>
  ))}
  </div>
  );
}

function WorkflowPanel({ canGenerate, onGenerate, acting }: { canGenerate: boolean; onGenerate: () => void; acting: boolean }) {
  const steps = [
  "Rental request creates landlord and tenant workflow notifications.",
  "Payment confirmation sends tax, levy and occupancy activation notifications.",
  "Compliance alert creates officer/task-force follow-up messages.",
  "Inspection assignment notifies assigned field officer.",
  "Move-out notice creates landlord handover and availability notifications.",
  "Credentials creation uses email notification with fallback audit trace.",
  "Read status confirms portal user has opened the notice.",
  "Failed messages remain retry-ready for operational teams.",
  ];

  return (
  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
  <div>
  <h3 className="text-lg font-black text-white">Notification Production Flow</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">Live alerts should come from business workflows, not manual messaging.</p>
  </div>
  {canGenerate && (
  <button
  type="button"
  onClick={onGenerate}
  disabled={acting}
  className="inline-flex h-11 items-center justify-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0aa6b3] disabled:opacity-60" > <Sparkles size={16} />
  Generate From Live Data
  </button>
  )}
  </div>

  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {steps.map((step, index) => (
  <div key={step} className="rounded-2xl bg-[var(--tp-card-surface)] p-4 text-sm font-bold leading-6 text-[#c9c9c9] ring-1 ring-white/[0.05]">
  <span className="mr-2 text-[#12d7e6]">{index + 1}.</span>
  {step}
  </div>
  ))}
  </div>
  </div>
  );
}

function HealthPanel({ summary, rows }: { summary: ReturnType<typeof buildSummaryPlaceholder>; rows: NotificationRow[] }) {
  const failureRisk = summary.failureRate > 5 || summary.failed > 0;

  return (
  <div className="mt-5 grid gap-4 xl:grid-cols-3">
  <HealthCard title="Delivery Rate" value={`${summary.deliveryRate}%`} helper="Sent/read against all scoped records" good={!failureRisk} />
  <HealthCard title="Failure Rate" value={`${summary.failureRate}%`} helper={`${summary.failed} failed delivery record(s)`} good={!failureRisk} />
  <HealthCard title="Visible Queue" value={rows.length} helper="Current page records ready for action" good />
  <div className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06] xl:col-span-3">
  <h3 className="font-black text-white">Production Delivery Checklist</h3>
  <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {[
  "All workflow alerts are entity-linked.",
  "Failed delivery records remain retry-ready.",
  "Users can mark their own visible notices as read.",
  "Admins can generate live workflow notifications during operations.",
  "Stats are server-side, not calculated from visible rows only.",
  "Scope filtering prevents tenants/landlords from seeing other recipients.",
  "CSV export supports operational reporting.",
  "Future SMS/WhatsApp gateways can reuse this registry.",
  ].map((item) => (
  <div key={item} className="rounded-2xl bg-[var(--tp-card-surface)] p-4 text-sm font-bold leading-6 text-[#c9c9c9] ring-1 ring-white/[0.05]">
  {item}
  </div>
  ))}
  </div>
  </div>
  </div>
  );
}

function NotificationDetails({ row, onClose }: { row: NotificationRow; onClose: () => void }) {
  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="w-full max-w-3xl rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4">
  <div>
  <p className="text-xs font-black uppercase tracking-[0.2em] text-[#12d7e6]">Notification Trace</p>
  <h3 className="mt-2 text-2xl font-black">{row.title || "Notification"}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">{formatDateTime(row.createdAt)}</p>
  </div>
  <button onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white ring-1 ring-white/[0.06]">
  <X size={18} />
  </button>
  </div>

  <div className="mt-6 rounded-2xl bg-[var(--tp-card-row)] p-4 text-sm leading-7 text-[#d7dddb]">
  {row.message || "-"}
  </div>

  <div className="mt-6 grid gap-4 md:grid-cols-3">
  <Info label="Status" value={<StatusBadge value={notificationStatus(row)} />} />
  <Info label="Channel" value={<ChannelBadge value={notificationChannel(row)} />} />
  <Info label="Type" value={humanize(notificationType(row))} />
  <Info label="Recipient" value={row.recipientName || "-"} />
  <Info label="Email" value={row.recipientEmail || "-"} />
  <Info label="Phone" value={row.recipientPhone || "-"} />
  <Info label="Entity Type" value={row.entityType || "-"} />
  <Info label="Entity ID" value={row.entityId || "-"} />
  <Info label="Read At" value={formatDateTime(row.readAt)} />
  </div>

  <div className="mt-6 flex justify-end">
  <button
  type="button"
  onClick={onClose}
  className="rounded-xl bg-[#0d919c] px-5 py-3 text-sm font-black text-white" > Close
  </button>
  </div>
  </div>
  </div>
  );
}

function Metric({ title, value, icon, tone = "cyan" }: { title: string; value: ReactNode; icon: ReactNode; tone?: "cyan" | "green" | "amber" | "red" }) {
  const toneClass =
  tone === "green"
  ? "bg-emerald-500/10 text-emerald-300"
  : tone === "amber"
  ? "bg-amber-500/10 text-amber-300"
  : tone === "red"
  ? "bg-red-500/10 text-red-300"
  : "bg-[#0d919c]/15 text-[#12d7e6]";

  return (
  <div className="rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-center justify-between gap-4">
  <div>
  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#777]">{title}</p>
  <div className="mt-3 text-2xl font-black text-white">
  {typeof value === "number" ? value.toLocaleString() : value}
  </div>
  </div>
  <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${toneClass}`}>{icon}</div>
  </div>
  </div>
  );
}

function InsightCard({ title, value, helper, icon }: { title: string; value: ReactNode; helper: string; icon: ReactNode }) {
  return (
  <div className="rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-center justify-between gap-4">
  <div>
  <p className="text-sm font-black text-white">{title}</p>
  <h3 className="mt-3 text-2xl font-black text-[#12d7e6]">{typeof value === "number" ? value.toLocaleString() : value}</h3>
  <p className="mt-1 text-xs font-bold text-[#9ca3af]">{helper}</p>
  </div>
  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#12d7e6]">
  {icon}
  </div>
  </div>
  </div>
  );
}

function HealthCard({ title, value, helper, good }: { title: string; value: ReactNode; helper: string; good: boolean }) {
  return (
  <div className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06]">
  <div className={`inline-flex rounded-2xl px-3 py-2 text-sm font-black ${good ? "bg-emerald-500/10 text-emerald-300" : "bg-red-500/10 text-red-300"}`}>{value}</div>
  <h3 className="mt-4 font-black text-white">{title}</h3>
  <p className="mt-2 text-sm leading-6 text-[#9ca3af]">{helper}</p>
  </div>
  );
}

function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
  <div className="relative">
  <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#12d7e6]" />
  <input
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder={placeholder}
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] pl-11 pr-4 text-sm font-bold text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </div>
  );
}

function Select({ value, onChange, children }: { value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
  <select
  value={value}
  onChange={(event) => onChange(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-black text-white outline-none transition focus:border-[#12d7e6]/60" > {children}
  </select>
  );
}

function Notice({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const tone =
  notice.type === "success"
  ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20"
  : notice.type === "info"
  ? "bg-cyan-500/10 text-cyan-200 ring-cyan-500/20"
  : "bg-red-500/10 text-red-300 ring-red-500/20";

  return (
  <div className={`flex items-start justify-between gap-4 rounded-[18px] px-5 py-4 text-sm font-bold ring-1 ${tone}`}>
  <p>{notice.text}</p>
  <button onClick={onClose} className="opacity-70 hover:opacity-100"><X size={16} /></button>
  </div>
  );
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
  <div className="rounded-2xl bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="text-[11px] font-black uppercase tracking-[0.14em] text-[#9fb8c9]">{label}</div>
  <div className="mt-2 break-words font-black text-white">{value || "-"}</div>
  </div>
  );
}

function TabButton({ active, children, icon, onClick }: { active: boolean; children: ReactNode; icon: ReactNode; onClick: () => void }) {
  return (
  <button
  onClick={onClick}
  className={`inline-flex h-11 items-center gap-2 rounded-[15px] px-5 text-sm font-black transition ${active ? "bg-[#0d919c] text-white" : "text-[#9ca3af] hover:bg-[var(--tp-control-hover)] hover:text-white"}`} > {icon}
  {children}
  </button>
  );
}

function BottomPager({ meta, loading, setPage }: { meta: Meta; loading: boolean; setPage: (page: number) => void }) {
  return (
  <div className="flex flex-col gap-3 border-t border-white/[0.05] px-4 py-4 md:flex-row md:items-center md:justify-between">
  <div className="text-sm text-[#9ca3af]">
  Page <span className="font-black text-white">{meta.page}</span> of <span className="font-black text-white">{meta.totalPages}</span> - {" "}
  <span className="font-black text-white">{meta.total.toLocaleString()}</span> entries
  </div>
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
  return (
  <button
  type="button"
  disabled={disabled}
  onClick={onClick}
  className="rounded-xl bg-[var(--tp-control-surface)] p-2 text-white transition hover:bg-[var(--tp-control-hover)] disabled:cursor-not-allowed disabled:opacity-40" > {children}
  </button>
  );
}

function Th({ children, align = "left" }: { children: ReactNode; align?: "left" | "right" }) {
  return <th className={`px-4 py-4 text-xs font-black uppercase tracking-[0.14em] text-[#9fb8c9] ${align === "right" ? "text-right" : "text-left"}`}>{children}</th>;
}

function Td({ children, align = "left" }: { children: ReactNode; align?: "left" | "right" }) {
  return <td className={`px-4 py-4 text-sm font-bold text-[#d7dddb] ${align === "right" ? "text-right" : "text-left"}`}>{children}</td>;
}

function ChannelBadge({ value }: { value: string }) {
  return <span className="rounded-full bg-[#0d919c]/10 px-3 py-1 text-xs font-black uppercase tracking-[0.08em] text-[#12d7e6]">{value.replaceAll("_", " ")}</span>;
}

function normalizeList(payload: PaginatedNotifications | NotificationRow[], page: number, limit: number): { items: NotificationRow[]; meta: Meta } {
  if (Array.isArray(payload)) {
  const total = payload.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = (safePage - 1) * limit;
  const items = payload.slice(start, start + limit);

  return {
  items,
  meta: {
  page: safePage,
  limit,
  total,
  totalPages,
  hasNextPage: safePage < totalPages,
  hasPreviousPage: safePage > 1,
  },
  };
  }

  return {
  items: Array.isArray(payload?.items) ? payload.items : [],
  meta: payload?.meta || emptyMeta,
  };
}

function notificationStatus(row: NotificationRow) {
  return String(row.status || "UNKNOWN").toUpperCase();
}

function notificationChannel(row: NotificationRow) {
  return String(row.channel || "IN_APP").toUpperCase();
}

function notificationType(row: NotificationRow) {
  return String(row.type || "SYSTEM_NOTICE").toUpperCase();
}

function humanize(value?: string | null) {
  return String(value || "-")
  .replaceAll("_", " ")
  .replaceAll("-", " ")
  .toLowerCase()
  .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function csvCell(value: string) {
  const safe = String(value || "").replaceAll('"', '""');
  return `"${safe}"`;
}

function buildSummaryPlaceholder() {
  return {
  total: 0,
  pending: 0,
  sent: 0,
  failed: 0,
  read: 0,
  unread: 0,
  sms: 0,
  email: 0,
  inApp: 0,
  whatsapp: 0,
  deliveryRate: 0,
  failureRate: 0,
  };
}
