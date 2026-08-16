"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  DoorOpen,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  Home,
  MapPin,
  RefreshCw,
  Search,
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

type OccupancyRow = {
  id: string;
  rentalRequestId?: string | null;

  tenantName: string;
  tenantPhone?: string | null;
  tenantEmail?: string | null;

  propertyName: string;
  unitNumber: string;
  propertyType?: string | null;
  landlordName?: string | null;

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
  paymentStatus?: string | null;
  paymentReference?: string | null;

  status: string;
  exitReason?: string | null;
  moveInDate?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  expectedAvailableDate?: string | null;
  noticeDate?: string | null;
  exitedAt?: string | null;

  isCurrent: boolean;
  daysRemaining: number | null;
  expectedSoon: boolean;
  certificateStatus?: string | null;
  lastVerifiedAt?: string | null;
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

const statusOptions = ["ALL", "ACTIVE", "EXITED", "NOTICE_GIVEN", "EXPECTED_SOON", "EXPIRED"];
const cycleOptions = ["ALL", "3", "6", "9", "12"];
const sortOptions = ["LATEST", "ENDING_SOON", "MOVE_IN", "RENT_HIGH", "RENT_LOW"];

export default function OccupancyPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [rows, setRows] = useState<OccupancyRow[]>([]);
  const [meta, setMeta] = useState<Meta>(emptyMeta);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [cycle, setCycle] = useState("ALL");
  const [sortBy, setSortBy] = useState("LATEST");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<OccupancyRow | null>(null);
  const [noticeRecord, setNoticeRecord] = useState<OccupancyRow | null>(null);
  const [noticeDate, setNoticeDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [noticeMessage, setNoticeMessage] = useState("");
  const [submittingNotice, setSubmittingNotice] = useState(false);
  const [actioningId, setActioningId] = useState<string | null>(null);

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
  if (!user) return;
  load();
  }, [user]);

  useEffect(() => {
  setPage(1);
  }, [search, status, cycle, sortBy]);

  const filtered = useMemo(() => {
  const q = search.trim().toLowerCase();

  const result = rows.filter((row) => {
  const state = occupancyGroup(row);

  const matchesSearch =
  !q ||
  [
  row.tenantName,
  row.tenantPhone || "",
  row.propertyName,
  row.unitNumber,
  row.landlordName || "",
  row.region || "",
  row.council || "",
  row.ward || "",
  row.localArea || "",
  row.road || "",
  row.paymentReference || "",
  ]
  .join(" ")
  .toLowerCase()
  .includes(q);

  const matchesStatus = status === "ALL" || state === status;
  const matchesCycle = cycle === "ALL" || row.paymentCycleMonths === Number(cycle);

  return matchesSearch && matchesStatus && matchesCycle;
  });

  return sortRows(result, sortBy);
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
  const active = rows.filter((row) => occupancyGroup(row) === "ACTIVE").length;
  const exited = rows.filter((row) => occupancyGroup(row) === "EXITED").length;
  const noticeGiven = rows.filter((row) => occupancyGroup(row) === "NOTICE_GIVEN").length;
  const expectedSoon = rows.filter((row) => occupancyGroup(row) === "EXPECTED_SOON").length;
  const expired = rows.filter((row) => occupancyGroup(row) === "EXPIRED").length;

  const rentTotal = rows.reduce((sum, row) => sum + row.rentTotal, 0);
  const wht = rows.reduce((sum, row) => sum + row.whtAmount, 0);
  const levy = rows.reduce((sum, row) => sum + row.levyAmount, 0);

  return { total, active, exited, noticeGiven, expectedSoon, expired, rentTotal, wht, levy };
  }, [rows]);

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const payload = await loadOccupancyPayload();
  setRows(normalizeOccupancies(payload, user));
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to load occupancy records.",
  });
  setRows([]);
  setMeta(emptyMeta);
  } finally {
  setLoading(false);
  }
  }

  function exportOccupancyCsv() {
  const exportRows = filtered.length ? filtered : rows;

  if (!exportRows.length) {
  setNotice({
  type: "error",
  text: "No occupancy records available to export.",
  });
  return;
  }

  const columns = [
  "Occupancy ID",
  "Rental Request ID",
  "Tenant",
  "Tenant Phone",
  "Tenant Email",
  "Property",
  "Unit",
  "Property Type",
  "Landlord",
  "Region",
  "Council",
  "Ward",
  "Area/Mtaa",
  "Road/Street",
  "Cycle Months",
  "Monthly Rent",
  "Rent Total",
  "WHT 10%",
  "Levy 40%",
  "Total Payable",
  "Payment Status",
  "Payment Reference",
  "Occupancy Status",
  "Move In",
  "End Date",
  "Expected Available",
  "Days Left",
  "Certificate Status",
  "Last Verified",
  ];

  const csvRows = exportRows.map((row) => [
  row.id,
  row.rentalRequestId || "",
  row.tenantName,
  row.tenantPhone || "",
  row.tenantEmail || "",
  row.propertyName,
  row.unitNumber,
  row.propertyType || "",
  row.landlordName || "",
  row.region || "",
  row.council || "",
  row.ward || "",
  row.localArea || "",
  row.road || "",
  row.paymentCycleMonths,
  row.monthlyRent,
  row.rentTotal,
  row.whtAmount,
  row.levyAmount,
  row.totalPayable,
  row.paymentStatus || "",
  row.paymentReference || "",
  occupancyGroup(row),
  csvDate(row.moveInDate || row.startDate),
  csvDate(row.endDate),
  csvDate(row.expectedAvailableDate || row.endDate),
  row.daysRemaining ?? "",
  row.certificateStatus || "",
  csvDate(row.lastVerifiedAt),
  ]);

  const filename = `tpoms-occupancy-${normalizeRole(user?.role).toLowerCase()}-${new Date()
  .toISOString()
  .slice(0, 10)}.csv`;

  downloadCsv(filename, [columns, ...csvRows]);
  setNotice({
  type: "success",
  text: `Exported ${exportRows.length.toLocaleString()} occupancy record${exportRows.length === 1 ? "" : "s"} successfully.`,
  });
  }

  async function loadOccupancyPayload() {
  const role = normalizeRole(user?.role);
  const endpoints =
  role === "TENANT"
  ? [
  // Tenant privacy rule: use only scoped occupancy endpoint.
  // Do not fall back to dashboard/global occupancy payloads, because old legacy records
  // may share the same full name but belong to a different Tenant profile.
  "/occupancy?scope=my",
  "/occupancy",
  ]
  : role === "LANDLORD"
  ? ["/occupancy/landlord", "/occupancy?scope=landlord", "/occupancy"]
  : ["/occupancy/intelligence", "/occupancy-records", "/occupancy"];

  let lastError: unknown = null;
  let lastPayload: any = null;

  for (const endpoint of endpoints) {
  try {
  const payload = await apiFetch<any>(endpoint);
  lastPayload = payload;
  return payload;
  } catch (error) {
  lastError = error;
  }
  }

  if (lastPayload) return lastPayload;
  throw lastError instanceof Error ? lastError : new Error("Unable to load occupancy.");
  }

  async function submitMoveOutNotice() {
  if (!noticeRecord) return;

  setSubmittingNotice(true);
  setNotice(null);

  const payload = {
  expectedMoveOutDate: noticeDate,
  message: noticeMessage,
  };

  const endpoints = [
  { url: `/occupancy/${noticeRecord.id}/move-out-notice`, method: "POST" },
  { url: `/occupancy/${noticeRecord.id}/move-out-notice`, method: "PATCH" },
  { url: `/occupancy/${noticeRecord.id}/notice`, method: "POST" },
  ];

  let lastError: unknown = null;

  try {
  for (const endpoint of endpoints) {
  try {
  await apiFetch(endpoint.url, {
  method: endpoint.method,
  body: JSON.stringify(payload),
  } as any);

  setNotice({
  type: "success",
  text: "Move-out notice submitted. Landlord/registry officer has been notified and expected availability has been updated.",
  });
  setNoticeRecord(null);
  setNoticeMessage("");
  await load();
  return;
  } catch (error) {
  lastError = error;
  }
  }

  throw lastError instanceof Error ? lastError : new Error("Failed to submit move-out notice.");
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to submit move-out notice.",
  });
  } finally {
  setSubmittingNotice(false);
  }
  }

  async function runHandoverAction(row: OccupancyRow, action: "CONFIRM" | "REJECT" | "INSPECTION") {
  const label = action === "CONFIRM" ? "confirm handover" : action === "REJECT" ? "request handover correction" : "schedule handover inspection";
  const reason = action === "REJECT" ? window.prompt("Reason/correction note for this handover:", "Handover requires correction before closure.") : "";

  if (action === "REJECT" && reason === null) return;

  const confirmed = action === "CONFIRM" ? window.confirm("Confirm handover and return this unit to AVAILABLE status?") : true;
  if (!confirmed) return;

  const exitDate = (row.endDate || row.expectedAvailableDate || new Date().toISOString()).slice(0, 10);
  const endpoint =
  action === "CONFIRM"
  ? `/occupancy/${row.id}/confirm-handover`
  : action === "REJECT"
  ? `/occupancy/${row.id}/reject-handover`
  : `/occupancy/${row.id}/handover-inspection`;
  const method = action === "INSPECTION" ? "POST" : "PATCH";

  setActioningId(`${row.id}:${action}`);
  setNotice(null);

  try {
  await apiFetch(endpoint, {
  method,
  body: JSON.stringify({
  endDate: exitDate,
  intendedMoveOutDate: exitDate,
  reason: reason || `${label} action completed from occupancy registry.`,
  }),
  } as any);

  setNotice({
  type: "success",
  text:
  action === "CONFIRM"
  ? "Handover confirmed. Occupancy closed and unit returned to available status."
  : action === "REJECT"
  ? "Handover correction/review request recorded. Tenant and landlord notifications have been triggered."
  : "Move-out handover inspection has been scheduled.",
  });
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : `Failed to ${label}.`,
  });
  } finally {
  setActioningId(null);
  }
  }

  const role = normalizeRole(user?.role);
  const canSubmitNotice = role === "TENANT" || role === "LANDLORD" || role.includes("ADMIN") || role.includes("OFFICER");
  const canCompleteHandover = role === "LANDLORD" || role.includes("ADMIN") || role.includes("OFFICER");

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
  activePath="/occupancy"
  title={role === "TENANT" ? "My Occupancy" : "Occupancy Intelligence Registry"}
  subtitle={role === "TENANT" ? "Your payment-confirmed residence, move-in record and occupancy history." : "Payment-confirmed active residence, historical movement, renewal window and expected availability."}
  actions={<OccupancyActions onExport={exportOccupancyCsv} exportDisabled={!filtered.length} onRefresh={load} loading={loading} />} > <div className="space-y-6">
  {notice && <Notice notice={notice} />}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
  <Metric title="Total" value={stats.total} icon={<Home size={20} />} />
  <Metric title="Active" value={stats.active} icon={<CheckCircle2 size={20} />} />
  <Metric title="Exited" value={stats.exited} icon={<DoorOpen size={20} />} />
  <Metric title="Notice Given" value={stats.noticeGiven} icon={<Timer size={20} />} />
  <Metric title="Expected Soon" value={stats.expectedSoon} icon={<CalendarDays size={20} />} />
  <Metric title="Expired" value={stats.expired} icon={<CalendarDays size={20} />} />
  </section>

  <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
  <Metric title="Rent Pipeline" value={money(stats.rentTotal)} icon={<WalletCards size={20} />} />
  <Metric title="WHT 10%" value={money(stats.wht)} icon={<WalletCards size={20} />} />
  <Metric title="Levy 40%" value={money(stats.levy)} icon={<WalletCards size={20} />} />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">Occupancy Registry</h2>
  <p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
  Occupancy becomes active only after confirmed payment. Historical movement,
  renewal dates, WHT/levy and expected availability are preserved for audit.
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

  <div className="mt-3 grid gap-3 md:grid-cols-[1fr_220px_180px]">
  <div className="rounded-[18px] bg-[var(--tp-card-row)] px-4 py-3 text-sm text-[#9ca3af]">
  Role scope: <span className="font-black text-[#12d7e6]">{role}</span> - active records are payment-confirmed.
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
  Payment-Confirmed Residence Records
  </h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  Rent, movement, renewal, certificate and expected availability intelligence.
  </p>
  </div>
  <PaginationControls meta={meta} loading={loading} setPage={setPage} />
  </div>

  <div className="mt-4 overflow-x-auto rounded-[20px] ring-1 ring-white/[0.05]">
  <table className="w-full min-w-[1450px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-xs uppercase text-[#9fb8c9]">
  <tr>
  <th className="px-5 py-4">Tenant</th>
  <th className="px-5 py-4">Property / Unit</th>
  <th className="px-5 py-4">Location</th>
  <th className="px-5 py-4">Cycle</th>
  <th className="px-5 py-4">Rent Total</th>
  <th className="px-5 py-4">WHT</th>
  <th className="px-5 py-4">Levy</th>
  <th className="px-5 py-4">Status</th>
  <th className="px-5 py-4">Move In</th>
  <th className="px-5 py-4">End Date</th>
  <th className="px-5 py-4">Expected Available</th>
  <th className="px-5 py-4">Days Left</th>
  <th className="px-5 py-4 text-right">Actions</th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] bg-[var(--tp-card-row)] text-[#d7dddb]">
  {pageRows.map((row) => (
  <tr key={row.id} className="hover:bg-white/[0.025]">
  <td className="px-5 py-4">
  <div className="font-black text-white">{row.tenantName}</div>
  <div className="text-xs text-[#9ca3af]">{row.tenantPhone || row.tenantEmail || "-"}</div>
  </td>
  <td className="px-5 py-4">
  <div className="font-black text-white">{row.propertyName}</div>
  <div className="text-xs text-[#9ca3af]">Unit {row.unitNumber}</div>
  <div className="mt-1 text-xs text-[#9ca3af]">Landlord: {row.landlordName || "-"}</div>
  </td>
  <td className="px-5 py-4">
  <div className="font-bold text-white">{row.council || "-"}</div>
  <div className="text-xs text-[#9ca3af]">
  {row.ward || "-"} - {row.localArea || "-"} - {row.road || "-"}
  </div>
  </td>
  <td className="px-5 py-4">{row.paymentCycleMonths || "-"} months</td>
  <td className="px-5 py-4 font-black text-white">{money(row.rentTotal)}</td>
  <td className="px-5 py-4 text-orange-300">{money(row.whtAmount)}</td>
  <td className="px-5 py-4 text-cyan-300">{money(row.levyAmount)}</td>
  <td className="px-5 py-4">
  <StatusBadge status={occupancyGroup(row)} />
  </td>
  <td className="px-5 py-4">{formatDate(row.moveInDate || row.startDate)}</td>
  <td className="px-5 py-4">{formatDate(row.endDate)}</td>
  <td className="px-5 py-4">{formatDate(row.expectedAvailableDate || row.endDate)}</td>
  <td className="px-5 py-4">
  {row.daysRemaining === null ? "-" : (
  <span className={row.daysRemaining <= 60 ? "text-orange-300" : "text-emerald-300"}>
  {row.daysRemaining}
  </span>
  )}
  </td>
  <td className="px-5 py-4">
  <div className="flex justify-end gap-2">
  <button
  type="button"
  onClick={() => setSelected(row)}
  className="inline-flex items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-4 py-3 text-xs font-black text-white transition hover:bg-[var(--tp-control-hover)]" > <Eye size={15} />
  Details
  </button>

  {canSubmitNotice && occupancyGroup(row) === "ACTIVE" && (
  <button
  type="button"
  onClick={() => {
  setNoticeRecord(row);
  setNoticeDate((row.endDate || new Date().toISOString()).slice(0, 10));
  }}
  className="inline-flex items-center gap-2 rounded-[14px] bg-[#0d919c] px-4 py-3 text-xs font-black text-white transition hover:bg-[#0aa6b3]" > Move-out Notice
  </button>
  )}

  {canCompleteHandover && ["NOTICE_GIVEN", "EXPECTED_SOON", "EXPIRED"].includes(occupancyGroup(row)) && (
  <>
  <button
  type="button"
  disabled={Boolean(actioningId)}
  onClick={() => runHandoverAction(row, "INSPECTION")}
  className="inline-flex items-center gap-2 rounded-[14px] bg-[var(--tp-control-surface)] px-4 py-3 text-xs font-black text-white transition hover:bg-[var(--tp-control-hover)] disabled:opacity-50" > <FileCheck2 size={15} />
  Inspect
  </button>
  <button
  type="button"
  disabled={Boolean(actioningId)}
  onClick={() => runHandoverAction(row, "REJECT")}
  className="inline-flex items-center gap-2 rounded-[14px] bg-amber-500/15 px-4 py-3 text-xs font-black text-amber-200 ring-1 ring-amber-400/20 transition hover:bg-amber-500/25 disabled:opacity-50" > Correction
  </button>
  <button
  type="button"
  disabled={Boolean(actioningId)}
  onClick={() => runHandoverAction(row, "CONFIRM")}
  className="inline-flex items-center gap-2 rounded-[14px] bg-emerald-600 px-4 py-3 text-xs font-black text-white transition hover:bg-emerald-500 disabled:opacity-50" > <CheckCircle2 size={15} />
  Confirm Handover
  </button>
  </>
  )}
  </div>
  </td>
  </tr>
  ))}

  {!pageRows.length && (
  <tr>
  <td colSpan={13} className="px-5 py-12 text-center text-[#9ca3af]">
  {role === "TENANT" ? "No active occupancy linked to your tenant profile yet. If payment was already confirmed, refresh or ask registry officer to verify tenant-user linkage." : "No occupancy records found."}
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
  <h2 className="text-lg font-black text-white">Tenant Occupancy Production Logic</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Full payment-confirmed journey from request to active occupancy, renewal and expected availability.
  </p>

  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {[
  "1. Tenant selects verified available unit.",
  "2. Rental request reserves the unit and locks duplicate requests.",
  "3. Landlord/officer approves request.",
  "4. Invoice/payment is generated with WHT 10% and first month levy 40%.",
  "5. Payment confirmation activates occupancy record.",
  "6. Unit changes to occupied and leaves available marketplace.",
  "7. End date controls renewal window and expected availability.",
  "8. Move-out notice updates availability forecast and preserves history.",
  ].map((item) => (
  <div key={item} className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm font-black text-white">
  {item}
  </div>
  ))}
  </div>
  </section>
  </div>

  {selected && <DetailsModal row={selected} onClose={() => setSelected(null)} />}
  {noticeRecord && (
  <MoveOutNoticeModal
  row={noticeRecord}
  noticeDate={noticeDate}
  setNoticeDate={setNoticeDate}
  message={noticeMessage}
  setMessage={setNoticeMessage}
  submitting={submittingNotice}
  onClose={() => setNoticeRecord(null)}
  onSubmit={submitMoveOutNotice}
  />
  )}
  </TpomsAppShell>
  );
}

function extractOccupancySource(payload: any): any[] {
  if (!payload) return [];

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.occupancies)) return payload.occupancies;
  if (Array.isArray(payload?.records)) return payload.records;
  if (Array.isArray(payload?.occupancyRecords)) return payload.occupancyRecords;

  // Tenant dashboard overview support
  if (payload?.occupancy?.current) return [payload.occupancy.current];
  if (payload?.currentOccupancy) return [payload.currentOccupancy];
  if (payload?.activeOccupancy) return [payload.activeOccupancy];
  if (payload?.current) return [payload.current];

  // Some endpoints return a single occupancy object directly.
  if (payload?.tenant || payload?.tenantId || payload?.property || payload?.rentalRequest || payload?.status) {
  return [payload];
  }

  return [];
}

function tenantMatchesAuth(item: any, user: AuthUser | null) {
  const role = normalizeRole(user?.role);
  if (role !== "TENANT") return true;

  const rentalRequest = item.rentalRequest || item.request || {};
  const tenant = item.tenant || rentalRequest.tenant || {};

  const tenantId = String(item.tenantId || tenant.id || rentalRequest.tenantId || "");
  const tenantEmail = String(tenant.email || item.tenantEmail || rentalRequest.tenantEmail || "").trim().toLowerCase();

  const userTenantId = String((user as any)?.tenantId || (user as any)?.personId || "");
  const userEmail = String((user as any)?.email || "").trim().toLowerCase();

  // Tenant privacy rule: match only strong identifiers.
  // Never match old occupancy records by full name or phone number because a fresh user may reuse
  // the same name/phone while the record belongs to a different Tenant profile.
  if (userTenantId && tenantId && userTenantId === tenantId) return true;
  if (userEmail && tenantEmail && userEmail === tenantEmail) return true;

  // If the scoped backend intentionally returns a legacy item without exposed tenant identifiers,
  // keep it only when it has a real property/unit/payment link. Blank placeholder rows are hidden.
  if (!tenantId && !tenantEmail) {
  const hasRealLink = Boolean(
  item.propertyId ||
  item.unitId ||
  item.rentalRequestId ||
  item.property?.id ||
  item.unit?.id ||
  rentalRequest.id,
  );
  return hasRealLink;
  }

  return false;
}

function normalizeOccupancies(payload: any, user: AuthUser | null): OccupancyRow[] {
  const source = extractOccupancySource(payload);
  if (!Array.isArray(source)) return [];

  return source
  .filter((item: any) => tenantMatchesAuth(item, user))
  .map((item: any): OccupancyRow => {
  const rentalRequest = item.rentalRequest || item.request || {};
  const payment =
  item.payment ||
  item.paymentTransaction ||
  rentalRequest.payment ||
  rentalRequest.paymentTransaction ||
  (rentalRequest.payments || rentalRequest.paymentTransactions || [])[0] ||
  {};
  const property = item.property || rentalRequest.property || rentalRequest.listing?.property || {};
  const unit = item.unit || item.propertyUnit || rentalRequest.unit || rentalRequest.listing?.unit || {};
  const tenant = item.tenant || rentalRequest.tenant || {};
  const landlord = property.landlord || rentalRequest.landlord || {};

  const monthlyRent = amount(unit.monthlyRent || rentalRequest.monthlyRent || rentalRequest.rentAmount || payment.monthlyRent || item.monthlyRent);
  const cycle = Number(item.paymentCycleMonths || rentalRequest.paymentCycleMonths || payment.paymentCycleMonths || item.cycleMonths || 3);
  const derivedRentTotal = monthlyRent * cycle;

  const rentTotal = amount(
  item.rentTotal ||
  rentalRequest.rentTotal ||
  payment.rentAmount ||
  payment.rentTotal ||
  payment.rawResponse?.rentTotal ||
  derivedRentTotal,
  );

  const whtAmount = amount(
  item.whtAmount ||
  rentalRequest.whtAmount ||
  payment.governmentLevy ||
  payment.whtAmount ||
  payment.rawResponse?.whtAmount ||
  Math.round(rentTotal * 0.1),
  );

  const storedTotalPayable = amount(
  item.totalPayable ||
  rentalRequest.totalPayable ||
  payment.amount ||
  payment.totalPayable ||
  payment.rawResponse?.totalPayable,
  );

  const storedLevy = amount(
  item.levyAmount ||
  rentalRequest.levyAmount ||
  payment.serviceFee ||
  payment.levyAmount ||
  payment.levy40 ||
  payment.rawResponse?.firstMonthLevyAmount ||
  payment.rawResponse?.firstMonthLevy ||
  payment.rawResponse?.levy40 ||
  payment.councilLevy,
  );

  const derivedLevy = Math.max(0, storedTotalPayable - rentTotal - whtAmount);
  const levyAmount = amount(storedLevy || derivedLevy || Math.round(monthlyRent * 0.4));

  const totalPayable = amount(
  storedTotalPayable ||
  rentTotal + whtAmount + levyAmount,
  );

  const startDate = item.moveInDate || item.startDate || item.activatedAt || item.createdAt || rentalRequest.desiredMoveInDate || rentalRequest.moveInDate;
  const endDate = item.endDate || item.occupancyEndDate || rentalRequest.occupancyEndDate || payment.paidUntil;
  const daysRemaining = getDaysRemaining(endDate);

  return {
  id: item.id || item.occupancyId || rentalRequest.occupancyId || rentalRequest.id,
  rentalRequestId: item.rentalRequestId || rentalRequest.id,
  tenantName: tenant.fullName || item.tenantName || rentalRequest.tenantName || (user as any)?.fullName || "Unknown Tenant",
  tenantPhone: tenant.phone || item.tenantPhone || rentalRequest.tenantPhone || (user as any)?.phone,
  tenantEmail: tenant.email || item.tenantEmail || rentalRequest.tenantEmail || (user as any)?.email,
  propertyName: property.propertyName || property.name || item.propertyName || rentalRequest.propertyName || "-",
  unitNumber: unit.unitNumber || item.unitNumber || rentalRequest.unitNumber || "-",
  propertyType: property.propertyType || unit.unitType || item.propertyType,
  landlordName: landlord.fullName || item.landlordName,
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
  paymentStatus: payment.status || item.paymentStatus,
  paymentReference: payment.reference || payment.transactionRef || item.paymentReference,
  status: item.status || "ACTIVE",
  exitReason: item.exitReason || item.moveOutReason || null,
  moveInDate: startDate,
  startDate,
  endDate,
  expectedAvailableDate: item.expectedAvailableDate || item.expectedAvailabilityDate || endDate,
  noticeDate: item.noticeDate || item.moveOutNoticeDate || (normalize(item.exitReason) === "UNDER_VERIFICATION" ? item.lastVerifiedAt : null),
  exitedAt: item.exitedAt || item.exitDate,
  isCurrent: Boolean(item.isCurrent ?? normalize(item.status || "ACTIVE") === "ACTIVE"),
  daysRemaining,
  expectedSoon: normalize(item.exitReason) === "UNDER_VERIFICATION" || (daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 60),
  certificateStatus: item.certificate?.status || item.certificateStatus,
  lastVerifiedAt: item.lastVerifiedAt,
  };
  });
}

function digitsOnly(value: any) {
  return String(value || "").replace(/\D/g, "");
}

function occupancyGroup(row: OccupancyRow) {
  const status = normalize(row.status);
  const exitReason = normalize(row.exitReason);

  if (["EXITED", "MOVED_OUT", "CLOSED"].includes(status)) return "EXITED";
  if (exitReason === "UNDER_VERIFICATION") return "NOTICE_GIVEN";
  if (["NOTICE_GIVEN", "PENDING_VACANCY_CONFIRMATION"].includes(status)) return "NOTICE_GIVEN";
  if ((status === "ACTIVE" || row.isCurrent) && row.expectedSoon) return "EXPECTED_SOON";
  if ((status === "ACTIVE" || row.isCurrent) && row.daysRemaining !== null && row.daysRemaining < 0) return "EXPIRED";
  if (status === "ACTIVE" || row.isCurrent) return "ACTIVE";

  return status || "UNKNOWN";
}

function sortRows(rows: OccupancyRow[], sortBy: string) {
  const copy = [...rows];

  if (sortBy === "ENDING_SOON") {
  return copy.sort((a, b) => (a.daysRemaining ?? 999999) - (b.daysRemaining ?? 999999));
  }

  if (sortBy === "MOVE_IN") {
  return copy.sort((a, b) => dateTime(b.moveInDate || b.startDate) - dateTime(a.moveInDate || a.startDate));
  }

  if (sortBy === "RENT_HIGH") return copy.sort((a, b) => b.rentTotal - a.rentTotal);
  if (sortBy === "RENT_LOW") return copy.sort((a, b) => a.rentTotal - b.rentTotal);

  return copy.sort((a, b) => dateTime(b.startDate || b.moveInDate) - dateTime(a.startDate || a.moveInDate));
}

function normalize(value?: string | null) {
  return String(value || "").trim().toUpperCase();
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

function getDaysRemaining(value?: string | null) {
  if (!value) return null;
  const endDate = new Date(value);
  if (Number.isNaN(endDate.getTime())) return null;

  const today = new Date();
  const diff = endDate.getTime() - today.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function Metric({ title, value, icon }: { title: string; value: ReactNode; icon: ReactNode }) {
  return (
  <div className="rounded-[22px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-center justify-between text-[#12d7e6]">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">{title}</span>
  {icon}
  </div>
  <div className="mt-4 text-2xl font-black text-white">
  {typeof value === "number" ? value.toLocaleString() : value}
  </div>
  </div>
  );
}

function OccupancyActions({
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
  placeholder="Search tenant, property, unit, landlord, payment ref..."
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

function DetailsModal({ row, onClose }: { row: OccupancyRow; onClose: () => void }) {
  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[90vh] w-full max-w-5xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">{row.propertyName}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Unit {row.unitNumber} - Tenant {row.tenantName}
  </p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Status" value={<StatusBadge status={occupancyGroup(row)} />} />
  <MiniInfo label="Cycle" value={`${row.paymentCycleMonths} months`} />
  <MiniInfo label="Move In" value={formatDate(row.moveInDate || row.startDate)} />
  <MiniInfo label="End Date" value={formatDate(row.endDate)} />
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-4">
  <MiniInfo label="Rent Total" value={money(row.rentTotal)} />
  <MiniInfo label="WHT 10%" value={money(row.whtAmount)} />
  <MiniInfo label="Levy 40%" value={money(row.levyAmount)} />
  <MiniInfo label="Total Payable" value={money(row.totalPayable)} />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Movement & Availability</h4>
  <p className="mt-2 text-sm text-[#9ca3af]">
  Expected availability follows occupancy end date or move-out notice.
  </p>
  <div className="mt-4 grid gap-3 md:grid-cols-3">
  <MiniInfo label="Expected Available" value={formatDate(row.expectedAvailableDate || row.endDate)} />
  <MiniInfo label="Days Remaining" value={row.daysRemaining === null ? "-" : row.daysRemaining} />
  <MiniInfo label="Certificate" value={row.certificateStatus || "-"} />
  </div>
  </div>
  </div>
  </div>
  );
}

function MoveOutNoticeModal({
  row,
  noticeDate,
  setNoticeDate,
  message,
  setMessage,
  submitting,
  onClose,
  onSubmit,
}: {
  row: OccupancyRow;
  noticeDate: string;
  setNoticeDate: (value: string) => void;
  message: string;
  setMessage: (value: string) => void;
  submitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="w-full max-w-3xl rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">Submit Move-out Notice</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  {row.propertyName} - Unit {row.unitNumber} - {row.tenantName}
  </p>
  </div>
  <button type="button" onClick={onClose} className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]">
  <X size={18} />
  </button>
  </div>

  <label className="mt-5 grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Expected Move-out Date</span>
  <input
  type="date"
  value={noticeDate}
  onChange={(event) => setNoticeDate(event.target.value)}
  className="h-12 rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none"
  />
  </label>

  <label className="mt-5 grid gap-2">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">Message</span>
  <textarea
  value={message}
  onChange={(event) => setMessage(event.target.value)}
  placeholder="Example: Naomba kuwasilisha move-out notice. Nimepanga kuhama kwenye tarehe niliyochagua. Tafadhali mpokee taarifa hii kwa ajili ya review, handover inspection, na kusasisha occupancy record kwenye system."
  rows={4}
  className="rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] p-4 text-sm text-white outline-none placeholder:text-[#7d8790]"
  />
  </label>

  <div className="mt-6 flex justify-end gap-3">
  <button type="button" onClick={onClose} className="rounded-[16px] bg-[var(--tp-control-surface)] px-5 py-3 font-black text-white">
  Cancel
  </button>
  <button
  type="button"
  disabled={submitting}
  onClick={onSubmit}
  className="rounded-[16px] bg-[#0d919c] px-5 py-3 font-black text-white transition hover:bg-[#0aa6b3] disabled:opacity-50" > {submitting ? "Submitting..." : "Submit Notice"}
  </button>
  </div>
  </div>
  </div>
  );
}

function downloadCsv(filename: string, rows: Array<Array<string | number | null | undefined>>) {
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

function csvCell(value: string | number | null | undefined) {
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
