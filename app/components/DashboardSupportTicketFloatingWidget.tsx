"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";

type SupportTicket = {
  id: string;
  referenceNo: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  priority: "LOW" | "NORMAL" | "HIGH";
  createdAt: string;
};

export default function DashboardSupportTicketFloatingWidget() {
  const pathname = usePathname();
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000").replace(/\/$/, "");

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [open, setOpen] = useState(false);

  const shouldShow = pathname === "/dashboard";

  async function loadTickets() {
    try {
      const response = await fetch(`${apiBase}/support-tickets`, { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (response.ok && Array.isArray(data)) {
        setTickets(data);
      }
    } catch {
      setTickets([]);
    }
  }

  useEffect(() => {
    if (shouldShow) loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldShow]);

  const stats = useMemo(() => {
    return {
      total: tickets.length,
      open: tickets.filter((t) => t.status === "OPEN").length,
      high: tickets.filter((t) => t.priority === "HIGH").length,
      progress: tickets.filter((t) => t.status === "IN_PROGRESS").length,
    };
  }, [tickets]);

  if (!shouldShow) return null;

  return (
    <div className="fixed bottom-6 right-6 z-[9997]">
      {open ? (
        <div className="mb-3 w-[340px] rounded-3xl border border-slate-700 bg-[#070b14] p-5 shadow-2xl shadow-black/50">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.25em] text-cyan-300">
                Support Operations
              </p>
              <h3 className="mt-2 text-lg font-black text-white">
                Login Assistant Tickets
              </h3>
              <p className="mt-1 text-xs leading-5 text-slate-400">
                Quick visibility for support requests created before login.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full border border-white/10 bg-white/10 px-3 py-2 text-xs font-black text-white hover:bg-white/20"
            >
              X
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-3">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Total</p>
              <p className="mt-1 text-2xl font-black text-white">{stats.total}</p>
            </div>

            <div className="rounded-2xl border border-cyan-900/70 bg-slate-950 p-3">
              <p className="text-[10px] font-black uppercase tracking-wider text-cyan-300">Open</p>
              <p className="mt-1 text-2xl font-black text-white">{stats.open}</p>
            </div>

            <div className="rounded-2xl border border-amber-900/70 bg-slate-950 p-3">
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">Progress</p>
              <p className="mt-1 text-2xl font-black text-white">{stats.progress}</p>
            </div>

            <div className="rounded-2xl border border-rose-900/70 bg-slate-950 p-3">
              <p className="text-[10px] font-black uppercase tracking-wider text-rose-300">High</p>
              <p className="mt-1 text-2xl font-black text-white">{stats.high}</p>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={loadTickets}
              className="flex-1 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-xs font-black text-slate-200 hover:border-cyan-600"
            >
              Refresh
            </button>

            <Link
              href="/support-tickets"
              className="flex-1 rounded-2xl bg-cyan-500 px-4 py-3 text-center text-xs font-black text-white hover:bg-cyan-400"
            >
              Open Center
            </Link>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-3 rounded-full border border-cyan-500/30 bg-cyan-500 px-5 py-4 text-sm font-black text-white shadow-2xl shadow-cyan-950/50 transition hover:bg-cyan-400"
      >
        <span className="rounded-full bg-white/20 px-2 py-1 text-xs">{stats.open}</span>
        Support Tickets
      </button>
    </div>
  );
}
