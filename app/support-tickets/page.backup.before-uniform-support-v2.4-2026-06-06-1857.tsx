"use client";

import { useEffect, useMemo, useState } from "react";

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

function statusClass(status: string) {
  if (status === "RESOLVED") return "border-emerald-400 bg-emerald-400 text-[#05110d]";
  if (status === "IN_PROGRESS") return "border-yellow-300 bg-yellow-300 text-[#151406]";
  if (status === "CLOSED") return "border-slate-500 bg-slate-700 text-white";
  return "border-yellow-300 bg-transparent text-yellow-300";
}

function statusDot(status: string) {
  if (status === "RESOLVED") return "bg-emerald-400";
  if (status === "IN_PROGRESS") return "bg-yellow-300";
  if (status === "CLOSED") return "bg-slate-500";
  return "bg-yellow-300";
}

function priorityClass(priority: string) {
  if (priority === "HIGH") return "text-rose-300";
  if (priority === "LOW") return "text-slate-400";
  return "text-cyan-200";
}

export default function SupportTicketsPage() {
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000").replace(/\/$/, "");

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
  const [toast, setToast] = useState("");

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
      closed: tickets.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED").length,
      awaiting: tickets.filter((t) => t.status === "OPEN").length,
    };
  }, [tickets]);

  function openTicket(ticket: SupportTicket) {
    setSelected(ticket);
    setNextStatus(ticket.status === "OPEN" ? "IN_PROGRESS" : ticket.status);
    setNotes(ticket.notes || "");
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
      setSelected(null);
      await loadTickets();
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
            createdFrom: "Support Tickets Admin View v2.3",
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

  return (
    <main className="min-h-screen bg-[#071411] text-white">
      <section className="border-b border-white/10 bg-[#103e66] px-6 py-10 md:px-12">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-black tracking-tight md:text-4xl">Support</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-cyan-50/80">
              Manage login assistant requests, NIDA/NIN queries, access issues and backend connectivity cases.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center justify-center gap-3 rounded-md bg-yellow-300 px-6 py-4 text-sm font-black text-[#06110f] transition hover:bg-yellow-200"
          >
            <span className="text-lg">â–¡</span>
            Open support ticket
          </button>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-12 md:px-12">
        <div className="-mt-8 grid overflow-hidden rounded-lg border border-white/10 bg-[#06110f] md:grid-cols-3">
          <div className="flex items-center justify-between border-b border-white/10 px-7 py-6 md:border-b-0 md:border-r">
            <div className="flex items-center gap-4">
              <span className="text-xl">â–£</span>
              <p className="font-bold text-slate-200">Total Tickets</p>
            </div>
            <p className="text-3xl font-black">{counts.total}</p>
          </div>

          <div className="flex items-center justify-between border-b border-white/10 px-7 py-6 md:border-b-0 md:border-r">
            <div className="flex items-center gap-4">
              <span className="text-xl">â—Œ</span>
              <p className="font-bold text-slate-200">Awaiting Response</p>
            </div>
            <p className="text-3xl font-black">{counts.awaiting}</p>
          </div>

          <div className="flex items-center justify-between px-7 py-6">
            <div className="flex items-center gap-4">
              <span className="text-xl">â–±</span>
              <p className="font-bold text-slate-200">Closed Tickets</p>
            </div>
            <p className="text-3xl font-black">{counts.closed}</p>
          </div>
        </div>

        {toast ? (
          <div className="mt-5 rounded-lg border border-cyan-500/30 bg-cyan-950/40 px-5 py-4 text-sm font-bold text-cyan-100">
            {toast}
          </div>
        ) : null}

        <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_auto_auto]">
          <div className="flex items-center gap-4 rounded-md border border-white/10 bg-[#06110f] px-5 py-4">
            <span className="text-2xl text-slate-300">âŒ•</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search..."
              className="w-full bg-transparent text-sm font-bold text-white outline-none placeholder:text-slate-500"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setSearch("");
              setTab("ACTIVE");
            }}
            className="rounded-md border border-white/10 bg-[#06110f] px-7 py-4 text-sm font-black text-white transition hover:border-yellow-300/60"
          >
            Filter
          </button>

          <button
            type="button"
            onClick={() => setSortMode((current) => (current === "latest" ? "oldest" : "latest"))}
            className="rounded-md border border-white/10 bg-[#06110f] px-7 py-4 text-sm font-black text-white transition hover:border-yellow-300/60"
          >
            {sortMode === "latest" ? "Last updated â†“" : "Oldest first â†‘"}
          </button>
        </div>

        <div className="mt-6 grid rounded-lg bg-[#111f1c] p-1 md:grid-cols-3">
          {(["ACTIVE", "CLOSED", "ALL"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={
                tab === item
                  ? "rounded-md bg-[#06110f] px-4 py-4 text-sm font-black text-white"
                  : "rounded-md px-4 py-4 text-sm font-bold text-slate-300 transition hover:bg-[#0b1815]"
              }
            >
              {item === "ACTIVE" ? "Active" : item === "CLOSED" ? "Closed" : "All"}
            </button>
          ))}
        </div>

        <div className="mt-10 space-y-4">
          {loading ? (
            <div className="rounded-lg border border-white/10 bg-[#06110f] p-8 text-center text-sm font-bold text-slate-400">
              Loading support tickets...
            </div>
          ) : visibleTickets.length ? (
            visibleTickets.map((ticket) => (
              <button
                key={ticket.id}
                type="button"
                onClick={() => openTicket(ticket)}
                className="grid w-full gap-5 rounded-lg border border-white/10 bg-[#06110f] p-5 text-left transition hover:border-yellow-300/40 hover:bg-[#0a1815] md:grid-cols-[1fr_auto_auto_auto]"
              >
                <div className="flex items-center gap-5">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#dbeafe] text-sm font-black text-[#06110f]">
                    {ticket.name?.slice(0, 2).toUpperCase() || "TP"}
                  </div>

                  <div>
                    <p className="max-w-2xl truncate text-lg font-black text-white">
                      {ticket.issueType}: {ticket.message}
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-400">
                      {ticket.name} â€¢ {ticket.contact} â€¢ {ticket.role}
                    </p>
                  </div>
                </div>

                <span className={`inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2 text-sm font-black ${statusClass(ticket.status)}`}>
                  <span className={`h-2 w-2 rounded-full ${statusDot(ticket.status)}`} />
                  {STATUS_LABEL[ticket.status]}
                </span>

                <div className="text-sm font-black text-white">
                  {ticket.referenceNo}
                  <p className={`mt-1 text-xs ${priorityClass(ticket.priority)}`}>{ticket.priority}</p>
                </div>

                <div className="flex items-center justify-end gap-3">
                  <p className="text-sm font-bold text-slate-300">{formatDate(ticket.updatedAt || ticket.createdAt)}</p>
                  <span className="h-2 w-2 rounded-full bg-yellow-300" />
                </div>
              </button>
            ))
          ) : (
            <div className="rounded-lg border border-white/10 bg-[#06110f] p-10 text-center">
              <p className="text-lg font-black">No tickets found</p>
              <p className="mt-2 text-sm text-slate-400">Try another tab/filter or open a new support ticket.</p>
            </div>
          )}
        </div>
      </section>

      {selected ? (
        <div className="fixed inset-0 z-[9999] overflow-y-auto bg-[#06110f] text-white">
          <div className="border-b border-white/10 bg-[#103e66] px-6 py-8 md:px-12">
            <div className="mx-auto flex max-w-7xl flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="mb-5 rounded-md border border-white/10 bg-[#06110f] px-4 py-2 text-xs font-black text-white hover:border-yellow-300/60"
                >
                  â† Back to tickets
                </button>
                <h2 className="text-2xl font-black md:text-3xl">{selected.issueType}</h2>
                <p className="mt-2 text-sm text-cyan-50/80">{selected.referenceNo}</p>
              </div>

              <select
                value={nextStatus}
                onChange={(event) => setNextStatus(event.target.value as TicketStatus)}
                className="rounded-md bg-yellow-300 px-6 py-4 text-sm font-black text-[#06110f] outline-none"
              >
                <option value="OPEN">Awaiting response</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="RESOLVED">Resolved</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>
          </div>

          <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 md:grid-cols-[1fr_420px] md:px-12">
            <div>
              <div className="rounded-lg border border-white/10 bg-[#06110f] p-5">
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={7}
                  placeholder="Enter internal support notes or response summary..."
                  className="w-full resize-y bg-transparent text-sm leading-7 text-white outline-none placeholder:text-slate-500"
                />

                <div className="mt-5 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={updateTicketStatus}
                    disabled={saving}
                    className="rounded-md bg-yellow-300 px-7 py-4 text-sm font-black text-[#06110f] transition hover:bg-yellow-200 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? "Saving..." : "Save update"}
                  </button>

                  <button
                    type="button"
                    onClick={loadTickets}
                    className="rounded-md border border-white/10 px-5 py-4 text-sm font-black text-slate-200 transition hover:border-yellow-300/60"
                  >
                    Refresh data
                  </button>
                </div>
              </div>

              <div className="mt-8 rounded-lg border border-white/10 bg-[#06110f] p-6">
                <div className="mb-5 grid rounded-lg bg-[#111f1c] p-1 md:grid-cols-2">
                  <button className="rounded-md bg-[#06110f] px-4 py-4 text-sm font-black text-white">All</button>
                  <button className="rounded-md px-4 py-4 text-sm font-bold text-slate-300">Attachments</button>
                </div>

                <div className="border-l border-white/10 pl-6">
                  <p className="font-black text-white">{selected.name}</p>
                  <p className="mt-1 text-sm text-slate-500">{relativeDate(selected.createdAt)}</p>
                  <div className="mt-4 rounded-lg border border-white/10 bg-[#071411] p-5">
                    <p className="whitespace-pre-line text-sm leading-7 text-slate-100">{selected.message}</p>
                  </div>
                </div>
              </div>
            </div>

            <aside className="space-y-6">
              <div>
                <h3 className="mb-3 font-black text-white">Ticket Details</h3>
                <div className="overflow-hidden rounded-lg border border-white/10">
                  <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                    <span>Status</span>
                    <span className={`rounded-full border px-4 py-2 text-sm font-black ${statusClass(selected.status)}`}>
                      {STATUS_LABEL[selected.status]}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                    <span>Role</span>
                    <span className="font-black">{selected.role}</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                    <span>Ticket ID</span>
                    <span className="font-black">{selected.referenceNo}</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                    <span>Last Updated</span>
                    <span className="font-black">{relativeDate(selected.updatedAt)}</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                    <span>Created</span>
                    <span className="font-black">{formatFullDate(selected.createdAt)}</span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-4">
                    <span>Priority</span>
                    <span className={`font-black ${priorityClass(selected.priority)}`}>{selected.priority}</span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="mb-3 font-black text-white">User Details</h3>
                <div className="overflow-hidden rounded-lg border border-white/10">
                  <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                    <span>Name:</span>
                    <span className="font-black">{selected.name}</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                    <span>Contact:</span>
                    <span className="font-black">{selected.contact}</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                    <span>Source:</span>
                    <span className="font-black">{selected.source || "LOGIN_ASSISTANT"}</span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-4">
                    <span>Backend:</span>
                    <span className="rounded-full bg-emerald-500 px-3 py-1 text-sm font-black text-[#06110f]">Saved</span>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      ) : null}

      {showCreate ? (
        <div className="fixed inset-0 z-[9999] flex items-end justify-end bg-black/55 p-4 backdrop-blur-sm md:p-7">
          <div className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#06110f] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-5">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.25em] text-cyan-300">New support ticket</p>
                <h2 className="mt-2 text-2xl font-black">Open support ticket</h2>
                <p className="mt-1 text-sm text-slate-400">Create a support ticket manually from the support center.</p>
              </div>

              <button type="button" onClick={() => setShowCreate(false)} className="rounded-full border border-white/10 bg-white/10 px-3 py-2 text-sm font-black">
                X
              </button>
            </div>

            <div className="mt-6 space-y-3">
              <input
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="Name"
                className="w-full rounded-md border border-white/10 bg-[#071411] px-4 py-3 text-sm text-white outline-none focus:border-yellow-300"
              />
              <input
                value={form.contact}
                onChange={(event) => setForm((current) => ({ ...current, contact: event.target.value }))}
                placeholder="Contact"
                className="w-full rounded-md border border-white/10 bg-[#071411] px-4 py-3 text-sm text-white outline-none focus:border-yellow-300"
              />

              <div className="grid gap-3 md:grid-cols-2">
                <select value={form.role} onChange={(event) => setForm((current) => ({ ...current, role: event.target.value }))} className="rounded-md border border-white/10 bg-[#071411] px-4 py-3 text-sm text-white outline-none focus:border-yellow-300">
                  <option>Tenant</option>
                  <option>Landlord</option>
                  <option>Officer</option>
                  <option>Admin</option>
                  <option>Other</option>
                </select>

                <select value={form.issueType} onChange={(event) => setForm((current) => ({ ...current, issueType: event.target.value }))} className="rounded-md border border-white/10 bg-[#071411] px-4 py-3 text-sm text-white outline-none focus:border-yellow-300">
                  <option>Login issue</option>
                  <option>Password reset</option>
                  <option>Network / server error</option>
                  <option>NIDA / NIN issue</option>
                  <option>Account role issue</option>
                  <option>Other</option>
                </select>
              </div>

              <textarea
                value={form.message}
                onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))}
                rows={5}
                placeholder="Message"
                className="w-full rounded-md border border-white/10 bg-[#071411] px-4 py-3 text-sm text-white outline-none focus:border-yellow-300"
              />

              <button
                type="button"
                onClick={createSupportTicket}
                disabled={saving}
                className="w-full rounded-md bg-yellow-300 px-5 py-4 text-sm font-black text-[#06110f] hover:bg-yellow-200 disabled:opacity-60"
              >
                {saving ? "Creating..." : "Create ticket"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}