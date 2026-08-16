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

const STATUSES: Array<"ALL" | TicketStatus> = ["ALL", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];

function formatDate(value?: string) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function statusClass(status: string) {
  if (status === "RESOLVED") return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  if (status === "IN_PROGRESS") return "border-amber-500/30 bg-amber-500/10 text-amber-300";
  if (status === "CLOSED") return "border-slate-500/30 bg-slate-500/10 text-slate-300";
  return "border-cyan-500/30 bg-cyan-500/10 text-cyan-300";
}

function priorityClass(priority: string) {
  if (priority === "HIGH") return "border-rose-500/30 bg-rose-500/10 text-rose-300";
  if (priority === "LOW") return "border-slate-500/30 bg-slate-500/10 text-slate-300";
  return "border-blue-500/30 bg-blue-500/10 text-blue-300";
}

export default function SupportTicketsPage() {
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000").replace(/\/$/, "");

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"ALL" | TicketStatus>("ALL");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [nextStatus, setNextStatus] = useState<TicketStatus>("IN_PROGRESS");
  const [notes, setNotes] = useState("");
  const [toast, setToast] = useState("");

  async function loadTickets() {
    try {
      setLoading(true);
      setToast("");

      const url =
        statusFilter === "ALL"
          ? `${apiBase}/support-tickets`
          : `${apiBase}/support-tickets?status=${encodeURIComponent(statusFilter)}`;

      const response = await fetch(url, { cache: "no-store" });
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
  }, [statusFilter]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tickets;

    return tickets.filter((ticket) =>
      [
        ticket.referenceNo,
        ticket.name,
        ticket.contact,
        ticket.role,
        ticket.issueType,
        ticket.message,
        ticket.status,
        ticket.priority,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [tickets, search]);

  const counts = useMemo(() => {
    return {
      total: tickets.length,
      open: tickets.filter((t) => t.status === "OPEN").length,
      progress: tickets.filter((t) => t.status === "IN_PROGRESS").length,
      resolved: tickets.filter((t) => t.status === "RESOLVED").length,
      high: tickets.filter((t) => t.priority === "HIGH").length,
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

  return (
    <main className="min-h-screen bg-[#06111f] px-5 py-8 text-white md:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.32em] text-cyan-300">
              TPOMIS SUPPORT CENTER
            </p>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-white md:text-4xl">
              Support Tickets
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Review login assistant support requests, track status, and guide users before account access.
            </p>
          </div>

          <button
            type="button"
            onClick={loadTickets}
            className="rounded-2xl border border-cyan-500/30 bg-cyan-500 px-5 py-3 text-sm font-black text-white shadow-lg shadow-cyan-950/40 transition hover:bg-cyan-400"
          >
            Refresh tickets
          </button>
        </div>

        {toast ? (
          <div className="mb-5 rounded-2xl border border-cyan-500/30 bg-cyan-950/40 px-5 py-4 text-sm font-bold text-cyan-100">
            {toast}
          </div>
        ) : null}

        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-5">
          <div className="rounded-3xl border border-slate-800 bg-slate-950 p-5">
            <p className="text-xs font-black uppercase tracking-wider text-slate-500">Total</p>
            <p className="mt-2 text-3xl font-black">{counts.total}</p>
          </div>
          <div className="rounded-3xl border border-cyan-900/60 bg-slate-950 p-5">
            <p className="text-xs font-black uppercase tracking-wider text-cyan-400">Open</p>
            <p className="mt-2 text-3xl font-black">{counts.open}</p>
          </div>
          <div className="rounded-3xl border border-amber-900/60 bg-slate-950 p-5">
            <p className="text-xs font-black uppercase tracking-wider text-amber-400">In progress</p>
            <p className="mt-2 text-3xl font-black">{counts.progress}</p>
          </div>
          <div className="rounded-3xl border border-emerald-900/60 bg-slate-950 p-5">
            <p className="text-xs font-black uppercase tracking-wider text-emerald-400">Resolved</p>
            <p className="mt-2 text-3xl font-black">{counts.resolved}</p>
          </div>
          <div className="rounded-3xl border border-rose-900/60 bg-slate-950 p-5">
            <p className="text-xs font-black uppercase tracking-wider text-rose-400">High priority</p>
            <p className="mt-2 text-3xl font-black">{counts.high}</p>
          </div>
        </div>

        <div className="mb-6 rounded-3xl border border-slate-800 bg-slate-950 p-4">
          <div className="grid gap-3 md:grid-cols-[1fr_auto]">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search reference, name, contact, role, issue type..."
              className="w-full rounded-2xl border border-slate-800 bg-slate-900 px-5 py-4 text-sm font-bold text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-500"
            />

            <div className="flex flex-wrap gap-2">
              {STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={
                    statusFilter === status
                      ? "rounded-2xl bg-cyan-500 px-4 py-3 text-xs font-black text-white"
                      : "rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3 text-xs font-black text-slate-300 hover:border-cyan-700"
                  }
                >
                  {status.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950">
          {loading ? (
            <div className="p-8 text-center text-sm font-bold text-slate-400">Loading support tickets...</div>
          ) : filteredTickets.length ? (
            <div className="divide-y divide-slate-800">
              {filteredTickets.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => openTicket(ticket)}
                  className="grid w-full gap-4 p-5 text-left transition hover:bg-slate-900/80 md:grid-cols-[1.3fr_1fr_1fr_auto]"
                >
                  <div>
                    <p className="text-sm font-black text-white">{ticket.referenceNo}</p>
                    <p className="mt-1 text-sm font-bold text-slate-300">{ticket.name}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatDate(ticket.createdAt)}</p>
                  </div>

                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-slate-500">Contact / Role</p>
                    <p className="mt-1 text-sm font-bold text-slate-300">{ticket.contact}</p>
                    <p className="mt-1 text-xs text-slate-500">{ticket.role}</p>
                  </div>

                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-slate-500">Issue</p>
                    <p className="mt-1 text-sm font-bold text-slate-300">{ticket.issueType}</p>
                    <p className="mt-1 line-clamp-1 text-xs text-slate-500">{ticket.message}</p>
                  </div>

                  <div className="flex flex-wrap items-start gap-2 md:justify-end">
                    <span className={`rounded-full border px-3 py-1 text-xs font-black ${statusClass(ticket.status)}`}>
                      {ticket.status.replace("_", " ")}
                    </span>
                    <span className={`rounded-full border px-3 py-1 text-xs font-black ${priorityClass(ticket.priority)}`}>
                      {ticket.priority}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center">
              <p className="text-lg font-black text-white">No tickets found</p>
              <p className="mt-2 text-sm text-slate-400">
                Try another filter or create a support ticket from the login assistant.
              </p>
            </div>
          )}
        </div>
      </div>

      {selected ? (
        <div className="fixed inset-0 z-[9999] flex items-end justify-end bg-black/55 p-4 backdrop-blur-sm md:p-7">
          <div className="w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-700 bg-slate-950 shadow-2xl">
            <div className="border-b border-slate-800 bg-gradient-to-r from-slate-900 to-cyan-950 p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.25em] text-cyan-300">
                    Ticket detail
                  </p>
                  <h2 className="mt-2 text-2xl font-black text-white">{selected.referenceNo}</h2>
                  <p className="mt-1 text-sm text-slate-400">{formatDate(selected.createdAt)}</p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-full border border-white/10 bg-white/10 px-3 py-2 text-sm font-black text-white hover:bg-white/20"
                >
                  X
                </button>
              </div>
            </div>

            <div className="max-h-[74vh] overflow-y-auto p-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-500">Name</p>
                  <p className="mt-1 font-bold text-white">{selected.name}</p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-500">Contact</p>
                  <p className="mt-1 font-bold text-white">{selected.contact}</p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-500">Role</p>
                  <p className="mt-1 font-bold text-white">{selected.role}</p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-500">Issue type</p>
                  <p className="mt-1 font-bold text-white">{selected.issueType}</p>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <p className="text-xs font-black uppercase tracking-wider text-slate-500">Message</p>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-200">{selected.message}</p>
              </div>

              <div className="mt-5 rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <p className="text-sm font-black text-white">Update ticket</p>

                <div className="mt-4 grid gap-3 md:grid-cols-[220px_1fr]">
                  <select
                    value={nextStatus}
                    onChange={(event) => setNextStatus(event.target.value as TicketStatus)}
                    className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm font-bold text-white outline-none focus:border-cyan-500"
                  >
                    <option value="OPEN">OPEN</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                    <option value="RESOLVED">RESOLVED</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>

                  <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    rows={4}
                    placeholder="Add support notes..."
                    className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-500"
                  />
                </div>

                <button
                  type="button"
                  onClick={updateTicketStatus}
                  disabled={saving}
                  className="mt-4 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-black text-white hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save update"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
