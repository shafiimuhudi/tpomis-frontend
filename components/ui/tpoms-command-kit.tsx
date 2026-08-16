"use client";

import type { ReactNode } from "react";

type CommandPageProps = {
  title?: string;
  subtitle?: string;
  children?: ReactNode;
  actions?: ReactNode;
};

type StatusBadgeProps = {
  status?: string | null;
  value?: string | null;
  children?: ReactNode;
  className?: string;
};

export function valueOf(...values: any[]) {
  for (const value of values) {
  if (value !== undefined && value !== null && value !== "") return value;
  }
  return "";
}

export function asText(value: any, fallback = "-") {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) return formatDate(value);
  if (typeof value === "object") {
  if ("name" in value) return String(value.name || fallback);
  if ("title" in value) return String(value.title || fallback);
  if ("fullName" in value) return String(value.fullName || fallback);
  }
  return fallback;
}

export function amount(value: any) {
  const raw =
  typeof value === "object" && value !== null && "toNumber" in value
  ? value.toNumber()
  : value;

  const parsed = Number(raw || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function money(value: any, currency = "TZS") {
  const parsed = amount(value);
  return `${currency} ${Math.round(parsed).toLocaleString()}`;
}

export function formatDate(value?: string | Date | null) {
  if (!value) return "-";

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-GB", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  });
}

export function formatDateTime(value?: string | Date | null) {
  if (!value) return "-";

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("en-GB", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  });
}

export function normalizeStatus(status?: string | null) {
  return String(status || "UNKNOWN").trim().toUpperCase();
}

export function StatusBadge({
  status,
  value,
  children,
  className = "",
}: StatusBadgeProps) {
  const normalized = normalizeStatus(status || value || children?.toString());

  const palette =
  ["ACTIVE", "APPROVED", "AVAILABLE", "PAID", "READ", "SENT", "COMPLETED"].includes(normalized)
  ? "bg-emerald-500/10 text-emerald-300"
  : ["PENDING", "PAYMENT_PENDING", "RESERVED", "UNDER_REVIEW", "IN_PROGRESS"].includes(normalized)
  ? "bg-cyan-500/10 text-cyan-300"
  : ["FAILED", "REJECTED", "CANCELLED", "SUSPENDED", "BLACKLISTED", "OVERDUE"].includes(normalized)
  ? "bg-red-500/10 text-red-300"
  : ["OCCUPIED", "NOTICE_GIVEN", "MAINTENANCE"].includes(normalized)
  ? "bg-orange-500/10 text-orange-300"
  : "bg-slate-500/10 text-slate-300";

  return (
  <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-black ${palette} ${className}`}>
  {normalized.replaceAll("_", " ")}
  </span>
  );
}

export function CommandPage({
  title,
  subtitle,
  actions,
  children,
}: CommandPageProps) {
  return (
  <div className="space-y-6">
  {(title || subtitle || actions) && (
  <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
  <div>
  {title && <h1 className="text-2xl font-black text-white">{title}</h1>}
  {subtitle && <p className="mt-1 text-sm text-[#9ca3af]">{subtitle}</p>}
  </div>
  {actions && <div className="shrink-0">{actions}</div>}
  </div>
  )}
  {children}
  </div>
  );
}

export default CommandPage;
