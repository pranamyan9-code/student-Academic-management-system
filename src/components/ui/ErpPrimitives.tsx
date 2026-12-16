import React from 'react';
import { AlertCircle, CheckCircle2, Clock, X } from 'lucide-react';

export function StatusText({ status }: { status: string }) {
  const s = (status || '').toUpperCase();
  if (['ACTIVE', 'PASS', 'PAID', 'PRESENT', 'RETURNED', 'COMPLETED', 'GRADED', 'SCHEDULED'].includes(s)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }
  if (['PARTIAL', 'LATE', 'ISSUED', 'SUBMITTED', 'IMPORTANT', 'PENDING', 'POSTPONED'].includes(s)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }
  if (['ABSENT', 'FAIL', 'OVERDUE', 'SUSPENDED', 'PROBATION', 'URGENT', 'INACTIVE'].includes(s)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }
  return <span className="text-xs font-medium text-slate-600">{s}</span>;
}

export function KpiMetric({
  label,
  value,
  subtext,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}) {
  const valueTone =
    tone === 'success'
      ? 'text-emerald-700'
      : tone === 'warning'
      ? 'text-amber-700'
      : tone === 'danger'
      ? 'text-red-700'
      : 'text-slate-900';

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${valueTone}`}>{value}</div>
      {subtext ? <div className="mt-1 text-xs text-slate-500">{subtext}</div> : null}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 tracking-tight">{title}</h2>
        {subtitle ? <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}

export function SimpleBarChart({
  title,
  items,
  valueSuffix = '',
}: {
  title: string;
  items: { label: string; value: number; max?: number; secondary?: string }[];
  valueSuffix?: string;
}) {
  const maxVal = Math.max(1, ...items.map((i) => i.max ?? i.value));
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <h3 className="text-sm font-semibold text-slate-900 mb-4">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">No analytics records available yet.</p>
      ) : (
        <div className="space-y-3.5">
          {items.map((item) => {
            const pct = Math.min(100, Math.round((item.value / maxVal) * 100));
            return (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-700 truncate pr-2">{item.label}</span>
                  <span className="font-mono tabular-nums text-slate-900 font-semibold shrink-0">
                    {item.value}
                    {valueSuffix}
                    {item.secondary ? ` · ${item.secondary}` : ''}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-800 rounded-full transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PaginationBar({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-600">
      <div className="tabular-nums">
        Page {page} of {totalPages} · {total} total records
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
        >
          Next
        </button>
      </div>
    </div>
  );
}

export function ModalDialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden animate-fade-slide">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
