import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Layers,
  Users,
  FileText,
  IndianRupee,
  Clock,
  BarChart3,
  BookOpen,
  UserCog,
  Smartphone,
  Settings,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  LogOut,
  Globe,
  Search,
  Bell,
  AlertTriangle,
  ClipboardCheck,
  QrCode,
  Wifi,
  WifiOff,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { SUPPORTED_LANGUAGES } from '../utils/translations.js';
import { formatINR, getTodayISO } from '../utils/formatters.js';
import { getLoanMetrics } from '../utils/loanCalculator.js';

export function Layout({
  activePage,
  setActivePage,
  onQuickCollect,
  onOpenMobileApk,
  onOpenApprovals,
  onOpenPassbookQR,
  children,
}) {
  const {
    state,
    authUser,
    logout,
    t,
    setLanguage,
    pendingApprovalCounts,
    isOnline,
    simulateOffline,
    setSimulateOffline,
    offlineQueue,
    syncingOffline,
    syncOfflineQueue,
    discardOfflineItem,
  } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);

  const [openGroups, setOpenGroups] = useState({
    master: activePage.startsWith('master-'),
    reports: activePage.startsWith('report-'),
    accounts: activePage.startsWith('account-'),
    staff: activePage.startsWith('staff-'),
    settings: activePage.startsWith('settings-'),
  });

  const toggleGroup = (key) => {
    if (collapsed) setCollapsed(false);
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Exact 10-group Left Sidebar (Quick Collections right above Customer; Mobile App APK in Top Bar only; Role Permissions embedded inside Staff Master)
  const navItems = [
    { id: 'dashboard', label: t('dashboard'), icon: LayoutDashboard },
    { id: 'collections', label: t('quickCollections'), icon: IndianRupee },
    { id: 'customer', label: t('customer'), icon: Users },
    { id: 'loan-entry', label: t('loanEntry'), icon: FileText },
    { id: 'pending-list', label: t('pendingList'), icon: Clock },
    {
      id: 'master',
      label: t('master'),
      icon: Layers,
      children: [
        { id: 'master-branch', label: t('branchMaster') },
        { id: 'master-line', label: t('lineMaster') },
        { id: 'master-line-route', label: t('lineRoutePoint') },
        { id: 'master-line-invest', label: t('lineInvestEntry') },
        { id: 'master-vault', label: t('documentVault') },
      ],
    },
    {
      id: 'reports',
      label: t('reports'),
      icon: BarChart3,
      children: [
        { id: 'report-collection', label: t('collectionReport') },
        { id: 'report-demand-vs-collection', label: t('demandVsCollection') },
        { id: 'report-outstanding', label: t('outstandingReport') },
        { id: 'report-paid-nonpaid', label: t('paidNonPaidList') },
        { id: 'report-customer-ledger', label: t('customerLedger') },
        { id: 'report-closed', label: t('loanClosedReport') },
        { id: 'report-branch-summary', label: t('branchSummary') },
        { id: 'report-line-investment', label: t('lineInvestmentReport') },
      ],
    },
    {
      id: 'accounts',
      label: t('accounts'),
      icon: BookOpen,
      children: [
        { id: 'account-ledger-create', label: t('ledgerCreate') },
        { id: 'account-voucher-entry', label: t('voucherEntry') },
        { id: 'account-daybook', label: t('dayBook') },
        { id: 'account-cashbook', label: t('cashBook') },
        { id: 'account-bankbook', label: t('bankBook') },
        { id: 'account-trial', label: t('trialBalance') },
        { id: 'account-pnl', label: t('profitLoss') },
        { id: 'account-bs', label: t('balanceSheet') },
      ],
    },
    {
      id: 'staff',
      label: t('staffRole'),
      icon: UserCog,
      children: [
        { id: 'staff-master', label: t('staffMaster') },
        { id: 'staff-attendance', label: t('attendance') },
        { id: 'staff-salary', label: t('salarySlip') },
        { id: 'staff-referrals', label: t('referralTracker') },
        { id: 'staff-devices', label: t('deviceSecurity') },
      ],
    },
    {
      id: 'settings',
      label: t('settings'),
      icon: Settings,
      children: [
        { id: 'settings-company', label: t('companyProfile') },
        { id: 'settings-prefix', label: t('prefixSettings') },
        { id: 'settings-language', label: t('multiLanguage') },
        { id: 'settings-receipt', label: t('receiptDesign') },
        { id: 'settings-loan-app', label: t('loanAppDesign') },
        { id: 'settings-schemes', label: t('loanSchemes') },
        { id: 'settings-backup', label: t('backupRestore') },
      ],
    },
  ];

  const handleSelect = (id) => {
    setActivePage(id);
    setMobileOpen(false);
  };

  const activeBranch = state.branches.find((b) => b.id === authUser?.branchId);
  const currentLang = state.settings?.language || 'en';
  const currentLangMeta = SUPPORTED_LANGUAGES.find((l) => l.code === currentLang) || SUPPORTED_LANGUAGES[0];

  // Global search across Customers & Loans
  const globalResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { customers: [], loans: [] };
    const matchedCustomers = (state.customers || [])
      .filter((c) => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q) || c.mobile.includes(q))
      .slice(0, 4);
    const matchedLoans = (state.loans || [])
      .filter((l) => l.id.toLowerCase().includes(q) || l.loanType.toLowerCase().includes(q))
      .slice(0, 4);
    return { customers: matchedCustomers, loans: matchedLoans };
  }, [globalQuery, state.customers, state.loans]);

  // Live Alerts for Notifications Bell
  const liveNotifications = useMemo(() => {
    const today = getTodayISO();
    const custMap = new Map((state.customers || []).map((c) => [c.id, c]));
    return (state.loans || [])
      .filter((l) => l.status !== 'Closed')
      .map((l) => {
        const m = getLoanMetrics(l, today);
        return { loan: l, customer: custMap.get(l.customerId), m };
      })
      .filter((item) => item.m.overdueAmount > 0 || item.m.todayDue > 0)
      .slice(0, 6);
  }, [state.loans, state.customers]);

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white/80 backdrop-blur-xl border-r border-white/70 shadow-sm select-none">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200/70 shrink-0">
        {!collapsed && (
          <div className="min-w-0">
            <div className="text-lg font-extrabold text-[#0F296B] tracking-tight truncate">
              {state.settings?.company?.brandTitle || 'Vasool360'}
            </div>
            <div className="text-xs text-slate-500 truncate">{t('byLine')}</div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label="Toggle sidebar"
          className="hidden lg:flex p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-800"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Exact 10-Group Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          if (item.children) {
            const isOpen = openGroups[item.id];
            const hasActiveChild = item.children.some((c) => c.id === activePage);
            return (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() => toggleGroup(item.id)}
                  className={`w-full flex items-center justify-between py-2.5 px-3.5 rounded-lg text-[15px] leading-6 font-semibold transition-colors cursor-pointer ${
                    hasActiveChild
                      ? 'bg-blue-100/90 text-blue-900 font-semibold'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-5 h-5 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </div>
                  {!collapsed &&
                    (isOpen ? (
                      <ChevronDown className="w-4 h-4 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0 text-slate-500" />
                    ))}
                </button>

                {!collapsed && isOpen && (
                  <div className="mt-1 space-y-0.5">
                    {item.children.map((sub) => {
                      const isSubActive = activePage === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => handleSelect(sub.id)}
                          className={`w-full text-left py-2 pl-10 pr-3 rounded-lg text-[14px] leading-5 transition-colors cursor-pointer truncate ${
                            isSubActive
                              ? 'bg-blue-100/90 text-blue-900 font-semibold'
                              : 'font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          {sub.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 py-2.5 px-3.5 rounded-lg text-[15px] leading-6 font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Bottom User Summary */}
      <div className="p-3 border-t border-slate-200 shrink-0">
        {!collapsed && (
          <div className="px-2 py-1">
            <div className="text-[14px] font-semibold text-slate-900 truncate">{authUser?.name}</div>
            <div className="text-[12.5px] text-slate-500 truncate">
              {authUser?.role} · {activeBranch?.code || 'ALL'}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex text-slate-900">
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[272px]'
        } sticky top-0 h-screen z-30`}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[84vw] h-full z-10">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Full-Bleed / Edge-to-Edge Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="min-h-16 py-2 bg-white/75 backdrop-blur-xl border-b border-white/70 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] px-3 sm:px-5 flex flex-wrap items-center justify-between gap-2.5 sticky top-0 z-20 no-print">
          {/* Left: Hamburger + Global Search */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder={t('search')}
                className="w-full pl-9 pr-3 py-1.5 text-[14px] bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
              {globalQuery.trim() && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl py-2 z-50 max-h-80 overflow-y-auto">
                  {globalResults.customers.length === 0 && globalResults.loans.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-slate-400">No matching customers or loans.</div>
                  ) : (
                    <>
                      {globalResults.customers.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setGlobalQuery('');
                            setActivePage('customer');
                          }}
                          className="w-full px-4 py-2 text-left hover:bg-slate-50 flex items-center justify-between text-xs cursor-pointer"
                        >
                          <span className="font-semibold text-slate-900">{c.name}</span>
                          <span className="font-mono-num text-[#2563EB]">{c.id} · {c.mobile}</span>
                        </button>
                      ))}
                      {globalResults.loans.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => {
                            setGlobalQuery('');
                            onQuickCollect(l.id);
                          }}
                          className="w-full px-4 py-2 text-left hover:bg-slate-50 flex items-center justify-between text-xs border-t border-slate-100 cursor-pointer"
                        >
                          <span className="font-mono-num font-bold text-[#2563EB]">{l.id}</span>
                          <span className="text-slate-600">{l.loanType} · {formatINR(l.principal)}</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Approvals Hub, Passbook QR, Offline Sync, Mobile App APK, 6-Language Switcher, Notifications, Role & Branch, Logout */}
          <div className="w-full sm:w-auto flex items-center justify-end flex-wrap gap-1.5 sm:gap-2 shrink-0">
            {/* Top-Bar Approvals Menu */}
            <button
              type="button"
              onClick={onOpenApprovals}
              title={t('approvals')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-bold text-slate-800 bg-white/85 hover:bg-white border border-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <ClipboardCheck className="w-4 h-4 text-[#2563EB]" />
              <span className="hidden md:inline">{t('approvals')}</span>
              {pendingApprovalCounts.total > 0 && (
                <span className="font-mono-num text-[11px] font-extrabold px-1.5 py-0.5 rounded bg-amber-500 text-white leading-none">
                  {pendingApprovalCounts.total}
                </span>
              )}
            </button>

            {/* Customer Passbook / QR Lookup */}
            <button
              type="button"
              onClick={() => onOpenPassbookQR('')}
              title={t('passbookQrLookup')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-semibold text-slate-700 bg-white/85 hover:bg-white border border-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <QrCode className="w-4 h-4 text-indigo-600" />
              <span className="hidden xl:inline">{t('passbookQr')}</span>
            </button>

            {/* Offline Sync Queue Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setSyncOpen((s) => !s);
                  setLangOpen(false);
                  setNotifOpen(false);
                }}
                title="Offline Sync Queue"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isOnline
                    ? 'text-emerald-700 bg-emerald-50/90 border-emerald-200 hover:bg-emerald-100'
                    : 'text-amber-800 bg-amber-50 border-amber-300 hover:bg-amber-100'
                }`}
              >
                {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                <span className="hidden 2xl:inline">{isOnline ? t('onlineReady') : t('offlineMode')}</span>
                {offlineQueue.length > 0 && (
                  <span className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-white leading-none">
                    {offlineQueue.length}
                  </span>
                )}
              </button>

              {syncOpen && (
                <div className="absolute right-0 mt-1.5 w-80 bg-white/95 backdrop-blur-xl border border-slate-200 rounded-xl shadow-2xl p-3.5 z-50 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900">Offline-First Sync Queue</div>
                      <div className="text-[11px] text-slate-500">
                        {isOnline ? 'Connected · Ready to sync' : 'Offline · Collections saved locally'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSimulateOffline((v) => !v)}
                      className={`px-2 py-1 text-[11px] font-bold rounded-md cursor-pointer ${
                        simulateOffline
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {simulateOffline ? 'Go Online' : 'Test Offline'}
                    </button>
                  </div>

                  {offlineQueue.length === 0 ? (
                    <div className="py-3 text-center text-xs text-slate-400">
                      No pending offline receipts in IndexedDB queue.
                    </div>
                  ) : (
                    <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 space-y-1">
                      {offlineQueue.map((q) => (
                        <div key={q.clientTxnId} className="pt-1.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-mono-num font-bold text-slate-900 truncate">
                              {q.loanId} · {formatINR(q.paidAmount)}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {q.paymentMode} · {q.date}
                              {q.lastError && <span className="text-rose-600 ml-1">({q.lastError})</span>}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => discardOfflineItem(q.clientTxnId)}
                            title="Discard"
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {offlineQueue.length > 0 && (
                    <button
                      type="button"
                      disabled={!isOnline || syncingOffline}
                      onClick={() => syncOfflineQueue()}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
                      <span>{syncingOffline ? 'Syncing...' : `Sync ${offlineQueue.length} Queued Receipt(s)`}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Mobile App APK Top Bar Button */}
            <button
              type="button"
              onClick={onOpenMobileApk}
              title="Open Mobile App APK Hub"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-semibold text-white bg-[#0F296B] hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="w-4 h-4 text-amber-400" />
              <span className="hidden lg:inline">{t('mobileAppApk')}</span>
            </button>

            {/* 6-Language Switcher Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setLangOpen((o) => !o);
                  setNotifOpen(false);
                  setSyncOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-semibold text-slate-700 bg-white/85 hover:bg-white border border-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-4 h-4 text-[#2563EB]" />
                <span className="hidden sm:inline">{currentLangMeta.native}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {langOpen && (
                <div className="absolute right-0 mt-1.5 w-52 bg-white/95 backdrop-blur-xl border border-slate-200 rounded-xl shadow-xl py-1.5 z-50">
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        setLanguage(lang.code);
                        setLangOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left text-[13.5px] flex items-center justify-between hover:bg-slate-50 cursor-pointer ${
                        currentLang === lang.code ? 'text-[#2563EB] font-bold bg-blue-50/50' : 'text-slate-700'
                      }`}
                    >
                      <span>{lang.native}</span>
                      <span className="text-xs text-slate-400">{lang.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setLangOpen(false);
                  setSyncOpen(false);
                }}
                aria-label="Notifications"
                className="relative p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white/80 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {liveNotifications.length > 0 && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-500" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 bg-white border border-slate-200 rounded-xl shadow-xl py-2 z-50">
                  <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">Due & Overdue Alerts ({liveNotifications.length})</span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        setActivePage('pending-list', { loanType: 'ALL', pendingTab: 'Overdue' });
                      }}
                      className="text-xs text-[#2563EB] font-semibold hover:underline cursor-pointer"
                    >
                      Pending List
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {liveNotifications.length === 0 ? (
                      <div className="p-4 text-xs text-slate-400 text-center">No pending notifications</div>
                    ) : (
                      liveNotifications.map(({ loan, customer, m }) => (
                        <button
                          key={loan.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onQuickCollect(loan.id);
                          }}
                          className="w-full px-4 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
                        >
                          <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${m.overdueAmount > 0 ? 'text-rose-500' : 'text-amber-500'}`} />
                          <div className="min-w-0 flex-1 text-xs">
                            <div className="font-semibold text-slate-900 truncate">{customer?.name || loan.customerId}</div>
                            <div className="text-slate-500">
                              {loan.id} · Due: <strong className="font-mono-num text-rose-600">{formatINR(m.overdueAmount || m.todayDue)}</strong>
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Staff Role & Branch */}
            <div className="hidden xl:flex flex-col text-right px-2 border-l border-slate-200">
              <span className="text-[13px] font-bold text-slate-900 leading-tight">{authUser?.role}</span>
              <span className="text-xs text-slate-500 leading-tight">{activeBranch?.code || 'ALL'} · {activeBranch?.name}</span>
            </div>

            {/* Logout */}
            <button
              type="button"
              onClick={logout}
              title={t('signOut')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{t('signOut')}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-none px-3 sm:px-5 py-4 sm:py-5">
          {(!isOnline || offlineQueue.length > 0) && (
            <div className="no-print mb-4 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
              <div className="flex items-center gap-2 font-semibold">
                {!isOnline ? <WifiOff className="w-4 h-4 text-amber-600 shrink-0" /> : <Wifi className="w-4 h-4 text-emerald-600 shrink-0" />}
                <span>
                  {!isOnline
                    ? 'Offline Mode Active — New collections are queued safely in IndexedDB and will sync when online.'
                    : `${offlineQueue.length} offline receipt(s) waiting in IndexedDB sync queue.`}
                </span>
              </div>
              {isOnline && offlineQueue.length > 0 && (
                <button
                  type="button"
                  disabled={syncingOffline}
                  onClick={() => syncOfflineQueue()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-bold hover:bg-blue-700 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
                  <span>{syncingOffline ? 'Syncing...' : 'Sync Queue Now'}</span>
                </button>
              )}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
