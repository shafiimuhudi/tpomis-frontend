"use client";

import { Bell, CalendarClock, Home, MapPinned, WalletCards, LogOut, ShieldCheck } from "lucide-react";
import type { AuthUser } from "@/lib/auth";

type Props = {
  user: AuthUser;
};

const cards = [
  { title: "Current House", value: "Not assigned", note: "No active occupancy yet", icon: Home },
  { title: "Occupancy Status", value: "Pending", note: "Waiting for approved rental/payment", icon: ShieldCheck },
  { title: "Payment Status", value: "No invoice", note: "Invoice appears after landlord approval", icon: WalletCards },
  { title: "Move-Out Request", value: "Inactive", note: "Available after active occupancy", icon: LogOut },
];

export function TenantDashboard({ user }: Props) {
  return (
  <div className="space-y-6">
  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-6 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
  <div>
  <h2 className="text-2xl font-black text-white">Welcome, {user.fullName || user.email}</h2>
  <p className="mt-2 text-sm text-[#9ca3af]">
  Tenant workspace for house requests, occupancy, payments, notifications and compliance status.
  </p>
  </div>
  <div className="rounded-full bg-[#0d919c]/15 px-4 py-2 text-xs font-black text-[#12d7e6]">
  TENANT ACTIVE SESSION
  </div>
  </div>
  </section>

  <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
  {cards.map((item) => {
  const Icon = item.icon;
  return (
  <div key={item.title} className="rounded-[24px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex items-start justify-between">
  <div>
  <p className="text-xs font-black uppercase text-[#9fb8c9]">{item.title}</p>
  <div className="mt-4 text-2xl font-black text-white">{item.value}</div>
  <p className="mt-2 text-xs leading-5 text-[#9ca3af]">{item.note}</p>
  </div>
  <div className="rounded-2xl bg-[#0d919c]/15 p-3 text-[#12d7e6]">
  <Icon size={22} />
  </div>
  </div>
  </div>
  );
  })}
  </section>

  <section className="grid grid-cols-1 gap-6 xl:grid-cols-[1.1fr_0.9fr]">
  <div className="rounded-[26px] bg-[var(--tp-card-surface)] p-6 ring-1 ring-white/[0.05]">
  <h3 className="text-lg font-black text-white">Tenant Journey</h3>
  <div className="mt-5 space-y-4">
  {[
  ["Browse Available Houses", "Find verified rental units by location."],
  ["Submit Rental Request", "Unit becomes reserved while request is reviewed."],
  ["Landlord Approval", "Landlord approves tenant request and invoice is generated."],
  ["Payment Confirmation", "Occupancy becomes active only after payment confirmation."],
  ["Occupancy History", "Every residence movement remains traceable."],
  ].map(([title, text], index) => (
  <div key={title} className="flex gap-4 rounded-[18px] bg-[var(--tp-card-row)] p-4">
  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0d919c] text-sm font-black text-white">
  {index + 1}
  </div>
  <div>
  <div className="font-black text-white">{title}</div>
  <div className="mt-1 text-sm text-[#9ca3af]">{text}</div>
  </div>
  </div>
  ))}
  </div>
  </div>

  <div className="space-y-6">
  <Panel title="My Location" icon={<MapPinned size={20} />}>
  <Info label="Region" value="Dar es Salaam" />
  <Info label="Council" value="Not assigned" />
  <Info label="Ward" value="Not assigned" />
  <Info label="Street" value="Not assigned" />
  </Panel>

  <Panel title="Notifications" icon={<Bell size={20} />}>
  <div className="rounded-[16px] bg-[var(--tp-card-row)] p-4 text-sm text-[#9ca3af]">
  No tenant notifications yet.
  </div>
  </Panel>
  </div>
  </section>

  <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
  <QuickAction title="Available Houses" text="Browse verified rental houses." icon={<Home size={20} />} />
  <QuickAction title="Payment History" text="View invoices and rent payments." icon={<WalletCards size={20} />} />
  <QuickAction title="Lease Timeline" text="Track occupancy period and exit status." icon={<CalendarClock size={20} />} />
  </section>
  </div>
  );
}

function Panel({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
  <div className="rounded-[26px] bg-[var(--tp-card-surface)] p-6 ring-1 ring-white/[0.05]">
  <div className="mb-5 flex items-center justify-between">
  <h3 className="text-lg font-black text-white">{title}</h3>
  <div className="rounded-xl bg-[#0d919c]/15 p-2 text-[#12d7e6]">{icon}</div>
  </div>
  <div className="space-y-3">{children}</div>
  </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
  <div className="flex items-center justify-between rounded-[14px] bg-[var(--tp-card-row)] px-4 py-3 text-sm">
  <span className="font-bold text-[#9ca3af]">{label}</span>
  <span className="font-black text-white">{value}</span>
  </div>
  );
}

function QuickAction({ title, text, icon }: { title: string; text: string; icon: React.ReactNode }) {
  return (
  <div className="rounded-[22px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#12d7e6]">
  {icon}
  </div>
  <h4 className="mt-4 font-black text-white">{title}</h4>
  <p className="mt-2 text-sm leading-6 text-[#9ca3af]">{text}</p>
  </div>
  );
}
