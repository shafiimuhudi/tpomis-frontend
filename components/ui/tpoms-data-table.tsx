'use client';

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Search } from 'lucide-react';
import type { ReactNode } from 'react';

type Column<T> = {
  key: keyof T | string;
  title: string;
  render?: (row: T) => ReactNode;
  align?: 'left' | 'center' | 'right';
};

type Props<T> = {
  title: string;
  subtitle?: string;
  columns: Column<T>[];
  data: T[];
  search?: string;
  onSearch?: (value: string) => void;
  page?: number;
  totalPages?: number;
  totalItems?: number;
  onPageChange?: (page: number) => void;
};

export function TpomsDataTable<T extends Record<string, any>>({
  title,
  subtitle,
  columns,
  data,
  search = '',
  onSearch,
  page = 1,
  totalPages = 1,
  totalItems = data.length,
  onPageChange,
}: Props<T>) {
  return (
  <section className="mt-1 overflow-hidden rounded-[24px] bg-[var(--tp-card-surface)] ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 border-b border-white/[0.05] px-5 py-5 md:flex-row md:items-center md:justify-between">
  <div>
  <h2 className="text-base font-black text-white">{title}</h2>
  {subtitle && <p className="mt-1 text-sm text-[#929b98]">{subtitle}</p>}
  </div>

  <div className="relative w-full md:w-[280px]">
  <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7e8784]" />
  <input
  value={search}
  onChange={(e) => onSearch?.(e.target.value)}
  placeholder="Search"
  className="h-11 w-full rounded-[14px] border border-white/[0.05] bg-[var(--tp-control-surface)] pl-11 pr-4 text-sm text-white outline-none placeholder:text-[#7e8784] transition focus:border-[#0d919c]/50"
  />
  </div>
  </div>

  <div className="max-h-[520px] overflow-auto">
  <table className="w-full min-w-[900px] border-collapse text-left text-sm">
  <thead className="sticky top-0 z-10 bg-[var(--tp-card-row)] text-xs uppercase tracking-[0.08em] text-[#9ca3af]">
  <tr>
  {columns.map((column) => (
  <th
  key={String(column.key)}
  className={`px-5 py-4 font-black ${
  column.align === 'right'
  ? 'text-right'
  : column.align === 'center'
  ? 'text-center'
  : 'text-left'
  }`} > {column.title}
  </th>
  ))}
  </tr>
  </thead>

  <tbody className="divide-y divide-white/[0.05]">
  {data.length === 0 ? (
  <tr>
  <td colSpan={columns.length} className="px-5 py-12 text-center text-[#8d9693]">
  No records found.
  </td>
  </tr>
  ) : (
  data.map((row, index) => (
  <tr
  key={row.id ?? index}
  className="transition duration-200 hover:bg-white/[0.035]">{columns.map((column) => (
  <td
  key={String(column.key)}
  className={`px-5 py-4 text-[#d7dddb] ${
  column.align === 'right'
  ? 'text-right'
  : column.align === 'center'
  ? 'text-center'
  : 'text-left'
  }`} > {column.render ? column.render(row) : row[column.key]}
  </td>
  ))}
  </tr>
  ))
  )}
  </tbody>
  </table>
  </div>

  <div className="flex flex-col gap-4 border-t border-white/[0.05] px-5 py-4 text-sm text-[#8d9693] md:flex-row md:items-center md:justify-between">
  <span>
  Showing {data.length ? 1 : 0} to {data.length} of {totalItems} entries
  </span>

  <div className="flex items-center gap-2">
  <button
  onClick={() => onPageChange?.(1)}
  disabled={page <= 1}
  className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--tp-control-surface)] text-[#b8b8b8] disabled:opacity-40" > <ChevronsLeft size={16} />
  </button>

  <button
  onClick={() => onPageChange?.(Math.max(1, page - 1))}
  disabled={page <= 1}
  className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--tp-control-surface)] text-[#b8b8b8] disabled:opacity-40" > <ChevronLeft size={16} />
  </button>

  <span className="flex h-10 min-w-10 items-center justify-center rounded-[12px] bg-[#0d919c] px-4 font-black text-white">
  {page}
  </span>

  <button
  onClick={() => onPageChange?.(Math.min(totalPages, page + 1))}
  disabled={page >= totalPages}
  className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--tp-control-surface)] text-[#b8b8b8] disabled:opacity-40" > <ChevronRight size={16} />
  </button>

  <button
  onClick={() => onPageChange?.(totalPages)}
  disabled={page >= totalPages}
  className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--tp-control-surface)] text-[#b8b8b8] disabled:opacity-40" > <ChevronsRight size={16} />
  </button>
  </div>
  </div>
  </section>
  );
}
