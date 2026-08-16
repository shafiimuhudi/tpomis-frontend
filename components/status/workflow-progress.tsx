'use client';

import type { ReactNode } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock3,
  Home,
  ListChecks,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  WalletCards,
} from 'lucide-react';

export type WorkflowStepState = 'complete' | 'current' | 'pending' | 'blocked';

export type WorkflowStep = {
  label: string;
  detail?: string;
  state: WorkflowStepState;
};

export type WorkflowProgress = {
  title: string;
  subtitle: string;
  subject: string;
  currentStage: string;
  nextAction: string;
  progressLabel: string;
  steps: WorkflowStep[];
  actionLabel?: string;
  actionPath?: string;
};

type Props = WorkflowProgress & {
  onAction?: (path: string) => void;
  icon?: ReactNode;
};

export function WorkflowProgressCard({
  title,
  subtitle,
  subject,
  currentStage,
  nextAction,
  progressLabel,
  steps,
  actionLabel,
  actionPath,
  onAction,
  icon,
}: Props) {
  const complete = steps.filter((step) => step.state === 'complete').length;
  const progress = steps.length ? Math.round((complete / steps.length) * 100) : 0;

  return (
  <section className="overflow-hidden rounded-[24px] bg-[var(--tp-card-surface)] ring-1 ring-white/[0.05]">
  <div className="grid gap-0 xl:grid-cols-[0.9fr_1.25fr]">
  <div className="relative min-h-[280px] bg-[var(--tp-card-row)] p-6 md:p-7">
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(13,145,156,0.28),transparent_45%)]" />
  <div className="relative z-10 flex h-full flex-col justify-between gap-8">
  <div>
  <div className="inline-flex items-center gap-2 rounded-full bg-[#0d919c]/15 px-3 py-2 text-xs font-black uppercase tracking-[0.16em] text-[#12d7e6]">
  <ShieldCheck size={15} />
  TPOMS Workflow Tracker
  </div>

  <h2 className="mt-5 text-2xl font-black leading-tight text-white md:text-3xl">
  {title}
  </h2>
  <p className="mt-3 max-w-xl text-sm leading-7 text-[#9ca3af]">
  {subtitle}
  </p>
  </div>

  <div className="rounded-[20px] bg-[var(--tp-card-surface)] p-4 ring-1 ring-white/[0.06]">
  <div className="flex items-start gap-4">
  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0d919c]/20 text-[#12d7e6]">
  {icon || <ListChecks size={23} />}
  </div>
  <div className="min-w-0">
  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#9ca3af]">Current record</p>
  <h3 className="mt-1 truncate text-base font-black text-white">{subject}</h3>
  <p className="mt-2 text-sm font-bold text-[#12d7e6]">{currentStage}</p>
  </div>
  </div>

  <div className="mt-4 flex items-center justify-between gap-4 text-xs font-black uppercase tracking-[0.12em] text-[#9ca3af]">
  <span>{progressLabel}</span>
  <span>{progress}%</span>
  </div>
  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.06]">
  <div className="h-full rounded-full bg-[#0d919c]" style={{ width: `${Math.min(100, progress)}%` }} />
  </div>
  </div>
  </div>
  </div>

  <div className="p-6 md:p-7">
  <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
  <div>
  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#9ca3af]">Next action</p>
  <h3 className="mt-2 text-lg font-black text-white">{nextAction}</h3>
  </div>

  {actionLabel && actionPath && onAction && (
  <button
  onClick={() => onAction(actionPath)}
  className="inline-flex h-11 items-center justify-center gap-2 rounded-[15px] bg-[#0d919c] px-5 text-sm font-black text-white transition hover:bg-[#0aa6b3]" > {actionLabel}
  <ArrowRight size={16} />
  </button>
  )}
  </div>

  <div className="mt-6 space-y-3">
  {steps.map((step, index) => (
  <div key={`${step.label}-${index}`} className="relative flex gap-4 rounded-[18px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.04]">
  {index < steps.length - 1 && (
  <div className="absolute left-[29px] top-[46px] h-[calc(100%-18px)] w-px bg-white/[0.06]" />
  )}

  <StepIcon state={step.state} />

  <div className="min-w-0 flex-1">
  <div className="flex flex-wrap items-center gap-2">
  <p className="font-black text-white">{step.label}</p>
  <span className={stateBadgeClass(step.state)}>{stateLabel(step.state)}</span>
  </div>
  {step.detail && <p className="mt-1 text-sm leading-6 text-[#9ca3af]">{step.detail}</p>}
  </div>
  </div>
  ))}
  </div>
  </div>
  </div>
  </section>
  );
}

function StepIcon({ state }: { state: WorkflowStepState }) {
  const className = `relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${iconClass(state)}`;

  if (state === 'complete') return <div className={className}><CheckCircle2 size={18} /></div>;
  if (state === 'current') return <div className={className}><Clock3 size={18} /></div>;
  if (state === 'blocked') return <div className={className}><ShieldAlert size={18} /></div>;
  return <div className={className}><Circle size={15} /></div>;
}

function iconClass(state: WorkflowStepState) {
  if (state === 'complete') return 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/20';
  if (state === 'current') return 'bg-[#0d919c]/20 text-[#12d7e6] ring-1 ring-[#0d919c]/25';
  if (state === 'blocked') return 'bg-red-500/15 text-red-300 ring-1 ring-red-500/20';
  return 'bg-white/[0.05] text-[#9ca3af] ring-1 ring-white/[0.06]';
}

function stateBadgeClass(state: WorkflowStepState) {
  const base = 'rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em]';
  if (state === 'complete') return `${base} bg-emerald-500/15 text-emerald-300`;
  if (state === 'current') return `${base} bg-[#0d919c]/20 text-[#12d7e6]`;
  if (state === 'blocked') return `${base} bg-red-500/15 text-red-300`;
  return `${base} bg-white/[0.05] text-[#9ca3af]`;
}

function stateLabel(state: WorkflowStepState) {
  if (state === 'complete') return 'Done';
  if (state === 'current') return 'Current';
  if (state === 'blocked') return 'Blocked';
  return 'Pending';
}

function upper(value: unknown) {
  return String(value || '').trim().toUpperCase();
}

function hasAny(value: string, values: string[]) {
  return values.some((item) => value.includes(item));
}

export function buildTenantWorkflow(overview: any): WorkflowProgress {
  const latestRequest = Array.isArray(overview?.requests?.latest) ? overview.requests.latest[0] : null;
  const occupancy = overview?.occupancy || {};
  const payments = overview?.payments || {};
  const currentOccupancy = occupancy?.current || null;

  const requestStatus = upper(latestRequest?.status || latestRequest?.requestStatus || latestRequest?.approvalStatus);
  const paymentStatus = upper(latestRequest?.paymentStatus || payments?.latest?.[0]?.status);
  const clearanceStatus = upper(latestRequest?.clearanceStatus || latestRequest?.tenantClearanceStatus);
  const occupancyStatus = upper(occupancy?.status || currentOccupancy?.status);

  const hasRequest = Boolean(latestRequest || currentOccupancy);
  const rejected = hasAny(requestStatus, ['REJECTED', 'DECLINED', 'CANCELLED', 'EXPIRED']);
  const approved = hasAny(requestStatus, ['APPROVED', 'RESERVED', 'PAID', 'ACTIVE']) || Boolean(currentOccupancy);
  const paid = hasAny(paymentStatus, ['PAID', 'CONFIRMED', 'COMPLETED']) || Number(payments?.paidCount || 0) > 0 || Boolean(currentOccupancy);
  const active = Boolean(currentOccupancy) && !hasAny(occupancyStatus, ['NOTICE', 'EXITED', 'EXPIRED']);
  const noticeGiven = hasAny(occupancyStatus, ['NOTICE', 'EXPECTED']);

  const clearanceComplete =
  Boolean(currentOccupancy) ||
  hasAny(clearanceStatus, ['AUTO_CLEARED', 'CLEARED_WITH_NOTES', 'CLEARED', 'APPROVED']) ||
  approved ||
  paid;

  const subject =
  currentOccupancy?.property?.name
  ? `${currentOccupancy.property.name}${currentOccupancy?.unit?.unitNumber ? ` - ${currentOccupancy.unit.unitNumber}` : ''}`
  : latestRequest?.propertyName
  ? `${latestRequest.propertyName}${latestRequest?.unitNumber ? ` - ${latestRequest.unitNumber}` : ''}`
  : 'No active rental application yet';

  const steps: WorkflowStep[] = [
  {
  label: 'Request Submitted',
  detail: hasRequest ? 'Your rental request has been recorded in TPOMS.' : 'Start by choosing a verified available unit.',
  state: hasRequest ? 'complete' : 'current',
  },
  {
  label: 'Automated Tenant Clearance',
  detail: clearanceComplete ? 'Tenant clearance summary is available for landlord review.' : 'The system will check safe registry signals automatically.',
  state: !hasRequest ? 'pending' : clearanceComplete ? 'complete' : rejected ? 'blocked' : 'current',
  },
  {
  label: 'Landlord Review',
  detail: approved ? 'The landlord has approved or advanced the request.' : 'The landlord reviews the request and clearance summary.',
  state: !hasRequest || !clearanceComplete ? 'pending' : rejected ? 'blocked' : approved ? 'complete' : 'current',
  },
  {
  label: 'Payment Required',
  detail: paid ? 'Payment has been confirmed.' : 'After approval, payment and statutory charges must be completed.',
  state: paid ? 'complete' : approved ? 'current' : 'pending',
  },
  {
  label: 'Occupancy Active',
  detail: active ? 'Your residence is active and payment-confirmed.' : noticeGiven ? 'Move-out notice is under handover tracking.' : 'Occupancy activates only after confirmed payment.',
  state: active ? 'complete' : paid ? 'current' : 'pending',
  },
  {
  label: 'Move-out / Handover',
  detail: noticeGiven ? 'Move-out notice has been submitted and awaits handover confirmation.' : 'When leaving, submit notice and wait for official handover.',
  state: noticeGiven ? 'current' : 'pending',
  },
  ];

  const currentStage = noticeGiven
  ? 'Move-out notice under review'
  : active
  ? 'Occupancy active'
  : paid
  ? 'Payment confirmed - activation pending'
  : approved
  ? 'Payment required'
  : rejected
  ? 'Request closed'
  : hasRequest
  ? 'Landlord / clearance review'
  : 'Start a rental request';

  const nextAction = noticeGiven
  ? 'Wait for landlord/officer handover confirmation.'
  : active
  ? 'Monitor your occupancy record or submit move-out notice when needed.'
  : paid
  ? 'Wait for occupancy activation confirmation.'
  : approved
  ? 'Open Payments & Tax and complete payment.'
  : hasRequest
  ? 'Track landlord approval and clearance progress.'
  : 'Open available houses and request a verified unit.';

  return {
  title: 'My Rental Application Progress',
  subtitle: 'Track every stage from request submission to occupancy and handover without calling support.',
  subject,
  currentStage,
  nextAction,
  progressLabel: 'Application progress',
  steps,
  actionLabel: approved && !paid ? 'Pay Now' : active || noticeGiven ? 'Open Occupancy' : hasRequest ? 'View Requests' : 'Find Houses',
  actionPath: approved && !paid ? '/payments-tax' : active || noticeGiven ? '/occupancy' : hasRequest ? '/rental-requests' : '/available-houses',
  };
}

export function buildLandlordWorkflow(overview: any): WorkflowProgress {
  const requests = overview?.requests || {};
  const occupancy = overview?.occupancy || {};
  const compliance = overview?.compliance || {};
  const revenue = overview?.revenue || overview?.finance || {};

  const pendingRequests = Number(requests?.pending || 0);
  const approvedRequests = Number(requests?.approved || 0);
  const paidPayments = Number(revenue?.paidPayments || revenue?.totalPayments || 0);
  const activeOccupancy = Number(occupancy?.active || occupancy?.current || 0);
  const activeAlerts = Number(compliance?.activeAlerts || compliance?.complianceAlerts || 0);

  const steps: WorkflowStep[] = [
  {
  label: 'Tenant Requests Received',
  detail: `${pendingRequests} request(s) are currently waiting for landlord review.`,
  state: pendingRequests > 0 ? 'current' : 'complete',
  },
  {
  label: 'Clearance Summary Available',
  detail: 'Landlord sees privacy-safe tenant clearance results before approval.',
  state: pendingRequests > 0 || approvedRequests > 0 || activeOccupancy > 0 ? 'complete' : 'pending',
  },
  {
  label: 'Landlord Approval',
  detail: `${approvedRequests} approved request(s) are in the rental pipeline.`,
  state: approvedRequests > 0 || activeOccupancy > 0 ? 'complete' : pendingRequests > 0 ? 'current' : 'pending',
  },
  {
  label: 'Payment Monitoring',
  detail: 'Payment confirmation activates occupancy and statutory tracking.',
  state: paidPayments > 0 || activeOccupancy > 0 ? 'complete' : approvedRequests > 0 ? 'current' : 'pending',
  },
  {
  label: 'Occupancy / Handover',
  detail: `${activeOccupancy} active occupancy record(s) linked to this portfolio.`,
  state: activeOccupancy > 0 ? 'current' : paidPayments > 0 ? 'complete' : 'pending',
  },
  {
  label: 'Compliance Follow-up',
  detail: `${activeAlerts} compliance alert(s) require review or monitoring.`,
  state: activeAlerts > 0 ? 'current' : 'complete',
  },
  ];

  return {
  title: 'Tenant Request Approval Pipeline',
  subtitle: 'Follow each tenant journey from request review, payment readiness and occupancy to final handover.',
  subject: 'My landlord portfolio',
  currentStage: pendingRequests > 0 ? 'Landlord review required' : activeAlerts > 0 ? 'Compliance monitoring' : activeOccupancy > 0 ? 'Active tenancy monitoring' : 'Portfolio operational',
  nextAction: pendingRequests > 0 ? 'Open Rental Requests and approve or reject pending applications.' : activeAlerts > 0 ? 'Review compliance alerts and resolve open cases.' : 'Monitor occupancy, payments and listing readiness.',
  progressLabel: 'Portfolio workflow',
  steps,
  actionLabel: pendingRequests > 0 ? 'Review Requests' : activeAlerts > 0 ? 'Open Alerts' : 'Open Occupancy',
  actionPath: pendingRequests > 0 ? '/rental-requests' : activeAlerts > 0 ? '/compliance-alerts' : '/occupancy',
  };
}

export function buildOfficerWorkflow(data: any): WorkflowProgress {
  const scope = data?.scope || {};
  const stats = data?.stats || {};
  const hasScope = Boolean(scope?.isAssigned || scope?.isNationalScope);
  const pendingApprovals = Number(stats?.pendingProperties || 0);
  const pendingRequests = Number(stats?.pendingRentalRequests || 0);
  const inspections = Number(stats?.pendingInspections || 0);
  const alerts = Number(stats?.openComplianceAlerts || 0);

  const steps: WorkflowStep[] = [
  {
  label: 'Jurisdiction Assigned',
  detail: hasScope ? scope?.label || 'Officer scope is active.' : 'Super Admin must assign jurisdiction before queues open.',
  state: hasScope ? 'complete' : 'blocked',
  },
  {
  label: 'Property Approval Queue',
  detail: `${pendingApprovals} property approval item(s) require registry action.`,
  state: !hasScope ? 'pending' : pendingApprovals > 0 ? 'current' : 'complete',
  },
  {
  label: 'Rental Request Exceptions',
  detail: `${pendingRequests} request(s) are visible within assigned scope.`,
  state: !hasScope ? 'pending' : pendingRequests > 0 ? 'current' : 'complete',
  },
  {
  label: 'Inspection / Field Verification',
  detail: `${inspections} inspection task(s) are pending.`,
  state: !hasScope ? 'pending' : inspections > 0 ? 'current' : 'complete',
  },
  {
  label: 'Compliance Follow-up',
  detail: `${alerts} open alert(s) need assignment, inspection, escalation or resolution.`,
  state: !hasScope ? 'pending' : alerts > 0 ? 'current' : 'complete',
  },
  ];

  return {
  title: 'Officer Approval & Exception Queue',
  subtitle: 'A single view of registry approvals, inspections and compliance follow-up within the assigned jurisdiction.',
  subject: scope?.label || 'No jurisdiction assigned',
  currentStage: !hasScope ? 'Scope assignment required' : alerts > 0 ? 'Compliance follow-up active' : pendingApprovals > 0 ? 'Property approvals pending' : inspections > 0 ? 'Inspection queue active' : 'Operational queue clear',
  nextAction: !hasScope ? 'Ask Super Admin to assign a jurisdiction.' : alerts > 0 ? 'Open Compliance Alerts and assign or resolve cases.' : pendingApprovals > 0 ? 'Open Properties + GIS and review pending approvals.' : 'Monitor workbench and respond to new queues.',
  progressLabel: 'Operational readiness',
  steps,
  actionLabel: alerts > 0 ? 'Open Alerts' : pendingApprovals > 0 ? 'Review Properties' : 'Open Workbench',
  actionPath: alerts > 0 ? '/compliance-alerts' : pendingApprovals > 0 ? '/properties' : '/officer-workbench',
  };
}

export const statusServices = [
  { name: 'Authentication & Login', status: 'Operational', detail: 'Secure account access and role-based sessions.' },
  { name: 'Public Rental Listings', status: 'Operational', detail: 'Verified available houses and request entry points.' },
  { name: 'Rental Requests', status: 'Operational', detail: 'Tenant request, clearance and landlord approval flow.' },
  { name: 'Payments, WHT & Levy', status: 'Operational', detail: 'Payment confirmation, WHT and first-month levy calculations.' },
  { name: 'Occupancy Registry', status: 'Operational', detail: 'Payment-confirmed occupancy, move-out and handover records.' },
  { name: 'GIS & Location Intelligence', status: 'Operational', detail: 'Location hierarchy, GIS readiness and operational mapping.' },
  { name: 'Compliance Alerts', status: 'Operational', detail: 'Detector, duplicate guard, assignment, inspection, escalation and resolution.' },
  { name: 'Notifications', status: 'Operational', detail: 'In-app workflow notifications and action feedback.' },
];

export const statusUpdates = [
  {
  label: 'Resolved',
  title: 'Move-out and handover availability sync confirmed',
  detail: 'After handover, occupancy closes and unit/listing availability returns to the public rental portal.',
  time: 'Latest verified release',
  state: 'complete' as WorkflowStepState,
  },
  {
  label: 'Resolved',
  title: 'Compliance detector duplicate guard confirmed',
  detail: 'Repeated scans preserve existing alerts and avoid creating duplicate open cases.',
  time: 'Latest verified release',
  state: 'complete' as WorkflowStepState,
  },
  {
  label: 'Monitoring',
  title: 'Unified workflow progress tracker rollout',
  detail: 'Tenant, landlord and officer dashboards now present workflow progress in a clear timeline format.',
  time: 'Current release',
  state: 'current' as WorkflowStepState,
  },
];

export function ServiceStatusIcon() {
  return <CheckCircle2 size={17} />;
}

export const workflowIcons = {
  tenant: <Home size={23} />,
  landlord: <WalletCards size={23} />,
  officer: <ShieldCheck size={23} />,
  system: <RefreshCw size={23} />,
};
