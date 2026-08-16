"use client";
import dynamic from "next/dynamic";
import type { ApexOptions } from "apexcharts";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  Building2,
  Clock,
  Download,
  CreditCard,
  Home,
  HousePlus,
  KeyRound,
  ListChecks,
  MapPin,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { normalizeRole } from "@/lib/rbac/permissions";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";
import { TpomsDataTable } from "@/components/ui/tpoms-data-table";
import {
  WorkflowProgressCard,
  buildTenantWorkflow,
  buildLandlordWorkflow,
  buildOfficerWorkflow,
  workflowIcons,
} from "@/components/status/workflow-progress";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

type StatMap = Record<string, any>;

type ModuleRowData = {
  id: string;
  module: string;
  type: string;
  count: number;
  status: "Active" | "Pending" | "High";
  roi: string;
  health: string;
  path: string;
};

type DashboardToastTone = "info" | "warning" | "critical" | "success";

type DashboardToastAlert = {
  id: string;
  signature: string;
  title: string;
  message: string;
  count: number;
  actionLabel: string;
  path: string;
  tone: DashboardToastTone;
  priority: number;
  icon: ReactNode;
};

type MonthlyRevenueRow = {
  month: string;
  year?: number;
  totalPaidAmount?: number;
  totalRentAmount?: number;
  withholdingTax?: number;
  tpomsLevy?: number;
  councilLevy?: number;
  serviceFee?: number;
  totalPublicCollection?: number;
};

type DashboardOverview = {
  meta?: StatMap;
  locations?: StatMap;
  national?: StatMap;
  revenue?: StatMap;
  occupancy?: StatMap;
  requests?: StatMap;
  compliance?: StatMap;
  operations?: StatMap;
  trends?: {
  monthlyRevenue?: MonthlyRevenueRow[];
  councilCollections?: StatMap[];
  councilOccupancy?: StatMap[];
  };
  modules?: ModuleRowData[];

  // backward compatibility
  core?: StatMap;
  finance?: StatMap;
};

type TenantOverview = {
  meta?: StatMap;
  tenant?: {
  id?: string | null;
  fullName?: string;
  email?: string;
  phone?: string;
  nidaNumber?: string;
  occupation?: string;
  status?: string;
  };
  occupancy?: {
  status?: string;
  activeCount?: number;
  historyCount?: number;
  current?: {
  id: string;
  status: string;
  startDate?: string;
  endDate?: string;
  monthlyRent?: number;
  property?: {
  name?: string;
  type?: string;
  address?: string;
  };
  unit?: {
  unitNumber?: string;
  unitType?: string;
  status?: string;
  };
  lastVerifiedAt?: string;
  } | null;
  };
  requests?: {
  total?: number;
  pending?: number;
  approved?: number;
  rejected?: number;
  cancelled?: number;
  latest?: any[];
  };
  payments?: {
  totalAmount?: number;
  totalPaid?: number;
  totalPending?: number;
  totalTaxAndLevies?: number;
  paidCount?: number;
  pendingCount?: number;
  latest?: any[];
  };
  notifications?: {
  unread?: number;
  total?: number;
  latest?: any[];
  };
};

type OfficerWorkbenchResponse = {
  role?: string;
  scope?: {
  label?: string;
  isAssigned?: boolean;
  isNationalScope?: boolean;
  scope?: Record<string, any>;
  };
  stats?: {
  totalProperties?: number;
  pendingProperties?: number;
  approvedProperties?: number;
  availableUnits?: number;
  pendingRentalRequests?: number;
  openComplianceAlerts?: number;
  pendingInspections?: number;
  };
  workQueues?: {
  pendingProperties?: Record<string, any>[];
  pendingRentalRequests?: Record<string, any>[];
  complianceAlerts?: Record<string, any>[];
  inspections?: Record<string, any>[];
  };
  message?: string | null;
};

const emptyOfficerWorkbench: OfficerWorkbenchResponse = {
  scope: {
  label: "No jurisdiction assigned",
  isAssigned: false,
  isNationalScope: false,
  },
  stats: {
  totalProperties: 0,
  pendingProperties: 0,
  approvedProperties: 0,
  availableUnits: 0,
  pendingRentalRequests: 0,
  openComplianceAlerts: 0,
  pendingInspections: 0,
  },
  workQueues: {
  pendingProperties: [],
  pendingRentalRequests: [],
  complianceAlerts: [],
  inspections: [],
  },
  message: null,
};

const emptyTenantOverview: TenantOverview = {
  tenant: {},
  occupancy: {
  status: "NOT_ASSIGNED",
  activeCount: 0,
  historyCount: 0,
  current: null,
  },
  requests: {
  total: 0,
  pending: 0,
  approved: 0,
  rejected: 0,
  cancelled: 0,
  latest: [],
  },
  payments: {
  totalAmount: 0,
  totalPaid: 0,
  totalPending: 0,
  totalTaxAndLevies: 0,
  paidCount: 0,
  pendingCount: 0,
  latest: [],
  },
  notifications: {
  unread: 0,
  total: 0,
  latest: [],
  },
};

const emptyOverview: DashboardOverview = {
  locations: {},
  national: {},
  revenue: {},
  occupancy: {},
  requests: {},
  compliance: {},
  operations: {},
  trends: {
  monthlyRevenue: [],
  councilCollections: [],
  councilOccupancy: [],
  },
  modules: [],
  core: {},
  finance: {},
};

const fallbackMonths = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const operationalOfficerRoles = new Set([
  "REGIONAL_OFFICER",
  "DISTRICT_OFFICER",
  "COUNCIL_OFFICER",
  "REGISTRY_OFFICER",
  "FIELD_OFFICER",
  "INSPECTOR",
  "COMPLIANCE_OFFICER",
  "TASK_FORCE",
  "ENFORCEMENT_OFFICER",
  "DATA_ENTRY_CLERK",
]);

function isOperationalOfficerRole(role?: string | null) {
  return operationalOfficerRoles.has(normalizeRole(role));
}

export default function DashboardPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [overview, setOverview] = useState<DashboardOverview>(emptyOverview);
  const [tenantOverview, setTenantOverview] =
  useState<TenantOverview>(emptyTenantOverview);
  const [officerWorkbench, setOfficerWorkbench] =
  useState<OfficerWorkbenchResponse>(emptyOfficerWorkbench);
  const [loading, setLoading] = useState(false);
  const [tableSearch, setTableSearch] = useState("");
  const [revenueRange, setRevenueRange] = useState("ALL");
  const [councilFilter, setCouncilFilter] = useState("ALL");
  const [notice, setNotice] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [dismissedDashboardAlerts, setDismissedDashboardAlerts] = useState<
  Record<string, string>
  >({});

  const role = normalizeRole(user?.role);

  useEffect(() => {
  const token = getToken();
  const auth = getAuthUser();

  if (!token || !auth) {
  router.replace("/");
  return;
  }

  const normalizedUser = { ...auth, role: normalizeRole(auth.role) };

  setUser(normalizedUser);

  if (normalizedUser.mustChangePassword === true) {
  router.replace("/change-password");
  return;
  }

  const normalizedRole = normalizeRole(normalizedUser.role);

  if (normalizedRole === "TENANT") {
  loadTenantDashboard();
  } else if (isOperationalOfficerRole(normalizedRole)) {
  loadOfficerDashboard();
  } else {
  loadDashboard();
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  useEffect(() => {
  if (!user) return;

  const normalizedRole = normalizeRole(user.role);
  const timer = window.setInterval(() => {
  if (normalizedRole === "TENANT") {
  loadTenantDashboard();
  } else if (isOperationalOfficerRole(normalizedRole)) {
  loadOfficerDashboard();
  } else {
  loadDashboard(true);
  }
  }, 30000);

  return () => window.clearInterval(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  async function loadDashboard(silent = false) {
  if (!silent) {
  setLoading(true);
  setNotice(null);
  }

  try {
  const data = await apiFetch<DashboardOverview>("/dashboard/overview");
  setOverview(data || emptyOverview);
  setLastUpdated(new Date());
  } catch (error) {
  console.error(error);
  if (!silent) setNotice("Failed to load dashboard analytics.");
  } finally {
  if (!silent) setLoading(false);
  }
  }

  async function loadTenantDashboard() {
  setLoading(true);
  setNotice(null);

  try {
  const data = await apiFetch<TenantOverview>("/dashboard/tenant-overview");
  setTenantOverview(data || emptyTenantOverview);
  setLastUpdated(new Date());
  } catch (error) {
  console.error(error);
  setTenantOverview(emptyTenantOverview);
  setNotice("Failed to load tenant dashboard overview.");
  } finally {
  setLoading(false);
  }
  }

  async function loadOfficerDashboard() {
  setLoading(true);
  setNotice(null);

  try {
  const data =
  await apiFetch<OfficerWorkbenchResponse>("/officer-workbench");
  setOfficerWorkbench(data || emptyOfficerWorkbench);
  setLastUpdated(new Date());
  } catch (error) {
  console.error(error);
  setOfficerWorkbench(emptyOfficerWorkbench);
  setNotice("Failed to load officer operational dashboard.");
  } finally {
  setLoading(false);
  }
  }

  const title = useMemo(() => {
  if (role === "TENANT") return "Tenant Dashboard";
  if (role === "LANDLORD") return "Landlord Dashboard";
  if (isOperationalOfficerRole(role)) return "Officer Operations Dashboard";
  if (role === "FINANCE_OFFICER") return "Finance & Revenue Dashboard";
  if (role === "COMPLIANCE_OFFICER") return "Compliance Operations Dashboard";
  if (role === "INSPECTOR" || role === "FIELD_OFFICER")
  return "Field Operations Dashboard";
  return "Analytics Dashboard";
  }, [role]);

  const national = overview.national || {};
  const revenue = overview.revenue || overview.finance || {};
  const occupancy = overview.occupancy || {};
  const requests = overview.requests || {};
  const compliance = overview.compliance || {};
  const operations = overview.operations || {};
  const locations = overview.locations || {};

  const totalPaidAmount = n(
  revenue.totalPaidAmount ||
  revenue.totalRevenue ||
  revenue.grossRevenue ||
  revenue.grossAmount ||
  revenue.paidAmount,
  );

  const totalRentEconomy = n(
  revenue.totalRentAmount ||
  revenue.totalRentEconomy ||
  occupancy.monthlyRentEconomy ||
  revenue.rentAmount,
  );

  const withholdingTax = n(
  revenue.withholdingTax || revenue.estimatedWithholdingTax,
  );
  const tpomsLevy = n(revenue.tpomsLevy || revenue.governmentLevy);
  const councilLevy = n(revenue.councilLevy);
  const landlordNet = n(revenue.landlordNet);
  const totalPublicCollection = n(
  revenue.totalPublicCollection || withholdingTax + councilLevy,
  );

  const properties = n(national.properties || overview.core?.properties);
  const units = n(national.units || overview.core?.units);
  const occupiedUnits = n(national.occupiedUnits || occupancy.occupiedUnits);
  const availableUnits = n(
  national.availableUnits ||
  occupancy.availableUnits ||
  overview.core?.availableUnits,
  );
  const otherUnits = n(
  national.otherUnits ||
  occupancy.otherUnits ||
  Math.max(0, units - occupiedUnits - availableUnits),
  );
  const tenants = n(national.tenants || overview.core?.tenants);
  const landlords = n(national.landlords || overview.core?.landlords);
  const activeOccupancy = n(
  occupancy.active || occupancy.current || overview.core?.activeOccupancy,
  );

  const occupancyRate = n(
  occupancy.occupancyRate ||
  national.occupancyRate ||
  percent(occupiedUnits, units),
  );
  const vacancyRate = n(
  occupancy.vacancyRate ||
  national.vacancyRate ||
  percent(availableUnits, units),
  );
  const otherInventoryRate = n(
  occupancy.otherInventoryRate ||
  national.otherInventoryRate ||
  percent(otherUnits, units),
  );
  const paymentCompletionRate = n(
  revenue.paymentCompletionRate ||
  percent(n(revenue.paidPayments), n(revenue.totalPayments)),
  );
  const totalPaymentTransactions = n(revenue.totalPayments || revenue.payments);
  const paidPaymentTransactions = n(
  revenue.paidPayments || revenue.successfulPayments || revenue.payments,
  );
  const pendingPaymentTransactions = n(revenue.pendingPayments);
  const otherPaymentTransactions = n(
  revenue.otherPayments ||
  revenue.failedPayments ||
  Math.max(
  0,
  totalPaymentTransactions - paidPaymentTransactions - pendingPaymentTransactions,
  ),
  );
  const requestApprovalRate = n(
  requests.approvalRate || percent(n(requests.approved), n(requests.total)),
  );
  const complianceScore = n(compliance.complianceScore || 0);

  const monthlyRows = normalizeMonthlyRows(
  overview.trends?.monthlyRevenue || [],
  );
  const revenueRangeOptions = buildRevenueRangeOptions(monthlyRows);
  const selectedMonthlyRows = filterMonthlyRows(monthlyRows, revenueRange);
  const revenuePeriodLabel = revenuePeriod(monthlyRows);
  const selectedRevenuePeriodLabel = revenuePeriod(selectedMonthlyRows);
  const councilKpis = buildCouncilKpiRows(
  overview.trends?.councilOccupancy || [],
  overview.trends?.councilCollections || [],
  );
  const councilFilterOptions = buildCouncilFilterOptions(councilKpis);
  const visibleCouncilKpis = filterCouncilKpiRows(councilKpis, councilFilter);
  const smartDashboardAlerts = useMemo(
  () => buildSmartDashboardAlerts(overview),
  [overview],
  );
  const strongestMonth = strongestRevenueMonth(monthlyRows);
  const publicCollectionShare = percent(
  totalPublicCollection,
  totalRentEconomy || totalPaidAmount,
  );
  const modules = normalizeModules(overview.modules || [], {
  properties,
  requestsTotal: n(requests.total || overview.core?.rentalRequests),
  requestApprovalRate,
  activeOccupancy,
  occupancyRate,
  payments: n(revenue.totalPayments || revenue.payments),
  paymentCompletionRate,
  complianceAlerts: n(compliance.activeAlerts || compliance.complianceAlerts),
  highPriorityAlerts: n(compliance.highPriorityAlerts),
  });

  const filteredModules = modules.filter((item) =>
  `${item.module} ${item.type} ${item.status}`
  .toLowerCase()
  .includes(tableSearch.toLowerCase()),
  );

  function dismissSmartAlert(alert: DashboardToastAlert) {
  setDismissedDashboardAlerts((current) => ({
  ...current,
  [alert.id]: alert.signature,
  }));
  }

  function exportDashboardSnapshot() {
  const generatedAt = new Date();
  const lines: string[][] = [];

  lines.push(["TPOMIS Dashboard Export"]);
  lines.push(["Generated At", generatedAt.toLocaleString()]);
  lines.push(["Refresh Mode", "Live auto-refresh every 30 seconds"]);
  lines.push([]);

  lines.push(["Executive KPI", "Compact Value", "Exact Amount"]);
  lines.push([
  "Rent Economy",
  compactMoney(totalRentEconomy || totalPaidAmount),
  String(totalRentEconomy || totalPaidAmount),
  ]);
  lines.push([
  "WHT 10%",
  compactMoney(withholdingTax),
  String(withholdingTax),
  ]);
  lines.push([
  "Levy 40%",
  compactMoney(councilLevy),
  String(councilLevy),
  ]);
  lines.push([
  "Public Collection",
  compactMoney(totalPublicCollection),
  String(totalPublicCollection),
  ]);
  lines.push([
  "Active Occupancy",
  String(activeOccupancy),
  String(activeOccupancy),
  ]);
  lines.push([
  "Pending Requests",
  String(n(requests.pending || overview.core?.pendingRequests)),
  String(n(requests.pending || overview.core?.pendingRequests)),
  ]);
  lines.push([]);

  lines.push(["Monthly Revenue Trend"]);
  lines.push([
  "Month",
  "Rent Economy",
  "WHT 10%",
  "Levy 40%",
  "Public Collection",
  ]);
  monthlyRows.forEach((row) => {
  const rent = n(row.totalRentAmount || row.totalPaidAmount);
  const wht = n(row.withholdingTax);
  const levy = n(row.councilLevy);
  const publicCollection = n(row.totalPublicCollection) || wht + levy;
  lines.push([
  row.year ? `${row.month} ${row.year}` : row.month,
  String(rent),
  String(wht),
  String(levy),
  String(publicCollection),
  ]);
  });
  lines.push([]);

  lines.push(["Council Performance"]);
  lines.push([
  "Council",
  "Properties",
  "Units",
  "Occupied",
  "Available",
  "Occupancy Rate",
  "Rent Economy",
  "WHT 10%",
  "Levy 40%",
  "Public Collection",
  "Alerts",
  ]);
  councilKpis.forEach((row) => {
  const levy = n(row.councilLevy);
  const publicCollection = n(row.totalPublicCollection) || n(row.withholdingTax) + levy;
  lines.push([
  row.label,
  String(n(row.properties)),
  String(n(row.units)),
  String(n(row.occupiedUnits)),
  String(n(row.availableUnits)),
  `${n(row.occupancyRate)}%`,
  String(n(row.totalRentAmount)),
  String(n(row.withholdingTax)),
  String(levy),
  String(publicCollection),
  String(n(row.alerts)),
  ]);
  });
  lines.push([]);

  lines.push(["Operational Modules"]);
  lines.push(["Module", "Type", "Count", "Status", "Health", "Path"]);
  modules.forEach((row) => {
  lines.push([
  row.module,
  row.type,
  String(row.count),
  row.status,
  row.health,
  row.path,
  ]);
  });

  const csv = lines.map((row) => row.map(csvCell).join(",")).join("\n");
  const fileName = `tpoms-dashboard-export-${generatedAt.toISOString().slice(0, 10)}.csv`;
  downloadCsv(fileName, csv);
  }

  if (!user) {
  return (
  <main className="flex min-h-screen items-center justify-center bg-[#191919] text-white">
  Loading...
      </main>
  );
  }

  if (role === "TENANT") {
  return (
  <TpomsAppShell
  user={user}
  activePath="/dashboard"
  title="Tenant Dashboard"
  subtitle="Home > Tenant portal - Personal occupancy, requests and payments"
  actions={
  <div className="flex flex-wrap items-center gap-3">
  <button
  onClick={() => router.push("/change-password")}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#252525] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[#303030]" > <KeyRound size={16} />
  Change Password
  </button>

  <button
  onClick={loadTenantDashboard}
  disabled={loading}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:scale-[1.02] hover:bg-[#0b828c] disabled:opacity-60" > <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
  {loading ? "Refreshing..." : "Refresh"}
  </button>
  </div>
  } > <TenantDashboard
  user={user}
  overview={tenantOverview}
  notice={notice}
  loading={loading}
  routerPush={(path) => router.push(path)}
  refresh={loadTenantDashboard}
  />
  </TpomsAppShell>
  );
  }

  if (isOperationalOfficerRole(role)) {
  return (
  <TpomsAppShell
  user={user}
  activePath="/dashboard"
  title="Officer Operations Dashboard"
  subtitle={`Home > Officer operations - ${role}`}
  actions={
  <div className="flex flex-wrap items-center gap-3">
  <button
  onClick={() => router.push("/officer-workbench")}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#252525] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[#303030]" > <ListChecks size={16} />
  Open Workbench
  </button>

  <button
  onClick={loadOfficerDashboard}
  disabled={loading}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:scale-[1.02] hover:bg-[#0b828c] disabled:opacity-60" > <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
  {loading ? "Refreshing..." : "Refresh"}
  </button>
  </div>
  } > <OfficerOperationsDashboard
  data={officerWorkbench}
  notice={notice}
  loading={loading}
  role={role}
  routerPush={(path) => router.push(path)}
  />
  </TpomsAppShell>
  );
  }

  return (
  <TpomsAppShell
  user={user}
  activePath="/dashboard"
  title={title}
  subtitle={`Home > Analytics - ${role}`}
  actions={
  <DashboardActionToolbar
  loading={loading}
  lastUpdated={lastUpdated}
  onRefresh={() => loadDashboard()}
  onExport={exportDashboardSnapshot}
  />
  } > <div className="space-y-6">
  <DashboardSmartToastStack
  alerts={smartDashboardAlerts}
  dismissed={dismissedDashboardAlerts}
  onDismiss={dismissSmartAlert}
  routerPush={(path) => router.push(path)}
  />

  {notice && (
  <div className="rounded-[18px] bg-red-500/10 px-5 py-4 text-sm font-bold text-red-300 ring-1 ring-red-500/20">
  {notice}
  </div>
  )}

  {role === "LANDLORD" ? (
  <LandlordProductionDashboard
  overview={overview}
  monthlyRows={selectedMonthlyRows}
  revenueRange={revenueRange}
  revenueRangeOptions={revenueRangeOptions}
  onRevenueRangeChange={setRevenueRange}
  totalPaidAmount={totalPaidAmount}
  totalRentEconomy={totalRentEconomy || totalPaidAmount}
  withholdingTax={withholdingTax}
  tpomsLevy={tpomsLevy}
  councilLevy={councilLevy}
  properties={properties}
  units={units}
  occupiedUnits={occupiedUnits}
  availableUnits={availableUnits}
  activeOccupancy={activeOccupancy}
  occupancyRate={occupancyRate}
  vacancyRate={vacancyRate}
  paymentCompletionRate={paymentCompletionRate}
  totalPayments={totalPaymentTransactions}
  paidPayments={paidPaymentTransactions}
  pendingPayments={pendingPaymentTransactions}
  otherPayments={otherPaymentTransactions}
  totalRequests={n(requests.total || overview.core?.rentalRequests)}
  pendingRequests={n(
  requests.pending || overview.core?.pendingRequests,
  )}
  approvedRequests={n(requests.approved)}
  activeAlerts={n(
  compliance.activeAlerts || compliance.complianceAlerts,
  )}
  activeInspections={n(operations.activeInspections)}
  routerPush={(path) => router.push(path)}
  />
  ) : (
  <>
  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
  <ExecutiveTopKpi
  title="Payment Stats"
  value={paidPaymentTransactions.toLocaleString()}
  detail={`${totalPaymentTransactions.toLocaleString()} total transactions`}
  badge={`${paymentCompletionRate}% paid`}
  tone="cyan"
  icon={<CreditCard size={18} />}
  onClick={() => router.push("/payments-tax")}
  />

  <ExecutiveTopKpi
  title="Pending Requests"
  value={n(
  requests.pending || overview.core?.pendingRequests,
  ).toLocaleString()}
  detail={`${n(requests.total || overview.core?.rentalRequests).toLocaleString()} rental requests`}
  badge="Review queue"
  tone="orange"
  icon={<ListChecks size={18} />}
  onClick={() => router.push("/rental-requests")}
  />

  <ExecutiveTopKpi
  title="Active Occupancy"
  value={activeOccupancy.toLocaleString()}
  detail={`${occupiedUnits.toLocaleString()} occupied units`}
  badge={`${occupancyRate}% occupancy`}
  tone="green"
  icon={<Home size={18} />}
  onClick={() => router.push("/occupancy")}
  />

  <ExecutiveTopKpi
  title="Public Collection"
  value={compactMoney(totalPublicCollection)}
  detail={money(totalPublicCollection)}
  badge={`${publicCollectionShare}% capture`}
  tone="blue"
  icon={<Wallet size={18} />}
  onClick={() => router.push("/payments-tax")}
  />
  </section>

  <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
  <GovernmentRevenueLiveChartCard
  rentEconomy={totalRentEconomy || totalPaidAmount}
  withholdingTax={withholdingTax}
  levy={councilLevy}
  publicCollection={totalPublicCollection}
  rows={selectedMonthlyRows}
  selected={revenueRange}
  options={revenueRangeOptions}
  onChange={setRevenueRange}
  lastUpdated={lastUpdated}
  />

  <MostPerformingCouncilsCard
  rows={visibleCouncilKpis}
  selectedCouncil={councilFilter}
  councilOptions={councilFilterOptions}
  onCouncilChange={setCouncilFilter}
  />
  </section>

  <section>
  <CouncilPerformanceCard rows={visibleCouncilKpis} />
  </section>

  <section>
  <OperationalReviewCard
  occupancyRate={occupancyRate}
  vacancyRate={vacancyRate}
  paymentCompletionRate={paymentCompletionRate}
  complianceScore={complianceScore}
  occupiedUnits={occupiedUnits}
  availableUnits={availableUnits}
  otherUnits={otherUnits}
  otherInventoryRate={otherInventoryRate}
  activeAlerts={n(
  compliance.activeAlerts || compliance.complianceAlerts,
  )}
  activeInspections={n(operations.activeInspections)}
  />
  </section>

  <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
  <OperationalMiniCard
  title="Property Stock"
  subtitle="Registry stock"
  icon={<Building2 size={18} />}
  path="/properties"
  rows={[
  ["Properties", properties],
  ["Units", units],
  ["Available", availableUnits],
  ]}
  routerPush={(path) => router.push(path)}
  />

  <OperationalMiniCard
  title="Request Pipeline"
  subtitle="Request flow"
  icon={<ListChecks size={18} />}
  path="/rental-requests"
  rows={[
  ["Total", n(requests.total || overview.core?.rentalRequests)],
  ["Approved", n(requests.approved)],
  [
  "Pending",
  n(requests.pending || overview.core?.pendingRequests),
  ],
  ]}
  routerPush={(path) => router.push(path)}
  />

  <OperationalMiniCard
  title="Payment Health"
  subtitle="Payment status"
  icon={<CreditCard size={18} />}
  path="/payments-tax"
  rows={[
  ["Total", totalPaymentTransactions],
  ["Paid", paidPaymentTransactions],
  ["Pending", pendingPaymentTransactions],
  ["Other", otherPaymentTransactions],
  ]}
  routerPush={(path) => router.push(path)}
  />

  <OperationalMiniCard
  title="Compliance Resolution"
  subtitle="Compliance workload"
  icon={<ShieldAlert size={18} />}
  path="/compliance-alerts"
  rows={[
  [
  "Active Alerts",
  n(compliance.activeAlerts || compliance.complianceAlerts),
  ],
  ["High Risk", n(compliance.highPriorityAlerts)],
  ["Inspections", n(operations.activeInspections)],
  ]}
  routerPush={(path) => router.push(path)}
  />
  </section>

  <div className="pt-1">
  <TpomsDataTable<ModuleRowData>
  title="Operational Modules"
  subtitle="Live counters and module status."
  columns={[
  {
  key: "module",
  title: "Module",
  render: (row) => (
  <span className="font-black text-white">
  {row.module}
  </span>
  ),
  },
  { key: "type", title: "Type" },
  {
  key: "count",
  title: "Count",
  render: (row) => (
  <span className="font-black text-white">
  {row.count.toLocaleString()}
  </span>
  ),
  },
  {
  key: "status",
  title: "Status",
  render: (row) => <StatusBadge status={row.status} />,
  },
  { key: "health", title: "Health" },
  {
  key: "action",
  title: "Action",
  align: "right",
  render: (row) => (
  <button
  onClick={() => router.push(row.path)}
  className="rounded-[12px] border border-white/[0.05] bg-[#252525] px-4 py-2 text-xs font-black text-[#12d7e6] transition hover:bg-[#0d919c]/15" > Open
  </button>
  ),
  },
  ]}
  data={filteredModules}
  search={tableSearch}
  onSearch={setTableSearch}
  page={1}
  totalPages={1}
  totalItems={filteredModules.length}
  />
  </div>
  </>
  )}
  </div>
  </TpomsAppShell>
  );
}

function LandlordProductionDashboard({
  overview,
  monthlyRows,
  revenueRange,
  revenueRangeOptions,
  onRevenueRangeChange,
  totalPaidAmount,
  totalRentEconomy,
  withholdingTax,
  tpomsLevy,
  councilLevy,
  properties,
  units,
  occupiedUnits,
  availableUnits,
  activeOccupancy,
  occupancyRate,
  vacancyRate,
  paymentCompletionRate,
  totalPayments,
  paidPayments,
  pendingPayments,
  otherPayments,
  totalRequests,
  pendingRequests,
  approvedRequests,
  activeAlerts,
  activeInspections,
  routerPush,
}: {
  overview: DashboardOverview;
  monthlyRows: MonthlyRevenueRow[];
  revenueRange: string;
  revenueRangeOptions: { label: string; value: string }[];
  onRevenueRangeChange: (value: string) => void;
  totalPaidAmount: number;
  totalRentEconomy: number;
  withholdingTax: number;
  tpomsLevy: number;
  councilLevy: number;
  properties: number;
  units: number;
  occupiedUnits: number;
  availableUnits: number;
  activeOccupancy: number;
  occupancyRate: number;
  vacancyRate: number;
  paymentCompletionRate: number;
  totalPayments: number;
  paidPayments: number;
  pendingPayments: number;
  otherPayments: number;
  totalRequests: number;
  pendingRequests: number;
  approvedRequests: number;
  activeAlerts: number;
  activeInspections: number;
  routerPush: (path: string) => void;
}) {
  const landlordCollection = totalPaidAmount || totalRentEconomy;
  const publicDeductions = withholdingTax + councilLevy;
  const requestCompletionRate = percent(approvedRequests, totalRequests);
  const portfolioReadinessRate = percent(availableUnits + occupiedUnits, units);
  const attentionItems = pendingRequests + activeAlerts + pendingPayments;

  const landlordModules: ModuleRowData[] = [
  {
  id: "landlord-properties",
  module: "My Properties",
  type: "Portfolio",
  count: properties,
  status: "Active",
  roi: "",
  health: `${portfolioReadinessRate}%`,
  path: "/properties",
  },
  {
  id: "landlord-requests",
  module: "Rental Requests",
  type: "Approval",
  count: totalRequests,
  status: pendingRequests > 0 ? "Pending" : "Active",
  roi: "",
  health: `${requestCompletionRate}%`,
  path: "/rental-requests",
  },
  {
  id: "landlord-occupancy",
  module: "Occupancy Registry",
  type: "Active Tenancy",
  count: activeOccupancy || occupiedUnits,
  status: "Active",
  roi: "",
  health: `${occupancyRate}%`,
  path: "/occupancy",
  },
  {
  id: "landlord-payments",
  module: "Payments & Tax",
  type: "Revenue",
  count: totalPayments,
  status: pendingPayments > 0 ? "Pending" : "Active",
  roi: "",
  health: `${paymentCompletionRate}%`,
  path: "/payments-tax",
  },
  {
  id: "landlord-messages",
  module: "Messages & Notices",
  type: "Tenant Communication",
  count: n(
  (overview.operations || {}).messages ||
  (overview.operations || {}).notifications ||
  0,
  ),
  status: "Active",
  roi: "",
  health: attentionItems > 0 ? "Review" : "Clear",
  path: "/messages",
  },
  ];

  return (
  <div className="space-y-6">
  <section className="overflow-hidden rounded-[24px] bg-[#101615] p-5 ring-1 ring-white/[0.055]">
  <div className="relative grid gap-5 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(13,145,156,0.22),transparent_38%)]" />
  <div className="relative z-10">
  <div className="inline-flex items-center gap-2 rounded-full bg-[#0d919c]/15 px-3 py-2 text-[10px] font-black uppercase tracking-[0.18em] text-[#12d7e6]">
  <ShieldCheck size={14} />
  Landlord portfolio mode
  </div>
  <h2 className="mt-4 max-w-3xl text-[26px] font-black leading-tight text-white md:text-[32px]">
  Private landlord dashboard focused on your properties, requests,
  collections and active tenancies.
  </h2>
  <p className="mt-3 max-w-3xl text-sm leading-7 text-[#9ca3af]">
  National intelligence, council performance and cross-landlord
  comparisons are hidden from landlord users. This view is strictly
  scoped to the authenticated landlord portfolio.
  </p>
  </div>

  <div className="relative z-10 grid grid-cols-2 gap-3">
  <LandlordScopeSignal label="Scope" value="My portfolio only" />
  <LandlordScopeSignal
  label="Data visibility"
  value="Private records"
  />
  <LandlordScopeSignal
  label="Approval queue"
  value={`${pendingRequests} pending`}
  />
  <LandlordScopeSignal
  label="Attention items"
  value={`${attentionItems} review`}
  />
  </div>
  </div>
  </section>

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
  <ExecutiveTopKpi
  title="My Paid Transactions"
  value={paidPayments.toLocaleString()}
  detail={`${totalPayments.toLocaleString()} portfolio transactions`}
  badge={`${paymentCompletionRate}% paid`}
  tone="cyan"
  icon={<CreditCard size={18} />}
  onClick={() => routerPush("/payments-tax")}
  />

  <ExecutiveTopKpi
  title="Pending Requests"
  value={pendingRequests.toLocaleString()}
  detail={`${totalRequests.toLocaleString()} tenant requests`}
  badge="Review queue"
  tone="orange"
  icon={<ListChecks size={18} />}
  onClick={() => routerPush("/rental-requests")}
  />

  <ExecutiveTopKpi
  title="Occupied Units"
  value={(activeOccupancy || occupiedUnits).toLocaleString()}
  detail={`${availableUnits.toLocaleString()} available units`}
  badge={`${occupancyRate}% occupancy`}
  tone="green"
  icon={<Home size={18} />}
  onClick={() => routerPush("/occupancy")}
  />

  <ExecutiveTopKpi
  title="My Rent Collection"
  value={compactMoney(landlordCollection)}
  detail={money(landlordCollection)}
  badge="Landlord scoped"
  tone="blue"
  icon={<Wallet size={18} />}
  onClick={() => routerPush("/payments-tax")}
  />
  </section>

  <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.05fr_0.95fr]">
  <LandlordRevenueTrendCard
  rows={monthlyRows}
  selected={revenueRange}
  options={revenueRangeOptions}
  onChange={onRevenueRangeChange}
  landlordCollection={landlordCollection}
  publicDeductions={publicDeductions}
  />

  <LandlordPortfolioPerformanceCard
  properties={properties}
  units={units}
  occupiedUnits={occupiedUnits}
  availableUnits={availableUnits}
  occupancyRate={occupancyRate}
  vacancyRate={vacancyRate}
  totalRequests={totalRequests}
  pendingRequests={pendingRequests}
  approvedRequests={approvedRequests}
  paymentCompletionRate={paymentCompletionRate}
  activeAlerts={activeAlerts}
  routerPush={routerPush}
  />
  </section>

  <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
  <OperationalMiniCard
  title="Property Stock"
  subtitle="My registered portfolio"
  icon={<Building2 size={18} />}
  path="/properties"
  rows={[
  ["Properties", properties],
  ["Units", units],
  ["Available", availableUnits],
  ]}
  routerPush={routerPush}
  />

  <OperationalMiniCard
  title="Request Pipeline"
  subtitle="Tenant approval flow"
  icon={<ListChecks size={18} />}
  path="/rental-requests"
  rows={[
  ["Total", totalRequests],
  ["Approved", approvedRequests],
  ["Pending", pendingRequests],
  ]}
  routerPush={routerPush}
  />

  <OperationalMiniCard
  title="Payment Health"
  subtitle="My payment records"
  icon={<CreditCard size={18} />}
  path="/payments-tax"
  rows={[
  ["Total", totalPayments],
  ["Paid", paidPayments],
  ["Pending", pendingPayments],
  ["Other", otherPayments],
  ]}
  routerPush={routerPush}
  />

  <OperationalMiniCard
  title="Handover & Notices"
  subtitle="Occupancy movement"
  icon={<MessageSquare size={18} />}
  path="/occupancy"
  rows={[
  ["Occupied", activeOccupancy || occupiedUnits],
  ["Vacant", availableUnits],
  ["Inspections", activeInspections],
  ]}
  routerPush={routerPush}
  />
  </section>

  <div className="pt-1">
  <TpomsDataTable<ModuleRowData>
  title="Landlord Portfolio Modules"
  subtitle="Only landlord-owned records are counted in this dashboard. National and council performance data is restricted."
  columns={[
  {
  key: "module",
  title: "Module",
  render: (row) => (
  <span className="font-black text-white">{row.module}</span>
  ),
  },
  { key: "type", title: "Type" },
  {
  key: "count",
  title: "Count",
  render: (row) => (
  <span className="font-black text-white">
  {row.count.toLocaleString()}
  </span>
  ),
  },
  {
  key: "status",
  title: "Status",
  render: (row) => <StatusBadge status={row.status} />,
  },
  { key: "health", title: "Health" },
  {
  key: "action",
  title: "Action",
  align: "right",
  render: (row) => (
  <button
  onClick={() => routerPush(row.path)}
  className="rounded-[12px] border border-white/[0.05] bg-[#252525] px-4 py-2 text-xs font-black text-[#12d7e6] transition hover:bg-[#0d919c]/15" > Open
  </button>
  ),
  },
  ]}
  data={landlordModules}
  page={1}
  totalPages={1}
  totalItems={landlordModules.length}
  />
  </div>

  <WorkflowProgressCard
  {...buildLandlordWorkflow(overview)}
  icon={workflowIcons.landlord}
  onAction={routerPush}
  />
  </div>
  );
}

function LandlordScopeSignal({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
  <div className="rounded-[18px] bg-black/25 p-4 ring-1 ring-white/[0.055]">
  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#71828a]">
  {label}
  </p>
  <p className="mt-2 text-sm font-black text-white">{value}</p>
  </div>
  );
}

function LandlordRevenueTrendCard({
  rows,
  selected,
  options,
  onChange,
  landlordCollection,
  publicDeductions,
}: {
  rows: MonthlyRevenueRow[];
  selected: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
  landlordCollection: number;
  publicDeductions: number;
}) {
  return (
  <section className="rounded-[24px] bg-[#111111] p-5 ring-1 ring-white/[0.055]">
  <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
  <div>
  <h2 className="text-[18px] font-black text-[#d7dddb]">
  My Rental Revenue Trend
  </h2>
  <p className="mt-1 text-xs font-bold text-[#74838a]">
  Landlord-scoped rent, WHT and levy movement.
  </p>
  </div>

  <select
  value={selected}
  onChange={(event) => onChange(event.target.value)}
  className="h-10 rounded-[12px] border border-white/[0.08] bg-[#161616] px-4 text-sm font-bold text-white outline-none transition hover:bg-[#1b1b1b] focus:border-[#12d7e6]/45" > {options.map((option) => (
  <option key={option.value} value={option.value}>
  {option.label}
  </option>
  ))}
  </select>
  </div>

  <div className="mb-4 grid grid-cols-2 gap-3">
  <LiveChartMetric
  label="Collected Rent"
  value={landlordCollection}
  tone="cyan"
  />
  <LiveChartMetric
  label="Tax / Levy Trail"
  value={publicDeductions}
  tone="green"
  />
  </div>

  <div className="rounded-[20px] bg-[#121212] p-3 ring-1 ring-white/[0.03]">
  <ApexUrbanRevenueAreaChart rows={rows} />
  </div>
  </section>
  );
}

function LandlordPortfolioPerformanceCard({
  properties,
  units,
  occupiedUnits,
  availableUnits,
  occupancyRate,
  vacancyRate,
  totalRequests,
  pendingRequests,
  approvedRequests,
  paymentCompletionRate,
  activeAlerts,
  routerPush,
}: {
  properties: number;
  units: number;
  occupiedUnits: number;
  availableUnits: number;
  occupancyRate: number;
  vacancyRate: number;
  totalRequests: number;
  pendingRequests: number;
  approvedRequests: number;
  paymentCompletionRate: number;
  activeAlerts: number;
  routerPush: (path: string) => void;
}) {
  return (
  <section className="rounded-[24px] bg-[#111111] p-5 ring-1 ring-white/[0.055]">
  <div className="mb-5 flex items-center justify-between gap-4">
  <div>
  <h2 className="text-xl font-black text-[#d7dddb]">
  My Portfolio Performance
  </h2>
  <p className="mt-1 text-xs text-[#89989d]">
  Private landlord portfolio indicators, not council rankings.
  </p>
  </div>
  <span className="rounded-[12px] bg-[#0d919c]/15 px-3 py-1 text-[11px] font-black text-[#12d7e6]">
  Scoped
  </span>
  </div>

  <div className="space-y-5">
  <Progress label="Occupancy" value={occupancyRate} color="#0d919c" />
  <Progress label="Vacancy" value={vacancyRate} color="#ff815e" />
  <Progress
  label="Payment Confirmation"
  value={paymentCompletionRate}
  color="#59c86b"
  />
  <Progress
  label="Request Completion"
  value={percent(approvedRequests, totalRequests)}
  color="#fedb33"
  />
  </div>

  <div className="mt-6 grid grid-cols-2 gap-3">
  <InfoBox label="Properties" value={properties} />
  <InfoBox label="Units" value={units} />
  <InfoBox label="Occupied" value={occupiedUnits} />
  <InfoBox label="Available" value={availableUnits} />
  </div>

  <div className="mt-5 grid gap-3">
  <LandlordActionRow
  label="Review pending tenant requests"
  value={`${pendingRequests} pending`}
  path="/rental-requests"
  routerPush={routerPush}
  />
  <LandlordActionRow
  label="Monitor compliance follow-up"
  value={`${activeAlerts} alert(s)`}
  path="/compliance-alerts"
  routerPush={routerPush}
  />
  </div>
  </section>
  );
}

function LandlordActionRow({
  label,
  value,
  path,
  routerPush,
}: {
  label: string;
  value: string;
  path: string;
  routerPush: (path: string) => void;
}) {
  return (
  <button
  onClick={() => routerPush(path)}
  className="flex items-center justify-between gap-4 rounded-[16px] bg-[#181818] p-4 text-left ring-1 ring-white/[0.045] transition hover:bg-[#202020]" > <span className="text-sm font-bold text-[#d7dddb]">{label}</span>
  <span className="rounded-full bg-[#0d919c]/15 px-3 py-1 text-xs font-black text-[#12d7e6]">
  {value}
  </span>
  </button>
  );
}


function buildSmartDashboardAlerts(overview: DashboardOverview): DashboardToastAlert[] {
  const national = overview.national || {};
  const revenue = overview.revenue || overview.finance || {};
  const requests = overview.requests || {};
  const compliance = overview.compliance || {};
  const operations = overview.operations || {};
  const core = overview.core || {};

  const pendingRequests = n(requests.pending || core.pendingRequests);
  const pendingPayments = n(revenue.pendingPayments);
  const pendingProperties = n(national.pendingProperties);
  const highPriorityAlerts = n(compliance.highPriorityAlerts);
  const activeAlerts = n(compliance.activeAlerts || compliance.complianceAlerts);
  const activeInspections = n(operations.activeInspections);
  const pendingNotifications = n(operations.pendingNotifications);

  const alerts: DashboardToastAlert[] = [];

  if (pendingRequests > 0) {
  alerts.push({
  id: "pending-rental-requests",
  signature: `pending-rental-requests:${pendingRequests}`,
  title: `${pendingRequests.toLocaleString()} rental request${pendingRequests === 1 ? "" : "s"} pending`,
  message:
  "Tenants are waiting for review, landlord decision or registry clearance action.",
  count: pendingRequests,
  actionLabel: "View requests",
  path: "/rental-requests",
  tone: "warning",
  priority: 100,
  icon: <ListChecks size={18} />,
  });
  }

  if (pendingPayments > 0) {
  alerts.push({
  id: "pending-payments",
  signature: `pending-payments:${pendingPayments}`,
  title: `${pendingPayments.toLocaleString()} payment confirmation${pendingPayments === 1 ? "" : "s"} pending`,
  message:
  "Payment records need confirmation before occupancy activation and revenue reconciliation.",
  count: pendingPayments,
  actionLabel: "Open payments",
  path: "/payments-tax",
  tone: "critical",
  priority: 95,
  icon: <CreditCard size={18} />,
  });
  }

  if (pendingProperties > 0) {
  alerts.push({
  id: "pending-property-approvals",
  signature: `pending-property-approvals:${pendingProperties}`,
  title: `${pendingProperties.toLocaleString()} propert${pendingProperties === 1 ? "y" : "ies"} pending approval`,
  message:
  "Property and unit verification queues should be reviewed before public publishing.",
  count: pendingProperties,
  actionLabel: "Review properties",
  path: "/properties",
  tone: "info",
  priority: 75,
  icon: <HousePlus size={18} />,
  });
  }

  if (highPriorityAlerts > 0 || activeAlerts > 0) {
  const alertCount = highPriorityAlerts || activeAlerts;
  alerts.push({
  id: "compliance-alerts",
  signature: `compliance-alerts:${alertCount}`,
  title:
  highPriorityAlerts > 0
  ? `${highPriorityAlerts.toLocaleString()} high-priority compliance alert${highPriorityAlerts === 1 ? "" : "s"}`
  : `${activeAlerts.toLocaleString()} open compliance alert${activeAlerts === 1 ? "" : "s"}`,
  message:
  highPriorityAlerts > 0
  ? "Critical compliance issues require officer assignment, inspection or escalation."
  : "Open compliance alerts are waiting for operational review.",
  count: alertCount,
  actionLabel: "Open alerts",
  path: "/compliance-alerts",
  tone: highPriorityAlerts > 0 ? "critical" : "warning",
  priority: highPriorityAlerts > 0 ? 90 : 60,
  icon: <ShieldAlert size={18} />,
  });
  }

  if (activeInspections > 0) {
  alerts.push({
  id: "active-inspections",
  signature: `active-inspections:${activeInspections}`,
  title: `${activeInspections.toLocaleString()} inspection${activeInspections === 1 ? "" : "s"} in progress`,
  message:
  "Field verification work is active and should be monitored from the inspection module.",
  count: activeInspections,
  actionLabel: "View inspections",
  path: "/inspections",
  tone: "info",
  priority: 50,
  icon: <ShieldCheck size={18} />,
  });
  }

  if (pendingNotifications > 0) {
  alerts.push({
  id: "pending-notifications",
  signature: `pending-notifications:${pendingNotifications}`,
  title: `${pendingNotifications.toLocaleString()} notification${pendingNotifications === 1 ? "" : "s"} pending delivery`,
  message:
  "Some operational messages are still pending delivery or queue processing.",
  count: pendingNotifications,
  actionLabel: "Open notifications",
  path: "/notifications",
  tone: "info",
  priority: 40,
  icon: <Bell size={18} />,
  });
  }

  return alerts.sort((a, b) => b.priority - a.priority).slice(0, 4);
}

function DashboardSmartToastStack({
  alerts,
  dismissed,
  onDismiss,
  routerPush,
}: {
  alerts: DashboardToastAlert[];
  dismissed: Record<string, string>;
  onDismiss: (alert: DashboardToastAlert) => void;
  routerPush: (path: string) => void;
}) {
  const TOAST_DURATION_MS = 10000;
  const visibleAlerts = alerts
  .filter((alert) => dismissed[alert.id] !== alert.signature)
  .slice(0, 3);
  const visibleSignatureKey = visibleAlerts
  .map((alert) => alert.signature)
  .join("|");

  useEffect(() => {
  if (!visibleAlerts.length) return;

  const timers = visibleAlerts.map((alert) =>
  window.setTimeout(() => onDismiss(alert), TOAST_DURATION_MS),
  );

  return () => {
  timers.forEach((timer) => window.clearTimeout(timer));
  };
  }, [visibleSignatureKey]);

  if (!visibleAlerts.length) return null;

  return (
  <>
  <style>{`
  @keyframes tpomsToastIn {
  from { opacity: 0; transform: translate3d(10px, -8px, 0) scale(0.985); }
  to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
  }
  @keyframes tpomsToastTimer {
  from { width: 100%; }
  to { width: 0%; }
  }
  `}</style>

  <div className="pointer-events-none fixed right-4 top-24 z-[90] w-[min(390px,calc(100vw-28px))] space-y-2.5 xl:right-7">
  {visibleAlerts.map((alert) => {
  const tone = smartToastToneClasses(alert.tone);

  return (
  <div
  key={alert.signature}
  className={`pointer-events-auto overflow-hidden rounded-[20px] border ${tone.border} ${tone.card} shadow-[0_18px_50px_rgba(0,0,0,0.42)] ring-1 ring-white/[0.045] backdrop-blur-2xl`}
  style={{ animation: "tpomsToastIn 220ms ease-out both" }} > <div className="h-[2px] w-full bg-white/[0.04]">
  <div
  className={`h-full ${tone.bar}`}
  style={{
  animation: `tpomsToastTimer ${TOAST_DURATION_MS}ms linear forwards`,
  }}
  />
  </div>

  <div className="relative p-3.5">
  <div className="absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />

  <div className="flex gap-3">
  <div
  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[14px] ${tone.iconBg} ${tone.iconText}`} > {alert.icon}
  </div>

  <div className="min-w-0 flex-1">
  <div className="flex items-start justify-between gap-2">
  <h3 className="min-w-0 pr-2 text-[13px] font-black leading-5 text-white">
  {alert.title}
  </h3>

  <button
  type="button"
  onClick={() => onDismiss(alert)}
  className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-black leading-none text-slate-500 transition hover:bg-white/10 hover:text-white"
  aria-label="Dismiss alert" > x
  </button>
  </div>

  <p className="mt-1.5 line-clamp-2 text-[11px] font-semibold leading-[18px] text-[#a6b6b6]">
  {alert.message}
  </p>

  <div className="mt-3 flex items-center justify-between gap-2">
  <button
  type="button"
  onClick={() => routerPush(alert.path)}
  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-white transition hover:scale-[1.015] ${tone.button}`} > {alert.actionLabel}
  <ArrowRight size={12} />
  </button>

  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black ${tone.badge}`}>
  {alert.count.toLocaleString()} item{alert.count === 1 ? "" : "s"}
  </span>
  </div>
  </div>
  </div>
  </div>
  </div>
  );
  })}
  </div>
  </>
  );
}

function smartToastToneClasses(tone: DashboardToastTone) {
  if (tone === "critical") {
  return {
  card: "bg-[linear-gradient(135deg,rgba(24,12,13,0.90),rgba(4,11,12,0.84))]",
  border: "border-red-400/22",
  bar: "bg-gradient-to-r from-red-400/90 via-orange-300/80 to-transparent",
  iconBg: "bg-red-500/10 ring-1 ring-red-300/22",
  iconText: "text-red-200",
  button: "bg-red-500/14 ring-1 ring-red-300/20 hover:bg-red-500/22",
  badge: "bg-red-500/9 text-red-200 ring-1 ring-red-300/18",
  };
  }

  if (tone === "warning") {
  return {
  card: "bg-[linear-gradient(135deg,rgba(29,23,8,0.90),rgba(5,12,12,0.84))]",
  border: "border-amber-300/22",
  bar: "bg-gradient-to-r from-amber-300/90 via-yellow-200/75 to-transparent",
  iconBg: "bg-amber-400/10 ring-1 ring-amber-200/22",
  iconText: "text-amber-200",
  button: "bg-amber-400/13 ring-1 ring-amber-200/20 hover:bg-amber-400/22",
  badge: "bg-amber-400/9 text-amber-200 ring-1 ring-amber-200/18",
  };
  }

  if (tone === "success") {
  return {
  card: "bg-[linear-gradient(135deg,rgba(8,25,17,0.90),rgba(4,11,12,0.84))]",
  border: "border-emerald-300/22",
  bar: "bg-gradient-to-r from-emerald-300/90 via-teal-200/75 to-transparent",
  iconBg: "bg-emerald-400/10 ring-1 ring-emerald-200/22",
  iconText: "text-emerald-200",
  button: "bg-emerald-400/13 ring-1 ring-emerald-200/20 hover:bg-emerald-400/22",
  badge: "bg-emerald-400/9 text-emerald-200 ring-1 ring-emerald-200/18",
  };
  }

  return {
  card: "bg-[linear-gradient(135deg,rgba(6,22,24,0.90),rgba(4,11,12,0.84))]",
  border: "border-cyan-300/22",
  bar: "bg-gradient-to-r from-cyan-300/90 via-teal-200/75 to-transparent",
  iconBg: "bg-cyan-400/10 ring-1 ring-cyan-200/22",
  iconText: "text-cyan-200",
  button: "bg-cyan-400/13 ring-1 ring-cyan-200/20 hover:bg-cyan-400/22",
  badge: "bg-cyan-400/9 text-cyan-200 ring-1 ring-cyan-200/18",
  };
}
function DashboardActionToolbar({
  loading,
  lastUpdated,
  onRefresh,
  onExport,
}: {
  loading: boolean;
  lastUpdated: Date | null;
  onRefresh: () => void;
  onExport: () => void;
}) {
  const refreshText = lastUpdated
  ? lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  : "Sync pending";

  return (
  <div className="flex flex-wrap items-center justify-end gap-2">
  <div className="hidden h-10 items-center gap-2 rounded-[14px] border border-white/[0.06] bg-[#141414] px-3 text-[10px] font-black uppercase tracking-[0.14em] text-[#8ea0a8] sm:flex">
  <span className="h-2 w-2 rounded-full bg-[#59c86b] shadow-[0_0_12px_rgba(89,200,107,0.65)]" />
  Live 30s
  </div>

  <div className="flex h-10 items-center gap-2 rounded-[14px] border border-white/[0.06] bg-[#141414] px-3 text-[10px] font-black uppercase tracking-[0.12em] text-[#8ea0a8]">
  <Clock size={14} className="text-[#12d7e6]" />
  {refreshText}
  </div>


  <button
  type="button"
  onClick={() => { window.location.href = "/support-tickets"; }}
  className="flex h-10 items-center gap-2 rounded-[14px] border border-[#12d7e6]/20 bg-[#102225] px-3 text-[11px] font-black uppercase tracking-[0.12em] text-[#12d7e6] transition hover:bg-[#123037] hover:text-white" > <MessageSquare size={14} />
  Support
  </button>

  <button
  onClick={onExport}
  className="flex h-10 items-center gap-2 rounded-[14px] border border-[#12d7e6]/20 bg-[#102225] px-3 text-[11px] font-black uppercase tracking-[0.12em] text-[#12d7e6] transition hover:bg-[#123037] hover:text-white" > <Download size={14} />
  Export
  </button>

  <button
  onClick={onRefresh}
  disabled={loading}
  className="flex h-10 items-center gap-2 rounded-[14px] bg-[#0d919c] px-4 text-[11px] font-black uppercase tracking-[0.12em] text-white transition hover:bg-[#0b828c] disabled:opacity-60" > <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
  {loading ? "Syncing" : "Refresh"}
  </button>
  </div>
  );
}

function csvCell(value: unknown) {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(fileName: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function OfficerOperationsDashboard({
  data,
  notice,
  loading,
  role,
  routerPush,
}: {
  data: OfficerWorkbenchResponse;
  notice: string | null;
  loading: boolean;
  role: string;
  routerPush: (path: string) => void;
}) {
  const scope = data.scope || {};
  const stats = data.stats || {};
  const queues = data.workQueues || {};
  const isAssigned = Boolean(scope.isAssigned || scope.isNationalScope);
  const scopeLabel = scope.label || "No jurisdiction assigned";

  const pendingProperties = queues.pendingProperties || [];
  const pendingRentalRequests = queues.pendingRentalRequests || [];
  const complianceAlerts = queues.complianceAlerts || [];
  const inspections = queues.inspections || [];

  const cards = [
  {
  title: "Total Properties",
  value: n(stats.totalProperties),
  subtitle: "Within assigned jurisdiction",
  icon: <Building2 size={22} />,
  path: "/properties",
  },
  {
  title: "Pending Approvals",
  value: n(stats.pendingProperties),
  subtitle: "Need registry decision",
  icon: <ShieldAlert size={22} />,
  path: "/properties",
  },
  {
  title: "Available Units",
  value: n(stats.availableUnits),
  subtitle: "Approved units in scope",
  icon: <Home size={22} />,
  path: "/available-houses",
  },
  {
  title: "Pending Requests",
  value: n(stats.pendingRentalRequests),
  subtitle: "Tenant requests in scope",
  icon: <ListChecks size={22} />,
  path: "/rental-requests",
  },
  {
  title: "Open Alerts",
  value: n(stats.openComplianceAlerts),
  subtitle: "Compliance follow-up",
  icon: <ShieldAlert size={22} />,
  path: "/compliance-alerts",
  },
  {
  title: "Inspections",
  value: n(stats.pendingInspections),
  subtitle: "Field verification queue",
  icon: <MapPin size={22} />,
  path: "/inspections",
  },
  ];

  return (
  <div className="space-y-8">
  {notice && (
  <div className="rounded-[18px] bg-red-500/10 px-5 py-4 text-sm font-bold text-red-300 ring-1 ring-red-500/20">
  {notice}
  </div>
  )}

  <section className="overflow-hidden rounded-[28px] bg-[#111827] ring-1 ring-white/[0.07]">
  <div className="relative p-6 md:p-8">
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(13,145,156,0.28),transparent_42%)]" />
  <div className="relative z-10 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
  <div>
  <div className="inline-flex items-center gap-2 rounded-full bg-[#0d919c]/15 px-3 py-2 text-xs font-black uppercase tracking-[0.18em] text-[#12d7e6]">
  <ShieldCheck size={15} />
  Registry operational dashboard
  </div>

  <h2 className="mt-5 max-w-4xl text-3xl font-black leading-tight text-white md:text-4xl">
  Scoped officer operations, approvals, inspections and compliance
  follow-up.
  </h2>

  <p className="mt-4 max-w-4xl text-sm leading-7 text-[#9ca3af]">
  This dashboard replaces national revenue analytics for
  operational officers. It shows only work linked to the officer
  jurisdiction and keeps finance-heavy analytics for Super Admin,
  Finance, TRA and audit roles.
  </p>

  <div className="mt-7 flex flex-wrap gap-3">
  <button
  onClick={() => routerPush("/officer-workbench")}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0aa6b3]" > <ListChecks size={16} />
  Open Full Workbench
  </button>

  <button
  onClick={() => routerPush("/properties")}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#252525] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[#303030]" > <Building2 size={16} />
  Review Properties
  </button>

  <button
  onClick={() => routerPush("/gis")}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#252525] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[#303030]" > <MapPin size={16} />
  GIS View
  </button>
  </div>
  </div>

  <div className="rounded-[24px] border border-white/[0.07] bg-black/25 p-5">
  <div className="flex items-center gap-3">
  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0d919c]/20 text-[#12d7e6]">
  <MapPin size={24} />
  </div>
  <div>
  <p className="text-xs font-black uppercase tracking-[0.18em] text-[#9ca3af]">
  Assigned jurisdiction
  </p>
  <h3 className="mt-1 text-base font-black text-white">
  {scopeLabel}
  </h3>
  </div>
  </div>

  <div className="mt-5 rounded-[18px] bg-[#101010] p-4 ring-1 ring-white/[0.05]">
  <div className="flex items-center justify-between gap-4">
  <span className="text-sm font-bold text-[#9ca3af]">
  Scope Status
  </span>
  <span
  className={`rounded-full px-3 py-1 text-xs font-black ${isAssigned ? "bg-emerald-500/15 text-emerald-300" : "bg-yellow-500/15 text-yellow-300"}`} > {isAssigned ? "ACTIVE" : "UNASSIGNED"}
  </span>
  </div>
  <p className="mt-3 text-sm leading-6 text-[#9ca3af]">
  {isAssigned
  ? "Operational records are filtered using this assigned location scope."
  : "Super Admin must assign jurisdiction before this officer can view operational queues."}
  </p>
  </div>

  <div className="mt-5 grid grid-cols-2 gap-3">
  <div className="rounded-[16px] bg-[#232323] p-4 ring-1 ring-white/[0.03]">
  <p className="text-sm text-[#999]">Role</p>
  <h3 className="mt-2 text-sm font-black text-white">
  {roleLabel(role)}
  </h3>
  </div>
  <InfoBox label="Approved" value={n(stats.approvedProperties)} />
  </div>
  </div>
  </div>
  </div>
  </section>

  {!isAssigned && (
  <section className="rounded-[22px] bg-yellow-500/10 p-5 text-sm font-bold text-yellow-200 ring-1 ring-yellow-500/20">
  No jurisdiction has been assigned to this officer. The system is
  protecting national records until Super Admin assigns a Region,
  Council, Ward, Local Area or Road scope.
  </section>
  )}

  <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-6">
  {cards.map((card) => (
  <button
  key={card.title}
  onClick={() => routerPush(card.path)}
  className="min-h-[140px] rounded-[24px] bg-[#181818] p-5 text-left ring-1 ring-white/[0.05] transition hover:-translate-y-0.5 hover:bg-[#202020]" > <div className="flex items-start justify-between gap-3">
  <div>
  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#9ca3af]">
  {card.title}
  </p>
  <h3 className="mt-4 text-3xl font-black text-white">
  {card.value.toLocaleString()}
  </h3>
  </div>
  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#12d7e6]">
  {card.icon}
  </div>
  </div>
  <p className="mt-4 text-sm text-[#9ca3af]">{card.subtitle}</p>
  </button>
  ))}
  </section>

  <section className="grid grid-cols-1 gap-8 xl:grid-cols-2">
  <OfficerQueue
  title="Pending Property Approvals"
  description="Properties that need registry approval or correction notes."
  items={pendingProperties}
  empty="No pending property approvals in this officer scope."
  path="/properties"
  routerPush={routerPush}
  />

  <OfficerQueue
  title="Pending Rental Requests"
  description="Tenant requests linked to properties in the assigned area."
  items={pendingRentalRequests}
  empty="No pending rental requests in this officer scope."
  path="/rental-requests"
  routerPush={routerPush}
  />

  <OfficerQueue
  title="Compliance Alerts"
  description="Open alerts needing officer follow-up."
  items={complianceAlerts}
  empty="No open compliance alerts in this officer scope."
  path="/compliance-alerts"
  routerPush={routerPush}
  />

  <OfficerQueue
  title="Inspections / Field Verification"
  description="Inspections and location verification tasks."
  items={inspections}
  empty="No pending inspections in this officer scope."
  path="/inspections"
  routerPush={routerPush}
  />
  </section>

  {loading && (
  <div className="rounded-[20px] bg-[#181818] p-5 text-sm font-bold text-[#9ca3af] ring-1 ring-white/[0.05]">
  Refreshing officer operational dashboard...
  </div>
  )}
  <WorkflowProgressCard
  {...buildOfficerWorkflow(data)}
  icon={workflowIcons.officer}
  onAction={routerPush}
  />
  </div>
  );
}

function OfficerQueue({
  title,
  description,
  items,
  empty,
  path,
  routerPush,
}: {
  title: string;
  description: string;
  items: Record<string, any>[];
  empty: string;
  path: string;
  routerPush: (path: string) => void;
}) {
  return (
  <section className="rounded-[24px] bg-[#181818] p-6 ring-1 ring-white/[0.05]">
  <div className="mb-5 flex items-start justify-between gap-4">
  <div>
  <h2 className="text-base font-black text-white">{title}</h2>
  <p className="mt-2 text-sm leading-6 text-[#9ca3af]">{description}</p>
  </div>
  <span className="rounded-full bg-[#0d919c]/15 px-3 py-1 text-xs font-black text-[#12d7e6]">
  {items.length}
  </span>
  </div>

  {items.length ? (
  <div className="space-y-3">
  {items.slice(0, 5).map((item, index) => (
  <button
  key={item.id || index}
  onClick={() => routerPush(path)}
  className="w-full rounded-[16px] bg-[#202020] p-4 text-left ring-1 ring-white/[0.04] transition hover:bg-[#252525]" > <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
  <div>
  <p className="font-black text-white">
  {item.propertyName ||
  item.tenantName ||
  item.title ||
  item.type ||
  "Operational item"}
  </p>
  <p className="mt-1 text-sm text-[#9ca3af]">
  {item.location ||
  item.description ||
  item.propertyType ||
  item.status ||
  "Within assigned jurisdiction"}
  </p>
  </div>
  <span className="rounded-full bg-white/[0.05] px-3 py-1 text-xs font-black text-[#12d7e6]">
  {item.status || item.verificationStatus || "OPEN"}
  </span>
  </div>
  </button>
  ))}
  </div>
  ) : (
  <div className="rounded-[16px] border border-dashed border-white/[0.08] bg-[#202020]/60 p-5 text-sm font-bold text-[#9ca3af]">
  {empty}
  </div>
  )}
  </section>
  );
}

function roleLabel(role: string) {
  return normalizeRole(role).replace(/_/g, " ");
}

function TenantDashboard({
  user,
  overview,
  notice,
  loading,
  routerPush,
  refresh,
}: {
  user: AuthUser;
  overview: TenantOverview;
  notice: string | null;
  loading: boolean;
  routerPush: (path: string) => void;
  refresh: () => void;
}) {
  const tenant = overview.tenant || {};
  const occupancy = overview.occupancy || {};
  const requests = overview.requests || {};
  const payments = overview.payments || {};
  const notifications = overview.notifications || {};

  const tenantName = tenant.fullName || user.fullName || user.email || "Tenant";
  const occupancyStatus = occupancy.current
  ? occupancy.status || "ACTIVE"
  : "Not Assigned";

  const cards = [
  {
  title: "My Occupancy",
  value: occupancyStatus,
  subtitle:
  occupancy.current?.property?.name || "Current verified residence",
  icon: <Home size={23} />,
  tone: "cyan",
  path: "/my-occupancy",
  },
  {
  title: "Rental Requests",
  value: String(n(requests.total)),
  subtitle: `${n(requests.pending)} pending / ${n(requests.approved)} approved`,
  icon: <ListChecks size={23} />,
  tone: "green",
  path: "/rental-requests",
  },
  {
  title: "Payments",
  value: money(n(payments.totalPaid)),
  subtitle: `${n(payments.pendingCount)} pending payments`,
  icon: <CreditCard size={23} />,
  tone: "orange",
  path: "/payments-tax",
  },
  {
  title: "Notifications",
  value: String(n(notifications.unread)),
  subtitle: `${n(notifications.total)} total messages`,
  icon: <Bell size={23} />,
  tone: "blue",
  path: "/notifications",
  },
  ];

  const quickActions = [
  {
  title: "Find Available Houses",
  description:
  "Search verified public listings and submit rental requests.",
  icon: <HousePlus size={20} />,
  path: "/available-houses",
  },
  {
  title: "Track Rental Requests",
  description:
  "View approval status, reservation progress and officer remarks.",
  icon: <ListChecks size={20} />,
  path: "/rental-requests",
  },
  {
  title: "View My Occupancy",
  description:
  "Check your active residence, move-in records and occupancy history.",
  icon: <Home size={20} />,
  path: "/my-occupancy",
  },
  {
  title: "Change Password",
  description: "Update your account password and keep your portal secure.",
  icon: <KeyRound size={20} />,
  path: "/change-password",
  },
  ];

  return (
  <div className="space-y-8">
  {notice && (
  <div className="rounded-[18px] bg-red-500/10 px-5 py-4 text-sm font-bold text-red-300 ring-1 ring-red-500/20">
  {notice}
  </div>
  )}

  <section className="overflow-hidden rounded-[28px] bg-[#181818] ring-1 ring-white/[0.05]">
  <div className="relative p-6 md:p-8">
  <div className="absolute right-0 top-0 h-full w-1/2 bg-[radial-gradient(circle_at_top_right,rgba(13,145,156,0.34),transparent_42%)]" />

  <div className="relative z-10 grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
  <div>
  <div className="inline-flex items-center gap-2 rounded-full bg-[#0d919c]/15 px-3 py-2 text-xs font-black uppercase tracking-[0.14em] text-[#12d7e6]">
  <ShieldCheck size={15} />
  Tenant Portal Active
  </div>

  <h2 className="mt-5 text-3xl font-black leading-tight text-white md:text-4xl">
  Welcome, {tenantName}
  </h2>

  <p className="mt-4 max-w-2xl text-sm leading-7 text-[#9ca3af]">
  This dashboard is limited to your personal occupancy journey:
  verified houses, rental requests, payment records, notifications
  and account security.
  </p>

  <div className="mt-7 flex flex-wrap gap-3">
  <button
  onClick={() => routerPush("/available-houses")}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0aa6b3]" > <Search size={16} />
  Find Houses
  </button>

  <button
  onClick={() => routerPush("/rental-requests")}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#252525] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[#303030]" > <ListChecks size={16} />
  My Requests
  </button>

  <button
  onClick={refresh}
  disabled={loading}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#202020] px-5 text-sm font-black text-white ring-1 ring-white/[0.06] transition hover:bg-[#2a2a2a] disabled:opacity-60" > <RefreshCw
  size={16}
  className={loading ? "animate-spin" : ""}
  />
  Refresh
  </button>
  </div>
  </div>

  <div className="rounded-[24px] border border-white/[0.06] bg-[#111]/55 p-5">
  <div className="flex items-center gap-4">
  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#0d919c]/20 text-[#12d7e6]">
  <UserRound size={27} />
  </div>

  <div className="min-w-0">
  <p className="truncate text-base font-black text-white">
  {tenantName}
  </p>
  <p className="mt-1 truncate text-sm text-[#9ca3af]">
  {tenant.email || user.email}
  </p>
  </div>
  </div>

  <div className="mt-5 space-y-3 text-sm">
  <TenantProfileRow label="Role" value="TENANT" />
  <TenantProfileRow
  label="Account Status"
  value={tenant.status || user.status || "ACTIVE"}
  />
  <TenantProfileRow
  label="Password"
  value={
  user.mustChangePassword ? "Change Required" : "Secured"
  }
  />
  </div>
  </div>
  </div>
  </div>
  </section>

  <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
  {cards.map((card) => (
  <TenantMetricCard
  key={card.title}
  title={card.title}
  value={card.value}
  subtitle={card.subtitle}
  icon={card.icon}
  tone={card.tone}
  onClick={() => routerPush(card.path)}
  />
  ))}
  </section>

  <section className="grid grid-cols-1 gap-8 xl:grid-cols-[1fr_0.8fr]">
  <DashboardCard title="Tenant Quick Actions">
  <div className="grid gap-4">
  {quickActions.map((action) => (
  <button
  key={action.title}
  onClick={() => routerPush(action.path)}
  className="group flex items-center justify-between gap-4 rounded-[18px] bg-[#202020] p-4 text-left ring-1 ring-white/[0.04] transition hover:bg-[#252525]" > <div className="flex items-center gap-4">
  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#12d7e6]">
  {action.icon}
  </div>

  <div>
  <p className="font-black text-white">{action.title}</p>
  <p className="mt-1 text-sm leading-6 text-[#9ca3af]">
  {action.description}
  </p>
  </div>
  </div>

  <ArrowRight
  size={18}
  className="shrink-0 text-[#9ca3af] transition group-hover:translate-x-1 group-hover:text-[#12d7e6]"
  />
  </button>
  ))}
  </div>
  </DashboardCard>

  <DashboardCard title="Current Occupancy Snapshot">
  <div className="space-y-4">
  <TenantSignal
  icon={<Home size={18} />}
  label="Residence Status"
  value={
  occupancy.current
  ? occupancy.status || "ACTIVE"
  : "Not Assigned"
  }
  detail={
  occupancy.current?.property?.name ||
  "No active occupancy linked yet."
  }
  />

  <TenantSignal
  icon={<MapPin size={18} />}
  label="Verified Location"
  value={occupancy.current?.property?.address || "Pending"}
  detail="Verified location appears after rental approval."
  />

  <TenantSignal
  icon={<CreditCard size={18} />}
  label="Payment Record"
  value={money(n(payments.totalPaid))}
  detail={`${n(payments.paidCount)} paid / ${n(payments.pendingCount)} pending`}
  />

  <TenantSignal
  icon={<MessageSquare size={18} />}
  label="Registry Messages"
  value={`${n(notifications.unread)} unread messages`}
  detail="Notifications from registry center appear here."
  />
  </div>
  </DashboardCard>
  </section>

  <section className="rounded-[24px] bg-[#181818] p-6 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
  <div>
  <h2 className="text-base font-black text-white">
  Tenant Privacy Notice
  </h2>
  <p className="mt-2 text-sm leading-7 text-[#9ca3af]">
  Your portal only shows personal tenant information. Government,
  finance and national operational analytics are restricted to
  authorized officers and administrators.
  </p>
  </div>

  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-300">
  <ShieldCheck size={24} />
  </div>
  </div>
  </section>
  <WorkflowProgressCard
  {...buildTenantWorkflow(overview)}
  icon={workflowIcons.tenant}
  onAction={routerPush}
  />
  </div>
  );
}

function TenantMetricCard({
  title,
  value,
  subtitle,
  icon,
  tone,
  onClick,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: ReactNode;
  tone: string;
  onClick: () => void;
  path?: string;
}) {
  const colors: Record<string, string> = {
  cyan: "bg-[#00343a] text-[#12d7e6]",
  orange: "bg-[#3a1b12] text-[#ff815e]",
  green: "bg-[#12341a] text-[#59c86b]",
  blue: "bg-[#003149] text-[#02b4fa]",
  };

  return (
  <button
  onClick={onClick}
  className="group min-h-[150px] rounded-[24px] bg-[#181818] p-5 text-left ring-1 ring-white/[0.05] transition hover:-translate-y-0.5 hover:bg-[#1d1d1d]" > <div className="flex items-start justify-between gap-4">
  <div>
  <p className="text-sm font-bold text-[#9ca3af]">{title}</p>
  <h3 className="mt-4 text-[28px] font-black text-white">{value}</h3>
  </div>

  <div
  className={`flex h-13 w-13 items-center justify-center rounded-2xl ${colors[tone] || colors.cyan}`} > {icon}
  </div>
  </div>

  <div className="mt-5 flex items-center justify-between gap-3">
  <p className="text-sm text-[#9ca3af]">{subtitle}</p>
  <ArrowRight
  size={17}
  className="text-[#9ca3af] transition group-hover:translate-x-1 group-hover:text-[#12d7e6]"
  />
  </div>
  </button>
  );
}

function TenantProfileRow({ label, value }: { label: string; value: string }) {
  return (
  <div className="flex items-center justify-between gap-4 rounded-[14px] bg-[#202020] px-4 py-3">
  <span className="text-[#9ca3af]">{label}</span>
  <span className="text-right font-black text-white">{value}</span>
  </div>
  );
}

function TenantSignal({
  icon,
  label,
  value,
  detail,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
}) {
  return (
  <div className="rounded-[18px] bg-[#202020] p-4 ring-1 ring-white/[0.04]">
  <div className="flex items-center gap-3">
  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0d919c]/15 text-[#12d7e6]">
  {icon}
  </div>

  <div>
  <p className="text-sm font-black text-white">{label}</p>
  <p className="mt-1 text-sm text-[#9ca3af]">{detail}</p>
  </div>
  </div>

  <div className="mt-4 rounded-xl bg-black/20 px-4 py-3 text-sm font-black text-[#12d7e6]">
  {value}
  </div>
  </div>
  );
}

function ExecutiveTopKpi({
  title,
  value,
  detail,
  badge,
  tone,
  icon,
  onClick,
}: {
  title: string;
  value: string;
  detail: string;
  badge: string;
  tone: "cyan" | "orange" | "green" | "blue";
  icon: ReactNode;
  onClick: () => void;
}) {
  const toneClass: Record<
  "cyan" | "orange" | "green" | "blue",
  { icon: string; badge: string } > = {
  cyan: {
  icon: "bg-[#00343a] text-[#12d7e6]",
  badge: "bg-[#12d7e6]/10 text-[#55f3ff]",
  },
  orange: {
  icon: "bg-[#3a1b12] text-[#ff815e]",
  badge: "bg-[#ff815e]/10 text-[#ff9a7e]",
  },
  green: {
  icon: "bg-[#12341a] text-[#59c86b]",
  badge: "bg-[#59c86b]/10 text-[#74e688]",
  },
  blue: {
  icon: "bg-[#003149] text-[#02b4fa]",
  badge: "bg-[#02b4fa]/10 text-[#7cc7ff]",
  },
  };

  return (
  <button
  onClick={onClick}
  className="group min-h-[108px] rounded-[22px] bg-[#111111] p-4 text-left ring-1 ring-white/[0.055] transition hover:-translate-y-0.5 hover:bg-[#151515]" > <div className="flex items-start justify-between gap-4">
  <div className="min-w-0">
  <p className="text-[10px] font-black uppercase tracking-[0.26em] text-[#73848b]">
  {title}
  </p>
  <p className="mt-2 truncate text-[24px] font-black leading-none text-[#f2f7f5]">
  {value}
  </p>
  <p className="mt-2 truncate text-[11px] font-bold text-[#7d8d93]">
  {detail}
  </p>
  </div>
  <span
  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] ${toneClass[tone].icon}`} > {icon}
  </span>
  </div>

  <span
  className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.08em] ${toneClass[tone].badge}`} > {badge}
  </span>
  </button>
  );
}

function MostPerformingCouncilsCard({
  rows,
  selectedCouncil,
  councilOptions,
  onCouncilChange,
}: {
  rows: ReturnType<typeof buildCouncilKpiRows>;
  selectedCouncil: string;
  councilOptions: { label: string; value: string }[];
  onCouncilChange: (value: string) => void;
}) {
  const rankedRows = [...rows]
  .sort(
  (a, b) =>
  n(b.totalPublicCollection) - n(a.totalPublicCollection) ||
  n(b.totalRentAmount) - n(a.totalRentAmount) ||
  n(b.occupiedUnits) - n(a.occupiedUnits),
  )
  .slice(0, 5);

  const metricDefs = [
  {
  label: "Rent Economy",
  shortLabel: "Rent",
  color: "#0d919c",
  getValue: (row: (typeof rankedRows)[number]) => n(row.totalRentAmount),
  },
  {
  label: "WHT 10%",
  shortLabel: "WHT",
  color: "#ff815e",
  getValue: (row: (typeof rankedRows)[number]) => n(row.withholdingTax),
  },
  {
  label: "Levy 40%",
  shortLabel: "Levy",
  color: "#59c86b",
  getValue: (row: (typeof rankedRows)[number]) => n(row.councilLevy),
  },
  {
  label: "Public Collection",
  shortLabel: "Public",
  color: "#02b4fa",
  getValue: (row: (typeof rankedRows)[number]) =>
  n(row.totalPublicCollection),
  },
  ];

  const defaultRow = rankedRows[0];
  const defaultMetric = metricDefs[3] || metricDefs[0];
  const defaultFocus = {
  council: defaultRow?.label || "Council",
  metric: defaultMetric.label,
  amount: defaultRow ? defaultMetric.getValue(defaultRow) : 0,
  color: defaultMetric.color,
  occupancyRate: defaultRow?.occupancyRate || 0,
  };

  const [focusedPoint, setFocusedPoint] = useState(defaultFocus);

  useEffect(() => {
  setFocusedPoint(defaultFocus);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
  defaultFocus.council,
  defaultFocus.metric,
  defaultFocus.amount,
  defaultFocus.occupancyRate,
  ]);

  function focusPoint(seriesIndex: number, dataPointIndex: number) {
  const row = rankedRows[dataPointIndex];
  const metric = metricDefs[seriesIndex];
  if (!row || !metric) return;

  setFocusedPoint({
  council: row.label,
  metric: metric.label,
  amount: metric.getValue(row),
  color: metric.color,
  occupancyRate: row.occupancyRate,
  });
  }

  const options: ApexOptions = {
  chart: {
  type: "bar",
  toolbar: { show: false },
  background: "transparent",
  foreColor: "#aab6ba",
  animations: { enabled: true, speed: 650 },
  events: {
  dataPointMouseEnter: (_event, _chartContext, config) => {
  if (!config) return;
  focusPoint(config.seriesIndex, config.dataPointIndex);
  },
  dataPointSelection: (_event, _chartContext, config) => {
  if (!config) return;
  focusPoint(config.seriesIndex, config.dataPointIndex);
  },
  },
  },
  colors: metricDefs.map((metric) => metric.color),
  plotOptions: {
  bar: {
  horizontal: false,
  columnWidth: "44%",
  borderRadius: 4,
  borderRadiusApplication: "end",
  },
  },
  grid: {
  borderColor: "rgba(255,255,255,0.055)",
  strokeDashArray: 5,
  padding: { left: 6, right: 8, top: 4, bottom: 0 },
  },
  xaxis: {
  categories: rankedRows.map((row) => row.label),
  axisBorder: { color: "rgba(255,255,255,0.08)" },
  axisTicks: { show: false },
  labels: {
  rotate: 0,
  hideOverlappingLabels: false,
  trim: true,
  style: { colors: "#aab6ba", fontSize: "9px", fontWeight: 800 },
  },
  },
  yaxis: {
  labels: {
  formatter: (value) => `TZS ${moneyAxis(Number(value))}`,
  style: { colors: "#aab6ba", fontSize: "10px" },
  },
  },
  tooltip: {
  theme: "dark",
  shared: false,
  intersect: true,
  custom: ({ seriesIndex, dataPointIndex }) => {
  const row = rankedRows[dataPointIndex];
  const metric = metricDefs[seriesIndex];
  if (!row || !metric) return "";
  const amount = metric.getValue(row);

  return `
  <div style="padding:10px 12px;background:#111;border:1px solid rgba(255,255,255,.12);border-radius:12px;min-width:190px">
  <div style="font-size:10px;font-weight:900;letter-spacing:.18em;color:#7f9298;text-transform:uppercase;margin-bottom:6px">${row.label}</div>
  <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
  <span style="height:8px;width:8px;border-radius:999px;background:${metric.color};display:inline-block"></span>
  <span style="font-size:12px;font-weight:800;color:#d7dddb">${metric.label}</span>
  </div>
  <div style="font-size:18px;font-weight:900;color:${metric.color};line-height:1">${compactMoney(amount)}</div>
  <div style="font-size:10px;font-weight:700;color:#77878d;margin-top:4px">${money(amount)}</div>
  <div style="font-size:10px;font-weight:800;color:#59c86b;margin-top:8px">${row.occupancyRate}% occupancy</div>
  </div>
  `;
  },
  },
  legend: {
  position: "bottom",
  fontSize: "10px",
  labels: { colors: "#d7dddb" },
  markers: { size: 5 },
  itemMargin: { horizontal: 7, vertical: 2 },
  },
  dataLabels: { enabled: false },
  };

  return (
  <section className="rounded-[24px] bg-[#111111] p-5 ring-1 ring-white/[0.055]">
  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
  <div>
  <h2 className="text-[17px] font-black text-[#d7dddb]">
  Most Performing Councils
  </h2>
  <p className="mt-1 text-[11px] font-bold text-[#74838a]">
  Hover or click any bar for exact amount. Filter by council where needed.
  </p>
  </div>

  <div className="flex flex-col gap-2 sm:items-end">
  <select
  value={selectedCouncil}
  onChange={(event) => onCouncilChange(event.target.value)}
  className="h-9 min-w-[210px] rounded-[12px] border border-white/[0.08] bg-[#161616] px-3 text-xs font-black uppercase tracking-[0.08em] text-[#d7dddb] outline-none transition hover:bg-[#1b1b1b] focus:border-[#12d7e6]/45" > {councilOptions.map((option) => (
  <option key={option.value} value={option.value}>
  {option.label}
  </option>
  ))}
  </select>

  <div className="flex items-center gap-2 rounded-[16px] bg-[#121212] px-3 py-2 ring-1 ring-white/[0.055]">
  <span
  className="h-2 w-2 rounded-full"
  style={{ backgroundColor: focusedPoint.color }}
  />
  <div className="min-w-[118px]">
  <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#72838a]">
  {focusedPoint.council} - {focusedPoint.metric}
  </p>
  <div className="mt-1 flex items-baseline gap-2">
  <span className="text-[16px] font-black leading-none text-[#d7dddb]">
  {compactMoney(focusedPoint.amount)}
  </span>
  <span className="text-[9px] font-bold text-[#697a80]">
  {money(focusedPoint.amount)}
  </span>
  </div>
  </div>
  </div>
  </div>
  </div>

  <div className="rounded-[20px] bg-[#121212] p-3 ring-1 ring-white/[0.03]">
  <Chart
  options={options}
  series={metricDefs.map((metric) => ({
  name: metric.label,
  data: rankedRows.map((row) => metric.getValue(row)),
  }))}
  type="bar"
  height={365}
  />
  </div>
  </section>
  );
}

function GovernmentRevenueLiveChartCard({
  rows,
  selected,
  options,
  onChange,
}: {
  rentEconomy: number;
  withholdingTax: number;
  levy: number;
  publicCollection: number;
  rows: MonthlyRevenueRow[];
  selected: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
  lastUpdated: Date | null;
}) {
  return (
  <section className="rounded-[24px] bg-[#111111] p-5 ring-1 ring-white/[0.055]">
  <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
  <div>
  <h2 className="text-[18px] font-black text-[#d7dddb]">
  Revenue Trend
  </h2>
  <p className="mt-1 text-xs font-bold text-[#74838a]">
  Total rent, WHT, levy and public collection.
  </p>
  </div>

  <select
  value={selected}
  onChange={(event) => onChange(event.target.value)}
  className="h-10 rounded-[12px] border border-white/[0.08] bg-[#161616] px-4 text-sm font-bold text-white outline-none transition hover:bg-[#1b1b1b] focus:border-[#12d7e6]/45" > {options.map((option) => (
  <option key={option.value} value={option.value}>
  {option.label}
  </option>
  ))}
  </select>
  </div>

  <div className="rounded-[20px] bg-[#121212] p-3 ring-1 ring-white/[0.03]">
  <ApexUrbanRevenueAreaChart rows={rows} />
  </div>
  </section>
  );
}

function LiveChartMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "cyan" | "orange" | "green" | "blue";
}) {
  const colors: Record<"cyan" | "orange" | "green" | "blue", string> = {
  cyan: "text-[#12d7e6]",
  orange: "text-[#ff815e]",
  green: "text-[#59c86b]",
  blue: "text-[#02b4fa]",
  };

  return (
  <div className="rounded-[16px] bg-[#181818] px-4 py-3 ring-1 ring-white/[0.045]">
  <p className="text-[10px] font-black uppercase tracking-[0.20em] text-[#7f8f96]">
  {label}
  </p>
  <p className={`mt-2 text-[17px] font-black leading-none ${colors[tone]}`}>
  {compactMoney(value)}
  </p>
  <p className="mt-1 truncate text-[10px] font-bold text-[#65747a]">
  {money(value)}
  </p>
  </div>
  );
}

function CommandHeroCard({
  userName,
  rentEconomy,
  publicCollection,
  properties,
  occupiedUnits,
  occupancyRate,
  routerPush,
}: {
  userName: string;
  rentEconomy: number;
  publicCollection: number;
  properties: number;
  occupiedUnits: number;
  occupancyRate: number;
  routerPush: (path: string) => void;
}) {
  const firstName = userName.split(" ")[0] || "User";

  return (
  <section className="relative min-h-[286px] overflow-hidden rounded-[24px] bg-[#111111] ring-1 ring-white/[0.06]">
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_8%_10%,rgba(13,145,156,0.34),transparent_28%),linear-gradient(125deg,rgba(13,145,156,0.96)_0%,rgba(13,145,156,0.96)_47%,rgba(255,113,72,0.96)_47%,rgba(255,113,72,0.96)_100%)]" />
  <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(10,15,16,0.0),rgba(10,15,16,0.06)_45%,rgba(0,0,0,0.18))]" />
  <div className="relative z-10 grid min-h-[286px] grid-cols-1 gap-5 p-5 md:grid-cols-[0.88fr_1.12fr]">
  <div className="flex flex-col justify-between gap-5">
  <div>
  <p className="text-[11px] font-black uppercase tracking-[0.22em] text-white/80">
  Live Command
  </p>
  <h2 className="mt-3 max-w-[360px] text-[30px] font-black leading-tight text-white md:text-[34px]">
  Hello, {firstName}
  </h2>
  <p className="mt-3 max-w-[360px] text-sm font-medium leading-6 text-white/76">
  Track rental economy, occupancy, payment flow and council
  performance from live records.
  </p>
  </div>

  <div className="grid max-w-[420px] grid-cols-2 gap-3">
  <button
  onClick={() => routerPush("/properties")}
  className="rounded-[16px] bg-[#141414]/82 p-4 text-left shadow-[0_18px_40px_rgba(0,0,0,0.22)] ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:bg-[#191919]/90" > <p className="text-[11px] font-black uppercase tracking-[0.18em] text-white/68">
  Properties
  </p>
  <div className="mt-2 flex items-end justify-between gap-3">
  <span className="text-[26px] font-black text-white">
  {properties.toLocaleString()}
  </span>
  <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-[10px] font-black text-emerald-200">
  Live
  </span>
  </div>
  </button>

  <button
  onClick={() => routerPush("/occupancy")}
  className="rounded-[16px] bg-[#141414]/82 p-4 text-left shadow-[0_18px_40px_rgba(0,0,0,0.22)] ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:bg-[#191919]/90" > <p className="text-[11px] font-black uppercase tracking-[0.18em] text-white/68">
  Occupied
  </p>
  <div className="mt-2 flex items-end justify-between gap-3">
  <span className="text-[26px] font-black text-white">
  {occupiedUnits.toLocaleString()}
  </span>
  <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-[10px] font-black text-emerald-200">
  {occupancyRate}%
  </span>
  </div>
  </button>
  </div>
  </div>

  <div className="relative hidden min-h-[250px] items-end justify-center md:flex">
  <DashboardHouseArt />
  <div className="absolute bottom-4 right-4 rounded-[18px] bg-black/28 px-4 py-3 backdrop-blur-md ring-1 ring-white/10">
  <p className="text-[10px] font-black uppercase tracking-[0.20em] text-white/65">
  Rent Economy
  </p>
  <p className="mt-1 text-xl font-black text-white">
  {compactMoney(rentEconomy)}
  </p>
  <p className="mt-1 text-[11px] font-bold text-white/65">
  {money(publicCollection)} public collection
  </p>
  </div>
  </div>
  </div>
  </section>
  );
}

function DashboardHouseArt() {
  return (
  <div className="relative h-[210px] w-[420px] max-w-full">
  <div className="absolute bottom-8 left-8 h-24 w-72 skew-x-[-12deg] rounded-[10px] bg-white/95 shadow-[0_30px_55px_rgba(0,0,0,0.24)]" />
  <div className="absolute bottom-[112px] left-[52px] h-7 w-[276px] skew-x-[-18deg] rounded-t-[8px] bg-white shadow-[0_18px_35px_rgba(0,0,0,0.18)]" />
  <div className="absolute bottom-[136px] left-[98px] h-5 w-[200px] skew-x-[-18deg] rounded-t-[8px] bg-[#e9f0ee]" />
  <div className="absolute bottom-[80px] left-[78px] h-16 w-16 rounded-[8px] bg-[#101010]/75" />
  <div className="absolute bottom-[82px] left-[166px] h-14 w-24 rounded-[8px] bg-[#101010]/72" />
  <div className="absolute bottom-[62px] left-[260px] h-7 w-40 skew-x-[-16deg] rounded-[8px] bg-[#d9dfdc]" />
  <div className="absolute bottom-7 left-2 h-8 w-[330px] rounded-full bg-black/20 blur-xl" />
  </div>
  );
}

function LiveInsightCard({
  title,
  value,
  subValue,
  change,
  tone,
  icon,
  path,
  routerPush,
}: {
  title: string;
  value: string;
  subValue: string;
  change: string;
  tone: "cyan" | "orange" | "green" | "blue";
  icon: ReactNode;
  path: string;
  routerPush: (path: string) => void;
}) {
  const colors: Record<"cyan" | "orange" | "green" | "blue", string> = {
  cyan: "bg-[#00343a] text-[#12d7e6]",
  orange: "bg-[#3a1b12] text-[#ff815e]",
  green: "bg-[#12341a] text-[#59c86b]",
  blue: "bg-[#003149] text-[#02b4fa]",
  };

  return (
  <button
  onClick={() => routerPush(path)}
  className="group min-h-[132px] rounded-[22px] bg-[#111111] p-5 text-left ring-1 ring-white/[0.055] transition hover:-translate-y-0.5 hover:bg-[#151515]" > <div className="flex items-start justify-between gap-4">
  <div className="min-w-0">
  <p className="text-sm font-bold text-[#d7dddb]">{title}</p>
  <p className="mt-3 text-xs font-medium text-[#89989d]">{subValue}</p>
  </div>
  <span className="rounded-[11px] border border-[#0d919c]/35 px-3 py-1 text-[11px] font-black text-[#12d7e6] transition group-hover:bg-[#0d919c]/12">
  Open
  </span>
  </div>

  <div className="mt-5 flex items-end justify-between gap-4">
  <div className="flex items-center gap-4">
  <div
  className={`flex h-12 w-12 items-center justify-center rounded-[16px] ${colors[tone]}`} > {icon}
  </div>
  <div>
  <p className="text-[27px] font-black leading-none text-[#d7dddb]">
  {value}
  </p>
  <p className="mt-2 text-[11px] font-black text-[#59c86b]">
  {change}
  </p>
  </div>
  </div>
  <SparkBars tone={tone} />
  </div>
  </button>
  );
}

function SparkBars({ tone }: { tone: "cyan" | "orange" | "green" | "blue" }) {
  const colors: Record<"cyan" | "orange" | "green" | "blue", string> = {
  cyan: "bg-[#0d919c]",
  orange: "bg-[#ff815e]",
  green: "bg-[#59c86b]",
  blue: "bg-[#02b4fa]",
  };
  const heights = [18, 26, 14, 34, 24, 42, 30];
  return (
  <div className="hidden h-11 items-end gap-1 sm:flex">
  {heights.map((height, index) => (
  <span
  key={index}
  className={`w-1.5 rounded-full ${colors[tone]}`}
  style={{ height, opacity: 0.82 }}
  />
  ))}
  </div>
  );
}

function UrbanHubChartCard({
  title,
  amount,
  detail,
  selected,
  options,
  onChange,
  children,
}: {
  title: string;
  amount: string;
  detail: string;
  selected: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
  <section className="rounded-[24px] bg-[#111111] p-5 ring-1 ring-white/[0.055]">
  <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
  <div>
  <h2 className="text-xl font-black text-[#d7dddb]">{title}</h2>
  <p className="mt-5 text-[30px] font-black leading-none text-[#d7dddb]">
  {amount}
  </p>
  <p className="mt-2 text-xs font-bold text-[#89989d]">{detail}</p>
  </div>
  <select
  value={selected}
  onChange={(event) => onChange(event.target.value)}
  className="h-10 rounded-[12px] border border-white/[0.08] bg-[#161616] px-4 text-sm font-bold text-white outline-none transition hover:bg-[#1b1b1b] focus:border-[#12d7e6]/45" > {options.map((option) => (
  <option key={option.value} value={option.value}>
  {option.label}
  </option>
  ))}
  </select>
  </div>
  <div className="rounded-[20px] bg-[#121212] p-3 ring-1 ring-white/[0.03]">
  {children}
  </div>
  </section>
  );
}

function CouncilPerformanceCard({
  rows,
}: {
  rows: ReturnType<typeof buildCouncilKpiRows>;
}) {
  const maxPublicCollection = Math.max(
  1,
  ...rows.map((row) => n(row.totalPublicCollection)),
  );

  return (
  <section className="rounded-[24px] bg-[#111111] p-5 ring-1 ring-white/[0.055]">
  <div className="mb-5 flex items-center justify-between gap-4">
  <div>
  <h2 className="text-xl font-black text-[#d7dddb]">
  Council Performance
  </h2>
  <p className="mt-1 text-xs font-medium text-[#89989d]">
  Live rental economy, occupancy and collection by selected councils.
  </p>
  </div>
  <span className="rounded-[12px] bg-[#0d919c]/15 px-4 py-2 text-xs font-black text-[#12d7e6] ring-1 ring-[#12d7e6]/10">
  Live
  </span>
  </div>

  <div className="space-y-3">
  {rows.map((row) => {
  const collectionWidth = Math.min(
  100,
  (n(row.totalPublicCollection) / maxPublicCollection) * 100,
  );
  const captureDisplay = Math.round(collectionWidth);

  return (
  <div
  key={row.key}
  className="rounded-[18px] bg-[#171717] p-4 ring-1 ring-white/[0.045] transition hover:bg-[#1b1b1b]" > <div className="grid gap-4 lg:grid-cols-[1.05fr_1fr_auto] lg:items-center">
  <div>
  <p className="text-sm font-black uppercase tracking-[0.09em] text-[#d7dddb]">
  {row.label}
  </p>
  <p className="mt-1 text-xs font-medium text-[#89989d]">
  {row.units.toLocaleString()} units - {" "}
  {row.occupiedUnits.toLocaleString()} occupied - {" "}
  {row.availableUnits.toLocaleString()} vacant
  </p>
  </div>

  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
  <CouncilMetric
  label="Rent Economy"
  value={compactMoney(row.totalRentAmount)}
  tone="cyan"
  />
  <CouncilMetric
  label="WHT 10%"
  value={compactMoney(row.withholdingTax)}
  tone="orange"
  />
  <CouncilMetric
  label="Council Levy"
  value={compactMoney(n(row.councilLevy))}
  tone="green"
  />
  <CouncilMetric
  label="Public Collection"
  value={compactMoney(row.totalPublicCollection)}
  tone="blue"
  />
  </div>

  <div className="flex items-center justify-between gap-4 lg:justify-end">
  <div className="min-w-[120px]">
  <div className="mb-2 flex items-center justify-between text-[10px] font-black uppercase tracking-[0.14em] text-[#65767b]">
  <span>Capture</span>
  <span>{captureDisplay}%</span>
  </div>
  <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
  <div
  className="h-full rounded-full bg-[#12d7e6]"
  style={{ width: `${collectionWidth}%` }}
  />
  </div>
  </div>

  <div
  className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#101010] ring-4 ring-[#0d919c]/40"
  title={`Occupancy ${row.occupancyRate}%`} > <span className="text-xs font-black text-white">
  {row.occupancyRate}%
  </span>
  </div>
  </div>
  </div>
  </div>
  );
  })}
  </div>
  </section>
  );
}

function CouncilMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "cyan" | "orange" | "green" | "blue";
}) {
  const toneClass = {
  cyan: "text-[#12d7e6]",
  orange: "text-[#ff815e]",
  green: "text-[#46e184]",
  blue: "text-[#7cc7ff]",
  }[tone];

  return (
  <div className="rounded-[13px] bg-black/20 px-3 py-2 ring-1 ring-white/[0.035]">
  <p className="text-[9px] font-black uppercase tracking-[0.13em] text-[#65767b]">
  {label}
  </p>
  <p className={`mt-1 text-xs font-black ${toneClass}`}>{value}</p>
  </div>
  );
}

function OperationalReviewCard({
  occupancyRate,
  vacancyRate,
  paymentCompletionRate,
  complianceScore,
  occupiedUnits,
  availableUnits,
  otherUnits,
  otherInventoryRate,
  activeAlerts,
  activeInspections,
}: {
  occupancyRate: number;
  vacancyRate: number;
  paymentCompletionRate: number;
  complianceScore: number;
  occupiedUnits: number;
  availableUnits: number;
  otherUnits: number;
  otherInventoryRate: number;
  activeAlerts: number;
  activeInspections: number;
}) {
  return (
  <section className="rounded-[24px] bg-[#111111] p-5 ring-1 ring-white/[0.055]">
  <div className="mb-5 flex items-center justify-between gap-4">
  <div>
  <h2 className="text-xl font-black text-[#d7dddb]">
  Operational Health
  </h2>
  <p className="mt-1 text-xs text-[#89989d]">
  Registry, payment and compliance indicators.
  </p>
  </div>
  <span className="rounded-[12px] bg-[#0d919c]/15 px-3 py-1 text-[11px] font-black text-[#12d7e6]">
  Live
  </span>
  </div>

  <div className="space-y-5">
  <Progress label="Occupancy" value={occupancyRate} color="#0d919c" />
  <Progress label="Vacancy" value={vacancyRate} color="#ff815e" />
  <Progress
  label="Reserved / Other Stock"
  value={otherInventoryRate}
  color="#7c89ff"
  />
  <Progress
  label="Payments"
  value={paymentCompletionRate}
  color="#59c86b"
  />
  <Progress label="Compliance" value={complianceScore} color="#fedb33" />
  </div>

  <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-3">
  <InfoBox label="Occupied" value={occupiedUnits} />
  <InfoBox label="Vacant" value={availableUnits} />
  <InfoBox label="Reserved / Other" value={otherUnits} />
  <InfoBox label="Alerts" value={activeAlerts} />
  <InfoBox label="Inspections" value={activeInspections} />
  <InfoBox label="Inventory Base" value={occupiedUnits + availableUnits + otherUnits} />
  </div>
  </section>
  );
}

function TopMetric({ title, value, change, icon, tone }: any) {
  const colors: any = {
  cyan: "bg-[#00343a] text-[#12d7e6]",
  orange: "bg-[#3a1b12] text-[#ff815e]",
  green: "bg-[#12341a] text-[#59c86b]",
  blue: "bg-[#003149] text-[#02b4fa]",
  };

  return (
  <div className="group flex min-h-[86px] items-center justify-between rounded-[18px] bg-[#111111] px-4 py-4 ring-1 ring-white/[0.045] transition hover:bg-[#151515]">
  <div className="min-w-0">
  <p className="text-[10px] font-black uppercase tracking-[0.30em] text-[#7f9098]">
  {title}
  </p>
  <h2 className="mt-2 truncate text-[20px] font-black leading-none text-[#eef4f2]">
  {value}
  </h2>
  {change ? (
  <span className="mt-3 inline-flex rounded-full bg-[#59c86b]/10 px-2 py-1 text-[10px] font-black uppercase tracking-[0.08em] text-[#59c86b]">
  {change}
  </span>
  ) : null}
  </div>

  <div
  className={`ml-4 flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${colors[tone]}`} > {icon}
  </div>
  </div>
  );
}

function UrbanRevenueTrendPanel({
  rows,
  period,
  selected,
  options,
  onChange,
}: {
  rows: MonthlyRevenueRow[];
  period: string;
  selected: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
}) {
  return (
  <div className="rounded-[24px] bg-[#181818] p-5 ring-1 ring-white/[0.05]">
  <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
  <div>
  <h2 className="text-[18px] font-black text-white">Revenue Trend</h2>
  <p className="mt-1 text-xs leading-5 text-[#8ea0a8]">
  Payment-confirmed monthly movement.
  </p>
  </div>

  <select
  value={selected}
  onChange={(event) => onChange(event.target.value)}
  className="h-11 rounded-[12px] border border-white/[0.08] bg-[#111111] px-4 text-sm font-bold text-white outline-none transition hover:bg-[#151515] focus:border-[#12d7e6]/45" > {options.map((option) => (
  <option key={option.value} value={option.value}>
  {option.label}
  </option>
  ))}
  </select>
  </div>

  <div className="rounded-[20px] bg-[#121212] p-4 ring-1 ring-white/[0.03]">
  <ApexUrbanRevenueAreaChart rows={rows} />
  </div>

  <div className="mt-4 flex items-center justify-between text-[11px] font-black uppercase tracking-[0.16em] text-[#70828b]">
  <span>{period}</span>
  <span>Collection overlay</span>
  </div>
  </div>
  );
}

function CouncilRevenuePanel({
  rows,
}: {
  rows: ReturnType<typeof buildCouncilKpiRows>;
}) {
  return (
  <div className="rounded-[24px] bg-[#181818] p-5 ring-1 ring-white/[0.05]">
  <div className="mb-5 flex items-start justify-between gap-4">
  <div>
  <h2 className="text-[18px] font-black text-white">
  Council Comparison
  </h2>
  <p className="mt-1 text-xs leading-5 text-[#8ea0a8]">
  Rent and collection by council.
  </p>
  </div>
  <span className="rounded-full bg-[#0d919c]/15 px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-[#55f3ff]">
  Council
  </span>
  </div>

  <div className="rounded-[20px] bg-[#121212] p-4 ring-1 ring-white/[0.03]">
  <ApexCouncilBarChart rows={rows} />
  </div>
  </div>
  );
}

function DistrictKpiPanel({
  rows,
  totals,
}: {
  rows: ReturnType<typeof buildCouncilKpiRows>;
  totals: {
  properties: number;
  units: number;
  tenants: number;
  landlords: number;
  };
}) {
  return (
  <section className="rounded-[24px] bg-[#181818] p-5 ring-1 ring-white/[0.05]">
  <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
  <div>
  <h2 className="text-[18px] font-black text-white">District KPIs</h2>
  <p className="mt-1 text-xs leading-5 text-[#8ea0a8]">
  Property, occupancy and payment indicators.
  </p>
  </div>

  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
  {[
  ["Properties", totals.properties],
  ["Units", totals.units],
  ["Tenants", totals.tenants],
  ["Landlords", totals.landlords],
  ].map(([label, value]) => (
  <div
  key={String(label)}
  className="rounded-2xl bg-[#202020] px-4 py-3 ring-1 ring-white/[0.04]" > <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#70828b]">
  {label}
  </p>
  <p className="mt-1 text-base font-black text-white">
  {n(value).toLocaleString()}
  </p>
  </div>
  ))}
  </div>
  </div>

  <div className="overflow-x-auto rounded-[18px] bg-[#111111] ring-1 ring-white/[0.035]">
  <table className="min-w-[960px] w-full text-left text-sm">
  <thead className="bg-white/[0.035] text-[10px] uppercase tracking-[0.22em] text-[#8ea0a8]">
  <tr>
  <th className="px-4 py-3">District</th>
  <th className="px-4 py-3 text-right">Props</th>
  <th className="px-4 py-3 text-right">Units</th>
  <th className="px-4 py-3 text-right">Occ.</th>
  <th className="px-4 py-3 text-right">Vacant</th>
  <th className="px-4 py-3">Occ. Rate</th>
  <th className="px-4 py-3 text-right">Rent</th>
  <th className="px-4 py-3 text-right">WHT</th>
  <th className="px-4 py-3 text-right">Levy</th>
  <th className="px-4 py-3 text-right">Public</th>
  <th className="px-4 py-3 text-right">Alerts</th>
  </tr>
  </thead>
  <tbody className="divide-y divide-white/[0.04]">
  {rows.map((row) => (
  <tr key={row.key} className="transition hover:bg-white/[0.025]">
  <td className="px-4 py-3 text-xs font-black uppercase text-white">
  {row.label}
  </td>
  <td className="px-4 py-3 text-right font-bold text-[#d7dddb]">
  {row.properties.toLocaleString()}
  </td>
  <td className="px-4 py-3 text-right font-bold text-[#d7dddb]">
  {row.units.toLocaleString()}
  </td>
  <td className="px-4 py-3 text-right font-black text-[#12d7e6]">
  {row.occupiedUnits.toLocaleString()}
  </td>
  <td className="px-4 py-3 text-right font-black text-[#59c86b]">
  {row.availableUnits.toLocaleString()}
  </td>
  <td className="px-4 py-3">
  <div className="flex items-center gap-3">
  <span className="w-10 rounded-full bg-white/[0.05] px-2 py-1 text-center text-[10px] font-black text-white">
  {row.occupancyRate}%
  </span>
  <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/[0.06]">
  <div
  className="h-full rounded-full bg-[#12d7e6]"
  style={{
  width: `${Math.min(100, row.occupancyRate)}%`,
  }}
  />
  </div>
  </div>
  </td>
  <td className="px-4 py-3 text-right font-black text-white">
  {compactMoney(row.totalRentAmount)}
  </td>
  <td className="px-4 py-3 text-right font-black text-[#ffb866]">
  {compactMoney(row.withholdingTax)}
  </td>
  <td className="px-4 py-3 text-right font-black text-[#59c86b]">
  {compactMoney(row.totalLevy)}
  </td>
  <td className="px-4 py-3 text-right font-black text-[#55f3ff]">
  {compactMoney(row.totalPublicCollection)}
  </td>
  <td className="px-4 py-3 text-right">
  <span className="rounded-full bg-red-500/10 px-2 py-1 text-[10px] font-black text-red-300">
  {row.alerts}
  </span>
  </td>
  </tr>
  ))}
  </tbody>
  </table>
  </div>
  </section>
  );
}

function OperationalMiniCard({
  title,
  subtitle,
  icon,
  rows,
  path,
  routerPush,
}: {
  title: string;
  subtitle: string;
  icon: ReactNode;
  rows: [string, number][];
  path: string;
  routerPush: (path: string) => void;
}) {
  return (
  <button
  onClick={() => routerPush(path)}
  className="rounded-[22px] bg-[#181818] p-5 text-left ring-1 ring-white/[0.05] transition hover:-translate-y-0.5 hover:bg-[#1d1d1d]" > <div className="flex items-center justify-between gap-4">
  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#12d7e6]">
  {icon}
  </div>
  <ArrowRight size={16} className="text-[#63747c]" />
  </div>
  <h3 className="mt-4 text-sm font-black text-white">{title}</h3>
  <p className="mt-1 text-[11px] text-[#8ea0a8]">{subtitle}</p>
  <div className="mt-4 space-y-2">
  {rows.map(([label, value]) => (
  <div
  key={label}
  className="flex items-center justify-between rounded-xl bg-[#111111] px-3 py-2 text-xs ring-1 ring-white/[0.025]" > <span className="font-bold text-[#8ea0a8]">{label}</span>
  <span className="font-black text-white">
  {n(value).toLocaleString()}
  </span>
  </div>
  ))}
  </div>
  </button>
  );
}

function ChartPanel({
  title,
  amount,
  children,
  stats,
  negative,
  period,
  insight,
}: any) {
  return (
  <div className="min-h-[560px] rounded-[24px] bg-[#181818] p-6 ring-1 ring-white/[0.05]">
  <div className="mb-6 flex justify-between gap-4">
  <div>
  <div className="flex flex-wrap items-center gap-3">
  <h2 className="text-base font-black text-white">{title}</h2>
  {period && (
  <span className="rounded-full bg-white/[0.04] px-3 py-1 text-[11px] font-black uppercase tracking-[0.18em] text-[#55f3ff] ring-1 ring-white/[0.06]">
  {period}
  </span>
  )}
  </div>

  {insight && (
  <p className="mt-3 max-w-xl text-xs leading-5 text-[#8ea0a8]">
  {insight}
  </p>
  )}

  {stats && (
  <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4">
  {stats.map(([label, value]: string[]) => (
  <div key={label}>
  <p className="text-xs text-[#9ca3af]">{label}</p>
  <h3 className="text-xl font-black text-[#d7dddb]">{value}</h3>
  </div>
  ))}
  </div>
  )}

  {!stats && (
  <div className="mt-6 flex items-end gap-3">
  <h3 className="text-[28px] font-black text-[#d7dddb]">
  {amount}
  </h3>
  <span
  className={`mb-1 text-sm font-black ${negative ? "text-[#ff401c]" : "text-[#59c86b]"}`} > {negative ? "-10.34%" : "+ Live"}
  </span>
  </div>
  )}
  </div>

  <button className="h-10 shrink-0 rounded-xl border border-white/[0.05] bg-[#202020] px-4 text-sm font-bold text-white transition hover:bg-[#252525]">
  Active Period
  </button>
  </div>

  <div className="mt-5 rounded-[20px] bg-[#151515] p-5 ring-1 ring-white/[0.03]">
  {children}
  </div>
  </div>
  );
}

function ApexUrbanRevenueAreaChart({ rows }: { rows: MonthlyRevenueRow[] }) {
  const options: ApexOptions = {
  chart: {
  type: "area",
  toolbar: { show: false },
  background: "transparent",
  foreColor: "#aab6ba",
  animations: { enabled: true, speed: 650 },
  zoom: { enabled: false },
  },
  colors: ["#0d919c", "#ff815e", "#59c86b", "#02b4fa"],
  stroke: {
  curve: "smooth",
  width: [3, 2.4, 2.4, 3],
  dashArray: [0, 4, 5, 0],
  },
  fill: {
  type: "gradient",
  gradient: {
  shadeIntensity: 0.25,
  opacityFrom: 0.28,
  opacityTo: 0.035,
  stops: [0, 92, 100],
  },
  },
  grid: {
  borderColor: "rgba(255,255,255,0.055)",
  strokeDashArray: 5,
  padding: { left: 8, right: 8 },
  },
  xaxis: {
  categories: rows.map((row) => row.month),
  axisBorder: { color: "rgba(255,255,255,0.08)" },
  axisTicks: { show: false },
  labels: { style: { colors: "#aab6ba", fontSize: "12px" } },
  },
  yaxis: {
  labels: {
  formatter: (value) => `TZS ${moneyAxis(Number(value))}`,
  style: { colors: "#aab6ba", fontSize: "11px" },
  },
  },
  tooltip: {
  theme: "dark",
  y: { formatter: (value) => money(Number(value)) },
  },
  legend: {
  position: "bottom",
  labels: { colors: "#d7dddb" },
  markers: { size: 6 },
  },
  dataLabels: { enabled: false },
  };

  return (
  <Chart
  options={options}
  series={[
  { name: "Total Rent", data: rows.map((row) => n(row.totalRentAmount)) },
  { name: "WHT 10%", data: rows.map((row) => n(row.withholdingTax)) },
  {
  name: "Levy 40%",
  data: rows.map((row) => n(row.councilLevy)),
  },
  {
  name: "Public Collection",
  data: rows.map(
  (row) =>
  n(row.totalPublicCollection) || n(row.withholdingTax) + n(row.councilLevy),
  ),
  },
  ]}
  type="area"
  height={365}
  />
  );
}

function ApexCouncilBarChart({
  rows,
}: {
  rows: ReturnType<typeof buildCouncilKpiRows>;
}) {
  const options: ApexOptions = {
  chart: {
  type: "bar",
  toolbar: { show: false },
  background: "transparent",
  foreColor: "#aab6ba",
  },
  colors: ["#0d919c", "#ff815e"],
  plotOptions: {
  bar: {
  horizontal: false,
  columnWidth: "44%",
  borderRadius: 5,
  borderRadiusApplication: "end",
  },
  },
  grid: { borderColor: "rgba(255,255,255,0.055)", strokeDashArray: 5 },
  xaxis: {
  categories: rows.map((row) => row.label),
  axisBorder: { color: "rgba(255,255,255,0.08)" },
  axisTicks: { show: false },
  labels: { style: { colors: "#aab6ba", fontSize: "11px" } },
  },
  yaxis: {
  labels: {
  formatter: (value) => `TZS ${moneyAxis(Number(value))}`,
  style: { colors: "#aab6ba", fontSize: "11px" },
  },
  },
  tooltip: {
  theme: "dark",
  y: { formatter: (value) => money(Number(value)) },
  },
  legend: {
  position: "bottom",
  labels: { colors: "#d7dddb" },
  markers: { size: 6 },
  },
  dataLabels: { enabled: false },
  };

  return (
  <Chart
  options={options}
  series={[
  {
  name: "Rent Economy",
  data: rows.map((row) => n(row.totalRentAmount)),
  },
  {
  name: "Public Collection",
  data: rows.map((row) => n(row.totalPublicCollection)),
  },
  ]}
  type="bar"
  height={335}
  />
  );
}

function DashboardCard({ title, children }: any) {
  return (
  <div className="rounded-[24px] bg-[#181818] p-5 ring-1 ring-white/[0.05]">
  <h2 className="mb-5 text-base font-black text-white">{title}</h2>
  {children}
  </div>
  );
}

function Progress({ label, value, color }: any) {
  const safeValue = Math.min(100, Math.max(0, n(value)));

  return (
  <div>
  <div className="mb-2 flex justify-between text-sm">
  <span className="text-[#d7dddb]">{label}</span>
  <span className="font-black text-white">{safeValue}%</span>
  </div>

  <div className="h-2 overflow-hidden rounded-full bg-[#303030]">
  <div
  className="h-full rounded-full transition-all duration-700"
  style={{ width: `${safeValue}%`, background: color }}
  />
  </div>
  </div>
  );
}

function InfoBox({ label, value }: any) {
  return (
  <div className="rounded-[16px] bg-[#232323] p-4 ring-1 ring-white/[0.03] transition hover:bg-white/[0.04]">
  <p className="text-sm text-[#999]">{label}</p>
  <h3 className="mt-2 text-xl font-black text-white">
  {n(value).toLocaleString()}
  </h3>
  </div>
  );
}

function SignalRow({ label, value }: any) {
  return (
  <div className="flex items-center justify-between rounded-[16px] bg-[#232323] p-4 ring-1 ring-white/[0.03] transition hover:bg-white/[0.04]">
  <span className="text-[#d7dddb]">{label}</span>
  <b className="text-white">{n(value).toLocaleString()}</b>
  </div>
  );
}

function StatusBadge({ status }: { status: ModuleRowData["status"] }) {
  const cls =
  status === "High"
  ? "bg-red-500/15 text-red-300"
  : status === "Pending"
  ? "bg-[#fedb33]/12 text-[#fedb33]"
  : "bg-[#59c86b]/12 text-[#59c86b]";

  return (
  <span className={`rounded-[8px] px-3 py-1 text-xs font-black ${cls}`}>
  {status}
  </span>
  );
}

type CouncilKpiRow = {
  key: string;
  label: string;
  properties: number;
  units: number;
  occupiedUnits: number;
  availableUnits: number;
  activeOccupancy: number;
  occupancyRate: number;
  totalPaidAmount: number;
  totalRentAmount: number;
  withholdingTax: number;
  tpomsLevy: number;
  councilLevy: number;
  totalLevy: number;
  totalPublicCollection: number;
  alerts: number;
};

function buildRevenueRangeOptions(rows: MonthlyRevenueRow[]) {
  const options = [{ label: revenuePeriod(rows), value: "ALL" }];

  rows.forEach((row, index) => {
  const label = row.year ? `${row.month} ${row.year}` : row.month;
  options.push({ label, value: `${row.month}-${row.year || ""}-${index}` });
  });

  return options;
}

function filterMonthlyRows(rows: MonthlyRevenueRow[], selected: string) {
  if (selected === "ALL") return rows;
  const index = Number(selected.split("-").pop());
  return Number.isFinite(index) && rows[index] ? [rows[index]] : rows;
}

function buildCouncilKpiRows(
  occupancyRows: StatMap[],
  collectionRows: StatMap[],
): CouncilKpiRow[] {
  const rows = new Map<string, CouncilKpiRow>();

  for (const item of occupancyRows || []) {
  const key = councilKey(
  item.councilName || item.name || item.council || "UNKNOWN",
  );
  const label = councilLabel(
  key,
  item.councilName || item.name || item.council,
  );
  rows.set(key, {
  key,
  label,
  properties: n(item.properties),
  units: n(item.units),
  occupiedUnits: n(item.occupiedUnits || item.occupied),
  availableUnits: n(item.availableUnits || item.available),
  activeOccupancy: n(item.activeOccupancy || item.active),
  occupancyRate: n(item.occupancyRate),
  totalPaidAmount: 0,
  totalRentAmount: 0,
  withholdingTax: 0,
  tpomsLevy: 0,
  councilLevy: 0,
  totalLevy: 0,
  totalPublicCollection: 0,
  alerts: n(item.alerts || item.activeAlerts || 0),
  });
  }

  for (const item of collectionRows || []) {
  const key = councilKey(
  item.councilName || item.name || item.council || "UNKNOWN",
  );
  const existing = rows.get(key) || {
  key,
  label: councilLabel(key, item.councilName || item.name || item.council),
  properties: 0,
  units: 0,
  occupiedUnits: 0,
  availableUnits: 0,
  activeOccupancy: 0,
  occupancyRate: 0,
  totalPaidAmount: 0,
  totalRentAmount: 0,
  withholdingTax: 0,
  tpomsLevy: 0,
  councilLevy: 0,
  totalLevy: 0,
  totalPublicCollection: 0,
  alerts: 0,
  };

  existing.totalPaidAmount = n(item.totalPaidAmount || item.totalPaid);
  existing.totalRentAmount = n(
  item.totalRentAmount || item.rentAmount || item.rentEconomy,
  );
  existing.withholdingTax = n(item.withholdingTax || item.wht);
  existing.tpomsLevy = n(
  item.tpomsLevy || item.governmentLevy || item.serviceFee,
  );
  existing.councilLevy = n(item.councilLevy);
  existing.totalLevy = existing.councilLevy;
  existing.totalPublicCollection =
  n(item.totalPublicCollection) ||
  existing.withholdingTax + existing.councilLevy;

  const inventoryUnits = n(item.units || item.totalUnits);
  const inventoryOccupiedUnits = n(item.occupiedUnits || item.occupied);
  const inventoryAvailableUnits = n(
  item.availableUnits || item.available || item.vacantUnits,
  );

  // Prefer real PropertyUnit inventory when the backend includes it on the
  // revenue row. This keeps council cards from using paid-activity counts
  // as total units, which can hide valid AVAILABLE units.
  if (inventoryUnits > 0) {
  existing.units = inventoryUnits;
  existing.occupiedUnits = Math.min(inventoryUnits, inventoryOccupiedUnits);
  existing.availableUnits = Math.min(
  inventoryUnits,
  inventoryAvailableUnits,
  );
  existing.activeOccupancy = Math.max(
  existing.activeOccupancy,
  existing.occupiedUnits,
  );
  }

  const linkedTotalUnits = Math.max(
  n(item.paymentLinkedTotalUnits),
  n(item.occupancyLinkedTotalUnits),
  n(item.paymentLinkedUnits),
  n(item.occupancyLinkedUnits),
  );
  const linkedOccupiedUnits = Math.max(
  n(item.paymentLinkedOccupiedUnits),
  n(item.occupancyLinkedUnits),
  n(item.paymentLinkedUnits),
  );

  // Production-safe fallback: when revenue is linked to a council but the
  // separately returned occupancy summary is missing/stale, do not show
  // impossible 0 inventory. Use paid rental activity from the same council.
  if (
  inventoryUnits <= 0 &&
  existing.totalRentAmount > 0 &&
  existing.units <= 0 &&
  linkedTotalUnits > 0
  ) {
  existing.units = linkedTotalUnits;
  }
  if (
  inventoryUnits <= 0 &&
  existing.totalRentAmount > 0 &&
  existing.occupiedUnits <= 0 &&
  linkedOccupiedUnits > 0
  ) {
  existing.occupiedUnits = Math.min(
  existing.units || linkedOccupiedUnits,
  linkedOccupiedUnits,
  );
  }
  if (existing.units > 0) {
  const derivedAvailableUnits = Math.max(
  0,
  existing.units - existing.occupiedUnits,
  );

  // Preserve actual AVAILABLE/vacant units returned by backend inventory.
  // Only derive available units when no explicit available count exists.
  if (existing.availableUnits <= 0 && derivedAvailableUnits > 0) {
  existing.availableUnits = derivedAvailableUnits;
  }

  existing.activeOccupancy = Math.max(
  existing.activeOccupancy,
  existing.occupiedUnits,
  );
  existing.occupancyRate = percent(existing.occupiedUnits, existing.units);
  }

  rows.set(key, existing);
  }

  return [...rows.values()]
  .filter((row) => {
  const hasInventory = n(row.units) > 0 || n(row.occupiedUnits) > 0;
  const hasRevenue =
  n(row.totalRentAmount) > 0 || n(row.totalPublicCollection) > 0;
  return hasInventory || hasRevenue;
  })
  .sort(
  (a, b) =>
  n(b.totalPublicCollection) - n(a.totalPublicCollection) ||
  n(b.totalRentAmount) - n(a.totalRentAmount) ||
  n(b.occupiedUnits) - n(a.occupiedUnits) ||
  a.label.localeCompare(b.label),
  );
}

function buildCouncilFilterOptions(rows: CouncilKpiRow[]) {
  return [
  { label: "All performing councils", value: "ALL" },
  ...rows.map((row) => ({ label: row.label, value: row.key })),
  ];
}

function filterCouncilKpiRows(rows: CouncilKpiRow[], selected: string) {
  if (selected && selected !== "ALL") {
  return rows.filter((row) => row.key === selected);
  }

  return [...rows]
  .sort(
  (a, b) =>
  n(b.totalPublicCollection) - n(a.totalPublicCollection) ||
  n(b.totalRentAmount) - n(a.totalRentAmount) ||
  n(b.occupiedUnits) - n(a.occupiedUnits),
  )
  .slice(0, 8);
}

function councilKey(value: unknown) {
  const text = String(value || "").toUpperCase();
  if (text.includes("ILALA")) return "ILALA";
  if (text.includes("KINONDONI")) return "KINONDONI";
  if (text.includes("UBUNGO")) return "UBUNGO";
  if (text.includes("TEMEKE")) return "TEMEKE";
  if (text.includes("KIGAMBONI")) return "KIGAMBONI";
  return text.replace(/\s+/g, "_") || "UNKNOWN";
}

function councilLabel(key: string, fallback?: unknown) {
  if (["ILALA", "KINONDONI", "UBUNGO", "TEMEKE", "KIGAMBONI"].includes(key))
  return key;
  return String(fallback || key)
  .replace(/ MUNICIPAL COUNCIL/i, "")
  .toUpperCase();
}

function normalizeModules(
  input: ModuleRowData[],
  fallback: StatMap,
): ModuleRowData[] {
  if (Array.isArray(input) && input.length > 0) {
  return input.map((item) => ({
  ...item,
  status: normalizeStatus(item.status),
  count: n(item.count),
  }));
  }

  return [
  {
  id: "properties",
  module: "Properties + GIS",
  type: "Registry",
  count: n(fallback.properties),
  status: "Active",
  roi: "12%",
  health: "100%",
  path: "/properties",
  },
  {
  id: "requests",
  module: "Rental Requests",
  type: "Workflow",
  count: n(fallback.requestsTotal),
  status: "Pending",
  roi: "10%",
  health: `${n(fallback.requestApprovalRate)}%`,
  path: "/rental-requests",
  },
  {
  id: "occupancy",
  module: "Occupancy Registry",
  type: "Verification",
  count: n(fallback.activeOccupancy),
  status: "Active",
  roi: "15%",
  health: `${n(fallback.occupancyRate)}%`,
  path: "/occupancy",
  },
  {
  id: "payments",
  module: "Payments & Tax",
  type: "Revenue",
  count: n(fallback.payments),
  status: "Active",
  roi: "11%",
  health: `${n(fallback.paymentCompletionRate)}%`,
  path: "/payments-tax",
  },
  {
  id: "compliance",
  module: "Compliance Alerts",
  type: "Enforcement",
  count: n(fallback.complianceAlerts),
  status: n(fallback.highPriorityAlerts) > 0 ? "High" : "Active",
  roi: "9%",
  health: "89%",
  path: "/compliance-alerts",
  },
  ];
}

function normalizeStatus(status: any): ModuleRowData["status"] {
  if (status === "High" || status === "HIGH") return "High";
  if (status === "Pending" || status === "PENDING") return "Pending";
  return "Active";
}

function normalizeMonthlyRows(rows: MonthlyRevenueRow[]): MonthlyRevenueRow[] {
  if (Array.isArray(rows) && rows.length > 0) {
  const normalized = rows.map((row) => ({
  month: row.month,
  year: row.year,
  totalPaidAmount: n(row.totalPaidAmount),
  totalRentAmount: n(row.totalRentAmount),
  withholdingTax: n(row.withholdingTax),
  tpomsLevy: n(row.tpomsLevy),
  councilLevy: n(row.councilLevy),
  serviceFee: n(row.serviceFee),
  totalPublicCollection:
  n(row.totalPublicCollection) || n(row.withholdingTax) + n(row.councilLevy),
  }));

  // Production dashboards should focus on the active collection period.
  // The backend can return a 12-month window with zero months before the seeded period
  // Trim only leading empty months so
  // real zero months inside the active period remain visible for reporting integrity.
  const firstRevenueIndex = normalized.findIndex(
  (row) =>
  n(row.totalPaidAmount) > 0 ||
  n(row.totalRentAmount) > 0 ||
  n(row.withholdingTax) > 0 ||
  n(row.tpomsLevy) > 0 ||
  n(row.councilLevy) > 0 ||
  n(row.serviceFee) > 0,
  );

  return firstRevenueIndex > 0
  ? normalized.slice(firstRevenueIndex)
  : normalized;
  }

  return fallbackMonths
  .slice(0, Math.max(1, new Date().getMonth() + 1))
  .map((month, index) => {
  const base = 775200;
  const factor = [
  0.12, 0.22, 0.28, 0.55, 0.5, 0.75, 0.62, 0.58, 0.45, 0.35, 0.7, 0.88,
  ][index];

  return {
  month,
  totalPaidAmount: Math.round(base * factor),
  totalRentAmount: Math.round(base * factor * 0.86),
  withholdingTax: Math.round(base * factor * 0.12),
  tpomsLevy: Math.round(base * factor * 0.08),
  councilLevy: Math.round(base * factor * 0.03),
  serviceFee: Math.round(base * factor * 0.02),
  };
  });
}

function n(value: unknown) {
  return Number(value || 0);
}

function percent(value: number, total: number) {
  if (!total) return 0;
  return Math.min(100, Math.round((value / total) * 100));
}

function money(value: number) {
  return `TZS ${Number(value || 0).toLocaleString()}`;
}

function compactMoney(value: number) {
  const safeValue = Number(value || 0);
  const abs = Math.abs(safeValue);
  if (abs >= 1_000_000_000)
  return `TZS ${(safeValue / 1_000_000_000).toFixed(abs >= 10_000_000_000 ? 1 : 2).replace(/\.0+$/, "")}B`;
  if (abs >= 1_000_000)
  return `TZS ${(safeValue / 1_000_000).toFixed(abs >= 100_000_000 ? 1 : 2).replace(/\.0+$/, "")}M`;
  if (abs >= 1_000)
  return `TZS ${(safeValue / 1_000).toFixed(1).replace(/\.0+$/, "")}K`;
  return `TZS ${Math.round(safeValue).toLocaleString()}`;
}

function moneyAxis(value: number) {
  const safeValue = Number(value || 0);
  if (Math.abs(safeValue) >= 1_000_000_000)
  return `${Math.round(safeValue / 1_000_000_000)}B`;
  if (Math.abs(safeValue) >= 1_000_000)
  return `${Math.round(safeValue / 1_000_000)}M`;
  if (Math.abs(safeValue) >= 1_000) return `${Math.round(safeValue / 1_000)}K`;
  return `${Math.round(safeValue)}`;
}

function revenuePeriod(rows: MonthlyRevenueRow[]) {
  if (!rows.length) return "Active Period";
  const first = rows[0];
  const last = rows[rows.length - 1];
  const firstLabel = first.year ? `${first.month} ${first.year}` : first.month;
  const lastLabel = last.year ? `${last.month} ${last.year}` : last.month;
  if (firstLabel === lastLabel) return firstLabel;
  return `${firstLabel} - ${lastLabel}`;
}

function strongestRevenueMonth(rows: MonthlyRevenueRow[]) {
  if (!rows.length) return "No revenue period yet";
  const strongest = rows.reduce((best, row) => {
  const rowCollection =
  n(row.totalPublicCollection) || n(row.withholdingTax) + n(row.councilLevy);
  const bestCollection =
  n(best.totalPublicCollection) || n(best.withholdingTax) + n(best.councilLevy);
  return rowCollection > bestCollection ? row : best;
  }, rows[0]);

  const collection =
  n(strongest.totalPublicCollection) ||
  n(strongest.withholdingTax) +
  n(strongest.councilLevy);
  const label = strongest.year
  ? `${strongest.month} ${strongest.year}`
  : strongest.month;
  return `${label} - ${money(collection)}`;
}







