'use client';

import { useEffect, useState } from 'react';
import type { AuthUser } from '@/lib/auth';
import { apiFetch } from '@/lib/api';

type TopbarStats = {
  notifications: number;
  inspections: number;
  alerts: number;
};

type Props = {
  user: AuthUser;
};

export function TpomsTopbar({ user }: Props) {
  const [time, setTime] = useState('');
  const [stats, setStats] = useState<TopbarStats>({
  notifications: 0,
  inspections: 0,
  alerts: 0,
  });

  useEffect(() => {
  updateTime();
  loadStats();

  const clock = setInterval(updateTime, 1000);
  const refresh = setInterval(loadStats, 30000);

  return () => {
  clearInterval(clock);
  clearInterval(refresh);
  };
  }, []);

  function updateTime() {
  setTime(
  new Date().toLocaleString('en-GB', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  }),
  );
  }

  async function loadStats() {
  try {
  const [notificationStats, inspectionStats, complianceStats] =
  await Promise.all([
  apiFetch<{ pending: number }>('/notifications/stats'),
  apiFetch<{ inProgress: number; assigned: number; pending: number }>(
  '/inspections/stats',
  ),
  apiFetch<{ open: number; inProgress: number; highPriority: number }>(
  '/compliance-alerts/stats',
  ),
  ]);

  setStats({
  notifications: notificationStats.pending || 0,
  inspections:
  (inspectionStats.pending || 0) +
  (inspectionStats.assigned || 0) +
  (inspectionStats.inProgress || 0),
  alerts:
  (complianceStats.open || 0) +
  (complianceStats.inProgress || 0) +
  (complianceStats.highPriority || 0),
  });
  } catch {
  // keep topbar silent in production UI
  }
  }

  return (
  <div className="border-b border-slate-200 bg-white px-5 py-3 lg:px-8">
  <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
  <div className="flex flex-wrap items-center gap-2">
  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">
  ● System Online
  </span>

  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-black text-blue-700 ring-1 ring-blue-200">
  Live Data Mode
  </span>

  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 ring-1 ring-slate-200">
  {time}
  </span>
  </div>

  <div className="flex flex-wrap items-center gap-2">
  <TopChip label="Pending Notifications" value={stats.notifications} />
  <TopChip label="Active Inspections" value={stats.inspections} />
  <TopChip label="Compliance Alerts" value={stats.alerts} />

  <div className="rounded-2xl bg-slate-50 px-4 py-2 ring-1 ring-slate-200">
  <div className="text-xs font-bold text-slate-500">Logged in as</div>
  <div className="max-w-[220px] truncate text-sm font-black text-slate-900">
  {user.fullName || user.email}
  </div>
  </div>
  </div>
  </div>
  </div>
  );
}

function TopChip({ label, value }: { label: string; value: number }) {
  return (
  <div className="rounded-2xl bg-slate-50 px-4 py-2 ring-1 ring-slate-200">
  <div className="text-xs font-bold text-slate-500">{label}</div>
  <div className="text-lg font-black text-slate-900">
  {value.toLocaleString()}
  </div>
  </div>
  );
}