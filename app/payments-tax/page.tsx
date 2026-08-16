"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  RefreshCw,
  Search,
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

type PaymentRow = {
  id: string;
  reference: string;
  transactionRef?: string | null;

  tenantName: string;
  tenantPhone?: string | null;

  propertyName: string;
  unitNumber: string;
  landlordName?: string | null;

  monthlyRent: number;
  paymentCycleMonths: number;
  rentTotal: number;
  whtAmount: number;
  levyAmount: number;
  totalPayable: number;
  publicCollection: number;

  paidUntil?: string | null;
  occupancyEndDate?: string | null;
  paidAt?: string | null;
  createdAt?: string | null;

  status: string;
  provider?: string | null;
  gatewayStatus?: string | null;
  gatewayReference?: string | null;
  gatewayExpiresAt?: string | null;
  gatewayMsisdn?: string | null;
  isNewTenantCharge: boolean;
  reconciliationStatus: string;
  rentalRequestId?: string | null;
  occupancyId?: string | null;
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

const statusOptions = ["ALL", "PENDING", "PAID", "FAILED", "CANCELLED"];
const cycleOptions = ["ALL", "3", "6", "9", "12"];
const sortOptions = ["LATEST", "PAID_FIRST", "FAILED_FIRST", "AMOUNT_HIGH", "AMOUNT_LOW", "COVERAGE_ENDING"];

type MobileMoneySession = {
  message?: string;
  gatewayStatus?: string;
  paymentStatus?: string;
  paymentId: string;
  rentalRequestId?: string | null;
  referenceNumber?: string | null;
  controlNumber?: string | null;
  providerReference?: string | null;
  amount?: number;
  currency?: string;
  msisdn?: string | null;
  expiresAt?: string | null;
  confirmedAt?: string | null;
};

export default function PaymentsTaxPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [meta, setMeta] = useState<Meta>(emptyMeta);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [cycle, setCycle] = useState("ALL");
  const [sortBy, setSortBy] = useState("LATEST");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<PaymentRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [mobileSession, setMobileSession] = useState<MobileMoneySession | null>(null);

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
  if (!user) return;
  load();
  }, [user]);

  useEffect(() => {
  setPage(1);
  }, [search, status, cycle, sortBy]);

  const filtered = useMemo(() => {
  const q = search.trim().toLowerCase();

  const result = rows.filter((row) => {
  const matchesSearch =
  !q ||
  [
  row.reference,
  row.transactionRef || "",
  row.tenantName,
  row.tenantPhone || "",
  row.propertyName,
  row.unitNumber,
  row.landlordName || "",
  row.provider || "",
  ]
  .join(" ")
  .toLowerCase()
  .includes(q);

  const matchesStatus = status === "ALL" || normalize(row.status) === status;
  const matchesCycle = cycle === "ALL" || row.paymentCycleMonths === Number(cycle);

  return matchesSearch && matchesStatus && matchesCycle;
  });

  return sortPayments(result, sortBy);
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
  const totalPayments = rows.length;
  const pending = rows.filter((row) => normalize(row.status) === "PENDING").length;
  const paid = rows.filter((row) => normalize(row.status) === "PAID").length;
  const failed = rows.filter((row) => normalize(row.status) === "FAILED").length;

  const grossRent = rows.reduce((sum, row) => sum + row.rentTotal, 0);
  const wht = rows.reduce((sum, row) => sum + row.whtAmount, 0);
  const levy = rows.reduce((sum, row) => sum + row.levyAmount, 0);
  const publicCollection = wht + levy;
  const totalPayable = rows.reduce((sum, row) => sum + row.totalPayable, 0);

  return {
  totalPayments,
  pending,
  paid,
  failed,
  grossRent,
  wht,
  levy,
  publicCollection,
  totalPayable,
  };
  }, [rows]);

  function exportPaymentsCsv() {
  const exportRows = filtered.length ? filtered : rows;

  if (!exportRows.length) {
  setNotice({
  type: "error",
  text: "No payment records available to export.",
  });
  return;
  }

  const summaryRows: Array<Array<string | number | boolean | null | undefined>> = [
  ["TPOMS Payments, WHT & Levy Export"],
  ["Generated At", new Date().toLocaleString()],
  ["Role", normalizeRole(user?.role)],
  [],
  ["Summary Metric", "Value"],
  ["Total Payments", stats.totalPayments],
  ["Pending", stats.pending],
  ["Paid", stats.paid],
  ["Failed", stats.failed],
  ["Gross Rent", stats.grossRent],
  ["WHT 10%", stats.wht],
  ["Levy 40%", stats.levy],
  ["Public Collection", stats.publicCollection],
  ["Total Payable", stats.totalPayable],
  [],
  ["Payment Records"],
  ];

  const columns = [
  "Payment ID",
  "Reference",
  "Transaction Ref",
  "Tenant",
  "Tenant Phone",
  "Property",
  "Unit",
  "Landlord",
  "Monthly Rent",
  "Cycle Months",
  "Rent Total",
  "WHT 10%",
  "Levy 40%",
  "Public Collection",
  "Total Payable",
  "Paid Until",
  "Occupancy End Date",
  "Paid At",
  "Created At",
  "Status",
  "Provider",
  "New Tenant Charge",
  "Reconciliation Status",
  "Rental Request ID",
  "Occupancy ID",
  ];

  const csvRows = exportRows.map((row) => [
  row.id,
  row.reference,
  row.transactionRef || "",
  row.tenantName,
  row.tenantPhone || "",
  row.propertyName,
  row.unitNumber,
  row.landlordName || "",
  row.monthlyRent,
  row.paymentCycleMonths,
  row.rentTotal,
  row.whtAmount,
  row.levyAmount,
  row.publicCollection,
  row.totalPayable,
  csvDate(row.paidUntil),
  csvDate(row.occupancyEndDate),
  csvDate(row.paidAt),
  csvDate(row.createdAt),
  row.status,
  row.provider || "",
  row.isNewTenantCharge ? "YES" : "NO",
  row.reconciliationStatus,
  row.rentalRequestId || "",
  row.occupancyId || "",
  ]);

  downloadCsv(
  `tpoms-payments-tax-${normalizeRole(user?.role).toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`,
  [...summaryRows, columns, ...csvRows],
  );

  setNotice({
  type: "success",
  text: `Exported ${exportRows.length.toLocaleString()} payment record${exportRows.length === 1 ? "" : "s"} successfully.`,
  });
  }

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const payload = await loadPaymentPayload();
  setRows(normalizePayments(payload, user));
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load payments and tax records.",
  });
  setRows([]);
  setMeta(emptyMeta);
  } finally {
  setLoading(false);
  }
  }

  async function loadPaymentPayload() {
  const role = normalizeRole(user?.role);

  const endpoints =
  role === "TENANT"
  ? ["/payments-tax/my", "/payments/my", "/payment-transactions/my", "/payments-tax"]
  : role === "LANDLORD"
  ? ["/payments-tax/landlord", "/payments?scope=landlord", "/payment-transactions?scope=landlord", "/payments-tax"]
  : ["/payments-tax/intelligence", "/payments-tax", "/payment-transactions", "/payments"];

  let lastError: unknown = null;

  for (const endpoint of endpoints) {
  try {
  const payload = await apiFetch<any>(endpoint);
  if (payload) return payload;
  } catch (error) {
  lastError = error;
  }
  }

  throw lastError instanceof Error ? lastError : new Error("Unable to load payment records.");
  }

  async function paymentAction(row: PaymentRow, action: "confirm" | "retry" | "reconcile") {
  setActionLoadingId(row.id);
  setNotice(null);

  try {
  if (action === "confirm" && canTenantPay) {
  const response = await apiFetch<MobileMoneySession>("/payments-tax/mobile-money/initiate", {
  method: "POST",
  body: JSON.stringify({
  paymentId: row.id,
  msisdn: row.tenantPhone,
  provider: "TPOMS_MOBILE_MONEY_SIMULATOR",
  }),
  });

  setMobileSession({
  ...response,
  paymentId: response.paymentId || row.id,
  referenceNumber: response.referenceNumber || row.reference,
  amount: response.amount || row.totalPayable,
  currency: response.currency || "TZS",
  msisdn: response.msisdn || row.tenantPhone || "Tenant MSISDN",
  });
  setNotice({
  type: "success",
  text: `USSD push simulation sent to ${response.msisdn || row.tenantPhone || "tenant phone"}. Waiting for callback/confirmation.`,
  });
  await load();
  return;
  }

  const paymentReference = `TPOMS-PAY-${Date.now()}`;

  const endpoints: Array<{ path: string; options: RequestInit }> =
  action === "confirm"
  ? [
  // Admin/back-office fallback: PATCH /payments-tax/:id/paid activates occupancy.
  {
  path: `/payments-tax/${row.id}/paid`,
  options: { method: "PATCH", body: JSON.stringify({ referenceNumber: paymentReference }) },
  },
  { path: `/payments-tax/${row.id}/confirm`, options: { method: "POST" } },
  { path: `/payment-transactions/${row.id}/confirm`, options: { method: "POST" } },
  ]
  : action === "retry"
  ? [
  { path: `/payments-tax/mobile-money/initiate`, options: { method: "POST", body: JSON.stringify({ paymentId: row.id, msisdn: row.tenantPhone }) } },
  { path: `/payments-tax/${row.id}/retry`, options: { method: "POST" } },
  { path: `/payment-transactions/${row.id}/retry`, options: { method: "POST" } },
  ]
  : [
  { path: `/payments-tax/mobile-money/status/${row.id}`, options: { method: "GET" } },
  { path: `/payments-tax/${row.id}/reconcile`, options: { method: "POST" } },
  { path: `/payment-transactions/${row.id}/reconcile`, options: { method: "POST" } },
  ];

  let lastError: unknown = null;

  for (const endpoint of endpoints) {
  try {
  const response = await apiFetch<any>(endpoint.path, endpoint.options);
  if (endpoint.path.includes("mobile-money")) {
  setMobileSession({
  ...response,
  paymentId: response.paymentId || row.id,
  referenceNumber: response.referenceNumber || row.reference,
  amount: response.amount || row.totalPayable,
  currency: response.currency || "TZS",
  msisdn: response.msisdn || row.tenantPhone || "Tenant MSISDN",
  });
  }
  setNotice({
  type: "success",
  text:
  action === "confirm"
  ? "Payment confirmed. Occupancy has been activated and the unit status should now be occupied."
  : action === "retry"
  ? "Mobile money retry / push simulation triggered."
  : "Payment status reconciled successfully.",
  });
  await load();
  return;
  } catch (error) {
  lastError = error;
  }
  }

  throw lastError;
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : `Failed to ${action} payment.`,
  });
  } finally {
  setActionLoadingId(null);
  }
  }

  function openMobileMoneyCallbackSimulator(row: PaymentRow) {
  setMobileSession(buildMobileMoneySessionFromRow(row));
  setNotice({
  type: "success",
  text: "Mobile money push is already sent. Use the simulator callback to approve, fail, or timeout this payment.",
  });
  }

  async function simulateMobileMoneyCallback(session: MobileMoneySession, status: "APPROVED" | "FAILED" | "EXPIRED") {
  setActionLoadingId(session.paymentId || session.referenceNumber || "mobile-money");
  setNotice(null);

  try {
  const response = await apiFetch<MobileMoneySession>("/payments-tax/mobile-money/mock-callback", {
  method: "POST",
  body: JSON.stringify({
  paymentId: session.paymentId,
  referenceNumber: session.referenceNumber,
  providerReference: session.providerReference,
  status,
  reason: status === "APPROVED" ? "Tenant approved mobile money prompt" : `Tenant payment ${status.toLowerCase()}`,
  }),
  });

  setMobileSession({ ...session, ...response });
  setNotice({
  type: status === "APPROVED" ? "success" : "error",
  text:
  status === "APPROVED"
  ? "Mock callback approved the payment. Payment/tax finalization and occupancy activation have run."
  : `Mock callback marked the payment as ${status.toLowerCase()}.`,
  });
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to simulate mobile money callback.",
  });
  } finally {
  setActionLoadingId(null);
  }
  }


  const role = normalizeRole(user?.role);
  const canAdminAction = role.includes("ADMIN") || role.includes("OFFICER") || role === "SUPER_ADMIN";
  const canTenantPay = role === "TENANT";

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
  activePath="/payments-tax"
  title="Payments, WHT & Levy Intelligence"
  subtitle="Payment intelligence with 3/6/9/12 cycles, 10% withholding tax and 40% first-month levy."
  actions={<PaymentsTaxActions onExport={exportPaymentsCsv} exportDisabled={!filtered.length} onRefresh={load} loading={loading} />} > <div className="space-y-6">
  {notice && <Notice notice={notice} />}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
  <Metric
  title="Total Payments"
  value={stats.totalPayments}
  subtitle="All generated payment obligations"
  tone="cyan"
  icon={<WalletCards size={20} />}
  />
  <Metric
  title="Payment Status"
  value={`${stats.paid.toLocaleString()} paid`}
  subtitle={`${stats.pending.toLocaleString()} pending - ${stats.failed.toLocaleString()} failed`}
  tone="emerald"
  icon={<CheckCircle2 size={20} />}
  />
  <Metric
  title="Gross Rent"
  value={money(stats.grossRent)}
  subtitle="Full rent value captured in the payment registry"
  tone="cyan"
  icon={<WalletCards size={20} />}
  />
  <Metric
  title="Public Collection"
  value={money(stats.publicCollection)}
  subtitle={`${money(stats.wht)} WHT + ${money(stats.levy)} levy`}
  tone="violet"
  icon={<FileCheck2 size={20} />}
  />

  <Metric
  title="WHT 10%"
  value={money(stats.wht)}
  subtitle="10% of total rent paid"
  tone="orange"
  icon={<WalletCards size={20} />}
  />
  <Metric
  title="Levy 40%"
  value={money(stats.levy)}
  subtitle="40% of first-month rent only"
  tone="emerald"
  icon={<WalletCards size={20} />}
  />
  <Metric
  title="Total Payable"
  value={money(stats.totalPayable)}
  subtitle="Rent + WHT + first-month levy"
  tone="cyan"
  icon={<WalletCards size={20} />}
  />
  <Metric
  title="Exception Queue"
  value={(stats.pending + stats.failed).toLocaleString()}
  subtitle="Pending and failed payments needing follow-up"
  tone="red"
  icon={<AlertTriangle size={20} />}
  />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">Payments, WHT & Levy Registry</h2>
  <p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
  Tenant payment now uses mobile money/USSD push simulation. Payment is finalized only after callback/response confirmation. WHT is 10% of total rent paid, while Levy is 40% of first month rent only for new tenant/new occupancy.
  </p>
  </div>

  <div className="grid w-full grid-cols-1 gap-3 md:grid-cols-2 xl:max-w-[920px] xl:grid-cols-4">
  <div className="xl:col-span-2">
  <SearchInput value={search} onChange={setSearch} />
  </div>
  <Select value={status} onChange={setStatus} options={statusOptions} allLabel="All status" />
  <Select value={cycle} onChange={setCycle} options={cycleOptions} allLabel="All cycles" />
  </div>
  </div>

  <div className="mt-3 grid gap-3 md:grid-cols-[1fr_220px_180px]">
  <div className="rounded-[18px] bg-[var(--tp-card-row)] px-4 py-3 text-sm text-[#9ca3af]">
  Role scope: <span className="font-black text-[#12d7e6]">{role}</span> - Total payable = Rent + WHT + Levy.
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
  Revenue Trail & Occupancy Activation
  </h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  Tracks mobile money initiation, callback status, tax obligations, levy collection and paid-until coverage.
  </p>
  </div>
  <PaginationControls meta={meta} loading={loading} setPage={setPage} />
  </div>

  <div className="mt-4 overflow-x-auto rounded-[20px] ring-1 ring-white/[0.05]">
  <table className="w-full min-w-[1500px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-xs uppercase text-[#9fb8c9]">
  <tr>
  <th className="px-5 py-4">Reference</th>
  <th className="px-5 py-4">Tenant</th>
  <th className="px-5 py-4">Property / Unit</th>
  <th className="px-5 py-4">Cycle</th>
  <th className="px-5 py-4">Monthly Rent</th>
  <th className="px-5 py-4">Rent Total</th>
  <th className="px-5 py-4">WHT 10%</th>
  <th className="px-5 py-4">Levy 40%</th>
  <th className="px-5 py-4">Total Payable</th>
  <th className="px-5 py-4">Paid Until</th>
  <th className="px-5 py-4">Status</th>
  <th className="px-5 py-4">Reconcile</th>
  <th className="px-5 py-4 text-right">Actions</th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] bg-[var(--tp-card-row)] text-[#d7dddb]">
  {pageRows.map((row) => (
  <tr key={row.id} className="hover:bg-white/[0.025]">
  <td className="px-5 py-4">
  <div className="font-black text-white">{shortRef(row.reference)}</div>
  <div className="text-xs text-[#9ca3af]">{row.provider || "-"}</div>
  </td>
  <td className="px-5 py-4">
  <div className="font-bold text-white">{row.tenantName}</div>
  <div className="text-xs text-[#9ca3af]">{row.tenantPhone || "-"}</div>
  </td>
  <td className="px-5 py-4">
  <div className="font-black text-white">{row.propertyName}</div>
  <div className="text-xs text-[#9ca3af]">Unit {row.unitNumber}</div>
  <div className="mt-1 text-xs text-[#9ca3af]">Landlord: {row.landlordName || "-"}</div>
  </td>
  <td className="px-5 py-4">{row.paymentCycleMonths} months</td>
  <td className="px-5 py-4 font-black text-white">{money(row.monthlyRent)}</td>
  <td className="px-5 py-4 font-black text-white">{money(row.rentTotal)}</td>
  <td className="px-5 py-4 text-orange-300">{money(row.whtAmount)}</td>
  <td className="px-5 py-4 text-cyan-300">
  {money(row.levyAmount)}
  {!row.isNewTenantCharge && <div className="text-xs text-[#9ca3af]">No renewal levy</div>}
  </td>
  <td className="px-5 py-4 font-black text-white">{money(row.totalPayable)}</td>
  <td className="px-5 py-4">{formatDate(row.paidUntil || row.occupancyEndDate)}</td>
  <td className="px-5 py-4">
  <StatusBadge status={row.status} />
  {row.gatewayStatus && normalize(row.status) !== "PAID" && (
  <div className="mt-2 text-xs font-bold text-[#12d7e6]">{row.gatewayStatus.replaceAll("_", " ")}</div>
  )}
  </td>
  <td className="px-5 py-4">
  <span
  className={`rounded-full px-3 py-1 text-xs font-black ${
  row.reconciliationStatus === "MATCHED"
  ? "bg-emerald-500/10 text-emerald-300"
  : row.reconciliationStatus === "MISMATCH"
  ? "bg-red-500/10 text-red-300"
  : "bg-orange-500/10 text-orange-300"
  }`} > {row.reconciliationStatus}
  </span>
  </td>
  <td className="px-5 py-4">
  <div className="flex justify-end gap-2">
  <button
  type="button"
  onClick={() => setSelected(row)}
  className="inline-flex items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-4 py-3 text-xs font-black text-white transition hover:bg-[var(--tp-control-hover)]" > <Eye size={15} />
  Details
  </button>

  {(canAdminAction || canTenantPay) && normalize(row.status) === "PENDING" && (
  isAwaitingMobileMoneyCallback(row) && canTenantPay ? (
  <ActionButton
  loading={actionLoadingId === row.id}
  onClick={() => openMobileMoneyCallbackSimulator(row)} > Simulate Callback
  </ActionButton>
  ) : (
  <ActionButton
  loading={actionLoadingId === row.id}
  onClick={() => paymentAction(row, "confirm")} > {canTenantPay ? "Mobile Money Pay" : "Confirm"}
  </ActionButton>
  )
  )}

  {canAdminAction && normalize(row.status) === "FAILED" && (
  <ActionButton
  loading={actionLoadingId === row.id}
  onClick={() => paymentAction(row, "retry")} > Retry
  </ActionButton>
  )}

  {canAdminAction && (
  <ActionButton
  loading={actionLoadingId === row.id}
  onClick={() => paymentAction(row, "reconcile")} > Reconcile
  </ActionButton>
  )}
  </div>
  </td>
  </tr>
  ))}

  {!pageRows.length && (
  <tr>
  <td colSpan={13} className="px-5 py-12 text-center text-[#9ca3af]">
  No payment records found.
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
  <h2 className="text-lg font-black text-white">Payment & Tax Production Logic</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  This module controls the payment confirmation gate before an occupancy becomes active.
  </p>

  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {[
  "1. Rental request approval generates payment obligation.",
  "2. Rent total is monthly rent multiplied by selected 3/6/9/12 cycle.",
  "3. WHT is 10% of total rent paid.",
  "4. Levy is 40% of first month rent only for new tenant/new occupancy.",
  "5. Total payable equals rent total plus WHT plus levy.",
  "6. Mobile money callback confirms payment and activates occupancy.",
  "7. Paid-until date follows move-in date plus payment cycle.",
  "8. Reconciliation verifies provider callback amount against system expected amount.",
  ].map((item) => (
  <div key={item} className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm font-black text-white">
  {item}
  </div>
  ))}
  </div>
  </section>
  </div>

  {selected && <DetailsModal row={selected} onClose={() => setSelected(null)} />}
  {mobileSession && (
  <MobileMoneyModal
  session={mobileSession}
  loading={Boolean(actionLoadingId)}
  onClose={() => setMobileSession(null)}
  onSimulate={simulateMobileMoneyCallback}
  />
  )}
  </TpomsAppShell>
  );
}


function resolveLevyAmount(item: any) {
  const raw = item?.rawResponse || item?.metadata || {};

  return amount(
  item?.levyAmount ??
  item?.levy40 ??
  item?.firstMonthLevyAmount ??
  item?.serviceFee ??
  raw?.firstMonthLevyAmount ??
  raw?.levy40 ??
  raw?.levyAmount ??
  raw?.serviceFee ??
  item?.councilLevy ??
  0,
  );
}

function normalizePayments(payload: any, user: AuthUser | null): PaymentRow[] {
  const source = payload?.items || payload?.data || payload?.payments || payload?.transactions || payload;
  if (!Array.isArray(source)) return [];

  const role = normalizeRole(user?.role);

  // Backend already scopes /payments-tax for TENANT users.
  // Do not compare AuthUser.id with Tenant.id here because they are different records in TPOMS.
  return source
  .map((item: any): PaymentRow => {
  const request = item.rentalRequest || item.request || {};
  const occupancy = item.occupancy || item.occupancyRecord || request.occupancy || {};
  const property = item.property || request.property || request.listing?.property || occupancy.property || {};
  const unit = item.unit || item.propertyUnit || request.unit || request.listing?.unit || occupancy.unit || {};
  const tenant = item.tenant || request.tenant || occupancy.tenant || {};
  const landlord = property.landlord || request.landlord || {};

  const monthlyRent = amount(
  item.monthlyRent ||
  request.monthlyRent ||
  unit.monthlyRent ||
  request.rentAmount ||
  item.rawResponse?.monthlyRent,
  );

  const cycle = Number(item.paymentCycleMonths || request.paymentCycleMonths || item.cycleMonths || 3);
  const derivedRentTotal = monthlyRent * cycle;

  const rentTotal = amount(
  item.rentTotal ||
  item.rentAmount ||
  request.rentTotal ||
  item.rawResponse?.rentTotal ||
  derivedRentTotal,
  );

  const raw = item.rawResponse || item.metadata || {};
  const mobileMoney = raw.mobileMoney || item.mobileMoney || {};

  const isNewTenantCharge = Boolean(
  item.isNewTenantCharge ??
  item.isFirstPayment ??
  request.isNewTenantCharge ??
  request.isFirstPayment ??
  raw.isNewTenantCharge ??
  raw.isFirstPayment ??
  !request.previousOccupancyId,
  );

  const whtAmount = amount(
  item.whtAmount ||
  item.governmentLevy ||
  request.whtAmount ||
  raw.whtAmount ||
  Math.round(rentTotal * 0.1),
  );

  const storedTotalPayable = amount(
  item.totalPayable ||
  item.amount ||
  request.totalPayable ||
  raw.totalPayable,
  );

  const storedLevyAmount = amount(
  item.levyAmount ||
  item.levy40 ||
  item.firstMonthLevyAmount ||
  item.serviceFee ||
  request.levyAmount ||
  request.levy40 ||
  raw.firstMonthLevyAmount ||
  raw.firstMonthLevy ||
  raw.levy40 ||
  raw.levyAmount ||
  raw.serviceFee ||
  item.councilLevy,
  );

  // Same logic as /rental-requests:
  // If Total Payable is already correct, derive Levy from:
  // Total Payable - Rent Total - WHT.
  // This protects older records where serviceFee/councilLevy was saved as 0.
  const derivedLevyFromTotal = Math.max(0, storedTotalPayable - rentTotal - whtAmount);

  const levyAmount = amount(
  storedLevyAmount ||
  derivedLevyFromTotal ||
  (isNewTenantCharge ? Math.round(monthlyRent * 0.4) : 0),
  );

  const totalPayable = amount(
  storedTotalPayable ||
  rentTotal + whtAmount + levyAmount,
  );

  const paidUntil =
  item.paidUntil ||
  occupancy.endDate ||
  request.occupancyEndDate ||
  calculatePaidUntil(
  item.paidAt || occupancy.startDate || request.desiredMoveInDate || request.moveInDate || item.createdAt,
  cycle,
  );

  const reconciliationStatus = reconcilePayment({
  totalPayable,
  expected: rentTotal + whtAmount + levyAmount,
  status: item.status,
  });

  return {
  id: item.id,
  reference: item.reference || item.transactionRef || item.id,
  transactionRef: item.transactionRef,
  tenantName: tenant.fullName || item.tenantName || request.tenantName || "Unknown Tenant",
  tenantPhone: tenant.phone || item.tenantPhone,
  propertyName: property.propertyName || property.name || item.propertyName || request.propertyName || "-",
  unitNumber: unit.unitNumber || item.unitNumber || request.unitNumber || "-",
  landlordName: landlord.fullName || item.landlordName,
  monthlyRent,
  paymentCycleMonths: cycle,
  rentTotal,
  whtAmount,
  levyAmount,
  totalPayable,
  publicCollection: whtAmount + levyAmount,
  paidUntil,
  occupancyEndDate: occupancy.endDate || request.occupancyEndDate,
  paidAt: item.paidAt,
  createdAt: item.createdAt,
  status: item.status || "PENDING",
  provider: item.provider || item.paymentProvider,
  gatewayStatus: mobileMoney.gatewayStatus || item.gatewayStatus || null,
  gatewayReference: mobileMoney.providerReference || item.providerReference || null,
  gatewayExpiresAt: mobileMoney.expiresAt || item.gatewayExpiresAt || null,
  gatewayMsisdn: mobileMoney.maskedMsisdn || mobileMoney.msisdn || item.gatewayMsisdn || null,
  isNewTenantCharge,
  reconciliationStatus,
  rentalRequestId: item.rentalRequestId || request.id,
  occupancyId: item.occupancyId || occupancy.id,
  };
  });
}

function normalize(value?: string | null) {
  return String(value || "").trim().toUpperCase();
}

function isAwaitingMobileMoneyCallback(row: PaymentRow) {
  const paymentStatus = normalize(row.status);
  const gatewayStatus = normalize(row.gatewayStatus);

  return (
  paymentStatus === "PENDING" &&
  ["PUSH_SENT", "PENDING_CONFIRMATION", "INITIATED", "WAITING_CALLBACK", "AWAITING_CALLBACK"].includes(gatewayStatus)
  );
}

function buildMobileMoneySessionFromRow(row: PaymentRow): MobileMoneySession {
  return {
  message: "Mobile money push is awaiting provider callback.",
  paymentId: row.id,
  rentalRequestId: row.rentalRequestId || null,
  referenceNumber: row.reference,
  controlNumber: row.reference,
  providerReference: row.gatewayReference || row.transactionRef || row.reference,
  gatewayStatus: row.gatewayStatus || "PUSH_SENT",
  paymentStatus: row.status,
  amount: row.totalPayable,
  currency: "TZS",
  msisdn: row.gatewayMsisdn || row.tenantPhone || "Tenant MSISDN",
  expiresAt: row.gatewayExpiresAt || null,
  };
}

function amount(value: any) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function calculatePaidUntil(start?: string | null, months = 3) {
  if (!start) return null;

  const date = new Date(start);
  if (Number.isNaN(date.getTime())) return null;

  date.setMonth(date.getMonth() + months);
  return date.toISOString();
}

function reconcilePayment(input: { totalPayable: number; expected: number; status?: string | null }) {
  const status = normalize(input.status);

  if (status === "FAILED") return "FAILED";
  if (Math.abs(input.totalPayable - input.expected) <= 1) return "MATCHED";
  return "MISMATCH";
}

function sortPayments(rows: PaymentRow[], sortBy: string) {
  const copy = [...rows];

  if (sortBy === "PAID_FIRST") {
  return copy.sort((a, b) => Number(normalize(b.status) === "PAID") - Number(normalize(a.status) === "PAID"));
  }

  if (sortBy === "FAILED_FIRST") {
  return copy.sort((a, b) => Number(normalize(b.status) === "FAILED") - Number(normalize(a.status) === "FAILED"));
  }

  if (sortBy === "AMOUNT_HIGH") return copy.sort((a, b) => b.totalPayable - a.totalPayable);
  if (sortBy === "AMOUNT_LOW") return copy.sort((a, b) => a.totalPayable - b.totalPayable);
  if (sortBy === "COVERAGE_ENDING") return copy.sort((a, b) => dateTime(a.paidUntil) - dateTime(b.paidUntil));

  return copy.sort((a, b) => dateTime(b.createdAt || b.paidAt) - dateTime(a.createdAt || a.paidAt));
}

function dateTime(value?: string | null) {
  if (!value) return 0;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function shortRef(value: string) {
  if (!value) return "-";
  return value.length > 10 ? value.slice(0, 8) : value;
}

function Metric({
  title,
  value,
  subtitle,
  icon,
  tone = "cyan",
}: {
  title: string;
  value: ReactNode;
  subtitle?: ReactNode;
  icon: ReactNode;
  tone?: "cyan" | "emerald" | "orange" | "violet" | "red";
}) {
  const toneClass =
  tone === "emerald"
  ? "text-emerald-300 bg-emerald-500/10 ring-emerald-400/10"
  : tone === "orange"
  ? "text-orange-300 bg-orange-500/10 ring-orange-400/10"
  : tone === "violet"
  ? "text-violet-300 bg-violet-500/10 ring-violet-400/10"
  : tone === "red"
  ? "text-red-300 bg-red-500/10 ring-red-400/10"
  : "text-[#12d7e6] bg-cyan-500/10 ring-cyan-400/10";

  return (
  <div className="min-h-[132px] rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.06] shadow-[0_18px_50px_rgba(0,0,0,0.22)]">
  <div className="flex items-start justify-between gap-4">
  <div className="min-w-0">
  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#9fb8c9]">{title}</span>
  {subtitle && <div className="mt-2 max-w-full text-[11px] leading-4 text-[#8ea0ad]">{subtitle}</div>}
  </div>
  <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-2xl ring-1 ${toneClass}`}>{icon}</div>
  </div>
  <div className="mt-4 max-w-full text-[clamp(1.05rem,1.45vw,1.45rem)] font-black leading-tight tracking-[-0.02em] text-white tabular-nums break-words">
  {typeof value === "number" ? value.toLocaleString() : value}
  </div>
  </div>
  );
}

function PaymentsTaxActions({
  onExport,
  exportDisabled,
  onRefresh,
  loading,
}: {
  onExport: () => void;
  exportDisabled: boolean;
  onRefresh: () => void;
  loading: boolean;
}) {
  return (
  <div className="flex flex-wrap items-center justify-end gap-3">
  <button
  type="button"
  onClick={onExport}
  disabled={exportDisabled}
  className="flex h-11 items-center gap-2 rounded-[15px] border border-white/[0.08] bg-[var(--tp-card-row)] px-5 text-sm font-black text-white transition hover:bg-[var(--tp-control-hover)] disabled:cursor-not-allowed disabled:opacity-50" > <FileSpreadsheet size={16} />
  Export CSV
  </button>

  <button
  type="button"
  onClick={onRefresh}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3]" > <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
  Refresh
  </button>
  </div>
  );
}

function SearchInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
  <div className="relative">
  <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#12d7e6]" />
  <input
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder="Search reference, tenant, property, unit, provider..."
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

function Notice({ notice }: { notice: { type: "success" | "error"; text: string } }) {
  return (
  <div
  className={`rounded-[18px] px-5 py-4 text-sm font-bold ring-1 ${
  notice.type === "success"
  ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20"
  : "bg-red-500/10 text-red-300 ring-red-500/20"
  }`} > {notice.text}
  </div>
  );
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

function BottomPager({
  meta,
  loading,
  setPage,
}: {
  meta: Meta;
  loading: boolean;
  setPage: (page: number) => void;
}) {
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

function PaginationControls({
  meta,
  loading,
  setPage,
}: {
  meta: Meta;
  loading: boolean;
  setPage: (page: number) => void;
}) {
  return (
  <div className="flex items-center gap-2">
  <PagerButton disabled={loading || !meta.hasPreviousPage} onClick={() => setPage(1)}>
  <ChevronsLeft size={16} />
  </PagerButton>
  <PagerButton disabled={loading || !meta.hasPreviousPage} onClick={() => setPage(Math.max(1, meta.page - 1))}>
  <ChevronLeft size={16} />
  </PagerButton>
  <span className="rounded-xl bg-[#0d919c] px-4 py-2 text-sm font-black text-white">
  {meta.page}
  </span>
  <PagerButton disabled={loading || !meta.hasNextPage} onClick={() => setPage(Math.min(meta.totalPages, meta.page + 1))}>
  <ChevronRight size={16} />
  </PagerButton>
  <PagerButton disabled={loading || !meta.hasNextPage} onClick={() => setPage(meta.totalPages)}>
  <ChevronsRight size={16} />
  </PagerButton>
  </div>
  );
}

function PagerButton({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
  <button
  type="button"
  disabled={disabled}
  onClick={onClick}
  className="rounded-xl bg-[var(--tp-control-surface)] p-2 text-white transition hover:bg-[var(--tp-control-hover)] disabled:cursor-not-allowed disabled:opacity-40" > {children}
  </button>
  );
}

function MobileMoneyModal({
  session,
  loading,
  onClose,
  onSimulate,
}: {
  session: MobileMoneySession;
  loading: boolean;
  onClose: () => void;
  onSimulate: (session: MobileMoneySession, status: "APPROVED" | "FAILED" | "EXPIRED") => void;
}) {
  const status = session.gatewayStatus || session.paymentStatus || "PENDING_CONFIRMATION";
  const isConfirmed = normalize(status) === "CONFIRMED" || normalize(session.paymentStatus) === "PAID";

  return (
  <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="w-full max-w-3xl rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">Mobile Money Payment Simulation</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  USSD push sent to {session.msisdn || "tenant MSISDN"}. Waiting for provider callback.
  </p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Gateway Status" value={status.replaceAll("_", " ")} />
  <MiniInfo label="Amount" value={money(session.amount || 0)} />
  <MiniInfo label="Reference" value={shortRef(session.referenceNumber || session.paymentId)} />
  <MiniInfo label="Expires" value={formatDate(session.expiresAt)} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5 text-sm leading-6 text-[#cbd5e1]">
  <span className="font-black text-white">Demo flow: </span>
  Tenant receives mobile money prompt on phone, enters PIN, provider sends callback to TPOMS, then existing payment-tax logic activates occupancy. These simulation buttons represent provider callback responses while real gateway approvals are pending.
  </div>

  {!isConfirmed && (
  <div className="mt-6 grid gap-3 md:grid-cols-3">
  <button
  type="button"
  disabled={loading}
  onClick={() => onSimulate(session, "APPROVED")}
  className="rounded-[16px] bg-[#0d919c] px-5 py-3 font-black text-white transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:opacity-50" > Simulate Approved
  </button>
  <button
  type="button"
  disabled={loading}
  onClick={() => onSimulate(session, "FAILED")}
  className="rounded-[16px] bg-[#3b2a2a] px-5 py-3 font-black text-red-200 transition hover:bg-[#4a3030] disabled:cursor-not-allowed disabled:opacity-50" > Simulate Failed
  </button>
  <button
  type="button"
  disabled={loading}
  onClick={() => onSimulate(session, "EXPIRED")}
  className="rounded-[16px] bg-[#322a1d] px-5 py-3 font-black text-orange-200 transition hover:bg-[#423422] disabled:cursor-not-allowed disabled:opacity-50" > Simulate Timeout
  </button>
  </div>
  )}
  </div>
  </div>
  );
}

function DetailsModal({ row, onClose }: { row: PaymentRow; onClose: () => void }) {
  const expected = row.rentTotal + row.whtAmount + row.levyAmount;
  const difference = row.totalPayable - expected;

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[90vh] w-full max-w-5xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">Payment Intelligence Details</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Reference {row.reference} - {row.tenantName} - {row.propertyName}
  </p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Status" value={<StatusBadge status={row.status} />} />
  <MiniInfo label="Gateway" value={row.gatewayStatus || row.provider || "-"} />
  <MiniInfo label="Paid Until" value={formatDate(row.paidUntil || row.occupancyEndDate)} />
  <MiniInfo label="Reconciliation" value={row.reconciliationStatus} />
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-5">
  <MiniInfo label="Monthly Rent" value={money(row.monthlyRent)} />
  <MiniInfo label="Rent Total" value={money(row.rentTotal)} />
  <MiniInfo label="WHT 10%" value={money(row.whtAmount)} />
  <MiniInfo label="Levy 40%" value={money(row.levyAmount)} />
  <MiniInfo label="Total Payable" value={money(row.totalPayable)} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Revenue Rule Check</h4>
  <div className="mt-4 grid gap-3 md:grid-cols-3">
  <MiniInfo label="Expected Total" value={money(expected)} />
  <MiniInfo label="Difference" value={money(difference)} />
  <MiniInfo label="Levy Rule" value={row.isNewTenantCharge ? "New tenant charge" : "Renewal / no levy"} />
  </div>
  </div>
  </div>
  </div>
  );
}

function downloadCsv(filename: string, rows: Array<Array<string | number | boolean | null | undefined>>) {
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function csvCell(value: string | number | boolean | null | undefined) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

function csvDate(value?: string | null) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return date.toISOString().slice(0, 10);
}

function MiniInfo({ label, value }: { label: string; value: ReactNode }) {
  return (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4">
  <div className="text-xs font-black uppercase text-[#9fb8c9]">{label}</div>
  <div className="mt-2 text-lg font-black text-white">{value}</div>
  </div>
  );
}
