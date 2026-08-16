'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Building2,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  FileBarChart,
  Home,
  LayoutDashboard,
  LogOut,
  MapPinned,
  ShieldAlert,
  ShieldCheck,
  Users,
  UserCog,
  UserRound,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

import { clearAuth, type AuthUser } from '@/lib/auth';
import { getMenuForRole } from '@/lib/rbac/permissions';
import { getLanguage, translateMenuLabel, translateStaticText, t as translate, type Language } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';

type Props = {
  user?: AuthUser | null;
  activePath?: string;
  collapsed?: boolean;
  onToggle?: () => void;
};

function iconFor(label: string) {
  const normalized = label.toLowerCase();
  if (normalized.includes('dashboard')) return <LayoutDashboard size={16} />;
  if (normalized.includes('workbench')) return <Building2 size={16} />;
  if (normalized.includes('available')) return <Home size={16} />;
  if (normalized.includes('rental')) return <ClipboardList size={16} />;
  if (normalized.includes('payment')) return <CreditCard size={16} />;
  if (normalized.includes('occupancy')) return <Home size={16} />;
  if (normalized.includes('propert')) return <Building2 size={16} />;
  if (normalized.includes('landlord')) return <UserRound size={16} />;
  if (normalized.includes('tenant')) return <Users size={16} />;
  if (normalized.includes('compliance')) return <ShieldAlert size={16} />;
  if (normalized.includes('inspection')) return <ShieldCheck size={16} />;
  if (normalized.includes('notification')) return <Bell size={16} />;
  if (normalized.includes('gis') || normalized.includes('location')) return <MapPinned size={16} />;
  if (normalized.includes('report') || normalized.includes('audit')) return <FileBarChart size={16} />;
  if (normalized.includes('officer') || normalized.includes('role') || normalized.includes('user')) return <UserCog size={16} />;
  return <CalendarCheck size={16} />;
}

export function TpomsSidebar({ user, activePath, collapsed = false, onToggle }: Props) {
  const router = useRouter();
  const [language, setLanguage] = useState<Language>('en');

  useEffect(() => {
  setLanguage(getLanguage());

  function handleLanguageChanged(event: Event) {
  const detail = (event as CustomEvent<{ language?: Language }>).detail;
  setLanguage(detail?.language === 'sw' ? 'sw' : 'en');
  }

  window.addEventListener('tpoms:language-changed', handleLanguageChanged);
  return () => window.removeEventListener('tpoms:language-changed', handleLanguageChanged);
  }, []);

  const menuItems = useMemo(() => (user ? getMenuForRole(user.role, activePath) : []), [activePath, user?.role]);
  const displayMenuItems = useMemo(
  () => menuItems.map((item) => ({ ...item, displayLabel: translateMenuLabel(language, item.label, item.path) })),
  [language, menuItems],
  );
  const roleLabel = translateStaticText(language, user?.role || '');

  if (!user) return null;

  function logout() {
  clearAuth();
  router.replace('/');
  }

  return (
  <aside
  className={`hidden shrink-0 border-r border-white/5 bg-[var(--tp-control-surface)] py-3 text-white transition-all duration-300 ease-in-out xl:block ${
  collapsed ? 'w-[70px] px-2' : 'w-[220px] px-2.5'
  }`} > <div className="flex h-full min-h-screen flex-col">
  <div className={`relative flex items-center ${collapsed ? 'justify-center' : 'justify-between'}`}>
  <div className="flex min-w-0 items-center gap-2">
  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[10px] bg-[#0d919c]/15 text-sm font-black text-[#18c4d2]">
  TP
  </div>

  {!collapsed && (
  <div className="min-w-0">
  <h1 className="truncate text-[15px] font-black tracking-[0.08em]">TPOMS</h1>
  <p className="truncate text-[9px] text-[#999]">{translate(language, 'governmentPlatform')}</p>
  </div>
  )}
  </div>

  {onToggle && (
  <button
  type="button"
  aria-label={collapsed ? translate(language, 'openSidebar') : translate(language, 'closeSidebar')}
  onClick={onToggle}
  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/5 text-white transition hover:bg-white/10 ${
  collapsed ? 'absolute -right-8 top-0 shadow-xl' : ''
  }`} > {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
  </button>
  )}
  </div>

  <nav className="mt-2 flex flex-1 flex-col gap-0 overflow-y-auto pr-0.5">
  {displayMenuItems.map((item) => (
  <Link
  key={item.path}
  href={item.path}
  prefetch={false}
  title={item.displayLabel}
  className={`flex items-center rounded-[10px] py-[3px] text-[11.5px] font-semibold transition ${
  collapsed ? 'justify-center px-1' : 'justify-between px-[6px]'
  } ${
  item.active
  ? 'bg-[var(--tp-control-surface)] text-[#18c4d2]'
  : 'text-[#c4c4c4] hover:bg-[var(--tp-control-hover)] hover:text-white'
  }`} > <span className={`flex min-w-0 items-center ${collapsed ? 'justify-center' : 'gap-1.5'}`}>
  <span
  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] ${
  item.active ? 'bg-[#0d919c] text-white' : 'bg-[var(--tp-control-surface)] text-[#b8b8b8]'
  }`} > <span className="scale-[0.74]">{iconFor(item.label)}</span>
  </span>
  {!collapsed && <span className="truncate leading-none">{item.displayLabel}</span>}
  </span>
  {!collapsed && <ChevronRight size={10} className="opacity-35" />}
  </Link>
  ))}
  </nav>

  <div className={collapsed ? 'p-0 pt-1' : 'pt-1'}>
  {collapsed ? (
  <button
  type="button"
  onClick={logout}
  title={translate(language, 'logout')}
  className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-500/10 text-red-300 transition hover:bg-red-500/15" > <LogOut size={14} />
  </button>
  ) : (
  <div className="rounded-[14px] border border-white/5 bg-[var(--tp-card-row)] p-2">
  <div className="truncate text-[11px] font-black uppercase tracking-[0.08em] text-white">
  {user.fullName || user.email}
  </div>
  <div className="mt-0.5 truncate text-[9px] font-bold text-[#18c4d2]">{roleLabel}</div>
  <button
  onClick={logout}
  className="mt-1.5 flex h-7 w-full items-center justify-center gap-2 rounded-[14px] bg-red-500/10 px-3 text-[11px] font-black text-red-300 transition hover:bg-red-500/15" > <LogOut size={14} />
  {translate(language, 'logout')}
  </button>
  </div>
  )}
  </div>
  </div>
  </aside>
  );
}
