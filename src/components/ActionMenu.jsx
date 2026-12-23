import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical, AlertTriangle, X } from 'lucide-react';

// Global single-open coordinator across all ActionMenu instances on screen
let currentOpenMenuId = null;
const menuListeners = new Set();

function broadcastActiveMenu(id) {
  currentOpenMenuId = id;
  menuListeners.forEach((cb) => cb(id));
}

/**
 * Floating 3-Dot Action Dropdown Menu rendered via React Portal into document.body.
 * - Never clipped by overflow-x-auto or overflow-hidden table/card containers
 * - Global single-open coordinator ensures opening any row menu closes all others
 * - Auto-flips upward when opened near the viewport bottom edge
 * - Closes cleanly on outside mousedown, Escape key, scroll/resize, or item selection
 * - Supports portal confirmation modal for destructive/delete items
 *
 * @param {{ items: Array, buttonLabel?: string, align?: 'right'|'left' }} props
 */
export function ActionMenu({ items = [], buttonLabel = 'Row actions', align = 'right' }) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, openUp: false });
  const [confirmItem, setConfirmItem] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const validItems = (items || []).filter(Boolean);

  useEffect(() => {
    const listener = (activeId) => {
      if (activeId !== menuId) {
        setOpen(false);
      }
    };
    menuListeners.add(listener);
    return () => {
      menuListeners.delete(listener);
      if (currentOpenMenuId === menuId) {
        currentOpenMenuId = null;
      }
    };
  }, [menuId]);

  const computeCoords = (menuHeightOverride = null) => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const estimatedHeight = menuHeightOverride ?? Math.min(360, validItems.length * 40 + 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUp = spaceBelow < estimatedHeight + 16 && spaceAbove > spaceBelow;
    const menuWidth = 228;

    let left = align === 'left' ? rect.left : rect.right - menuWidth;
    left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, left));

    const top = openUp
      ? Math.max(12, rect.top - estimatedHeight - 6)
      : Math.min(window.innerHeight - estimatedHeight - 12, rect.bottom + 6);

    setCoords({ top, left, openUp });
  };

  useLayoutEffect(() => {
    if (!open) return;
    computeCoords();
    if (menuRef.current) {
      const menuRect = menuRef.current.getBoundingClientRect();
      computeCoords(menuRect.height);
    }
  }, [open, validItems.length, align]);

  useEffect(() => {
    if (!open) return;

    const closeMenu = () => {
      setOpen(false);
      if (currentOpenMenuId === menuId) {
        broadcastActiveMenu(null);
      }
    };

    const handleMouseDown = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        btnRef.current &&
        !btnRef.current.contains(e.target)
      ) {
        closeMenu();
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeMenu();
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', closeMenu, true);
    window.addEventListener('resize', closeMenu);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', closeMenu, true);
      window.removeEventListener('resize', closeMenu);
    };
  }, [open, menuId]);

  if (validItems.length === 0) return null;

  const handleToggle = (e) => {
    e.stopPropagation();
    if (open) {
      setOpen(false);
      if (currentOpenMenuId === menuId) broadcastActiveMenu(null);
    } else {
      broadcastActiveMenu(menuId);
      computeCoords();
      setOpen(true);
    }
  };

  const handleItemClick = (e, item) => {
    e.stopPropagation();
    setOpen(false);
    if (currentOpenMenuId === menuId) broadcastActiveMenu(null);
    if (item.disabled) return;
    const shouldConfirm =
      item.confirm === true ||
      (item.danger && item.confirm !== false && /delete|remove/i.test(item.label || ''));
    if (shouldConfirm) {
      setConfirmItem(item);
      return;
    }
    item.onClick?.();
  };

  const canPortal = typeof document !== 'undefined' && document.body;

  const dropdownPortal = open ? (
    <div
      ref={menuRef}
      role="menu"
      onClick={(e) => e.stopPropagation()}
      style={{ top: `${coords.top}px`, left: `${coords.left}px`, width: '228px' }}
      className="fixed z-[9999] bg-white/98 backdrop-blur-xl border border-slate-200/90 rounded-xl shadow-2xl py-1.5 text-left"
    >
      {validItems.map((item, idx) => {
        const Icon = item.icon;
        return (
          <button
            key={`${item.label}-${idx}`}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={(e) => handleItemClick(e, item)}
            className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              item.danger
                ? 'text-rose-600 hover:bg-rose-50'
                : 'text-slate-700 hover:bg-slate-50 hover:text-[#2563EB]'
            }`}
          >
            {Icon && <Icon className="w-4 h-4 shrink-0" />}
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  ) : null;

  const confirmPortal = confirmItem ? (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm no-print"
      onClick={() => setConfirmItem(null)}
    >
      <div
        className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {confirmItem.confirmTitle || confirmItem.label}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {confirmItem.confirmMessage || 'This action will update your live records immediately. Continue?'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConfirmItem(null)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setConfirmItem(null)}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = confirmItem.onClick;
              setConfirmItem(null);
              fn?.();
            }}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="relative inline-block text-left">
      <button
        ref={btnRef}
        type="button"
        aria-label={buttonLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={handleToggle}
        className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
          open
            ? 'bg-blue-50 text-[#2563EB] border-blue-200'
            : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-100'
        }`}
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {canPortal ? createPortal(dropdownPortal, document.body) : dropdownPortal}
      {canPortal ? createPortal(confirmPortal, document.body) : confirmPortal}
    </div>
  );
}
