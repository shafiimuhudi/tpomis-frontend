'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Building2,
  Filter,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserRound,
  UsersRound,
} from 'lucide-react';

import { apiFetch } from '@/lib/api';
import { getAuthUser, getToken, type AuthUser } from '@/lib/auth';
import { normalizeRole } from '@/lib/rbac/permissions';
import { TpomsAppShell } from '@/components/layout/tpoms-app-shell';

type RecipientType = 'USER' | 'TENANT' | 'LANDLORD';

type Recipient = {
  id: string;
  type: RecipientType;
  name: string;
  email?: string | null;
  phone?: string | null;
  role?: string | null;
  status?: string | null;
};

type MessageItem = {
  id: string;
  sender: string;
  recipientName: string;
  title: string;
  message: string;
  status: string;
  createdAt: string;
  metadata?: Record<string, any> | null;
};

type MessageStats = {
  total: number;
  unread: number;
  sent: number;
  recipients: number;
};

const allRecipientTypes: Array<{ label: string; value: 'ALL' | RecipientType }> = [
  { label: 'All Profiles', value: 'ALL' },
  { label: 'System Users', value: 'USER' },
  { label: 'Tenants', value: 'TENANT' },
  { label: 'Landlords', value: 'LANDLORD' },
];

const emptyStats: MessageStats = {
  total: 0,
  unread: 0,
  sent: 0,
  recipients: 0,
};

export default function MessagesPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [selected, setSelected] = useState<Recipient | null>(null);
  const [thread, setThread] = useState<MessageItem[]>([]);
  const [stats, setStats] = useState<MessageStats>(emptyStats);

  const [search, setSearch] = useState('');
  const [recipientType, setRecipientType] = useState<'ALL' | RecipientType>('ALL');
  const [message, setMessage] = useState('');
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const activeThreadKeyRef = useRef('');

  const role = normalizeRole(user?.role);
  const isTenant = role === 'TENANT';
  const isLandlord = role === 'LANDLORD';

  const visibleRecipientTypes = isTenant
  ? [{ label: 'Linked landlord & conversations', value: 'ALL' as const }]
  : isLandlord
  ? [{ label: 'Linked tenants & conversations', value: 'ALL' as const }]
  : allRecipientTypes;

  const groupedRecipients = useMemo(() => {
  return recipients.reduce<Record<string, Recipient[]>>((acc, item) => {
  acc[item.type] = acc[item.type] || [];
  acc[item.type].push(item);
  return acc;
  }, {});
  }, [recipients]);

  useEffect(() => {
  const token = getToken();
  const auth = getAuthUser();

  if (!token || !auth) {
  router.replace('/');
  return;
  }

  const normalizedUser = { ...auth, role: normalizeRole(auth.role) };
  setUser(normalizedUser);

  const normalizedRole = normalizeRole(auth.role);
  if (normalizedRole === 'TENANT' || normalizedRole === 'LANDLORD') setRecipientType('ALL');
  }, [router]);

  useEffect(() => {
  if (!user) return;
  loadStats();
  }, [user]);

  useEffect(() => {
  if (!user) return;

  const timer = window.setTimeout(() => {
  loadRecipients();
  }, 250);

  return () => window.clearTimeout(timer);
  }, [user, search, recipientType]);

  useEffect(() => {
  if (!selected) {
  activeThreadKeyRef.current = '';
  setThread([]);
  return;
  }

  loadThread(selected);
  }, [selected?.id, selected?.type]);

  function profileKey(recipient: Recipient | null) {
  if (!recipient) return '';
  return `${recipient.type}:${recipient.id}`;
  }

  function chooseRecipient(recipient: Recipient) {
  const key = profileKey(recipient);
  activeThreadKeyRef.current = key;

  // Clear previous conversation immediately, before API finishes.
  setThread([]);
  setMessage('');
  setToast(null);
  setLoadingThread(true);
  setSelected(recipient);
  }

  async function loadStats() {
  try {
  const response = await apiFetch<MessageStats>('/messages/stats');
  setStats({
  total: Number(response?.total || 0),
  unread: Number(response?.unread || 0),
  sent: Number(response?.sent || 0),
  recipients: Number(response?.recipients || 0),
  });
  } catch {
  setStats(emptyStats);
  }
  }

  async function loadRecipients() {
  setLoadingRecipients(true);

  try {
  const params = new URLSearchParams();

  if (search.trim()) params.set('search', search.trim());
  if (recipientType !== 'ALL') params.set('type', recipientType);

  const query = params.toString();
  const response = await apiFetch<Recipient[]>(
  `/messages/recipients${query ? `?${query}` : ''}`,
  );

  const list = Array.isArray(response) ? response : [];
  setRecipients(list);

  if (selected && !list.some((item) => item.id === selected.id && item.type === selected.type)) {
  setSelected(null);
  setThread([]);
  }

  if (!selected && list.length > 0) {
  chooseRecipient(list[0]);
  }
  } catch {
  setRecipients([]);
  setSelected(null);
  setThread([]);
  } finally {
  setLoadingRecipients(false);
  }
  }

  async function loadThread(recipient: Recipient) {
  const key = profileKey(recipient);
  activeThreadKeyRef.current = key;
  setLoadingThread(true);

  try {
  const params = new URLSearchParams({
  recipientType: recipient.type,
  recipientId: recipient.id,
  });

  const payload = await apiFetch<any>(`/messages/thread?${params.toString()}`);

  // Ignore stale responses from a previously selected profile.
  if (activeThreadKeyRef.current !== key) return;

  setThread(normalizeThread(payload));
  } catch (error) {
  if (activeThreadKeyRef.current !== key) return;

  console.error(error);
  setThread([]);
  setToast({
  type: 'error',
  text: error instanceof Error ? error.message : 'Failed to load this conversation.',
  });
  } finally {
  if (activeThreadKeyRef.current === key) {
  setLoadingThread(false);
  }
  }
  }

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();

  if (!selected) {
  setToast({ type: 'error', text: 'Please select a recipient first.' });
  return;
  }

  if (!message.trim()) {
  setToast({ type: 'error', text: 'Please write a message before sending.' });
  return;
  }

  const target = selected;
  const key = profileKey(target);

  setSending(true);

  try {
  await apiFetch('/messages', {
  method: 'POST',
  body: JSON.stringify({
  recipientType: target.type,
  recipientId: target.id,
  message: message.trim(),
  title: `Message from ${user?.fullName || user?.email || 'TPOMS User'}`,
  }),
  });

  setMessage('');
  setToast({ type: 'success', text: `Message sent to ${target.name}.` });

  // Reload only the same selected thread.
  if (activeThreadKeyRef.current === key) {
  await loadThread(target);
  }

  await loadStats();
  } catch (error) {
  setToast({
  type: 'error',
  text: error instanceof Error ? error.message : 'Failed to send message.',
  });
  } finally {
  setSending(false);
  }
  }

  if (!user) {
  return (
  <main className="flex min-h-screen items-center justify-center bg-[#191919] text-white">
  Loading...
  </main>
  );
  }

  return (
  <TpomsAppShell
  user={user}
  activePath="/messages"
  title="TPOMS Message Center"
  subtitle={`${
  isTenant
  ? 'Tenant to linked landlord and official officer conversations'
  : isLandlord
  ? 'Landlord to linked tenants and official officer conversations'
  : 'Internal communication - Tenants, landlords, officers and administrators'
  } - ${role}`}
  actions={
  <button
  onClick={() => {
  loadRecipients();
  selected && loadThread(selected);
  }}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0a7e86]" > <RefreshCw size={16} />
  Refresh
  </button>
  } > <div className="space-y-6">
  {toast && (
  <div
  className={`fixed right-6 top-24 z-[99999] rounded-[18px] px-5 py-4 text-sm font-black shadow-2xl ring-1 ${
  toast.type === 'success'
  ? 'bg-[#0d919c] text-white ring-[#12d7e6]/30'
  : 'bg-red-500 text-white ring-red-300/30'
  }`} > {toast.text}
  </div>
  )}

  <section className="grid grid-cols-1 gap-5 md:grid-cols-4">
  <MessageStat title="Total Messages" value={stats.total} icon={<MessageSquare size={22} />} />
  <MessageStat title="Unread" value={stats.unread} icon={<Bell size={22} />} />
  <MessageStat title="Sent" value={stats.sent} icon={<Send size={22} />} />
  <MessageStat
  title={isTenant ? 'My Landlord' : isLandlord ? 'My Tenants' : 'Available Recipients'}
  value={stats.recipients}
  icon={<UsersRound size={22} />}
  />
  </section>

  <section className="grid min-h-[680px] grid-cols-1 overflow-hidden rounded-[30px] bg-[#181818] ring-1 ring-white/[0.05] xl:grid-cols-[390px_1fr]">
  <aside className="border-b border-white/[0.06] bg-[#151515] p-5 xl:border-b-0 xl:border-r">
  <div>
  <h2 className="text-lg font-black text-white">Profiles</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  {isTenant
  ? 'Your linked landlord and any official officer/admin conversation are shown.'
  : isLandlord
  ? 'Linked tenants plus any official officer/admin conversation are shown.'
  : 'Select a tenant, landlord or system user. Linked profiles are de-duplicated by email.'}
  </p>
  </div>

  <div className="mt-5 space-y-3">
  <div className="relative">
  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#0d919c]" size={17} />
  <input
  value={search}
  onChange={(event) => setSearch(event.target.value)}
  placeholder="Search profile..."
  className="h-12 w-full rounded-[16px] border border-white/[0.06] bg-[#202020] pl-11 pr-4 text-sm text-white outline-none placeholder:text-[#8f8f8f] focus:border-[#0d919c]"
  />
  </div>

  <div className="relative">
  <Filter className="absolute left-4 top-1/2 -translate-y-1/2 text-[#0d919c]" size={17} />
  <select
  value={recipientType}
  onChange={(event) => {
  setRecipientType(event.target.value as any);
  setSelected(null);
  setThread([]);
  }}
  className="h-12 w-full rounded-[16px] border border-white/[0.06] bg-[#202020] pl-11 pr-4 text-sm font-bold text-white outline-none focus:border-[#0d919c]" > {visibleRecipientTypes.map((item) => (
  <option key={item.value} value={item.value}>
  {item.label}
  </option>
  ))}
  </select>
  </div>
  </div>

  <div className="mt-5 max-h-[485px] space-y-5 overflow-y-auto pr-1">
  {loadingRecipients && (
  <div className="rounded-[18px] bg-[#202020] p-4 text-sm text-[#9ca3af]">
  Loading profiles...
  </div>
  )}

  {!loadingRecipients && recipients.length === 0 && (
  <div className="rounded-[18px] bg-[#202020] p-4 text-sm text-[#9ca3af]">
  No profiles found.
  </div>
  )}

  {!loadingRecipients &&
  Object.entries(groupedRecipients).map(([group, items]) => (
  <div key={group}>
  <div className="mb-2 text-xs font-black uppercase tracking-wide text-[#7588a5]">
  {group}
  </div>

  <div className="space-y-2">
  {items.map((recipient) => {
  const active = selected?.id === recipient.id && selected?.type === recipient.type;

  return (
  <button
  key={`${recipient.type}-${recipient.id}`}
  onClick={() => chooseRecipient(recipient)}
  className={`w-full rounded-[18px] p-4 text-left transition ${
  active
  ? 'bg-[#0d919c]/20 ring-1 ring-[#0d919c]/40'
  : 'bg-[#202020] hover:bg-[#262626]'
  }`} > <div className="flex items-center gap-3">
  <ProfileIcon type={recipient.type} />
  <div className="min-w-0 flex-1">
  <div className="truncate text-sm font-black text-white">
  {recipient.name}
  </div>
  <div className="truncate text-xs text-[#9ca3af]">
  {recipient.role || recipient.phone || recipient.email || recipient.type}
  </div>
  </div>
  </div>
  </button>
  );
  })}
  </div>
  </div>
  ))}
  </div>
  </aside>

  <main className="flex min-h-[680px] flex-col bg-[#202020]">
  <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#181818] p-5">
  {selected ? (
  <div className="flex items-center gap-4">
  <ProfileIcon type={selected.type} large />
  <div>
  <h2 className="text-lg font-black text-white">{selected.name}</h2>
  <p className="text-sm text-[#9ca3af]">
  {selected.type} - {selected.email || selected.phone || selected.role || 'TPOMS profile'}
  </p>
  </div>
  </div>
  ) : (
  <div>
  <h2 className="text-lg font-black text-white">No profile selected</h2>
  <p className="text-sm text-[#9ca3af]">Choose a recipient to start communication.</p>
  </div>
  )}

  <span className="rounded-full bg-[#0d919c]/15 px-3 py-1 text-xs font-black text-[#12d7e6]">
  Secure Internal Messaging
  </span>
  </div>

  <div className="flex-1 space-y-4 overflow-y-auto p-6">
  {loadingThread && (
  <div className="rounded-[18px] bg-[#181818] p-4 text-sm text-[#9ca3af]">
  Loading conversation...
  </div>
  )}

  {!loadingThread && selected && thread.length === 0 && (
  <div className="flex h-full items-center justify-center">
  <div className="max-w-md rounded-[24px] bg-[#181818] p-6 text-center ring-1 ring-white/[0.05]">
  <MessageSquare className="mx-auto text-[#12d7e6]" size={34} />
  <h3 className="mt-4 text-lg font-black text-white">Start a conversation</h3>
  <p className="mt-2 text-sm leading-6 text-[#9ca3af]">
  {isTenant
  ? 'Send a direct message to your landlord or reply to an official officer/admin conversation.'
  : isLandlord
  ? 'Send a direct message to a linked tenant or reply to an official officer/admin conversation.'
  : 'Send an internal TPOMS message to the selected tenant, landlord, officer or administrator.'}
  </p>
  </div>
  </div>
  )}

  {!loadingThread && !selected && (
  <div className="flex h-full items-center justify-center">
  <div className="max-w-md rounded-[24px] bg-[#181818] p-6 text-center ring-1 ring-white/[0.05]">
  <MessageSquare className="mx-auto text-[#12d7e6]" size={34} />
  <h3 className="mt-4 text-lg font-black text-white">Select a profile</h3>
  <p className="mt-2 text-sm leading-6 text-[#9ca3af]">
  Choose a profile from the left panel to open a conversation.
  </p>
  </div>
  </div>
  )}

  {!loadingThread &&
  thread.map((item) => {
  const senderName = item.metadata?.senderName || item.sender || 'TPOMS User';
  const sentByMe =
  item.metadata?.senderEmail &&
  user.email &&
  String(item.metadata.senderEmail).toLowerCase() === String(user.email).toLowerCase();

  return (
  <div key={item.id} className={`flex ${sentByMe ? 'justify-end' : 'justify-start'}`}>
  <div
  className={`max-w-[76%] rounded-[22px] px-5 py-4 ${
  sentByMe
  ? 'bg-[#0d919c] text-white'
  : 'bg-[#181818] text-[#d7dddb] ring-1 ring-white/[0.05]'
  }`} > <div className={`mb-1 text-xs font-black ${sentByMe ? 'text-white/80' : 'text-[#12d7e6]'}`}>
  {sentByMe ? 'You' : senderName}
  </div>

  <p className="text-sm leading-6">{item.message}</p>

  <div className={`mt-2 text-[11px] ${sentByMe ? 'text-white/70' : 'text-[#8f8f8f]'}`}>
  {formatDate(item.createdAt)} - {item.status}
  </div>
  </div>
  </div>
  );
  })}
  </div>

  <form onSubmit={sendMessage} className="border-t border-white/[0.06] bg-[#181818] p-5">
  <div className="flex gap-3">
  <input
  value={message}
  onChange={(event) => setMessage(event.target.value)}
  disabled={!selected || sending || loadingThread}
  placeholder={selected ? `Message ${selected.name}...` : 'Select a recipient first'}
  className="h-13 min-h-[52px] flex-1 rounded-[17px] border border-white/[0.06] bg-[#202020] px-5 text-sm text-white outline-none placeholder:text-[#8f8f8f] focus:border-[#0d919c] disabled:cursor-not-allowed disabled:opacity-60"
  />

  <button
  disabled={!selected || sending || loadingThread || !message.trim()}
  className="flex min-h-[52px] items-center gap-2 rounded-[17px] bg-[#0d919c] px-6 text-sm font-black text-white transition hover:bg-[#0a7e86] disabled:cursor-not-allowed disabled:opacity-50" > <Send size={17} />
  {sending ? 'Sending...' : 'Send'}
  </button>
  </div>
  </form>
  </main>
  </section>
  </div>
  </TpomsAppShell>
  );
}

function MessageStat({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
  <div className="rounded-[24px] bg-[#181818] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start justify-between">
  <div>
  <p className="text-sm text-[#9ca3af]">{title}</p>
  <h2 className="mt-3 text-[28px] font-black text-white">{Number(value || 0).toLocaleString()}</h2>
  </div>

  <div className="flex h-12 w-12 items-center justify-center rounded-[16px] bg-[#0d919c]/15 text-[#12d7e6]">
  {icon}
  </div>
  </div>
  </div>
  );
}

function ProfileIcon({ type, large }: { type: RecipientType; large?: boolean }) {
  const size = large ? 'h-14 w-14 rounded-[20px]' : 'h-11 w-11 rounded-[16px]';

  const icon =
  type === 'TENANT' ? (
  <UserRound size={large ? 24 : 19} />
  ) : type === 'LANDLORD' ? (
  <Building2 size={large ? 24 : 19} />
  ) : (
  <ShieldCheck size={large ? 24 : 19} />
  );

  return (
  <div className={`flex shrink-0 items-center justify-center bg-[#0d919c]/15 text-[#12d7e6] ${size}`}>
  {icon}
  </div>
  );
}

function normalizeThread(payload: any): MessageItem[] {
  const source = Array.isArray(payload)
  ? payload
  : Array.isArray(payload?.data)
  ? payload.data
  : Array.isArray(payload?.items)
  ? payload.items
  : Array.isArray(payload?.messages)
  ? payload.messages
  : [];

  return source.map((item: any) => ({
  id: String(item.id || crypto.randomUUID()),
  sender: item.sender || item.senderName || item.metadata?.senderName || item.title || 'TPOMS User',
  recipientName: item.recipientName || item.metadata?.recipientName || 'TPOMS Recipient',
  title: item.title || 'Internal message',
  message: item.message || item.text || '',
  status: item.status || 'PENDING',
  createdAt: item.createdAt || new Date().toISOString(),
  metadata: item.metadata || {},
  }));
}

function formatDate(value?: string) {
  if (!value) return '-';

  try {
  return new Date(value).toLocaleString('en-GB', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  });
  } catch {
  return value;
  }
}
