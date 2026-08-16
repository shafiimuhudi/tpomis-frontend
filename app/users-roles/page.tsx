"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  KeyRound,
  Layers3,
  Loader2,
  LockKeyhole,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  Trash2,
  UserCog,
  Users,
  X,
  XCircle,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { normalizeRole } from "@/lib/rbac/permissions";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";
import { StatusBadge, formatDate, formatDateTime } from "@/components/ui/tpoms-command-kit";

type RoleRow = {
  id: string;
  name: string;
  description?: string | null;
  usersCount?: number;
  _count?: {
  users?: number;
  };
  users?: Array<Pick<UserRow, "id" | "fullName" | "email" | "phone" | "status" | "createdAt">>;
  createdAt?: string | null;
  updatedAt?: string | null;
};

type AuditLogRow = {
  id: string;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  description?: string | null;
  ipAddress?: string | null;
  createdAt: string;
};

type UserRow = {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  status?: string | null;
  roleId?: string | null;
  role?: RoleRow | string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  auditLogs?: AuditLogRow[];
};

type StatsPayload = {
  roles?: number;
  users?: number;
  activeUsers?: number;
  inactiveUsers?: number;
  suspendedUsers?: number;
  privilegedUsers?: number;
  standardUsers?: number;
  roleCoverage?: number;
  activeRate?: number;
};

type PaginatedUsers = {
  items: UserRow[];
  meta: {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  };
};

type Notice = {
  type: "success" | "error" | "info";
  text: string;
};

type UserForm = {
  fullName: string;
  email: string;
  phone: string;
  roleId: string;
  password: string;
};

type RoleForm = {
  name: string;
  description: string;
};

type AssignRoleForm = {
  roleId: string;
  reason: string;
  scopeLevel: string;
  scopeName: string;
};

type ResetCredentialsForm = {
  password: string;
  reason: string;
  sendEmail: boolean;
};

type AccessChangeForm = {
  userId: string;
  requestType: string;
  requestedRoleId: string;
  reason: string;
};

type ViewMode = "USERS" | "ROLES" | "MATRIX" | "REVIEW";

const pageSize = 10;
const statusOptions = ["ALL", "ACTIVE", "INACTIVE", "SUSPENDED"];
const highPrivilegeRoles = new Set([
  "SUPER_ADMIN",
  "NATIONAL_ADMIN",
  "AUDITOR",
  "TASK_FORCE",
  "COMPLIANCE_OFFICER",
  "FIELD_OFFICER",
  "INSPECTOR",
  "REGIONAL_OFFICER",
  "DISTRICT_OFFICER",
]);

const emptyUserForm: UserForm = {
  fullName: "",
  email: "",
  phone: "",
  roleId: "",
  password: "",
};

const emptyRoleForm: RoleForm = {
  name: "",
  description: "",
};

const emptyAssignRoleForm: AssignRoleForm = {
  roleId: "",
  reason: "",
  scopeLevel: "",
  scopeName: "",
};

const emptyResetCredentialsForm: ResetCredentialsForm = {
  password: "",
  reason: "",
  sendEmail: true,
};

const emptyAccessChangeForm: AccessChangeForm = {
  userId: "",
  requestType: "ROLE_CHANGE",
  requestedRoleId: "",
  reason: "",
};

const permissionGroups = [
  {
  title: "National Governance",
  icon: <Crown size={18} />,
  roles: ["SUPER_ADMIN", "NATIONAL_ADMIN", "AUDITOR"],
  description: "National oversight, access integrity, reporting and audit visibility.",
  },
  {
  title: "Registry Operations",
  icon: <UserCog size={18} />,
  roles: ["REGISTRY_OFFICER", "DISTRICT_OFFICER", "REGIONAL_OFFICER", "DATA_ENTRY"],
  description: "Tenant/property registry, jurisdictional verification and exception handling.",
  },
  {
  title: "Compliance & Field",
  icon: <ShieldAlert size={18} />,
  roles: ["COMPLIANCE_OFFICER", "TASK_FORCE", "FIELD_OFFICER", "INSPECTOR"],
  description: "Compliance alerts, field verification, inspections and enforcement actions.",
  },
  {
  title: "Portal Users",
  icon: <Users size={18} />,
  roles: ["LANDLORD", "TENANT"],
  description: "Public/portal access for rental requests, property management and occupancy actions.",
  },
  {
  title: "Revenue Assurance",
  icon: <FileSpreadsheet size={18} />,
  roles: ["FINANCE_OFFICER", "TRA_OFFICER", "REVENUE_AUDITOR"],
  description: "Payment, withholding tax, levy monitoring and revenue assurance support.",
  },
];

const defaultMeta = {
  page: 1,
  limit: pageSize,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

export default function UsersRolesPage() {
  const router = useRouter();

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [stats, setStats] = useState<StatsPayload>({});
  const [meta, setMeta] = useState(defaultMeta);

  const [tab, setTab] = useState<ViewMode>("USERS");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [privilegeFilter, setPrivilegeFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null);
  const [selectedRole, setSelectedRole] = useState<RoleRow | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [showUserForm, setShowUserForm] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [userForm, setUserForm] = useState<UserForm>(emptyUserForm);

  const [showRoleForm, setShowRoleForm] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleRow | null>(null);
  const [roleForm, setRoleForm] = useState<RoleForm>(emptyRoleForm);

  const [assignTarget, setAssignTarget] = useState<UserRow | null>(null);
  const [assignRoleForm, setAssignRoleForm] = useState<AssignRoleForm>(emptyAssignRoleForm);
  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
  const [resetCredentialsForm, setResetCredentialsForm] = useState<ResetCredentialsForm>(emptyResetCredentialsForm);
  const [requestChangeTarget, setRequestChangeTarget] = useState<UserRow | null>(null);
  const [accessChangeForm, setAccessChangeForm] = useState<AccessChangeForm>(emptyAccessChangeForm);

  const currentRole = normalizeRole(authUser?.role);
  const isSuperAdmin = currentRole === "SUPER_ADMIN";
  const canViewAccessCenter = ["SUPER_ADMIN", "NATIONAL_ADMIN"].includes(currentRole);

  useEffect(() => {
  const timeout = window.setTimeout(() => {
  setDebouncedSearch(search.trim());
  setPage(1);
  }, 350);

  return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
  const token = getToken();
  const currentUser = getAuthUser();

  setAuthUser(currentUser);
  setAuthReady(true);

  if (!token || !currentUser) {
  router.replace("/");
  return;
  }

  const role = normalizeRole(currentUser.role);

  if (!["SUPER_ADMIN", "NATIONAL_ADMIN"].includes(role)) {
  router.replace("/dashboard");
  }
  }, [router]);

  const loadStatic = useCallback(async () => {
  const [statsPayload, rolesPayload] = await Promise.all([
  apiFetch<StatsPayload>("/users-roles/stats").catch(() => ({})),
  apiFetch<RoleRow[]>("/users-roles/roles").catch(() => []),
  ]);

  const normalizedRoles = Array.isArray(rolesPayload) ? rolesPayload : [];
  setStats(statsPayload || {});
  setRoles(normalizedRoles);

  if (normalizedRoles.length) {
  const registryRole = normalizedRoles.find((role) => role.name === "REGISTRY_OFFICER");
  setUserForm((current) =>
  current.roleId
  ? current
  : {
  ...current,
  roleId: registryRole?.id || normalizedRoles[0]?.id || "",
  },
  );
  }
  }, []);

  const loadUsers = useCallback(async () => {
  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("limit", String(pageSize));

  if (debouncedSearch) params.set("search", debouncedSearch);
  if (status !== "ALL") params.set("status", status);
  if (roleFilter !== "ALL") params.set("role", roleFilter);
  if (privilegeFilter !== "ALL") params.set("access", privilegeFilter);

  const payload = await apiFetch<PaginatedUsers | UserRow[]>(`/users-roles/users?${params.toString()}`);

  if (Array.isArray(payload)) {
  setUsers(payload);
  setMeta({
  page: 1,
  limit: pageSize,
  total: payload.length,
  totalPages: Math.max(1, Math.ceil(payload.length / pageSize)),
  hasNextPage: payload.length > pageSize,
  hasPreviousPage: false,
  });
  return;
  }

  setUsers(payload.items || []);
  setMeta(payload.meta || defaultMeta);
  }, [debouncedSearch, page, privilegeFilter, roleFilter, status]);

  const load = useCallback(async () => {
  setLoading(true);
  setNotice(null);

  try {
  await Promise.all([loadStatic(), loadUsers()]);
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load users and roles.",
  });
  } finally {
  setLoading(false);
  }
  }, [loadStatic, loadUsers]);

  useEffect(() => {
  if (!authUser || !canViewAccessCenter) return;
  void load();
  }, [authUser, canViewAccessCenter, load]);

  useEffect(() => {
  setPage(1);
  }, [status, roleFilter, privilegeFilter, tab]);

  const filteredRoles = useMemo(() => {
  const q = debouncedSearch.toLowerCase();

  return roles.filter((row) => {
  const roleKey = normalizeRole(row.name);
  const matchesSearch = !q || [row.name, row.description || ""].join(" ").toLowerCase().includes(q);
  const matchesPrivilege =
  privilegeFilter === "ALL" ||
  (privilegeFilter === "HIGH" && highPrivilegeRoles.has(roleKey)) ||
  (privilegeFilter === "STANDARD" && !highPrivilegeRoles.has(roleKey));

  return matchesSearch && matchesPrivilege;
  });
  }, [roles, debouncedSearch, privilegeFilter]);

  const rolePageStart = (page - 1) * pageSize;
  const roleTotalPages = Math.max(1, Math.ceil(filteredRoles.length / pageSize));
  const pageRoles = filteredRoles.slice(rolePageStart, rolePageStart + pageSize);

  const computedStats = useMemo(() => {
  return {
  users: stats.users ?? meta.total,
  roles: stats.roles ?? roles.length,
  activeUsers: stats.activeUsers ?? 0,
  inactiveUsers: stats.inactiveUsers ?? 0,
  suspendedUsers: stats.suspendedUsers ?? 0,
  privilegedUsers: stats.privilegedUsers ?? 0,
  standardUsers: stats.standardUsers ?? Math.max((stats.users || 0) - (stats.privilegedUsers || 0), 0),
  activeRate: stats.activeRate ?? Math.round(((stats.activeUsers || 0) / Math.max(stats.users || 1, 1)) * 100),
  roleCoverage: stats.roleCoverage ?? 0,
  };
  }, [meta.total, roles.length, stats]);

  const roleCoverage = useMemo(() => {
  return {
  assigned: computedStats.roleCoverage || roles.filter((role) => roleUserCount(role) > 0).length,
  total: Math.max(roles.length, 1),
  percent: Math.round(((computedStats.roleCoverage || roles.filter((role) => roleUserCount(role) > 0).length) / Math.max(roles.length, 1)) * 100),
  };
  }, [computedStats.roleCoverage, roles]);

  const accessHealth = useMemo(() => {
  const inactiveRisk = computedStats.inactiveUsers + computedStats.suspendedUsers;
  const privilegedPct = Math.round((computedStats.privilegedUsers / Math.max(computedStats.users, 1)) * 100);

  return {
  inactiveRisk,
  privilegedPct,
  needsReview: inactiveRisk > 0 || privilegedPct > 5,
  };
  }, [computedStats]);

  function openCreateUser() {
  const registryRole = roles.find((role) => role.name === "REGISTRY_OFFICER");
  setEditingUser(null);
  setUserForm({
  ...emptyUserForm,
  roleId: registryRole?.id || roles[0]?.id || "",
  });
  setShowUserForm(true);
  setNotice(null);
  }

  function openEditUser(row: UserRow) {
  setEditingUser(row);
  setUserForm({
  fullName: row.fullName || "",
  email: row.email || "",
  phone: row.phone || "",
  roleId: row.roleId || (typeof row.role === "object" && row.role ? row.role.id : "") || "",
  password: "",
  });
  setShowUserForm(true);
  setNotice(null);
  }

  function openAssignRole(row: UserRow) {
  setAssignTarget(row);
  setAssignRoleForm({
  ...emptyAssignRoleForm,
  roleId: row.roleId || (typeof row.role === "object" && row.role ? row.role.id : "") || roles[0]?.id || "",
  reason: "Production access role assignment / review.",
  });
  setNotice(null);
  }

  function openResetCredentials(row: UserRow) {
  setResetTarget(row);
  setResetCredentialsForm({
  ...emptyResetCredentialsForm,
  password: generateTemporaryPassword(),
  reason: "Production credential reset requested by access administrator.",
  });
  setNotice(null);
  }

  function openRequestChange(row?: UserRow | null) {
  setRequestChangeTarget(row || null);
  setAccessChangeForm({
  ...emptyAccessChangeForm,
  userId: row?.id || "",
  requestedRoleId: row?.roleId || "",
  reason: row
  ? `Request access review for ${row.fullName || row.email}.`
  : "Request Super Admin review for access control change.",
  });
  setNotice(null);
  }

  function openCreateRole() {
  setEditingRole(null);
  setRoleForm(emptyRoleForm);
  setShowRoleForm(true);
  setNotice(null);
  }

  function openEditRole(row: RoleRow) {
  setEditingRole(row);
  setRoleForm({
  name: row.name || "",
  description: row.description || "",
  });
  setShowRoleForm(true);
  setNotice(null);
  }

  async function openUserDetails(row: UserRow) {
  setSelectedUser(row);
  setLoadingDetails(true);

  try {
  const payload = await apiFetch<UserRow>(`/users-roles/users/${row.id}`);
  setSelectedUser(payload || row);
  } catch {
  setSelectedUser(row);
  } finally {
  setLoadingDetails(false);
  }
  }

  async function openRoleDetails(row: RoleRow) {
  setSelectedRole(row);
  setLoadingDetails(true);

  try {
  const payload = await apiFetch<RoleRow>(`/users-roles/roles/${row.id}`);
  setSelectedRole(payload || row);
  } catch {
  setSelectedRole(row);
  } finally {
  setLoadingDetails(false);
  }
  }

  async function saveUser() {
  if (!isSuperAdmin) return;

  if (!userForm.fullName.trim() || !userForm.email.trim() || !userForm.roleId) {
  setNotice({ type: "error", text: "Full name, email and role are required." });
  return;
  }

  if (!editingUser && !userForm.password.trim()) {
  setNotice({ type: "error", text: "Temporary password is required for new users." });
  return;
  }

  setSaving(true);
  setNotice(null);

  try {
  const payload = {
  fullName: userForm.fullName.trim(),
  email: userForm.email.trim(),
  phone: userForm.phone.trim() || undefined,
  roleId: userForm.roleId,
  ...(editingUser ? {} : { password: userForm.password.trim() }),
  };

  if (editingUser) {
  await apiFetch(`/users-roles/users/${editingUser.id}`, {
  method: "PATCH",
  body: JSON.stringify(payload),
  });
  setNotice({ type: "success", text: "User profile updated and audit trail captured." });
  } else {
  const created = await apiFetch<{
  credentialsEmailSent?: boolean;
  credentialsEmailReason?: string;
  temporaryPassword?: string;
  }>("/users-roles/users", {
  method: "POST",
  body: JSON.stringify(payload),
  });

  if (created?.credentialsEmailSent) {
  setNotice({
  type: "success",
  text: "User account created, audit trail captured and credentials email sent.",
  });
  } else {
  setNotice({
  type: "info",
  text: created?.temporaryPassword
  ? `User account created and audited. Credentials email was not sent (${created.credentialsEmailReason || "mail not delivered"}). Temporary password: ${created.temporaryPassword}`
  : "User account created and audited. Credentials email delivery is pending or was not confirmed.",
  });
  }
  }

  setShowUserForm(false);
  setEditingUser(null);
  setUserForm(emptyUserForm);
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to save user.",
  });
  } finally {
  setSaving(false);
  }
  }

  async function saveRole() {
  if (!isSuperAdmin) return;

  if (!roleForm.name.trim()) {
  setNotice({ type: "error", text: "Role name is required." });
  return;
  }

  setSaving(true);
  setNotice(null);

  try {
  const payload = {
  name: roleForm.name.trim(),
  description: roleForm.description.trim() || undefined,
  };

  if (editingRole) {
  await apiFetch(`/users-roles/roles/${editingRole.id}`, {
  method: "PATCH",
  body: JSON.stringify(payload),
  });
  setNotice({ type: "success", text: "Role updated and audit trail captured." });
  } else {
  await apiFetch("/users-roles/roles", {
  method: "POST",
  body: JSON.stringify(payload),
  });
  setNotice({ type: "success", text: "Role created and audit trail captured." });
  }

  setShowRoleForm(false);
  setEditingRole(null);
  setRoleForm(emptyRoleForm);
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to save role.",
  });
  } finally {
  setSaving(false);
  }
  }

  async function assignUserRole() {
  if (!isSuperAdmin || !assignTarget) return;

  if (!assignRoleForm.roleId || !assignRoleForm.reason.trim()) {
  setNotice({ type: "error", text: "Role and reason are required for assignment." });
  return;
  }

  setSaving(true);
  setNotice(null);

  try {
  await apiFetch(`/users-roles/users/${assignTarget.id}/assign-role`, {
  method: "PATCH",
  body: JSON.stringify({
  roleId: assignRoleForm.roleId,
  reason: assignRoleForm.reason.trim(),
  scopeLevel: assignRoleForm.scopeLevel || undefined,
  scopeName: assignRoleForm.scopeName || undefined,
  }),
  });

  setNotice({ type: "success", text: "Role assigned and audit trail captured." });
  setAssignTarget(null);
  setAssignRoleForm(emptyAssignRoleForm);
  await load();
  } catch (error) {
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Failed to assign role." });
  } finally {
  setSaving(false);
  }
  }

  async function resetUserCredentials() {
  if (!isSuperAdmin || !resetTarget) return;

  if (!resetCredentialsForm.password.trim() || !resetCredentialsForm.reason.trim()) {
  setNotice({ type: "error", text: "Temporary password and reason are required." });
  return;
  }

  setSaving(true);
  setNotice(null);

  try {
  const result = await apiFetch<{ credentialsEmailSent?: boolean; credentialsEmailReason?: string; temporaryPassword?: string }>(
  `/users-roles/users/${resetTarget.id}/reset-credentials`,
  {
  method: "POST",
  body: JSON.stringify({
  password: resetCredentialsForm.password.trim(),
  reason: resetCredentialsForm.reason.trim(),
  sendEmail: String(resetCredentialsForm.sendEmail),
  }),
  },
  );

  setNotice({
  type: result?.credentialsEmailSent ? "success" : "info",
  text: result?.credentialsEmailSent
  ? "Credentials reset, email sent and audit trail captured."
  : `Credentials reset and audit trail captured. Temporary password: ${result?.temporaryPassword || resetCredentialsForm.password}`,
  });
  setResetTarget(null);
  setResetCredentialsForm(emptyResetCredentialsForm);
  await load();
  } catch (error) {
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Failed to reset credentials." });
  } finally {
  setSaving(false);
  }
  }

  async function submitAccessChangeRequest() {
  if (!accessChangeForm.reason.trim()) {
  setNotice({ type: "error", text: "Reason is required for access change request." });
  return;
  }

  setSaving(true);
  setNotice(null);

  try {
  await apiFetch("/users-roles/access-change-requests", {
  method: "POST",
  body: JSON.stringify({
  userId: accessChangeForm.userId || undefined,
  requestType: accessChangeForm.requestType,
  requestedRoleId: accessChangeForm.requestedRoleId || undefined,
  reason: accessChangeForm.reason.trim(),
  }),
  });

  setNotice({ type: "success", text: "Access change request recorded for Super Admin review." });
  setRequestChangeTarget(null);
  setAccessChangeForm(emptyAccessChangeForm);
  await load();
  } catch (error) {
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Failed to submit access change request." });
  } finally {
  setSaving(false);
  }
  }

  async function toggleStatus(row: UserRow) {
  if (!isSuperAdmin) return;

  setSaving(true);
  setNotice(null);

  try {
  await apiFetch(`/users-roles/users/${row.id}/status`, { method: "PATCH" });
  setNotice({ type: "success", text: "User status updated and audit trail captured." });
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to update status.",
  });
  } finally {
  setSaving(false);
  }
  }

  async function suspendUser(row: UserRow) {
  if (!isSuperAdmin) return;

  setSaving(true);
  setNotice(null);

  try {
  await apiFetch(`/users-roles/users/${row.id}/suspend`, { method: "PATCH" });
  setNotice({ type: "success", text: "User suspended and audit trail captured." });
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to suspend user.",
  });
  } finally {
  setSaving(false);
  }
  }

  async function removeUser(row: UserRow) {
  if (!isSuperAdmin) return;

  const confirmed = window.confirm(`Remove ${row.fullName || row.email} from active users?`);
  if (!confirmed) return;

  setSaving(true);
  setNotice(null);

  try {
  await apiFetch(`/users-roles/users/${row.id}`, { method: "DELETE" });
  setNotice({ type: "success", text: "User removed and audit trail captured." });
  setSelectedUser(null);
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to remove user.",
  });
  } finally {
  setSaving(false);
  }
  }

  function exportUsersCsv() {
  const rows = users.map((row) => ({
  ID: row.id,
  Name: row.fullName || "-",
  Email: row.email || "-",
  Phone: row.phone || "-",
  Role: humanize(roleName(row.role)),
  Access: highPrivilegeRoles.has(normalizeRole(roleName(row.role))) ? "HIGH PRIVILEGE" : "STANDARD",
  Status: normalizeStatus(row.status),
  Created: formatDate(row.createdAt),
  }));

  const header = Object.keys(rows[0] || {
  ID: "",
  Name: "",
  Email: "",
  Phone: "",
  Role: "",
  Access: "",
  Status: "",
  Created: "",
  });

  const csv = [
  header.join(","),
  ...rows.map((row) => header.map((key) => csvCell((row as Record<string, string>)[key])).join(",")),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `tpoms-users-roles-visible-page-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();

  window.URL.revokeObjectURL(url);
  }

  if (!authReady || !authUser) return null;

  return (
  <TpomsAppShell
  user={authUser}
  activePath="/users-roles"
  title="Users & Roles Governance Center"
  subtitle="Production access governance, privilege oversight, role lifecycle, audit-backed user administration."
  actions={
  <div className="flex flex-wrap gap-3">
  <button
  onClick={exportUsersCsv}
  disabled={!users.length}
  className="inline-flex h-11 items-center gap-2 rounded-[15px] border border-[var(--tp-export-border)] bg-[var(--tp-export-surface)] px-4 text-sm font-black text-[var(--tp-export-text)] transition hover:bg-[var(--tp-export-hover)] disabled:bg-[var(--tp-disabled-surface)] disabled:text-[var(--tp-disabled-text)] disabled:opacity-80" > <Download size={16} />
  Export Page
  </button>
  <button
  onClick={() => load()}
  disabled={loading}
  className="inline-flex h-11 items-center gap-2 rounded-[15px] bg-[var(--tp-control-surface)] px-4 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)] disabled:opacity-60" > <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
  Refresh
  </button>
  {isSuperAdmin ? (
  <button
  onClick={tab === "ROLES" ? openCreateRole : openCreateUser}
  className="inline-flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0aa6b3]" > <Plus size={17} />
  {tab === "ROLES" ? "New Role" : "New User"}
  </button>
  ) : (
  <button
  onClick={() => openRequestChange(null)}
  className="inline-flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0aa6b3]" > <AlertTriangle size={17} />
  Request Change
  </button>
  )}
  </div>
  } > <div className="space-y-6">
  {notice && <NoticeBanner notice={notice} onClose={() => setNotice(null)} />}

  <AccessModeBanner
  isSuperAdmin={isSuperAdmin}
  currentRole={currentRole}
  onRequestChange={() => openRequestChange(null)}
  />

  <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
  <StatCard icon={<Users size={21} />} label="Total Users" value={computedStats.users.toLocaleString()} />
  <StatCard icon={<Shield size={21} />} label="Roles" value={computedStats.roles} />
  <StatCard icon={<CheckCircle2 size={21} />} label="Active" value={computedStats.activeUsers.toLocaleString()} tone="green" />
  <StatCard icon={<XCircle size={21} />} label="Inactive" value={computedStats.inactiveUsers.toLocaleString()} tone="amber" />
  <StatCard icon={<ShieldOff size={21} />} label="Suspended" value={computedStats.suspendedUsers.toLocaleString()} tone="red" />
  <StatCard icon={<LockKeyhole size={21} />} label="Privileged" value={computedStats.privilegedUsers.toLocaleString()} tone="cyan" />
  </section>

  <section className="grid gap-4 xl:grid-cols-4">
  <InsightCard
  title="Role Coverage"
  value={`${roleCoverage.percent}%`}
  helper={`${roleCoverage.assigned} of ${roleCoverage.total} roles assigned`}
  icon={<Layers3 size={18} />}
  />
  <InsightCard
  title="Access Integrity"
  value={isSuperAdmin ? "Editable" : "Oversight"}
  helper={isSuperAdmin ? "Super Admin can manage users and roles" : "National Admin reviews access; edits remain restricted"}
  icon={<ShieldCheck size={18} />}
  />
  <InsightCard
  title="Active Rate"
  value={`${computedStats.activeRate}%`}
  helper="Active accounts against national user registry"
  icon={<Activity size={18} />}
  />
  <InsightCard
  title="Security Review"
  value={accessHealth.needsReview ? "Required" : "Stable"}
  helper={`${accessHealth.privilegedPct}% privileged - ${accessHealth.inactiveRisk} inactive/suspended`}
  icon={<AlertTriangle size={18} />}
  />
  </section>

  {!isSuperAdmin && (
  <LockedAccessActions onRequestChange={() => openRequestChange(null)} />
  )}

  <section className="rounded-[28px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.06] md:p-6">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div className="inline-flex w-fit rounded-[18px] bg-[var(--tp-card-row)] p-1 ring-1 ring-white/[0.06]">
  <TabButton active={tab === "USERS"} onClick={() => setTab("USERS")} icon={<UserCog size={16} />}>
  Users
  </TabButton>
  <TabButton active={tab === "ROLES"} onClick={() => setTab("ROLES")} icon={<KeyRound size={16} />}>
  Roles
  </TabButton>
  <TabButton active={tab === "MATRIX"} onClick={() => setTab("MATRIX")} icon={<SlidersHorizontal size={16} />}>
  Matrix
  </TabButton>
  <TabButton active={tab === "REVIEW"} onClick={() => setTab("REVIEW")} icon={<ShieldAlert size={16} />}>
  Review
  </TabButton>
  </div>

  <div className="grid gap-3 md:grid-cols-[minmax(260px,1fr)_150px_190px_170px] xl:w-[980px]">
  <div className="relative">
  <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#858585]" size={18} />
  <input
  value={search}
  onChange={(event) => setSearch(event.target.value)}
  placeholder={tab === "USERS" ? "Search name, email, phone, role..." : "Search role, responsibility, access group..."}
  className="h-12 w-full rounded-[16px] border border-white/[0.06] bg-[var(--tp-card-row)] pl-11 pr-4 text-sm font-bold text-white outline-none transition placeholder:text-[#6f6f6f] focus:border-[#0d919c]"
  />
  </div>

  {tab === "USERS" ? (
  <>
  <select
  value={status}
  onChange={(event) => setStatus(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.06] bg-[var(--tp-card-row)] px-4 text-sm font-black text-white outline-none focus:border-[#0d919c]" > {statusOptions.map((option) => (
  <option key={option} value={option}>{option.replaceAll("_", " ")}</option>
  ))}
  </select>
  <select
  value={roleFilter}
  onChange={(event) => setRoleFilter(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.06] bg-[var(--tp-card-row)] px-4 text-sm font-black text-white outline-none focus:border-[#0d919c]" > <option value="ALL">ALL ROLES</option>
  {roles.map((role) => (
  <option key={role.id} value={role.name}>{humanize(role.name)}</option>
  ))}
  </select>
  </>
  ) : (
  <div className="md:col-span-2 flex items-center rounded-[16px] border border-white/[0.06] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-[#9ca3af]">
  Role records drive sidebar access, module permission and national access scope.
  </div>
  )}

  <select
  value={privilegeFilter}
  onChange={(event) => setPrivilegeFilter(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.06] bg-[var(--tp-card-row)] px-4 text-sm font-black text-white outline-none focus:border-[#0d919c]" > <option value="ALL">ALL ACCESS</option>
  <option value="HIGH">HIGH PRIVILEGE</option>
  <option value="STANDARD">STANDARD</option>
  </select>
  </div>
  </div>

  {tab === "USERS" && (
  <UsersTable
  users={users}
  loading={loading}
  saving={saving}
  isSuperAdmin={isSuperAdmin}
  currentUserId={authUser.id}
  onView={openUserDetails}
  onEdit={openEditUser}
  onAssignRole={openAssignRole}
  onResetCredentials={openResetCredentials}
  onRequestChange={openRequestChange}
  onToggle={toggleStatus}
  onSuspend={suspendUser}
  onRemove={removeUser}
  />
  )}

  {tab === "ROLES" && (
  <RolesGrid
  roles={pageRoles}
  loading={loading}
  isSuperAdmin={isSuperAdmin}
  onView={openRoleDetails}
  onEdit={openEditRole}
  />
  )}

  {tab === "MATRIX" && (
  <AccessMatrix roles={roles} stats={computedStats} />
  )}

  {tab === "REVIEW" && (
  <SecurityReview roles={roles} stats={computedStats} isSuperAdmin={isSuperAdmin} />
  )}

  {tab === "USERS" && (
  <TablePager
  start={(meta.page - 1) * meta.limit + 1}
  end={Math.min(meta.page * meta.limit, meta.total)}
  total={meta.total}
  page={meta.page}
  totalPages={meta.totalPages}
  hasPrevious={meta.hasPreviousPage}
  hasNext={meta.hasNextPage}
  onPage={setPage}
  />
  )}

  {tab === "ROLES" && (
  <TablePager
  start={filteredRoles.length === 0 ? 0 : rolePageStart + 1}
  end={Math.min(rolePageStart + pageSize, filteredRoles.length)}
  total={filteredRoles.length}
  page={page}
  totalPages={roleTotalPages}
  hasPrevious={page > 1}
  hasNext={page < roleTotalPages}
  onPage={setPage}
  />
  )}
  </section>

  <section className="rounded-[24px] border border-cyan-500/15 bg-cyan-500/5 p-5 text-sm leading-7 text-cyan-100">
  <div className="flex gap-3">
  <ShieldCheck className="mt-1 shrink-0 text-[#12d7e6]" size={19} />
  <p>
  {isSuperAdmin
  ? "Super Admin can create users, suspend access, manage roles and all changes are now written to the audit trail."
  : "National Admin is in oversight mode. User creation, role assignment, credential reset, suspension and archive actions require Super Admin execution or approval."}
  </p>
  </div>
  </section>
  </div>

  {selectedUser && (
  <UserDrawer
  row={selectedUser}
  loading={loadingDetails}
  onClose={() => setSelectedUser(null)}
  onEdit={isSuperAdmin ? openEditUser : undefined}
  />
  )}

  {selectedRole && (
  <RoleDrawer
  row={selectedRole}
  loading={loadingDetails}
  onClose={() => setSelectedRole(null)}
  onEdit={isSuperAdmin ? openEditRole : undefined}
  />
  )}

  {showUserForm && (
  <Modal title={editingUser ? "Edit User" : "Create User"} onClose={() => setShowUserForm(false)}>
  <div className="grid gap-4 md:grid-cols-2">
  <Field label="Full Name">
  <input className={inputClass} value={userForm.fullName} onChange={(event) => setUserForm((current) => ({ ...current, fullName: event.target.value }))} placeholder="Enter full name" />
  </Field>
  <Field label="Email Address">
  <input className={inputClass} value={userForm.email} onChange={(event) => setUserForm((current) => ({ ...current, email: event.target.value }))} placeholder="user@tpoms.go.tz" type="email" />
  </Field>
  <Field label="Phone">
  <input className={inputClass} value={userForm.phone} onChange={(event) => setUserForm((current) => ({ ...current, phone: event.target.value }))} placeholder="+255..." />
  </Field>
  <Field label="Role">
  <select className={inputClass} value={userForm.roleId} onChange={(event) => setUserForm((current) => ({ ...current, roleId: event.target.value }))}>
  <option value="">Select role</option>
  {roles.map((role) => (
  <option key={role.id} value={role.id}>{humanize(role.name)}</option>
  ))}
  </select>
  </Field>
  {!editingUser && (
  <Field label="Temporary Password" className="md:col-span-2">
  <input className={inputClass} value={userForm.password} onChange={(event) => setUserForm((current) => ({ ...current, password: event.target.value }))} placeholder="Set temporary password" type="password" />
  </Field>
  )}
  </div>

  <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
  <button onClick={() => setShowUserForm(false)} className="h-11 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06]">
  Cancel
  </button>
  <button onClick={saveUser} disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white disabled:opacity-60">
  {saving && <Loader2 size={16} className="animate-spin" />}
  Save User
  </button>
  </div>
  </Modal>
  )}

  {showRoleForm && (
  <Modal title={editingRole ? "Edit Role" : "Create Role"} onClose={() => setShowRoleForm(false)}>
  <div className="grid gap-4">
  <Field label="Role Name">
  <input className={inputClass} value={roleForm.name} onChange={(event) => setRoleForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. DISTRICT_OFFICER" />
  </Field>
  <Field label="Description">
  <textarea className={`${inputClass} min-h-[110px] py-3`} value={roleForm.description} onChange={(event) => setRoleForm((current) => ({ ...current, description: event.target.value }))} placeholder="Short responsibility description" />
  </Field>
  </div>

  <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
  <button onClick={() => setShowRoleForm(false)} className="h-11 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06]">
  Cancel
  </button>
  <button onClick={saveRole} disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white disabled:opacity-60">
  {saving && <Loader2 size={16} className="animate-spin" />}
  Save Role
  </button>
  </div>
  </Modal>
  )}

  {assignTarget && (
  <Modal title="Assign / Change User Role" onClose={() => setAssignTarget(null)}>
  <div className="space-y-4">
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.06]">
  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#9ca3af]">Target User</p>
  <p className="mt-2 font-black text-white">{assignTarget.fullName || assignTarget.email}</p>
  <p className="mt-1 text-sm font-bold text-[#9ca3af]">Current role: {humanize(roleName(assignTarget.role))}</p>
  </div>

  <Field label="New Role">
  <select className={inputClass} value={assignRoleForm.roleId} onChange={(event) => setAssignRoleForm((current) => ({ ...current, roleId: event.target.value }))}>
  <option value="">Select role</option>
  {roles.map((role) => (
  <option key={role.id} value={role.id}>{humanize(role.name)}</option>
  ))}
  </select>
  </Field>

  <div className="grid gap-4 md:grid-cols-2">
  <Field label="Scope Level Optional">
  <input className={inputClass} value={assignRoleForm.scopeLevel} onChange={(event) => setAssignRoleForm((current) => ({ ...current, scopeLevel: event.target.value }))} placeholder="NATIONAL / REGION / COUNCIL" />
  </Field>
  <Field label="Scope Name Optional">
  <input className={inputClass} value={assignRoleForm.scopeName} onChange={(event) => setAssignRoleForm((current) => ({ ...current, scopeName: event.target.value }))} placeholder="Dar es Salaam / Ilala" />
  </Field>
  </div>

  <Field label="Reason Required">
  <textarea className={`${inputClass} min-h-[120px] py-3`} value={assignRoleForm.reason} onChange={(event) => setAssignRoleForm((current) => ({ ...current, reason: event.target.value }))} placeholder="Why is this role assignment required?" />
  </Field>
  </div>

  <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
  <button onClick={() => setAssignTarget(null)} className="h-11 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06]">Cancel</button>
  <button onClick={assignUserRole} disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white disabled:opacity-60">
  {saving && <Loader2 size={16} className="animate-spin" />}
  Assign Role
  </button>
  </div>
  </Modal>
  )}

  {resetTarget && (
  <Modal title="Reset User Credentials" onClose={() => setResetTarget(null)}>
  <div className="space-y-4">
  <div className="rounded-[18px] bg-amber-500/10 p-4 text-sm font-bold leading-6 text-amber-100 ring-1 ring-amber-500/20">
  Credential resets are sensitive. A reason is required and the action is written to Audit Logs.
  </div>
  <Field label="Target User">
  <input className={inputClass} value={`${resetTarget.fullName || resetTarget.email} - ${resetTarget.email}`} disabled />
  </Field>
  <Field label="Temporary Password">
  <input className={inputClass} value={resetCredentialsForm.password} onChange={(event) => setResetCredentialsForm((current) => ({ ...current, password: event.target.value }))} placeholder="Temporary password" />
  </Field>
  <label className="flex items-center gap-3 rounded-[16px] bg-[var(--tp-card-row)] px-4 py-3 text-sm font-bold text-[#c9c9c9] ring-1 ring-white/[0.06]">
  <input type="checkbox" checked={resetCredentialsForm.sendEmail} onChange={(event) => setResetCredentialsForm((current) => ({ ...current, sendEmail: event.target.checked }))} />
  Send credentials email where mail service is available
  </label>
  <Field label="Reason Required">
  <textarea className={`${inputClass} min-h-[120px] py-3`} value={resetCredentialsForm.reason} onChange={(event) => setResetCredentialsForm((current) => ({ ...current, reason: event.target.value }))} placeholder="Why are credentials being reset?" />
  </Field>
  </div>
  <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
  <button onClick={() => setResetTarget(null)} className="h-11 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06]">Cancel</button>
  <button onClick={resetUserCredentials} disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white disabled:opacity-60">
  {saving && <Loader2 size={16} className="animate-spin" />}
  Reset Credentials
  </button>
  </div>
  </Modal>
  )}

  {(requestChangeTarget || accessChangeForm.reason || accessChangeForm.userId) && !isSuperAdmin && (
  <Modal title="Request Access Change" onClose={() => { setRequestChangeTarget(null); setAccessChangeForm(emptyAccessChangeForm); }}>
  <div className="space-y-4">
  <div className="rounded-[18px] bg-cyan-500/10 p-4 text-sm font-bold leading-6 text-cyan-100 ring-1 ring-cyan-500/20">
  National Admin can request access changes. Super Admin performs final approval and all requests are audit logged.
  </div>
  <Field label="Request Type">
  <select className={inputClass} value={accessChangeForm.requestType} onChange={(event) => setAccessChangeForm((current) => ({ ...current, requestType: event.target.value }))}>
  <option value="CREATE_USER">Create User</option>
  <option value="ROLE_CHANGE">Role Change</option>
  <option value="RESET_CREDENTIALS">Reset Credentials</option>
  <option value="SUSPEND_USER">Suspend User</option>
  <option value="REVIEW_PRIVILEGE">Review Privilege</option>
  </select>
  </Field>
  <Field label="Target User Optional">
  <select className={inputClass} value={accessChangeForm.userId} onChange={(event) => setAccessChangeForm((current) => ({ ...current, userId: event.target.value }))}>
  <option value="">No specific user</option>
  {users.map((user) => (
  <option key={user.id} value={user.id}>{user.fullName || user.email} - {user.email}</option>
  ))}
  </select>
  </Field>
  <Field label="Requested Role Optional">
  <select className={inputClass} value={accessChangeForm.requestedRoleId} onChange={(event) => setAccessChangeForm((current) => ({ ...current, requestedRoleId: event.target.value }))}>
  <option value="">No role selected</option>
  {roles.map((role) => (
  <option key={role.id} value={role.id}>{humanize(role.name)}</option>
  ))}
  </select>
  </Field>
  <Field label="Reason Required">
  <textarea className={`${inputClass} min-h-[130px] py-3`} value={accessChangeForm.reason} onChange={(event) => setAccessChangeForm((current) => ({ ...current, reason: event.target.value }))} placeholder="Explain why this access change is needed." />
  </Field>
  </div>
  <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
  <button onClick={() => { setRequestChangeTarget(null); setAccessChangeForm(emptyAccessChangeForm); }} className="h-11 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06]">Cancel</button>
  <button onClick={submitAccessChangeRequest} disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white disabled:opacity-60">
  {saving && <Loader2 size={16} className="animate-spin" />}
  Submit Request
  </button>
  </div>
  </Modal>
  )}

  </TpomsAppShell>
  );
}

function UsersTable({
  users,
  loading,
  saving,
  isSuperAdmin,
  currentUserId,
  onView,
  onEdit,
  onAssignRole,
  onResetCredentials,
  onRequestChange,
  onToggle,
  onSuspend,
  onRemove,
}: {
  users: UserRow[];
  loading: boolean;
  saving: boolean;
  isSuperAdmin: boolean;
  currentUserId: string;
  onView: (row: UserRow) => void;
  onEdit: (row: UserRow) => void;
  onAssignRole: (row: UserRow) => void;
  onResetCredentials: (row: UserRow) => void;
  onRequestChange: (row: UserRow) => void;
  onToggle: (row: UserRow) => void;
  onSuspend: (row: UserRow) => void;
  onRemove: (row: UserRow) => void;
}) {
  return (
  <div className="mt-5 overflow-hidden rounded-[22px] border border-white/[0.06] bg-[var(--tp-card-row)]">
  <div className="overflow-x-auto">
  <table className="min-w-[1240px] divide-y divide-white/[0.06]">
  <thead className="bg-[var(--tp-card-row)]">
  <tr>
  <Th>User</Th>
  <Th>Contacts</Th>
  <Th>Role</Th>
  <Th>Access</Th>
  <Th>Status</Th>
  <Th>Created</Th>
  <Th>Security</Th>
  <Th align="right">Actions</Th>
  </tr>
  </thead>
  <tbody className="divide-y divide-white/[0.05]">
  {loading ? (
  <tr>
  <td colSpan={8} className="px-5 py-12 text-center text-sm font-bold text-[#9ca3af]">
  <Loader2 className="mx-auto mb-3 animate-spin text-[#12d7e6]" size={28} />
  Loading production access records...
  </td>
  </tr>
  ) : users.length === 0 ? (
  <tr>
  <td colSpan={8} className="px-5 py-12 text-center text-sm font-bold text-[#9ca3af]">
  No users found for the selected filters.
  </td>
  </tr>
  ) : (
  users.map((row) => {
  const isCurrentUser = row.id === currentUserId;
  const isPrivileged = highPrivilegeRoles.has(normalizeRole(roleName(row.role)));

  return (
  <tr key={row.id} className="transition hover:bg-white/[0.025]">
  <Td>
  <div className="flex items-center gap-3">
  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-sm font-black text-[#12d7e6]">
  {initials(row.fullName || row.email)}
  </div>
  <div className="min-w-0">
  <p className="truncate font-black text-white">{row.fullName || "-"}</p>
  <p className="mt-1 truncate text-xs font-bold text-[#777]">ID: {row.id.slice(0, 8)}</p>
  </div>
  </div>
  </Td>
  <Td>
  <div className="space-y-1.5 text-sm font-bold text-[#c9c9c9]">
  <p className="flex items-center gap-2"><Mail size={14} className="text-[#777]" /> {row.email || "-"}</p>
  <p className="flex items-center gap-2"><Phone size={14} className="text-[#777]" /> {row.phone || "-"}</p>
  </div>
  </Td>
  <Td>
  <span className="rounded-full bg-[#0d919c]/10 px-3 py-1 text-xs font-black uppercase tracking-[0.08em] text-[#12d7e6]">
  {humanize(roleName(row.role))}
  </span>
  </Td>
  <Td>
  <span className={`rounded-full px-3 py-1 text-xs font-black ${isPrivileged ? "bg-amber-500/10 text-amber-300" : "bg-emerald-500/10 text-emerald-300"}`}>
  {isPrivileged ? "HIGH PRIVILEGE" : "STANDARD"}
  </span>
  </Td>
  <Td><StatusBadge value={row.status || "UNKNOWN"} /></Td>
  <Td>{formatDate(row.createdAt)}</Td>
  <Td>
  <span className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-black ${isCurrentUser ? "bg-cyan-500/10 text-cyan-300" : "bg-white/[0.04] text-[#9ca3af]"}`}>
  {isCurrentUser ? "CURRENT SESSION" : "AUDIT READY"}
  </span>
  </Td>
  <Td align="right">
  <div className="flex justify-end gap-2">
  <button
  type="button"
  onClick={() => onView(row)}
  className="inline-flex h-9 items-center gap-2 rounded-xl bg-[var(--tp-control-surface)] px-3 text-xs font-black text-[#12d7e6] ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)]" > <Eye size={15} />
  Details
  </button>
  {isSuperAdmin ? (
  <>
  <IconButton label="Edit" onClick={() => onEdit(row)}><Edit3 size={15} /></IconButton>
  <IconButton label="Assign Role" disabled={saving || isCurrentUser} onClick={() => onAssignRole(row)}><KeyRound size={15} /></IconButton>
  <IconButton label="Reset Credentials" disabled={saving || isCurrentUser} onClick={() => onResetCredentials(row)}><LockKeyhole size={15} /></IconButton>
  <IconButton label="Toggle Active/Inactive" disabled={saving || isCurrentUser} onClick={() => onToggle(row)}><BadgeCheck size={15} /></IconButton>
  <IconButton label="Suspend" disabled={saving || isCurrentUser} onClick={() => onSuspend(row)}><ShieldOff size={15} /></IconButton>
  <IconButton label="Remove" danger disabled={saving || isCurrentUser} onClick={() => onRemove(row)}><Trash2 size={15} /></IconButton>
  </>
  ) : (
  <button
  type="button"
  onClick={() => onRequestChange(row)}
  className="inline-flex h-9 min-w-[132px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-amber-500/10 px-3 text-xs font-black text-amber-300 ring-1 ring-amber-500/15 transition hover:bg-amber-500/15" > <AlertTriangle size={15} />
  Request Change
  </button>
  )}
  </div>
  </Td>
  </tr>
  );
  })
  )}
  </tbody>
  </table>
  </div>
  </div>
  );
}

function RolesGrid({
  roles,
  loading,
  isSuperAdmin,
  onView,
  onEdit,
}: {
  roles: RoleRow[];
  loading: boolean;
  isSuperAdmin: boolean;
  onView: (row: RoleRow) => void;
  onEdit: (row: RoleRow) => void;
}) {
  if (loading) {
  return (
  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-12 text-center text-sm font-bold text-[#9ca3af] ring-1 ring-white/[0.06]">
  <Loader2 className="mx-auto mb-3 animate-spin text-[#12d7e6]" size={28} />
  Loading role matrix...
  </div>
  );
  }

  if (!roles.length) {
  return (
  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-12 text-center text-sm font-bold text-[#9ca3af] ring-1 ring-white/[0.06]">
  No roles found.
  </div>
  );
  }

  return (
  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
  {roles.map((role) => {
  const privileged = highPrivilegeRoles.has(normalizeRole(role.name));

  return (
  <div key={role.id} className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex items-start justify-between gap-4">
  <div className="flex gap-3">
  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${privileged ? "bg-amber-500/10 text-amber-300" : "bg-[#0d919c]/15 text-[#12d7e6]"}`}>
  <Shield size={20} />
  </div>
  <div>
  <h3 className="text-base font-black text-white">{humanize(role.name)}</h3>
  <p className="mt-1 text-xs font-black uppercase tracking-[0.14em] text-[#777]">{role.name}</p>
  </div>
  </div>
  <div className="flex gap-2">
  <button onClick={() => onView(role)} className="rounded-xl bg-[var(--tp-control-surface)] p-2 text-[#12d7e6] ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)]">
  <Eye size={16} />
  </button>
  {isSuperAdmin && (
  <button onClick={() => onEdit(role)} className="rounded-xl bg-[var(--tp-control-surface)] p-2 text-[#c9c9c9] ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)] hover:text-white">
  <Edit3 size={16} />
  </button>
  )}
  </div>
  </div>
  <p className="mt-4 min-h-[54px] text-sm leading-7 text-[#9ca3af]">
  {role.description || defaultRoleDescription(role.name)}
  </p>
  <div className="mt-5 grid grid-cols-2 gap-3">
  <div className="rounded-2xl bg-[var(--tp-card-surface)] px-4 py-3 ring-1 ring-white/[0.05]">
  <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#777]">Assigned</span>
  <div className="mt-1 text-lg font-black text-white">{roleUserCount(role)}</div>
  </div>
  <div className="rounded-2xl bg-[var(--tp-card-surface)] px-4 py-3 ring-1 ring-white/[0.05]">
  <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#777]">Privilege</span>
  <div className={`mt-1 text-sm font-black ${privileged ? "text-amber-300" : "text-emerald-300"}`}>
  {privileged ? "High" : "Standard"}
  </div>
  </div>
  </div>
  </div>
  );
  })}
  </div>
  );
}

function AccessMatrix({ roles, stats }: { roles: RoleRow[]; stats: any }) {
  return (
  <div className="mt-5 grid gap-4 xl:grid-cols-2">
  {permissionGroups.map((group) => {
  const existingRoles = roles.filter((role) => group.roles.includes(normalizeRole(role.name)));
  const assigned = existingRoles.reduce((sum, role) => sum + roleUserCount(role), 0);

  return (
  <div key={group.title} className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex items-start gap-3">
  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#12d7e6]">
  {group.icon}
  </span>
  <div>
  <h3 className="text-base font-black text-white">{group.title}</h3>
  <p className="mt-1 text-sm leading-6 text-[#9ca3af]">{group.description}</p>
  </div>
  </div>

  <div className="mt-5 flex flex-wrap gap-2">
  {group.roles.map((role) => {
  const exists = existingRoles.some((row) => normalizeRole(row.name) === role);
  return (
  <span key={role} className={`rounded-full px-3 py-1 text-xs font-black ${exists ? "bg-[#0d919c]/10 text-[#12d7e6]" : "bg-white/[0.04] text-[#777]"}`}>
  {humanize(role)}
  </span>
  );
  })}
  </div>

  <div className="mt-5 grid grid-cols-3 gap-3">
  <div className="rounded-2xl bg-[var(--tp-card-surface)] px-4 py-3 ring-1 ring-white/[0.05]">
  <div className="text-[10px] font-black uppercase tracking-[0.14em] text-[#777]">Configured</div>
  <div className="mt-1 text-xl font-black text-white">{existingRoles.length}</div>
  </div>
  <div className="rounded-2xl bg-[var(--tp-card-surface)] px-4 py-3 ring-1 ring-white/[0.05]">
  <div className="text-[10px] font-black uppercase tracking-[0.14em] text-[#777]">Assigned</div>
  <div className="mt-1 text-xl font-black text-white">{assigned}</div>
  </div>
  <div className="rounded-2xl bg-[var(--tp-card-surface)] px-4 py-3 ring-1 ring-white/[0.05]">
  <div className="text-[10px] font-black uppercase tracking-[0.14em] text-[#777]">Total Users</div>
  <div className="mt-1 text-xl font-black text-white">{stats.users}</div>
  </div>
  </div>
  </div>
  );
  })}
  </div>
  );
}

function SecurityReview({ roles, stats, isSuperAdmin }: { roles: RoleRow[]; stats: any; isSuperAdmin: boolean }) {
  const highRoles = roles.filter((role) => highPrivilegeRoles.has(normalizeRole(role.name)));
  const inactiveRisk = (stats.inactiveUsers || 0) + (stats.suspendedUsers || 0);

  return (
  <div className="mt-5 grid gap-4 xl:grid-cols-3">
  <ReviewCard
  title="Privileged Accounts"
  value={stats.privilegedUsers || 0}
  helper={`${highRoles.length} high-privilege roles configured`}
  tone={(stats.privilegedUsers || 0) > 0 ? "amber" : "cyan"}
  />
  <ReviewCard
  title="Inactive / Suspended"
  value={inactiveRisk}
  helper="Should be reviewed before production go-live"
  tone={inactiveRisk > 0 ? "red" : "green"}
  />
  <ReviewCard
  title="Change Authority"
  value={isSuperAdmin ? "Enabled" : "Locked"}
  helper={isSuperAdmin ? "Write actions are available and audited" : "National Admin is view-only"}
  tone={isSuperAdmin ? "green" : "cyan"}
  />

  <div className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06] xl:col-span-3">
  <h3 className="font-black text-white">Production Access Checklist</h3>
  <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {[
  "All admin actions create audit logs",
  "National Admin is oversight-only",
  "High-privilege users are counted server-side",
  "Users list supports server pagination",
  "Role matrix separates governance, registry, field and portal access",
  "Suspended/inactive accounts are highlighted for review",
  "Credentials email fallback is shown when mail is not delivered",
  "Super Admin can manage users and roles only",
  ].map((item) => (
  <div key={item} className="rounded-2xl bg-[var(--tp-card-surface)] p-4 text-sm font-bold text-[#c9c9c9] ring-1 ring-white/[0.05]">
  {item}
  </div>
  ))}
  </div>
  </div>
  </div>
  );
}

function UserDrawer({
  row,
  loading,
  onClose,
  onEdit,
}: {
  row: UserRow;
  loading: boolean;
  onClose: () => void;
  onEdit?: (row: UserRow) => void;
}) {
  const userRole = normalizeRole(roleName(row.role));
  const privileged = highPrivilegeRoles.has(userRole);

  return (
  <div className="fixed inset-0 z-50 flex justify-end bg-black/60 p-3 backdrop-blur-sm md:p-6">
  <aside className="flex h-full w-full max-w-2xl flex-col overflow-hidden rounded-[28px] bg-[var(--tp-card-surface)] text-white shadow-2xl ring-1 ring-white/[0.08]">
  <DrawerHeader eyebrow="User Access Profile" title={row.fullName || row.email} subtitle={humanize(roleName(row.role))} onClose={onClose} />

  <div className="flex-1 overflow-y-auto p-6">
  {loading && <LoadingNote text="Loading latest user details..." />}

  <div className="grid gap-4 sm:grid-cols-2">
  <Detail label="Status" value={<StatusBadge value={row.status || "UNKNOWN"} />} />
  <Detail label="Role" value={humanize(roleName(row.role))} />
  <Detail label="Privilege" value={privileged ? "High Privilege" : "Standard"} />
  <Detail label="Email" value={row.email || "-"} />
  <Detail label="Phone" value={row.phone || "-"} />
  <Detail label="Created" value={formatDate(row.createdAt)} />
  <Detail label="Updated" value={formatDate(row.updatedAt)} />
  <Detail label="User ID" value={row.id || "-"} />
  </div>

  <ProductionNote />

  <div className="mt-5 rounded-[22px] border border-white/[0.06] bg-[var(--tp-card-row)] p-5">
  <div className="flex items-center justify-between gap-3">
  <h3 className="font-black text-white">Recent Audit Activity</h3>
  <span className="rounded-full bg-[#0d919c]/10 px-3 py-1 text-xs font-black text-[#12d7e6]">
  {row.auditLogs?.length || 0} logs
  </span>
  </div>

  <div className="mt-4 space-y-3">
  {(row.auditLogs || []).slice(0, 8).map((log) => (
  <div key={log.id} className="rounded-2xl bg-[var(--tp-card-surface)] p-4 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
  <div>
  <div className="font-black text-white">{humanize(log.action)}</div>
  <div className="mt-1 text-xs font-bold text-[#9ca3af]">{log.description || log.entityType || "-"}</div>
  </div>
  <div className="text-xs font-bold text-[#9ca3af]">{formatDateTime(log.createdAt)}</div>
  </div>
  </div>
  ))}

  {!row.auditLogs?.length && (
  <div className="rounded-2xl bg-[var(--tp-card-surface)] p-4 text-sm font-bold text-[#9ca3af] ring-1 ring-white/[0.05]">
  No recent audit activity returned for this user yet.
  </div>
  )}
  </div>
  </div>
  </div>

  <DrawerFooter onClose={onClose}>
  {onEdit && (
  <button onClick={() => onEdit(row)} className="inline-flex h-11 items-center justify-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white">
  <Edit3 size={16} />
  Edit User
  </button>
  )}
  </DrawerFooter>
  </aside>
  </div>
  );
}

function RoleDrawer({
  row,
  loading,
  onClose,
  onEdit,
}: {
  row: RoleRow;
  loading: boolean;
  onClose: () => void;
  onEdit?: (row: RoleRow) => void;
}) {
  const privileged = highPrivilegeRoles.has(normalizeRole(row.name));

  return (
  <div className="fixed inset-0 z-50 flex justify-end bg-black/60 p-3 backdrop-blur-sm md:p-6">
  <aside className="flex h-full w-full max-w-2xl flex-col overflow-hidden rounded-[28px] bg-[var(--tp-card-surface)] text-white shadow-2xl ring-1 ring-white/[0.08]">
  <DrawerHeader eyebrow="Role Governance Profile" title={humanize(row.name)} subtitle={row.name} onClose={onClose} />

  <div className="flex-1 overflow-y-auto p-6">
  {loading && <LoadingNote text="Loading role profile..." />}

  <div className="grid gap-4 sm:grid-cols-2">
  <Detail label="Privilege" value={privileged ? "High Privilege" : "Standard"} />
  <Detail label="Assigned Users" value={roleUserCount(row)} />
  <Detail label="Role ID" value={row.id} />
  <Detail label="Created" value={formatDate(row.createdAt)} />
  </div>

  <div className="mt-5 rounded-[22px] border border-white/[0.06] bg-[var(--tp-card-row)] p-5">
  <h3 className="font-black text-white">Responsibility</h3>
  <p className="mt-3 text-sm leading-7 text-[#9ca3af]">
  {row.description || defaultRoleDescription(row.name)}
  </p>
  </div>

  <div className="mt-5 rounded-[22px] border border-white/[0.06] bg-[var(--tp-card-row)] p-5">
  <h3 className="font-black text-white">Assigned Users</h3>
  <div className="mt-4 space-y-3">
  {(row.users || []).slice(0, 12).map((user) => (
  <div key={user.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--tp-card-surface)] p-4 ring-1 ring-white/[0.05]">
  <div>
  <div className="font-black text-white">{user.fullName}</div>
  <div className="mt-1 text-xs font-bold text-[#9ca3af]">{user.email}</div>
  </div>
  <StatusBadge value={user.status || "UNKNOWN"} />
  </div>
  ))}

  {!row.users?.length && (
  <div className="rounded-2xl bg-[var(--tp-card-surface)] p-4 text-sm font-bold text-[#9ca3af] ring-1 ring-white/[0.05]">
  No assigned users returned for this role.
  </div>
  )}
  </div>
  </div>
  </div>

  <DrawerFooter onClose={onClose}>
  {onEdit && (
  <button onClick={() => onEdit(row)} className="inline-flex h-11 items-center justify-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white">
  <Edit3 size={16} />
  Edit Role
  </button>
  )}
  </DrawerFooter>
  </aside>
  </div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
  <div className="w-full max-w-2xl rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="mb-6 flex items-center justify-between gap-4">
  <div>
  <p className="text-xs font-black uppercase tracking-[0.2em] text-[#12d7e6]">Access Control</p>
  <h2 className="mt-2 text-2xl font-black">{title}</h2>
  </div>
  <button onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white ring-1 ring-white/[0.06]"><X size={18} /></button>
  </div>
  {children}
  </div>
  </div>
  );
}

function TablePager({
  start,
  end,
  total,
  page,
  totalPages,
  hasPrevious,
  hasNext,
  onPage,
}: {
  start: number;
  end: number;
  total: number;
  page: number;
  totalPages: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onPage: (page: number) => void;
}) {
  return (
  <div className="mt-5 flex flex-col gap-3 border-t border-white/[0.06] pt-5 md:flex-row md:items-center md:justify-between">
  <p className="text-sm font-bold text-[#9ca3af]">
  Showing {total === 0 ? 0 : start}-{end} of {total.toLocaleString()} records
  </p>
  <div className="flex items-center gap-2">
  <button
  onClick={() => onPage(Math.max(1, page - 1))}
  disabled={!hasPrevious}
  className="inline-flex h-10 items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-4 text-sm font-black text-white ring-1 ring-white/[0.06] disabled:cursor-not-allowed disabled:opacity-40" > <ChevronLeft size={16} />
  Prev
  </button>
  <span className="rounded-[14px] bg-[var(--tp-card-row)] px-4 py-2 text-sm font-black text-white ring-1 ring-white/[0.06]">
  {page} / {totalPages}
  </span>
  <button
  onClick={() => onPage(Math.min(totalPages, page + 1))}
  disabled={!hasNext}
  className="inline-flex h-10 items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-4 text-sm font-black text-white ring-1 ring-white/[0.06] disabled:cursor-not-allowed disabled:opacity-40" > Next
  <ChevronRight size={16} />
  </button>
  </div>
  </div>
  );
}


function AccessModeBanner({
  isSuperAdmin,
  currentRole,
  onRequestChange,
}: {
  isSuperAdmin: boolean;
  currentRole: string;
  onRequestChange: () => void;
}) {
  if (isSuperAdmin) {
  return (
  <section className="rounded-[24px] border border-emerald-500/15 bg-emerald-500/5 p-5">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div className="flex gap-3">
  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-300">
  <ShieldCheck size={20} />
  </span>
  <div>
  <p className="text-sm font-black uppercase tracking-[0.16em] text-emerald-300">Super Admin Mode</p>
  <h3 className="mt-1 text-lg font-black text-white">Full access administration is enabled.</h3>
  <p className="mt-1 text-sm font-bold leading-6 text-[#9ca3af]">
  You can create users, assign roles, reset credentials, suspend/archive accounts and every sensitive action is audit-backed.
  </p>
  </div>
  </div>
  </div>
  </section>
  );
  }

  return (
  <section className="rounded-[24px] border border-amber-500/15 bg-amber-500/5 p-5">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div className="flex gap-3">
  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-300">
  <LockKeyhole size={20} />
  </span>
  <div>
  <p className="text-sm font-black uppercase tracking-[0.16em] text-amber-300">Oversight Mode - {humanize(currentRole)}</p>
  <h3 className="mt-1 text-lg font-black text-white">Direct access administration is locked for this role.</h3>
  <p className="mt-1 text-sm font-bold leading-6 text-[#9ca3af]">
  You can review users, inspect roles and submit change requests. New user creation, role assignment, credential reset, suspension and archive actions are executed by Super Admin.
  </p>
  </div>
  </div>

  <button
  onClick={onRequestChange}
  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0aa6b3]" > <AlertTriangle size={17} />
  Request Super Admin Change
  </button>
  </div>
  </section>
  );
}

function LockedAccessActions({ onRequestChange }: { onRequestChange: () => void }) {
  const lockedActions = [
  {
  title: "New User",
  helper: "Locked for oversight users",
  icon: <Plus size={17} />,
  },
  {
  title: "Assign Role",
  helper: "Requires Super Admin",
  icon: <KeyRound size={17} />,
  },
  {
  title: "Reset Credentials",
  helper: "Requires Super Admin",
  icon: <LockKeyhole size={17} />,
  },
  {
  title: "Suspend / Archive",
  helper: "Requires Super Admin",
  icon: <ShieldOff size={17} />,
  },
  ];

  return (
  <section className="rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <p className="text-sm font-black text-white">Locked Super Admin Actions</p>
  <p className="mt-1 text-sm font-bold text-[#9ca3af]">
  These controls are intentionally hidden or locked in oversight mode to prevent unauthorized access changes.
  </p>
  </div>

  <button
  onClick={onRequestChange}
  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[14px] bg-amber-500/10 px-4 text-xs font-black text-amber-300 ring-1 ring-amber-500/15 transition hover:bg-amber-500/15" > <AlertTriangle size={15} />
  Submit Change Request
  </button>
  </div>

  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
  {lockedActions.map((action) => (
  <div key={action.title} className="flex items-center gap-3 rounded-[18px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/[0.04] text-[#9ca3af]">
  {action.icon}
  </span>
  <div>
  <p className="text-sm font-black text-white">{action.title}</p>
  <p className="mt-1 text-xs font-bold text-[#9ca3af]">{action.helper}</p>
  </div>
  </div>
  ))}
  </div>
  </section>
  );
}


function StatCard({ icon, label, value, tone = "cyan" }: { icon: ReactNode; label: string; value: string | number; tone?: "cyan" | "green" | "amber" | "red" }) {
  const toneClass =
  tone === "green"
  ? "bg-emerald-500/10 text-emerald-300"
  : tone === "amber"
  ? "bg-amber-500/10 text-amber-300"
  : tone === "red"
  ? "bg-red-500/10 text-red-300"
  : "bg-[#0d919c]/15 text-[#12d7e6]";

  return (
  <div className="rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex items-center justify-between gap-4">
  <div>
  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#777]">{label}</p>
  <h3 className="mt-3 text-3xl font-black text-white">{value}</h3>
  </div>
  <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${toneClass}`}>{icon}</div>
  </div>
  </div>
  );
}

function InsightCard({ title, value, helper, icon }: { title: string; value: string | number; helper: string; icon: ReactNode }) {
  return (
  <div className="rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.06]">
  <div className="flex items-center justify-between gap-4">
  <div>
  <p className="text-sm font-black text-white">{title}</p>
  <h3 className="mt-3 text-2xl font-black text-[#12d7e6]">{value}</h3>
  <p className="mt-1 text-xs font-bold text-[#9ca3af]">{helper}</p>
  </div>
  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#12d7e6]">
  {icon}
  </div>
  </div>
  </div>
  );
}

function ReviewCard({ title, value, helper, tone }: { title: string; value: ReactNode; helper: string; tone: "cyan" | "green" | "amber" | "red" }) {
  const toneClass =
  tone === "green"
  ? "text-emerald-300 bg-emerald-500/10"
  : tone === "amber"
  ? "text-amber-300 bg-amber-500/10"
  : tone === "red"
  ? "text-red-300 bg-red-500/10"
  : "text-[#12d7e6] bg-[#0d919c]/10";

  return (
  <div className="rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.06]">
  <div className={`inline-flex rounded-2xl px-3 py-2 text-sm font-black ${toneClass}`}>{value}</div>
  <h3 className="mt-4 font-black text-white">{title}</h3>
  <p className="mt-2 text-sm leading-6 text-[#9ca3af]">{helper}</p>
  </div>
  );
}

function NoticeBanner({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const isError = notice.type === "error";
  const isSuccess = notice.type === "success";

  return (
  <div className={`flex items-start justify-between gap-4 rounded-[20px] p-4 ring-1 ${isError ? "bg-red-500/10 text-red-100 ring-red-500/20" : isSuccess ? "bg-emerald-500/10 text-emerald-100 ring-emerald-500/20" : "bg-cyan-500/10 text-cyan-100 ring-cyan-500/20"}`}>
  <div className="flex gap-3 text-sm font-bold leading-6">
  {isError ? <XCircle className="mt-0.5 shrink-0" size={18} /> : <CheckCircle2 className="mt-0.5 shrink-0" size={18} />}
  <p>{notice.text}</p>
  </div>
  <button onClick={onClose} className="shrink-0 opacity-70 hover:opacity-100"><X size={17} /></button>
  </div>
  );
}

function TabButton({ active, children, icon, onClick }: { active: boolean; children: ReactNode; icon: ReactNode; onClick: () => void }) {
  return (
  <button
  onClick={onClick}
  className={`inline-flex h-11 items-center gap-2 rounded-[15px] px-5 text-sm font-black transition ${active ? "bg-[#0d919c] text-white" : "text-[#9ca3af] hover:bg-[var(--tp-control-hover)] hover:text-white"}`} > {icon}
  {children}
  </button>
  );
}

function Field({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
  <label className={`block ${className}`}>
  <span className="mb-2 block text-xs font-black uppercase tracking-[0.16em] text-[#9ca3af]">{label}</span>
  {children}
  </label>
  );
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.06]">
  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#777]">{label}</p>
  <div className="mt-2 break-words text-sm font-black text-white">{value}</div>
  </div>
  );
}

function Th({ children, align = "left" }: { children: ReactNode; align?: "left" | "right" }) {
  return <th className={`px-5 py-4 text-xs font-black uppercase tracking-[0.14em] text-[#777] ${align === "right" ? "text-right" : "text-left"}`}>{children}</th>;
}

function Td({ children, align = "left" }: { children: ReactNode; align?: "left" | "right" }) {
  return <td className={`px-5 py-4 text-sm font-bold text-[#c9c9c9] ${align === "right" ? "text-right" : "text-left"}`}>{children}</td>;
}

function IconButton({ children, label, onClick, disabled, danger }: { children: ReactNode; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
  <button
  title={label}
  onClick={onClick}
  disabled={disabled}
  className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ring-1 ring-white/[0.06] transition disabled:cursor-not-allowed disabled:opacity-40 ${danger ? "bg-red-500/10 text-red-300 hover:bg-red-500/15" : "bg-[var(--tp-control-surface)] text-[#c9c9c9] hover:bg-[var(--tp-control-hover)] hover:text-white"}`} > {children}
  </button>
  );
}

function DrawerHeader({ eyebrow, title, subtitle, onClose }: { eyebrow: string; title: string; subtitle: string; onClose: () => void }) {
  return (
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] p-6">
  <div>
  <p className="text-xs font-black uppercase tracking-[0.2em] text-[#12d7e6]">{eyebrow}</p>
  <h2 className="mt-2 text-2xl font-black">{title}</h2>
  <p className="mt-1 text-sm font-bold text-[#9ca3af]">{subtitle}</p>
  </div>
  <button onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white ring-1 ring-white/[0.06]"><X size={18} /></button>
  </div>
  );
}

function DrawerFooter({ children, onClose }: { children?: ReactNode; onClose: () => void }) {
  return (
  <div className="border-t border-white/[0.06] p-5">
  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
  <button onClick={onClose} className="h-11 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06]">
  Close
  </button>
  {children}
  </div>
  </div>
  );
}

function LoadingNote({ text }: { text: string }) {
  return (
  <div className="mb-4 rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm font-bold text-[#9ca3af]">
  <Loader2 className="mr-2 inline animate-spin text-[#12d7e6]" size={16} />
  {text}
  </div>
  );
}

function ProductionNote() {
  return (
  <div className="mt-5 rounded-[22px] border border-white/[0.06] bg-[var(--tp-card-row)] p-5">
  <div className="flex items-center gap-3">
  <AlertTriangle className="text-amber-300" size={19} />
  <h3 className="font-black text-white">Production access control note</h3>
  </div>
  <p className="mt-3 text-sm leading-7 text-[#9ca3af]">
  This profile controls dashboard visibility, operational modules and national data scope. Creation, suspension and role changes are written to audit logs for traceability.
  </p>
  </div>
  );
}

const inputClass = "h-12 w-full rounded-[16px] border border-white/[0.06] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition placeholder:text-[#666] focus:border-[#0d919c]";

function roleName(role?: RoleRow | string | null) {
  if (!role) return "UNKNOWN";
  if (typeof role === "string") return role;
  return role.name || "UNKNOWN";
}

function roleUserCount(role: RoleRow) {
  return role.usersCount ?? role._count?.users ?? 0;
}

function normalizeStatus(value?: string | null) {
  return String(value || "UNKNOWN").trim().toUpperCase();
}

function humanize(value?: string | null) {
  return String(value || "-")
  .replaceAll("_", " ")
  .replaceAll("-", " ")
  .toLowerCase()
  .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function initials(value?: string | null) {
  const parts = String(value || "TP")
  .trim()
  .split(/\s+/)
  .filter(Boolean);

  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function generateTemporaryPassword() {
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `Tpoms@${new Date().getFullYear()}-${suffix}`;
}

function csvCell(value: string) {
  const safe = String(value || "").replaceAll('"', '""');
  return `"${safe}"`;
}

function defaultRoleDescription(role: string) {
  const normalized = role.toUpperCase();

  if (normalized === "SUPER_ADMIN") return "Full national system control, access management and critical configuration authority.";
  if (normalized === "NATIONAL_ADMIN") return "National oversight over operational modules, reports and regional coordination.";
  if (normalized.includes("REGIONAL")) return "Regional monitoring, approval support and reporting within assigned jurisdiction.";
  if (normalized.includes("DISTRICT") || normalized.includes("COUNCIL")) return "District or council-level verification, operations and compliance follow-up.";
  if (normalized.includes("REGISTRY")) return "Registry center validation, tenant clearance exceptions and occupancy support.";
  if (normalized.includes("FIELD") || normalized.includes("INSPECTOR")) return "Field verification, inspection workflow and evidence collection support.";
  if (normalized.includes("TASK") || normalized.includes("COMPLIANCE")) return "Compliance alert handling, enforcement escalation and resolution tracking.";
  if (normalized.includes("FINANCE") || normalized.includes("TRA")) return "Payment, withholding tax, levy monitoring and revenue assurance support.";
  if (normalized.includes("AUDITOR")) return "Read-only oversight and audit visibility across approved operational records.";
  if (normalized.includes("LANDLORD")) return "Property owner access for property, listing, rental request and handover operations.";
  if (normalized.includes("TENANT")) return "Tenant portal access for rental requests, occupancy records and move-out notices.";
  return "Operational role used to control TPOMS module access and dashboard privileges.";
}
