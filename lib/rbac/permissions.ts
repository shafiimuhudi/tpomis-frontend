export type UserRole =
  | 'SUPER_ADMIN'
  | 'NATIONAL_ADMIN'
  | 'REGIONAL_OFFICER'
  | 'DISTRICT_OFFICER'
  | 'COUNCIL_OFFICER'
  | 'REGISTRY_OFFICER'
  | 'FIELD_OFFICER'
  | 'TASK_FORCE'
  | 'FINANCE_OFFICER'
  | 'TRA_OFFICER'
  | 'COMPLIANCE_OFFICER'
  | 'INSPECTOR'
  | 'AUDITOR'
  | 'DATA_ENTRY_CLERK'
  | 'LANDLORD'
  | 'TENANT';

export type MenuPermission = {
  label: string;
  path: string;
  roles: UserRole[];
};

export type ModulePermission = {
  key: string;
  title: string;
  roles: UserRole[];
};

export const ALL_ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'NATIONAL_ADMIN',
  'REGIONAL_OFFICER',
  'DISTRICT_OFFICER',
  'COUNCIL_OFFICER',
  'REGISTRY_OFFICER',
  'FIELD_OFFICER',
  'TASK_FORCE',
  'FINANCE_OFFICER',
  'TRA_OFFICER',
  'COMPLIANCE_OFFICER',
  'INSPECTOR',
  'AUDITOR',
  'DATA_ENTRY_CLERK',
  'LANDLORD',
  'TENANT',
];

export const ADMIN_ROLES: UserRole[] = ['SUPER_ADMIN', 'NATIONAL_ADMIN'];

export const GOVERNMENT_OFFICER_ROLES: UserRole[] = [
  'REGIONAL_OFFICER',
  'DISTRICT_OFFICER',
  'COUNCIL_OFFICER',
  'REGISTRY_OFFICER',
  'FIELD_OFFICER',
  'TASK_FORCE',
  'FINANCE_OFFICER',
  'TRA_OFFICER',
  'COMPLIANCE_OFFICER',
  'INSPECTOR',
  'DATA_ENTRY_CLERK',
];

export const OFFICER_OPERATION_ROLES: UserRole[] = [
  ...ADMIN_ROLES,
  ...GOVERNMENT_OFFICER_ROLES,
  'AUDITOR',
];

export const READ_ONLY_ROLES: UserRole[] = ['AUDITOR'];

export const MENU_PERMISSIONS: MenuPermission[] = [
  { label: 'Dashboard', path: '/dashboard', roles: ALL_ROLES },
  { label: 'Officer Workbench', path: '/officer-workbench', roles: OFFICER_OPERATION_ROLES },

  // Daily tenancy operation flow: find house -> request -> pay/tax -> active occupancy.
  {
  label: 'Available Houses',
  path: '/available-houses',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'TENANT', 'AUDITOR'],
  },
  {
  label: 'Rental Requests',
  path: '/rental-requests',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'LANDLORD', 'TENANT', 'AUDITOR'],
  },
  {
  label: 'Payments & Tax',
  path: '/payments-tax',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'FINANCE_OFFICER', 'TRA_OFFICER', 'LANDLORD', 'TENANT', 'AUDITOR'],
  },
  { label: 'My Occupancy', path: '/occupancy', roles: ['TENANT'] },
  { label: 'Tenant Occupancy', path: '/occupancy', roles: ['LANDLORD'] },
  {
  label: 'Occupancy',
  path: '/occupancy',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'COMPLIANCE_OFFICER', 'INSPECTOR', 'AUDITOR'],
  },

  // Registry backbone used by the operational flow.
  { label: 'My Properties', path: '/properties', roles: ['LANDLORD'] },
  {
  label: 'Properties + GIS',
  path: '/properties',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'TASK_FORCE', 'AUDITOR'],
  },
  {
  label: 'Landlords',
  path: '/landlords',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'AUDITOR'],
  },
  {
  label: 'Tenants',
  path: '/tenants',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'AUDITOR'],
  },

  // Post-onboarding monitoring, enforcement and communications.
  {
  label: 'Compliance Alerts',
  path: '/compliance-alerts',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'TASK_FORCE', 'COMPLIANCE_OFFICER', 'INSPECTOR', 'AUDITOR'],
  },
  {
  label: 'Inspections',
  path: '/inspections',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'TASK_FORCE', 'COMPLIANCE_OFFICER', 'INSPECTOR', 'AUDITOR'],
  },
  {
  label: 'Notifications',
  path: '/notifications',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'TASK_FORCE', 'FINANCE_OFFICER', 'TRA_OFFICER', 'COMPLIANCE_OFFICER', 'INSPECTOR', 'LANDLORD', 'TENANT'],
  },

  // Spatial and hierarchy support layers.
  {
  label: 'GIS Map',
  path: '/gis-map',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'TASK_FORCE', 'COMPLIANCE_OFFICER', 'INSPECTOR', 'AUDITOR'],
  },
  {
  label: 'Locations',
  path: '/locations',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'TASK_FORCE', 'AUDITOR'],
  },

  // Intelligence, governance and administration.
  {
  label: 'Reports & Analytics',
  path: '/reports',
  roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'FINANCE_OFFICER', 'TRA_OFFICER', 'COMPLIANCE_OFFICER', 'AUDITOR'],
  },
  { label: 'Audit Logs', path: '/audit-logs', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'AUDITOR'] },
  { label: 'Officers', path: '/officers', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN'] },
  { label: 'Users & Roles', path: '/users-roles', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN'] },
];

export const MODULE_PERMISSIONS: ModulePermission[] = [
  { key: 'officerWorkbench', title: 'Officer Workbench', roles: OFFICER_OPERATION_ROLES },
  { key: 'locations', title: 'Location Intelligence', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'TASK_FORCE', 'AUDITOR'] },
  { key: 'gis', title: 'GIS Interactive Map', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'TASK_FORCE', 'COMPLIANCE_OFFICER', 'INSPECTOR', 'AUDITOR'] },
  { key: 'landlords', title: 'Landlord Registry', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'AUDITOR'] },
  { key: 'properties', title: 'Properties + GIS', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'TASK_FORCE', 'LANDLORD', 'AUDITOR'] },
  { key: 'availableHouses', title: 'Available Houses', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'TENANT', 'AUDITOR'] },
  { key: 'tenants', title: 'Tenant Registry', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'AUDITOR'] },
  { key: 'rentalRequests', title: 'Rental Requests', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'LANDLORD', 'TENANT', 'AUDITOR'] },
  { key: 'occupancy', title: 'Occupancy Registry', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'COMPLIANCE_OFFICER', 'INSPECTOR', 'LANDLORD', 'TENANT', 'AUDITOR'] },
  { key: 'payments', title: 'Payments & Tax Tracking', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'FINANCE_OFFICER', 'TRA_OFFICER', 'LANDLORD', 'TENANT', 'AUDITOR'] },
  { key: 'compliance', title: 'Compliance Alerts', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'TASK_FORCE', 'COMPLIANCE_OFFICER', 'INSPECTOR', 'AUDITOR'] },
  { key: 'inspections', title: 'Inspection & Field Verification', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'TASK_FORCE', 'COMPLIANCE_OFFICER', 'INSPECTOR', 'AUDITOR'] },
  { key: 'notifications', title: 'Notification Center', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'TASK_FORCE', 'FINANCE_OFFICER', 'TRA_OFFICER', 'COMPLIANCE_OFFICER', 'INSPECTOR', 'LANDLORD', 'TENANT'] },
  { key: 'reports', title: 'Reports & Analytics', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'FINANCE_OFFICER', 'TRA_OFFICER', 'COMPLIANCE_OFFICER', 'AUDITOR'] },
  { key: 'audit', title: 'Audit Logs', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'AUDITOR'] },
  { key: 'officers', title: 'Officers', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN'] },
  { key: 'usersRoles', title: 'Users & Roles', roles: ['SUPER_ADMIN', 'NATIONAL_ADMIN'] },
];

export function normalizeRole(role?: string | null): UserRole {
  const normalized = String(role || 'AUDITOR')
  .trim()
  .toUpperCase()
  .replace(/\s+/g, '_')
  .replace(/-+/g, '_');

  if (ALL_ROLES.includes(normalized as UserRole)) return normalized as UserRole;
  if (normalized === 'ADMIN') return 'SUPER_ADMIN';
  if (normalized === 'SUPERADMIN') return 'SUPER_ADMIN';
  if (normalized === 'SUPER_ADMINISTRATOR') return 'SUPER_ADMIN';
  if (normalized === 'OFFICER') return 'REGISTRY_OFFICER';
  if (normalized === 'COUNCIL_ADMIN') return 'COUNCIL_OFFICER';
  if (normalized === 'TASK_FORCE_OFFICER') return 'TASK_FORCE';
  if (normalized === 'ENFORCEMENT_OFFICER') return 'TASK_FORCE';
  if (normalized === 'FIELD_INSPECTOR') return 'FIELD_OFFICER';
  if (normalized === 'COMPLIANCE') return 'COMPLIANCE_OFFICER';
  if (normalized === 'FINANCE') return 'FINANCE_OFFICER';
  if (normalized === 'TRA') return 'TRA_OFFICER';
  return 'AUDITOR';
}

export function hasRole(role: string | null | undefined, allowedRoles: UserRole[]) {
  return allowedRoles.includes(normalizeRole(role));
}

export function canAccessPath(role: string | null | undefined, path: string) {
  // Public rental portal is intentionally outside authenticated sidebar/menu.
  if (path === '/' || path === '/public-listings' || path === '/tz-public-listings') return true;
  const normalized = normalizeRole(role);
  return MENU_PERMISSIONS.some((item) => item.path === path && item.roles.includes(normalized));
}

export function canAccessModule(role: string | null | undefined, key: string) {
  const permission = MODULE_PERMISSIONS.find((item) => item.key === key);
  return permission ? permission.roles.includes(normalizeRole(role)) : false;
}

export function getMenuForRole(role: string | null | undefined, activePath?: string) {
  const userRole = normalizeRole(role);
  return MENU_PERMISSIONS
  .filter((item) => item.roles.includes(userRole))
  .map((item) => ({ ...item, active: item.path === activePath }));
}

export function isAdminRole(role: string | null | undefined) {
  return ADMIN_ROLES.includes(normalizeRole(role));
}

export function isGovernmentOfficerRole(role: string | null | undefined) {
  return GOVERNMENT_OFFICER_ROLES.includes(normalizeRole(role));
}

export function isReadOnlyRole(role: string | null | undefined) {
  return READ_ONLY_ROLES.includes(normalizeRole(role));
}

export function canWrite(role: string | null | undefined) {
  return !isReadOnlyRole(role);
}

export function canManageUsers(role: string | null | undefined) {
  return ADMIN_ROLES.includes(normalizeRole(role));
}

export function canManageOfficers(role: string | null | undefined) {
  return ADMIN_ROLES.includes(normalizeRole(role));
}

export function canManagePayments(role: string | null | undefined) {
  return ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'FINANCE_OFFICER', 'TRA_OFFICER'].includes(normalizeRole(role));
}

export function canManageInspections(role: string | null | undefined) {
  return ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'FIELD_OFFICER', 'TASK_FORCE', 'COMPLIANCE_OFFICER', 'INSPECTOR'].includes(normalizeRole(role));
}

export function canManageCompliance(role: string | null | undefined) {
  return ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'REGIONAL_OFFICER', 'DISTRICT_OFFICER', 'COUNCIL_OFFICER', 'REGISTRY_OFFICER', 'TASK_FORCE', 'COMPLIANCE_OFFICER', 'INSPECTOR'].includes(normalizeRole(role));
}

export function getRoleLandingPath(role: string | null | undefined) {
  const userRole = normalizeRole(role);
  if (userRole === 'LANDLORD') return '/properties';
  if (userRole === 'TENANT') return '/available-houses';
  if (userRole === 'FINANCE_OFFICER' || userRole === 'TRA_OFFICER') return '/payments-tax';
  if (userRole === 'COMPLIANCE_OFFICER' || userRole === 'TASK_FORCE') return '/compliance-alerts';
  if (userRole === 'INSPECTOR' || userRole === 'FIELD_OFFICER') return '/inspections';
  if (userRole === 'REGISTRY_OFFICER' || userRole === 'REGIONAL_OFFICER' || userRole === 'DISTRICT_OFFICER' || userRole === 'COUNCIL_OFFICER') return '/officer-workbench';
  if (userRole === 'AUDITOR') return '/reports';
  return '/dashboard';
}
