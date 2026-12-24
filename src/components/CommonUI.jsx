import React from 'react';
import { Plus, Search, X } from 'lucide-react';
export { ActionMenu } from './ActionMenu.jsx';

export function PageHeader({
  title,
  subtitle,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  filters,
  primaryActionLabel,
  onPrimaryAction,
  secondaryActions,
}) {
  return (
    <div className="flex flex-col gap-4 mb-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
          {subtitle && <p className="text-[14px] text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {secondaryActions}
          {primaryActionLabel && onPrimaryAction && (
            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[14px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{primaryActionLabel}</span>
            </button>
          )}
        </div>
      </div>

      {(onSearchChange || filters) && (
        <div className="flex flex-wrap items-center gap-3 bg-white/80 backdrop-blur-md border border-white/70 shadow-sm rounded-xl p-3.5">
          {onSearchChange && (
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-9 pr-3 py-2 text-[14px] bg-white/75 border border-slate-200/80 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>
          )}
          {filters}
        </div>
      )}
    </div>
  );
}

export function StatusIndicator({ status }) {
  const s = String(status || '').toLowerCase();
  let colorClass = 'text-slate-700';
  let dotClass = 'bg-slate-400';

  if (['active', 'paid', 'present', 'approved', 'in', 'receipt', 'verified'].includes(s)) {
    colorClass = 'text-emerald-700';
    dotClass = 'bg-emerald-500';
  } else if (['skipped'].includes(s)) {
    colorClass = 'text-orange-700';
    dotClass = 'bg-orange-500';
  } else if (['pending', 'partial', 'half-day', 'contra', 'journal'].includes(s)) {
    colorClass = 'text-amber-700';
    dotClass = 'bg-amber-500';
  } else if (['overdue', 'inactive', 'absent', 'critical', 'npa', 'out', 'payment', 'rejected', 'voided', 'blacklisted', 'revoked', 'blocked'].includes(s)) {
    colorClass = 'text-rose-700';
    dotClass = 'bg-rose-500';
  } else if (['closed', 'settled', 'locked'].includes(s)) {
    colorClass = 'text-indigo-700';
    dotClass = 'bg-indigo-500';
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-[13.5px] font-semibold whitespace-nowrap ${colorClass}`}>
      <span className={`w-2 h-2 rounded-full ${dotClass}`} aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function Modal({ open, onClose, title, subtitle, children, size = 'lg', footer }) {
  if (!open) return null;

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-6xl',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-sm no-print">
      <div
        className={`w-full ${sizeClasses[size] || sizeClasses.lg} bg-white/92 backdrop-blur-xl border border-white/70 rounded-2xl shadow-2xl flex flex-col max-h-[92vh]`}
      >
        <div className="flex items-start justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200/75 shrink-0 gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="text-[13.5px] text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 text-[14.5px]">{children}</div>

        {footer && (
          <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50/70 rounded-b-2xl flex flex-wrap items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, actionLabel, onAction }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
      {Icon && (
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <h3 className="text-base font-bold text-slate-900">{title}</h3>
      <p className="text-[14px] text-slate-500 mt-1 max-w-md">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-[14px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
}

export function ActiveFilterBanner({ items = [], onClear, note = '' }) {
  const activeItems = (items || []).filter(Boolean);
  if (activeItems.length === 0) return null;

  return (
    <div className="mb-4 px-4 py-2.5 rounded-xl bg-blue-50/90 border border-blue-200/90 flex flex-wrap items-center justify-between gap-3 no-print">
      <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-slate-800">
        <span className="font-bold text-[#1D4ED8]">Active Filter:</span>
        <span className="font-semibold text-slate-900">{activeItems.join(' · ')}</span>
        {note && <span className="text-xs text-slate-500">({note})</span>}
      </div>
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <X className="w-3.5 h-3.5 text-slate-500" />
          <span>Clear Filter</span>
        </button>
      )}
    </div>
  );
}

