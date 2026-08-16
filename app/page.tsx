'use client';

import { useRouter } from 'next/navigation';
import type { CSSProperties, FormEvent } from 'react';
import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Globe2,
  Home,
  Landmark,
  Loader2,
  LockKeyhole,
  Mail,
  MapPinned,
  Network,
  RadioTower,
  ShieldCheck,
  Sparkles,
  UserRound,
  UsersRound,
  XCircle,
  Zap,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { saveAuth, type LoginResponse } from '@/lib/auth';

type DemoCredential = {
  label: string;
  email: string;
  password: string;
  tone: string;
};

const demoCredentials: DemoCredential[] = [
  {
  label: 'Super Admin',
  email: 'superadmin@tpoms.go.tz',
  password: 'Admin@2026',
  tone: 'National control',
  },
  {
  label: 'Landlord',
  email: 'landlord@tpoms.go.tz',
  password: 'Admin@2026',
  tone: 'Property owner',
  },
  {
  label: 'Tenant',
  email: 'tenant@tpoms.go.tz',
  password: 'Admin@2026',
  tone: 'Public user',
  },
];

const capabilityCards = [
  {
  title: 'Verified Property Registry',
  description: 'Approved landlords, properties, units and GIS-ready address records.',
  icon: Building2,
  metric: '1,685',
  label: 'Units',
  },
  {
  title: 'Tenant Occupancy Flow',
  description: 'Requests, automated clearance, landlord approval and payment-gated occupancy.',
  icon: UsersRound,
  metric: 'Auto',
  label: 'Clearance',
  },
  {
  title: 'Revenue Assurance',
  description: 'Rent cycles, WHT preview, council levy, payment evidence and reconciliation.',
  icon: CreditCard,
  metric: 'WHT',
  label: 'Levy',
  },
  {
  title: 'GIS & Compliance Insight',
  description: 'Ward, street, property mapping, inspection workflow and compliance alerts.',
  icon: MapPinned,
  metric: 'Live',
  label: 'GIS',
  },
];

const liveSignals = [
  { label: 'Public listing verified', value: 'Azania Business Centre', status: 'Approved' },
  { label: 'Rental request submitted', value: 'Tenant screening triggered', status: 'Auto check' },
  { label: 'Payment intelligence', value: 'Rent, WHT and levy preview', status: 'Ready' },
  { label: 'Occupancy registry', value: 'Payment-confirmed residence', status: 'Traceable' },
];

const roleHighlights = [
  { icon: Landmark, label: 'Government', text: 'National oversight, policy reporting and audit control.' },
  { icon: Building2, label: 'Landlords', text: 'Property, units, listings, requests and payment visibility.' },
  { icon: UserRound, label: 'Tenants', text: 'Verified homes, request status, payment and occupancy records.' },
];

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState('superadmin@tpoms.go.tz');
  const [password, setPassword] = useState('Admin@2026');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const normalizedEmail = useMemo(() => email.trim().toLowerCase(), [email]);

  function applyDemoCredential(credential: DemoCredential) {
  setEmail(credential.email);
  setPassword(credential.password);
  setError('');
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  setError('');
  setLoading(true);

  try {
  const response = await apiFetch<LoginResponse>('/auth/login', {
  method: 'POST',
  body: JSON.stringify({
  email: normalizedEmail,
  password,
  }),
  });

  saveAuth(response);

  const user = response?.user as { mustChangePassword?: boolean } | undefined;

  if (user?.mustChangePassword === true) {
  router.replace('/change-password');
  return;
  }

  router.replace('/dashboard');
  } catch (err) {
  setError(err instanceof Error ? err.message : 'Login failed. Please check your credentials.');
  } finally {
  setLoading(false);
  }
  }

  return (
  <main className="relative min-h-screen overflow-hidden bg-[#070908] text-slate-100">
  <style jsx global>{`
  html,
  body {
  background: #070908;
  color-scheme: dark;
  }

  input,
  textarea,
  select {
  color-scheme: dark;
  }

  input:-webkit-autofill,
  input:-webkit-autofill:hover,
  input:-webkit-autofill:focus {
  -webkit-text-fill-color: #f8fafc !important;
  caret-color: #f8fafc !important;
  -webkit-box-shadow: 0 0 0 1000px #111514 inset !important;
  box-shadow: 0 0 0 1000px #111514 inset !important;
  border-color: rgba(34, 211, 238, 0.32) !important;
  transition: background-color 999999s ease-out 0s !important;
  }

  @keyframes tpoms-fade-up {
  0% { opacity: 0; transform: translateY(18px) scale(.985); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
  }

  @keyframes tpoms-slow-pan {
  0% { transform: translate3d(-1.5%, -1%, 0) scale(1); }
  50% { transform: translate3d(1.5%, 1%, 0) scale(1.035); }
  100% { transform: translate3d(-1.5%, -1%, 0) scale(1); }
  }

  @keyframes tpoms-gradient-shift {
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
  }

  @keyframes tpoms-scan {
  0% { transform: translateY(-110%); opacity: 0; }
  15% { opacity: 1; }
  80% { opacity: 1; }
  100% { transform: translateY(110%); opacity: 0; }
  }

  @keyframes tpoms-orbit {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
  }

  @keyframes tpoms-pulse-glow {
  0%, 100% { opacity: .48; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.08); }
  }

  @keyframes tpoms-road {
  0% { transform: translateX(-20%); opacity: 0; }
  25% { opacity: .85; }
  75% { opacity: .85; }
  100% { transform: translateX(20%); opacity: 0; }
  }

  .tpoms-fade-up { animation: tpoms-fade-up .72s cubic-bezier(.16,1,.3,1) both; }
  .tpoms-delay-1 { animation-delay: .06s; }
  .tpoms-delay-2 { animation-delay: .12s; }
  .tpoms-delay-3 { animation-delay: .18s; }
  .tpoms-delay-4 { animation-delay: .24s; }
  .tpoms-delay-5 { animation-delay: .30s; }

  .tpoms-grid-bg {
  background-image:
  linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px),
  linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px);
  background-size: 44px 44px;
  }

  .tpoms-hero-visual {
  animation: tpoms-slow-pan 16s ease-in-out infinite;
  }

  .tpoms-primary-cta {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background-size: 220% 220%;
  animation: tpoms-gradient-shift 4.5s ease infinite;
  }

  .tpoms-primary-cta::before {
  content: '';
  position: absolute;
  inset: 1px;
  z-index: -1;
  border-radius: inherit;
  background: linear-gradient(135deg, #19d3e8, #12b8a6 58%, #a7f06f);
  }

  .tpoms-glass-card {
  background:
  linear-gradient(135deg, rgba(255,255,255,.085), rgba(255,255,255,.028)),
  radial-gradient(circle at 12% 18%, rgba(34,211,238,.12), transparent 34%),
  radial-gradient(circle at 88% 84%, rgba(167,243,208,.08), transparent 36%);
  box-shadow: 0 34px 110px rgba(0,0,0,.46), inset 0 1px 0 rgba(255,255,255,.08);
  backdrop-filter: blur(24px);
  }

  .tpoms-login-border {
  position: relative;
  isolation: isolate;
  }

  .tpoms-login-border::before {
  content: '';
  position: absolute;
  inset: -1px;
  border-radius: 34px;
  z-index: -1;
  background: conic-gradient(from 180deg, transparent, rgba(34,211,238,.44), rgba(20,184,166,.18), rgba(220,252,231,.18), transparent 72%);
  animation: tpoms-orbit 10s linear infinite;
  }

  .tpoms-login-border::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 33px;
  z-index: -1;
  background: #111514;
  }

  .tpoms-scan-line {
  position: absolute;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(34,211,238,.7), transparent);
  box-shadow: 0 0 24px rgba(34,211,238,.45);
  animation: tpoms-scan 4.8s ease-in-out infinite;
  }

  .tpoms-live-dot { animation: tpoms-pulse-glow 2.25s ease-in-out infinite; }
  .tpoms-road-light { animation: tpoms-road 5.8s ease-in-out infinite; }
  `}</style>

  <div className="pointer-events-none absolute inset-0 overflow-hidden">
  <div className="tpoms-grid-bg absolute inset-0 opacity-[0.42]" />
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_8%,rgba(34,211,238,0.16),transparent_28%),radial-gradient(circle_at_84%_18%,rgba(132,204,22,0.10),transparent_26%),linear-gradient(to_bottom,rgba(7,9,8,0.30),rgba(7,9,8,0.96))]" />
  <div className="absolute -left-48 top-16 h-[38rem] w-[38rem] rounded-full bg-cyan-400/10 blur-3xl" />
  <div className="absolute -right-56 bottom-0 h-[44rem] w-[44rem] rounded-full bg-emerald-400/10 blur-3xl" />
  <div className="absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-300/[0.06] blur-3xl" />
  <div className="absolute bottom-0 left-0 right-0 h-[34vh] bg-[linear-gradient(to_top,rgba(2,5,4,.96),rgba(6,15,13,.62),transparent)]" />
  <div className="absolute bottom-[10%] left-[8%] right-[8%] h-px overflow-hidden bg-cyan-200/10">
  <div className="tpoms-road-light h-full w-1/2 bg-gradient-to-r from-transparent via-cyan-300/70 to-transparent" />
  </div>
  </div>

  <section className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1440px] flex-col px-5 py-6 sm:px-8 lg:px-10 xl:px-12">
  <header className="tpoms-fade-up flex items-center justify-between gap-5">
  <div className="flex items-center gap-3">
  <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-cyan-300 via-teal-400 to-emerald-300 text-sm font-black tracking-wide text-[#021111] shadow-[0_22px_70px_rgba(20,184,166,.28)]">
  TP
  </div>
  <div>
  <div className="text-2xl font-black tracking-[0.12em] text-white">TPOMIS</div>
  <div className="text-xs font-semibold tracking-[0.04em] text-slate-500">National Occupancy Intelligence Platform</div>
  </div>
  </div>

  <div className="hidden items-center gap-3 lg:flex">
  <a
  href="/tz-public-listings"
  target="_blank"
  rel="noopener noreferrer"
  className="rounded-full border border-white/[0.08] bg-white/[0.035] px-5 py-2.5 text-sm font-bold text-slate-300 transition hover:border-cyan-300/30 hover:bg-cyan-300/10 hover:text-white" > Public Listings
  </a>
  <div className="flex items-center gap-2 rounded-full border border-emerald-300/15 bg-emerald-300/[0.07] px-4 py-2.5 text-xs font-black uppercase tracking-[0.18em] text-emerald-200/80">
  <span className="tpoms-live-dot h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_18px_rgba(110,231,183,.8)]" />
  Secure Access
  </div>
  </div>
  </header>

  <div className="grid flex-1 items-center gap-9 py-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(420px,.85fr)] lg:py-12 xl:gap-12">
  <section className="min-w-0">
  <div className="tpoms-fade-up tpoms-delay-1 mb-6 inline-flex items-center gap-2 rounded-full border border-cyan-300/15 bg-white/[0.045] px-4 py-2 text-[11px] font-black uppercase tracking-[0.18em] text-slate-400 shadow-[0_20px_80px_rgba(0,0,0,.3)] backdrop-blur-xl">
  <Sparkles size={15} className="text-cyan-300" />
  Government-ready rental operating system
  </div>

  <h1 className="tpoms-fade-up tpoms-delay-2 max-w-4xl text-4xl font-black leading-[1.02] tracking-[-0.055em] text-white sm:text-5xl xl:text-6xl">
  One national platform for
  <span className="block bg-gradient-to-r from-cyan-200 via-teal-300 to-lime-200 bg-clip-text text-transparent">
  trusted occupancy control.
  </span>
  </h1>

  <p className="tpoms-fade-up tpoms-delay-3 mt-6 max-w-2xl text-base font-medium leading-8 text-slate-400 sm:text-lg">
  Verified public listings, tenant clearance, landlord approval, payment confirmation, GIS mapping, compliance alerts and audit-ready movement history - all in one secure enterprise workspace.
  </p>

  <div className="tpoms-fade-up tpoms-delay-4 mt-8 flex flex-col gap-3 sm:flex-row">
  <a
  href="/tz-public-listings"
  target="_blank"
  rel="noopener noreferrer"
  className="tpoms-primary-cta group inline-flex h-14 items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-cyan-300 via-teal-300 to-lime-200 px-7 text-sm font-black text-[#021111] shadow-[0_30px_90px_rgba(34,211,238,.26)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_36px_110px_rgba(34,211,238,.38)]" > Browse verified houses
  <ArrowRight size={18} className="transition group-hover:translate-x-1" />
  </a>
  <a
  href="#secure-login"
  className="inline-flex h-14 items-center justify-center rounded-2xl border border-white/[0.09] bg-white/[0.045] px-7 text-sm font-black text-white shadow-[0_24px_80px_rgba(0,0,0,.28)] transition duration-300 hover:-translate-y-1 hover:border-cyan-300/25 hover:bg-white/[0.075]" > Continue to secure login
  </a>
  </div>

  <section className="tpoms-fade-up tpoms-delay-5 mt-10 grid gap-4 sm:grid-cols-3">
  {roleHighlights.map((item) => {
  const Icon = item.icon;

  return (
  <article key={item.label} className="rounded-[24px] border border-white/[0.07] bg-white/[0.045] p-4 shadow-[0_26px_90px_rgba(0,0,0,.3)] backdrop-blur-xl">
  <div className="mb-4 grid h-11 w-11 place-items-center rounded-2xl border border-cyan-300/10 bg-cyan-300/[0.08] text-cyan-300">
  <Icon size={20} />
  </div>
  <h2 className="text-sm font-black text-white">{item.label}</h2>
  <p className="mt-2 text-xs font-medium leading-5 text-slate-500">{item.text}</p>
  </article>
  );
  })}
  </section>


  </section>

  <aside id="secure-login" className="tpoms-fade-up tpoms-delay-3 relative">
  <div className="tpoms-hero-visual pointer-events-none absolute -inset-8 rounded-[42px] bg-[radial-gradient(circle_at_22%_18%,rgba(34,211,238,.17),transparent_34%),radial-gradient(circle_at_90%_72%,rgba(132,204,22,.12),transparent_32%)] blur-2xl" />

  <div className="tpoms-login-border relative rounded-[34px] p-[1px]">
  <div className="tpoms-glass-card relative overflow-hidden rounded-[33px] border border-white/[0.075] p-5 sm:p-6">
  <div className="tpoms-scan-line" />

  <div className="mb-6 flex items-start justify-between gap-4">
  <div>
  <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/15 bg-cyan-300/[0.07] px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-cyan-100/80">
  <ShieldCheck size={14} />
  Secure Gateway
  </div>
  <h2 className="mt-5 text-3xl font-black tracking-[-0.045em] text-white sm:text-4xl">Login to TPOMIS</h2>
  <p className="mt-2 text-sm font-medium leading-6 text-slate-500">Authorized access for government, landlord and tenant operations.</p>
  </div>
  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-cyan-300 to-teal-400 text-[#021111] shadow-[0_20px_70px_rgba(34,211,238,.25)]">
  <LockKeyhole size={24} />
  </div>
  </div>

  <form onSubmit={handleLogin} className="space-y-5">
  {error && (
  <div className="flex items-start gap-3 rounded-2xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm font-bold leading-6 text-red-200">
  <XCircle size={18} className="mt-0.5 shrink-0" />
  <span>{error}</span>
  </div>
  )}

  <label className="block space-y-2.5">
  <span className="text-[11px] font-black uppercase tracking-[0.22em] text-slate-500">Email Address</span>
  <div className="group relative">
  <Mail className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-600 transition group-focus-within:text-cyan-300" size={19} />
  <input
  value={email}
  onChange={(event) => setEmail(event.target.value)}
  type="email"
  autoComplete="email"
  placeholder="superadmin@tpoms.go.tz"
  className="h-14 w-full rounded-[18px] border border-white/[0.08] bg-[#0d1110]/80 px-14 text-[15px] font-semibold text-slate-50 outline-none transition placeholder:text-slate-700 focus:border-cyan-300/45 focus:bg-[#111817] focus:shadow-[0_0_0_4px_rgba(34,211,238,0.07)]"
  />
  </div>
  </label>

  <label className="block space-y-2.5">
  <span className="text-[11px] font-black uppercase tracking-[0.22em] text-slate-500">Password</span>
  <div className="group relative">
  <LockKeyhole className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-600 transition group-focus-within:text-cyan-300" size={19} />
  <input
  value={password}
  onChange={(event) => setPassword(event.target.value)}
  type={showPassword ? 'text' : 'password'}
  autoComplete="current-password"
  placeholder="Enter password"
  className="h-14 w-full rounded-[18px] border border-white/[0.08] bg-[#0d1110]/80 px-14 pr-16 text-[15px] font-semibold text-slate-50 outline-none transition placeholder:text-slate-700 focus:border-cyan-300/45 focus:bg-[#111817] focus:shadow-[0_0_0_4px_rgba(34,211,238,0.07)]"
  />
  <button
  type="button"
  onClick={() => setShowPassword((current) => !current)}
  className="absolute right-4 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-slate-600 transition hover:bg-white/[0.05] hover:text-cyan-300"
  aria-label={showPassword ? 'Hide password' : 'Show password'} > {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
  </button>
  </div>
  </label>

  <button
  type="submit"
  disabled={loading || !normalizedEmail || !password}
  className="tpoms-primary-cta mt-2 flex h-14 w-full items-center justify-center gap-3 rounded-[18px] bg-gradient-to-r from-cyan-300 via-teal-300 to-lime-200 px-5 text-sm font-black uppercase tracking-[0.08em] text-[#021111] shadow-[0_26px_75px_rgba(34,211,238,.28)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_32px_95px_rgba(34,211,238,.38)] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0" > {loading ? <Loader2 size={19} className="animate-spin" /> : <ShieldCheck size={19} />}
  {loading ? 'Authenticating...' : 'Access Dashboard'}
  </button>
  </form>

  <div className="mt-5 rounded-[22px] border border-white/[0.07] bg-black/20 p-3">
  <div className="grid gap-2 sm:grid-cols-3">
  {demoCredentials.map((credential) => (
  <button
  key={credential.label}
  type="button"
  onClick={() => applyDemoCredential(credential)}
  className={`rounded-2xl border px-3 py-3 text-left transition hover:-translate-y-0.5 ${normalizedEmail === credential.email ? 'border-cyan-300/35 bg-cyan-300/[0.09]' : 'border-white/[0.06] bg-white/[0.035] hover:border-cyan-300/20 hover:bg-white/[0.055]'}`} > <span className="block text-xs font-black text-white">{credential.label}</span>
  <span className="mt-1 block text-[10px] font-semibold text-slate-500">{credential.tone}</span>
  </button>
  ))}
  </div>
  </div>

  <a
  href="/tz-public-listings"
  target="_blank"
  rel="noopener noreferrer"
  className="mt-5 flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.035] text-sm font-bold text-slate-400 transition hover:border-cyan-300/20 hover:bg-white/[0.06] hover:text-white" > <Home size={17} />
  Open public rental portal
  <ChevronRight size={16} />
  </a>
  </div>
  </div>

  
  </aside>
  </div>



  <footer className="tpoms-fade-up tpoms-delay-5 flex flex-col items-center justify-between gap-3 border-t border-white/[0.06] py-5 text-xs font-semibold text-slate-600 sm:flex-row">
  <span>© 2026 TPOMIS. Tenant, Property & Occupancy Management Information System.</span>
  <span className="inline-flex items-center gap-2">
  <BarChart3 size={15} /> Revenue assurance - GIS - Compliance - Occupancy intelligence
  </span>
  </footer>
  </section>
  </main>
  );
}
