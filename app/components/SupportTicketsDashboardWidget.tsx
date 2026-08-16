"use client";

import Link from "next/link";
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
  status: TicketStatus;
  priority: "LOW" | "NORMAL" | "HIGH";
  createdAt: string;
};

function formatRelative(value?: string) {
  if (!value) return "No recent ticket";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.max(1, Math.floor(diffMs / 60000));

  if (diffMinutes < 60) return `${diffMinutes} min ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
}

export default function SupportTicketsDashboardWidget() {
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000").replace(/\/$/, "");

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadTickets() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${apiBase}/support-tickets`, {
        cache: "no-store",
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.message || "Unable to load support tickets.");
      }

      setTickets(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || "Support ticket service is not reachable.");
      setTickets([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = useMemo(() => {
    const open = tickets.filter((ticket) => ticket.status === "OPEN").length;
    const inProgress = tickets.filter((ticket) => ticket.status === "IN_PROGRESS").length;
    const highPriority = tickets.filter((ticket) => ticket.priority === "HIGH").length;
    const latest = [...tickets].sort((a, b) => {
      const da = new Date(a.createdAt || "").getTime() || 0;
      const db = new Date(b.createdAt || "").getTime() || 0;
      return db - da;
    })[0];

    return {
      total: tickets.length,
      open,
      inProgress,
      highPriority,
      latest,
    };
  }, [tickets]);

  return (
    <section className="mt-6 rounded-[28px] border border-slate-800 bg-slate-950/80 p-5 shadow-2xl shadow-black/20">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.28em] text-cyan-300">
            Support Operations
          </p>
          <h2 className="mt-2 text-xl font-black text-white">
            Login Assistant Support Tickets
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-400">
            Monitor user login support requests generated before account access.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadTickets}
            className="rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-xs font-black text-slate-200 transition hover:border-cyan-600 hover:text-cyan-200"
          >
            Refresh
          </button>

          <Link
            href="/support-tickets"
            className="rounded-2xl bg-cyan-500 px-4 py-3 text-xs font-black text-white shadow-lg shadow-cyan-950/40 transition hover:bg-cyan-400"
          >
            Open Support Center
          </Link>
        </div>
      </div>

      {error ? (
        <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-bold text-amber-200">
          {error}
        </div>
      ) : null}

      <div className="mt-5 grid gap-3 md:grid-cols-4">
        <div className="rounded-3xl border border-slate-800 bg-[#07111f] p-4">
          <p className="text-xs font-black uppercase tracking-wider text-slate-500">
            Total Tickets
          </p>
          <p className="mt-2 text-3xl font-black text-white">
            {loading ? "..." : stats.total}
          </p>
        </div>

        <div className="rounded-3xl border border-cyan-900/70 bg-[#07111f] p-4">
          <p className="text-xs font-black uppercase tracking-wider text-cyan-300">
            Open
          </p>
          <p className="mt-2 text-3xl font-black text-white">
            {loading ? "..." : stats.open}
          </p>
        </div>

        <div className="rounded-3xl border border-amber-900/70 bg-[#07111f] p-4">
          <p className="text-xs font-black uppercase tracking-wider text-amber-300">
            In Progress
          </p>
          <p className="mt-2 text-3xl font-black text-white">
            {loading ? "..." : stats.inProgress}
          </p>
        </div>

        <div className="rounded-3xl border border-rose-900/70 bg-[#07111f] p-4">
          <p className="text-xs font-black uppercase tracking-wider text-rose-300">
            High Priority
          </p>
          <p className="mt-2 text-3xl font-black text-white">
            {loading ? "..." : stats.highPriority}
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-3xl border border-slate-800 bg-[#07111f] p-4">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-slate-500">
              Latest Ticket
            </p>
            <p className="mt-1 text-sm font-black text-white">
              {stats.latest?.referenceNo || "No support ticket yet"}
            </p>
            <p className="mt-1 text-sm font-bold text-slate-400">
              {stats.latest
                ? `${stats.latest.name} • ${stats.latest.issueType}`
                : "Tickets created from Login Assistant will appear here."}
            </p>
          </div>

          <div className="text-left md:text-right">
            <p className="text-xs font-black uppercase tracking-wider text-slate-500">
              Last Update
            </p>
            <p className="mt-1 text-sm font-black text-cyan-300">
              {formatRelative(stats.latest?.createdAt)}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
