"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  FileSpreadsheet,
  Home,
  Image as ImageIcon,
  Trash2,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  WalletCards,
  X,
} from "lucide-react";

import { apiFetch } from "@/lib/api";
import { getAuthUser, getToken, type AuthUser } from "@/lib/auth";
import { normalizeRole } from "@/lib/rbac/permissions";
import { TpomsAppShell } from "@/components/layout/tpoms-app-shell";
import {
  StatusBadge,
  formatDate,
  money,
} from "@/components/ui/tpoms-command-kit";

const TpomsPropertyPinPicker = dynamic(
  () => import("@/components/maps/tpoms-property-pin-picker"),
  {
  ssr: false,
  loading: () => (
  <div className="flex h-[280px] items-center justify-center rounded-[22px] bg-[var(--tp-card-row)] text-xs font-black uppercase tracking-[0.2em] text-[#9fb8c9] ring-1 ring-white/[0.06]">
  Loading map picker...
  </div>
  ),
  },
);

type Meta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

type PropertyRow = {
  id: string;
  propertyName: string;
  houseNumber?: string | null;
  propertyType?: string | null;
  verificationStatus?: string | null;
  listingStatus?: string | null;
  status?: string | null;
  landlordName?: string | null;
  landlordPhone?: string | null;
  landlordEmail?: string | null;
  region?: string | null;
  council?: string | null;
  ward?: string | null;
  localArea?: string | null;
  road?: string | null;
  mapAddress?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  createdAt?: string | null;
  units?: any[];
  propertyUnits?: any[];

  unitsCount: number;
  availableUnits: number;
  occupiedUnits: number;
  reservedUnits: number;
  expectedSoonUnits: number;
  pendingRequests: number;
  approvedRequests: number;
  activeOccupancies: number;
  totalRent: number;
  whtAmount: number;
  levyAmount: number;
  totalPayable: number;
  complianceAlerts: number;
  inspections: number;
  gisReady: boolean;
  riskScore: number;
  expectedSoonDates?: string[];
};

type PropertySignal = {
  propertyKey: string;
  propertyName: string;
  unitKey: string;
  unitNumber: string;
  tenantName?: string;
  expectedDate?: string | null;
  status: string;
  source: "OCCUPANCY" | "RENTAL_REQUEST" | "NOTIFICATION";
};

type PropertyPaymentSignal = {
  id: string;
  propertyKey: string;
  propertyId?: string | null;
  propertyName: string;
  unitKey: string;
  unitNumber: string;
  rentTotal: number;
  whtAmount: number;
  levyAmount: number;
  totalPayable: number;
  publicCollection: number;
  status: string;
};

type RoadNode = {
  id: string;
  name: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  mapAddress?: string | null;
};

type LocalAreaNode = {
  id: string;
  name: string;
  roads?: RoadNode[];
};

type WardNode = {
  id: string;
  name: string;
  localAreas?: LocalAreaNode[];
};

type CouncilNode = {
  id: string;
  name: string;
  wards?: WardNode[];
};

type RegionNode = {
  id: string;
  name: string;
  councils?: CouncilNode[];
};

type CreatePropertyForm = {
  propertyName: string;
  propertyType: string;
  houseNumber: string;
  plotNumber: string;
  blockNumber: string;
  totalUnits: string;
  regionId: string;
  councilId: string;
  wardId: string;
  localAreaId: string;
  roadId: string;
  mapAddress: string;
  latitude: string;
  longitude: string;
};

const createPropertyInitialForm: CreatePropertyForm = {
  propertyName: "",
  propertyType: "APARTMENT",
  houseNumber: "",
  plotNumber: "",
  blockNumber: "",
  totalUnits: "1",
  regionId: "",
  councilId: "",
  wardId: "",
  localAreaId: "",
  roadId: "",
  mapAddress: "",
  latitude: "",
  longitude: "",
};

type CreateUnitForm = {
  unitNumber: string;
  unitType: string;
  bedrooms: string;
  bathrooms: string;
  monthlyRent: string;
};

const createUnitInitialForm: CreateUnitForm = {
  unitNumber: "",
  unitType: "APARTMENT",
  bedrooms: "1",
  bathrooms: "1",
  monthlyRent: "120000",
};

const unitTypeOptions = [
  "APARTMENT",
  "SINGLE_ROOM",
  "HOUSE",
  "SHOP",
  "OFFICE",
  "HOSTEL",
];

const pageSize = 12;
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

const emptyMeta: Meta = {
  page: 1,
  limit: pageSize,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

const verificationOptions = [
  "ALL",
  "APPROVED",
  "PENDING",
  "UNDER_REVIEW",
  "REJECTED",
];
const statusOptions = [
  "ALL",
  "AVAILABLE",
  "OCCUPIED",
  "RESERVED",
  "EXPECTED_SOON",
];
const typeOptions = [
  "ALL",
  "HOUSE",
  "APARTMENT",
  "SINGLE_ROOM",
  "MIXED_USE",
  "SHOP",
  "OFFICE",
  "HOSTEL",
];
const gisOptions = ["ALL", "READY", "PENDING"];

export default function PropertiesPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [properties, setProperties] = useState<PropertyRow[]>([]);
  const [meta, setMeta] = useState<Meta>(emptyMeta);

  const [search, setSearch] = useState("");
  const [verification, setVerification] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [propertyType, setPropertyType] = useState("ALL");
  const [gis, setGis] = useState("ALL");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<PropertyRow | null>(null);
  const [unitTarget, setUnitTarget] = useState<PropertyRow | null>(null);
  const [showQuickUnitModal, setShowQuickUnitModal] = useState(false);
  const [quickUnitForm, setQuickUnitForm] = useState<CreateUnitForm>(
  createUnitInitialForm,
  );
  const [quickUnitCreating, setQuickUnitCreating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{
  type: "success" | "error";
  text: string;
  } | null>(null);
  const [showCreateProperty, setShowCreateProperty] = useState(false);
  const [creatingProperty, setCreatingProperty] = useState(false);
  const [locations, setLocations] = useState<RegionNode[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(false);
  const [createForm, setCreateForm] = useState<CreatePropertyForm>(
  createPropertyInitialForm,
  );

  useEffect(() => {
  const token = getToken();
  const auth = getAuthUser();

  if (!token || !auth) {
  router.replace("/");
  return;
  }

  setUser({ ...auth, role: normalizeRole(auth.role) });
  }, [router]);

  useEffect(() => {
  if (!user) return;
  load();
  }, [user]);

  useEffect(() => {
  setPage(1);
  }, [search, verification, status, propertyType, gis]);

  const filtered = useMemo(() => {
  const q = search.trim().toLowerCase();

  return properties.filter((row) => {
  const listingState = effectiveStatus(row);
  const matchesSearch =
  !q ||
  [
  row.propertyName,
  row.houseNumber || "",
  row.propertyType || "",
  row.landlordName || "",
  row.region || "",
  row.council || "",
  row.ward || "",
  row.localArea || "",
  row.road || "",
  row.mapAddress || "",
  ]
  .join(" ")
  .toLowerCase()
  .includes(q);

  const matchesVerification =
  verification === "ALL" ||
  verificationGroup(row.verificationStatus) === verification;

  const matchesStatus =
  status === "ALL" || propertyMatchesStatus(row, status);

  const matchesType =
  propertyType === "ALL" || normalize(row.propertyType) === propertyType;

  const matchesGis =
  gis === "ALL" || (gis === "READY" ? row.gisReady : !row.gisReady);

  return (
  matchesSearch &&
  matchesVerification &&
  matchesStatus &&
  matchesType &&
  matchesGis
  );
  });
  }, [properties, search, verification, status, propertyType, gis]);

  const expectedSoonFilterSummary = useMemo(() => {
  const expectedRows = filtered.filter(
  (row) => Number(row.expectedSoonUnits || 0) > 0,
  );
  const expectedUnits = expectedRows.reduce(
  (sum, row) => sum + Number(row.expectedSoonUnits || 0),
  0,
  );

  return {
  properties: expectedRows.length,
  units: expectedUnits,
  };
  }, [filtered]);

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
  const propertiesTotal = properties.length;
  const approved = properties.filter(
  (row) => normalize(row.verificationStatus) === "APPROVED",
  ).length;
  const pending = properties.filter(
  (row) => verificationGroup(row.verificationStatus) === "PENDING",
  ).length;
  const units = properties.reduce((sum, row) => sum + row.unitsCount, 0);
  const available = properties.reduce(
  (sum, row) => sum + row.availableUnits,
  0,
  );
  const occupied = properties.reduce(
  (sum, row) => sum + row.occupiedUnits,
  0,
  );
  const reserved = properties.reduce(
  (sum, row) => sum + row.reservedUnits,
  0,
  );
  const expectedSoon = properties.reduce(
  (sum, row) => sum + row.expectedSoonUnits,
  0,
  );
  const expectedSoonProperties = properties.filter(
  (row) => Number(row.expectedSoonUnits || 0) > 0,
  ).length;
  const requests = properties.reduce(
  (sum, row) => sum + row.pendingRequests,
  0,
  );
  const wht = properties.reduce((sum, row) => sum + row.whtAmount, 0);
  const levy = properties.reduce((sum, row) => sum + row.levyAmount, 0);
  const alerts = properties.reduce(
  (sum, row) => sum + row.complianceAlerts,
  0,
  );
  const gisReady = properties.filter((row) => row.gisReady).length;

  return {
  propertiesTotal,
  approved,
  pending,
  units,
  available,
  occupied,
  reserved,
  expectedSoon,
  expectedSoonProperties,
  requests,
  wht,
  levy,
  alerts,
  gisReady,
  };
  }, [properties]);

  async function load() {
  setLoading(true);
  setNotice(null);

  try {
  const [payload, signals, paymentSignals] = await Promise.all([
  loadPropertiesPayload(),
  loadPropertySignals(),
  loadPropertyPaymentSignals(),
  ]);

  const normalized = normalizeProperties(payload, user);
  const withSignals = enrichPropertiesWithSignals(normalized, signals);
  setProperties(enrichPropertiesWithPayments(withSignals, paymentSignals));
  } catch (error) {
  setNotice({
  type: "error",
  text:
  error instanceof Error
  ? error.message
  : "Failed to load property registry.",
  });
  setProperties([]);
  setMeta(emptyMeta);
  } finally {
  setLoading(false);
  }
  }

  async function loadPropertiesPayload() {
  const role = normalizeRole(user?.role);
  const endpoints =
  role === "LANDLORD"
  ? [
  "/properties/my/intelligence",
  "/properties/my",
  "/properties?scope=my&include=landlord,units,occupancies,requests,payments,alerts",
  "/available-houses/intelligence?availability=ALL&status=ALL&includeReserved=true&includeOccupied=true&includeExpected=true",
  "/available-houses?availability=ALL&status=ALL&includeReserved=true&includeOccupied=true&includeExpected=true",
  "/properties?include=landlord,units,occupancies,requests,payments,alerts",
  ]
  : [
  "/properties/intelligence",
  "/properties?include=landlord,units,occupancies,requests,payments,alerts",
  "/available-houses/intelligence?availability=ALL&status=ALL&includeReserved=true&includeOccupied=true&includeExpected=true",
  "/properties",
  ];

  let lastError: unknown = null;
  let lastPayload: any = null;

  for (const endpoint of endpoints) {
  try {
  const payload = await apiFetch<any>(endpoint);
  lastPayload = payload;

  const rows = normalizeProperties(payload, user);
  if (rows.length > 0) return payload;
  } catch (error) {
  lastError = error;
  }
  }

  if (lastPayload) return lastPayload;
  throw lastError instanceof Error
  ? lastError
  : new Error("Unable to load properties.");
  }

  // Landlord-only enrichment. Tenant /occupancy module is not touched here.
  // We mimic the tenant occupancy logic by using occupancy/request/notice signals,
  // but the display remains property-level for this page.
  async function loadPropertySignals(): Promise<PropertySignal[]> {
  const endpoints = [
  "/occupancy?status=ALL&scope=my&include=tenant,property,unit,landlord",
  "/occupancy",
  "/rental-requests?status=ALL&scope=my&include=tenant,property,unit,landlord",
  "/rental-requests?status=ALL",
  "/notifications?scope=my&include=all",
  "/notifications",
  ];

  const signals: PropertySignal[] = [];

  for (const endpoint of endpoints) {
  try {
  const payload = await apiFetch<any>(endpoint);
  const rows = extractPayloadRows(payload);

  if (endpoint.includes("/occupancy")) {
  signals.push(...rows.flatMap(occupancyToSignals));
  } else if (endpoint.includes("/rental-requests")) {
  signals.push(...rows.flatMap(rentalRequestToSignals));
  } else if (endpoint.includes("/notifications")) {
  signals.push(...rows.flatMap(notificationToSignals));
  }
  } catch {
  // Supplemental signal endpoints are optional. Properties should still load.
  }
  }

  return dedupeSignals(signals);
  }

  // Landlord-only tax/payment enrichment.
  // This mimics the /payments-tax calculation logic without touching Tenant or Payments modules.
  async function loadPropertyPaymentSignals(): Promise<
  PropertyPaymentSignal[] > {
  const endpoints = [
  "/payments-tax?scope=my&status=ALL&limit=1000&include=rentalRequest,property,unit,tenant,landlord",
  "/payments-tax?status=ALL&limit=1000",
  "/payments-tax",
  ];

  const signals: PropertyPaymentSignal[] = [];

  for (const endpoint of endpoints) {
  try {
  const payload = await apiFetch<any>(endpoint);
  const rows = extractPayloadRows(payload);

  signals.push(
  ...(rows
  .map(paymentToPropertySignal)
  .filter(Boolean) as PropertyPaymentSignal[]),
  );

  // If the scoped endpoint returns records, no need to risk broader fallback endpoints.
  if (signals.length > 0) break;
  } catch {
  // Optional payment enrichment. Properties must remain stable even if payments endpoint is unavailable.
  }
  }

  return dedupePaymentSignals(signals);
  }

  const canCreateProperty = normalizeRole(user?.role) === "LANDLORD";
  const canApproveProperties = [
  "SUPER_ADMIN",
  "NATIONAL_ADMIN",
  "REGISTRY_OFFICER",
  ].includes(normalizeRole(user?.role));

  const canVerifyGis = [
  "SUPER_ADMIN",
  "NATIONAL_ADMIN",
  "REGISTRY_OFFICER",
  "FIELD_OFFICER",
  "INSPECTOR",
  "REGIONAL_OFFICER",
  "DISTRICT_OFFICER",
  "COUNCIL_OFFICER",
  ].includes(normalizeRole(user?.role));

  const canRequestInspection = [
  "SUPER_ADMIN",
  "NATIONAL_ADMIN",
  "REGISTRY_OFFICER",
  "FIELD_OFFICER",
  "INSPECTOR",
  ].includes(normalizeRole(user?.role));

  const canManageUnits = ["SUPER_ADMIN", "NATIONAL_ADMIN", "LANDLORD"].includes(
  normalizeRole(user?.role),
  );

  async function openCreatePropertyModal() {
  setCreateForm(createPropertyInitialForm);
  setShowCreateProperty(true);
  if (!locations.length) {
  await loadLocationsForPropertyForm();
  }
  }

  async function loadLocationsForPropertyForm() {
  setLocationsLoading(true);

  try {
  const payload = await loadLocationsPayload();
  setLocations(normalizeLocationTree(payload));
  } catch (error) {
  setNotice({
  type: "error",
  text:
  error instanceof Error
  ? error.message
  : "Failed to load location hierarchy for property registration.",
  });
  } finally {
  setLocationsLoading(false);
  }
  }

  async function loadLocationsPayload() {
  const endpoints = ["/locations/tree", "/locations/hierarchy", "/locations"];
  let lastError: unknown = null;

  for (const endpoint of endpoints) {
  try {
  const payload = await apiFetch<any>(endpoint);
  if (payload) return payload;
  } catch (error) {
  lastError = error;
  }
  }

  throw lastError instanceof Error
  ? lastError
  : new Error("Unable to load location hierarchy.");
  }

  async function submitCreateProperty() {
  const role = normalizeRole(user?.role);
  if (role !== "LANDLORD") {
  setNotice({
  type: "error",
  text: "Only landlord users can register properties from this screen.",
  });
  return;
  }

  const propertyName = createForm.propertyName.trim();

  if (!propertyName) {
  setNotice({ type: "error", text: "Property name is required." });
  return;
  }

  if (
  !createForm.regionId ||
  !createForm.councilId ||
  !createForm.wardId ||
  !createForm.localAreaId
  ) {
  setNotice({
  type: "error",
  text: "Region, council, ward and area/mtaa are required.",
  });
  return;
  }

  setCreatingProperty(true);
  setNotice(null);

  try {
  const created = await apiFetch<PropertyRow>("/properties", {
  method: "POST",
  body: JSON.stringify({
  propertyName,
  propertyType: createForm.propertyType,
  houseNumber: createForm.houseNumber.trim() || null,
  plotNumber: createForm.plotNumber.trim() || null,
  blockNumber: createForm.blockNumber.trim() || null,
  totalUnits: Number(createForm.totalUnits || 1),
  regionId: createForm.regionId,
  councilId: createForm.councilId,
  wardId: createForm.wardId,
  localAreaId: createForm.localAreaId,
  roadId: createForm.roadId || null,
  mapAddress: createForm.mapAddress.trim() || null,
  latitude: createForm.latitude.trim() || null,
  longitude: createForm.longitude.trim() || null,
  }),
  });

  setShowCreateProperty(false);
  setCreateForm(createPropertyInitialForm);
  setNotice({
  type: "success",
  text: "Property registered successfully. Add units next, then Registry/Super Admin approval is required before tenants can request it.",
  });
  await load();

  if (created?.id) {
  router.push(`/properties/${created.id}`);
  }
  } catch (error) {
  setNotice({
  type: "error",
  text:
  error instanceof Error
  ? error.message
  : "Failed to register property.",
  });
  } finally {
  setCreatingProperty(false);
  }
  }

  function openQuickCreateUnit(property: PropertyRow) {
  setUnitTarget(property);
  setQuickUnitForm(createUnitInitialForm);
  setNotice(null);
  setShowQuickUnitModal(true);
  }

  async function submitQuickCreateUnit() {
  if (!unitTarget?.id) {
  setNotice({ type: "error", text: "Select a valid property before adding a unit." });
  return;
  }

  if (!quickUnitForm.unitNumber.trim()) {
  setNotice({ type: "error", text: "Unit number is required." });
  return;
  }

  const monthlyRent = Number(quickUnitForm.monthlyRent || 0);
  if (!monthlyRent || monthlyRent <= 0) {
  setNotice({ type: "error", text: "Monthly rent must be greater than zero." });
  return;
  }

  setQuickUnitCreating(true);
  setNotice(null);

  try {
  await apiFetch("/properties/units", {
  method: "POST",
  body: JSON.stringify({
  propertyId: unitTarget.id,
  unitNumber: quickUnitForm.unitNumber.trim(),
  unitType: quickUnitForm.unitType,
  bedrooms: Number(quickUnitForm.bedrooms || 0),
  bathrooms: Number(quickUnitForm.bathrooms || 0),
  monthlyRent,
  status: "AVAILABLE",
  }),
  });

  setShowQuickUnitModal(false);
  setUnitTarget(null);
  setQuickUnitForm(createUnitInitialForm);
  setNotice({ type: "success", text: "Unit added successfully." });
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to add unit.",
  });
  } finally {
  setQuickUnitCreating(false);
  }
  }

  async function approveProperty(row: PropertyRow) {
  if (!canApproveProperties) return;

  setLoading(true);
  setNotice(null);

  try {
  await apiFetch(`/properties/${row.id}/approve`, { method: "PATCH" });
  setNotice({
  type: "success",
  text: `${row.propertyName || "Property"} approved successfully.`,
  });
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text:
  error instanceof Error
  ? error.message
  : "Failed to approve property.",
  });
  } finally {
  setLoading(false);
  }
  }


  async function rejectProperty(row: PropertyRow) {
  if (!canApproveProperties) return;
  const reason = window.prompt(
  "Reason / correction note for landlord:",
  "Please review and correct the property details before approval.",
  );
  if (reason === null) return;

  setLoading(true);
  setNotice(null);

  try {
  await apiFetch(`/properties/${row.id}/reject`, {
  method: "PATCH",
  body: JSON.stringify({ reason }),
  });
  setNotice({
  type: "success",
  text: `${row.propertyName || "Property"} marked for correction/rejected.`,
  });
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to reject property.",
  });
  } finally {
  setLoading(false);
  }
  }

  async function verifyGisProperty(row: PropertyRow) {
  if (!canVerifyGis) return;

  setLoading(true);
  setNotice(null);

  try {
  await apiFetch(`/properties/${row.id}/verify-gis`, {
  method: "PATCH",
  body: JSON.stringify({
  latitude: row.latitude || undefined,
  longitude: row.longitude || undefined,
  mapAddress: row.mapAddress || undefined,
  note: "GIS/location reviewed from property registry.",
  }),
  });
  setNotice({
  type: "success",
  text: `${row.propertyName || "Property"} GIS/location review recorded.`,
  });
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to verify GIS/location.",
  });
  } finally {
  setLoading(false);
  }
  }

  async function requestInspection(row: PropertyRow) {
  if (!canRequestInspection) return;

  setLoading(true);
  setNotice(null);

  try {
  await apiFetch(`/properties/${row.id}/request-inspection`, {
  method: "PATCH",
  body: JSON.stringify({
  note: "Property field verification requested from officer property queue.",
  latitude: row.latitude || undefined,
  longitude: row.longitude || undefined,
  }),
  });
  setNotice({
  type: "success",
  text: `${row.propertyName || "Property"} queued for field inspection.`,
  });
  await load();
  } catch (error) {
  setNotice({
  type: "error",
  text: error instanceof Error ? error.message : "Failed to request inspection.",
  });
  } finally {
  setLoading(false);
  }
  }

  function exportPropertiesCsv() {
  const exportRows = filtered.length ? filtered : properties;

  if (!exportRows.length) {
  setNotice({
  type: "error",
  text: "No property records available to export.",
  });
  return;
  }

  const columns = [
  "Property ID",
  "Property",
  "House Number",
  "Type",
  "Verification",
  "Availability",
  "Landlord",
  "Phone",
  "Email",
  "Region",
  "Council",
  "Ward",
  "Area/Mtaa",
  "Road/Street",
  "Map Address",
  "Latitude",
  "Longitude",
  "Units",
  "Available",
  "Occupied",
  "Reserved",
  "Expected Soon",
  "Pending Requests",
  "Active Occupancies",
  "Rent Total",
  "WHT 10%",
  "Levy 40%",
  "Total Payable",
  "GIS Ready",
  "Risk Score",
  "Created At",
  ];

  const csvRows = exportRows.map((row) => [
  row.id,
  row.propertyName,
  row.houseNumber || "",
  row.propertyType || "",
  row.verificationStatus || "",
  effectiveStatus(row),
  row.landlordName || "",
  row.landlordPhone || "",
  row.landlordEmail || "",
  row.region || "",
  row.council || "",
  row.ward || "",
  row.localArea || "",
  row.road || "",
  row.mapAddress || "",
  row.latitude || "",
  row.longitude || "",
  row.unitsCount,
  row.availableUnits,
  row.occupiedUnits,
  row.reservedUnits,
  row.expectedSoonUnits,
  row.pendingRequests,
  row.activeOccupancies,
  row.totalRent,
  row.whtAmount,
  row.levyAmount,
  row.totalPayable,
  row.gisReady ? "YES" : "NO",
  row.riskScore,
  csvDate(row.createdAt),
  ]);

  downloadCsv(
  `tpoms-properties-${normalizeRole(user?.role).toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`,
  [columns, ...csvRows],
  );

  setNotice({
  type: "success",
  text: `Exported ${exportRows.length.toLocaleString()} propert${exportRows.length === 1 ? "y" : "ies"} successfully.`,
  });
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
  activePath="/properties"
  title={
  normalizeRole(user.role) === "LANDLORD"
  ? "My Property Intelligence Control Center"
  : "Property Intelligence Control Center"
  }
  subtitle={
  normalizeRole(user.role) === "LANDLORD"
  ? "Landlord portfolio only: properties, units, requests, payments, WHT/Levy and occupancy linked to your profile."
  : "Property profile, GIS readiness, unit availability, occupancy status, landlord rental pipeline and payment-tax sync."
  }
  actions={
  <PropertyActions
  onCreate={canCreateProperty ? openCreatePropertyModal : undefined}
  onExport={exportPropertiesCsv}
  exportDisabled={!filtered.length}
  onRefresh={load}
  loading={loading}
  />
  } > <div className="space-y-6">
  {notice && <Notice notice={notice} />}

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
  <Metric
  title="Properties"
  value={stats.propertiesTotal}
  icon={<Building2 size={20} />}
  />
  <Metric
  title="Approved"
  value={stats.approved}
  icon={<CheckCircle2 size={20} />}
  />
  <Metric
  title="Pending"
  value={stats.pending}
  icon={<AlertTriangle size={20} />}
  />
  <Metric title="Units" value={stats.units} icon={<Home size={20} />} />
  <Metric
  title="Available"
  value={stats.available}
  icon={<Home size={20} />}
  />
  <Metric
  title="Occupied"
  value={stats.occupied}
  icon={<MapPin size={20} />}
  />
  </section>

  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
  <Metric
  title="Reserved"
  value={stats.reserved}
  icon={<ShieldAlert size={20} />}
  />
  <Metric
  title="Expected Soon"
  value={stats.expectedSoonProperties}
  icon={<Navigation size={20} />}
  />
  <Metric
  title="Pending Requests"
  value={stats.requests}
  icon={<AlertTriangle size={20} />}
  />
  <Metric
  title="WHT 10%"
  value={money(stats.wht)}
  icon={<WalletCards size={20} />}
  />
  <Metric
  title="Levy 40%"
  value={money(stats.levy)}
  icon={<WalletCards size={20} />}
  />
  <Metric
  title="GIS Ready"
  value={`${stats.gisReady}/${stats.propertiesTotal}`}
  icon={<MapPin size={20} />}
  />
  </section>

  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
  <div>
  <h2 className="text-lg font-black text-white">
  Property Registry
  </h2>
  <p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
  Live property intelligence with location, landlord ownership,
  unit availability, payment-tax sync, rental request readiness,
  payments and compliance status.
  </p>
  </div>

  <div className="grid w-full grid-cols-1 gap-3 md:grid-cols-2 xl:max-w-[980px] xl:grid-cols-5">
  <div className="xl:col-span-2">
  <SearchInput value={search} onChange={setSearch} />
  </div>
  <Select
  value={verification}
  onChange={setVerification}
  options={verificationOptions}
  allLabel="All verification"
  />
  <Select
  value={status}
  onChange={setStatus}
  options={statusOptions}
  allLabel="All availability"
  />
  <Select
  value={propertyType}
  onChange={setPropertyType}
  options={typeOptions}
  allLabel="All types"
  />
  </div>
  </div>

  <div className="mt-3 grid gap-3 md:grid-cols-3 xl:grid-cols-[1fr_260px_240px_180px]">
  <div className="rounded-[18px] bg-[var(--tp-card-row)] px-4 py-3 text-sm text-[#9ca3af]">
  Showing property records based on role scope:{" "}
  <span className="font-black text-[#12d7e6]">
  {normalizeRole(user.role)}
  </span>
  </div>

  {status === "EXPECTED_SOON" && (
  <div className="rounded-[18px] bg-[#fedb33]/10 px-4 py-3 text-sm font-black text-[#fedb33] ring-1 ring-[#fedb33]/15">
  {expectedSoonFilterSummary.properties.toLocaleString()} expected
  soon properties /{" "}
  {expectedSoonFilterSummary.units.toLocaleString()} expected
  units
  </div>
  )}

  <Select
  value={gis}
  onChange={setGis}
  options={gisOptions}
  allLabel="All GIS status"
  />
  <button
  type="button"
  onClick={() => {
  setSearch("");
  setVerification("ALL");
  setStatus("ALL");
  setPropertyType("ALL");
  setGis("ALL");
  }}
  className="rounded-[16px] bg-[var(--tp-control-surface)] px-4 py-3 text-sm font-black text-white transition hover:bg-[var(--tp-control-hover)]" > Clear Filters
  </button>
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-3 border-b border-white/[0.05] pb-4 md:flex-row md:items-center md:justify-between">
  <div>
  <h3 className="text-sm font-black uppercase text-[#9fb8c9]">
  Property + GIS + Occupancy Intelligence
  </h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  Verified property stock, unit state, expected availability and
  compliance scoring. Expected Soon card counts properties to
  match this registry. Unit-level expected counts remain visible
  in the table.
  </p>
  </div>
  <PaginationControls
  meta={meta}
  loading={loading}
  setPage={setPage}
  />
  </div>

  <div className="mt-4 overflow-x-auto rounded-[20px] ring-1 ring-white/[0.05]">
  <table className="w-full min-w-[1960px] text-left text-sm">
  <thead className="bg-[var(--tp-card-row)] text-xs uppercase text-[#9fb8c9]">
  <tr>
  <th className="px-5 py-4">Property</th>
  <th className="px-5 py-4">Location</th>
  <th className="px-5 py-4">Landlord</th>
  <th className="px-5 py-4">Type</th>
  <th className="px-5 py-4">Units</th>
  <th className="px-5 py-4">Available</th>
  <th className="px-5 py-4">Occupied</th>
  <th className="px-5 py-4">Reserved</th>
  <th className="px-5 py-4">Expected Soon</th>
  <th className="px-5 py-4">Next Available</th>
  <th className="px-5 py-4">Pending</th>
  <th className="px-5 py-4">WHT</th>
  <th className="px-5 py-4">Levy</th>
  <th className="px-5 py-4">GIS</th>
  <th className="px-5 py-4">Risk</th>
  <th className="px-5 py-4">Verification</th>
  <th className="min-w-[520px] px-5 py-4 text-right">Actions</th>
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05] bg-[var(--tp-card-row)] text-[#d7dddb]">
  {pageRows.map((row) => (
  <tr key={row.id} className="hover:bg-white/[0.025]">
  <td className="px-5 py-4">
  <div className="font-black text-white">
  {row.propertyName}
  </div>
  <div className="text-xs text-[#9ca3af]">
  {row.houseNumber || row.id}
  </div>
  </td>
  <td className="px-5 py-4">
  <div className="font-bold text-white">
  {row.council || "-"}
  </div>
  <div className="text-xs text-[#9ca3af]">
  {row.ward || "-"} - {row.localArea || "-"} - {" "}
  {row.road || "-"}
  </div>
  </td>
  <td className="px-5 py-4">
  <div className="font-bold text-white">
  {row.landlordName || "-"}
  </div>
  <div className="text-xs text-[#9ca3af]">
  {row.landlordPhone || row.landlordEmail || "-"}
  </div>
  </td>
  <td className="px-5 py-4">
  {normalize(row.propertyType).replaceAll("_", " ")}
  </td>
  <td className="px-5 py-4 font-black text-white">
  {row.unitsCount}
  </td>
  <td className="px-5 py-4 text-emerald-300">
  {row.availableUnits}
  </td>
  <td className="px-5 py-4 text-cyan-300">
  {row.occupiedUnits}
  </td>
  <td className="px-5 py-4 text-orange-300">
  {row.reservedUnits}
  </td>
  <td className="px-5 py-4 text-[#fedb33]">
  {row.expectedSoonUnits}
  </td>
  <td className="px-5 py-4">
  <ExpectedSoonDate dates={row.expectedSoonDates} />
  </td>
  <td className="px-5 py-4 text-orange-300">
  {row.pendingRequests}
  </td>
  <td className="px-5 py-4 text-orange-300">
  {money(row.whtAmount)}
  </td>
  <td className="px-5 py-4 text-cyan-300">
  {money(row.levyAmount)}
  </td>
  <td className="px-5 py-4">
  <span
  className={`rounded-full px-3 py-1 text-xs font-black ${
  row.gisReady
  ? "bg-emerald-500/10 text-emerald-300"
  : "bg-orange-500/10 text-orange-300"
  }`} > {row.gisReady ? "READY" : "PENDING"}
  </span>
  </td>
  <td className="px-5 py-4">
  <RiskBadge score={row.riskScore} />
  </td>
  <td className="px-5 py-4">
  <StatusBadge
  status={row.verificationStatus || "PENDING"}
  />
  </td>
  <td className="min-w-[520px] px-5 py-4">
  <div className="flex flex-nowrap items-center justify-end gap-1.5 whitespace-nowrap">
  {canApproveProperties &&
  normalize(row.verificationStatus) !==
  "APPROVED" && (
  <button
  type="button"
  onClick={() => approveProperty(row)}
  disabled={loading}
  className="inline-flex shrink-0 items-center gap-1.5 rounded-[11px] bg-emerald-500/10 px-2.5 py-2 text-[10px] font-black uppercase tracking-[0.04em] text-emerald-300 ring-1 ring-emerald-400/15 transition hover:bg-emerald-500/15 hover:text-emerald-200 disabled:opacity-60" > <CheckCircle2 size={12} />
  Approve
  </button>
  )}

  {canApproveProperties &&
  normalize(row.verificationStatus) !==
  "REJECTED" && (
  <button
  type="button"
  onClick={() => rejectProperty(row)}
  disabled={loading}
  className="inline-flex shrink-0 items-center gap-1.5 rounded-[11px] bg-red-500/10 px-2.5 py-2 text-[10px] font-black uppercase tracking-[0.04em] text-red-300 ring-1 ring-red-400/15 transition hover:bg-red-500/15 hover:text-red-200 disabled:opacity-60" > <X size={12} />
  Reject
  </button>
  )}

  {canVerifyGis && (
  <button
  type="button"
  onClick={() => verifyGisProperty(row)}
  disabled={loading}
  className="inline-flex shrink-0 items-center gap-1.5 rounded-[11px] bg-cyan-500/10 px-2.5 py-2 text-[10px] font-black uppercase tracking-[0.04em] text-cyan-300 ring-1 ring-cyan-400/15 transition hover:bg-cyan-500/15 hover:text-cyan-200 disabled:opacity-60" > <MapPin size={12} />
  Verify GIS
  </button>
  )}

  {canRequestInspection && (
  <button
  type="button"
  onClick={() => requestInspection(row)}
  disabled={loading}
  className="inline-flex shrink-0 items-center gap-1.5 rounded-[11px] bg-amber-500/10 px-2.5 py-2 text-[10px] font-black uppercase tracking-[0.04em] text-amber-300 ring-1 ring-amber-400/15 transition hover:bg-amber-500/15 hover:text-amber-200 disabled:opacity-60" > <AlertTriangle size={12} />
  Inspect
  </button>
  )}

  {canManageUnits && (
  <button
  type="button"
  onClick={() => openQuickCreateUnit(row)}
  className="inline-flex shrink-0 items-center gap-1.5 rounded-[11px] bg-emerald-500/10 px-2.5 py-2 text-[10px] font-black uppercase tracking-[0.04em] text-emerald-300 ring-1 ring-emerald-400/15 transition hover:bg-emerald-500/15 hover:text-emerald-200" > <Plus size={12} />
  Add Unit
  </button>
  )}

  <button
  type="button"
  onClick={() => setSelected(row)}
  className="inline-flex shrink-0 items-center gap-1.5 rounded-[11px] bg-white/[0.045] px-2.5 py-2 text-[10px] font-black uppercase tracking-[0.04em] text-slate-200 ring-1 ring-white/[0.08] transition hover:bg-white/[0.075] hover:text-white" > <Eye size={12} />
  Details
  </button>
  </div>
  </td>
  </tr>
  ))}

  {!pageRows.length && (
  <tr>
  <td
  colSpan={17}
  className="px-5 py-12 text-center text-[#9ca3af]" > No property records found.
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
  <h2 className="text-lg font-black text-white">
  Property Production Logic
  </h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  This page validates full property lifecycle from registration,
  verification, unit availability, request, payment, occupancy and
  compliance monitoring.
  </p>

  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  {[
  "1. Property registered with national location hierarchy and GIS coordinates.",
  "2. Officer verifies ownership and approves property profile.",
  "3. Units are listed with availability and rental cycle readiness.",
  "4. Tenant reserves available unit and unit becomes reserved.",
  "5. Landlord/officer approval generates WHT 10% and first month levy 40%.",
  "6. Payment confirmation activates occupancy and updates unit to occupied.",
  "7. Expected availability follows occupancy end date or move-out notice.",
  "8. Compliance alerts, inspections and audit logs track property risk.",
  ].map((item) => (
  <div
  key={item}
  className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm font-black text-white" > {item}
  </div>
  ))}
  </div>
  </section>
  </div>

  {showCreateProperty && (
  <CreatePropertyModal
  form={createForm}
  setForm={setCreateForm}
  locations={locations}
  locationsLoading={locationsLoading}
  creating={creatingProperty}
  onClose={() => {
  if (!creatingProperty) setShowCreateProperty(false);
  }}
  onSubmit={submitCreateProperty}
  />
  )}

  {selected && (
  <PropertyDetailsModal
  property={selected}
  role={user?.role || ""}
  onClose={() => setSelected(null)}
  onUnitCreated={async () => {
  setSelected(null);
  setNotice({ type: "success", text: "Unit added successfully." });
  await load();
  }}
  />
  )}

  {showQuickUnitModal && unitTarget && (
  <CreateUnitModal
  form={quickUnitForm}
  setForm={setQuickUnitForm}
  creating={quickUnitCreating}
  onClose={() => {
  if (!quickUnitCreating) {
  setShowQuickUnitModal(false);
  setUnitTarget(null);
  }
  }}
  onSubmit={submitQuickCreateUnit}
  />
  )}
  </TpomsAppShell>
  );
}

function normalizeProperties(
  payload: any,
  user: AuthUser | null,
): PropertyRow[] {
  const source = extractPayloadRows(payload);
  if (!Array.isArray(source) || source.length === 0) return [];

  const propertyLikeRows = source.some(
  (item: any) =>
  item?.property ||
  item?.propertyName ||
  item?.propertyId ||
  item?.unitId ||
  item?.listingId ||
  item?.unitNumber,
  );

  const groupedSource =
  propertyLikeRows &&
  source.some(
  (item: any) => item?.unitId || item?.listingId || item?.unitNumber,
  )
  ? groupMarketplaceRowsIntoProperties(source)
  : source;

  return groupedSource
  .filter((item: any) => propertyBelongsToUser(item, user))
  .map((item: any): PropertyRow => {
  const units = item.units || item.propertyUnits || item.PropertyUnit || [];
  const listings =
  item.listings || item.propertyListings || item.Listing || [];
  const requests =
  item.rentalRequests ||
  item.requests ||
  listings.flatMap(
  (listing: any) => listing.rentalRequests || listing.requests || [],
  );
  const occupancies =
  item.occupancies ||
  units.flatMap(
  (unit: any) => unit.occupancies || unit.occupancyRecords || [],
  );
  const payments =
  item.payments ||
  requests.flatMap(
  (request: any) =>
  request.payments || request.paymentTransactions || [],
  );
  const alerts = item.complianceAlerts || item.alerts || [];
  const inspections = item.inspections || [];

  const availableUnits = Number(
  item.availableUnits ??
  units.filter(
  (unit: any) =>
  normalize(unit.status || unit.availabilityStatus) === "AVAILABLE",
  ).length ??
  0,
  );
  const occupiedUnits = Number(
  item.occupiedUnits ??
  units.filter((unit: any) =>
  ["OCCUPIED", "ACTIVE"].includes(
  normalize(unit.status || unit.availabilityStatus),
  ),
  ).length ??
  0,
  );
  const reservedUnits = Number(
  item.reservedUnits ??
  units.filter((unit: any) =>
  ["RESERVED", "PENDING_PAYMENT"].includes(
  normalize(unit.status || unit.availabilityStatus),
  ),
  ).length ??
  0,
  );
  const expectedSoonUnits = Number(
  item.expectedSoonUnits ??
  units.filter((unit: any) =>
  ["EXPECTED_AVAILABLE", "VACATING_SOON", "EXPECTED_SOON"].includes(
  normalize(unit.status || unit.availabilityStatus),
  ),
  ).length ??
  0,
  );

  const pendingRequests = Number(
  item.pendingRequests ??
  requests.filter((request: any) =>
  ["PENDING", "RESERVED", "APPROVED", "PAYMENT_PENDING"].includes(
  normalize(request.status),
  ),
  ).length ??
  0,
  );

  const whtAmount = Number(
  item.whtAmount ??
  payments.reduce(
  (sum: number, payment: any) =>
  sum +
  amount(
  payment.whtAmount ??
  payment.withholdingTax ??
  payment.governmentLevy ??
  payment.rawResponse?.whtAmount,
  ),
  0,
  ),
  );
  const levyAmount = Number(
  item.levyAmount ??
  payments.reduce(
  (sum: number, payment: any) =>
  sum +
  amount(
  payment.levyAmount ??
  payment.serviceFee ??
  payment.councilLevy ??
  payment.rawResponse?.firstMonthLevy,
  ),
  0,
  ),
  );
  const totalRent = Number(
  item.totalRent ??
  payments.reduce(
  (sum: number, payment: any) =>
  sum + amount(payment.rentAmount || payment.rentTotal),
  0,
  ),
  );
  const totalPayable = Number(
  item.totalPayable ??
  payments.reduce(
  (sum: number, payment: any) =>
  sum + amount(payment.amount || payment.totalPayable),
  0,
  ),
  );

  const lat = item.latitude ?? item.property?.latitude;
  const lng = item.longitude ?? item.property?.longitude;
  const riskScore = calculateRiskScore({
  alerts: alerts.length,
  inspections: inspections.length,
  pendingRequests,
  units: Number(item.unitsCount ?? units.length ?? 0),
  gisReady: Boolean(lat && lng),
  verificationStatus: item.verificationStatus || item.status,
  });

  return {
  id: String(
  item.id ||
  item.propertyId ||
  item.property?.id ||
  item.propertyName ||
  "property",
  ),
  propertyName:
  item.propertyName ||
  item.name ||
  item.title ||
  item.property?.propertyName ||
  item.property?.name ||
  "Property",
  houseNumber:
  item.houseNumber || item.code || item.property?.houseNumber,
  propertyType:
  item.propertyType || item.type || item.property?.propertyType,
  verificationStatus:
  item.verificationStatus ||
  item.property?.verificationStatus ||
  item.status ||
  "PENDING",
  listingStatus:
  item.listingStatus ||
  item.availabilityStatus ||
  effectiveListingStatus(availableUnits, occupiedUnits, reservedUnits),
  status: item.status,
  landlordName:
  item.landlord?.fullName ||
  item.landlordName ||
  item.ownerName ||
  item.property?.landlord?.fullName,
  landlordPhone:
  item.landlord?.phone ||
  item.landlordPhone ||
  item.property?.landlord?.phone,
  landlordEmail:
  item.landlord?.email ||
  item.landlordEmail ||
  item.property?.landlord?.email,
  region:
  item.region?.name ||
  item.regionName ||
  item.region ||
  item.property?.region?.name ||
  item.property?.region,
  council:
  item.council?.name ||
  item.councilName ||
  item.council ||
  item.property?.council?.name ||
  item.property?.council,
  ward:
  item.ward?.name ||
  item.wardName ||
  item.ward ||
  item.property?.ward?.name ||
  item.property?.ward,
  localArea:
  item.localArea?.name ||
  item.localAreaName ||
  item.localArea ||
  item.area ||
  item.property?.localArea,
  road:
  item.road?.name ||
  item.roadName ||
  item.road ||
  item.street ||
  item.property?.road,
  mapAddress: item.mapAddress || item.property?.mapAddress,
  latitude: lat,
  longitude: lng,
  createdAt: item.createdAt,
  unitsCount: Number(item.unitsCount ?? units.length ?? 0),
  availableUnits,
  occupiedUnits,
  reservedUnits,
  expectedSoonUnits,
  expectedSoonDates: Array.isArray(item.expectedSoonDates)
  ? item.expectedSoonDates.filter(isTodayOrFuture)
  : [],
  pendingRequests,
  approvedRequests: Number(
  item.approvedRequests ??
  requests.filter((r: any) => normalize(r.status) === "APPROVED")
  .length ??
  0,
  ),
  activeOccupancies: Number(
  item.activeOccupancies ??
  occupancies.filter((o: any) => normalize(o.status) === "ACTIVE")
  .length ??
  0,
  ),
  totalRent,
  whtAmount,
  levyAmount,
  totalPayable,
  complianceAlerts: Number(
  item.complianceAlertsCount ?? alerts.length ?? 0,
  ),
  inspections: Number(item.inspectionsCount ?? inspections.length ?? 0),
  gisReady: Boolean(lat && lng),
  riskScore: Number(item.riskScore ?? riskScore ?? 0),
  units,
  };
  });
}

function extractPayloadRows(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.properties)) return payload.properties;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.listings)) return payload.listings;
  return [];
}

function propertyBelongsToUser(item: any, user: AuthUser | null) {
  const role = normalizeRole(user?.role);
  if (role !== "LANDLORD") return true;

  const userKeys = new Set(
  [
  (user as any)?.landlordId,
  (user as any)?.personId,
  (user as any)?.profileId,
  (user as any)?.id,
  user?.email,
  (user as any)?.phone,
  user?.fullName,
  (user as any)?.name,
  ]
  .map(scopeKey)
  .filter(Boolean),
  );

  const itemKeys = [
  item.landlordId,
  item.landlord?.id,
  item.property?.landlordId,
  item.property?.landlord?.id,
  item.ownerId,
  item.landlordEmail,
  item.landlord?.email,
  item.property?.landlord?.email,
  item.landlordPhone,
  item.landlord?.phone,
  item.property?.landlord?.phone,
  item.landlordName,
  item.ownerName,
  item.landlord?.fullName,
  item.property?.landlord?.fullName,
  ]
  .map(scopeKey)
  .filter(Boolean);

  // If backend already returned /properties/my but without landlord metadata, accept the row.
  if (item.__alreadyScoped === true) return true;

  return itemKeys.some((key) => userKeys.has(key));
}

function scopeKey(value: any) {
  return String(value || "")
  .trim()
  .toLowerCase();
}

function groupMarketplaceRowsIntoProperties(rows: any[]) {
  const grouped = new Map<string, any>();

  rows.forEach((row) => {
  const propertyId = String(
  row.propertyId ||
  row.property?.id ||
  row.id ||
  row.propertyName ||
  "property",
  );
  const key =
  propertyId ||
  String(row.propertyName || row.property?.propertyName || "property");
  const existing = grouped.get(key);
  const expectedDate = futureDateFromAny(
  row.expectedAvailableDate ||
  row.expectedAvailabilityDate ||
  row.occupancyEndDate ||
  row.endDate ||
  row.currentOccupancy?.endDate ||
  row.moveOutDate,
  );
  const status = expectedDate
  ? "EXPECTED_SOON"
  : normalize(
  row.availabilityStatus ||
  row.availableStatus ||
  row.status ||
  row.unitAvailabilityStatus,
  );
  const monthlyRent = amount(
  row.monthlyRent || row.rentAmount || row.price || row.unit?.monthlyRent,
  );
  const unit = {
  id: row.unitId || row.propertyUnitId || row.unit?.id || row.id,
  unitNumber:
  row.unitNumber ||
  row.unit?.unitNumber ||
  row.propertyUnit?.unitNumber ||
  "Unit",
  unitType: row.unitType || row.propertyType || row.unit?.unitType,
  monthlyRent,
  status: status || "AVAILABLE",
  expectedAvailableDate: expectedDate,
  };

  if (!existing) {
  grouped.set(key, {
  ...row,
  id: propertyId,
  propertyId,
  propertyName:
  row.propertyName ||
  row.property?.propertyName ||
  row.property?.name ||
  "Property",
  houseNumber: row.houseNumber || row.property?.houseNumber,
  propertyType:
  row.propertyType || row.property?.propertyType || row.unitType,
  verificationStatus:
  row.verificationStatus ||
  row.property?.verificationStatus ||
  "APPROVED",
  landlordId:
  row.landlordId || row.property?.landlordId || row.landlord?.id,
  landlordName:
  row.landlordName ||
  row.landlord?.fullName ||
  row.property?.landlord?.fullName,
  landlordPhone:
  row.landlordPhone ||
  row.landlord?.phone ||
  row.property?.landlord?.phone,
  landlordEmail:
  row.landlordEmail ||
  row.landlord?.email ||
  row.property?.landlord?.email,
  region: row.region || row.regionName || row.property?.region,
  council: row.council || row.councilName || row.property?.council,
  ward: row.ward || row.wardName || row.property?.ward,
  localArea: row.localArea || row.area || row.property?.localArea,
  road: row.road || row.street || row.property?.road,
  latitude: row.latitude || row.property?.latitude,
  longitude: row.longitude || row.property?.longitude,
  units: [unit],
  unitsCount: 1,
  availableUnits: status === "AVAILABLE" ? 1 : 0,
  occupiedUnits: ["OCCUPIED", "ACTIVE"].includes(status) ? 1 : 0,
  reservedUnits: ["RESERVED", "PENDING_PAYMENT"].includes(status) ? 1 : 0,
  expectedSoonUnits: [
  "EXPECTED_AVAILABLE",
  "VACATING_SOON",
  "EXPECTED_SOON",
  ].includes(status)
  ? 1
  : 0,
  expectedSoonDates: expectedDate ? [expectedDate] : [],
  pendingRequests: 0,
  totalRent: 0,
  whtAmount: 0,
  levyAmount: 0,
  totalPayable: 0,
  });
  return;
  }

  existing.units.push(unit);
  existing.unitsCount += 1;
  if (status === "AVAILABLE") existing.availableUnits += 1;
  if (["OCCUPIED", "ACTIVE"].includes(status)) existing.occupiedUnits += 1;
  if (["RESERVED", "PENDING_PAYMENT"].includes(status))
  existing.reservedUnits += 1;
  if (
  ["EXPECTED_AVAILABLE", "VACATING_SOON", "EXPECTED_SOON"].includes(status)
  ) {
  existing.expectedSoonUnits += 1;
  if (expectedDate) {
  existing.expectedSoonDates = Array.from(
  new Set([...(existing.expectedSoonDates || []), expectedDate]),
  );
  }
  }
  });

  return Array.from(grouped.values());
}

function enrichPropertiesWithPayments(
  properties: PropertyRow[],
  payments: PropertyPaymentSignal[],
) {
  if (!payments.length) return properties;

  return properties.map((property) => {
  const propertyKeys = new Set(
  [
  property.id,
  property.propertyName,
  property.houseNumber,
  property.mapAddress,
  ]
  .map(propertySignalKey)
  .filter(Boolean),
  );

  const matched = payments.filter((payment) => {
  if (
  payment.propertyId &&
  propertyKeys.has(propertySignalKey(payment.propertyId))
  )
  return true;
  if (propertyKeys.has(payment.propertyKey)) return true;

  return fuzzyPropertyNameMatch(
  property.propertyName,
  payment.propertyName,
  );
  });

  if (!matched.length) return property;

  // Properties page should show confirmed payment/tax values.
  // If backend returns only paid records this is direct; if it returns mixed rows, we keep confirmed rows only.
  const confirmed = matched.filter((payment) =>
  ["PAID", "CONFIRMED", "COMPLETED", "ACTIVE"].includes(
  normalize(payment.status),
  ),
  );

  const source = confirmed.length
  ? confirmed
  : matched.filter((payment) => normalize(payment.status) !== "FAILED");

  const rentTotal = source.reduce(
  (sum, payment) => sum + amount(payment.rentTotal),
  0,
  );
  const whtAmount = source.reduce(
  (sum, payment) => sum + amount(payment.whtAmount),
  0,
  );
  const levyAmount = source.reduce(
  (sum, payment) => sum + amount(payment.levyAmount),
  0,
  );
  const totalPayable = source.reduce(
  (sum, payment) => sum + amount(payment.totalPayable),
  0,
  );

  if (!source.length) return property;

  return {
  ...property,
  totalRent: rentTotal || property.totalRent,
  whtAmount: whtAmount || property.whtAmount,
  levyAmount: levyAmount || property.levyAmount,
  totalPayable: totalPayable || property.totalPayable,
  };
  });
}

function paymentToPropertySignal(item: any): PropertyPaymentSignal | null {
  const request = item.rentalRequest || item.request || {};
  const occupancy =
  item.occupancy || item.occupancyRecord || request.occupancy || {};
  const property =
  item.property ||
  request.property ||
  request.listing?.property ||
  occupancy.property ||
  {};
  const unit =
  item.unit ||
  item.propertyUnit ||
  request.unit ||
  request.listing?.unit ||
  occupancy.unit ||
  {};
  const raw = item.rawResponse || item.metadata || {};

  const propertyId =
  item.propertyId ||
  property.id ||
  request.propertyId ||
  request.listing?.propertyId ||
  null;
  const propertyName = cleanSignalText(
  property.propertyName ||
  property.name ||
  item.propertyName ||
  request.propertyName ||
  request.listing?.propertyName,
  );

  if (!propertyId && !propertyName) return null;

  const unitNumber = cleanSignalText(
  unit.unitNumber ||
  item.unitNumber ||
  request.unitNumber ||
  request.listing?.unitNumber ||
  "-",
  );

  const monthlyRent = amount(
  item.monthlyRent ||
  request.monthlyRent ||
  unit.monthlyRent ||
  request.rentAmount ||
  item.rawResponse?.monthlyRent,
  );

  const cycle = Number(
  item.paymentCycleMonths ||
  request.paymentCycleMonths ||
  item.cycleMonths ||
  3,
  );
  const derivedRentTotal = monthlyRent * cycle;

  const rentTotal = amount(
  item.rentTotal ||
  item.rentAmount ||
  request.rentTotal ||
  raw.rentTotal ||
  derivedRentTotal,
  );

  const isNewTenantCharge = Boolean(
  item.isNewTenantCharge ??
  item.isFirstPayment ??
  request.isNewTenantCharge ??
  request.isFirstPayment ??
  raw.isNewTenantCharge ??
  raw.isFirstPayment ??
  !request.previousOccupancyId,
  );

  // Same /payments-tax logic:
  // WHT is 10% of rent total unless stored WHT exists.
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

  // Same /payments-tax protection:
  // If older records stored serviceFee/levy as 0 but total payable is correct,
  // derive levy from Total Payable - Rent Total - WHT.
  const derivedLevyFromTotal = Math.max(
  0,
  storedTotalPayable - rentTotal - whtAmount,
  );

  const levyAmount = amount(
  storedLevyAmount ||
  derivedLevyFromTotal ||
  (isNewTenantCharge ? Math.round(monthlyRent * 0.4) : 0),
  );

  const totalPayable = amount(
  storedTotalPayable || rentTotal + whtAmount + levyAmount,
  );

  return {
  id: String(
  item.id ||
  item.reference ||
  item.transactionRef ||
  `${propertyName}-${unitNumber}`,
  ),
  propertyId: propertyId ? String(propertyId) : null,
  propertyKey: propertySignalKey(propertyId || propertyName),
  propertyName,
  unitKey: propertySignalKey(
  unit.id || item.unitId || request.unitId || unitNumber,
  ),
  unitNumber,
  rentTotal,
  whtAmount,
  levyAmount,
  totalPayable,
  publicCollection: whtAmount + levyAmount,
  status: item.status || "PENDING",
  };
}

function dedupePaymentSignals(payments: PropertyPaymentSignal[]) {
  const seen = new Set<string>();

  return payments.filter((payment) => {
  const key = [
  payment.id,
  payment.propertyKey,
  payment.unitKey,
  payment.totalPayable,
  ].join("|");

  if (seen.has(key)) return false;
  seen.add(key);
  return true;
  });
}

function enrichPropertiesWithSignals(
  properties: PropertyRow[],
  signals: PropertySignal[],
) {
  if (!signals.length) return properties;

  return properties.map((property) => {
  const propertyKeys = new Set(
  [
  property.id,
  property.propertyName,
  property.houseNumber,
  property.mapAddress,
  ]
  .map(propertySignalKey)
  .filter(Boolean),
  );

  const matched = signals.filter((signal) => {
  if (propertyKeys.has(signal.propertyKey)) return true;
  return fuzzyPropertyNameMatch(property.propertyName, signal.propertyName);
  });

  if (!matched.length) return property;

  const unitKeys = new Set<string>();
  const expectedSoonDates = new Set<string>();

  matched.forEach((signal) => {
  if (signal.unitKey) unitKeys.add(signal.unitKey);
  if (signal.expectedDate && isTodayOrFuture(signal.expectedDate)) {
  expectedSoonDates.add(new Date(signal.expectedDate).toISOString());
  }
  });

  const existingExpected = Number(property.expectedSoonUnits || 0);
  const expectedSoonUnits = Math.max(
  existingExpected,
  unitKeys.size || matched.length || 1,
  );

  const units = (property.units || []).map((unit: any) => {
  const unitKey = propertySignalKey(
  unit.unitNumber || unit.name || unit.id,
  );
  const signal = matched.find(
  (item) => item.unitKey && item.unitKey === unitKey,
  );

  if (!signal) return unit;

  return {
  ...unit,
  status: "EXPECTED_SOON",
  expectedAvailableDate:
  signal.expectedDate || unit.expectedAvailableDate || unit.endDate,
  };
  });

  return {
  ...property,
  expectedSoonUnits,
  units,
  expectedSoonDates: Array.from(
  new Set([
  ...(property.expectedSoonDates || []),
  ...Array.from(expectedSoonDates),
  ]),
  ).sort((a, b) => new Date(a).getTime() - new Date(b).getTime()),
  };
  });
}

function propertyMatchesStatus(row: PropertyRow, selectedStatus: string) {
  const selected = normalize(selectedStatus);

  if (selected === "AVAILABLE") return row.availableUnits > 0;
  if (selected === "OCCUPIED") return row.occupiedUnits > 0;
  if (selected === "RESERVED") return row.reservedUnits > 0;
  if (selected === "EXPECTED_SOON") return row.expectedSoonUnits > 0;

  return effectiveStatus(row) === selected;
}

function occupancyToSignals(row: any): PropertySignal[] {
  const expectedDate =
  futureDateFromAny(
  row.expectedAvailableDate ||
  row.expectedAvailabilityDate ||
  row.expectedMoveOutDate ||
  row.moveOutDate ||
  row.endDate ||
  row.occupancyEndDate ||
  row.currentOccupancy?.endDate,
  ) || null;

  const status = normalize(
  row.status ||
  row.occupancyStatus ||
  row.currentOccupancy?.status ||
  (expectedDate ? "EXPECTED_SOON" : ""),
  );

  if (
  !expectedDate &&
  ![
  "EXPECTED_SOON",
  "EXPECTED_AVAILABLE",
  "VACATING_SOON",
  "NOTICE_GIVEN",
  ].includes(status)
  ) {
  return [];
  }

  return [
  buildPropertySignal(row, {
  source: "OCCUPANCY",
  status: "EXPECTED_SOON",
  expectedDate,
  }),
  ].filter(Boolean) as PropertySignal[];
}

function rentalRequestToSignals(row: any): PropertySignal[] {
  const expectedDate =
  futureDateFromAny(
  row.expectedAvailableDate ||
  row.expectedAvailabilityDate ||
  row.expectedMoveOutDate ||
  row.occupancyEndDate ||
  row.endDate ||
  row.moveOutDate,
  ) || null;

  const status = normalize(
  row.status || row.requestStatus || row.paymentStatus || "",
  );

  if (
  !expectedDate &&
  ![
  "EXPECTED_SOON",
  "EXPECTED_AVAILABLE",
  "VACATING_SOON",
  "NOTICE_GIVEN",
  ].includes(status)
  ) {
  return [];
  }

  return [
  buildPropertySignal(row, {
  source: "RENTAL_REQUEST",
  status: "EXPECTED_SOON",
  expectedDate,
  }),
  ].filter(Boolean) as PropertySignal[];
}

function notificationToSignals(row: any): PropertySignal[] {
  const text = [row.title, row.message, row.body, row.description, row.content]
  .filter(Boolean)
  .join(" ");
  const lower = text.toLowerCase();

  if (
  !lower.includes("move-out") &&
  !lower.includes("move out") &&
  !lower.includes("expected move-out") &&
  !lower.includes("expected available")
  ) {
  return [];
  }

  const expectedDate = futureDateFromAny(
  row.expectedMoveOutDate ||
  row.expectedAvailableDate ||
  row.metadata?.expectedMoveOutDate ||
  row.metadata?.expectedAvailableDate ||
  extractDateFromText(text),
  );

  const propertyName = cleanSignalText(
  row.propertyName ||
  row.property?.propertyName ||
  row.metadata?.propertyName ||
  extractPropertyNameFromText(text),
  );

  const unitNumber = cleanSignalText(
  row.unitNumber ||
  row.unit?.unitNumber ||
  row.metadata?.unitNumber ||
  extractUnitNumberFromText(text),
  );

  if (!propertyName || !expectedDate) return [];

  return [
  {
  propertyKey: propertySignalKey(propertyName),
  propertyName,
  unitKey: propertySignalKey(unitNumber || "unit"),
  unitNumber: unitNumber || "Unit",
  tenantName: cleanSignalText(
  row.tenantName || row.senderName || row.metadata?.tenantName,
  ),
  expectedDate,
  status: "EXPECTED_SOON",
  source: "NOTIFICATION",
  },
  ];
}

function buildPropertySignal(
  row: any,
  options: {
  source: PropertySignal["source"];
  status: string;
  expectedDate?: string | null;
  },
): PropertySignal | null {
  const propertyName = cleanSignalText(
  row.propertyName ||
  row.property?.propertyName ||
  row.property?.name ||
  row.property?.houseNumber ||
  row.listing?.propertyName ||
  row.rentalRequest?.propertyName,
  );

  const unitNumber = cleanSignalText(
  row.unitNumber ||
  row.unit?.unitNumber ||
  row.propertyUnit?.unitNumber ||
  row.listing?.unitNumber ||
  row.rentalRequest?.unitNumber,
  );

  if (!propertyName) return null;

  return {
  propertyKey: propertySignalKey(propertyName),
  propertyName,
  unitKey: propertySignalKey(
  unitNumber || row.unitId || row.propertyUnitId || "unit",
  ),
  unitNumber: unitNumber || "Unit",
  tenantName: cleanSignalText(
  row.tenantName || row.tenant?.fullName || row.person?.fullName,
  ),
  expectedDate: options.expectedDate || null,
  status: options.status,
  source: options.source,
  };
}

function dedupeSignals(signals: PropertySignal[]) {
  const seen = new Set<string>();

  return signals.filter((signal) => {
  const key = [
  signal.source,
  signal.propertyKey,
  signal.unitKey,
  signal.expectedDate || "",
  ].join("|");

  if (seen.has(key)) return false;
  seen.add(key);
  return true;
  });
}

function propertySignalKey(value: any) {
  return String(value || "")
  .trim()
  .toLowerCase()
  .replace(/\s+/g, " ")
  .replace(/[^a-z0-9 ]/g, "");
}

function fuzzyPropertyNameMatch(left?: string | null, right?: string | null) {
  const a = propertySignalKey(left);
  const b = propertySignalKey(right);

  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

function cleanSignalText(value: any) {
  const text = String(value || "").trim();
  return text || "";
}

function extractDateFromText(text: string) {
  const iso = text.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (iso?.[0]) return iso[0];

  const slash = text.match(/\b\d{1,2}\/\d{1,2}\/\d{4}\b/);
  if (slash?.[0]) return slash[0];

  return null;
}

function extractPropertyNameFromText(text: string) {
  const patterns = [
  /for\s+(.+?)\s+unit/i,
  /property\s+(.+?)\s+unit/i,
  /(GEEZ\s+HOUSE\s+\d+)/i,
  /([A-Z][A-Z0-9\s'-]+HOUSE\s+\d+)/i,
  ];

  for (const pattern of patterns) {
  const match = text.match(pattern);
  if (match?.[1]) return match[1].trim();
  }

  return "";
}

function extractUnitNumberFromText(text: string) {
  const match = text.match(/unit\s+([A-Za-z0-9 -]+)/i);
  if (!match?.[1]) return "";

  return match[1].replace(/\s+has\b.*/i, "").trim();
}

function futureDateFromAny(value: any) {
  if (!value) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return isTodayOrFuture(date) ? date.toISOString() : null;
}

function isTodayOrFuture(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return false;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const compare = new Date(date);
  compare.setHours(0, 0, 0, 0);

  return compare.getTime() >= today.getTime();
}

function displayDate(value?: string | null) {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-GB");
}

function ExpectedSoonDate({ dates }: { dates?: string[] }) {
  const futureDates = (dates || [])
  .filter(isTodayOrFuture)
  .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

  if (!futureDates.length) {
  return <span className="text-[#7d8790]">-</span>;
  }

  return (
  <div>
  <div className="font-black text-white">{displayDate(futureDates[0])}</div>
  <div className="mt-1 text-xs font-bold text-[#fedb33]">
  Move-out notice
  </div>
  </div>
  );
}

function normalize(value?: string | null) {
  return String(value || "")
  .trim()
  .toUpperCase();
}

function verificationGroup(value?: string | null) {
  const normalized = normalize(value);

  if (["PENDING", "UNDER_REVIEW", "IN_REVIEW"].includes(normalized)) {
  return "PENDING";
  }

  return normalized;
}

function effectiveListingStatus(
  available: number,
  occupied: number,
  reserved: number,
) {
  if (available > 0) return "AVAILABLE";
  if (reserved > 0) return "RESERVED";
  if (occupied > 0) return "OCCUPIED";
  return "EXPECTED_SOON";
}

function effectiveStatus(row: PropertyRow) {
  if (
  row.expectedSoonUnits > 0 &&
  row.availableUnits === 0 &&
  row.reservedUnits === 0
  )
  return "EXPECTED_SOON";
  if (row.availableUnits > 0) return "AVAILABLE";
  if (row.reservedUnits > 0) return "RESERVED";
  if (row.occupiedUnits > 0) return "OCCUPIED";
  if (row.expectedSoonUnits > 0) return "EXPECTED_SOON";
  return "PENDING";
}

function calculateRiskScore(input: {
  alerts: number;
  inspections: number;
  pendingRequests: number;
  units: number;
  gisReady: boolean;
  verificationStatus?: string | null;
}) {
  let score = 0;

  score += Math.min(input.alerts * 18, 60);
  score += Math.min(input.pendingRequests * 3, 18);
  if (!input.gisReady) score += 15;
  if (normalize(input.verificationStatus) !== "APPROVED") score += 15;
  if (input.units === 0) score += 10;

  return Math.min(score, 100);
}

function riskLevel(score: number) {
  if (score >= 60) return "HIGH";
  if (score >= 30) return "MEDIUM";
  return "LOW";
}

function amount(value: any) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function Metric({
  title,
  value,
  icon,
}: {
  title: string;
  value: ReactNode;
  icon: ReactNode;
}) {
  return (
  <div className="rounded-[22px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-center justify-between text-[#12d7e6]">
  <span className="text-xs font-black uppercase text-[#9fb8c9]">
  {title}
  </span>
  {icon}
  </div>
  <div className="mt-4 text-2xl font-black text-white">
  {typeof value === "number" ? value.toLocaleString() : value}
  </div>
  </div>
  );
}

function PropertyActions({
  onCreate,
  onExport,
  exportDisabled,
  onRefresh,
  loading,
}: {
  onCreate?: () => void;
  onExport: () => void;
  exportDisabled: boolean;
  onRefresh: () => void;
  loading: boolean;
}) {
  return (
  <div className="flex flex-wrap items-center justify-end gap-3">
  {onCreate && (
  <button
  type="button"
  onClick={onCreate}
  className="flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white shadow-lg shadow-cyan-950/20 transition hover:bg-[#0aa6b3]" > <Plus size={16} />
  Add Property
  </button>
  )}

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

function CreatePropertyModal({
  form,
  setForm,
  locations,
  locationsLoading,
  creating,
  onClose,
  onSubmit,
}: {
  form: CreatePropertyForm;
  setForm: (
  updater:
  | CreatePropertyForm
  | ((current: CreatePropertyForm) => CreatePropertyForm),
  ) => void;
  locations: RegionNode[];
  locationsLoading: boolean;
  creating: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const selectedRegion =
  locations.find((item) => item.id === form.regionId) || null;
  const councils = selectedRegion?.councils || [];
  const selectedCouncil =
  councils.find((item) => item.id === form.councilId) || null;
  const wards = selectedCouncil?.wards || [];
  const selectedWard = wards.find((item) => item.id === form.wardId) || null;
  const localAreas = selectedWard?.localAreas || [];
  const selectedLocalArea =
  localAreas.find((item) => item.id === form.localAreaId) || null;
  const roads = selectedLocalArea?.roads || [];

  function update<K extends keyof CreatePropertyForm>(
  key: K,
  value: CreatePropertyForm[K],
  ) {
  setForm((current) => ({ ...current, [key]: value }));
  }

  function selectRegion(value: string) {
  setForm((current) => ({
  ...current,
  regionId: value,
  councilId: "",
  wardId: "",
  localAreaId: "",
  roadId: "",
  }));
  }

  function selectCouncil(value: string) {
  setForm((current) => ({
  ...current,
  councilId: value,
  wardId: "",
  localAreaId: "",
  roadId: "",
  }));
  }

  function selectWard(value: string) {
  setForm((current) => ({
  ...current,
  wardId: value,
  localAreaId: "",
  roadId: "",
  }));
  }

  function selectLocalArea(value: string) {
  setForm((current) => ({ ...current, localAreaId: value, roadId: "" }));
  }

  function selectRoad(value: string) {
  const road = roads.find((item) => item.id === value);

  setForm((current) => ({
  ...current,
  roadId: value,
  latitude: road?.latitude ? String(road.latitude) : current.latitude,
  longitude: road?.longitude ? String(road.longitude) : current.longitude,
  mapAddress: road?.mapAddress || current.mapAddress,
  }));
  }

  const selectedLocationLabel = [
  roads.find((item) => item.id === form.roadId)?.name,
  selectedLocalArea?.name,
  selectedWard?.name,
  selectedCouncil?.name,
  selectedRegion?.name,
  ]
  .filter(Boolean)
  .join(", ");

  function applyExactPin(latitude: number, longitude: number, resolvedAddress?: string) {
  setForm((current) => ({
  ...current,
  latitude: latitude.toFixed(6),
  longitude: longitude.toFixed(6),
  mapAddress: resolvedAddress || current.mapAddress || selectedLocationLabel,
  }));
  }

  function applyResolvedMapAddress(resolvedAddress: string) {
  if (!resolvedAddress.trim()) return;
  setForm((current) => ({ ...current, mapAddress: resolvedAddress.trim() }));
  }

  function clearExactPin() {
  setForm((current) => ({ ...current, latitude: "", longitude: "" }));
  }

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4">
  <div>
  <h2 className="text-xl font-black text-white">Add Property</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Register a landlord property under your profile. Registry approval
  is required before tenants can request it.
  </p>
  </div>
  <button
  type="button"
  onClick={onClose}
  disabled={creating}
  className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)] disabled:opacity-50" > <X size={18} />
  </button>
  </div>

  <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
  <TextField
  label="Property Name"
  value={form.propertyName}
  onChange={(value) => update("propertyName", value)}
  placeholder="TPOMS TEST HOUSE 001"
  required
  />
  <TextField
  label="House Number"
  value={form.houseNumber}
  onChange={(value) => update("houseNumber", value)}
  placeholder="HOUSE 001"
  />
  <TextField
  label="Total Units"
  value={form.totalUnits}
  onChange={(value) =>
  update("totalUnits", value.replace(/\D/g, "") || "1")
  }
  placeholder="1"
  />

  <ModalSelect
  label="Property Type"
  value={form.propertyType}
  onChange={(value) => update("propertyType", value)}
  options={typeOptions
  .filter((item) => item !== "ALL")
  .map((item) => ({ id: item, name: item.replaceAll("_", " ") }))}
  required
  />
  <TextField
  label="Plot Number"
  value={form.plotNumber}
  onChange={(value) => update("plotNumber", value)}
  placeholder="Optional"
  />
  <TextField
  label="Block Number"
  value={form.blockNumber}
  onChange={(value) => update("blockNumber", value)}
  placeholder="Optional"
  />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="mb-4 flex items-center justify-between gap-3">
  <div>
  <h3 className="text-sm font-black uppercase text-[#9fb8c9]">
  Administrative Location
  </h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  Select from the existing TPOMS location hierarchy.
  </p>
  </div>
  {locationsLoading && (
  <span className="text-xs font-black text-[#12d7e6]">
  Loading locations...
  </span>
  )}
  </div>

  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
  <ModalSelect
  label="Region"
  value={form.regionId}
  onChange={selectRegion}
  options={locations.map((item) => ({
  id: item.id,
  name: item.name,
  }))}
  required
  />
  <ModalSelect
  label="Council"
  value={form.councilId}
  onChange={selectCouncil}
  options={councils.map((item) => ({
  id: item.id,
  name: item.name,
  }))}
  required
  disabled={!form.regionId}
  />
  <ModalSelect
  label="Ward"
  value={form.wardId}
  onChange={selectWard}
  options={wards.map((item) => ({ id: item.id, name: item.name }))}
  required
  disabled={!form.councilId}
  />
  <ModalSelect
  label="Area / Mtaa"
  value={form.localAreaId}
  onChange={selectLocalArea}
  options={localAreas.map((item) => ({
  id: item.id,
  name: item.name,
  }))}
  required
  disabled={!form.wardId}
  />
  <ModalSelect
  label="Road / Street"
  value={form.roadId}
  onChange={selectRoad}
  options={roads.map((item) => ({ id: item.id, name: item.name }))}
  disabled={!form.localAreaId}
  />
  </div>
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-3">
  <TextField
  label="Map Address"
  value={form.mapAddress}
  onChange={(value) => update("mapAddress", value)}
  placeholder="Road, mtaa, ward or exact place note"
  />
  <TextField
  label="Latitude"
  value={form.latitude}
  onChange={(value) => update("latitude", value)}
  placeholder="-6.792400"
  />
  <TextField
  label="Longitude"
  value={form.longitude}
  onChange={(value) => update("longitude", value)}
  placeholder="39.208300"
  />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.05]">
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
  <div>
  <h3 className="text-sm font-black uppercase tracking-[0.12em] text-[#9fb8c9]">
  Exact Property GIS Pin
  </h3>
  <p className="mt-1 text-xs text-[#9ca3af]">
  Click the map to capture the real building point. Use current
  location when registering from the site.
  </p>
  </div>
  {selectedLocationLabel && (
  <span className="max-w-full truncate rounded-full bg-[#0d919c]/10 px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em] text-[#12d7e6] ring-1 ring-[#12d7e6]/15">
  {selectedLocationLabel}
  </span>
  )}
  </div>

  <TpomsPropertyPinPicker
  latitude={form.latitude}
  longitude={form.longitude}
  locationLabel={selectedLocationLabel || "Dar es Salaam"}
  onPick={applyExactPin}
  onAddressPick={applyResolvedMapAddress}
  onClear={clearExactPin}
  />
  </div>

  <div className="mt-6 flex flex-col gap-3 rounded-[18px] bg-[#0d919c]/10 p-4 text-sm text-[#bdeff4] ring-1 ring-[#12d7e6]/15">
  <strong className="text-white">Flow note:</strong>
  Landlord-created properties are saved as PENDING. Super Admin or
  Registry Officer should approve the property before it becomes visible
  to tenants in Public Listings.
  </div>

  <div className="mt-6 flex flex-wrap justify-end gap-3">
  <button
  type="button"
  onClick={onClose}
  disabled={creating}
  className="rounded-[15px] bg-[var(--tp-control-surface)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--tp-control-hover)] disabled:opacity-50" > Cancel
  </button>
  <button
  type="button"
  onClick={onSubmit}
  disabled={creating}
  className="rounded-[15px] bg-[#0d919c] px-5 py-3 text-sm font-black text-white transition hover:bg-[#0aa6b3] disabled:opacity-50" > {creating ? "Saving..." : "Save Property"}
  </button>
  </div>
  </div>
  </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
  <label className="block">
  <span className="mb-2 block text-xs font-black uppercase text-[#9fb8c9]">
  {label} {required ? <span className="text-red-300">*</span> : null}
  </span>
  <input
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder={placeholder}
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition placeholder:text-[#7d8790] focus:border-[#12d7e6]/60"
  />
  </label>
  );
}

function ModalSelect({
  label,
  value,
  onChange,
  options,
  required,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ id: string; name: string }>;
  required?: boolean;
  disabled?: boolean;
}) {
  return (
  <label className="block">
  <span className="mb-2 block text-xs font-black uppercase text-[#9fb8c9]">
  {label} {required ? <span className="text-red-300">*</span> : null}
  </span>
  <select
  value={value}
  onChange={(event) => onChange(event.target.value)}
  disabled={disabled}
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60 disabled:cursor-not-allowed disabled:opacity-50" > <option value="">Select {label.toLowerCase()}</option>
  {options.map((option) => (
  <option key={option.id} value={option.id}>
  {option.name}
  </option>
  ))}
  </select>
  </label>
  );
}

function normalizeLocationTree(payload: any): RegionNode[] {
  const source = Array.isArray(payload)
  ? payload
  : Array.isArray(payload?.data)
  ? payload.data
  : Array.isArray(payload?.regions)
  ? payload.regions
  : [];

  return source.map((region: any) => ({
  id: String(region.id || ""),
  name: String(region.name || region.regionName || "Region"),
  councils: (region.councils || region.districts || []).map(
  (council: any) => ({
  id: String(council.id || ""),
  name: String(
  council.name ||
  council.councilName ||
  council.districtName ||
  "Council",
  ),
  wards: (council.wards || []).map((ward: any) => ({
  id: String(ward.id || ""),
  name: String(ward.name || ward.wardName || "Ward"),
  localAreas: (ward.localAreas || ward.streets || ward.mitaa || []).map(
  (area: any) => ({
  id: String(area.id || ""),
  name: String(
  area.name ||
  area.localAreaName ||
  area.streetName ||
  area.mtaa ||
  "Area",
  ),
  roads: (area.roads || []).map((road: any) => ({
  id: String(road.id || ""),
  name: String(
  road.name || road.roadName || road.streetName || "Road",
  ),
  latitude: road.latitude,
  longitude: road.longitude,
  mapAddress: road.mapAddress,
  })),
  }),
  ),
  })),
  }),
  ),
  }));
}

function SearchInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
  <div className="relative">
  <Search
  size={16}
  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#12d7e6]"
  />
  <input
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder="Search property, landlord, council, ward, road..."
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
  {option === "ALL" ? allLabel : option.replaceAll("_", " ")}
  </option>
  ))}
  </select>
  );
}

function RiskBadge({ score }: { score: number }) {
  const level = riskLevel(score);
  const className =
  level === "HIGH"
  ? "bg-red-500/10 text-red-300"
  : level === "MEDIUM"
  ? "bg-orange-500/10 text-orange-300"
  : "bg-emerald-500/10 text-emerald-300";

  return (
  <span className={`rounded-full px-3 py-1 text-xs font-black ${className}`}>
  {level} - {score}%
  </span>
  );
}

function Notice({
  notice,
}: {
  notice: { type: "success" | "error"; text: string };
}) {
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
  Showing page <span className="font-black text-white">{meta.page}</span>{" "}
  of <span className="font-black text-white">{meta.totalPages}</span> - {" "}
  <span className="font-black text-white">
  {meta.total.toLocaleString()}
  </span>{" "}
  entries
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
  <PagerButton
  disabled={loading || !meta.hasPreviousPage}
  onClick={() => setPage(1)} > <ChevronsLeft size={16} />
  </PagerButton>
  <PagerButton
  disabled={loading || !meta.hasPreviousPage}
  onClick={() => setPage(Math.max(1, meta.page - 1))} > <ChevronLeft size={16} />
  </PagerButton>
  <span className="rounded-xl bg-[#0d919c] px-4 py-2 text-sm font-black text-white">
  {meta.page}
  </span>
  <PagerButton
  disabled={loading || !meta.hasNextPage}
  onClick={() => setPage(Math.min(meta.totalPages, meta.page + 1))} > <ChevronRight size={16} />
  </PagerButton>
  <PagerButton
  disabled={loading || !meta.hasNextPage}
  onClick={() => setPage(meta.totalPages)} > <ChevronsRight size={16} />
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


function normalizeUnitImages(value: any): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
  return value.filter((item) => typeof item === "string" && item.trim()).map((item) => item.trim());
  }
  if (typeof value === "string") {
  try {
  return normalizeUnitImages(JSON.parse(value));
  } catch {
  return value.trim() ? [value.trim()] : [];
  }
  }
  return [];
}

function absoluteUploadUrl(url?: string | null) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function PropertyDetailsModal({
  property,
  role,
  onClose,
  onUnitCreated,
}: {
  property: PropertyRow;
  role: string;
  onClose: () => void;
  onUnitCreated: () => Promise<void> | void;
}) {
  const units = (property.units || property.propertyUnits || []).slice(0, 10);
  const [showCreateUnit, setShowCreateUnit] = useState(false);
  const [creatingUnit, setCreatingUnit] = useState(false);
  const [unitForm, setUnitForm] = useState<CreateUnitForm>(createUnitInitialForm);
  const [unitNotice, setUnitNotice] = useState<string | null>(null);
  const [uploadingUnitId, setUploadingUnitId] = useState<string | null>(null);

  const normalizedRole = normalizeRole(role);
  const compactRole = String(role || "")
  .trim()
  .toUpperCase()
  .replace(/[^A-Z]/g, "");

  const canManageUnits =
  ["LANDLORD", "SUPER_ADMIN", "NATIONAL_ADMIN"].includes(normalizedRole) ||
  ["LANDLORD", "SUPERADMIN", "NATIONALADMIN"].includes(compactRole);

  function openCreateUnitModal() {
  setUnitNotice(null);
  setUnitForm(createUnitInitialForm);
  setShowCreateUnit(true);
  }

  async function submitCreateUnit() {
  if (!property?.id) {
  setUnitNotice("Property profile is not ready.");
  return;
  }

  if (!unitForm.unitNumber.trim()) {
  setUnitNotice("Unit number is required.");
  return;
  }

  const monthlyRent = Number(unitForm.monthlyRent || 0);
  if (!monthlyRent || monthlyRent <= 0) {
  setUnitNotice("Monthly rent must be greater than zero.");
  return;
  }

  setCreatingUnit(true);
  setUnitNotice(null);

  try {
  await apiFetch("/properties/units", {
  method: "POST",
  body: JSON.stringify({
  propertyId: property.id,
  unitNumber: unitForm.unitNumber.trim(),
  unitType: unitForm.unitType,
  bedrooms: Number(unitForm.bedrooms || 0),
  bathrooms: Number(unitForm.bathrooms || 0),
  monthlyRent,
  status: "AVAILABLE",
  }),
  });

  setShowCreateUnit(false);
  setUnitForm(createUnitInitialForm);
  setUnitNotice("Unit added successfully.");
  await onUnitCreated();
  } catch (error) {
  setUnitNotice(error instanceof Error ? error.message : "Failed to add unit.");
  } finally {
  setCreatingUnit(false);
  }
  }

  async function uploadUnitPicture(unit: any, file?: File | null) {
  if (!unit?.id) {
  setUnitNotice("Unit profile is not ready for image upload.");
  return;
  }

  if (!file) return;

  if (!file.type.startsWith("image/")) {
  setUnitNotice("Please select a valid image file.");
  return;
  }

  if (file.size > 5 * 1024 * 1024) {
  setUnitNotice("Image must not exceed 5MB.");
  return;
  }

  const token = getToken();
  const formData = new FormData();
  formData.append("image", file);

  setUploadingUnitId(unit.id);
  setUnitNotice(null);

  try {
  const response = await fetch(`${API_URL}/properties/units/${unit.id}/images`, {
  method: "POST",
  headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  body: formData,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
  throw new Error(payload?.message || "Failed to upload unit picture.");
  }

  setUnitNotice("Unit picture uploaded successfully.");
  await onUnitCreated();
  } catch (error) {
  setUnitNotice(error instanceof Error ? error.message : "Failed to upload unit picture.");
  } finally {
  setUploadingUnitId(null);
  }
  }

  async function removeUnitPicture(unit: any, imageUrl: string) {
  if (!unit?.id || !imageUrl) return;

  setUploadingUnitId(unit.id);
  setUnitNotice(null);

  try {
  await apiFetch(`/properties/units/${unit.id}/images`, {
  method: "DELETE",
  body: JSON.stringify({ url: imageUrl }),
  });

  setUnitNotice("Unit picture removed successfully.");
  await onUnitCreated();
  } catch (error) {
  setUnitNotice(error instanceof Error ? error.message : "Failed to remove unit picture.");
  } finally {
  setUploadingUnitId(null);
  }
  }

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
  <div className="max-h-[90vh] w-full max-w-6xl overflow-auto rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-5">
  <div>
  <h3 className="text-2xl font-black">{property.propertyName}</h3>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Property intelligence profile - ownership, GIS, units, payments
  and compliance.
  </p>
  </div>
  <div className="flex flex-wrap items-center justify-end gap-3">
  {canManageUnits && (
  <button
  type="button"
  onClick={openCreateUnitModal}
  className="inline-flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0aa6b3]" > <Plus size={16} />
  Add Unit
  </button>
  )}
  <button
  type="button"
  onClick={onClose}
  className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)]" > <X size={18} />
  </button>
  </div>
  </div>

  {unitNotice && (
  <div className="mt-4 rounded-[18px] bg-[#0d919c]/10 px-4 py-3 text-sm font-bold text-[#bdeff4] ring-1 ring-[#12d7e6]/15">
  {unitNotice}
  </div>
  )}

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Landlord" value={property.landlordName || "-"} />
  <MiniInfo
  label="Type"
  value={normalize(property.propertyType).replaceAll("_", " ")}
  />
  <MiniInfo
  label="Verification"
  value={
  <StatusBadge status={property.verificationStatus || "PENDING"} />
  }
  />
  <MiniInfo
  label="GIS"
  value={property.gisReady ? "READY" : "PENDING"}
  />
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
  <MiniInfo label="Units" value={property.unitsCount} />
  <MiniInfo label="Available" value={property.availableUnits} />
  <MiniInfo label="Occupied" value={property.occupiedUnits} />
  <MiniInfo label="Reserved" value={property.reservedUnits} />
  <MiniInfo label="Expected Soon" value={property.expectedSoonUnits} />
  <MiniInfo
  label="Next Available"
  value={<ExpectedSoonDate dates={property.expectedSoonDates} />}
  />
  <MiniInfo label="Risk Score" value={`${property.riskScore}%`} />
  </div>

  <div className="mt-5 grid gap-4 md:grid-cols-3">
  <MiniInfo label="WHT 10%" value={money(property.whtAmount)} />
  <MiniInfo
  label="First Month Levy 40%"
  value={money(property.levyAmount)}
  />
  <MiniInfo
  label="Total Payable Pipeline"
  value={money(property.totalPayable)}
  />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <h4 className="font-black">Location & GIS</h4>
  <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  <MiniInfo label="Council" value={property.council || "-"} />
  <MiniInfo label="Ward" value={property.ward || "-"} />
  <MiniInfo label="Local Area" value={property.localArea || "-"} />
  <MiniInfo label="Road" value={property.road || "-"} />
  </div>
  <div className="mt-3 text-sm text-[#9ca3af]">
  Coordinates: {property.latitude || "-"}, {property.longitude || "-"}{" "} - Created: {formatDate(property.createdAt)}
  </div>
  </div>

  <div className="mt-6 rounded-[22px] bg-[var(--tp-card-row)] p-5">
  <div className="flex flex-wrap items-center justify-between gap-3">
  <div>
  <h4 className="font-black">Unit Preview</h4>
  <p className="mt-1 text-xs font-semibold text-[#9ca3af]">
  Add rentable units under this approved property before publishing to public listings.
  </p>
  </div>

  {canManageUnits && (
  <button
  type="button"
  onClick={openCreateUnitModal}
  className="inline-flex h-11 items-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0aa6b3]" > <Plus size={16} />
  Add Unit
  </button>
  )}
  </div>

  <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
  {units.map((unit: any) => {
  const unitImages = normalizeUnitImages(unit.imageUrls || unit.unitImageUrls || unit.images);
  const primaryImage = unitImages[0] || null;
  const uploadId = `unit-photo-${unit.id || unit.unitNumber}`;
  const busy = uploadingUnitId === unit.id;

  return (
  <div
  key={unit.id || unit.unitNumber}
  className="overflow-hidden rounded-[18px] bg-[var(--tp-card-row)] ring-1 ring-white/[0.05]" > <div className="relative h-40 bg-[var(--tp-card-row)]">
  {primaryImage ? (
  <img
  src={absoluteUploadUrl(primaryImage)}
  alt={`${unit.unitNumber || "Unit"} preview`}
  className="h-full w-full object-cover"
  />
  ) : (
  <div className="flex h-full w-full flex-col items-center justify-center gap-3 tpoms-hero-surface text-[#9fb8c9]">
  <ImageIcon size={30} />
  <span className="text-xs font-black uppercase tracking-[0.18em]">No unit photo</span>
  </div>
  )}

  <div className="absolute left-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs font-black text-white backdrop-blur">
  {unitImages.length ? `${unitImages.length} photo${unitImages.length > 1 ? "s" : ""}` : "Photo pending"}
  </div>
  </div>

  <div className="p-4">
  <div className="font-black">
  {unit.unitNumber || unit.name || "Unit"}
  </div>
  <div className="mt-1 text-sm text-[#9ca3af]">
  {unit.unitType || unit.type || property.propertyType || "-"} - Rent {money(unit.monthlyRent || 0)}
  </div>
  <div className="mt-3 flex flex-wrap items-center gap-2">
  <StatusBadge status={unit.status || "AVAILABLE"} />
  {unit.expectedAvailableDate && (
  <span className="rounded-full bg-[#fedb33]/10 px-3 py-1 text-xs font-black text-[#fedb33]">
  Expected {displayDate(unit.expectedAvailableDate)}
  </span>
  )}
  </div>

  <div className="mt-4 flex flex-wrap items-center gap-2">
  <input
  id={uploadId}
  type="file"
  accept="image/png,image/jpeg,image/webp"
  className="hidden"
  onChange={(event) => {
  const file = event.target.files?.[0] || null;
  uploadUnitPicture(unit, file);
  event.currentTarget.value = "";
  }}
  />
  <label
  htmlFor={uploadId}
  className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-[14px] px-4 text-xs font-black text-white transition ${
  busy
  ? "pointer-events-none bg-[#0d919c]/50 opacity-70"
  : "bg-[#0d919c] hover:bg-[#0aa6b3]"
  }`} > <ImageIcon size={15} />
  {busy ? "Uploading..." : unitImages.length ? "Add Photo" : "Upload Photo"}
  </label>

  {primaryImage && (
  <button
  type="button"
  onClick={() => removeUnitPicture(unit, primaryImage)}
  disabled={busy}
  className="inline-flex h-10 items-center gap-2 rounded-[14px] bg-red-500/15 px-4 text-xs font-black text-red-100 ring-1 ring-red-300/15 transition hover:bg-red-500/25 disabled:opacity-50" > <Trash2 size={15} />
  Remove
  </button>
  )}
  </div>
  <p className="mt-3 text-xs font-semibold text-[#7d8790]">
  Admin/Registry and the owning landlord can upload unit photos. JPG, PNG or WEBP up to 5MB.
  </p>
  </div>
  </div>
  );
  })}

  {!units.length && (
  <div className="rounded-[18px] bg-[var(--tp-card-row)] p-4 text-sm text-[#9ca3af]">
  <div>No units have been added under this property yet.</div>
  <button
  type="button"
  onClick={openCreateUnitModal}
  className="mt-4 inline-flex h-10 items-center gap-2 rounded-[14px] bg-[#0d919c] px-4 text-xs font-black text-white transition hover:bg-[#0aa6b3]" > <Plus size={12} />
  Add Unit Now
  </button>
  </div>
  )}
  </div>
  </div>
  </div>

  {showCreateUnit && (
  <CreateUnitModal
  form={unitForm}
  setForm={setUnitForm}
  creating={creatingUnit}
  onClose={() => {
  if (!creatingUnit) setShowCreateUnit(false);
  }}
  onSubmit={submitCreateUnit}
  />
  )}
  </div>
  );
}

function CreateUnitModal({
  form,
  setForm,
  creating,
  onClose,
  onSubmit,
}: {
  form: CreateUnitForm;
  setForm: (
  updater: CreateUnitForm | ((current: CreateUnitForm) => CreateUnitForm),
  ) => void;
  creating: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  function update<K extends keyof CreateUnitForm>(
  key: K,
  value: CreateUnitForm[K],
  ) {
  setForm((current) => ({ ...current, [key]: value }));
  }

  return (
  <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
  <div className="w-full max-w-3xl rounded-[28px] bg-[var(--tp-card-surface)] p-6 text-white shadow-2xl ring-1 ring-white/[0.08]">
  <div className="flex items-start justify-between gap-4">
  <div>
  <h2 className="text-xl font-black text-white">Add Unit</h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Add an available rental unit under this approved property.
  </p>
  </div>
  <button
  type="button"
  onClick={onClose}
  disabled={creating}
  className="rounded-2xl bg-[var(--tp-control-surface)] p-3 text-white transition hover:bg-[var(--tp-control-hover)] disabled:opacity-50" > <X size={18} />
  </button>
  </div>

  <div className="mt-6 grid gap-4 md:grid-cols-2">
  <UnitTextField
  label="Unit Number"
  value={form.unitNumber}
  onChange={(value) => update("unitNumber", value)}
  placeholder="A1"
  required
  />

  <label className="block">
  <span className="mb-2 block text-xs font-black uppercase text-[#9fb8c9]">
  Unit Type *
  </span>
  <select
  value={form.unitType}
  onChange={(event) => update("unitType", event.target.value)}
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition focus:border-[#12d7e6]/60" > {unitTypeOptions.map((item) => (
  <option key={item} value={item}>
  {item.replaceAll("_", " ")}
  </option>
  ))}
  </select>
  </label>

  <UnitTextField
  label="Bedrooms"
  value={form.bedrooms}
  onChange={(value) =>
  update("bedrooms", value.replace(/\D/g, "") || "0")
  }
  placeholder="1"
  />
  <UnitTextField
  label="Bathrooms"
  value={form.bathrooms}
  onChange={(value) =>
  update("bathrooms", value.replace(/\D/g, "") || "0")
  }
  placeholder="1"
  />
  <UnitTextField
  label="Monthly Rent"
  value={form.monthlyRent}
  onChange={(value) =>
  update("monthlyRent", value.replace(/\D/g, ""))
  }
  placeholder="120000"
  required
  />
  </div>

  <div className="mt-6 rounded-[18px] bg-[#0d919c]/10 p-4 text-sm text-[#bdeff4] ring-1 ring-[#12d7e6]/15">
  Unit status will be saved as <strong className="text-white">AVAILABLE</strong>.
  Once the property is approved, it becomes ready for tenant-facing listings.
  </div>

  <div className="mt-6 flex flex-wrap justify-end gap-3">
  <button
  type="button"
  onClick={onClose}
  disabled={creating}
  className="rounded-[15px] bg-white/[0.06] px-5 py-3 text-sm font-black text-white transition hover:bg-white/[0.1] disabled:opacity-50" > Cancel
  </button>
  <button
  type="button"
  onClick={onSubmit}
  disabled={creating}
  className="rounded-[15px] bg-[#0d919c] px-5 py-3 text-sm font-black text-white transition hover:bg-[#0aa6b3] disabled:opacity-50" > {creating ? "Saving..." : "Save Unit"}
  </button>
  </div>
  </div>
  </div>
  );
}

function UnitTextField({
  label,
  value,
  onChange,
  placeholder,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
  <label className="block">
  <span className="mb-2 block text-xs font-black uppercase text-[#9fb8c9]">
  {label} {required ? "*" : ""}
  </span>
  <input
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder={placeholder}
  className="h-12 w-full rounded-[16px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 text-sm font-bold text-white outline-none transition placeholder:text-[#6b7280] focus:border-[#12d7e6]/60"
  />
  </label>
  );
}

function downloadCsv(
  filename: string,
  rows: Array<Array<string | number | boolean | null | undefined>>,
) {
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
