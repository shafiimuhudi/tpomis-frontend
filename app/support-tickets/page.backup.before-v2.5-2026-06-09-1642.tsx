
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  CircleDot,
  Clock,
  Filter,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  X,
  XCircle,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, type AuthUser } from "@/lib/auth";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";

type TicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
type TicketPriority = "LOW" | "NORMAL" | "HIGH";

type SupportTicket = {
  id: string;
  referenceNo: string;
  name: string;
  contact: string;
  role: string;
  issueType: string;
  message: string;
  source?: string;
  status: TicketStatus;
  priority: TicketPriority;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
};

type TicketForm = {
  name: string;
  contact: string;
  role: string;
  issueType: string;
  message: string;
};

const EMPTY_FORM: TicketForm = {
  name: "",
  contact: "",
  role: "Tenant",
  issueType: "Login issue",
  message: "",
};

const statusLabel: Record<TicketStatus, string> = {
  OPEN: "Awaiting response",
  IN_PROGRESS: "In progress",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

function formatDate(value?: string) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatFullDate(value?: string) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function relativeDate(value?: string) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const minutes = Math.max(1, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function statusPillClass(status: TicketStatus) {
  if (status === "RESOLVED") return "border-emerald-400/30 bg-emerald-400/10 text-emerald-300";
  if (status === "IN_PROGRESS") return "border-amber-400/30 bg-amber-400/10 text-amber-300";
  if (status === "CLOSED") return "border-white/10 bg-white/5 text-[#8ea0a8]";
  return "border-[#12d7e6]/25 bg-[#12d7e6]/10 text-[#12d7e6]";
}

function priorityTextClass(priority: TicketPriority) {
  if (priority === "HIGH") return "text-red-300";
  if (priority === "LOW") return "text-[#8ea0a8]";
  return "text-[#8bdde5]";
}

function ticketInitials(name: string) {
  const parts = String(name || "TP").trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] || "T").toUpperCase() + (parts[1]?.[0] || parts[0]?.[1] || "P").toUpperCase();
}

export default function SupportTicketsPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"ACTIVE" | "CLOSED" | "ALL">("ACTIVE");
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<"latest" | "oldest">("latest");
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [nextStatus, setNextStatus] = useState<TicketStatus>("IN_PROGRESS");
  const [notes, setNotes] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<TicketForm>(EMPTY_FORM);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const authUser = getAuthUser();
    if (!authUser) {
      router.replace("/");
      return;
    }
    setUser(authUser);
    setBooting(false);
    loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function loadTickets() {
    try {
      setLoading(true);
      setNotice(null);
      const data = await apiFetch<SupportTicket[]>("/support-tickets");
      setTickets(Array.isArray(data) ? data : []);
    } catch (error: any) {
      setNotice(error?.message || "Could not load support tickets.");
      setTickets([]);
    } finally {
      setLoading(false);
    }
  }

  const counts = useMemo(() => {
    const open = tickets.filter((item) => item.status === "OPEN").length;
    const progress = tickets.filter((item) => item.status === "IN_PROGRESS").length;
    const closed = tickets.filter((item) => item.status === "RESOLVED" || item.status === "CLOSED").length;
    const high = tickets.filter((item) => item.priority === "HIGH").length;
    return { total: tickets.length, open, progress, closed, high };
  }, [tickets]);

  const visibleTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = tickets;
    if (tab === "ACTIVE") list = list.filter((item) => item.status === "OPEN" || item.status === "IN_PROGRESS");
    if (tab === "CLOSED") list = list.filter((item) => item.status === "RESOLVED" || item.status === "CLOSED");
    if (q) {
      list = list.filter((item) =>
        [item.referenceNo, item.name, item.contact, item.role, item.issueType, item.message, item.status, item.priority]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q),
      );
    }
    return [...list].sort((a, b) => {
      const da = new Date(a.updatedAt || a.createdAt || "").getTime() || 0;
      const db = new Date(b.updatedAt || b.createdAt || "").getTime() || 0;
      return sortMode === "latest" ? db - da : da - db;
    });
  }, [tickets, tab, search, sortMode]);

  function openTicket(ticket: SupportTicket) {
    setSelected(ticket);
    setNextStatus(ticket.status === "OPEN" ? "IN_PROGRESS" : ticket.status);
    setNotes(ticket.notes || "");
  }

  async function updateTicketStatus() {
    if (!selected) return;
    try {
      setSaving(true);
      setNotice(null);
      await apiFetch<SupportTicket>(`/support-tickets/${selected.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus, notes }),
      });
      setNotice(`Ticket ${selected.referenceNo} updated successfully.`);
      setSelected(null);
      await loadTickets();
    } catch (error: any) {
      setNotice(error?.message || "Could not update support ticket.");
    } finally {
      setSaving(false);
    }
  }

  async function createSupportTicket() {
    const missing: string[] = [];
    if (!form.name.trim()) missing.push("Name");
    if (!form.contact.trim()) missing.push("Contact");
    if (!form.message.trim()) missing.push("Message");
    if (missing.length) {
      setNotice(`Please complete: ${missing.join(", ")}.`);
      return;
    }

    try {
      setSaving(true);
      setNotice(null);
      const data = await apiFetch<{ referenceNo?: string }>("/support-tickets/public", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          contact: form.contact.trim(),
          role: form.role,
          issueType: form.issueType,
          message: form.message.trim(),
          metadata: {
            sourcePage: "/support-tickets",
            channel: "ADMIN_SUPPORT_CENTER",
            createdFrom: "TPOMIS Support Tickets v2.4",
          },
        }),
      });
      setNotice(`Support ticket created${data?.referenceNo ? `: ${data.referenceNo}` : "."}`);
      setForm(EMPTY_FORM);
      setShowCreate(false);
      await loadTickets();
    } catch (error: any) {
      setNotice(error?.message || "Could not create support ticket.");
    } finally {
      setSaving(false);
    }
  }

  if (booting || !user) {
    return <main className="flex min-h-screen items-center justify-center bg-[#191919] text-white">Loading...</main>;
  }

  return (
    <TpomsAppShell
      user={user}
      activePath="/dashboard"
      title="Support Tickets"
      subtitle="Home > Support operations - Login assistant requests and access support"
      actions={
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="flex h-11 items-center gap-2 rounded-[15px] border border-[#12d7e6]/20 bg-[#102225] px-5 text-sm font-black uppercase tracking-[0.12em] text-[#12d7e6] transition hover:bg-[#123037] hover:text-white"
          >
            <MessageSquare size={16} />
            Open Support Ticket
          </button>
          <button
            type="button"
            onClick={loadTickets}
            disabled={loading}
            className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:scale-[1.02] hover:bg-[#0b828c] disabled:opacity-60"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {notice && (
          <div className="rounded-[18px] bg-[#12d7e6]/10 px-5 py-4 text-sm font-bold text-[#8bdde5] ring-1 ring-[#12d7e6]/20">
            {notice}
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SupportMetricCard title="Total Tickets" value={counts.total} detail="All support requests" icon={<MessageSquare size={18} />} />
          <SupportMetricCard title="Awaiting Response" value={counts.open} detail="Open user requests" tone="cyan" icon={<Clock size={18} />} />
          <SupportMetricCard title="In Progress" value={counts.progress} detail="Being handled" tone="amber" icon={<CircleDot size={18} />} />
          <SupportMetricCard title="Closed Tickets" value={counts.closed} detail={`${counts.high} high priority`} tone="green" icon={<CheckCircle2 size={18} />} />
        </section>

        <section className="rounded-[28px] border border-white/[0.06] bg-[#0f0f0f] p-5 shadow-[0_22px_45px_rgba(0,0,0,0.22)]">
          <div className="grid gap-3 xl:grid-cols-[1fr_auto_auto]">
            <div className="flex h-12 items-center gap-3 rounded-[16px] border border-white/[0.06] bg-[#151515] px-4">
              <Search size={17} className="text-[#12d7e6]" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search reference, name, contact, role, issue type..."
                className="w-full bg-transparent text-sm font-bold text-white outline-none placeholder:text-[#7b8a92]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setTab("ACTIVE");
              }}
              className="flex h-12 items-center justify-center gap-2 rounded-[16px] border border-white/[0.06] bg-[#151515] px-5 text-sm font-black text-white transition hover:bg-[#202020]"
            >
              <Filter size={16} />
              Filter
            </button>
            <button
              type="button"
              onClick={() => setSortMode((current) => (current === "latest" ? "oldest" : "latest"))}
              className="flex h-12 items-center justify-center gap-2 rounded-[16px] border border-white/[0.06] bg-[#151515] px-5 text-sm font-black text-white transition hover:bg-[#202020]"
            >
              {sortMode === "latest" ? "Last updated" : "Oldest first"}
            </button>
          </div>

          <div className="mt-4 grid rounded-[18px] bg-[#151515] p-1 md:grid-cols-3">
            {(["ACTIVE", "CLOSED", "ALL"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={
                  tab === item
                    ? "rounded-[14px] bg-[#0f0f0f] px-4 py-3 text-sm font-black text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
                    : "rounded-[14px] px-4 py-3 text-sm font-bold text-[#8ea0a8] transition hover:text-white"
                }
              >
                {item === "ACTIVE" ? "Active" : item === "CLOSED" ? "Closed" : "All"}
              </button>
            ))}
          </div>
        </section>

        <section className="overflow-hidden rounded-[28px] border border-white/[0.06] bg-[#0f0f0f] shadow-[0_22px_45px_rgba(0,0,0,0.22)]">
          {loading ? (
            <div className="p-8 text-center text-sm font-bold text-[#8ea0a8]">Loading support tickets...</div>
          ) : visibleTickets.length ? (
            <div className="divide-y divide-white/[0.06]">
              {visibleTickets.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => openTicket(ticket)}
                  className="grid w-full gap-4 p-5 text-left transition hover:bg-[#151515] xl:grid-cols-[1.35fr_auto_260px_160px]"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#e8fbff] text-sm font-black text-[#071c20]">
                      {ticketInitials(ticket.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-base font-black text-white">
                        {ticket.issueType}: {ticket.message}
                      </p>
                      <p className="mt-1 truncate text-xs font-bold text-[#8ea0a8]">
                        {ticket.name} • {ticket.contact} • {ticket.role}
                      </p>
                    </div>
                  </div>
                  <span className={`inline-flex h-9 items-center justify-center rounded-full border px-4 text-xs font-black ${statusPillClass(ticket.status)}`}>
                    {statusLabel[ticket.status]}
                  </span>
                  <div className="text-sm font-black text-white">
                    {ticket.referenceNo}
                    <p className={`mt-1 text-xs ${priorityTextClass(ticket.priority)}`}>{ticket.priority}</p>
                  </div>
                  <div className="text-sm font-bold text-[#8ea0a8]">{formatDate(ticket.updatedAt || ticket.createdAt)}</div>
                </button>
              ))}
            </div>
          ) : (
            <div className="p-10 text-center">
              <p className="text-lg font-black text-white">No tickets found</p>
              <p className="mt-2 text-sm text-[#8ea0a8]">Try another tab/filter or open a new support ticket.</p>
            </div>
          )}
        </section>
      </div>

      {selected && (
        <div className="fixed inset-0 z-[9999] overflow-y-auto bg-[#191919] text-white">
          <div className="border-b border-white/[0.06] bg-[#202626] px-6 py-7 lg:px-10">
            <div className="mx-auto flex max-w-7xl flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="mb-4 flex items-center gap-2 rounded-[14px] border border-white/[0.06] bg-[#141414] px-4 py-2 text-xs font-black text-[#c9d4d8] transition hover:bg-[#1f1f1f]"
                >
                  <ArrowLeft size={14} />
                  Back to tickets
                </button>
                <h2 className="text-2xl font-black md:text-3xl">{selected.issueType}</h2>
                <p className="mt-2 text-sm font-bold text-[#8ea0a8]">{selected.referenceNo}</p>
              </div>
              <select
                value={nextStatus}
                onChange={(event) => setNextStatus(event.target.value as TicketStatus)}
                className="h-12 rounded-[15px] border border-[#12d7e6]/20 bg-[#102225] px-5 text-sm font-black text-[#12d7e6] outline-none"
              >
                <option value="OPEN">Awaiting response</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="RESOLVED">Resolved</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>
          </div>

          <div className="mx-auto grid max-w-7xl gap-6 px-6 py-8 lg:grid-cols-[1fr_420px] lg:px-10">
            <div className="space-y-6">
              <div className="rounded-[28px] border border-white/[0.06] bg-[#0f0f0f] p-5">
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={6}
                  placeholder="Enter internal support notes or response summary..."
                  className="w-full resize-y bg-transparent text-sm leading-7 text-white outline-none placeholder:text-[#7b8a92]"
                />
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={updateTicketStatus}
                    disabled={saving}
                    className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0b828c] disabled:opacity-60"
                  >
                    <Send size={16} />
                    {saving ? "Saving..." : "Save update"}
                  </button>
                  <button
                    type="button"
                    onClick={loadTickets}
                    className="flex h-11 items-center gap-2 rounded-[15px] bg-[#252525] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[#303030]"
                  >
                    <RefreshCw size={16} />
                    Refresh data
                  </button>
                </div>
              </div>

              <div className="rounded-[28px] border border-white/[0.06] bg-[#0f0f0f] p-6">
                <div className="mb-5 grid rounded-[18px] bg-[#151515] p-1 md:grid-cols-2">
                  <button className="rounded-[14px] bg-[#0f0f0f] px-4 py-3 text-sm font-black text-white">All</button>
                  <button className="rounded-[14px] px-4 py-3 text-sm font-bold text-[#8ea0a8]">Attachments</button>
                </div>
                <div className="border-l border-white/[0.08] pl-6">
                  <p className="font-black text-white">{selected.name}</p>
                  <p className="mt-1 text-sm text-[#8ea0a8]">{relativeDate(selected.createdAt)}</p>
                  <div className="mt-4 rounded-[20px] border border-white/[0.06] bg-[#151515] p-5">
                    <p className="whitespace-pre-line text-sm leading-7 text-[#d7e2e6]">{selected.message}</p>
                  </div>
                </div>
              </div>
            </div>

            <aside className="space-y-6">
              <SupportDetailCard title="Ticket Details">
                <DetailRow label="Status" value={statusLabel[selected.status]} pillClass={statusPillClass(selected.status)} />
                <DetailRow label="Role" value={selected.role} />
                <DetailRow label="Ticket ID" value={selected.referenceNo} />
                <DetailRow label="Last Updated" value={relativeDate(selected.updatedAt)} />
                <DetailRow label="Created" value={formatFullDate(selected.createdAt)} />
                <DetailRow label="Priority" value={selected.priority} valueClass={priorityTextClass(selected.priority)} />
              </SupportDetailCard>

              <SupportDetailCard title="User Details">
                <DetailRow label="Name" value={selected.name} />
                <DetailRow label="Contact" value={selected.contact} />
                <DetailRow label="Source" value={selected.source || "LOGIN_ASSISTANT"} />
                <DetailRow label="Backend" value="Saved" valueClass="text-emerald-300" />
              </SupportDetailCard>
            </aside>
          </div>
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-[9999] flex items-end justify-end bg-black/55 p-4 backdrop-blur-sm md:p-7">
          <div className="w-full max-w-xl rounded-[28px] border border-white/[0.06] bg-[#0f0f0f] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-5">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.25em] text-[#12d7e6]">New support ticket</p>
                <h2 className="mt-2 text-2xl font-black text-white">Open support ticket</h2>
                <p className="mt-1 text-sm text-[#8ea0a8]">Create a support ticket manually from the support center.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-full border border-white/[0.06] bg-[#151515] p-2 text-white transition hover:bg-[#202020]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-6 space-y-3">
              <input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="Name" className="w-full rounded-[16px] border border-white/[0.06] bg-[#151515] px-4 py-3 text-sm text-white outline-none focus:border-[#12d7e6]/40" />
              <input value={form.contact} onChange={(event) => setForm((current) => ({ ...current, contact: event.target.value }))} placeholder="Contact" className="w-full rounded-[16px] border border-white/[0.06] bg-[#151515] px-4 py-3 text-sm text-white outline-none focus:border-[#12d7e6]/40" />
              <div className="grid gap-3 md:grid-cols-2">
                <select value={form.role} onChange={(event) => setForm((current) => ({ ...current, role: event.target.value }))} className="rounded-[16px] border border-white/[0.06] bg-[#151515] px-4 py-3 text-sm text-white outline-none focus:border-[#12d7e6]/40">
                  <option>Tenant</option><option>Landlord</option><option>Officer</option><option>Admin</option><option>Other</option>
                </select>
                <select value={form.issueType} onChange={(event) => setForm((current) => ({ ...current, issueType: event.target.value }))} className="rounded-[16px] border border-white/[0.06] bg-[#151515] px-4 py-3 text-sm text-white outline-none focus:border-[#12d7e6]/40">
                  <option>Login issue</option><option>Password reset</option><option>Network / server error</option><option>NIDA / NIN issue</option><option>Account role issue</option><option>Other</option>
                </select>
              </div>
              <textarea value={form.message} onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))} rows={5} placeholder="Message" className="w-full rounded-[16px] border border-white/[0.06] bg-[#151515] px-4 py-3 text-sm text-white outline-none focus:border-[#12d7e6]/40" />
              <button type="button" onClick={createSupportTicket} disabled={saving} className="flex h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-[#0d919c] text-sm font-black text-white transition hover:bg-[#0b828c] disabled:opacity-60">
                <Send size={16} />
                {saving ? "Creating..." : "Create ticket"}
              </button>
            </div>
          </div>
        </div>
      )}
    </TpomsAppShell>
  );
}

function SupportMetricCard({
  title,
  value,
  detail,
  icon,
  tone = "slate",
}: {
  title: string;
  value: number;
  detail: string;
  icon: React.ReactNode;
  tone?: "slate" | "cyan" | "amber" | "green";
}) {
  const toneClass =
    tone === "cyan"
      ? "bg-[#12d7e6]/10 text-[#12d7e6]"
      : tone === "amber"
        ? "bg-amber-400/10 text-amber-300"
        : tone === "green"
          ? "bg-emerald-400/10 text-emerald-300"
          : "bg-white/[0.05] text-[#8ea0a8]";
  return (
    <div className="rounded-[28px] border border-white/[0.06] bg-[#0f0f0f] p-5 shadow-[0_22px_45px_rgba(0,0,0,0.22)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-[#8ea0a8]">{title}</p>
          <p className="mt-2 text-3xl font-black text-white">{value.toLocaleString()}</p>
          <p className="mt-1 text-xs font-bold text-[#8ea0a8]">{detail}</p>
        </div>
        <div className={`rounded-[15px] p-3 ${toneClass}`}>{icon}</div>
      </div>
    </div>
  );
}

function SupportDetailCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-3 font-black text-white">{title}</h3>
      <div className="overflow-hidden rounded-[24px] border border-white/[0.06] bg-[#0f0f0f]">{children}</div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  valueClass = "text-white",
  pillClass,
}: {
  label: string;
  value: string;
  valueClass?: string;
  pillClass?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] px-5 py-4 last:border-b-0">
      <span className="text-sm font-bold text-[#8ea0a8]">{label}</span>
      {pillClass ? (
        <span className={`rounded-full border px-3 py-1 text-xs font-black ${pillClass}`}>{value}</span>
      ) : (
        <span className={`text-right text-sm font-black ${valueClass}`}>{value}</span>
      )}
    </div>
  );
}
