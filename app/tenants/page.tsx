'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, BadgeCheck, Ban, CheckCircle2, Eye, FileText, Home, Loader2, Mail, MessageSquare, Pencil, Phone, RefreshCw, Search, ShieldAlert, UserRound, UsersRound, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getAuthUser, getToken, type AuthUser } from '@/lib/auth';
import { TpomsAppShell } from '@/components/layout/tpoms-app-shell';
import { isReadOnlyRole, normalizeRole } from '@/lib/rbac/permissions';

type TenantStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'BLACKLISTED';

type Occupancy = {
  id: string;
  status: string;
  isCurrent: boolean;
  startDate: string;
  property?: {
  propertyName?: string | null;
  houseNumber?: string | null;
  propertyType?: string | null;
  } | null;
  unit?: {
  unitNumber?: string | null;
  unitType?: string | null;
  monthlyRent?: string | number | null;
  } | null;
};

type Tenant = {
  id: string;
  fullName: string;
  phone: string;
  email?: string | null;
  nidaNumber?: string | null;
  occupation?: string | null;
  emergencyContact?: string | null;
  status: TenantStatus;
  createdAt: string;
  occupancies?: Occupancy[];
  portalAccount?: {
  id: string;
  email: string;
  role: string;
  temporaryPassword: string;
  credentialsNotificationQueued?: boolean;
  } | null;
};

type Stats = {
  total: number;
  active: number;
  inactive: number;
  suspended: number;
  blacklisted: number;
  currentlyOccupied: number;
};

type TenantForm = {
  fullName: string;
  phone: string;
  email: string;
  nidaNumber: string;
  occupation: string;
  emergencyContact: string;
  status: TenantStatus;
};

type ApiList<T> = { data?: T[] };

type NidaValidationResponse = {
  valid: boolean;
  available: boolean;
  normalizedNida?: string;
  formattedNida?: string;
  dateOfBirth?: string;
  age?: number;
  duplicateScope?: string;
  message?: string;
};

type ContactFieldValidation = {
  valid: boolean;
  available: boolean;
  value?: string;
  normalized?: string;
  duplicateScope?: string;
  message?: string;
};

type ContactValidationResponse = {
  email?: ContactFieldValidation;
  phone?: ContactFieldValidation;
};

type NidaClientValidation = {
  valid: boolean;
  normalized: string;
  formatted: string;
  dateOfBirth?: string;
  age?: number;
  message: string;
};

type PhoneClientValidation = {
  valid: boolean;
  normalized: string;
  message: string;
};

type EmailClientValidation = {
  valid: boolean;
  normalized: string;
  message: string;
};

const emptyStats: Stats = {
  total: 0,
  active: 0,
  inactive: 0,
  suspended: 0,
  blacklisted: 0,
  currentlyOccupied: 0,
};

const emptyForm: TenantForm = {
  fullName: '',
  phone: '',
  email: '',
  nidaNumber: '',
  occupation: '',
  emergencyContact: '',
  status: 'ACTIVE',
};

const statuses: TenantStatus[] = ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'BLACKLISTED'];

export default function TenantsPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);

  const [search, setSearch] = useState('');
  const [form, setForm] = useState<TenantForm>(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<{
  fullName: string;
  email: string;
  password: string;
  role: string;
  queued: boolean;
  } | null>(null);

  const role = normalizeRole(user?.role);
  const canManage =
  !isReadOnlyRole(user?.role) &&
  ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER'].includes(role);

  const safeTenants = useMemo(() => (Array.isArray(tenants) ? tenants : []), [tenants]);

  const currentOccupancy = useMemo(() => {
  return (selectedTenant?.occupancies || []).find(
  (item) => item.isCurrent && String(item.status).toUpperCase() === 'ACTIVE',
  );
  }, [selectedTenant]);

  useEffect(() => {
  const token = getToken();
  const auth = getAuthUser();

  if (!token || !auth) {
  router.replace('/');
  return;
  }

  setUser({ ...auth, role: normalizeRole(auth.role) });
  initializePage();
  }, [router]);

  useEffect(() => {
  const timer = setTimeout(() => {
  loadTenants();
  }, 350);

  return () => clearTimeout(timer);
  }, [search]);

  function showNotice(type: 'success' | 'error', text: string) {
  setNotice({ type, text });
  window.setTimeout(() => setNotice(null), 4500);
  }

  async function initializePage() {
  setLoading(true);

  try {
  await Promise.all([loadStats(), loadTenants()]);
  } finally {
  setLoading(false);
  }
  }

  async function loadStats() {
  try {
  const data = await apiFetch<Partial<Stats>>('/tenants/stats');
  setStats({ ...emptyStats, ...data });
  } catch {
  setStats(emptyStats);
  }
  }

  async function loadTenants() {
  try {
  const url = search.trim()
  ? `/tenants?search=${encodeURIComponent(search.trim())}`
  : '/tenants';

  const response = await apiFetch<Tenant[] | ApiList<Tenant>>(url);
  setTenants(
  Array.isArray(response)
  ? response
  : Array.isArray(response.data)
  ? response.data
  : [],
  );
  } catch {
  setTenants([]);
  }
  }

  async function openTenant(id: string) {
  try {
  const data = await apiFetch<Tenant>(`/tenants/${id}`);
  setSelectedTenant(data);
  setDrawerOpen(true);
  } catch {
  showNotice('error', 'Failed to open tenant details');
  }
  }

  function startCreateTenant() {
  setEditingId('');
  setForm(emptyForm);
  setFormOpen(true);
  }

  function startEditTenant(tenant: Tenant) {
  setEditingId(tenant.id);
  setForm({
  fullName: tenant.fullName || '',
  phone: tenant.phone || '',
  email: tenant.email || '',
  nidaNumber: tenant.nidaNumber || '',
  occupation: tenant.occupation || '',
  emergencyContact: tenant.emergencyContact || '',
  status: tenant.status || 'ACTIVE',
  });
  setFormOpen(true);
  }

  async function saveTenant(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();

  if (!canManage) {
  showNotice('error', 'You are not allowed to manage tenants');
  return;
  }

  const phoneClient = validateTanzaniaPhone(form.phone);
  const emailClient = validateEmailClient(form.email);
  const nidaClient = validateNidaClient(form.nidaNumber);

  if (!form.fullName.trim()) {
  showNotice('error', 'Full name is required');
  return;
  }

  if (!phoneClient.valid) {
  showNotice('error', phoneClient.message);
  return;
  }

  if (!emailClient.valid) {
  showNotice('error', emailClient.message);
  return;
  }

  if (!nidaClient.valid) {
  showNotice('error', nidaClient.message);
  return;
  }

  setSaving(true);

  try {
  const payload = {
  fullName: form.fullName.trim(),
  phone: phoneClient.normalized,
  email: emailClient.normalized,
  nidaNumber: nidaClient.normalized,
  occupation: form.occupation.trim() || undefined,
  emergencyContact: normalizeOptionalTanzaniaPhone(form.emergencyContact),
  status: form.status,
  };

  const saved = editingId
  ? await apiFetch<Tenant>(`/tenants/${editingId}`, {
  method: 'PATCH',
  body: JSON.stringify(payload),
  })
  : await apiFetch<Tenant>('/tenants', {
  method: 'POST',
  body: JSON.stringify(payload),
  });

  if (!editingId && saved.portalAccount) {
  setCreatedCredentials({
  fullName: saved.fullName,
  email: saved.portalAccount.email,
  password: saved.portalAccount.temporaryPassword,
  role: saved.portalAccount.role || 'TENANT',
  queued: Boolean(saved.portalAccount.credentialsNotificationQueued),
  });
  }

  showNotice('success', editingId ? 'Tenant updated successfully' : 'Tenant registered successfully');
  setSelectedTenant(saved);
  setDrawerOpen(true);
  setFormOpen(false);
  setEditingId('');
  setForm(emptyForm);

  await Promise.all([loadStats(), loadTenants()]);
  } catch (error) {
  showNotice('error', error instanceof Error ? error.message : 'Failed to save tenant');
  } finally {
  setSaving(false);
  }
  }

  async function changeStatus(tenant: Tenant, status: TenantStatus) {
  if (!canManage) {
  showNotice('error', 'You are not allowed to update tenant status');
  return;
  }

  if (!confirm(`Change tenant status to ${status}?`)) return;

  try {
  await apiFetch(`/tenants/${tenant.id}`, {
  method: 'PATCH',
  body: JSON.stringify({ status }),
  });

  showNotice('success', `Tenant status changed to ${status}`);
  await Promise.all([loadStats(), loadTenants()]);
  await openTenant(tenant.id);
  } catch {
  showNotice('error', 'Failed to update tenant status');
  }
  }

  function exportCsv() {
  const rows = [
  ['Full Name', 'Phone', 'Email', 'NIDA', 'Occupation', 'Status', 'Created At'],
  ...safeTenants.map((tenant) => [
  tenant.fullName,
  tenant.phone,
  tenant.email || '',
  tenant.nidaNumber || '',
  tenant.occupation || '',
  tenant.status,
  tenant.createdAt,
  ]),
  ];

  const csv = rows
  .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
  .join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `tpoms-tenants-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  window.URL.revokeObjectURL(url);
  }

  if (!user) {
  return (
  <main className="flex min-h-screen items-center justify-center bg-[var(--tp-shell-bg)] text-white">
  Loading...
  </main>
  );
  }

  return (
  <TpomsAppShell
  user={user}
  activePath="/tenants"
  title="Tenant Registry"
  subtitle="Citizen occupancy profiles, tenant movement intelligence and portal access."
  actions={
  <div className="flex flex-wrap gap-2">
  <button
  onClick={exportCsv}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-white/[0.05] px-5 text-sm font-black text-[#d7dddb] transition hover:bg-white/[0.1] hover:text-white" > <FileText size={16} />
  Export
  </button>

  {canManage && (
  <button
  onClick={startCreateTenant}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0a7e86]" > <UserRound size={16} />
  Register Tenant
  </button>
  )}

  <button
  onClick={initializePage}
  disabled={loading}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white transition hover:bg-[var(--tp-control-hover)] disabled:opacity-60" > <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
  {loading ? 'Refreshing...' : 'Refresh'}
  </button>
  </div>
  } > <div className="space-y-6">
  {notice && <Toast type={notice.type} text={notice.text} onClose={() => setNotice(null)} />}

  {createdCredentials && (
  <section className="rounded-[26px] bg-[#12341a] p-5 text-[#dffce6] ring-1 ring-[#59c86b]/25">
  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
  <div>
  <h2 className="text-xl font-black text-white">Tenant Portal Account Created</h2>
  <p className="mt-1 text-sm text-[#dffce6]/80">
  Credentials are visible here and also queued as EMAIL + IN_APP notification.
  </p>

  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
  <CredentialBox label="Name" value={createdCredentials.fullName} />
  <CredentialBox label="Email" value={createdCredentials.email} />
  <CredentialBox label="Password" value={createdCredentials.password} />
  <CredentialBox label="Role" value={createdCredentials.role} />
  </div>
  </div>

  <div className="flex flex-wrap gap-2">
  <button
  onClick={async () => {
  await navigator.clipboard.writeText(`TPOMS TENANT PORTAL ACCOUNT\\n\\nName: ${createdCredentials.fullName}\\nEmail: ${createdCredentials.email}\\nPassword: ${createdCredentials.password}\\nRole: ${createdCredentials.role}`);
  showNotice('success', 'Credentials copied');
  }}
  className="rounded-[15px] bg-white/[0.08] px-4 py-3 text-sm font-black text-white" > Copy Credentials
  </button>

  <button
  onClick={() => setCreatedCredentials(null)}
  className="rounded-[15px] bg-white/[0.08] px-4 py-3 text-sm font-black text-white" > Close
  </button>
  </div>
  </div>
  </section>
  )}

  <section className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-6">
  <StatCard title="Total Tenants" value={stats.total} icon={<UsersRound size={22} />} tone="cyan" />
  <StatCard title="Active" value={stats.active} icon={<BadgeCheck size={22} />} tone="green" />
  <StatCard title="Inactive" value={stats.inactive} icon={<UserRound size={22} />} tone="blue" />
  <StatCard title="Suspended" value={stats.suspended} icon={<Ban size={22} />} tone="yellow" />
  <StatCard title="Blacklisted" value={stats.blacklisted} icon={<ShieldAlert size={22} />} tone="red" />
  <StatCard title="Occupied" value={stats.currentlyOccupied} icon={<Home size={22} />} tone="cyan" />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">Tenant Intelligence Registry</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Search tenants, open profile drawers, send messages and track occupancy history.
  </p>
  </div>

  <div className="relative w-full xl:w-[420px]">
  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#0d919c]" size={17} />
  <input
  value={search}
  onChange={(event) => setSearch(event.target.value)}
  className="h-12 w-full rounded-[16px] border border-white/[0.05] bg-[var(--tp-control-surface)] pl-11 pr-4 text-sm text-white outline-none placeholder:text-[#8f8f8f] focus:border-[#0d919c]/50"
  placeholder="Search tenant, phone, email, NIDA..."
  />
  </div>
  </div>

  <div className="mt-5 overflow-hidden rounded-[24px] border border-white/[0.06]">
  <div className="max-h-[760px] overflow-auto">
  <table className="w-full min-w-[980px] text-left text-sm">
  <thead className="sticky top-0 z-10 bg-[var(--tp-card-row)] text-xs uppercase tracking-wide text-[#9ca3af]">
  <tr>
  <th className="px-4 py-3">Tenant</th>
  <th className="px-4 py-3">Contacts</th>
  <th className="px-4 py-3">NIDA</th>
  <th className="px-4 py-3">Occupancy</th>
  <th className="px-4 py-3">Status</th>
  <th className="px-4 py-3">Created</th>
  <th className="px-4 py-3 text-right">Actions</th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] bg-[var(--tp-card-surface)]">
  {safeTenants.map((tenant) => {
  const activeOccupancy = (tenant.occupancies || []).find(
  (item) => item.isCurrent && String(item.status).toUpperCase() === 'ACTIVE',
  );

  return (
  <tr key={tenant.id} className="transition hover:bg-[var(--tp-card-hover)]">
  <td className="px-4 py-4">
  <div className="flex items-center gap-3">
  <Avatar />
  <div>
  <div className="font-black text-white">{tenant.fullName}</div>
  <div className="mt-1 text-xs text-[#9ca3af]">
  {tenant.occupation || 'No occupation recorded'}
  </div>
  </div>
  </div>
  </td>

  <td className="px-4 py-4">
  <div className="flex items-center gap-2 font-bold text-[#d7dddb]">
  <Phone size={14} className="text-[#12d7e6]" />
  {tenant.phone}
  </div>

  <div className="mt-1 flex items-center gap-2 text-xs text-[#9ca3af]">
  <Mail size={13} />
  {tenant.email || '-'}
  </div>
  </td>

  <td className="px-4 py-4 font-bold text-[#d7dddb]">
  {tenant.nidaNumber || '-'}
  </td>

  <td className="px-4 py-4">
  {activeOccupancy ? (
  <div>
  <div className="text-xs font-black text-[#59c86b]">CURRENT</div>
  <div className="mt-1 max-w-[220px] truncate text-sm font-bold text-white">
  {activeOccupancy.property?.propertyName ||
  activeOccupancy.property?.houseNumber ||
  activeOccupancy.property?.propertyType ||
  'Active property'}
  </div>
  </div>
  ) : (
  <span className="rounded-full bg-white/[0.06] px-3 py-1 text-xs font-black text-[#9ca3af]">
  NO ACTIVE OCCUPANCY
  </span>
  )}
  </td>

  <td className="px-4 py-4">
  <StatusBadge status={tenant.status} />
  </td>

  <td className="px-4 py-4 font-bold text-[#d7dddb]">
  {formatDate(tenant.createdAt)}
  </td>

  <td className="px-4 py-4">
  <div className="flex justify-end gap-2">
  <IconButton title="Details" onClick={() => openTenant(tenant.id)} icon={<Eye size={15} />} />
  <IconButton
  title="Message"
  onClick={() => router.push(`/messages?recipientType=TENANT&recipientId=${tenant.id}`)}
  icon={<MessageSquare size={15} />}
  />
  {canManage && (
  <IconButton title="Edit" onClick={() => startEditTenant(tenant)} icon={<Pencil size={15} />} />
  )}
  {canManage && tenant.status !== 'SUSPENDED' && (
  <IconButton
  title="Suspend"
  danger
  onClick={() => changeStatus(tenant, 'SUSPENDED')}
  icon={<Ban size={15} />}
  />
  )}
  </div>
  </td>
  </tr>
  );
  })}

  {safeTenants.length === 0 && (
  <tr>
  <td colSpan={7} className="px-4 py-10 text-center text-[#9ca3af]">
  No tenants found.
  </td>
  </tr>
  )}
  </tbody>
  </table>
  </div>
  </div>
  </section>

  <TenantDrawer
  tenant={selectedTenant}
  open={drawerOpen}
  currentOccupancy={currentOccupancy}
  canManage={canManage}
  onClose={() => setDrawerOpen(false)}
  onEdit={() => selectedTenant && startEditTenant(selectedTenant)}
  onActivate={() => selectedTenant && changeStatus(selectedTenant, 'ACTIVE')}
  onMessage={() => selectedTenant && router.push(`/messages?recipientType=TENANT&recipientId=${selectedTenant.id}`)}
  onOpenOccupancy={() => selectedTenant && router.push(`/occupancy?tenantId=${selectedTenant.id}`)}
  />

  {formOpen && (
  <TenantModal
  form={form}
  editing={Boolean(editingId)}
  editingId={editingId}
  existingTenants={safeTenants}
  saving={saving}
  onClose={() => setFormOpen(false)}
  onSubmit={saveTenant}
  onChange={(next) => setForm((prev) => ({ ...prev, ...next }))}
  />
  )}
  </div>
  </TpomsAppShell>
  );
}

function TenantDrawer({
  tenant,
  open,
  currentOccupancy,
  canManage,
  onClose,
  onEdit,
  onActivate,
  onMessage,
  onOpenOccupancy,
}: {
  tenant: Tenant | null;
  open: boolean;
  currentOccupancy: Occupancy | undefined;
  canManage: boolean;
  onClose: () => void;
  onEdit: () => void;
  onActivate: () => void;
  onMessage: () => void;
  onOpenOccupancy: () => void;
}) {
  if (!open || !tenant) return null;

  const occupancies = tenant.occupancies || [];
  const activeCount = occupancies.filter((item) => String(item.status).toUpperCase() === 'ACTIVE').length;

  return (
  <div className="fixed inset-0 z-[99998]">
  <button className="absolute inset-0 bg-black/60 backdrop-blur-[3px]" onClick={onClose} />

  <aside className="absolute right-0 top-0 h-full w-full max-w-[560px] overflow-y-auto border-l border-white/[0.06] bg-[var(--tp-card-row)] shadow-[0_30px_100px_rgba(0,0,0,0.65)]">
  <div className="sticky top-0 z-10 border-b border-white/[0.06] bg-[var(--tp-card-surface)] px-6 py-5 backdrop-blur-xl">
  <div className="flex items-start justify-between gap-4">
  <div>
  <div className="text-xs font-black uppercase tracking-[0.24em] text-[#12d7e6]">Tenant Intelligence</div>
  <h2 className="mt-2 text-xl font-black text-white">{tenant.fullName}</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">{tenant.email || tenant.phone}</p>
  </div>

  <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-white/[0.05] text-[#9ca3af] hover:text-white">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 flex flex-wrap gap-2">
  <StatusBadge status={tenant.status} />
  <Pill label={`${occupancies.length} OCCUPANCY RECORDS`} />
  {activeCount > 0 && <Pill label={`${activeCount} ACTIVE`} green />}
  </div>
  </div>

  <div className="space-y-5 p-6">
  <section className="grid grid-cols-2 gap-4">
  <Metric title="Occupancies" value={occupancies.length} />
  <Metric title="Active Links" value={activeCount} />
  </section>

  <Panel title="Tenant Profile">
  <Info label="Phone" value={tenant.phone || '-'} />
  <Info label="Email" value={tenant.email || '-'} />
  <Info label="NIDA" value={tenant.nidaNumber || '-'} />
  <Info label="Occupation" value={tenant.occupation || '-'} />
  <Info label="Emergency Contact" value={tenant.emergencyContact || '-'} />
  <Info label="Registered" value={formatDate(tenant.createdAt)} />
  </Panel>

  <Panel title="Current Occupancy">
  {!currentOccupancy ? (
  <div className="rounded-[18px] bg-[var(--tp-card-surface)] p-4 text-sm text-[#9ca3af] ring-1 ring-white/[0.04]">
  No active occupancy found for this tenant.
  </div>
  ) : (
  <div className="rounded-[18px] bg-[var(--tp-card-surface)] p-4 ring-1 ring-white/[0.04]">
  <Info
  label="Property"
  value={
  currentOccupancy.property?.propertyName ||
  currentOccupancy.property?.houseNumber ||
  currentOccupancy.property?.propertyType ||
  '-'
  }
  />
  <Info label="Unit" value={currentOccupancy.unit?.unitNumber || '-'} />
  <Info label="Rent" value={money(currentOccupancy.unit?.monthlyRent)} />
  <Info label="Move In" value={formatDate(currentOccupancy.startDate)} />
  </div>
  )}
  </Panel>

  <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
  <DrawerButton label="Send Message" onClick={onMessage} />
  <DrawerButton label="View Occupancy" onClick={onOpenOccupancy} />
  {canManage && <DrawerButton label="Edit Tenant" onClick={onEdit} />}
  {canManage && tenant.status !== 'ACTIVE' && <DrawerButton label="Activate Tenant" onClick={onActivate} />}
  </section>
  </div>
  </aside>
  </div>
  );
}

function TenantModal({
  form,
  editing,
  editingId,
  existingTenants,
  saving,
  onClose,
  onSubmit,
  onChange,
}: {
  form: TenantForm;
  editing: boolean;
  editingId: string;
  existingTenants: Tenant[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onChange: (next: Partial<TenantForm>) => void;
}) {
  const [checkingNida, setCheckingNida] = useState(false);
  const [checkingContact, setCheckingContact] = useState(false);
  const [nidaServer, setNidaServer] = useState<NidaValidationResponse | null>(null);
  const [contactServer, setContactServer] = useState<ContactValidationResponse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const nidaClient = useMemo(() => validateNidaClient(form.nidaNumber), [form.nidaNumber]);
  const phoneClient = useMemo(() => validateTanzaniaPhone(form.phone), [form.phone]);
  const emailClient = useMemo(() => validateEmailClient(form.email), [form.email]);

  const localDuplicateNida = useMemo(() => {
  if (!nidaClient.valid) return false;
  return existingTenants.some(
  (tenant) => tenant.id !== editingId && normalizeNida(tenant.nidaNumber || '') === nidaClient.normalized,
  );
  }, [editingId, existingTenants, nidaClient.normalized, nidaClient.valid]);

  const localDuplicateEmail = useMemo(() => {
  if (!emailClient.valid) return false;
  return existingTenants.some(
  (tenant) => tenant.id !== editingId && normalizeEmail(tenant.email || '') === emailClient.normalized,
  );
  }, [editingId, existingTenants, emailClient.normalized, emailClient.valid]);

  const localDuplicatePhone = useMemo(() => {
  if (!phoneClient.valid) return false;
  return existingTenants.some(
  (tenant) => tenant.id !== editingId && normalizePhoneDigits(tenant.phone || '') === phoneClient.normalized,
  );
  }, [editingId, existingTenants, phoneClient.normalized, phoneClient.valid]);

  useEffect(() => {
  setNidaServer(null);

  if (!nidaClient.valid) {
  setCheckingNida(false);
  return;
  }

  if (localDuplicateNida) {
  setCheckingNida(false);
  setNidaServer({
  valid: true,
  available: false,
  normalizedNida: nidaClient.normalized,
  formattedNida: nidaClient.formatted,
  message: 'This NIDA/NIN already exists in the loaded tenant registry.',
  });
  return;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(async () => {
  setCheckingNida(true);
  try {
  const query = new URLSearchParams({ nidaNumber: nidaClient.normalized });
  if (editingId) query.set('excludeId', editingId);
  const payload = await apiFetch<NidaValidationResponse>(`/tenants/validate-nida?${query.toString()}`, {
  signal: controller.signal,
  });
  setNidaServer(payload);
  } catch (err: any) {
  if (err?.name !== 'AbortError') {
  setNidaServer({
  valid: nidaClient.valid,
  available: !localDuplicateNida,
  normalizedNida: nidaClient.normalized,
  formattedNida: nidaClient.formatted,
  message: 'Format is valid. Server uniqueness will be enforced when saving.',
  });
  }
  } finally {
  setCheckingNida(false);
  }
  }, 450);

  return () => {
  window.clearTimeout(timer);
  controller.abort();
  };
  }, [editingId, localDuplicateNida, nidaClient.formatted, nidaClient.normalized, nidaClient.valid]);

  useEffect(() => {
  setContactServer(null);

  if (!emailClient.valid && !phoneClient.valid) {
  setCheckingContact(false);
  return;
  }

  if (localDuplicateEmail || localDuplicatePhone) {
  setCheckingContact(false);
  setContactServer({
  email: emailClient.valid
  ? {
  valid: true,
  available: !localDuplicateEmail,
  value: emailClient.normalized,
  message: localDuplicateEmail ? 'Email already exists in the loaded tenant registry.' : 'Email format is valid.',
  }
  : undefined,
  phone: phoneClient.valid
  ? {
  valid: true,
  available: !localDuplicatePhone,
  normalized: phoneClient.normalized,
  message: localDuplicatePhone ? 'Phone already exists in the loaded tenant registry.' : 'Phone format is valid.',
  }
  : undefined,
  });
  return;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(async () => {
  setCheckingContact(true);
  try {
  const query = new URLSearchParams();
  if (emailClient.valid) query.set('email', emailClient.normalized);
  if (phoneClient.valid) query.set('phone', phoneClient.normalized);
  if (editingId) query.set('excludeId', editingId);
  const payload = await apiFetch<ContactValidationResponse>(`/tenants/validate-contact?${query.toString()}`, {
  signal: controller.signal,
  });
  setContactServer(payload);
  } catch (err: any) {
  if (err?.name !== 'AbortError') {
  setContactServer({
  email: emailClient.valid
  ? { valid: true, available: !localDuplicateEmail, value: emailClient.normalized, message: 'Email format is valid.' }
  : undefined,
  phone: phoneClient.valid
  ? { valid: true, available: !localDuplicatePhone, normalized: phoneClient.normalized, message: 'Phone format is valid.' }
  : undefined,
  });
  }
  } finally {
  setCheckingContact(false);
  }
  }, 450);

  return () => {
  window.clearTimeout(timer);
  controller.abort();
  };
  }, [editingId, emailClient.normalized, emailClient.valid, localDuplicateEmail, localDuplicatePhone, phoneClient.normalized, phoneClient.valid]);

  function updateField(key: keyof TenantForm, value: string) {
  setFormError(null);

  if (key === 'nidaNumber') {
  onChange({ nidaNumber: formatNida(value) });
  return;
  }

  if (key === 'phone' || key === 'emergencyContact') {
  onChange({ [key]: formatTanzaniaPhone(value) } as Partial<TenantForm>);
  return;
  }

  if (key === 'email') {
  onChange({ email: value.trim().toLowerCase() });
  return;
  }

  onChange({ [key]: value } as Partial<TenantForm>);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
  if (form.fullName.trim().length < 3) {
  event.preventDefault();
  setFormError('Enter the tenant full name.');
  return;
  }

  if (!phoneClient.valid) {
  event.preventDefault();
  setFormError(phoneClient.message);
  return;
  }

  if (!emailClient.valid) {
  event.preventDefault();
  setFormError(emailClient.message);
  return;
  }

  if (!nidaClient.valid) {
  event.preventDefault();
  setFormError(nidaClient.message);
  return;
  }

  if (nidaServer?.available === false) {
  event.preventDefault();
  setFormError(nidaServer.message || 'NIDA/NIN already exists.');
  return;
  }

  if (contactServer?.email?.available === false) {
  event.preventDefault();
  setFormError(contactServer.email.message || 'Email already exists.');
  return;
  }

  if (contactServer?.phone?.available === false) {
  event.preventDefault();
  setFormError(contactServer.phone.message || 'Phone number already exists.');
  return;
  }

  onSubmit(event);
  }

  const nidaOk = nidaClient.valid && !checkingNida && nidaServer?.available !== false;
  const emailOk = emailClient.valid && !checkingContact && contactServer?.email?.available !== false;
  const phoneOk = phoneClient.valid && !checkingContact && contactServer?.phone?.available !== false;
  const submitDisabled =
  saving ||
  checkingNida ||
  checkingContact ||
  form.fullName.trim().length < 3 ||
  !phoneClient.valid ||
  !emailClient.valid ||
  !nidaClient.valid ||
  nidaServer?.available === false ||
  contactServer?.email?.available === false ||
  contactServer?.phone?.available === false;

  return (
  <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[3px]">
  <form onSubmit={handleSubmit} className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-5">
  <div>
  <div className="text-xs font-black uppercase tracking-[0.24em] text-[#12d7e6]">Tenant Registry</div>
  <h2 className="mt-2 text-2xl font-black text-white">{editing ? 'Edit Tenant Profile' : 'Register New Tenant'}</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">Email is required because TPOMS creates tenant portal access. Phone must use Tanzania format starting with +255.</p>
  </div>

  <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-white/[0.05] text-[#9ca3af] hover:text-white">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 rounded-[20px] border border-[#12d7e6]/20 bg-[#0d919c]/10 p-4 text-sm text-[#c7f9ff]">
  <div className="flex gap-3">
  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#12d7e6]" />
  <div>
  <div className="font-black text-white">Tenant identity live validation is enabled</div>
  <p className="mt-1 text-[#9fb8c9]">
  NIDA/NIN follows <strong>YYYYMMDD-#####-#####-##</strong>, email is checked for portal uniqueness,
  and phone numbers are stored in Tanzania international format: <strong>+255XXXXXXXXX</strong>.
  </p>
  </div>
  </div>
  </div>

  {formError && (
  <div className="mt-4 rounded-[18px] bg-red-500/10 px-5 py-4 text-sm font-bold text-red-300 ring-1 ring-red-500/20">
  {formError}
  </div>
  )}

  <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
  <TextInput label="Full Name" value={form.fullName} onChange={(value) => updateField('fullName', value)} />

  <ValidatedTextInput
  label="Phone / Mobile"
  value={form.phone}
  onChange={(value) => updateField('phone', value)}
  placeholder="+255712000001"
  status={checkingContact ? 'checking' : phoneOk ? 'valid' : 'warning'}
  statusText={checkingContact ? 'Checking...' : phoneOk ? 'Valid & available' : 'Needs attention'}
  hint={contactServer?.phone?.message || phoneClient.message}
  />

  <ValidatedTextInput
  label="Email / Login Username"
  type="email"
  value={form.email}
  onChange={(value) => updateField('email', value)}
  placeholder="tenant@example.com"
  status={checkingContact ? 'checking' : emailOk ? 'valid' : 'warning'}
  statusText={checkingContact ? 'Checking...' : emailOk ? 'Valid & available' : 'Needs attention'}
  hint={contactServer?.email?.message || emailClient.message}
  />

  <ValidatedTextInput
  label="NIDA / NIN Number"
  value={form.nidaNumber}
  onChange={(value) => updateField('nidaNumber', value)}
  placeholder="19501007-11101-00001-26"
  status={checkingNida ? 'checking' : nidaOk ? 'valid' : 'warning'}
  statusText={checkingNida ? 'Checking...' : nidaOk ? 'Valid & available' : 'Needs attention'}
  hint={checkingNida ? 'Checking national registry uniqueness...' : nidaServer?.message || nidaClient.message}
  trailing={nidaClient.valid ? `DOB: ${formatDob(nidaClient.dateOfBirth)} - Age: ${nidaClient.age ?? '-'}` : undefined}
  />

  <TextInput label="Occupation" value={form.occupation} onChange={(value) => updateField('occupation', value)} />
  <TextInput label="Emergency Contact" value={form.emergencyContact} onChange={(value) => updateField('emergencyContact', value)} />

  <label className="block">
  <span className="mb-2 block text-xs font-bold uppercase tracking-wide text-[#9ca3af]">Status</span>
  <select
  value={form.status}
  onChange={(event) => onChange({ status: event.target.value as TenantStatus })}
  className="h-12 w-full rounded-[16px] border border-white/[0.05] bg-[var(--tp-control-surface)] px-4 text-sm font-bold text-white outline-none focus:border-[#0d919c]/50" > {statuses.map((status) => (
  <option key={status} value={status}>{status}</option>
  ))}
  </select>
  </label>
  </div>

  <div className="mt-7 flex justify-end gap-3">
  <button type="button" onClick={onClose} className="rounded-[16px] bg-white/[0.05] px-5 py-3 text-sm font-black text-[#d7dddb] hover:bg-white/[0.1]">
  Cancel
  </button>
  <button disabled={submitDisabled} className="rounded-[16px] bg-[#0d919c] px-5 py-3 text-sm font-black text-white hover:bg-[#0a7e86] disabled:opacity-60">
  {saving ? 'Saving...' : editing ? 'Update Tenant' : 'Register Tenant + Create Login'}
  </button>
  </div>
  </form>
  </div>
  );
}


function ValidatedTextInput({
  label,
  value,
  onChange,
  hint,
  status,
  statusText,
  trailing,
  type = 'text',
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint: string;
  status: 'valid' | 'warning' | 'checking';
  statusText: string;
  trailing?: string;
  type?: string;
  placeholder?: string;
}) {
  const colors =
  status === 'valid'
  ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/20'
  : status === 'checking'
  ? 'bg-cyan-500/10 text-cyan-300 ring-cyan-500/20'
  : 'bg-orange-500/10 text-orange-300 ring-orange-500/20';

  return (
  <label className="block">
  <span className="mb-2 block text-xs font-bold uppercase tracking-wide text-[#9ca3af]">{label}</span>
  <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
  <input
  value={value}
  type={type}
  placeholder={placeholder}
  onChange={(event) => onChange(event.target.value)}
  className="h-12 min-w-0 flex-1 rounded-[16px] border border-white/[0.05] bg-[var(--tp-control-surface)] px-4 text-sm text-white outline-none placeholder:text-[#8f8f8f] focus:border-[#0d919c]/50"
  />
  <div className={`flex min-w-[142px] items-center justify-center gap-2 rounded-[14px] px-3 py-3 text-xs font-black ring-1 ${colors}`}>
  {status === 'checking' ? <Loader2 size={14} className="animate-spin" /> : status === 'valid' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
  {statusText}
  </div>
  </div>
  <div className="mt-2 flex flex-col gap-1 text-xs text-[#9ca3af] md:flex-row md:items-center md:justify-between">
  <span>{hint}</span>
  {trailing && <span className="font-bold text-[#d7dddb]">{trailing}</span>}
  </div>
  </label>
  );
}

function Toast({ type, text, onClose }: { type: 'success' | 'error'; text: string; onClose: () => void }) {
  return (
  <div className={`fixed right-6 top-24 z-[99999] flex max-w-md items-start gap-3 rounded-[18px] px-5 py-4 text-sm font-bold text-white shadow-2xl ring-1 ${type === 'success' ? 'bg-[#0d919c] ring-[#12d7e6]/30' : 'bg-red-500 ring-red-300/30'}`}>
  <div className="flex-1">{text}</div>
  <button onClick={onClose} className="opacity-80 hover:opacity-100"><X size={15} /></button>
  </div>
  );
}

function StatCard({ title, value, icon, tone }: { title: string; value: number; icon: React.ReactNode; tone: 'cyan' | 'green' | 'yellow' | 'red' | 'blue' }) {
  const tones = {
  cyan: 'bg-[#00343a] text-[#12d7e6]',
  green: 'bg-[#12341a] text-[#59c86b]',
  yellow: 'bg-[#3a3312] text-[#fedb33]',
  red: 'bg-red-500/15 text-red-300',
  blue: 'bg-[#003149] text-[#02b4fa]',
  };

  return (
  <div className="rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start justify-between">
  <div>
  <div className="text-xs font-bold uppercase tracking-wide text-[#9ca3af]">{title}</div>
  <div className="mt-3 text-3xl font-black text-white">{Number(value || 0).toLocaleString()}</div>
  </div>
  <div className={`flex h-12 w-12 items-center justify-center rounded-[16px] ${tones[tone]}`}>{icon}</div>
  </div>
  </div>
  );
}

function Avatar() {
  return (
  <div className="flex h-11 w-11 items-center justify-center rounded-[16px] bg-[#0d919c]/15 text-[#12d7e6]">
  <UserRound size={18} />
  </div>
  );
}

function CredentialBox({ label, value }: { label: string; value: string }) {
  return (
  <div className="rounded-[18px] bg-white/[0.08] p-3 ring-1 ring-white/[0.08]">
  <div className="text-xs font-black uppercase tracking-wide text-[#b7f9c3]">{label}</div>
  <div className="mt-1 break-words text-sm font-black text-white">{value}</div>
  </div>
  );
}

function TextInput({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; type?: string }) {
  return (
  <label className="block">
  <span className="mb-2 block text-xs font-bold uppercase tracking-wide text-[#9ca3af]">{label}</span>
  <input
  value={value}
  type={type}
  onChange={(event) => onChange(event.target.value)}
  className="h-12 w-full rounded-[16px] border border-white/[0.05] bg-[var(--tp-control-surface)] px-4 text-sm text-white outline-none placeholder:text-[#8f8f8f] focus:border-[#0d919c]/50"
  />
  </label>
  );
}

function StatusBadge({ status }: { status: string }) {
  const classes =
  status === 'ACTIVE'
  ? 'bg-[#59c86b]/15 text-[#59c86b]'
  : status === 'SUSPENDED'
  ? 'bg-[#fedb33]/15 text-[#fedb33]'
  : status === 'BLACKLISTED'
  ? 'bg-red-500/20 text-red-300'
  : 'bg-white/[0.06] text-[#9ca3af]';

  return <span className={`rounded-full px-3 py-1 text-xs font-black ring-1 ring-white/[0.04] ${classes}`}>{status}</span>;
}

function Pill({ label, green }: { label: string; green?: boolean }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-black ${green ? 'bg-[#59c86b]/15 text-[#59c86b]' : 'bg-[#0d919c]/15 text-[#12d7e6]'}`}>{label}</span>;
}

function Metric({ title, value }: { title: string; value: number }) {
  return (
  <div className="rounded-[20px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.04]">
  <div className="text-xs text-[#9ca3af]">{title}</div>
  <div className="mt-3 text-2xl font-black text-white">{Number(value || 0).toLocaleString()}</div>
  </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
  <section className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.04]">
  <h3 className="mb-4 text-sm font-black text-white">{title}</h3>
  {children}
  </section>
  );
}

function Info({ label, value }: { label: string; value: string | number }) {
  return (
  <div className="flex items-center justify-between gap-5 border-b border-white/[0.06] py-3 last:border-b-0">
  <div className="text-sm text-[#9ca3af]">{label}</div>
  <div className="max-w-[280px] truncate text-right text-sm font-black text-white">{value}</div>
  </div>
  );
}

function DrawerButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
  <button type="button" onClick={onClick} className="flex h-12 items-center justify-center rounded-[16px] bg-[#062f31] px-4 text-sm font-black text-[#12d7e6] transition hover:bg-[#0d919c] hover:text-white">
  {label}
  </button>
  );
}

function IconButton({ title, icon, onClick, danger }: { title: string; icon: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
  <button
  type="button"
  title={title}
  onClick={onClick}
  className={`flex h-9 w-9 items-center justify-center rounded-[12px] transition ${danger ? 'bg-red-500/15 text-red-300 hover:bg-red-500 hover:text-white' : 'bg-[var(--tp-control-surface)] text-[#d7dddb] hover:bg-[#0d919c] hover:text-white'}`} > {icon}
  </button>
  );
}


function normalizeNida(value?: string | null) {
  return String(value || '').replace(/\D/g, '').slice(0, 20);
}

function formatNida(value: string) {
  const digits = normalizeNida(value);
  return [digits.slice(0, 8), digits.slice(8, 13), digits.slice(13, 18), digits.slice(18, 20)]
  .filter(Boolean)
  .join('-');
}

function validateNidaClient(value: string): NidaClientValidation {
  const normalized = normalizeNida(value);
  const formatted = formatNida(normalized);

  if (!normalized) {
  return { valid: false, normalized, formatted, message: 'NIDA/NIN number is required.' };
  }

  if (normalized.length !== 20) {
  return {
  valid: false,
  normalized,
  formatted,
  message: 'NIDA/NIN must contain exactly 20 digits. Example: 19501007-11101-00001-26.',
  };
  }

  const dob = normalized.slice(0, 8);
  const year = Number(dob.slice(0, 4));
  const month = Number(dob.slice(4, 6));
  const day = Number(dob.slice(6, 8));
  const parsed = new Date(Date.UTC(year, month - 1, day));
  const validDate =
  parsed.getUTCFullYear() === year &&
  parsed.getUTCMonth() === month - 1 &&
  parsed.getUTCDate() === day;

  if (!validDate) {
  return { valid: false, normalized, formatted, message: 'Invalid date of birth. First 8 digits must be YYYYMMDD.' };
  }

  const today = new Date();
  const todayUtc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));

  if (parsed.getTime() > todayUtc.getTime()) {
  return { valid: false, normalized, formatted, message: 'Date of birth cannot be in the future.' };
  }

  let age = todayUtc.getUTCFullYear() - year;
  const birthdayThisYear = new Date(Date.UTC(todayUtc.getUTCFullYear(), month - 1, day));
  if (todayUtc.getTime() < birthdayThisYear.getTime()) age -= 1;

  if (age < 18) {
  return {
  valid: false,
  normalized,
  formatted,
  dateOfBirth: dob,
  age,
  message: 'Tenant must be 18 years or older based on NIDA/NIN date of birth.',
  };
  }

  if (age > 120) {
  return {
  valid: false,
  normalized,
  formatted,
  dateOfBirth: dob,
  age,
  message: 'NIDA/NIN date of birth appears invalid. Please verify the first 8 digits.',
  };
  }

  return {
  valid: true,
  normalized,
  formatted,
  dateOfBirth: dob,
  age,
  message: 'NIDA/NIN format is valid. Checking uniqueness...',
  };
}

function normalizeEmail(value?: string | null) {
  return String(value || '').trim().toLowerCase();
}

function validateEmailClient(value: string): EmailClientValidation {
  const normalized = normalizeEmail(value);

  if (!normalized) {
  return { valid: false, normalized, message: 'Email is required for portal credentials.' };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
  return { valid: false, normalized, message: 'Enter a valid email address.' };
  }

  return { valid: true, normalized, message: 'Email format is valid. Checking uniqueness...' };
}

function normalizePhoneDigits(value?: string | null) {
  const digits = String(value || '').replace(/\D/g, '');

  if (!digits) return '';

  if (digits.startsWith('255')) return `+${digits.slice(0, 12)}`;
  if (digits.startsWith('0')) return `+255${digits.slice(1, 10)}`;
  if (/^[67]/.test(digits)) return `+255${digits.slice(0, 9)}`;

  return `+${digits.slice(0, 12)}`;
}

function formatTanzaniaPhone(value: string) {
  return normalizePhoneDigits(value);
}

function validateTanzaniaPhone(value: string): PhoneClientValidation {
  const normalized = normalizePhoneDigits(value);

  if (!normalized) {
  return { valid: false, normalized, message: 'Phone number is required.' };
  }

  if (!/^\+255[67]\d{8}$/.test(normalized)) {
  return {
  valid: false,
  normalized,
  message: 'Phone must start with +255 and contain 9 local digits. Example: +255712000001.',
  };
  }

  return { valid: true, normalized, message: 'Phone format is valid. Checking uniqueness...' };
}

function normalizeOptionalTanzaniaPhone(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const phone = validateTanzaniaPhone(trimmed);
  return phone.valid ? phone.normalized : trimmed;
}

function formatDob(value?: string) {
  if (!value || value.length !== 8) return '-';
  return `${value.slice(6, 8)}/${value.slice(4, 6)}/${value.slice(0, 4)}`;
}

function money(value: string | number | null | undefined) {
  return `TZS ${Number(value || 0).toLocaleString()}`;
}

function formatDate(value?: string | null) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';

  return date.toLocaleDateString('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  });
}
