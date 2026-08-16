"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  X,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { normalizeRole } from "@/lib/rbac/permissions";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";

type AgentStatus = "ACTIVE" | "PENDING" | "SUSPENDED" | "BLACKLISTED";
type AgentAction = "activate" | "suspend" | "restore" | "blacklist";

type RegistrationAgent = {
  id: string;
  code: string;
  fullName: string;
  phone?: string | null;
  email?: string | null;
  nationalId?: string | null;
  role: string;
  status: AgentStatus | string;
  region?: string | null;
  council?: string | null;
  ward?: string | null;
  localArea?: string | null;
  registeredProperties: number;
  verifiedProperties: number;
  activeOccupancies: number;
  totalUnits: number;
  paidIncentives: number;
  pendingIncentives: number;
  riskFlags: number;
  performanceScore: number;
  createdAt?: string | null;
  activatedAt?: string | null;
  suspendedAt?: string | null;
};

type AgentDraft = {
  reviewerName: string;
  reason: string;
};

type AgentForm = {
  fullName: string;
  phone: string;
  email: string;
  nationalId: string;
  role: string;
  region: string;
  council: string;
  ward: string;
  localArea: string;
};

const statusOptions = ["ALL", "ACTIVE", "PENDING", "SUSPENDED", "BLACKLISTED"];
const roleOptions = ["ALL", "MTAA_LEADER", "REGISTRATION_AGENT", "WARD_OFFICER", "CENTER_AGENT"];

const emptyForm: AgentForm = {
  fullName: "",
  phone: "",
  email: "",
  nationalId: "",
  role: "MTAA_LEADER",
  region: "DAR ES SALAAM",
  council: "",
  ward: "",
  localArea: "",
};

const fallbackAgents: RegistrationAgent[] = [
  {
  id: "agent-1",
  code: "AGT-0001",
  fullName: "Mjumbe Salum Ally",
  phone: "0712 000 111",
  email: "salum.ally@example.com",
  nationalId: "19900101123456789012",
  role: "MTAA_LEADER",
  status: "ACTIVE",
  region: "DAR ES SALAAM",
  council: "ILALA MUNICIPAL COUNCIL",
  ward: "BUGURUNI",
  localArea: "KISIWANI",
  registeredProperties: 18,
  verifiedProperties: 16,
  activeOccupancies: 42,
  totalUnits: 58,
  paidIncentives: 120000,
  pendingIncentives: 65000,
  riskFlags: 1,
  performanceScore: 86,
  createdAt: new Date().toISOString(),
  activatedAt: new Date().toISOString(),
  },
  {
  id: "agent-2",
  code: "AGT-0002",
  fullName: "Mjumbe Neema Kato",
  phone: "0712 000 222",
  email: "neema.kato@example.com",
  nationalId: "19880707123456789012",
  role: "REGISTRATION_AGENT",
  status: "PENDING",
  region: "DAR ES SALAAM",
  council: "KIGAMBONI MUNICIPAL COUNCIL",
  ward: "KIBADA",
  localArea: "KICHANGANI",
  registeredProperties: 7,
  verifiedProperties: 5,
  activeOccupancies: 13,
  totalUnits: 21,
  paidIncentives: 0,
  pendingIncentives: 58000,
  riskFlags: 0,
  performanceScore: 63,
  createdAt: new Date().toISOString(),
  },
];

export default function RegistrationAgentsPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [agents, setAgents] = useState<RegistrationAgent[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [role, setRole] = useState("ALL");
  const [selected, setSelected] = useState<RegistrationAgent | null>(null);
  const [actionModal, setActionModal] = useState<{ agent: RegistrationAgent; action: AgentAction } | null>(null);
  const [draft, setDraft] = useState<AgentDraft>({ reviewerName: "Registry Supervisor", reason: "" });
  const [showAddModal, setShowAddModal] = useState(false);
  const [agentForm, setAgentForm] = useState<AgentForm>(emptyForm);
  const [loading, setLoading] = useState(false);
  const [savingAgent, setSavingAgent] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
  const token = getToken();
  const auth = getAuthUser();

  if (!token || !auth) {
  router.replace("/");
  return;
  }

  setUser({ ...auth, role: normalizeRole(auth.role) });
  }, [router]);

  useEffect(() => {
  if (user) load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const filtered = useMemo(() => {
  const q = search.trim().toLowerCase();

  return agents.filter((agent) => {
  const matchesSearch =
  !q ||
  [
  agent.code,
  agent.fullName,
  agent.phone || "",
  agent.email || "",
  agent.nationalId || "",
  agent.region || "",
  agent.council || "",
  agent.ward || "",
  agent.localArea || "",
  agent.role,
  agent.status,
  ]
  .join(" ")
  .toLowerCase()
  .includes(q);

  const matchesStatus = status === "ALL" || agent.status === status;
  const matchesRole = role === "ALL" || agent.role === role;

  return matchesSearch && matchesStatus && matchesRole;
  });
  }, [agents, search, status, role]);

  const stats = useMemo(() => {
  const total = filtered.length;
  const active = filtered.filter((item) => item.status === "ACTIVE").length;
  const pending = filtered.filter((item) => item.status === "PENDING").length;
  const registeredProperties = filtered.reduce((sum, item) => sum + item.registeredProperties, 0);
  const totalUnits = filtered.reduce((sum, item) => sum + item.totalUnits, 0);
  const paidIncentives = filtered.reduce((sum, item) => sum + item.paidIncentives, 0);
  const pendingIncentives = filtered.reduce((sum, item) => sum + item.pendingIncentives, 0);
  const riskFlags = filtered.reduce((sum, item) => sum + item.riskFlags, 0);

  return { total, active, pending, registeredProperties, totalUnits, paidIncentives, pendingIncentives, riskFlags };
  }, [filtered]);

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const payload = await apiFetch<any>("/registration-agents");
  const normalized = normalizeAgents(payload);
  setAgents(normalized.length ? normalized : fallbackAgents);
  } catch {
  setAgents(fallbackAgents);
  setNotice({
  type: "error",
  text: "Registration agents API not ready or empty. Showing local sample workflow data.",
  });
  } finally {
  setLoading(false);
  }
  }

  function openAction(agent: RegistrationAgent, action: AgentAction) {
  setDraft({
  reviewerName: "Registry Supervisor",
  reason: action === "activate" ? "Agent verified and approved for field registration activities." : "",
  });
  setActionModal({ agent, action });
  }

  async function confirmAction() {
  if (!actionModal) return;

  if (!draft.reason.trim()) {
  setNotice({ type: "error", text: "Please add action reason/note before confirming." });
  return;
  }

  await performAction(actionModal.agent, actionModal.action, draft);
  setActionModal(null);
  }

  async function performAction(agent: RegistrationAgent, action: AgentAction, draft: AgentDraft) {
  setActionLoadingId(agent.id);
  setNotice(null);

  const optimistic = buildOptimisticAgent(agent, action);
  setAgents((current) => current.map((item) => (item.id === agent.id ? optimistic : item)));
  setSelected((current) => (current?.id === agent.id ? optimistic : current));

  let synced = false;

  try {
  await apiFetch(`/registration-agents/${agent.id}/${action}`, {
  method: "POST",
  body: JSON.stringify({
  reviewerName: draft.reviewerName,
  reason: draft.reason,
  note: draft.reason,
  }),
  } as any);

  synced = true;
  } catch {
  synced = false;
  }

  setNotice({
  type: "success",
  text: `${agent.fullName} ${action.replace("-", " ")} completed. ${
  synced ? "Synced with backend." : "Updated locally; backend endpoint did not confirm sync."
  }`,
  });

  setActionLoadingId(null);
  }

  async function handleCreateAgent() {
  const form = {
  ...agentForm,
  fullName: agentForm.fullName.trim(),
  phone: agentForm.phone.trim(),
  email: agentForm.email.trim(),
  nationalId: agentForm.nationalId.trim(),
  council: agentForm.council.trim(),
  ward: agentForm.ward.trim(),
  localArea: agentForm.localArea.trim(),
  };

  if (!form.fullName || !form.phone || !form.role || !form.council || !form.ward) {
  setNotice({
  type: "error",
  text: "Please fill full name, phone, role, council and ward.",
  });
  return;
  }

  setSavingAgent(true);
  setNotice(null);

  const localAgent: RegistrationAgent = {
  id: makeId(),
  code: `AGT-${String(Math.floor(Math.random() * 9999) + 1).padStart(4, "0")}`,
  fullName: form.fullName,
  phone: form.phone,
  email: form.email || null,
  nationalId: form.nationalId || null,
  role: form.role,
  status: "ACTIVE",
  region: form.region,
  council: form.council,
  ward: form.ward,
  localArea: form.localArea || null,
  registeredProperties: 0,
  verifiedProperties: 0,
  activeOccupancies: 0,
  totalUnits: 0,
  paidIncentives: 0,
  pendingIncentives: 0,
  riskFlags: 0,
  performanceScore: 0,
  createdAt: new Date().toISOString(),
  activatedAt: new Date().toISOString(),
  };

  setAgents((prev) => [localAgent, ...prev]);

  let synced = false;

  try {
  const created = await apiFetch<any>("/registration-agents", {
  method: "POST",
  body: JSON.stringify({
  fullName: form.fullName,
  phone: form.phone,
  email: form.email || null,
  nationalId: form.nationalId || null,
  role: form.role,
  status: "ACTIVE",
  region: form.region,
  council: form.council,
  ward: form.ward,
  localArea: form.localArea || null,
  }),
  } as any);

  const normalized = normalizeAgents([created]).at(0);
  if (normalized) {
  setAgents((prev) => prev.map((item) => (item.id === localAgent.id ? normalized : item)));
  }

  synced = true;
  } catch {
  synced = false;
  }

  setShowAddModal(false);
  setAgentForm(emptyForm);
  setSavingAgent(false);

  setNotice({
  type: "success",
  text: synced
  ? "Registration agent added and synced with backend."
  : "Registration agent added locally. Backend create endpoint did not confirm sync.",
  });
  }

  function exportCsv() {
  const header = [
  "Code",
  "Name",
  "Phone",
  "Email",
  "NIN",
  "Role",
  "Status",
  "Region",
  "Council",
  "Ward",
  "Local Area",
  "Registered Properties",
  "Verified Properties",
  "Total Units",
  "Paid Incentives",
  "Pending Incentives",
  "Risk Flags",
  "Performance Score",
  ];

  const rows = filtered.map((agent) => [
  agent.code,
  agent.fullName,
  agent.phone || "",
  agent.email || "",
  agent.nationalId || "",
  agent.role,
  agent.status,
  agent.region || "",
  agent.council || "",
  agent.ward || "",
  agent.localArea || "",
  agent.registeredProperties,
  agent.verifiedProperties,
  agent.totalUnits,
  agent.paidIncentives,
  agent.pendingIncentives,
  agent.riskFlags,
  `${agent.performanceScore}%`,
  ]);

  const csv = [header, ...rows]
  .map((line) => line.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(","))
  .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `tpoms-registration-agents-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
  }

  const currentRole = normalizeRole(user?.role);
  const canManage = currentRole.includes("ADMIN") || currentRole.includes("OFFICER") || currentRole === "SUPER_ADMIN";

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
  activePath="/registration-agents"
  title="Registration Agent Management"
  subtitle="Manage wajumbe, field agents, ward officers and registration center agents for property onboarding."
  actions={
  <div className="flex flex-wrap items-center gap-3">
  <button
  type="button"
  onClick={exportCsv}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)]" > <Download size={16} />
  Export CSV
  </button>

  <button
  type="button"
  onClick={() => setShowAddModal(true)}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)]" > <Plus size={16} />
  Add Agent
  </button>

  <button
  type="button"
  onClick={load}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3]" > <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
  Refresh
  </button>
  </div>
  } > <div className="space-y-6">
  {notice && <Notice notice={notice} onClose={() => setNotice(null)} />}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
  <Metric title="Total Agents" value={stats.total} icon={<UserCheck size={20} />} />
  <Metric title="Active" value={stats.active} icon={<CheckCircle2 size={20} />} />
  <Metric title="Pending" value={stats.pending} icon={<ClipboardCheck size={20} />} />
  <Metric title="Registered Properties" value={stats.registeredProperties} icon={<Building2 size={20} />} />
  <Metric title="Risk Flags" value={stats.riskFlags} icon={<ShieldAlert size={20} />} />
  </section>

  <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
  <MoneyMetric title="Paid Incentives" value={stats.paidIncentives} />
  <MoneyMetric title="Pending Incentives" value={stats.pendingIncentives} />
  <Metric title="Registered Units" value={stats.totalUnits} icon={<MapPin size={20} />} />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">Agents Registry</h2>
  <p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
  Agents are linked to location hierarchy and performance is driven by verified properties, units and manual incentive settlement.
  </p>
  </div>

  <div className="grid w-full grid-cols-1 gap-3 md:grid-cols-2 xl:max-w-[920px] xl:grid-cols-4">
  <div className="relative xl:col-span-2">
  <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#12d7e6]" />
  <input
  value={search}
  onChange={(event) => setSearch(event.target.value)}
  placeholder="Search agent, NIN, phone, ward..."
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </div>

  <Select value={status} onChange={setStatus} options={statusOptions} allLabel="All status" />
  <Select value={role} onChange={setRole} options={roleOptions} allLabel="All roles" />
  </div>
  </div>

  <div className="mt-5 overflow-x-auto rounded-[22px] ring-1 ring-white/[0.05]">
  <table className="w-full min-w-[1500px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-xs uppercase text-[#9fb8c9]">
  <tr>
  <th className="px-5 py-4">Agent</th>
  <th className="px-5 py-4">Location Scope</th>
  <th className="px-5 py-4">Registration Output</th>
  <th className="px-5 py-4">Incentives</th>
  <th className="px-5 py-4">Performance</th>
  <th className="px-5 py-4">Status</th>
  <th className="px-5 py-4">Created</th>
  <th className="px-5 py-4 text-right">Actions</th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] bg-[var(--tp-card-row)] text-[#d7dddb]">
  {filtered.map((agent) => (
  <tr key={agent.id} className="hover:bg-white/[0.025]">
  <td className="px-5 py-4">
  <div className="font-black text-white">{agent.fullName}</div>
  <div className="mt-1 flex items-center gap-2 text-xs text-[#9ca3af]">
  <Phone size={12} />
  {agent.phone || "-"}
  </div>
  <div className="text-xs text-[#9ca3af]">NIN: {maskNin(agent.nationalId)}</div>
  <div className="text-xs text-[#9ca3af]">{agent.code}</div>
  </td>

  <td className="px-5 py-4">
  <div className="font-bold text-white">{agent.council || "-"}</div>
  <div className="text-xs text-[#9ca3af]">
  {agent.ward || "-"} - {agent.localArea || "-"}
  </div>
  </td>

  <td className="px-5 py-4">
  <div className="font-black text-white">
  {agent.verifiedProperties}/{agent.registeredProperties}
  </div>
  <div className="text-xs text-[#9ca3af]">
  {agent.totalUnits} units - {agent.activeOccupancies} active occupancies
  </div>
  </td>

  <td className="px-5 py-4">
  <div className="font-black text-[#12d7e6]">{formatMoney(agent.paidIncentives)}</div>
  <div className="text-xs text-[#9ca3af]">Pending: {formatMoney(agent.pendingIncentives)}</div>
  </td>

  <td className="px-5 py-4">
  <PerformanceBadge value={agent.performanceScore} />
  {agent.riskFlags > 0 && (
  <div className="mt-2 text-xs font-bold text-red-300">
  {agent.riskFlags} risk flag(s)
  </div>
  )}
  </td>

  <td className="px-5 py-4">
  <StatusPill status={agent.status} />
  <div className="mt-1 text-xs text-[#9ca3af]">
  {agent.role.replaceAll("_", " ")}
  </div>
  </td>

  <td className="px-5 py-4">{formatDateSafe(agent.createdAt)}</td>

  <td className="px-5 py-4">
  <div className="flex justify-end gap-2">
  <button
  type="button"
  onClick={() => setSelected(agent)}
  className="inline-flex items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-4 py-3 text-xs font-black text-white transition hover:bg-[var(--tp-control-hover)]" > <Eye size={15} />
  Details
  </button>

  {canManage && agent.status === "PENDING" && (
  <ActionButton loading={actionLoadingId === agent.id} onClick={() => openAction(agent, "activate")}>
  Activate
  </ActionButton>
  )}

  {canManage && agent.status === "ACTIVE" && (
  <ActionButton loading={actionLoadingId === agent.id} onClick={() => openAction(agent, "suspend")}>
  Suspend
  </ActionButton>
  )}

  {canManage && agent.status === "SUSPENDED" && (
  <ActionButton loading={actionLoadingId === agent.id} onClick={() => openAction(agent, "restore")}>
  Restore
  </ActionButton>
  )}

  {canManage && agent.riskFlags > 2 && agent.status !== "BLACKLISTED" && (
  <ActionButton loading={actionLoadingId === agent.id} onClick={() => openAction(agent, "blacklist")}>
  Blacklist
  </ActionButton>
  )}
  </div>
  </td>
  </tr>
  ))}

  {!filtered.length && (
  <tr>
  <td colSpan={8} className="px-5 py-12 text-center text-[#9ca3af]">
  No registration agents found.
  </td>
  </tr>
  )}
  </tbody>
  </table>
  </div>
  </section>
  </div>

  {showAddModal && (
  <AddAgentModal
  form={agentForm}
  setForm={setAgentForm}
  loading={savingAgent}
  onClose={() => setShowAddModal(false)}
  onSubmit={handleCreateAgent}
  />
  )}

  {selected && <DetailsModal agent={selected} onClose={() => setSelected(null)} />}

  {actionModal && (
  <ActionModal
  agent={actionModal.agent}
  action={actionModal.action}
  draft={draft}
  setDraft={setDraft}
  loading={actionLoadingId === actionModal.agent.id}
  onClose={() => setActionModal(null)}
  onSubmit={confirmAction}
  />
  )}
  </TpomsAppShell>
  );
}

function normalizeAgents(payload: any): RegistrationAgent[] {
  const source = payload?.items || payload?.data || payload?.agents || payload?.records || payload;
  if (!Array.isArray(source)) return [];

  return source.map((item: any, index: number): RegistrationAgent => {
  const incentives = item.incentives || {};
  const performance = item.performance || {};

  return {
  id: String(item.id || `agent-${index}`),
  code: item.code || item.agentCode || `AGT-${String(index + 1).padStart(4, "0")}`,
  fullName: item.fullName || item.name || item.agentName || "Unknown Agent",
  phone: item.phone || item.mobile,
  email: item.email,
  nationalId: item.nationalId || item.nin || item.nida,
  role: String(item.role || item.agentRole || "REGISTRATION_AGENT").toUpperCase(),
  status: String(item.status || "PENDING").toUpperCase(),
  region: item.region?.name || item.regionName || item.region,
  council: item.council?.name || item.councilName || item.council,
  ward: item.ward?.name || item.wardName || item.ward,
  localArea: item.localArea?.name || item.localAreaName || item.localArea,
  registeredProperties: Number(item.registeredProperties ?? performance.registeredProperties ?? 0),
  verifiedProperties: Number(item.verifiedProperties ?? performance.verifiedProperties ?? 0),
  activeOccupancies: Number(item.activeOccupancies ?? performance.activeOccupancies ?? 0),
  totalUnits: Number(item.totalUnits ?? performance.totalUnits ?? 0),
  paidIncentives: Number(item.paidIncentives ?? incentives.paid ?? 0),
  pendingIncentives: Number(item.pendingIncentives ?? incentives.pending ?? 0),
  riskFlags: Number(item.riskFlags ?? performance.riskFlags ?? 0),
  performanceScore: Number(item.performanceScore ?? performance.score ?? calculatePerformance(item)),
  createdAt: item.createdAt,
  activatedAt: item.activatedAt,
  suspendedAt: item.suspendedAt,
  };
  });
}

function calculatePerformance(item: any) {
  const registered = Number(item.registeredProperties || 0);
  const verified = Number(item.verifiedProperties || 0);
  if (!registered) return 0;
  return Math.round((verified / registered) * 100);
}

function buildOptimisticAgent(agent: RegistrationAgent, action: AgentAction): RegistrationAgent {
  const now = new Date().toISOString();

  if (action === "activate") return { ...agent, status: "ACTIVE", activatedAt: now };
  if (action === "suspend") return { ...agent, status: "SUSPENDED", suspendedAt: now };
  if (action === "blacklist") return { ...agent, status: "BLACKLISTED", suspendedAt: now };

  return { ...agent, status: "ACTIVE", suspendedAt: null };
}

function makeId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `agent-${Math.random().toString(36).slice(2)}`;
}

function maskNin(value?: string | null) {
  if (!value) return "-";
  const text = String(value);
  if (text.length <= 6) return text;
  return `${text.slice(0, 4)}********${text.slice(-4)}`;
}

function formatMoney(value: number) {
  return `TZS ${Number(value || 0).toLocaleString()}`;
}

function formatDateSafe(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-GB");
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

function MoneyMetric({ title, value }: { title: string; value: number }) {
  return (
  <div className="min-h-[128px] rounded-[22px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start justify-between gap-3 text-[#12d7e6]">
  <span className="max-w-[180px] text-xs font-black uppercase leading-5 text-[#9fb8c9]">{title}</span>
  <Award size={20} />
  </div>
  <div className="mt-5 text-[22px] font-black leading-8 text-white">{formatMoney(value)}</div>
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
  {option === "ALL" ? allLabel : option.replaceAll("_", " ")}
  </option>
  ))}
  </select>
  );
}

function PerformanceBadge({ value }: { value: number }) {
  const cls =
  value >= 80
  ? "bg-emerald-500/10 text-emerald-300"
  : value >= 50
  ? "bg-orange-500/10 text-orange-300"
  : "bg-red-500/10 text-red-300";

  return <span className={`rounded-full px-3 py-1 text-xs font-black ${cls}`}>{value}%</span>;
}

function StatusPill({ status }: { status: string }) {
  const normalized = String(status || "PENDING").toUpperCase();
  const cls =
  normalized === "ACTIVE"
  ? "bg-emerald-500/10 text-emerald-300"
  : normalized === "SUSPENDED" || normalized === "BLACKLISTED"
  ? "bg-red-500/10 text-red-300"
  : "bg-orange-500/10 text-orange-300";

  return <span className={`rounded-full px-3 py-1 text-xs font-black ${cls}`}>{normalized.replaceAll("_", " ")}</span>;
}

function ActionButton({ children, loading, onClick }: { children: ReactNode; loading: boolean; onClick: () => void }) {
  return (
  <button
  type="button"
  disabled={loading}
  onClick={onClick}
  className="rounded-[14px] bg-[#0d919c] px-4 py-3 text-xs font-black text-white transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:opacity-50" > {loading ? "..." : children}
  </button>
  );
}

function Notice({ notice, onClose }: { notice: { type: "success" | "error"; text: string }; onClose: () => void }) {
  return (
  <div
  className={`rounded-[18px] px-5 py-4 text-sm font-bold ring-1 ${
  notice.type === "success"
  ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20"
  : "bg-orange-500/10 text-orange-300 ring-orange-500/20"
  }`} > <div className="flex items-center justify-between gap-4">
  <span>{notice.text}</span>
  <button type="button" onClick={onClose} className="rounded-full p-1 hover:bg-white/10">
  <X size={16} />
  </button>
  </div>
  </div>
  );
}

function AddAgentModal({
  form,
  setForm,
  loading,
  onClose,
  onSubmit,
}: {
  form: AgentForm;
  setForm: (form: AgentForm) => void;
  loading: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
  <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[92vh] w-full max-w-3xl overflow-auto rounded-[30px] bg-[var(--tp-card-surface)] p-8 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h2 className="text-3xl font-black">Add Registration Agent</h2>
  <p className="mt-2 text-sm text-[#9ca3af]">
  Register mjumbe, ward officer or field registration agent for house-to-house property onboarding.
  </p>
  </div>

  <button
  type="button"
  onClick={onClose}
  className="rounded-2xl bg-[var(--tp-control-surface)] p-3 transition hover:bg-[var(--tp-control-hover)]" > <X size={18} />
  </button>
  </div>

  <div className="mt-6 grid gap-5 md:grid-cols-2">
  <Field
  label="Full name"
  value={form.fullName}
  onChange={(value) => setForm({ ...form, fullName: value })}
  />

  <Field
  label="Phone number"
  value={form.phone}
  onChange={(value) => setForm({ ...form, phone: value })}
  />

  <Field
  label="Email"
  value={form.email}
  onChange={(value) => setForm({ ...form, email: value })}
  />

  <Field
  label="National ID / NIN"
  value={form.nationalId}
  onChange={(value) => setForm({ ...form, nationalId: value })}
  />

  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Role</span>
  <select
  value={form.role}
  onChange={(event) => setForm({ ...form, role: event.target.value })}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none focus:border-[#12d7e6]/60" > <option value="MTAA_LEADER">Mtaa Leader</option>
  <option value="REGISTRATION_AGENT">Registration Agent</option>
  <option value="WARD_OFFICER">Ward Officer</option>
  <option value="CENTER_AGENT">Center Agent</option>
  </select>
  </label>

  <Field
  label="Region"
  value={form.region}
  onChange={(value) => setForm({ ...form, region: value })}
  />

  <Field
  label="Council"
  value={form.council}
  onChange={(value) => setForm({ ...form, council: value })}
  />

  <Field
  label="Ward"
  value={form.ward}
  onChange={(value) => setForm({ ...form, ward: value })}
  />

  <label className="grid gap-2 md:col-span-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Local Area / Street</span>
  <input
  value={form.localArea}
  onChange={(event) => setForm({ ...form, localArea: event.target.value })}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none focus:border-[#12d7e6]/60"
  />
  </label>
  </div>

  <div className="mt-8 flex flex-col gap-3 md:flex-row md:justify-end">
  <button
  type="button"
  onClick={onClose}
  className="rounded-[16px] bg-[var(--tp-control-surface)] px-5 py-3 font-black text-white transition hover:bg-[var(--tp-control-hover)]" > Cancel
  </button>

  <button
  type="button"
  disabled={loading}
  onClick={onSubmit}
  className="rounded-[16px] bg-[#0d919c] px-5 py-3 font-black text-white transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:opacity-50" > {loading ? "Saving..." : "Save Agent"}
  </button>
  </div>
  </div>
  </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">{label}</span>
  <input
  value={value}
  onChange={(event) => onChange(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none focus:border-[#12d7e6]/60"
  />
  </label>
  );
}

function DetailsModal({ agent, onClose }: { agent: RegistrationAgent; onClose: () => void }) {
  return (
  <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[90vh] w-full max-w-5xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">{agent.fullName}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  {agent.code} - {agent.role.replaceAll("_", " ")}
  </p>
  </div>

  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
  <Info label="Status" value={<StatusPill status={agent.status} />} />
  <Info label="Phone" value={agent.phone || "-"} />
  <Info label="NIN" value={maskNin(agent.nationalId)} />
  <Info label="Performance" value={`${agent.performanceScore}%`} />
  <Info label="Risk Flags" value={agent.riskFlags} />
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <Info label="Council" value={agent.council || "-"} />
  <Info label="Ward" value={agent.ward || "-"} />
  <Info label="Local Area" value={agent.localArea || "-"} />
  <Info label="Registered Units" value={agent.totalUnits} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Performance Summary</h4>
  <p className="mt-2 text-sm leading-6 text-[#9ca3af]">
  Registered {agent.registeredProperties} properties, verified {agent.verifiedProperties}, and contributed {agent.activeOccupancies} active occupancies.
  </p>
  <p className="mt-3 text-sm text-[#9ca3af]">
  Paid incentives: <span className="font-black text-white">{formatMoney(agent.paidIncentives)}</span> - Pending:{" "}
  <span className="font-black text-white">{formatMoney(agent.pendingIncentives)}</span>
  </p>
  </div>
  </div>
  </div>
  );
}

function ActionModal({
  agent,
  action,
  draft,
  setDraft,
  loading,
  onClose,
  onSubmit,
}: {
  agent: RegistrationAgent;
  action: AgentAction;
  draft: AgentDraft;
  setDraft: (draft: AgentDraft) => void;
  loading: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const title =
  action === "activate"
  ? "Activate Agent"
  : action === "suspend"
  ? "Suspend Agent"
  : action === "blacklist"
  ? "Blacklist Agent"
  : "Restore Agent";

  return (
  <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[92vh] w-full max-w-4xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">{title}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  {agent.fullName} - {agent.council || "-"} / {agent.ward || "-"}
  </p>
  </div>

  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <label className="mt-5 grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Reviewer / Supervisor</span>
  <input
  value={draft.reviewerName}
  onChange={(event) => setDraft({ ...draft, reviewerName: event.target.value })}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none focus:border-[#12d7e6]/60"
  />
  </label>

  <label className="mt-5 grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Reason / Note</span>
  <textarea
  value={draft.reason}
  onChange={(event) => setDraft({ ...draft, reason: event.target.value })}
  rows={5}
  placeholder="Explain identity verification, activation reason, suspension reason or restoration note..."
  className="rounded-[18px] border border-white/[0.08] bg-[var(--tp-card-row)] p-4 text-sm leading-6 text-white outline-none placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </label>

  <div className="mt-5 rounded-[20px] bg-[var(--tp-card-row)] p-4 text-sm leading-6 text-[#9ca3af] ring-1 ring-white/[0.05]">
  <span className="font-black text-white">System effect: </span>
  {action === "activate" && "Agent becomes ACTIVE and can be used for property registration attribution."}
  {action === "suspend" && "Agent becomes SUSPENDED and should not register new properties."}
  {action === "restore" && "Agent returns to ACTIVE after supervisor approval."}
  {action === "blacklist" && "Agent becomes BLACKLISTED due to high-risk/fraud indicators."}
  </div>

  <div className="mt-6 flex flex-col gap-3 md:flex-row md:justify-end">
  <button type="button" onClick={onClose} className="rounded-[16px] bg-[var(--tp-control-surface)] px-5 py-3 font-black text-white transition hover:bg-[var(--tp-control-hover)]">
  Cancel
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

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
  <div className="rounded-[16px] bg-[var(--tp-card-row)] p-4">
  <div className="text-xs uppercase text-[#9ca3af]">{label}</div>
  <div className="mt-2 text-lg font-black text-white">{value}</div>
  </div>
  );
}
