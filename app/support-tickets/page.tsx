"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Filter, MessageSquare, RefreshCw, Search, Send, Ticket, XCircle } from "lucide-react";

import { getAuthUser, type AuthUser } from "@/lib/auth";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";

type TicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";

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
  priority: "LOW" | "NORMAL" | "HIGH";
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
};

type SupportTicketActivity = {
  id: string;
  ticketId: string;
  message: string;
  actorName: string;
  actorRole: string;
  activityType: string;
  visibility: string;
  status?: TicketStatus | string | null;
  createdAt: string;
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

const STATUS_LABEL: Record<TicketStatus, string> = {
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
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.max(1, Math.floor(diffMs / 60000));
  if (diffMinutes < 60) return `${diffMinutes} min ago`;
  const hours = Math.floor(diffMinutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function statusClass(status: TicketStatus) {
  if (status === "RESOLVED") return "border-emerald-400/30 bg-emerald-400/10 text-emerald-300";
  if (status === "IN_PROGRESS") return "border-amber-400/30 bg-amber-400/10 text-amber-300";
  if (status === "CLOSED") return "border-slate-400/20 bg-slate-500/10 text-slate-300";
  return "border-cyan-400/30 bg-cyan-400/10 text-cyan-300";
}

function priorityClass(priority: string) {
  if (priority === "HIGH") return "text-rose-300";
  if (priority === "LOW") return "text-slate-400";
  return "text-cyan-200";
}

function StatCard({ label, value, helper, icon, tone }: { label: string; value: number; helper: string; icon: React.ReactNode; tone: string }) {
  return (
    <div className="rounded-[24px] bg-[#101010] p-5 shadow-[0_18px_45px_rgba(0,0,0,0.24)] ring-1 ring-white/[0.06]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.35em] text-[#9eb7c2]">{label}</p>
          <p className="mt-3 text-3xl font-black text-white">{value}</p>
          <p className="mt-1 text-xs font-bold text-[#8fa4ad]">{helper}</p>
        </div>
        <div className={`flex h-12 w-12 items-center justify-center rounded-[17px] ${tone}`}>{icon}</div>
      </div>
    </div>
  );
}

export default function SupportTicketsPage() {
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000").replace(/\/$/, "");
  const [user, setUser] = useState<AuthUser | null>(null);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  const [tab, setTab] = useState<"ACTIVE" | "CLOSED" | "ALL">("ACTIVE");
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<"latest" | "oldest">("latest");

  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [nextStatus, setNextStatus] = useState<TicketStatus>("IN_PROGRESS");
  const [notes, setNotes] = useState("");
  const [activities, setActivities] = useState<SupportTicketActivity[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<TicketForm>(EMPTY_FORM);

  async function loadTickets() {
    try {
      setLoading(true);
      setToast("");
      const response = await fetch(`${apiBase}/support-tickets`, { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.message || "Could not load support tickets.");
      setTickets(Array.isArray(data) ? data : []);
    } catch (error: any) {
      setToast(error?.message || "Could not load support tickets.");
      setTickets([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setUser(getAuthUser());
    loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    let base = tickets;

    if (tab === "ACTIVE") base = base.filter((ticket) => ticket.status === "OPEN" || ticket.status === "IN_PROGRESS");
    if (tab === "CLOSED") base = base.filter((ticket) => ticket.status === "RESOLVED" || ticket.status === "CLOSED");

    if (q) {
      base = base.filter((ticket) =>
        [ticket.referenceNo, ticket.name, ticket.contact, ticket.role, ticket.issueType, ticket.message, ticket.status, ticket.priority]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q),
      );
    }

    return [...base].sort((a, b) => {
      const da = new Date(a.updatedAt || a.createdAt || "").getTime() || 0;
      const db = new Date(b.updatedAt || b.createdAt || "").getTime() || 0;
      return sortMode === "latest" ? db - da : da - db;
    });
  }, [tickets, tab, search, sortMode]);

  const counts = useMemo(() => {
    return {
      total: tickets.length,
      awaiting: tickets.filter((t) => t.status === "OPEN").length,
      progress: tickets.filter((t) => t.status === "IN_PROGRESS").length,
      closed: tickets.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED").length,
      high: tickets.filter((t) => t.priority === "HIGH").length,
    };
  }, [tickets]);

  async function loadActivities(ticketId: string) {
    try {
      setLoadingActivities(true);
      const response = await fetch(`${apiBase}/support-tickets/${ticketId}/activities`, { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.message || "Could not load ticket updates.");
      setActivities(Array.isArray(data) ? data : []);
    } catch (error: any) {
      setToast(error?.message || "Could not load ticket updates.");
      setActivities([]);
    } finally {
      setLoadingActivities(false);
    }
  }

  function openTicket(ticket: SupportTicket) {
    setSelected(ticket);
    setNextStatus(ticket.status === "OPEN" ? "IN_PROGRESS" : ticket.status);
    setNotes("");
    loadActivities(ticket.id);
  }

  async function updateTicketStatus() {
    if (!selected) return;
    try {
      setSaving(true);
      setToast("");
      const response = await fetch(`${apiBase}/support-tickets/${selected.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, notes }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.message || "Could not update support ticket.");
      setToast(`Ticket ${selected.referenceNo} updated successfully.`);
      setNotes("");
      await loadTickets();
      await loadActivities(selected.id);
      setSelected((current) => current ? { ...current, status: nextStatus, notes, updatedAt: new Date().toISOString() } : current);
    } catch (error: any) {
      setToast(error?.message || "Could not update support ticket.");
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
      setToast(`Please complete: ${missing.join(", ")}.`);
      return;
    }

    try {
      setSaving(true);
      setToast("");
      const response = await fetch(`${apiBase}/support-tickets/public`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          contact: form.contact.trim(),
          role: form.role,
          issueType: form.issueType,
          message: form.message.trim(),
          metadata: {
            sourcePage: "/support-tickets",
            channel: "ADMIN_SUPPORT_CENTER",
            createdFrom: "TPOMIS Support Tickets v2.5",
          },
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.message || "Could not create support ticket.");
      setToast(`Support ticket created: ${data?.referenceNo || "Reference generated"}`);
      setForm(EMPTY_FORM);
      setShowCreate(false);
      await loadTickets();
    } catch (error: any) {
      setToast(error?.message || "Could not create support ticket.");
    } finally {
      setSaving(false);
    }
  }

  const actions = (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <button
        type="button"
        onClick={() => setShowCreate(true)}
        className="flex h-11 items-center gap-2 rounded-[15px] border border-[#12d7e6]/20 bg-[#102225] px-5 text-xs font-black uppercase tracking-[0.18em] text-[#12d7e6] transition hover:bg-[#123037] hover:text-white"
      >
        <MessageSquare size={16} />
        Open Support Ticket
      </button>
      <button
        type="button"
        onClick={loadTickets}
        disabled={loading}
        className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0b828c] disabled:opacity-60"
      >
        <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        Refresh
      </button>
    </div>
  );

  return (
    <TpomsAppShell
      user={user}
      activePath="/support-tickets"
      title={selected ? selected.issueType : "Support Tickets"}
      subtitle={selected ? selected.referenceNo : "Home > Support operations - Login assistant requests and access support"}
      actions={actions}
    >
      <div className="space-y-6">
        {toast ? (
          <div className="rounded-[18px] border border-cyan-500/25 bg-cyan-500/10 px-5 py-4 text-sm font-bold text-cyan-100">
            {toast}
          </div>
        ) : null}

        {!selected ? (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Total Tickets" value={counts.total} helper="All support requests" icon={<Ticket size={22} />} tone="bg-white/5 text-[#9fb6c0]" />
              <StatCard label="Awaiting Response" value={counts.awaiting} helper="Open user requests" icon={<Clock size={22} />} tone="bg-cyan-400/10 text-cyan-300" />
              <StatCard label="In Progress" value={counts.progress} helper="Being handled" icon={<RefreshCw size={22} />} tone="bg-amber-400/10 text-amber-300" />
              <StatCard label="Closed Tickets" value={counts.closed} helper={`${counts.high} high priority`} icon={<CheckCircle2 size={22} />} tone="bg-emerald-400/10 text-emerald-300" />
            </div>

            <div className="rounded-[28px] bg-[#101010] p-5 shadow-[0_18px_45px_rgba(0,0,0,0.24)] ring-1 ring-white/[0.06]">
              <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto]">
                <div className="flex h-12 items-center gap-3 rounded-[16px] bg-[#151515] px-4 ring-1 ring-white/[0.06]">
                  <Search size={18} className="text-[#12d7e6]" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search reference, name, contact, role, issue type..."
                    className="w-full bg-transparent text-sm font-bold text-white outline-none placeholder:text-[#78919b]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => { setSearch(""); setTab("ACTIVE"); }}
                  className="flex h-12 items-center justify-center gap-2 rounded-[16px] bg-[#151515] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:ring-[#12d7e6]/30"
                >
                  <Filter size={16} />
                  Filter
                </button>

                <button
                  type="button"
                  onClick={() => setSortMode((current) => (current === "latest" ? "oldest" : "latest"))}
                  className="flex h-12 items-center justify-center rounded-[16px] bg-[#151515] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:ring-[#12d7e6]/30"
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
                        ? "rounded-[15px] bg-[#0d0d0d] px-4 py-4 text-sm font-black text-white shadow-inner ring-1 ring-white/[0.06]"
                        : "rounded-[15px] px-4 py-4 text-sm font-bold text-[#9eb7c2] transition hover:bg-[#191919] hover:text-white"
                    }
                  >
                    {item === "ACTIVE" ? "Active" : item === "CLOSED" ? "Closed" : "All"}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {loading ? (
                <div className="rounded-[24px] bg-[#101010] p-8 text-center text-sm font-bold text-[#8fa4ad] ring-1 ring-white/[0.06]">
                  Loading support tickets...
                </div>
              ) : visibleTickets.length ? (
                visibleTickets.map((ticket) => (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => openTicket(ticket)}
                    className="grid w-full gap-5 rounded-[24px] bg-[#101010] p-5 text-left shadow-[0_18px_45px_rgba(0,0,0,0.22)] ring-1 ring-white/[0.06] transition hover:-translate-y-0.5 hover:ring-[#12d7e6]/30 md:grid-cols-[1fr_auto_auto_auto]"
                  >
                    <div className="flex min-w-0 items-center gap-5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#e6f7ff] text-sm font-black text-[#071411]">
                        {ticket.name?.slice(0, 2).toUpperCase() || "TP"}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-base font-black text-white md:text-lg">{ticket.issueType}: {ticket.message}</p>
                        <p className="mt-1 truncate text-xs font-bold text-[#9eb7c2]">{ticket.name} • {ticket.contact} • {ticket.role}</p>
                      </div>
                    </div>

                    <span className={`inline-flex items-center justify-center rounded-full border px-4 py-2 text-xs font-black ${statusClass(ticket.status)}`}>
                      {STATUS_LABEL[ticket.status]}
                    </span>

                    <div className="text-sm font-black text-white">
                      {ticket.referenceNo}
                      <p className={`mt-1 text-xs ${priorityClass(ticket.priority)}`}>{ticket.priority}</p>
                    </div>

                    <div className="flex items-center justify-end gap-3">
                      <p className="text-sm font-bold text-[#9eb7c2]">{formatDate(ticket.updatedAt || ticket.createdAt)}</p>
                      <span className="h-2 w-2 rounded-full bg-[#12d7e6]" />
                    </div>
                  </button>
                ))
              ) : (
                <div className="rounded-[24px] bg-[#101010] p-10 text-center ring-1 ring-white/[0.06]">
                  <p className="text-lg font-black">No tickets found</p>
                  <p className="mt-2 text-sm text-[#8fa4ad]">Try another tab/filter or open a new support ticket.</p>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-6">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="rounded-[15px] bg-[#151515] px-5 py-3 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:ring-[#12d7e6]/30"
            >
              ← Back to tickets
            </button>

            <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
              <div className="space-y-6">
                <div className="rounded-[28px] bg-[#101010] p-5 ring-1 ring-white/[0.06]">
                  <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    rows={7}
                    placeholder="Write response/update to appear in the ticket timeline..."
                    className="w-full resize-y rounded-[20px] bg-[#0d0d0d] p-5 text-sm leading-7 text-white outline-none ring-1 ring-white/[0.06] placeholder:text-[#78919b] focus:ring-[#12d7e6]/30"
                  />
                  <div className="mt-5 flex flex-wrap items-center gap-3">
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

                <div className="rounded-[28px] bg-[#101010] p-6 ring-1 ring-white/[0.06]">
                  <div className="mb-5 grid rounded-[18px] bg-[#151515] p-1 md:grid-cols-2">
                    <button className="rounded-[15px] bg-[#0d0d0d] px-4 py-4 text-sm font-black text-white ring-1 ring-white/[0.06]">All</button>
                    <button className="rounded-[15px] px-4 py-4 text-sm font-bold text-[#9eb7c2]">Attachments</button>
                  </div>
                  <div className="space-y-6 border-l border-white/10 pl-6">
                    <div>
                      <p className="font-black text-white">{selected.name}</p>
                      <p className="mt-1 text-sm text-[#8fa4ad]">Original request • {relativeDate(selected.createdAt)}</p>
                      <div className="mt-4 rounded-[20px] bg-[#0d0d0d] p-5 ring-1 ring-white/[0.06]">
                        <p className="whitespace-pre-line text-sm leading-7 text-slate-100">{selected.message}</p>
                      </div>
                    </div>

                    {loadingActivities ? (
                      <div className="rounded-[20px] bg-[#0d0d0d] p-5 text-sm font-bold text-[#8fa4ad] ring-1 ring-white/[0.06]">
                        Loading ticket updates...
                      </div>
                    ) : activities.length ? (
                      activities.map((activity) => (
                        <div key={activity.id}>
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="font-black text-white">{activity.actorName || "TPOMIS Support"}</p>
                              <p className="mt-1 text-sm text-[#8fa4ad]">
                                {activity.activityType || "SUPPORT_UPDATE"} • {relativeDate(activity.createdAt)}
                              </p>
                            </div>
                            <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-1 text-[11px] font-black uppercase tracking-[0.14em] text-cyan-300">
                              {activity.status || "Update"}
                            </span>
                          </div>
                          <div className="mt-4 rounded-[20px] bg-[#0d0d0d] p-5 ring-1 ring-white/[0.06]">
                            <p className="whitespace-pre-line text-sm leading-7 text-slate-100">{activity.message}</p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-[20px] bg-[#0d0d0d] p-5 text-sm font-bold text-[#8fa4ad] ring-1 ring-white/[0.06]">
                        No support updates have been added yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <aside className="space-y-6">
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="font-black text-white">Ticket Details</h3>
                    <select
                      value={nextStatus}
                      onChange={(event) => setNextStatus(event.target.value as TicketStatus)}
                      className="rounded-[14px] border border-[#12d7e6]/20 bg-[#102225] px-4 py-3 text-sm font-black text-[#12d7e6] outline-none"
                    >
                      <option value="OPEN">Awaiting response</option>
                      <option value="IN_PROGRESS">In progress</option>
                      <option value="RESOLVED">Resolved</option>
                      <option value="CLOSED">Closed</option>
                    </select>
                  </div>
                  <div className="overflow-hidden rounded-[24px] bg-[#101010] ring-1 ring-white/[0.06]">
                    <DetailRow label="Status" value={<span className={`rounded-full border px-4 py-2 text-xs font-black ${statusClass(selected.status)}`}>{STATUS_LABEL[selected.status]}</span>} />
                    <DetailRow label="Role" value={selected.role} />
                    <DetailRow label="Ticket ID" value={selected.referenceNo} />
                    <DetailRow label="Last Updated" value={relativeDate(selected.updatedAt)} />
                    <DetailRow label="Created" value={formatFullDate(selected.createdAt)} />
                    <DetailRow label="Priority" value={<span className={priorityClass(selected.priority)}>{selected.priority}</span>} last />
                  </div>
                </div>

                <div>
                  <h3 className="mb-3 font-black text-white">User Details</h3>
                  <div className="overflow-hidden rounded-[24px] bg-[#101010] ring-1 ring-white/[0.06]">
                    <DetailRow label="Name" value={selected.name} />
                    <DetailRow label="Contact" value={selected.contact} />
                    <DetailRow label="Source" value={selected.source || "LOGIN_ASSISTANT"} />
                    <DetailRow label="Backend" value={<span className="text-emerald-300">Saved</span>} last />
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}
      </div>

      {showCreate ? (
        <div className="fixed inset-0 z-[9999] flex items-end justify-end bg-black/55 p-4 backdrop-blur-sm md:p-7">
          <div className="w-full max-w-xl rounded-[28px] bg-[#101010] p-6 shadow-2xl ring-1 ring-white/[0.08]">
            <div className="flex items-start justify-between gap-5">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.25em] text-cyan-300">New support ticket</p>
                <h2 className="mt-2 text-2xl font-black">Open support ticket</h2>
                <p className="mt-1 text-sm text-[#8fa4ad]">Create a support ticket manually from the support center.</p>
              </div>
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-full bg-white/10 p-2 text-white ring-1 ring-white/[0.08]">
                <XCircle size={18} />
              </button>
            </div>

            <div className="mt-6 space-y-3">
              <input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="Name" className="w-full rounded-[16px] bg-[#0d0d0d] px-4 py-3 text-sm text-white outline-none ring-1 ring-white/[0.06] focus:ring-[#12d7e6]/30" />
              <input value={form.contact} onChange={(event) => setForm((current) => ({ ...current, contact: event.target.value }))} placeholder="Contact" className="w-full rounded-[16px] bg-[#0d0d0d] px-4 py-3 text-sm text-white outline-none ring-1 ring-white/[0.06] focus:ring-[#12d7e6]/30" />
              <div className="grid gap-3 md:grid-cols-2">
                <select value={form.role} onChange={(event) => setForm((current) => ({ ...current, role: event.target.value }))} className="rounded-[16px] bg-[#0d0d0d] px-4 py-3 text-sm text-white outline-none ring-1 ring-white/[0.06] focus:ring-[#12d7e6]/30">
                  <option>Tenant</option><option>Landlord</option><option>Officer</option><option>Admin</option><option>Other</option>
                </select>
                <select value={form.issueType} onChange={(event) => setForm((current) => ({ ...current, issueType: event.target.value }))} className="rounded-[16px] bg-[#0d0d0d] px-4 py-3 text-sm text-white outline-none ring-1 ring-white/[0.06] focus:ring-[#12d7e6]/30">
                  <option>Login issue</option><option>Password reset</option><option>Network / server error</option><option>NIDA / NIN issue</option><option>Account role issue</option><option>Other</option>
                </select>
              </div>
              <textarea value={form.message} onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))} rows={5} placeholder="Message" className="w-full rounded-[16px] bg-[#0d0d0d] px-4 py-3 text-sm text-white outline-none ring-1 ring-white/[0.06] focus:ring-[#12d7e6]/30" />
              <button type="button" onClick={createSupportTicket} disabled={saving} className="flex h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-[#0d919c] text-sm font-black text-white transition hover:bg-[#0b828c] disabled:opacity-60">
                <Send size={16} />
                {saving ? "Creating..." : "Create ticket"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </TpomsAppShell>
  );
}

function DetailRow({ label, value, last }: { label: string; value: React.ReactNode; last?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-5 px-5 py-4 text-sm ${last ? "" : "border-b border-white/[0.06]"}`}>
      <span className="font-black text-[#9eb7c2]">{label}</span>
      <span className="text-right font-black text-white">{value}</span>
    </div>
  );
}
