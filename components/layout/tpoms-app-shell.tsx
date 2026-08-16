'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Bell,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Home,
  LayoutDashboard,
  LogOut,
  MapPinned,
  MessageSquare,
  Search,
  Settings,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';

import { apiFetch } from '@/lib/api';
import { clearAuth, type AuthUser } from '@/lib/auth';
import { getNotificationsSocket } from '@/lib/socket';
import { getMenuForRole } from '@/lib/rbac/permissions';
import { useIdleLogout } from '@/hooks/use-idle-logout';
import { TpomsAutoTranslator } from '@/components/i18n/tpoms-auto-translator';
import {
  getLanguage,
  languageOptions,
  saveLanguage,
  t as translate,
  translateMenuLabel,
  applyStaticTranslations,
  translateStaticText,
  type Language,
} from '@/lib/i18n';

type Props = {
  user?: AuthUser | null;
  activePath?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
};

type AppearanceMode = 'dark' | 'light' | 'system';

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  status: string;
  channel?: string;
  type?: string;
  entityType?: string;
  entityId?: string;
  createdAt: string;
  metadata?: Record<string, any> | null;
};

type NotificationStats = {
  pending?: number;
  sent?: number;
  failed?: number;
  read?: number;
  total?: number;
};

type CalendarEventItem = {
  id: string;
  title: string;
  description: string;
  date: string;
  type: 'MOVE_OUT' | 'MOVE_IN' | 'PAYMENT' | 'REQUEST' | 'NOTICE' | 'SYSTEM';
  status?: string;
  path?: string;
};

type MessagePreview = {
  id: string;
  sender: string;
  text: string;
  time: string;
  unread?: boolean;
};

const fallbackMessages: MessagePreview[] = [
  {
  id: 'fallback-1',
  sender: 'Compliance Officer',
  text: 'Please verify the latest occupancy records.',
  time: '5 min ago',
  unread: true,
  },
  {
  id: 'fallback-2',
  sender: 'Revenue Team',
  text: 'TRA withholding reconciliation completed.',
  time: '28 min ago',
  },
  {
  id: 'fallback-3',
  sender: 'Field Inspector',
  text: 'New GIS mapping uploaded for Ubungo.',
  time: '1 hr ago',
  },
];

export function TpomsAppShell({
  user,
  activePath = '/dashboard',
  title,
  subtitle,
  actions,
  children,
}: Props) {
  const router = useRouter();
  const shellTranslationRef = useRef<HTMLDivElement | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [showNotifications, setShowNotifications] = useState(false);
  const [showMessages, setShowMessages] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [appearance, setAppearance] = useState<AppearanceMode>('dark');
  const [language, setLanguage] = useState<Language>('en');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationStats, setNotificationStats] = useState<NotificationStats>({});
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [messagePreviews, setMessagePreviews] = useState<MessagePreview[]>([]);
  const [messageUnreadCount, setMessageUnreadCount] = useState(0);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [loadingCalendar, setLoadingCalendar] = useState(false);

  const notificationButtonRef = useRef<HTMLButtonElement | null>(null);
  const messageButtonRef = useRef<HTMLButtonElement | null>(null);

  const menuItems = useMemo(
  () => (user ? getMenuForRole(user.role, activePath) : []),
  [activePath, user?.role],
  );

  const displayMenuItems = useMemo(
  () =>
  menuItems.map((item) => ({
  ...item,
  displayLabel: translateMenuLabel(language, item.label, item.path),
  })),
  [language, menuItems],
  );

  const st = useCallback((value: string) => translateStaticText(language, value), [language]);


  useEffect(() => {
  setLanguage(getLanguage());

  function handleLanguageChanged(event: Event) {
  const detail = (event as CustomEvent<{ language?: Language }>).detail;
  setLanguage(detail?.language === 'sw' ? 'sw' : 'en');
  }

  window.addEventListener('tpoms:language-changed', handleLanguageChanged);

  return () => window.removeEventListener('tpoms:language-changed', handleLanguageChanged);
  }, []);


  useEffect(() => {
  const root = shellTranslationRef.current;
  if (!root) return;

  let frame = 0;
  const run = () => {
  window.cancelAnimationFrame(frame);
  frame = window.requestAnimationFrame(() => applyStaticTranslations(root, language));
  };

  run();
  const observer = new MutationObserver(run);
  observer.observe(root, {
  childList: true,
  subtree: true,
  characterData: true,
  attributes: true,
  attributeFilter: ['placeholder', 'title', 'aria-label'],
  });

  return () => {
  window.cancelAnimationFrame(frame);
  observer.disconnect();
  };
  }, [language]);

  useEffect(() => {
  const saved = window.localStorage.getItem('tpoms:appearance') as AppearanceMode | null;
  const initial = saved === 'light' || saved === 'system' || saved === 'dark' ? saved : 'dark';

  setAppearance(initial);
  applyTpomsAppearance(initial);

  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const listener = () => {
  const mode = (window.localStorage.getItem('tpoms:appearance') as AppearanceMode | null) || 'dark';
  if (mode === 'system') applyTpomsAppearance(mode);
  };

  media.addEventListener?.('change', listener);

  return () => media.removeEventListener?.('change', listener);
  }, []);

  useEffect(() => {
  loadNotifications();

  const messageTimer = window.setTimeout(() => {
  loadMessagePreviews();
  }, 450);

  const calendarTimer = window.setTimeout(() => {
  loadCalendarEvents(false);
  }, 1400);

  const interval = window.setInterval(() => {
  loadNotifications();
  loadMessagePreviews();
  loadCalendarEvents(false);
  }, 60000);

  return () => {
  window.clearTimeout(messageTimer);
  window.clearTimeout(calendarTimer);
  window.clearInterval(interval);
  };
  }, []);

  useEffect(() => {
  if (!user || menuItems.length === 0) return;

  const routes = Array.from(
  new Set(
  menuItems
  .map((item) => item.path)
  .filter((path) => path && path !== activePath),
  ),
  ).slice(0, 14);

  const timers = routes.map((path, index) =>
  window.setTimeout(() => {
  try {
  router.prefetch(path);
  } catch {
  // Next dev/prod prefetch should never block navigation.
  }
  }, 800 + index * 220),
  );

  return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [activePath, menuItems, router, user]);


  useEffect(() => {
  const socket = getNotificationsSocket();

  if (!socket) return;

  function handleRealtimeNotification() {
  loadNotifications();
  }

  socket.on('notification.created', handleRealtimeNotification);

  socket.on('notifications.changed', handleRealtimeNotification);

  return () => {
  socket.off('notification.created', handleRealtimeNotification);
  socket.off('notifications.changed', handleRealtimeNotification);
  };
  }, []);

  const logout = useCallback(() => {
  clearAuth();
  router.replace('/');
  }, [router]);

  const {
  showIdleWarning,
  idleRemainingSeconds,
  stayLoggedIn,
  logoutNow,
  timeoutMinutes,
  } = useIdleLogout({
  enabled: Boolean(user),
  role: user?.role,
  onLogout: logout,
  });

  if (!user) return null;

  const unreadFromList = notifications.filter((item) => isPendingNotification(item)).length;
  const unreadCount = Math.max(Number(notificationStats.pending || 0), unreadFromList);
  const upcomingCalendarCount = calendarEvents.filter((event) => isTodayOrFuture(event.date)).length;

  async function loadNotifications() {
  try {
  setLoadingNotifications(true);

  const [itemsPayload, stats] = await Promise.all([
  apiFetch<any>('/notifications?limit=8'),
  apiFetch<NotificationStats>('/notifications/stats'),
  ]);

  setNotifications(normalizeNotificationsPayload(itemsPayload).slice(0, 8));
  setNotificationStats(stats || {});
  } catch {
  setNotifications([]);
  setNotificationStats({});
  } finally {
  setLoadingNotifications(false);
  }
  }

  async function markNotificationRead(id: string) {
  try {
  await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
  await loadNotifications();
  } catch {
  // keep UI stable
  }
  }

  async function loadCalendarEvents(showLoading = true) {
  try {
  if (showLoading) setLoadingCalendar(true);

  const results = await Promise.allSettled([
  apiFetch<any>('/occupancy/my'),
  apiFetch<any>('/occupancy?scope=my'),
  apiFetch<any>('/dashboard/tenant-overview'),
  apiFetch<NotificationItem[]>('/notifications'),
  ]);

  const payloads = results
  .filter((result): result is PromiseFulfilledResult<any> => result.status === 'fulfilled')
  .map((result) => result.value);

  setCalendarEvents(buildCalendarEvents(payloads));
  } catch {
  setCalendarEvents([]);
  } finally {
  if (showLoading) setLoadingCalendar(false);
  }
  }

  async function loadMessagePreviews() {
  try {
  setLoadingMessages(true);

  const response = await apiFetch<{
  unread: number;
  items: MessagePreview[];
  }>('/messages/recent');

  setMessagePreviews(Array.isArray(response.items) ? response.items.slice(0, 5) : []);
  setMessageUnreadCount(Number(response.unread || 0));
  } catch {
  setMessagePreviews([]);
  setMessageUnreadCount(0);
  } finally {
  setLoadingMessages(false);
  }
  }

  async function markMessageRead(id: string) {
  if (!id || id.startsWith('fallback-')) return;

  try {
  await apiFetch(`/messages/${id}/read`, { method: 'PATCH' });
  await loadMessagePreviews();
  } catch {
  // keep UI stable
  }
  }

  function openMessageCenter() {
  setShowMessages(false);
  setShowCalendar(false);
  setShowSettings(false);
  router.push('/messages');
  }


  function updateAppearance(mode: AppearanceMode) {
  setAppearance(mode);
  window.localStorage.setItem('tpoms:appearance', mode);
  applyTpomsAppearance(mode);
  }

  function updateLanguage(nextLanguage: Language) {
  setLanguage(nextLanguage);
  saveLanguage(nextLanguage);
  }

  function openChangePassword() {
  setShowSettings(false);
  router.push('/change-password');
  }

  return (
  <div ref={shellTranslationRef} data-tpoms-translate-root="true" className="min-h-screen bg-[var(--tp-shell-bg)] text-[var(--tp-text-normal)]">
  <style>{`
  html[data-tpoms-theme='light'] {
  color-scheme: light;
  }

  html[data-tpoms-theme='light'] body {
  background: #f4f7fb !important;
  }

  html[data-tpoms-theme='light'] [class*="bg-[var(--tp-shell-bg)]"],
  html[data-tpoms-theme='light'] [class*="bg-[var(--tp-card-surface)]"],
  html[data-tpoms-theme='light'] [class*="bg-[var(--tp-card-row)]"],
  html[data-tpoms-theme='light'] [class*="bg-[var(--tp-card-row)]"],
  html[data-tpoms-theme='light'] [class*="bg-[var(--tp-control-surface)]"],
  html[data-tpoms-theme='light'] [class*="bg-[var(--tp-control-surface)]"] {
  background-color: #ffffff !important;
  color: #0f172a !important;
  border-color: rgba(15, 23, 42, 0.10) !important;
  }

  html[data-tpoms-theme='light'] [class*="text-white"] {
  color: #0f172a !important;
  }

  html[data-tpoms-theme='light'] [class*="text-[#d7dddb]"],
  html[data-tpoms-theme='light'] [class*="text-[#b8b8b8]"],
  html[data-tpoms-theme='light'] [class*="text-[#9ca3af]"] {
  color: #475569 !important;
  }

  html[data-tpoms-theme='light'] input,
  html[data-tpoms-theme='light'] select,
  html[data-tpoms-theme='light'] textarea {
  background-color: #ffffff !important;
  color: #0f172a !important;
  border-color: rgba(15, 23, 42, 0.14) !important;
  }

  html[data-tpoms-theme='light'] table thead,
  html[data-tpoms-theme='light'] [class*="bg-[var(--tp-card-row)]"] {
  background-color: #eef4f8 !important;
  color: #0f172a !important;
  }

  html[data-tpoms-theme='light'] [class*="ring-white"] {
  --tw-ring-color: rgba(15, 23, 42, 0.10) !important;
  }


  .tpoms-sidebar-partner {
  position: relative;
  overflow: hidden;
  border: 1px solid rgba(255,255,255,.06);
  background:
  linear-gradient(135deg, rgba(255,255,255,.045), rgba(255,255,255,.018)),
  radial-gradient(circle at 18% 24%, rgba(34,211,238,.12), transparent 34%),
  radial-gradient(circle at 84% 84%, rgba(34,197,94,.10), transparent 38%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.045), 0 16px 44px rgba(0,0,0,.24);
  }

  .tpoms-sidebar-partner::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgba(34,211,238,.055), transparent);
  transform: translateX(-110%);
  animation: tpoms-sidebar-partner-sheen 8s ease-in-out infinite;
  }

  .tpoms-sidebar-engrow-mark {
  position: relative;
  display: block;
  height: 42px;
  width: 44px;
  flex: 0 0 auto;
  filter: drop-shadow(0 0 14px rgba(34,197,94,.22));
  }

  .tpoms-sidebar-engrow-mark::before {
  content: '';
  position: absolute;
  left: 2px;
  top: 2px;
  width: 33px;
  height: 33px;
  border-radius: 999px;
  border: 5px solid #22e45f;
  border-right-color: transparent;
  transform: rotate(-18deg);
  box-shadow: 0 0 16px rgba(34,228,95,.14);
  }

  .tpoms-sidebar-engrow-mark::after {
  content: '';
  position: absolute;
  left: 20px;
  top: 27px;
  width: 6px;
  height: 13px;
  border-radius: 999px;
  background: linear-gradient(180deg, #22e45f, #16c655);
  box-shadow: 0 17px 0 -1px #22e45f;
  }

  .tpoms-sidebar-engrow-gear {
  position: absolute;
  left: 10px;
  top: 10px;
  display: grid;
  height: 23px;
  width: 23px;
  place-items: center;
  border-radius: 999px;
  background: repeating-conic-gradient(from 4deg, #22c8df 0 13deg, transparent 13deg 23deg);
  filter: drop-shadow(0 0 8px rgba(34,211,238,.20));
  }

  .tpoms-sidebar-engrow-gear::before {
  content: '';
  position: absolute;
  inset: 4px;
  border-radius: 999px;
  background: #22c8df;
  }

  .tpoms-sidebar-engrow-core {
  position: relative;
  z-index: 2;
  height: 15px;
  width: 15px;
  border-radius: 999px;
  border: 1.5px solid rgba(255,255,255,.86);
  background: linear-gradient(135deg, #f8c91e 0%, #9bd12d 48%, #20d45b 100%);
  }

  .tpoms-sidebar-engrow-core::before {
  content: '';
  position: absolute;
  left: 3.5px;
  top: 5px;
  height: 5px;
  width: 8px;
  border: 1.2px solid rgba(255,255,255,.9);
  border-radius: 999px;
  }

  .tpoms-sidebar-engrow-core::after {
  content: '';
  position: absolute;
  left: 6px;
  top: 2px;
  height: 4px;
  width: 4px;
  border-radius: 999px;
  border: 1.1px solid rgba(255,255,255,.9);
  }

  .tpoms-sidebar-engrow-rays {
  position: absolute;
  right: 5px;
  top: 23px;
  z-index: 3;
  height: 7px;
  width: 11px;
  border-radius: 999px;
  background: linear-gradient(135deg, #27d7ef, #10a8bf);
  transform: rotate(22deg);
  box-shadow: -4px 9px 0 -1px #1fbcd5, 5px 14px 0 -2px #1fbcd5;
  }

  .tpoms-sidebar-wordmark {
  letter-spacing: .16em;
  font-weight: 950;
  color: rgba(248,250,252,.9);
  }

  .tpoms-sidebar-wordmark span {
  color: #22c55e;
  }

  .tpoms-sidebar-partner strong {
  color: #22c55e;
  font-weight: 900;
  }

  @keyframes tpoms-sidebar-partner-sheen {
  0%, 68% { transform: translateX(-110%); opacity: 0; }
  76% { opacity: 1; }
  100% { transform: translateX(110%); opacity: 0; }
  }
  `}</style>

  <TpomsAutoTranslator language={language} rootRef={shellTranslationRef} />

  {showIdleWarning && (
  <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm">
  <div className="w-full max-w-[520px] rounded-[30px] border border-[#0d919c]/30 bg-[var(--tp-overlay-surface)] p-6 shadow-[0_30px_100px_rgba(0,0,0,0.75)] ring-1 ring-white/[0.04]">
  <div className="flex items-start gap-4">
  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[20px] bg-[#0d919c]/15 text-[#12d7e6] ring-1 ring-[#0d919c]/25">
  <ShieldAlert size={24} />
  </div>

  <div className="min-w-0">
  <h3 className="text-xl font-black text-white">Session timeout warning</h3>
  <p className="mt-2 text-sm leading-6 text-[#b8b8b8]">
  For TPOMS security, inactive sessions are closed automatically. Your role allows approximately{' '}
  <span className="font-black text-[#12d7e6]">{timeoutMinutes} minutes</span> of inactivity.
  </p>
  </div>
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.04]">
  <p className="text-xs font-black uppercase tracking-[0.28em] text-[#9ca3af]">Time remaining</p>
  <div className="mt-2 flex items-end justify-between gap-4">
  <div className="text-4xl font-black text-white">{idleRemainingSeconds}s</div>
  <div className="text-right text-xs leading-5 text-[#9ca3af]">
  Unsaved form data may be lost after logout.
  </div>
  </div>
  </div>

  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
  <button
  type="button"
  onClick={logoutNow}
  className="rounded-[18px] bg-[var(--tp-control-surface)] px-5 py-4 text-sm font-black text-[#d7dddb] transition hover:bg-[var(--tp-control-hover)] hover:text-white" > Logout now
  </button>
  <button
  type="button"
  onClick={stayLoggedIn}
  className="rounded-[18px] bg-[#0d919c] px-5 py-4 text-sm font-black text-white shadow-[0_12px_30px_rgba(13,145,156,0.24)] transition hover:bg-[#0aa8b5]" > Stay signed in
  </button>
  </div>
  </div>
  </div>
  )}

  {showSettings && (
  <div className="fixed inset-0 z-[99999]">
  <button
  type="button"
  aria-label={translate(language, 'closeSettings')}
  className="absolute inset-0 cursor-default bg-black/30 backdrop-blur-[2px]"
  onClick={() => setShowSettings(false)}
  />

  <div className="absolute right-6 top-[72px] w-[440px] max-w-[calc(100vw-2rem)] rounded-[26px] border border-white/[0.08] bg-[var(--tp-overlay-surface)] p-4 shadow-[0_30px_90px_rgba(0,0,0,0.7)]">
  <div className="mb-4 flex items-center justify-between">
  <div>
  <h3 className="text-lg font-black text-white">TPOMS Settings</h3>
  <p className="text-xs text-[#9ca3af]">
  Appearance, language, account security and quick portal controls.
  </p>
  </div>

  <button
  type="button"
  onClick={() => setShowSettings(false)}
  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--tp-control-surface)] text-[#b8b8b8] hover:text-white" > <X size={16} />
  </button>
  </div>

  <div className="space-y-4">
  <section className="rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.04]">
  <div className="flex items-start justify-between gap-3">
  <div>
  <h4 className="text-sm font-black text-white">Appearance Mode</h4>
  <p className="mt-1 text-xs leading-5 text-[#9ca3af]">
  Dark is recommended for TPOMS operations. Light mode is available as a clean preview without changing backend logic.
  </p>
  </div>

  <span className="rounded-full bg-[#0d919c]/15 px-3 py-1 text-[11px] font-black uppercase text-[#12d7e6]">
  {appearance}
  </span>
  </div>

  <div className="mt-4 grid grid-cols-3 gap-2">
  <AppearanceButton
  label="Dark"
  description="Recommended"
  active={appearance === 'dark'}
  onClick={() => updateAppearance('dark')}
  />
  <AppearanceButton
  label="Light"
  description="Preview"
  active={appearance === 'light'}
  onClick={() => updateAppearance('light')}
  />
  <AppearanceButton
  label="System"
  description="Auto"
  active={appearance === 'system'}
  onClick={() => updateAppearance('system')}
  />
  </div>
  </section>

  <section className="rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.04]">
  <div className="flex items-start justify-between gap-3">
  <div>
  <h4 className="text-sm font-black text-white">{translate(language, 'language')}</h4>
  <p className="mt-1 text-xs leading-5 text-[#9ca3af]">
  {translate(language, 'languageDescription')}
  </p>
  </div>

  <span className="rounded-full bg-[#0d919c]/15 px-3 py-1 text-[11px] font-black uppercase text-[#12d7e6]">
  {language.toUpperCase()}
  </span>
  </div>

  <div className="mt-4 grid grid-cols-2 gap-2">
  {languageOptions.map((option) => (
  <button
  type="button"
  key={option.code}
  onClick={() => updateLanguage(option.code)}
  className={`rounded-[16px] px-4 py-3 text-left text-sm font-black transition ${
  language === option.code
  ? 'bg-[#0d919c] text-white shadow-[0_12px_30px_rgba(13,145,156,0.18)]'
  : 'bg-[var(--tp-control-surface)] text-[#d7dddb] hover:bg-[var(--tp-control-hover)] hover:text-white'
  }`} > <span className="block">{option.code.toUpperCase()}</span>
  <span className="mt-1 block text-xs font-bold opacity-75">{option.nativeLabel}</span>
  </button>
  ))}
  </div>
  </section>

  <section className="rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.04]">
  <h4 className="text-sm font-black text-white">Account & Portal</h4>

  <div className="mt-4 grid grid-cols-1 gap-3">
  <SettingsAction
  title="Change Password"
  description="Update your TPOMS portal password."
  onClick={openChangePassword}
  />
  <SettingsAction
  title="Notifications"
  description="Open registry alerts, payment reminders and system notices."
  onClick={() => {
  setShowSettings(false);
  setShowNotifications(true);
  }}
  />
  <SettingsAction
  title="Calendar Events"
  description="View move-in, move-out and payment calendar dates."
  onClick={() => {
  setShowSettings(false);
  setShowCalendar(true);
  loadCalendarEvents();
  }}
  />
  </div>
  </section>

  <div className="rounded-[18px] bg-[#0d919c]/10 p-4 text-xs leading-5 text-[#b8f7ff] ring-1 ring-[#0d919c]/20">
  Settings are stored locally on this browser and do not affect national TPOMS data.
  </div>
  </div>
  </div>
  </div>
  )}

  {showCalendar && (
  <div className="fixed inset-0 z-[99999]">
  <button
  type="button"
  aria-label={translate(language, 'closeCalendar')}
  className="absolute inset-0 cursor-default bg-black/30 backdrop-blur-[2px]"
  onClick={() => setShowCalendar(false)}
  />

  <div className="absolute right-6 top-[72px] w-[460px] max-w-[calc(100vw-2rem)] rounded-[26px] border border-white/[0.08] bg-[var(--tp-overlay-surface)] p-4 shadow-[0_30px_90px_rgba(0,0,0,0.7)]">
  <div className="mb-4 flex items-center justify-between">
  <div>
  <h3 className="text-lg font-black text-white">Occupancy Calendar</h3>
  <p className="text-xs text-[#9ca3af]">
  Move-in, move-out, payment and expected availability dates.
  </p>
  </div>

  <button
  type="button"
  onClick={() => setShowCalendar(false)}
  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--tp-control-surface)] text-[#b8b8b8] hover:text-white" > <X size={16} />
  </button>
  </div>

  <div className="mb-4 grid grid-cols-2 gap-3">
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4">
  <p className="text-xs font-bold text-[#9ca3af]">Upcoming</p>
  <h4 className="mt-2 text-2xl font-black text-white">{upcomingCalendarCount}</h4>
  </div>

  <button
  type="button"
  onClick={() => loadCalendarEvents()}
  className="rounded-[18px] bg-[#0d919c]/15 p-4 text-left ring-1 ring-[#0d919c]/20 transition hover:bg-[#0d919c]/20" > <p className="text-xs font-bold text-[#12d7e6]">Sync source</p>
  <h4 className="mt-2 text-sm font-black text-white">
  {loadingCalendar ? 'Syncing...' : 'Refresh calendar'}
  </h4>
  </button>
  </div>

  <div className="max-h-[430px] space-y-3 overflow-y-auto pr-1">
  {loadingCalendar && (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm text-[#9ca3af]">
  Loading calendar events...
  </div>
  )}

  {!loadingCalendar && calendarEvents.length === 0 && (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm leading-6 text-[#9ca3af]">
  No calendar events available yet. Move-out notices, active occupancy end dates,
  payment due dates and approved move-in dates will appear here.
  </div>
  )}

  {!loadingCalendar &&
  calendarEvents.map((event) => (
  <button
  type="button"
  key={event.id}
  onClick={() => {
  setShowCalendar(false);
  if (event.path) router.push(event.path);
  }}
  className="flex w-full gap-3 rounded-[18px] bg-[var(--tp-card-row)] p-4 text-left transition hover:bg-[var(--tp-control-hover)]" > <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] ${calendarTone(event.type)}`}>
  <CalendarDays size={18} />
  </div>

  <div className="min-w-0 flex-1">
  <div className="flex items-start justify-between gap-3">
  <div>
  <h4 className="line-clamp-1 text-sm font-black text-white">
  {event.title}
  </h4>
  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#b4b4b4]">
  {event.description}
  </p>
  </div>

  <div className="shrink-0 text-right">
  <div className="text-sm font-black text-white">{formatCalendarDate(event.date)}</div>
  <div className={`mt-1 text-[11px] font-black ${calendarDateTone(event.date)}`}>
  {calendarDateLabel(event.date)}
  </div>
  </div>
  </div>

  <div className="mt-3 flex items-center gap-2">
  <span className="rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] font-black text-[#9ca3af]">
  {st(calendarTypeLabel(event.type))}
  </span>

  {event.status && (
  <span className="rounded-full bg-[#0d919c]/10 px-2 py-0.5 text-[10px] font-black text-[#12d7e6]">
  {st(event.status)}
  </span>
  )}
  </div>
  </div>
  </button>
  ))}
  </div>

  <button
  type="button"
  onClick={() => {
  setShowCalendar(false);
  router.push('/occupancy');
  }}
  className="mt-4 h-12 w-full rounded-[16px] bg-[#0d919c] text-sm font-black text-white transition hover:bg-[#0a7e86]" > {translate(language, 'openOccupancyRegistry')}
  </button>
  </div>
  </div>
  )}

  {showNotifications && (
  <div className="pointer-events-none fixed right-6 top-20 z-[99999]">
  <div className="rounded-[18px] border border-[#0d919c]/20 bg-[var(--tp-overlay-surface)] px-4 py-3 shadow-[0_25px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl">
  <div className="flex items-center gap-3">
  <div className="h-3 w-3 rounded-full bg-[#59c86b] animate-pulse" />
  <div>
  <div className="text-sm font-black text-white">
  {translate(language, 'liveNotificationReceived')}
  </div>
  <div className="text-xs text-[#9ca3af]">
  {translate(language, 'realtimeNotificationsActive')}
  </div>
  </div>
  </div>
  </div>
  </div>
  )}
  <aside className={`fixed inset-y-0 left-0 z-50 hidden bg-[var(--tp-sidebar-bg)] transition-all duration-300 lg:block ${sidebarCollapsed ? 'w-[82px]' : 'w-[250px]'}`}>
  <div className="flex h-full flex-col">
  <div className={`flex h-[72px] items-center ${sidebarCollapsed ? 'justify-center gap-2 px-3' : 'justify-between px-5'}`}>
  <div className="flex items-center gap-3">
  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0d919c]/15 text-sm font-black text-[#18c4d2]">
  TP
  </div>

  {!sidebarCollapsed && (
  <div className="min-w-0">
  <div className="text-lg font-black text-white">TPOMS</div>
  <div className="text-xs text-[#9ca3af]">{translate(language, 'governmentPlatform')}</div>
  </div>
  )}
  </div>

  <button
  type="button"
  onClick={() => setSidebarCollapsed((value) => !value)}
  title={sidebarCollapsed ? translate(language, 'openSidebar') : translate(language, 'closeSidebar')}
  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--tp-control-surface)] text-[#b8b8b8] transition hover:bg-[var(--tp-control-hover)] hover:text-white" > {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
  </button>
  </div>

  <nav className="flex-1 overflow-y-auto px-3 pb-3 pr-2">
  {displayMenuItems.map((item) => (
  <Link
  key={item.path}
  href={item.path}
  prefetch
  onMouseEnter={() => router.prefetch(item.path)}
  onFocus={() => router.prefetch(item.path)}
  title={sidebarCollapsed ? item.displayLabel : undefined}
  className={`mb-0.5 flex items-center rounded-[14px] py-1.5 text-[13px] font-semibold transition ${
  sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-2.5'
  } ${
  item.active
  ? 'bg-[var(--tp-control-surface)] text-[#18c4d2] shadow-[inset_0_0_0_1px_rgba(13,145,156,0.12)]'
  : 'text-[#c4c4c4] hover:bg-[var(--tp-control-hover)] hover:text-white'
  }`} > <span className={`flex min-w-0 items-center ${sidebarCollapsed ? 'justify-center' : 'gap-2.5'}`}>
  <span
  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ${
  item.active
  ? 'bg-[#0d919c] text-white shadow-[0_8px_22px_rgba(13,145,156,0.16)]'
  : 'bg-[var(--tp-control-surface)] text-[#b8b8b8]'
  }`} > {iconFor(item.label)}
  </span>

  {!sidebarCollapsed && <span className="truncate leading-none">{item.displayLabel}</span>}
  </span>

  {!sidebarCollapsed && <ChevronRight size={12} className="opacity-45" />}
  </Link>
  ))}
  </nav>

  <div className={`${sidebarCollapsed ? 'p-3' : 'px-4 pb-4 pt-2'}`}>
  {sidebarCollapsed ? (
  <button
  type="button"
  onClick={logout}
  title="Logout"
  className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-500/10 text-red-300 transition hover:bg-red-500/15" > <LogOut size={17} />
  </button>
  ) : (
  <div className="rounded-[18px] border border-white/5 bg-[var(--tp-card-row)] p-3">
  <div className="truncate text-[13px] font-black uppercase tracking-[0.08em] text-white">
  {user.fullName || user.email}
  </div>

  <div className="mt-1 truncate text-[11px] font-bold text-[#18c4d2]">
  {user.role}
  </div>

  <button
  type="button"
  onClick={logout}
  className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-[14px] bg-red-500/10 px-3 text-[13px] font-black text-red-300 transition hover:bg-red-500/15" > <LogOut size={15} />
  {translate(language, 'logout')}
  </button>
  </div>
  )}
  </div>
  </div>
  </aside>

  <main className={`min-h-screen bg-[var(--tp-shell-bg)] transition-all duration-300 ${sidebarCollapsed ? 'lg:pl-[82px]' : 'lg:pl-[250px]'}`}>
  <header className="sticky top-0 z-40 bg-[var(--tp-topbar-bg)]">
  <div className="flex h-[72px] items-center justify-between px-6">
  <div className="relative hidden md:block">
  <Search
  size={17}
  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#0d919c]"
  />

  <input
  placeholder={translate(language, 'searchAnything')}
  className="h-11 w-[320px] rounded-xl border border-white/5 bg-[var(--tp-control-surface)] pl-11 pr-4 text-sm text-white outline-none placeholder:text-[#9ca3af]"
  />
  </div>

  <div className="flex items-center gap-3">
  <div className="hidden items-center rounded-xl bg-[var(--tp-control-surface)] p-1 text-xs font-black text-[#b8b8b8] sm:flex" title={translate(language, 'language')}>
  {languageOptions.map((option) => (
  <button
  type="button"
  key={option.code}
  onClick={() => updateLanguage(option.code)}
  className={`rounded-lg px-2.5 py-1.5 transition ${
  language === option.code ? 'bg-[#0d919c] text-white' : 'hover:bg-[var(--tp-control-hover)] hover:text-white'
  }`} > {option.code.toUpperCase()}
  </button>
  ))}
  </div>

  <button
  ref={notificationButtonRef}
  type="button"
  onClick={() => {
  setShowNotifications(true);
  setShowMessages(false);
  setShowCalendar(false);
  setShowSettings(false);
  loadNotifications();
  }}
  className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--tp-control-surface)] text-[#b8b8b8] transition hover:text-white" > <Bell size={17} />

  {unreadCount > 0 && (
  <>
  <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-[#ff4d4f]" />
  <span className="absolute -right-1 -top-1 rounded-full bg-[#ff4d4f] px-1.5 py-0.5 text-[10px] font-black text-white">
  {unreadCount > 99 ? '99+' : unreadCount}
  </span>
  </>
  )}
  </button>

  <button
  ref={messageButtonRef}
  type="button"
  onClick={() => {
  setShowMessages(true);
  setShowNotifications(false);
  setShowCalendar(false);
  setShowSettings(false);
  loadMessagePreviews();
  }}
  className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--tp-control-surface)] text-[#b8b8b8] transition hover:text-white" > <MessageSquare size={17} />
  {messageUnreadCount > 0 ? (
  <span className="absolute -right-1 -top-1 rounded-full bg-[#ff4d4f] px-1.5 py-0.5 text-[10px] font-black text-white">
  {messageUnreadCount > 99 ? '99+' : messageUnreadCount}
  </span>
  ) : (
  <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-[#0d919c]" />
  )}
  </button>

  <button
  type="button"
  onClick={() => {
  setShowCalendar(true);
  setShowNotifications(false);
  setShowMessages(false);
  setShowSettings(false);
  loadCalendarEvents();
  }}
  className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--tp-control-surface)] text-[#b8b8b8] transition hover:text-white"
  title="Calendar events" > <CalendarDays size={17} />

  {upcomingCalendarCount > 0 && (
  <span className="absolute -right-1 -top-1 rounded-full bg-[#0d919c] px-1.5 py-0.5 text-[10px] font-black text-white">
  {upcomingCalendarCount > 99 ? '99+' : upcomingCalendarCount}
  </span>
  )}
  </button>

  <button
  type="button"
  onClick={() => {
  setShowSettings(true);
  setShowNotifications(false);
  setShowMessages(false);
  setShowCalendar(false);
  }}
  className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--tp-control-surface)] text-[#18c4d2] transition hover:text-white"
  title="TPOMS settings" > <Settings size={17} />
  </button>

  <div className="ml-4 flex items-center gap-3">
  <div className="hidden text-right md:block">
  <div className="text-sm font-black text-white">
  {user.fullName || user.email}
  </div>
  <div className="text-xs text-[#9ca3af]">{user.role}</div>
  </div>

  <div className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[#ff815e] text-sm font-black text-white">
  {(user.fullName || user.email || 'U').charAt(0).toUpperCase()}
  <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#191919] bg-[#59c86b]" />
  </div>
  </div>
  </div>
  </div>
  </header>

  <section className="px-5 pb-6">
  <div className="tpoms-main-surface min-h-[calc(100vh-92px)] rounded-t-[32px] bg-[var(--tp-main-surface)] p-7">
  <div className="mb-7 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
  <div>
  <h1 className="text-[22px] font-black tracking-[-0.03em] text-white">
  {title}
  </h1>

  {subtitle && (
  <p className="mt-1 text-sm text-[#9ca3af]">{subtitle}</p>
  )}
  </div>

  {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
  </div>

  {children}
  </div>
  </section>
  </main>

  {showNotifications && (
  <div className="fixed inset-0 z-[99999]">
  <button
  type="button"
  aria-label={translate(language, 'closeNotifications')}
  className="absolute inset-0 cursor-default bg-black/30 backdrop-blur-[2px]"
  onClick={() => setShowNotifications(false)}
  />

  <div className="absolute right-6 top-[72px] w-[420px] rounded-[24px] border border-white/[0.08] bg-[var(--tp-overlay-surface)] p-4 shadow-[0_30px_90px_rgba(0,0,0,0.7)]">
  <div className="mb-4 flex items-center justify-between">
  <div>
  <h3 className="text-lg font-black text-white">{translate(language, 'notifications')}</h3>
  <p className="text-xs text-[#9ca3af]">{translate(language, 'liveOperationalAlerts')}</p>
  </div>

  <button
  type="button"
  onClick={() => setShowNotifications(false)}
  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--tp-control-surface)] text-[#b8b8b8] hover:text-white" > <X size={16} />
  </button>
  </div>

  <div className="mb-4 flex items-center justify-between rounded-[16px] bg-[var(--tp-card-row)] px-4 py-3">
  <span className="text-xs font-bold text-[#9ca3af]">
  {translate(language, 'pendingNotifications')}
  </span>

  <button
  type="button"
  onClick={loadNotifications}
  className="rounded-full bg-[#0d919c] px-3 py-1 text-xs font-black text-white" > {loadingNotifications ? 'Loading...' : unreadCount || notifications.length}
  </button>
  </div>

  <div className="max-h-[390px] space-y-3 overflow-y-auto pr-1">
  {notifications.length === 0 && (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm text-[#9ca3af]">
  {translate(language, 'noNotificationsAvailable')}
  </div>
  )}

  {notifications.map((item) => (
  <button
  type="button"
  key={item.id}
  onClick={() => markNotificationRead(item.id)}
  className="flex w-full gap-3 rounded-[18px] bg-[var(--tp-card-row)] p-3 text-left transition hover:bg-[var(--tp-control-hover)]" > <div className={`mt-1 h-3 w-3 rounded-full ${notificationDot(item)}`} />

  <div className="min-w-0 flex-1">
  <div className="flex items-start justify-between gap-3">
  <h4 className="line-clamp-1 text-sm font-black text-white">
  {item.title}
  </h4>

  <span className="shrink-0 text-[11px] text-[#8b8b8b]">
  {timeAgo(item.createdAt)}
  </span>
  </div>

  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#b4b4b4]">
  {item.message}
  </p>

  <div className="mt-2 flex items-center gap-2">
  <span className="rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] font-black text-[#9ca3af]">
  {st(item.type || 'SYSTEM_NOTICE')}
  </span>

  <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${statusBadge(item.status)}`}>
  {st(item.status)}
  </span>
  </div>
  </div>
  </button>
  ))}
  </div>

  <button
  type="button"
  onClick={() => {
  setShowNotifications(false);
  router.push('/notifications');
  }}
  className="mt-4 h-12 w-full rounded-[16px] bg-[#0d919c] text-sm font-black text-white transition hover:bg-[#0a7e86]" > {translate(language, 'viewAllNotifications')}
  </button>
  </div>
  </div>
  )}

  {showMessages && (
  <div className="fixed inset-0 z-[99999]">
  <button
  type="button"
  aria-label={translate(language, 'closeMessages')}
  className="absolute inset-0 cursor-default bg-black/40 backdrop-blur-[2px]"
  onClick={() => setShowMessages(false)}
  />

  <div className="absolute right-6 top-[72px] w-[430px] rounded-[26px] border border-white/[0.08] bg-[var(--tp-overlay-surface)] p-4 shadow-[0_30px_90px_rgba(0,0,0,0.7)]">
  <div className="mb-4 flex items-center justify-between">
  <div>
  <h3 className="text-lg font-black text-white">{translate(language, 'messages')}</h3>
  <p className="text-xs text-[#9ca3af]">
  {translate(language, 'messagesDescription')}
  </p>
  </div>

  <button
  type="button"
  onClick={() => setShowMessages(false)}
  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--tp-control-surface)] text-[#b8b8b8] hover:text-white" > <X size={16} />
  </button>
  </div>

  <div className="space-y-3">
  {loadingMessages && (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm text-[#9ca3af]">
  {translate(language, 'loadingMessages')}
  </div>
  )}

  {!loadingMessages &&
  messagePreviews.map((item) => (
  <button
  type="button"
  key={item.id}
  onClick={() => {
  markMessageRead(item.id);
  openMessageCenter();
  }}
  className="w-full rounded-[18px] bg-[var(--tp-card-row)] p-4 text-left transition hover:bg-[var(--tp-control-hover)]" > <div className="flex items-start justify-between gap-3">
  <div>
  <div className="flex items-center gap-2">
  {item.unread && (
  <span className="h-2 w-2 rounded-full bg-[#12d7e6]" />
  )}
  <h4 className="text-sm font-black text-white">
  {item.sender}
  </h4>
  </div>

  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#b4b4b4]">
  {item.text}
  </p>
  </div>

  <span className="shrink-0 text-[11px] text-[#8b8b8b]">
  {item.time}
  </span>
  </div>
  </button>
  ))}
  </div>

  <button
  type="button"
  onClick={openMessageCenter}
  className="mt-4 h-12 w-full rounded-[16px] bg-[#0d919c] text-sm font-black text-white transition hover:bg-[#0a7e86]" > {translate(language, 'openMessageCenter')}
  </button>
  </div>
  </div>
  )}
  </div>
  );
}



function AppearanceButton({
  label,
  description,
  active,
  onClick,
}: {
  label: string;
  description: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
  <button
  type="button"
  onClick={onClick}
  className={`rounded-[16px] p-3 text-left transition ${
  active
  ? 'bg-[#0d919c] text-white shadow-[0_12px_30px_rgba(13,145,156,0.25)]'
  : 'bg-[var(--tp-overlay-surface)] text-[#d7dddb] hover:bg-[var(--tp-control-hover)]'
  }`} > <div className="text-sm font-black">{label}</div>
  <div className={`mt-1 text-[11px] font-bold ${active ? 'text-white/80' : 'text-[#9ca3af]'}`}>
  {description}
  </div>
  </button>
  );
}

function SettingsAction({
  title,
  description,
  onClick,
}: {
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
  <button
  type="button"
  onClick={onClick}
  className="rounded-[16px] bg-[var(--tp-overlay-surface)] p-4 text-left transition hover:bg-[var(--tp-control-hover)]" > <div className="text-sm font-black text-white">{title}</div>
  <div className="mt-1 text-xs leading-5 text-[#9ca3af]">{description}</div>
  </button>
  );
}

function applyTpomsAppearance(mode: AppearanceMode) {
  if (typeof window === 'undefined') return;

  const resolved =
  mode === 'system'
  ? window.matchMedia('(prefers-color-scheme: dark)').matches
  ? 'dark'
  : 'light'
  : mode;

  document.documentElement.setAttribute('data-tpoms-theme', resolved);
}



function normalizeNotificationsPayload(payload: any): NotificationItem[] {
  if (Array.isArray(payload)) return payload;

  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.notifications)) return payload.notifications;

  return [];
}

function isPendingNotification(item: Partial<NotificationItem> | null | undefined) {
  const status = String(item?.status || '').trim().toUpperCase();
  return status === 'PENDING' || status === 'UNREAD' || status === 'NEW';
}

function buildCalendarEvents(payloads: any[]): CalendarEventItem[] {
  const events = new Map<string, CalendarEventItem>();

  payloads.forEach((payload) => {
  extractOccupancyRecords(payload).forEach((record, index) => {
  const tenant = record?.tenant || record?.rentalRequest?.tenant || {};
  const property = record?.property || record?.rentalRequest?.property || record?.rentalRequest?.listing?.property || {};
  const unit = record?.unit || record?.propertyUnit || record?.rentalRequest?.unit || record?.rentalRequest?.listing?.unit || {};
  const payment = record?.payment || record?.paymentTransaction || record?.rentalRequest?.payment || {};

  const propertyName = property?.propertyName || property?.name || record?.propertyName || 'Property';
  const unitNumber = unit?.unitNumber || record?.unitNumber || '-';
  const tenantName = tenant?.fullName || record?.tenantName || '';

  const moveInDate =
  record?.moveInDate ||
  record?.startDate ||
  record?.activatedAt ||
  record?.rentalRequest?.desiredMoveInDate ||
  record?.createdAt;

  const moveOutDate =
  record?.endDate ||
  record?.expectedMoveOutDate ||
  record?.expectedAvailableDate ||
  record?.expectedAvailabilityDate;

  const paidUntil = payment?.paidUntil || record?.paidUntil;

  if (moveInDate) {
  addCalendarEvent(events, {
  id: `move-in-${record?.id || index}-${moveInDate}`,
  title: 'Move-in record',
  description: `${propertyName} - Unit ${unitNumber}${tenantName ? ` - ${tenantName}` : ''}`,
  date: moveInDate,
  type: 'MOVE_IN',
  status: record?.status || 'ACTIVE',
  path: '/occupancy',
  });
  }

  if (moveOutDate) {
  addCalendarEvent(events, {
  id: `move-out-${record?.id || index}-${moveOutDate}`,
  title: 'Expected move-out / availability',
  description: `${propertyName} - Unit ${unitNumber} will follow the submitted move-out notice.`,
  date: moveOutDate,
  type: 'MOVE_OUT',
  status: record?.status || 'NOTICE',
  path: '/occupancy',
  });
  }

  if (paidUntil) {
  addCalendarEvent(events, {
  id: `paid-until-${record?.id || index}-${paidUntil}`,
  title: 'Paid until',
  description: `${propertyName} - Unit ${unitNumber} payment coverage end date.`,
  date: paidUntil,
  type: 'PAYMENT',
  status: payment?.status || record?.paymentStatus || 'PAID',
  path: '/payments-tax',
  });
  }
  });

  extractNotifications(payload).forEach((item) => {
  const metadata = item?.metadata || {};
  const titleText = `${item?.title || ''} ${item?.entityType || ''}`.toUpperCase();
  const expectedMoveOutDate =
  metadata.expectedMoveOutDate ||
  metadata.expectedAvailabilityDate ||
  metadata.moveOutDate;

  if (expectedMoveOutDate && (titleText.includes('MOVE') || titleText.includes('OCCUPANCY'))) {
  addCalendarEvent(events, {
  id: `notice-${item.id}-${expectedMoveOutDate}`,
  title: item.title || 'Move-out notice',
  description: item.message || 'Move-out notice submitted.',
  date: expectedMoveOutDate,
  type: 'NOTICE',
  status: item.status,
  path: '/notifications',
  });
  }
  });
  });

  const sorted = Array.from(events.values()).sort((a, b) => {
  const aDate = new Date(a.date).getTime();
  const bDate = new Date(b.date).getTime();
  const aFuture = isTodayOrFuture(a.date);
  const bFuture = isTodayOrFuture(b.date);

  if (aFuture !== bFuture) return aFuture ? -1 : 1;
  return aFuture ? aDate - bDate : bDate - aDate;
  });

  return sorted.slice(0, 12);
}

function addCalendarEvent(events: Map<string, CalendarEventItem>, event: CalendarEventItem) {
  if (!event.date || Number.isNaN(new Date(event.date).getTime())) return;
  events.set(event.id, event);
}

function extractOccupancyRecords(payload: any): any[] {
  if (!payload) return [];

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.occupancies)) return payload.occupancies;
  if (Array.isArray(payload?.records)) return payload.records;
  if (Array.isArray(payload?.occupancyRecords)) return payload.occupancyRecords;

  if (payload?.occupancy?.current) return [payload.occupancy.current];
  if (payload?.currentOccupancy) return [payload.currentOccupancy];
  if (payload?.activeOccupancy) return [payload.activeOccupancy];
  if (payload?.current) return [payload.current];

  return [];
}

function extractNotifications(payload: any): NotificationItem[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload as NotificationItem[];
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.notifications)) return payload.notifications;
  return [];
}

function isTodayOrFuture(value?: string) {
  if (!value) return false;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const compare = new Date(date);
  compare.setHours(0, 0, 0, 0);

  return compare.getTime() >= today.getTime();
}

function formatCalendarDate(value?: string) {
  if (!value) return '-';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';

  return date.toLocaleDateString('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  });
}

function calendarDateLabel(value?: string) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const compare = new Date(date);
  compare.setHours(0, 0, 0, 0);

  const diff = Math.ceil((compare.getTime() - today.getTime()) / 86400000);

  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff > 1) return `${diff} days left`;

  return `${Math.abs(diff)} days ago`;
}

function calendarDateTone(value?: string) {
  return isTodayOrFuture(value) ? 'text-[#59c86b]' : 'text-[#ff815e]';
}

function calendarTone(type: CalendarEventItem['type']) {
  if (type === 'MOVE_OUT' || type === 'NOTICE') return 'bg-[#fedb33]/10 text-[#fedb33]';
  if (type === 'PAYMENT') return 'bg-[#59c86b]/10 text-[#59c86b]';
  if (type === 'REQUEST') return 'bg-[#02b4fa]/10 text-[#02b4fa]';
  if (type === 'MOVE_IN') return 'bg-[#0d919c]/15 text-[#12d7e6]';

  return 'bg-white/[0.05] text-[#d7dddb]';
}

function calendarTypeLabel(type: CalendarEventItem['type']) {
  if (type === 'MOVE_OUT') return 'MOVE OUT';
  if (type === 'MOVE_IN') return 'MOVE IN';
  if (type === 'PAYMENT') return 'PAYMENT';
  if (type === 'REQUEST') return 'REQUEST';
  if (type === 'NOTICE') return 'NOTICE';

  return 'SYSTEM';
}


function iconFor(label: string) {
  const key = label.toLowerCase();

  if (key.includes('dashboard')) return <LayoutDashboard size={17} />;
  if (key.includes('location') || key.includes('gis')) return <MapPinned size={17} />;
  if (key.includes('landlord') || key.includes('tenant') || key.includes('user')) return <Users size={17} />;
  if (key.includes('property') || key.includes('house') || key.includes('listing')) return <Building2 size={17} />;
  if (key.includes('rental') || key.includes('notification')) return <MessageSquare size={17} />;
  if (key.includes('occupancy')) return <Home size={17} />;
  if (key.includes('payment') || key.includes('tax')) return <CreditCard size={17} />;
  if (key.includes('compliance') || key.includes('inspection')) return <ShieldAlert size={17} />;

  return <Building2 size={17} />;
}

function notificationDot(item: NotificationItem) {
  const text = `${item.type || ''} ${item.title || ''}`.toLowerCase();

  if (text.includes('compliance') || text.includes('alert')) return 'bg-red-500';
  if (text.includes('payment') || text.includes('confirmed')) return 'bg-green-500';
  if (text.includes('rental') || text.includes('occupancy')) return 'bg-[#0d919c]';
  if (text.includes('inspection')) return 'bg-yellow-500';

  return 'bg-[#0d919c]';
}

function statusBadge(status?: string) {
  const key = String(status || '').toUpperCase();

  if (key === 'READ') return 'bg-[#59c86b]/10 text-[#59c86b]';
  if (key === 'SENT') return 'bg-[#0d919c]/10 text-[#12d7e6]';
  if (key === 'FAILED') return 'bg-red-500/10 text-red-300';

  return 'bg-[#fedb33]/10 text-[#fedb33]';
}

function timeAgo(value?: string) {
  if (!value) return '';

  const date = new Date(value);
  const diff = Date.now() - date.getTime();

  if (Number.isNaN(diff)) return '';

  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`;

  return date.toLocaleDateString();
}