"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardCheck,
  Clock,
  CreditCard,
  Eye,
  FileCheck2,
  Home,
  RefreshCw,
  Search,
  ShieldCheck,
  Timer,
  WalletCards,
  X,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { normalizeRole } from "@/lib/rbac/permissions";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";
import { StatusBadge, formatDate, money } from "@/components/ui/tpoms-command-kit";

type Meta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

type RequestAction = "approve" | "reject" | "reserve" | "payment" | "activate" | "expire";

type ActionDraft = {
  officer: string;
  reason: string;
  paymentCycleMonths: string;
  reservationHours: string;
};

type RentalRequestRow = {
  id: string;
  code: string;

  tenantName: string;
  tenantPhone?: string | null;
  tenantEmail?: string | null;

  landlordName?: string | null;
  propertyName: string;
  unitNumber: string;
  propertyType?: string | null;

  region?: string | null;
  council?: string | null;
  ward?: string | null;
  localArea?: string | null;
  road?: string | null;

  monthlyRent: number;
  paymentCycleMonths: number;
  rentTotal: number;
  whtAmount: number;
  levyAmount: number;
  totalPayable: number;

  rawStatus?: string | null;
  requestStatus?: string | null;
  status: string;
  approvalStatus: string;
  paymentStatus: string;
  reservationStatus: string;

  clearanceStatus?: string | null;
  clearanceRiskLevel?: string | null;
  clearanceTenantScreening?: string | null;
  clearanceRegistryStatus?: string | null;
  clearanceOccupancyHistory?: string | null;
  clearanceOpenIssues?: string | null;
  clearanceRecommendation?: string | null;
  clearanceCheckedAt?: string | null;

  requestedMoveInDate?: string | null;
  approvedAt?: string | null;
  reservedAt?: string | null;
  reservationExpiresAt?: string | null;
  paidAt?: string | null;
  paymentId?: string | null;
  occupancyId?: string | null;
  activatedAt?: string | null;
  rejectedAt?: string | null;
  createdAt?: string | null;

  isNewTenantCharge: boolean;
  daysToMoveIn: number | null;
  reservationRemainingMinutes: number | null;
};

const pageSize = 10;

const emptyMeta: Meta = {
  page: 1,
  limit: pageSize,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

const statusOptions = [
  "ALL",
  "PENDING",
  "APPROVED",
  "RESERVED",
  "PAYMENT_PENDING",
  "PAID",
  "ACTIVE",
  "REJECTED",
  "EXPIRED",
];

const cycleOptions = ["ALL", "3", "6", "9", "12"];
const sortOptions = ["LATEST", "RESERVATION_EXPIRING", "MOVE_IN_SOON", "AMOUNT_HIGH", "AMOUNT_LOW"];

export default function RentalRequestsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [rows, setRows] = useState<RentalRequestRow[]>([]);
  const [meta, setMeta] = useState<Meta>(emptyMeta);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [cycle, setCycle] = useState("ALL");
  const [sortBy, setSortBy] = useState("LATEST");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<RentalRequestRow | null>(null);
  const [actionModal, setActionModal] = useState<{ row: RentalRequestRow; action: RequestAction } | null>(null);
  const [draft, setDraft] = useState<ActionDraft>(defaultDraft());
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
  const token = getToken();
  const auth = getAuthUser();

  if (!token || !auth) {
  router.replace("/");
  return;
  }

  setUser(auth);
  }, [router]);

  useEffect(() => {
  const q = searchParams.get("search");
  if (q) setSearch(q);
  }, [searchParams]);

  useEffect(() => {
  if (!user) return;
  load();
  }, [user]);

  useEffect(() => {
  setPage(1);
  }, [search, status, cycle, sortBy]);

  const filtered = useMemo(() => {
  const q = search.trim().toLowerCase();

  const result = rows.filter((row) => {
  const state = requestState(row);

  const matchesSearch =
  !q ||
  [
  row.code,
  row.tenantName,
  row.tenantPhone || "",
  row.tenantEmail || "",
  row.landlordName || "",
  row.propertyName,
  row.unitNumber,
  row.region || "",
  row.council || "",
  row.ward || "",
  row.localArea || "",
  row.road || "",
  row.status,
  row.paymentStatus,
  row.clearanceStatus || "",
  row.clearanceRecommendation || "",
  ]
  .join(" ")
  .toLowerCase()
  .includes(q);

  const matchesStatus = status === "ALL" || state === status;
  const matchesCycle = cycle === "ALL" || row.paymentCycleMonths === Number(cycle);

  return matchesSearch && matchesStatus && matchesCycle;
  });

  return sortRequests(result, sortBy);
  }, [rows, search, status, cycle, sortBy]);

  const pageRows = useMemo(() => {
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = (safePage - 1) * pageSize;

  setMeta({
  page: safePage,
  limit: pageSize,
  total,
  totalPages,
  hasNextPage: safePage < totalPages,
  hasPreviousPage: safePage > 1,
  });

  return filtered.slice(start, start + pageSize);
  }, [filtered, page]);

  const stats = useMemo(() => {
  const total = rows.length;

  // Production workflow counters are calculated from the real lifecycle stage,
  // not from one visual badge only. This prevents gaps such as Active Occupancy
  // showing records while Paid is zero, or payment rows showing PENDING before
  // payment is actually generated.
  const pending = rows.filter(isWaitingApproval).length;
  const approved = rows.filter(isApprovedAwaitingPayment).length;
  const reserved = rows.filter((row) => requestState(row) === "RESERVED").length;
  const paymentPending = rows.filter(isPaymentPendingStage).length;
  const paid = rows.filter(isPaymentConfirmedOrConverted).length;
  const active = rows.filter((row) => requestState(row) === "ACTIVE").length;
  const rejected = rows.filter((row) => requestState(row) === "REJECTED").length;
  const expired = rows.filter((row) => requestState(row) === "EXPIRED").length;

  const rentTotal = rows.reduce((sum, row) => sum + row.rentTotal, 0);
  const wht = rows.reduce((sum, row) => sum + row.whtAmount, 0);
  const levy = rows.reduce((sum, row) => sum + row.levyAmount, 0);

  return { total, pending, approved, reserved, paymentPending, paid, active, rejected, expired, rentTotal, wht, levy };
  }, [rows]);

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const payload = await loadRequestPayload();
  setRows(normalizeRequests(payload, user));
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load rental requests.",
  });
  setRows([]);
  setMeta(emptyMeta);
  } finally {
  setLoading(false);
  }
  }

  async function loadRequestPayload() {
  const role = normalizeRole(user?.role);

  const endpoints =
  role === "TENANT"
  ? ["/rental-requests/my", "/rental-requests?scope=tenant", "/rental-requests"]
  : role === "LANDLORD"
  ? ["/rental-requests/landlord", "/rental-requests?scope=landlord", "/rental-requests"]
  : ["/rental-requests/intelligence", "/rental-requests"];

  let lastError: unknown = null;

  for (const endpoint of endpoints) {
  try {
  const payload = await apiFetch<any>(endpoint);
  if (payload) return payload;
  } catch (error) {
  lastError = error;
  }
  }

  throw lastError instanceof Error ? lastError : new Error("Unable to load rental request records.");
  }

  function openAction(row: RentalRequestRow, action: RequestAction) {
  setDraft(defaultDraft(row, action));
  setActionModal({ row, action });
  }

  async function confirmAction() {
  if (!actionModal) return;

  if (["reject", "expire"].includes(actionModal.action) && !draft.reason.trim()) {
  setNotice({ type: "error", text: "Please add a reason/note before confirming this action." });
  return;
  }

  if (["approve", "reserve", "activate"].includes(actionModal.action) && !draft.reason.trim()) {
  setNotice({ type: "error", text: "Please add approval/action notes before confirming." });
  return;
  }

  await requestAction(actionModal.row, actionModal.action, draft);
  setActionModal(null);
  }

  async function requestAction(row: RentalRequestRow, action: RequestAction, draft: ActionDraft) {
  setActionLoadingId(row.id);
  setNotice(null);

  const optimistic = buildOptimisticRequest(row, action, draft);
  setRows((current) => current.map((item) => (item.id === row.id ? optimistic : item)));
  setSelected((current) => (current?.id === row.id ? optimistic : current));

  let synced = false;

  try {
  if (action === "payment") {
  await apiFetch("/payments-tax/mobile-money/initiate", {
  method: "POST",
  body: JSON.stringify({
  paymentId: row.paymentId || undefined,
  rentalRequestId: row.id,
  msisdn: row.tenantPhone,
  provider: "TPOMS_MOBILE_MONEY_SIMULATOR",
  note: draft.reason,
  paymentCycleMonths: Number(draft.paymentCycleMonths || row.paymentCycleMonths || 3),
  }),
  } as any);
  } else if (action === "activate") {
  await apiFetch(`/rental-requests/${row.id}/activate`, {
  method: "POST",
  body: JSON.stringify({
  note: draft.reason,
  reason: draft.reason,
  officerName: draft.officer,
  paymentCycleMonths: Number(draft.paymentCycleMonths || row.paymentCycleMonths || 3),
  }),
  } as any);
  } else {
  await apiFetch(`/rental-requests/${row.id}/${action}`, {
  method: "POST",
  body: JSON.stringify({
  action,
  officerName: draft.officer,
  note: draft.reason,
  reason: draft.reason,
  paymentCycleMonths: Number(draft.paymentCycleMonths || row.paymentCycleMonths || 3),
  reservationHours: Number(draft.reservationHours || 24),
  }),
  } as any);
  }

  synced = true;
  await load();
  } catch (error) {
  synced = false;
  await load();
  setNotice({ type: "error", text: error instanceof Error ? error.message : "Action failed." });
  }

  if (synced) {
  setNotice({
  type: "success",
  text: requestSuccessMessage(action, synced),
  });
  }

  setActionLoadingId(null);
  }

  function exportCsv() {
  const header = [
  "Code",
  "Tenant",
  "Phone",
  "Landlord",
  "Property",
  "Unit",
  "Council",
  "Ward",
  "Road",
  "Cycle",
  "Monthly Rent",
  "Rent Total",
  "WHT 10%",
  "Levy 40%",
  "Total Payable",
  "Status",
  "Payment Status",
  "Reservation Status",
  "Clearance",
  "Clearance Risk",
  "Clearance Recommendation",
  "Reservation Expires",
  "Created",
  ];

  const csvRows = filtered.map((row) => [
  row.code,
  row.tenantName,
  row.tenantPhone || "",
  row.landlordName || "",
  row.propertyName,
  row.unitNumber,
  row.council || "",
  row.ward || "",
  row.road || "",
  row.paymentCycleMonths,
  row.monthlyRent,
  row.rentTotal,
  row.whtAmount,
  row.levyAmount,
  row.totalPayable,
  row.status,
  row.paymentStatus,
  row.reservationStatus,
  formatClearanceLabel(row.clearanceStatus),
  row.clearanceRiskLevel || "",
  row.clearanceRecommendation || "",
  formatDate(row.reservationExpiresAt),
  formatDate(row.createdAt),
  ]);

  const csv = [header, ...csvRows]
  .map((line) => line.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(","))
  .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `tpoms-rental-requests-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
  }

  const role = normalizeRole(user?.role);
  const canApprove = role.includes("ADMIN") || role.includes("OFFICER") || role === "LANDLORD" || role === "SUPER_ADMIN";
  const canPayment = role.includes("ADMIN") || role.includes("OFFICER") || role === "TENANT" || role === "SUPER_ADMIN";
  const canActivate = role.includes("ADMIN") || role.includes("OFFICER") || role === "SUPER_ADMIN";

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
  activePath="/rental-requests"
  title="Rental Request Intelligence Workflow"
  subtitle="Available house request, approval, reservation, payment trigger and occupancy activation pipeline."
  actions={
  <div className="flex flex-wrap items-center gap-3">
  <button
  type="button"
  onClick={exportCsv}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[var(--tp-control-surface)] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[var(--tp-control-hover)]" > <ClipboardCheck size={16} />
  Export CSV
  </button>
  <ThemeRefreshButton onClick={load} loading={loading} />
  </div>
  } > <div className="space-y-6">
  {notice && <ToastNotice notice={notice} onClose={() => setNotice(null)} />}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-4">
  <Metric title="Total Requests" value={stats.total} icon={<ClipboardCheck size={20} />} />
  <Metric title="Pending" value={stats.pending} icon={<Clock size={20} />} />
  <Metric title="Approved" value={stats.approved} icon={<CheckCircle2 size={20} />} />
  <Metric title="Reserved" value={stats.reserved} icon={<Timer size={20} />} />
  <Metric title="Payment Pending" value={stats.paymentPending} icon={<WalletCards size={20} />} />
  <Metric title="Paid" value={stats.paid} icon={<CreditCard size={20} />} />
  <Metric title="Active Occupancy" value={stats.active} icon={<Home size={20} />} />
  <Metric title="Rejected / Expired" value={`${stats.rejected}/${stats.expired}`} icon={<AlertTriangle size={20} />} />
  </section>

  <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
  <Metric title="Rent Pipeline" value={money(stats.rentTotal)} icon={<WalletCards size={20} />} compact />
  <Metric title="WHT 10%" value={money(stats.wht)} icon={<FileCheck2 size={20} />} compact />
  <Metric title="Levy 40%" value={money(stats.levy)} icon={<ShieldCheck size={20} />} compact />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">Rental Request Registry</h2>
  <p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
  Request lifecycle from tenant interest to automated clearance, landlord/officer approval,
  payment obligation and active occupancy.
  </p>
  </div>

  <div className="grid w-full grid-cols-1 gap-3 md:grid-cols-2 xl:max-w-[980px] xl:grid-cols-4">
  <div className="xl:col-span-2">
  <SearchInput value={search} onChange={setSearch} />
  </div>
  <Select value={status} onChange={setStatus} options={statusOptions} allLabel="All status" />
  <Select value={cycle} onChange={setCycle} options={cycleOptions} allLabel="All cycles" />
  </div>
  </div>

  <div className="mt-3 grid gap-3 md:grid-cols-[1fr_240px_180px]">
  <div className="rounded-[18px] bg-[var(--tp-card-row)] px-4 py-3 text-sm text-[#9ca3af]">
  Role scope: <span className="font-black text-[#12d7e6]">{role}</span> - payment confirmation activates occupancy.
  </div>
  <Select value={sortBy} onChange={setSortBy} options={sortOptions} allLabel="Latest first" />
  <button
  type="button"
  onClick={() => {
  setSearch("");
  setStatus("ALL");
  setCycle("ALL");
  setSortBy("LATEST");
  }}
  className="rounded-[16px] bg-[var(--tp-control-surface)] px-4 py-3 text-sm font-black text-white transition hover:bg-[var(--tp-control-hover)]" > Clear Filters
  </button>
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-3 border-b border-white/[0.05] pb-4 md:flex-row md:items-center md:justify-between">
  <div>
  <h3 className="text-sm font-black uppercase text-[#9fb8c9]">
  Request Approval, Clearance & Payment Trail
  </h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  View privacy-safe clearance, approve/reject, trigger payment or activate occupancy.
  </p>
  </div>
  <PaginationControls meta={meta} loading={loading} setPage={setPage} />
  </div>

  <div className="mt-4 overflow-x-auto rounded-[20px] ring-1 ring-white/[0.05]">
  <table className="w-full min-w-[1780px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-xs uppercase text-[#9fb8c9]">
  <tr>
  <th className="px-5 py-4">Request</th>
  <th className="px-5 py-4">Tenant</th>
  <th className="px-5 py-4">Clearance</th>
  <th className="px-5 py-4">Property / Unit</th>
  <th className="px-5 py-4">Location</th>
  <th className="px-5 py-4">Cycle</th>
  <th className="px-5 py-4">Rent Total</th>
  <th className="px-5 py-4">WHT</th>
  <th className="px-5 py-4">Levy</th>
  <th className="px-5 py-4">Total Payable</th>
  <th className="px-5 py-4">Status</th>
  <th className="px-5 py-4">Reservation</th>
  <th className="px-5 py-4 text-right">Actions</th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] bg-[var(--tp-card-row)] text-[#d7dddb]">
  {pageRows.map((row) => {
  const state = requestState(row);
  const clearanceAllowsApproval = canApproveByClearance(row, role);

  return (
  <tr key={row.id} className="hover:bg-white/[0.025]">
  <td className="px-5 py-4">
  <div className="font-black text-white">{row.code}</div>
  <div className="text-xs text-[#9ca3af]">{formatDate(row.createdAt)}</div>
  </td>
  <td className="px-5 py-4">
  <div className="font-bold text-white">{row.tenantName}</div>
  <div className="text-xs text-[#9ca3af]">{row.tenantPhone || row.tenantEmail || "-"}</div>
  </td>
  <td className="px-5 py-4">
  <ClearanceBadge row={row} />
  <div className="mt-1 max-w-[230px] truncate text-xs text-[#9ca3af]">
  {row.clearanceRecommendation || "Automated summary pending"}
  </div>
  </td>
  <td className="px-5 py-4">
  <div className="font-black text-white">{row.propertyName}</div>
  <div className="text-xs text-[#9ca3af]">Unit {row.unitNumber}</div>
  <div className="text-xs text-[#9ca3af]">Landlord: {row.landlordName || "-"}</div>
  </td>
  <td className="px-5 py-4">
  <div className="font-bold text-white">{row.council || "-"}</div>
  <div className="text-xs text-[#9ca3af]">
  {row.ward || "-"} - {row.localArea || "-"} - {row.road || "-"}
  </div>
  </td>
  <td className="px-5 py-4">{row.paymentCycleMonths} months</td>
  <td className="px-5 py-4 font-black text-white">{money(row.rentTotal)}</td>
  <td className="px-5 py-4 text-orange-300">{money(row.whtAmount)}</td>
  <td className="px-5 py-4 text-cyan-300">{money(row.levyAmount)}</td>
  <td className="px-5 py-4 font-black text-white">{money(row.totalPayable)}</td>
  <td className="px-5 py-4">
  <StatusBadge status={state} />
  <PaymentStageBadge row={row} />
  </td>
  <td className="px-5 py-4">
  <ReservationBadge row={row} />
  </td>
  <td className="px-5 py-4">
  <div className="flex justify-end gap-2">
  <button
  type="button"
  onClick={() => setSelected(row)}
  className="inline-flex items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-4 py-3 text-xs font-black text-white transition hover:bg-[var(--tp-control-hover)]" > <Eye size={15} />
  Details
  </button>

  {canApprove && isWaitingApproval(row) && (
  <>
  {clearanceAllowsApproval && (
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "approve")}>
  Approve
  </ActionButton>
  )}
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "reject")}>
  Reject
  </ActionButton>
  </>
  )}

  {canPayment && isApprovedAwaitingPayment(row) && (
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "payment")}>
  Trigger Pay
  </ActionButton>
  )}

  {canPayment && isPaymentPendingStage(row) && (
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "payment")}>
  Payment Push
  </ActionButton>
  )}

  {canActivate && isPaidAwaitingActivation(row) && (
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "activate")}>
  Activate
  </ActionButton>
  )}

  {canApprove && canExpireRequest(row) && (
  <ActionButton loading={actionLoadingId === row.id} onClick={() => openAction(row, "expire")}>
  Expire
  </ActionButton>
  )}
  </div>
  </td>
  </tr>
  );
  })}

  {!pageRows.length && (
  <tr>
  <td colSpan={13} className="px-5 py-12 text-center text-[#9ca3af]">
  No rental request records found.
  </td>
  </tr>
  )}
  </tbody>
  </table>
  </div>

  <BottomPager meta={meta} loading={loading} setPage={setPage} />
  </div>
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <h2 className="text-lg font-black text-white">Rental Request Production Flow</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Rental request is the bridge between marketplace listing, payment and active occupancy.
  </p>

  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {[
  "1. Tenant selects verified available unit from marketplace.",
  "2. System creates rental request and runs automated tenant clearance.",
  "3. Landlord sees privacy-safe clearance summary only, not raw tenant history.",
  "4. Approval continues only when clearance is clean or officer exception is allowed.",
  "5. Payment obligation is generated, then mobile money push is sent to tenant MSISDN.",
  "6. Confirmed payment changes unit to occupied and activates occupancy record.",
  "7. Rejected or expired requests release the unit back to availability.",
  "8. Full audit trail keeps who approved, paid, activated or rejected the request.",
  ].map((item) => (
  <div key={item} className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm font-black text-white">
  {item}
  </div>
  ))}
  </div>
  </section>
  </div>

  {selected && <RequestDetailsModal row={selected} onClose={() => setSelected(null)} />}
  {actionModal && (
  <RequestActionModal
  row={actionModal.row}
  action={actionModal.action}
  draft={draft}
  setDraft={setDraft}
  loading={actionLoadingId === actionModal.row.id}
  onClose={() => setActionModal(null)}
  onSubmit={confirmAction}
  />
  )}
  </TpomsAppShell>
  );
}

function defaultDraft(row?: RentalRequestRow, action?: RequestAction): ActionDraft {
  return {
  officer: "REGISTRY OFFICER",
  reason:
  action === "approve"
  ? "Tenant and property details reviewed. Request approved for reservation/payment stage."
  : action === "activate"
  ? "Payment confirmed. Occupancy can be activated."
  : "",
  paymentCycleMonths: String(row?.paymentCycleMonths || 3),
  reservationHours: "24",
  };
}

function buildOptimisticRequest(row: RentalRequestRow, action: RequestAction, draft: ActionDraft): RentalRequestRow {
  const now = new Date().toISOString();

  if (action === "approve") {
  const cycleMonths = getPaymentCycleMonths(draft.paymentCycleMonths || row.paymentCycleMonths);
  const preview = paymentPreview(row.monthlyRent, cycleMonths);

  return {
  ...row,
  rawStatus: "APPROVED",
  requestStatus: "APPROVED",
  status: "APPROVED",
  approvalStatus: "APPROVED",
  approvedAt: now,
  paymentCycleMonths: cycleMonths,
  rentTotal: preview.rentTotal,
  whtAmount: preview.whtAmount,
  levyAmount: preview.levyAmount,
  totalPayable: preview.totalPayable,
  };
  }

  if (action === "reject") {
  return {
  ...row,
  status: "REJECTED",
  approvalStatus: "REJECTED",
  rejectedAt: now,
  reservationStatus: "RELEASED",
  };
  }

  if (action === "reserve") {
  const expires = new Date();
  expires.setHours(expires.getHours() + Number(draft.reservationHours || 24));

  return {
  ...row,
  status: "RESERVED",
  reservationStatus: "ACTIVE",
  reservedAt: now,
  reservationExpiresAt: expires.toISOString(),
  reservationRemainingMinutes: Number(draft.reservationHours || 24) * 60,
  };
  }

  if (action === "payment") {
  return {
  ...row,
  status: "APPROVED",
  paymentStatus: "PENDING",
  };
  }

  if (action === "activate") {
  return {
  ...row,
  rawStatus: "ACTIVE_OCCUPANCY",
  requestStatus: "ACTIVE_OCCUPANCY",
  status: "ACTIVE",
  paymentStatus: "PAID",
  reservationStatus: "CONVERTED",
  occupancyId: row.occupancyId || `OCC-${row.id}`,
  activatedAt: now,
  };
  }

  return {
  ...row,
  status: "EXPIRED",
  reservationStatus: "EXPIRED",
  };
}

function requestSuccessMessage(action: RequestAction, synced: boolean) {
  const suffix = synced ? "Synced with backend." : "Updated locally; backend endpoint did not confirm sync.";

  if (action === "approve") return `Request approved. Payment obligation generated and the unit remains reserved during the payment window. ${suffix}`;
  if (action === "reject") return `Rental request rejected with reason. ${suffix}`;
  if (action === "reserve") return `Unit reserved and payment window started. ${suffix}`;
  if (action === "payment") return `Payment workflow triggered. Occupancy will activate only after payment confirmation. ${suffix}`;
  if (action === "activate") return `Occupancy activated successfully. Row updated to ACTIVE. ${suffix}`;
  return `Reservation/request expired and unit should return to availability. ${suffix}`;
}


function getPaymentCycleMonths(value: any) {
  if (typeof value === "string") {
  const match = value.match(/Payment cycle:\s*(3|6|9|12)\s*months/i);
  if (match?.[1]) return Number(match[1]);

  const direct = Number(value);
  if ([3, 6, 9, 12].includes(direct)) return direct;
  }

  const cycle = Number(value || 3);
  return [3, 6, 9, 12].includes(cycle) ? cycle : 3;
}

function paymentPreview(monthlyRent: number, cycleMonths: number) {
  const rent = amount(monthlyRent);
  const cycle = getPaymentCycleMonths(cycleMonths);

  const rentTotal = Math.round(rent * cycle);
  const whtAmount = Math.round(rentTotal * 0.1);
  const levyAmount = Math.round(rent * 0.4);
  const totalPayable = rentTotal + whtAmount + levyAmount;

  return {
  monthlyRent: rent,
  cycleMonths: cycle,
  rentTotal,
  whtAmount,
  levyAmount,
  totalPayable,
  };
}

function normalizeRequests(payload: any, user: AuthUser | null): RentalRequestRow[] {
  const source = payload?.items || payload?.data || payload?.requests || payload?.rentalRequests || payload;
  if (!Array.isArray(source)) return [];

  return source
  .map((item: any, index: number): RentalRequestRow => {
  const listing = item.listing || item.propertyListing || {};
  const property = item.property || listing.property || {};
  const unit = item.unit || item.propertyUnit || listing.unit || {};
  const tenant = item.tenant || {};
  const landlord = item.landlord || property.landlord || {};

  const payment = pickWorkflowPayment(item);
  const rawResponse = payment?.rawResponse || item.rawResponse || {};

  const occupancySource =
  item.occupancy ||
  item.occupancyRecord ||
  item.currentOccupancy ||
  item.activeOccupancy ||
  item.occupancies ||
  item.occupancyRecords ||
  null;

  const occupancyRecord = Array.isArray(occupancySource)
  ? occupancySource.find((record: any) => normalize(record?.status) === "ACTIVE" || record?.isCurrent) || occupancySource[0]
  : occupancySource;

  const occupancyId =
  item.occupancyId ||
  occupancyRecord?.id ||
  occupancyRecord?.occupancyId ||
  null;
  const monthlyRent = amount(item.monthlyRent || item.rentAmount || unit.monthlyRent || listing.monthlyRent || rawResponse.monthlyRent);
  const cycle = getPaymentCycleMonths(
  rawResponse.paymentCycleMonths ||
  item.paymentCycleMonths ||
  item.cycleMonths ||
  item.message,
  );
  const preview = paymentPreview(monthlyRent, cycle);
  const isNewTenantCharge = Boolean(
  item.isNewTenantCharge ??
  item.isFirstPayment ??
  item.isNewOccupancy ??
  rawResponse.isNewTenantCharge ??
  rawResponse.isFirstPayment ??
  true,
  );

  // Always derive visible obligation from selected/current cycle.
  // WHT = 10% of Rent Total for the chosen cycle.
  // Levy = 40% of first month rent for new tenant/new occupancy only.
  const rentTotal = preview.rentTotal;
  const whtAmount = preview.whtAmount;
  const levyAmount = isNewTenantCharge ? preview.levyAmount : 0;
  const totalPayable = rentTotal + whtAmount + levyAmount;

  const reservationExpiresAt = item.reservedUntil || item.reservationExpiresAt || item.expiresAt;
  const requestedMoveInDate = item.requestedMoveInDate || item.desiredMoveInDate || item.moveInDate;
  const clearanceSummary = parseClearanceSummary(item.clearanceSummary);

  return {
  id: item.id || `request-${index}`,
  code: item.code || item.reference || `TPOMS-REQ-${String(index + 1).padStart(4, "0")}`,
  tenantName: tenant.fullName || item.tenantName || "Unknown Tenant",
  tenantPhone: tenant.phone || item.tenantPhone,
  tenantEmail: tenant.email || item.tenantEmail,
  landlordName: landlord.fullName || item.landlordName,
  propertyName: property.propertyName || property.name || item.propertyName || "-",
  unitNumber: unit.unitNumber || item.unitNumber || "-",
  propertyType: property.propertyType || unit.unitType || item.propertyType,
  region: property.region?.name || item.regionName || item.region,
  council: property.council?.name || item.councilName || item.council,
  ward: property.ward?.name || item.wardName || item.ward,
  localArea: property.localArea?.name || item.localAreaName || item.localArea,
  road: property.road?.name || item.roadName || item.road,
  monthlyRent,
  paymentCycleMonths: cycle,
  rentTotal,
  whtAmount,
  levyAmount,
  totalPayable,
  rawStatus: normalize(item.status || item.requestStatus || item.approvalStatus || "PENDING"),
  requestStatus: normalize(item.status || item.requestStatus || item.approvalStatus || "PENDING"),
  status: item.status || "PENDING",
  approvalStatus: item.approvalStatus || item.status || "PENDING",
  paymentStatus: resolvePaymentStatus(item, payment, occupancyId),
  reservationStatus:
  item.reservationStatus ||
  (["RESERVED"].includes(normalize(unit.status || listing.status)) || ["PENDING", "APPROVED"].includes(normalize(item.status))
  ? "ACTIVE"
  : reservationExpiresAt
  ? "ACTIVE"
  : "NONE"),
  clearanceStatus: item.clearanceStatus || clearanceSummary?.tenantScreening || "AUTO_CLEARED",
  clearanceRiskLevel: item.clearanceRiskLevel || clearanceSummary?.riskLevel || "LOW",
  clearanceTenantScreening: clearanceSummary?.tenantScreening || formatClearanceLabel(item.clearanceStatus || "AUTO_CLEARED"),
  clearanceRegistryStatus: clearanceSummary?.registryStatus || "Good Standing",
  clearanceOccupancyHistory: clearanceSummary?.occupancyHistory || "Available when records exist",
  clearanceOpenIssues: clearanceSummary?.openIssues || "None",
  clearanceRecommendation: item.clearanceRecommendation || clearanceSummary?.recommendation || "Eligible for onboarding.",
  clearanceCheckedAt: item.clearanceCheckedAt || clearanceSummary?.checkedAt || null,
  requestedMoveInDate,
  approvedAt: item.approvedAt,
  reservedAt: item.reservedAt,
  reservationExpiresAt,
  paidAt: item.paidAt || item.payment?.paidAt || item.payments?.[0]?.paidAt,
  paymentId: item.paymentId || item.payment?.id || item.payments?.[0]?.id || null,
  occupancyId,
  activatedAt:
  item.activatedAt ||
  occupancyRecord?.activatedAt ||
  occupancyRecord?.lastVerifiedAt ||
  occupancyRecord?.createdAt ||
  (occupancyId ? item.updatedAt || item.paidAt || item.createdAt || new Date().toISOString() : null),
  rejectedAt: item.rejectedAt,
  createdAt: item.createdAt,
  isNewTenantCharge,
  daysToMoveIn: daysFromNow(requestedMoveInDate),
  reservationRemainingMinutes: minutesFromNow(reservationExpiresAt),
  };
  });
}


function pickWorkflowPayment(item: any) {
  const payments = Array.isArray(item.payments) ? item.payments : [];
  const candidates = [item.payment, item.paymentTransaction, ...payments].filter(Boolean);
  if (!candidates.length) return null;

  const rank = (payment: any) => {
  const status = normalize(payment?.status);
  if (isPaidStatus(status)) return 4;
  if (status === "PENDING") return 3;
  if (["FAILED", "CANCELLED", "REVERSED", "EXPIRED"].includes(status)) return 2;
  return 1;
  };

  return [...candidates].sort((a, b) => {
  const byRank = rank(b) - rank(a);
  if (byRank !== 0) return byRank;
  return dateTime(b?.paidAt || b?.updatedAt || b?.createdAt) - dateTime(a?.paidAt || a?.updatedAt || a?.createdAt);
  })[0];
}

function resolvePaymentStatus(item: any, payment: any, occupancyId?: string | null) {
  if (occupancyId) return "PAID";

  const explicit = normalize(item.paymentStatus || item.payment?.status || item.paymentTransaction?.status);
  if (explicit) return explicit;

  const status = normalize(payment?.status);
  if (status) return status;

  // Important: before approval/payment generation, a reserved request should not
  // be counted as Payment Pending just because paymentStatus is absent.
  return "NOT_GENERATED";
}

function isPaidStatus(value?: string | null) {
  return ["PAID", "MATCHED", "COMPLETED", "CONFIRMED", "SUCCESS", "SUCCESSFUL"].includes(normalize(value));
}

function isNegativePaymentStatus(value?: string | null) {
  return ["FAILED", "CANCELLED", "REVERSED", "EXPIRED"].includes(normalize(value));
}

function requestBackendStatus(row: RentalRequestRow) {
  return normalize((row as any).rawStatus || (row as any).requestStatus || row.approvalStatus || row.status);
}

function isRequestApproved(row: RentalRequestRow) {
  const raw = requestBackendStatus(row);
  return raw === "APPROVED" || Boolean(row.approvedAt);
}

function isWorkflowClosed(row: RentalRequestRow) {
  const raw = requestBackendStatus(row);
  const reservation = normalize(row.reservationStatus);
  return ["REJECTED", "CANCELLED", "EXPIRED"].includes(raw) || reservation === "EXPIRED";
}

function isPaymentConfirmedOrConverted(row: RentalRequestRow) {
  return isPaidStatus(row.paymentStatus) || Boolean(row.paidAt || row.occupancyId || row.activatedAt);
}

function isWaitingApproval(row: RentalRequestRow) {
  const raw = requestBackendStatus(row);
  if (isWorkflowClosed(row) || isPaymentConfirmedOrConverted(row)) return false;
  return raw === "PENDING" || raw === "RESERVED" || (!isRequestApproved(row) && requestState(row) === "RESERVED");
}

function isApprovedAwaitingPayment(row: RentalRequestRow) {
  if (isWorkflowClosed(row) || isPaymentConfirmedOrConverted(row)) return false;
  return isRequestApproved(row) && normalize(row.paymentStatus) === "NOT_GENERATED";
}

function isPaymentPendingStage(row: RentalRequestRow) {
  if (isWorkflowClosed(row) || isPaymentConfirmedOrConverted(row)) return false;
  return isRequestApproved(row) && normalize(row.paymentStatus) === "PENDING";
}

function isPaidAwaitingActivation(row: RentalRequestRow) {
  return isPaymentConfirmedOrConverted(row) && !row.occupancyId && !row.activatedAt;
}

function canExpireRequest(row: RentalRequestRow) {
  if (isWorkflowClosed(row) || isPaymentConfirmedOrConverted(row)) return false;
  const state = requestState(row);
  return ["APPROVED", "PAYMENT_PENDING", "RESERVED"].includes(state);
}

function isRequestPendingApproval(row: RentalRequestRow) {
  return isWaitingApproval(row);
}

function requestState(row: RentalRequestRow) {
  const status = requestBackendStatus(row);
  const payment = normalize(row.paymentStatus);
  const reservation = normalize(row.reservationStatus);

  // Occupancy/payment states first.
  if (row.occupancyId || row.activatedAt || status === "ACTIVE" || status === "OCCUPIED" || status === "COMPLETED" || status === "ACTIVE_OCCUPANCY") {
  return "ACTIVE";
  }

  if (isPaidStatus(payment) || row.paidAt) return "PAID";

  if (status === "REJECTED") return "REJECTED";
  if (status === "CANCELLED" || status === "EXPIRED" || reservation === "EXPIRED" || isNegativePaymentStatus(payment)) return "EXPIRED";

  // Approved request must override reservation. The unit can remain RESERVED,
  // but the request workflow has moved to payment/activation stage.
  if (status === "APPROVED") {
  if (payment === "PENDING") return "PAYMENT_PENDING";
  return "APPROVED";
  }

  // Before approval, reservation is valid and should show RESERVED.
  if (["RESERVED", "ACTIVE"].includes(reservation) && row.reservationRemainingMinutes !== null && row.reservationRemainingMinutes <= 0) {
  return "EXPIRED";
  }

  if (["RESERVED", "ACTIVE"].includes(reservation) || status === "RESERVED") return "RESERVED";

  return "PENDING";
}

function sortRequests(rows: RentalRequestRow[], sortBy: string) {
  const copy = [...rows];

  if (sortBy === "RESERVATION_EXPIRING") {
  return copy.sort((a, b) => (a.reservationRemainingMinutes ?? 999999) - (b.reservationRemainingMinutes ?? 999999));
  }

  if (sortBy === "MOVE_IN_SOON") {
  return copy.sort((a, b) => (a.daysToMoveIn ?? 999999) - (b.daysToMoveIn ?? 999999));
  }

  if (sortBy === "AMOUNT_HIGH") return copy.sort((a, b) => b.totalPayable - a.totalPayable);
  if (sortBy === "AMOUNT_LOW") return copy.sort((a, b) => a.totalPayable - b.totalPayable);

  return copy.sort((a, b) => dateTime(b.createdAt) - dateTime(a.createdAt));
}

function normalize(value?: string | null) {
  return String(value || "")
  .trim()
  .toUpperCase()
  .replace(/\s+/g, "_")
  .replace(/-+/g, "_");
}

function amount(value: any) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function dateTime(value?: string | null) {
  if (!value) return 0;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function daysFromNow(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

function minutesFromNow(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / (1000 * 60));
}

function Metric({ title, value, icon, compact = false }: { title: string; value: ReactNode; icon: ReactNode; compact?: boolean }) {
  const isMoneyValue = typeof value === "string" && value.startsWith("TZS ");

  return (
  <div className="min-h-[128px] rounded-[22px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start justify-between gap-3 text-[#12d7e6]">
  <span className="max-w-[150px] text-xs font-black uppercase leading-5 text-[#9fb8c9]">{title}</span>
  <span className="shrink-0">{icon}</span>
  </div>
  <div className={`mt-5 font-black text-white ${isMoneyValue || compact ? "text-[22px] leading-8 md:text-2xl" : "text-3xl leading-9"}`}>
  {typeof value === "number" ? value.toLocaleString() : value}
  </div>
  </div>
  );
}

function ThemeRefreshButton({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  return (
  <button
  type="button"
  onClick={onClick}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3]" > <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
  Refresh
  </button>
  );
}

function SearchInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
  <div className="relative">
  <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#12d7e6]" />
  <input
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder="Search request, tenant, property, landlord, road..."
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </div>
  );
}

function Select({
  value,
  onChange,
  options,
  allLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  allLabel: string;
}) {
  return (
  <select
  value={value}
  onChange={(event) => onChange(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60" > {options.map((option) => (
  <option key={option} value={option}>
  {option === "ALL" || option === "LATEST" ? allLabel : option.replaceAll("_", " ")}
  </option>
  ))}
  </select>
  );
}

function ToastNotice({
  notice,
  onClose,
}: {
  notice: { type: "success" | "error"; text: string };
  onClose: () => void;
}) {
  return (
  <div
  className={`fixed right-6 top-24 z-[70] max-w-xl rounded-[20px] px-5 py-4 text-sm font-bold shadow-2xl ring-1 ${
  notice.type === "success"
  ? "bg-emerald-950/95 text-emerald-100 ring-emerald-500/30"
  : "bg-red-950/95 text-red-100 ring-red-500/30"
  }`} > <div className="flex items-start gap-3">
  <span className="mt-0.5">{notice.type === "success" ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}</span>
  <p>{notice.text}</p>
  <button type="button" onClick={onClose} className="ml-2 rounded-full p-1 hover:bg-white/10">
  <X size={14} />
  </button>
  </div>
  </div>
  );
}

function ClearanceBadge({ row }: { row: RentalRequestRow }) {
  const status = normalize(row.clearanceStatus || row.clearanceTenantScreening || "AUTO_CLEARED");
  const label = formatClearanceLabel(status);

  const className =
  status === "AUTO_CLEARED"
  ? "bg-emerald-500/10 text-emerald-300"
  : status === "CLEARED_WITH_NOTES"
  ? "bg-cyan-500/10 text-cyan-300"
  : status === "REQUIRES_REVIEW"
  ? "bg-orange-500/10 text-orange-300"
  : "bg-red-500/10 text-red-300";

  return (
  <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-black ${className}`}>
  <ShieldCheck size={14} />
  {label}
  </span>
  );
}

function canApproveByClearance(row: RentalRequestRow, role: string) {
  const status = normalize(row.clearanceStatus || "AUTO_CLEARED");

  if (["AUTO_CLEARED", "CLEARED_WITH_NOTES"].includes(status)) return true;
  if (status === "BLOCKED_HOLD") return false;

  // Requires review can only proceed through officer/admin exception handling, not normal landlord approval.
  return status === "REQUIRES_REVIEW" && (role.includes("OFFICER") || role.includes("ADMIN") || role === "SUPER_ADMIN");
}

function formatClearanceLabel(value?: string | null) {
  return normalize(value || "AUTO_CLEARED").replaceAll("_", " ");
}

function parseClearanceSummary(value: any) {
  if (!value) return null;
  if (typeof value === "object") return value;
  try {
  return JSON.parse(value);
  } catch {
  return null;
  }
}


function PaymentStageBadge({ row }: { row: RentalRequestRow }) {
  const payment = normalize(row.paymentStatus);
  const label =
  requestState(row) === "ACTIVE"
  ? "PAID / OCCUPIED"
  : isPaidStatus(payment)
  ? "PAID"
  : payment === "PENDING" && isRequestApproved(row)
  ? "PENDING"
  : payment === "NOT_GENERATED"
  ? "NOT GENERATED"
  : payment.replaceAll("_", " ") || "NOT GENERATED";

  const className =
  label.includes("PAID")
  ? "text-emerald-300"
  : label === "PENDING"
  ? "text-orange-300"
  : label === "NOT GENERATED"
  ? "text-[#9ca3af]"
  : "text-red-300";

  return <div className={`mt-1 text-xs font-bold ${className}`}>Payment: {label}</div>;
}

function ReservationBadge({ row }: { row: RentalRequestRow }) {
  const state = requestState(row);

  if (state === "RESERVED") {
  const mins = row.reservationRemainingMinutes;
  return (
  <span className="rounded-full bg-orange-500/10 px-3 py-1 text-xs font-black text-orange-300">
  {mins === null ? "Reserved" : `${Math.max(0, mins)} min left`}
  </span>
  );
  }

  if (state === "EXPIRED") {
  return <span className="rounded-full bg-red-500/10 px-3 py-1 text-xs font-black text-red-300">Expired</span>;
  }

  if (state === "ACTIVE") {
  return <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-black text-emerald-300">Converted</span>;
  }

  return <span className="rounded-full bg-slate-500/10 px-3 py-1 text-xs font-black text-slate-300">Not reserved</span>;
}

function ActionButton({
  children,
  loading,
  onClick,
}: {
  children: ReactNode;
  loading: boolean;
  onClick: () => void;
}) {
  return (
  <button
  type="button"
  disabled={loading}
  onClick={onClick}
  className="rounded-[14px] bg-[#0d919c] px-4 py-3 text-xs font-black text-white transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:opacity-50" > {loading ? "..." : children}
  </button>
  );
}

function BottomPager({ meta, loading, setPage }: { meta: Meta; loading: boolean; setPage: (page: number) => void }) {
  return (
  <div className="flex flex-col gap-3 border-t border-white/[0.05] px-4 py-4 md:flex-row md:items-center md:justify-between">
  <div className="text-sm text-[#9ca3af]">
  Showing page <span className="font-black text-white">{meta.page}</span> of{" "}
  <span className="font-black text-white">{meta.totalPages}</span> - {" "}
  <span className="font-black text-white">{meta.total.toLocaleString()}</span> entries
  </div>
  <PaginationControls meta={meta} loading={loading} setPage={setPage} />
  </div>
  );
}

function PaginationControls({ meta, loading, setPage }: { meta: Meta; loading: boolean; setPage: (page: number) => void }) {
  return (
  <div className="flex items-center gap-2">
  <PagerButton disabled={loading || !meta.hasPreviousPage} onClick={() => setPage(1)}>
  <ChevronsLeft size={16} />
  </PagerButton>
  <PagerButton disabled={loading || !meta.hasPreviousPage} onClick={() => setPage(Math.max(1, meta.page - 1))}>
  <ChevronLeft size={16} />
  </PagerButton>
  <span className="rounded-xl bg-[#0d919c] px-4 py-2 text-sm font-black text-white">{meta.page}</span>
  <PagerButton disabled={loading || !meta.hasNextPage} onClick={() => setPage(Math.min(meta.totalPages, meta.page + 1))}>
  <ChevronRight size={16} />
  </PagerButton>
  <PagerButton disabled={loading || !meta.hasNextPage} onClick={() => setPage(meta.totalPages)}>
  <ChevronsRight size={16} />
  </PagerButton>
  </div>
  );
}

function PagerButton({ children, disabled, onClick }: { children: ReactNode; disabled: boolean; onClick: () => void }) {
  return (
  <button
  type="button"
  disabled={disabled}
  onClick={onClick}
  className="rounded-xl bg-[var(--tp-control-surface)] p-2 text-white transition hover:bg-[var(--tp-control-hover)] disabled:cursor-not-allowed disabled:opacity-40" > {children}
  </button>
  );
}

function RequestActionModal({
  row,
  action,
  draft,
  setDraft,
  loading,
  onClose,
  onSubmit,
}: {
  row: RentalRequestRow;
  action: RequestAction;
  draft: ActionDraft;
  setDraft: (draft: ActionDraft) => void;
  loading: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const title =
  action === "approve"
  ? "Approve Rental Request"
  : action === "reject"
  ? "Reject Rental Request"
  : action === "reserve"
  ? "Reserve Unit"
  : action === "payment"
  ? "Initiate Mobile Money Payment"
  : action === "activate"
  ? "Activate Occupancy"
  : "Expire Request / Reservation";

  const selectedCycle = getPaymentCycleMonths(draft.paymentCycleMonths || row.paymentCycleMonths);
  const livePreview = paymentPreview(row.monthlyRent, selectedCycle);

  return (
  <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[92vh] w-full max-w-4xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">{title}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  {row.code} - {row.propertyName} - Unit {row.unitNumber} - {row.tenantName}
  </p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-4">
  <MiniInfo label="Current State" value={<StatusBadge status={requestState(row)} />} />
  <MiniInfo label="Selected Cycle" value={`${selectedCycle} months`} />
  <MiniInfo label={`${selectedCycle}M Rent Total`} value={money(livePreview.rentTotal)} />
  <MiniInfo label="Total Payable" value={money(livePreview.totalPayable)} />
  </div>

  <div className="mt-4 grid gap-4 md:grid-cols-3">
  <MiniInfo label="WHT 10% of Rent Total" value={money(livePreview.whtAmount)} />
  <MiniInfo label="Levy 40% First Month" value={money(livePreview.levyAmount)} />
  <MiniInfo label="Monthly Rent" value={money(livePreview.monthlyRent)} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Request Context</h4>
  <p className="mt-2 text-sm leading-6 text-[#cbd5e1]">
  Tenant {row.tenantName} requested {row.propertyName}, Unit {row.unitNumber}. Location: {row.council || "-"} / {row.ward || "-"} / {row.localArea || "-"} / {row.road || "-"}.
  </p>
  <div className="mt-4 rounded-[18px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
  <div>
  <div className="text-xs font-black uppercase text-[#9fb8c9]">Automated Clearance</div>
  <p className="mt-1 text-sm font-bold text-[#cbd5e1]">{row.clearanceRecommendation || "Eligible for onboarding."}</p>
  </div>
  <ClearanceBadge row={row} />
  </div>
  </div>
  <p className="mt-3 text-sm text-[#9ca3af]">
  Payment rule: Rent total is monthly rent × selected cycle. WHT is 10% of that rent total. Levy is 40% of first month rent for new tenant. Tenant payment is now initiated through mobile money simulation and finalized only after callback confirmation.
  </p>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2">
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Officer / Actor</span>
  <input
  value={draft.officer}
  onChange={(event) => setDraft({ ...draft, officer: event.target.value })}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60"
  />
  </label>

  {["approve", "payment"].includes(action) && (
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Payment Cycle</span>
  <Select
  value={draft.paymentCycleMonths}
  onChange={(value) => setDraft({ ...draft, paymentCycleMonths: value })}
  options={["3", "6", "9", "12"]}
  allLabel="Select cycle"
  />
  </label>
  )}

  {action === "reserve" && (
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Reservation Window Hours</span>
  <input
  type="number"
  min="1"
  value={draft.reservationHours}
  onChange={(event) => setDraft({ ...draft, reservationHours: event.target.value })}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60"
  />
  </label>
  )}
  </div>

  <label className="mt-5 grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">
  {action === "reject" || action === "expire" ? "Reason / Explanation" : "Action Notes"}
  </span>
  <textarea
  value={draft.reason}
  onChange={(event) => setDraft({ ...draft, reason: event.target.value })}
  rows={5}
  placeholder="Write review notes, approval reason, mobile money initiation note or rejection explanation..."
  className="rounded-[18px] border border-white/[0.08] bg-[var(--tp-card-row)] p-4 text-sm leading-6 text-white outline-none placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </label>

  <div className="mt-5 rounded-[20px] bg-[var(--tp-card-row)] p-4 text-sm leading-6 text-[#9ca3af] ring-1 ring-white/[0.05]">
  <span className="font-black text-white">System effect: </span>
  {action === "approve" && "Request will move to approved/payment-pending stage."}
  {action === "reject" && "Request will be rejected and unit remains/reverts to availability."}
  {action === "reserve" && "Unit will be reserved for the selected payment window."}
  {action === "payment" && "System will send a mobile money/USSD push simulation to the tenant MSISDN. Occupancy activates only after callback confirmation."}
  {action === "activate" && "Fallback activation only. Use it when payment is already PAID but occupancy is not yet visible."}
  {action === "expire" && "Reservation/request will expire and unit should return to available stock."}
  </div>

  <div className="mt-6 flex flex-col gap-3 md:flex-row md:justify-end">
  <button
  type="button"
  onClick={onClose}
  className="rounded-[16px] bg-[var(--tp-control-surface)] px-5 py-3 font-black text-white transition hover:bg-[var(--tp-control-hover)]" > Cancel
  </button>
  <button
  type="button"
  disabled={loading}
  onClick={onSubmit}
  className="rounded-[16px] bg-[#0d919c] px-5 py-3 font-black text-white transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:opacity-50" > {loading ? "Processing..." : `Confirm ${title}`}
  </button>
  </div>
  </div>
  </div>
  );
}

function RequestDetailsModal({ row, onClose }: { row: RentalRequestRow; onClose: () => void }) {
  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[90vh] w-full max-w-5xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">{row.propertyName}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  {row.code} - Unit {row.unitNumber} - Tenant {row.tenantName}
  </p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="State" value={<StatusBadge status={requestState(row)} />} />
  <MiniInfo label="Approval" value={row.approvalStatus} />
  <MiniInfo label="Payment" value={row.paymentStatus} />
  <MiniInfo label="Reservation" value={row.reservationStatus} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
  <div>
  <h4 className="font-black text-white">Automated Tenant Clearance Summary</h4>
  <p className="mt-1 text-sm text-[#9ca3af]">Privacy-safe landlord summary. Raw tenant history remains protected.</p>
  </div>
  <ClearanceBadge row={row} />
  </div>
  <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Registry Status" value={row.clearanceRegistryStatus || "-"} />
  <MiniInfo label="Occupancy History" value={row.clearanceOccupancyHistory || "-"} />
  <MiniInfo label="Open Issues" value={row.clearanceOpenIssues || "None"} />
  <MiniInfo label="Checked At" value={formatDate(row.clearanceCheckedAt)} />
  </div>
  <p className="mt-4 rounded-[16px] bg-[var(--tp-card-row)] p-4 text-sm font-bold leading-6 text-[#cbd5e1]">
  Recommendation: {row.clearanceRecommendation || "Eligible for onboarding."}
  </p>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-5">
  <MiniInfo label="Monthly Rent" value={money(row.monthlyRent)} />
  <MiniInfo label="Rent Total" value={money(row.rentTotal)} />
  <MiniInfo label="WHT 10% of Rent Total" value={money(row.whtAmount)} />
  <MiniInfo label="Levy 40% First Month" value={money(row.levyAmount)} />
  <MiniInfo label="Total Payable" value={money(row.totalPayable)} />
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Tenant" value={row.tenantName} />
  <MiniInfo label="Landlord" value={row.landlordName || "-"} />
  <MiniInfo label="Requested Move In" value={formatDate(row.requestedMoveInDate)} />
  <MiniInfo label="Reservation Expires" value={formatDate(row.reservationExpiresAt)} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Location</h4>
  <p className="mt-2 text-sm text-[#9ca3af]">
  {row.region || "-"} / {row.council || "-"} / {row.ward || "-"} / {row.localArea || "-"} / {row.road || "-"}
  </p>
  </div>
  </div>
  </div>
  );
}

function MiniInfo({ label, value }: { label: string; value: ReactNode }) {
  return (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4">
  <div className="text-xs font-black uppercase text-[#9fb8c9]">{label}</div>
  <div className="mt-2 text-lg font-black text-white">{value}</div>
  </div>
  );
}
