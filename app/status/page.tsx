'use client';

import { ArrowRight, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { ServiceStatusIcon, statusServices, statusUpdates } from '@/components/status/workflow-progress';

export default function StatusPage() {
  const router = useRouter();

  return (
  <main className="min-h-screen bg-[var(--tp-card-row)] text-white">
  <div className="mx-auto flex min-h-screen w-full max-w-[1500px] flex-col px-5 py-6 md:px-8 lg:px-10">
  <header className="flex flex-col gap-4 rounded-[28px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06] md:flex-row md:items-center md:justify-between">
  <button onClick={() => router.push('/')} className="flex items-center gap-3 text-left">
  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0d919c]/20 text-[#12d7e6]">
  <ShieldCheck size={24} />
  </div>
  <div>
  <p className="text-xs font-black uppercase tracking-[0.24em] text-[#12d7e6]">TPOMS Tanzania</p>
  <h1 className="text-lg font-black text-white">Status & Progress Center</h1>
  </div>
  </button>

  <div className="flex flex-wrap gap-3">
  <button
  onClick={() => router.push('/public-listings')}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)]" > Public Listings
  </button>
  <button
  onClick={() => router.push('/')}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0aa6b3]" > Login
  <ArrowRight size={16} />
  </button>
  </div>
  </header>

  <section className="mt-8 grid gap-8 xl:grid-cols-[1.05fr_0.95fr]">
  <div className="overflow-hidden rounded-[32px] bg-[var(--tp-card-surface)] ring-1 ring-white/[0.06]">
  <div className="relative p-7 md:p-10">
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(13,145,156,0.34),transparent_44%)]" />
  <div className="relative z-10">
  <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-4 py-2 text-xs font-black uppercase tracking-[0.18em] text-emerald-300 ring-1 ring-emerald-500/20">
  <CheckCircle2 size={15} />
  All systems operational
  </div>

  <h2 className="mt-8 max-w-3xl text-4xl font-black leading-tight text-white md:text-6xl">
  Transparent TPOMS service status and workflow updates.
  </h2>
  <p className="mt-5 max-w-2xl text-base leading-8 text-[#9ca3af]">
  Keep tenants, landlords, officers and stakeholders in the loop. TPOMS status pages show system health, workflow progress and verified operational updates in one clean place.
  </p>

  <div className="mt-8 grid gap-4 md:grid-cols-3">
  <StatusMetric label="Services" value={statusServices.length} />
  <StatusMetric label="Incidents" value="0" />
  <StatusMetric label="Mode" value="Live" />
  </div>
  </div>
  </div>
  </div>

  <div className="rounded-[32px] bg-[var(--tp-card-surface)] p-6 ring-1 ring-white/[0.06] md:p-7">
  <div className="flex items-center justify-between gap-4">
  <div>
  <p className="text-xs font-black uppercase tracking-[0.18em] text-[#12d7e6]">System status</p>
  <h3 className="mt-2 text-2xl font-black text-white">Fully operational</h3>
  </div>
  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-300 ring-1 ring-emerald-500/20">
  <CheckCircle2 size={28} />
  </div>
  </div>

  <div className="mt-6 overflow-hidden rounded-[22px] border border-white/[0.06] bg-[var(--tp-card-row)]">
  {statusServices.map((service) => (
  <div key={service.name} className="flex items-start gap-4 border-b border-white/[0.05] px-5 py-4 last:border-b-0">
  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-300">
  <ServiceStatusIcon />
  </div>
  <div className="min-w-0">
  <div className="flex flex-wrap items-center gap-2">
  <p className="font-black text-white">{service.name}</p>
  <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-emerald-300">
  {service.status}
  </span>
  </div>
  <p className="mt-1 text-sm leading-6 text-[#9ca3af]">{service.detail}</p>
  </div>
  </div>
  ))}
  </div>
  </div>
  </section>

  <section className="mt-8 rounded-[32px] bg-[var(--tp-card-surface)] p-6 ring-1 ring-white/[0.06] md:p-8">
  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
  <div>
  <p className="text-xs font-black uppercase tracking-[0.18em] text-[#12d7e6]">Latest updates</p>
  <h3 className="mt-2 text-2xl font-black text-white">Operational timeline</h3>
  </div>
  <div className="inline-flex items-center gap-2 rounded-full bg-[#0d919c]/15 px-4 py-2 text-xs font-black uppercase tracking-[0.12em] text-[#12d7e6]">
  <RefreshCw size={15} />
  Live monitoring
  </div>
  </div>

  <div className="mt-7 space-y-4">
  {statusUpdates.map((update, index) => (
  <div key={`${update.title}-${index}`} className="relative rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex gap-4">
  <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${update.state === 'complete' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-[#0d919c]/20 text-[#12d7e6]'}`}>
  <CheckCircle2 size={19} />
  </div>
  <div>
  <div className="flex flex-wrap items-center gap-2">
  <p className="font-black text-white">{update.label}</p>
  <span className="text-sm font-bold text-[#9ca3af]">{update.time}</span>
  </div>
  <h4 className="mt-2 text-lg font-black text-white">{update.title}</h4>
  <p className="mt-2 max-w-4xl text-sm leading-7 text-[#9ca3af]">{update.detail}</p>
  </div>
  </div>
  </div>
  ))}
  </div>
  </section>
  </div>
  </main>
  );
}

function StatusMetric({ label, value }: { label: string; value: string | number }) {
  return (
  <div className="rounded-[20px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.05]">
  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#9ca3af]">{label}</p>
  <h3 className="mt-3 text-3xl font-black text-white">{value}</h3>
  </div>
  );
}
