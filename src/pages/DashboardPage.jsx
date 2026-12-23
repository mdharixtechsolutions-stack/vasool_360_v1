import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  TrendingUp,
  CheckCircle2,
  Clock,
  Briefcase,
  Archive,
  Wallet,
  Landmark,
  AlertTriangle,
  ArrowUpRight,
  Coins,
  Calculator,
  ChevronDown,
  ChevronUp,
  Activity,
  Award,
  TrendingDown,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { addDaysISO, formatDateDisplay, formatINR, getTodayISO } from '../utils/formatters.js';
import {
  doesAccountEntryMatchLoanType,
  doesLineMatchLoanType,
  generateLoanPlan,
  getLoanMetrics,
  INTEREST_MODES,
  LOAN_TYPES,
} from '../utils/loanCalculator.js';

export function DashboardPage({ onNavigate, onQuickCollect }) {
  const { state, financialTotals, enabledLoanTypes, isLoanTypeEnabled, t } = useApp();
  const [activeTab, setActiveTab] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');

  const defaultCalcType = isLoanTypeEnabled(LOAN_TYPES.MONTHLY_EMI)
    ? LOAN_TYPES.MONTHLY_EMI
    : enabledLoanTypes[0] || LOAN_TYPES.DAILY;

  // Interactive Loan EMI & Interest Calculator state
  const [calcSchemeId, setCalcSchemeId] = useState('');
  const [calcForm, setCalcForm] = useState({
    loanType: defaultCalcType,
    interestMode:
      defaultCalcType === LOAN_TYPES.DAILY
        ? INTEREST_MODES.PRE_DEDUCTED
        : defaultCalcType === LOAN_TYPES.MONTHLY_INT
        ? INTEREST_MODES.INTEREST_ONLY
        : defaultCalcType === LOAN_TYPES.MONTHLY_EMI
        ? INTEREST_MODES.REDUCING
        : INTEREST_MODES.FLAT,
    principal: 50000,
    interestRate: 2,
    tenure: 12,
    docCharges: 500,
    rounding: 1,
    dayBasis: '30-day',
  });
  const [showFullCalcSchedule, setShowFullCalcSchedule] = useState(false);

  const calcPlan = useMemo(() => {
    return generateLoanPlan({
      ...calcForm,
      startDate: getTodayISO(),
    });
  }, [calcForm]);

  const applyCalcScheme = (schemeId) => {
    setCalcSchemeId(schemeId);
    const sch = (state.loanSchemes || []).find((s) => s.id === schemeId);
    if (!sch) return;
    setCalcForm((p) => ({
      ...p,
      loanType: sch.loanType,
      interestMode: sch.interestMode,
      interestRate: sch.interestRate,
      tenure: sch.tenure,
      docCharges: sch.docCharges,
      rounding: sch.rounding || 1,
      dayBasis: sch.dayBasis || '30-day',
    }));
  };

  const handleCalcTypeChange = (newType) => {
    let interestMode = INTEREST_MODES.FLAT;
    let tenure = 12;
    let interestRate = 12;
    if (newType === LOAN_TYPES.DAILY) {
      interestMode = INTEREST_MODES.PRE_DEDUCTED;
      tenure = 100;
      interestRate = 10;
    } else if (newType === LOAN_TYPES.WEEKLY) {
      interestMode = INTEREST_MODES.FLAT;
      tenure = 12;
      interestRate = 12;
    } else if (newType === LOAN_TYPES.BIWEEKLY) {
      interestMode = INTEREST_MODES.FLAT;
      tenure = 10;
      interestRate = 15;
    } else if (newType === LOAN_TYPES.MONTHLY_EMI) {
      interestMode = INTEREST_MODES.REDUCING;
      tenure = 12;
      interestRate = 2;
    } else if (newType === LOAN_TYPES.MONTHLY_INT) {
      interestMode = INTEREST_MODES.INTEREST_ONLY;
      tenure = 12;
      interestRate = 2.5;
    }
    setCalcSchemeId('');
    setCalcForm((p) => ({ ...p, loanType: newType, interestMode, tenure, interestRate }));
  };

  const today = getTodayISO();

  const tabLabelMap = {
    [LOAN_TYPES.DAILY]: t('daily'),
    [LOAN_TYPES.WEEKLY]: t('weekly'),
    [LOAN_TYPES.BIWEEKLY]: t('biweekly'),
    [LOAN_TYPES.MONTHLY_EMI]: t('monthlyEmi'),
    [LOAN_TYPES.MONTHLY_INT]: t('monthlyInt'),
  };

  const tabs = useMemo(
    () => [
      { key: 'ALL', label: t('overallSummary') },
      ...enabledLoanTypes.map((lt) => ({ key: lt, label: tabLabelMap[lt] || lt })),
    ],
    [enabledLoanTypes, t]
  );

  useEffect(() => {
    if (activeTab !== 'ALL' && !isLoanTypeEnabled(activeTab)) {
      setActiveTab('ALL');
    }
  }, [activeTab, isLoanTypeEnabled]);

  useEffect(() => {
    if (!isLoanTypeEnabled(calcForm.loanType) && enabledLoanTypes.length > 0) {
      handleCalcTypeChange(enabledLoanTypes[0]);
    }
  }, [calcForm.loanType, enabledLoanTypes, isLoanTypeEnabled]);

  const filteredLoans = useMemo(() => {
    return (state.loans || []).filter((l) => {
      if (activeTab !== 'ALL' && l.loanType !== activeTab) return false;
      if (branchFilter !== 'ALL' && l.branchId !== branchFilter) return false;
      return true;
    });
  }, [state.loans, activeTab, branchFilter]);

  const filteredCollections = useMemo(() => {
    const loanMap = new Map((state.loans || []).map((l) => [l.id, l]));
    return (state.collections || []).filter((c) => {
      if (c.isVoided) return false;
      if (branchFilter !== 'ALL' && c.branchId !== branchFilter) return false;
      if (activeTab !== 'ALL') {
        const ln = loanMap.get(c.loanId);
        if (!ln || ln.loanType !== activeTab) return false;
      }
      return true;
    });
  }, [state.collections, state.loans, activeTab, branchFilter]);

  const kpis = useMemo(() => {
    let todayDemand = 0;
    let todayPending = 0;
    let activeLoans = 0;
    let closedLoans = 0;
    let outPrincipal = 0;
    let outInterest = 0;

    filteredLoans.forEach((loan) => {
      if (loan.status === 'Closed') {
        closedLoans += 1;
        return;
      }
      activeLoans += 1;
      const m = getLoanMetrics(loan, today);
      outPrincipal += m.outstandingPrincipal;
      outInterest += m.outstandingInterest;

      (loan.schedule || []).forEach((inst) => {
        if (inst.dueDate === today) {
          todayDemand += Number(inst.dueAmount || 0);
          todayPending += Math.max(0, Number(inst.dueAmount || 0) - Number(inst.paidAmount || 0));
        }
      });
    });

    const todayCols = filteredCollections.filter((c) => c.date === today);
    const todayCollected = todayCols.reduce(
      (sum, c) => sum + Number(c.paidAmount || 0) + Number(c.penaltyAmount || 0),
      0
    );
    const todayCashCollected = todayCols.reduce((sum, c) => sum + Number(c.cashAmount || 0), 0);
    const todayBankCollected = todayCols.reduce((sum, c) => sum + Number(c.bankAmount || 0), 0);

    let cashInHand = financialTotals.cashInHand;
    let bankBalance = financialTotals.bankBalance;
    if (branchFilter !== 'ALL' || activeTab !== 'ALL') {
      cashInHand = 0;
      bankBalance = 0;
      (state.accountEntries || [])
        .filter((e) => {
          if (branchFilter !== 'ALL' && e.branchId !== branchFilter) return false;
          if (activeTab !== 'ALL' && !doesAccountEntryMatchLoanType(e, state, activeTab)) return false;
          return true;
        })
        .forEach((e) => {
          const sign = e.flow === 'IN' ? 1 : -1;
          cashInHand += sign * Number(e.cashAmount || 0);
          bankBalance += sign * Number(e.bankAmount || 0);
        });
    }

    const lineMap = new Map((state.lines || []).map((ln) => [ln.id, ln]));
    const totalLineInvestment = (state.lineInvestments || [])
      .filter((i) => {
        if (i.entryType !== 'Invest') return false;
        if (branchFilter !== 'ALL' && i.branchId !== branchFilter) return false;
        if (activeTab !== 'ALL') {
          const ln = lineMap.get(i.lineId);
          if (!doesLineMatchLoanType(ln, state.loans, activeTab)) return false;
        }
        return true;
      })
      .reduce((s, i) => s + Number(i.amount || 0), 0);

    return {
      todayDemand,
      todayCollected,
      todayCashCollected,
      todayBankCollected,
      todayPending,
      activeLoans,
      closedLoans,
      cashInHand,
      bankBalance,
      totalLineInvestment,
      outPrincipal,
      outInterest,
      totalOutstanding: outPrincipal + outInterest,
    };
  }, [
    filteredLoans,
    filteredCollections,
    financialTotals,
    activeTab,
    branchFilter,
    state,
    today,
  ]);

  const velocityData = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDaysISO(today, -i);
      const dayCols = filteredCollections.filter((c) => c.date === d);
      const cash = dayCols.reduce((s, c) => s + Number(c.cashAmount || 0), 0);
      const bank = dayCols.reduce((s, c) => s + Number(c.bankAmount || 0), 0);
      days.push({
        date: d.slice(5),
        fullDate: formatDateDisplay(d),
        Cash: cash,
        BankUPI: bank,
        Total: cash + bank,
      });
    }
    return days;
  }, [filteredCollections, today]);

  const linePerformanceData = useMemo(() => {
    const relevantLines = (state.lines || []).filter(
      (ln) =>
        (branchFilter === 'ALL' || ln.branchId === branchFilter) &&
        (activeTab === 'ALL' || doesLineMatchLoanType(ln, state.loans, activeTab))
    );
    return relevantLines.map((ln) => {
      const collected = filteredCollections
        .filter((c) => c.lineId === ln.id)
        .reduce((s, c) => s + Number(c.paidAmount || 0), 0);
      const outstanding = filteredLoans
        .filter((l) => l.lineId === ln.id && l.status !== 'Closed')
        .reduce((s, l) => s + getLoanMetrics(l, today).totalOutstanding, 0);
      return {
        name: ln.name.length > 16 ? `${ln.name.slice(0, 15)}…` : ln.name,
        Collected: collected,
        Outstanding: outstanding,
      };
    });
  }, [state.lines, state.loans, filteredCollections, filteredLoans, activeTab, branchFilter, today]);

  const overdueAlerts = useMemo(() => {
    const custMap = new Map((state.customers || []).map((c) => [c.id, c]));
    return filteredLoans
      .filter((l) => l.status !== 'Closed')
      .map((l) => {
        const m = getLoanMetrics(l, today);
        return {
          loan: l,
          customer: custMap.get(l.customerId),
          overdueAmount: m.overdueAmount,
          maxOverdueDays: m.maxOverdueDays,
        };
      })
      .filter((item) => item.overdueAmount > 0)
      .sort((a, b) => b.maxOverdueDays - a.maxOverdueDays)
      .slice(0, 5);
  }, [filteredLoans, state.customers, today]);

  const recentCollections = useMemo(() => {
    const custMap = new Map((state.customers || []).map((c) => [c.id, c]));
    return filteredCollections.slice(0, 6).map((c) => ({
      ...c,
      customerName: custMap.get(c.customerId)?.name || c.customerId,
    }));
  }, [filteredCollections, state.customers]);

  // Collection & Risk Insights (consecutive daily drop, high-risk PTP/overdue, top-performing line)
  const riskInsights = useMemo(() => {
    const d0 = today;
    const d1 = addDaysISO(today, -1);
    const d2 = addDaysISO(today, -2);
    const d3 = addDaysISO(today, -3);

    const lineDropAlerts = [];
    let topLine = null;

    (state.lines || [])
      .filter(
        (ln) =>
          (branchFilter === 'ALL' || ln.branchId === branchFilter) &&
          (activeTab === 'ALL' || doesLineMatchLoanType(ln, state.loans, activeTab))
      )
      .forEach((ln) => {
        const lineCols = filteredCollections.filter((c) => c.lineId === ln.id);
        const totalLineCol = lineCols.reduce((s, c) => s + Number(c.paidAmount || 0), 0);
        const cToday = lineCols.filter((c) => c.date === d0).reduce((s, c) => s + Number(c.paidAmount || 0), 0);
        const cPrev2 = lineCols
          .filter((c) => c.date === d1 || c.date === d2 || c.date === d3)
          .reduce((s, c) => s + Number(c.paidAmount || 0), 0);
        const avgPrev = cPrev2 / 3;

        if (!topLine || totalLineCol > topLine.total) {
          topLine = { line: ln, total: totalLineCol, count: lineCols.length };
        }
        if (avgPrev > 0 && cToday < avgPrev * 0.65) {
          lineDropAlerts.push({
            line: ln,
            todayAmt: cToday,
            avgAmt: Math.round(avgPrev),
            dropPct: Math.round(((avgPrev - cToday) / avgPrev) * 100),
          });
        }
      });

    const highRiskLoans = filteredLoans
      .filter((l) => l.status !== 'Closed')
      .map((l) => ({ loan: l, m: getLoanMetrics(l, today) }))
      .filter(({ loan, m }) => m.maxOverdueDays >= 10 || ((loan.ptpLogs || []).length > 0 && m.overdueAmount > 0))
      .sort((a, b) => b.m.overdueAmount - a.m.overdueAmount)
      .slice(0, 3);

    return { lineDropAlerts, topLine, highRiskLoans };
  }, [state.lines, state.loans, filteredCollections, filteredLoans, activeTab, branchFilter, today]);

  const kpiCards = [
    {
      label: t('todayDemand'),
      value: formatINR(kpis.todayDemand),
      sub: 'Scheduled due today',
      icon: TrendingUp,
      cardStyle: 'from-blue-50/95 via-sky-50/80 to-white/90 border-blue-200/80',
      iconBg: 'bg-blue-600 text-white shadow-sm',
      targetPage: 'collections',
      filter: { loanType: activeTab, datePreset: 'Today', branchId: branchFilter },
    },
    {
      label: t('todayCollected'),
      value: formatINR(kpis.todayCollected),
      sub: `Cash ${formatINR(kpis.todayCashCollected)} · Bank/UPI ${formatINR(kpis.todayBankCollected)}`,
      icon: CheckCircle2,
      cardStyle: 'from-emerald-50/95 via-teal-50/80 to-white/90 border-emerald-200/80',
      iconBg: 'bg-emerald-600 text-white shadow-sm',
      targetPage: 'report-collection',
      filter: { loanType: activeTab, datePreset: 'Today', branchId: branchFilter },
    },
    {
      label: t('todayPending'),
      value: formatINR(kpis.todayPending),
      sub: 'Remaining due today',
      icon: Clock,
      cardStyle: 'from-amber-50/95 via-yellow-50/75 to-white/90 border-amber-200/80',
      iconBg: 'bg-amber-500 text-white shadow-sm',
      targetPage: 'pending-list',
      filter: { loanType: activeTab, pendingTab: 'Today Pending', branchId: branchFilter },
    },
    {
      label: t('activeLoans'),
      value: String(kpis.activeLoans),
      sub: `${kpis.closedLoans} ${t('closedLoans').toLowerCase()}`,
      icon: Briefcase,
      cardStyle: 'from-indigo-50/95 via-blue-50/75 to-white/90 border-indigo-200/80',
      iconBg: 'bg-indigo-600 text-white shadow-sm',
      targetPage: 'loan-entry',
      filter: { loanType: activeTab, status: 'Active', branchId: branchFilter },
    },
    {
      label: t('closedLoans'),
      value: String(kpis.closedLoans),
      sub: 'Settled & closed',
      icon: Archive,
      cardStyle: 'from-cyan-50/95 via-sky-50/75 to-white/90 border-cyan-200/80',
      iconBg: 'bg-cyan-600 text-white shadow-sm',
      targetPage: 'report-closed',
      filter: { loanType: activeTab, status: 'Closed', branchId: branchFilter },
    },
    {
      label: t('cashInHand'),
      value: formatINR(kpis.cashInHand),
      sub: activeTab === 'ALL' ? 'Live Cash Book balance' : `${activeTab} net cash flow`,
      icon: Wallet,
      cardStyle: 'from-green-50/95 via-emerald-50/75 to-white/90 border-green-200/80',
      iconBg: 'bg-green-600 text-white shadow-sm',
      targetPage: 'account-cashbook',
      filter: { loanType: activeTab, branchId: branchFilter },
    },
    {
      label: t('bankBalance'),
      value: formatINR(kpis.bankBalance),
      sub: activeTab === 'ALL' ? 'Live Bank / UPI balance' : `${activeTab} net bank/UPI flow`,
      icon: Landmark,
      cardStyle: 'from-violet-50/95 via-purple-50/75 to-white/90 border-violet-200/80',
      iconBg: 'bg-violet-600 text-white shadow-sm',
      targetPage: 'account-bankbook',
      filter: { loanType: activeTab, branchId: branchFilter },
    },
    {
      label: t('totalLineInvestment'),
      value: formatINR(kpis.totalLineInvestment),
      sub: activeTab === 'ALL' ? 'Allocated route float' : `${activeTab} route capital`,
      icon: Coins,
      cardStyle: 'from-fuchsia-50/90 via-pink-50/70 to-white/90 border-fuchsia-200/80',
      iconBg: 'bg-fuchsia-600 text-white shadow-sm',
      targetPage: 'master-line-invest',
      filter: { loanType: activeTab, branchId: branchFilter },
    },
    {
      label: t('totalOutstanding'),
      value: formatINR(kpis.totalOutstanding),
      sub: `P: ${formatINR(kpis.outPrincipal)} · I: ${formatINR(kpis.outInterest)}`,
      icon: AlertTriangle,
      cardStyle: 'from-rose-50/95 via-orange-50/70 to-white/90 border-rose-200/80',
      iconBg: 'bg-rose-600 text-white shadow-sm',
      targetPage: 'report-outstanding',
      filter: { loanType: activeTab, branchId: branchFilter },
    },
  ];

  const collectionProgressPct = kpis.todayDemand > 0 ? Math.min(100, Math.round((kpis.todayCollected / kpis.todayDemand) * 100)) : 100;
  const totalTodaySplit = Math.max(1, kpis.todayCashCollected + kpis.todayBankCollected);
  const cashSplitPct = Math.round((kpis.todayCashCollected / totalTodaySplit) * 100);

  return (
    <div className="space-y-6">
      {/* Top Filter Tabs & Branch Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-white/80 backdrop-blur-md border border-white/70 shadow-sm rounded-xl overflow-x-auto">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3.5 py-2 text-[13.5px] font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3.5 py-2 text-[14px] font-semibold bg-white/80 backdrop-blur-md border border-white/70 shadow-sm rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="ALL">{t('allBranches')}</option>
            {state.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 9 Multi-Color Pastel-Glass KPI Cards (No Side Accent Lines, Click to Drill Down with Active Tab Filter) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiCards.map((card, i) => {
          const Icon = card.icon;
          return (
            <button
              key={i}
              type="button"
              onClick={() => card.targetPage && onNavigate(card.targetPage, card.filter)}
              className={`rounded-xl border bg-gradient-to-br p-5 flex items-start justify-between gap-3 text-left shadow-sm hover:-translate-y-0.5 hover:shadow-lg transition-all cursor-pointer ${card.cardStyle}`}
            >
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold text-slate-600 truncate">{card.label}</div>
                <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1.5 font-mono-num tabular-nums truncate">
                  {card.value}
                </div>
                <div className="text-xs text-slate-600 mt-1.5 truncate font-mono-num tabular-nums">
                  {card.sub}
                </div>
              </div>
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                <Icon className="w-5 h-5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Recovery Progress & Cash vs Bank/UPI Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-panel rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700">
            <span>Today Demand vs Collection Achievement</span>
            <span className="font-mono-num text-[#2563EB]">{collectionProgressPct}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#2563EB] to-[#10B981] rounded-full transition-all duration-300"
              style={{ width: `${collectionProgressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 font-mono-num">
            <span>Collected: {formatINR(kpis.todayCollected)}</span>
            <span>Demand: {formatINR(kpis.todayDemand)}</span>
          </div>
        </div>

        <div className="glass-panel rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700">
            <span>Today Cash vs Bank / UPI Recovery Mix</span>
            <span className="font-mono-num text-emerald-700">
              {kpis.todayCollected > 0 ? `${cashSplitPct}% Cash · ${100 - cashSplitPct}% Bank/UPI` : 'No receipts today'}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-purple-100 overflow-hidden flex">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${kpis.todayCollected > 0 ? cashSplitPct : 0}%` }}
            />
            <div
              className="h-full bg-[#7C3AED] transition-all duration-300"
              style={{ width: `${kpis.todayCollected > 0 ? 100 - cashSplitPct : 0}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 font-mono-num">
            <span>Cash: {formatINR(kpis.todayCashCollected)}</span>
            <span>Bank/UPI: {formatINR(kpis.todayBankCollected)}</span>
          </div>
        </div>
      </div>

      {/* Collection & Risk Insights Card */}
      <div className="glass-panel rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Collection &amp; Risk Insights</h2>
              <p className="text-xs text-slate-500">Live route velocity anomalies, high-risk PTPs &amp; top recovery line</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pending-list', { loanType: activeTab, pendingTab: 'Overdue', branchId: branchFilter })}
            className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Open Recovery Queue</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Top Performing Line */}
          <div className="bg-white/75 border border-emerald-200/80 rounded-xl p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 uppercase">
              <Award className="w-4 h-4" />
              <span>Top Performing Line</span>
            </div>
            {riskInsights.topLine ? (
              <>
                <div className="text-base font-extrabold text-slate-900">{riskInsights.topLine.line.name}</div>
                <div className="text-xl font-extrabold font-mono-num text-emerald-700">
                  {formatINR(riskInsights.topLine.total)}
                </div>
                <div className="text-xs text-slate-500">
                  {riskInsights.topLine.count} verified receipt(s) recovered
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-400">No line collection history yet.</div>
            )}
          </div>

          {/* Route Drop Watch */}
          <div className="bg-white/75 border border-amber-200/80 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-700 uppercase">
              <TrendingDown className="w-4 h-4" />
              <span>Daily Route Drop Watch</span>
            </div>
            {riskInsights.lineDropAlerts.length === 0 ? (
              <div className="text-xs text-slate-500 pt-1">
                All active lines are pacing cleanly against their 3-day rolling average.
              </div>
            ) : (
              <div className="space-y-1.5">
                {riskInsights.lineDropAlerts.slice(0, 2).map((al) => (
                  <div key={al.line.id} className="flex items-center justify-between text-xs bg-amber-50/80 rounded-lg px-2.5 py-1.5">
                    <div>
                      <div className="font-bold text-slate-900">{al.line.name}</div>
                      <div className="text-[11px] text-slate-500">
                        Today {formatINR(al.todayAmt)} vs Avg {formatINR(al.avgAmt)}
                      </div>
                    </div>
                    <span className="font-mono-num font-bold text-amber-800">-{al.dropPct}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* High-Risk Overdue & PTPs */}
          <div className="bg-white/75 border border-rose-200/80 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-700 uppercase">
              <AlertTriangle className="w-4 h-4" />
              <span>High-Risk Overdue &amp; PTP</span>
            </div>
            {riskInsights.highRiskLoans.length === 0 ? (
              <div className="text-xs text-slate-500 pt-1">No high-risk overdue accounts flagged.</div>
            ) : (
              <div className="space-y-1.5">
                {riskInsights.highRiskLoans.map(({ loan, m }) => (
                  <div key={loan.id} className="flex items-center justify-between gap-2 text-xs bg-rose-50/70 rounded-lg px-2.5 py-1.5">
                    <div className="min-w-0">
                      <span className="font-mono-num font-bold text-slate-900">{loan.id}</span>
                      <span className="text-rose-700 font-semibold ml-1.5">{m.maxOverdueDays}d late</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuickCollect(loan.id)}
                      className="font-mono-num font-bold text-[#2563EB] hover:underline cursor-pointer shrink-0"
                    >
                      {formatINR(m.overdueAmount)} →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Loan EMI & Interest Calculator Widget */}
      <div className="glass-panel rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{t('loanCalculatorTitle')}</h2>
              <p className="text-xs text-slate-500">
                Estimate installments, interest breakdown & repayment schedule across all 5 loan engines
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('loan-entry', { loanType: activeTab, status: 'Active', branchId: branchFilter })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Open Loan Entry</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 pt-4">
          {/* Calculator Inputs */}
          <div className="xl:col-span-5 space-y-4">
            {(state.loanSchemes || []).some((s) => isLoanTypeEnabled(s.loanType)) && (
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1">Apply Loan Scheme Preset</label>
                <select
                  value={calcSchemeId}
                  onChange={(e) => applyCalcScheme(e.target.value)}
                  className="w-full px-3 py-2 text-[14px] border border-slate-200 rounded-lg bg-blue-50/50 font-semibold text-[#0F296B]"
                >
                  <option value="">-- Custom Parameters --</option>
                  {(state.loanSchemes || [])
                    .filter((s) => isLoanTypeEnabled(s.loanType))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.loanType} · {s.interestRate}%)
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1">Loan Engine</label>
                <select
                  value={calcForm.loanType}
                  onChange={(e) => handleCalcTypeChange(e.target.value)}
                  className="w-full px-3 py-2 text-[14px] border border-slate-200 rounded-lg bg-slate-50 font-semibold text-slate-900"
                >
                  {enabledLoanTypes.map((lt) => (
                    <option key={lt} value={lt}>{lt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1">Interest Method</label>
                <select
                  value={calcForm.interestMode}
                  onChange={(e) => setCalcForm((p) => ({ ...p, interestMode: e.target.value }))}
                  className="w-full px-3 py-2 text-[14px] border border-slate-200 rounded-lg bg-slate-50 text-slate-900"
                >
                  {calcForm.loanType === LOAN_TYPES.DAILY && (
                    <>
                      <option value={INTEREST_MODES.PRE_DEDUCTED}>Pre-deducted (Thandal)</option>
                      <option value={INTEREST_MODES.FLAT}>Flat Interest</option>
                    </>
                  )}
                  {(calcForm.loanType === LOAN_TYPES.WEEKLY || calcForm.loanType === LOAN_TYPES.BIWEEKLY) && (
                    <>
                      <option value={INTEREST_MODES.FLAT}>Flat Interest</option>
                      <option value={INTEREST_MODES.PRE_DEDUCTED}>Pre-deducted</option>
                    </>
                  )}
                  {calcForm.loanType === LOAN_TYPES.MONTHLY_EMI && (
                    <>
                      <option value={INTEREST_MODES.REDUCING}>Reducing Balance</option>
                      <option value={INTEREST_MODES.FLAT}>Flat Rate</option>
                    </>
                  )}
                  {calcForm.loanType === LOAN_TYPES.MONTHLY_INT && (
                    <option value={INTEREST_MODES.INTEREST_ONLY}>Interest Only (Open Principal)</option>
                  )}
                </select>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[13px] font-semibold text-slate-700 mb-1">
                <span>Principal Amount (₹)</span>
                <span className="font-mono-num text-[#2563EB]">{formatINR(calcForm.principal)}</span>
              </div>
              <input
                type="range"
                min={5000}
                max={500000}
                step={2500}
                value={calcForm.principal}
                onChange={(e) => setCalcForm((p) => ({ ...p, principal: Number(e.target.value) }))}
                className="w-full accent-[#2563EB] mb-1.5"
              />
              <input
                type="number"
                min={500}
                value={calcForm.principal}
                onChange={(e) => setCalcForm((p) => ({ ...p, principal: Number(e.target.value) || 0 }))}
                className="w-full px-3 py-2 text-[14px] border border-slate-200 rounded-lg font-mono-num font-bold"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[12.5px] font-semibold text-slate-700 mb-1">
                  {calcForm.loanType === LOAN_TYPES.MONTHLY_EMI || calcForm.loanType === LOAN_TYPES.MONTHLY_INT
                    ? 'Rate (%/mo)'
                    : 'Rate (%)'}
                </label>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  value={calcForm.interestRate}
                  onChange={(e) => setCalcForm((p) => ({ ...p, interestRate: Number(e.target.value) || 0 }))}
                  className="w-full px-2.5 py-2 text-[13.5px] border border-slate-200 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold text-slate-700 mb-1">Tenure</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={calcForm.tenure}
                  onChange={(e) => setCalcForm((p) => ({ ...p, tenure: Math.max(1, Number(e.target.value) || 1) }))}
                  className="w-full px-2.5 py-2 text-[13.5px] border border-slate-200 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold text-slate-700 mb-1">Doc Fee (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={calcForm.docCharges}
                  onChange={(e) => setCalcForm((p) => ({ ...p, docCharges: Number(e.target.value) || 0 }))}
                  className="w-full px-2.5 py-2 text-[13.5px] border border-slate-200 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold text-slate-700 mb-1">Rounding</label>
                <select
                  value={calcForm.rounding}
                  onChange={(e) => setCalcForm((p) => ({ ...p, rounding: Number(e.target.value) }))}
                  className="w-full px-2 py-2 text-[13.5px] border border-slate-200 rounded-lg bg-slate-50 font-mono-num"
                >
                  <option value={1}>₹1</option>
                  <option value={5}>₹5</option>
                  <option value={10}>₹10</option>
                </select>
              </div>
            </div>
          </div>

          {/* Results + Schedule Preview */}
          <div className="xl:col-span-7 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-num">
              <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3">
                <div className="text-xs font-sans font-semibold text-slate-600">Installment / EMI</div>
                <div className="text-xl font-bold text-[#2563EB] mt-1">{formatINR(calcPlan.installmentAmount)}</div>
              </div>
              <div className="bg-purple-50/70 border border-purple-200 rounded-xl p-3">
                <div className="text-xs font-sans font-semibold text-slate-600">Total Interest</div>
                <div className="text-xl font-bold text-purple-700 mt-1">{formatINR(calcPlan.totalInterest)}</div>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
                <div className="text-xs font-sans font-semibold text-slate-600">Net Disbursed</div>
                <div className="text-xl font-bold text-emerald-700 mt-1">{formatINR(calcPlan.disbursedAmount)}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="text-xs font-sans font-semibold text-slate-600">Total Repayable</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{formatINR(calcPlan.totalPayable)}</div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Estimated Schedule Preview ({calcPlan.schedule.length} installments)
                </span>
                <button
                  type="button"
                  onClick={() => setShowFullCalcSchedule((s) => !s)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  <span>{showFullCalcSchedule ? 'Show First 5' : 'View Full Schedule'}</span>
                  {showFullCalcSchedule ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="max-h-52 overflow-y-auto">
                <table className="w-full font-mono-num">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-sans">
                      <th className="text-left px-3 py-2">#</th>
                      <th className="text-left px-3 py-2">Due Date</th>
                      <th className="text-right px-3 py-2">Principal</th>
                      <th className="text-right px-3 py-2">Interest</th>
                      <th className="text-right px-3 py-2">Installment Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(showFullCalcSchedule ? calcPlan.schedule : calcPlan.schedule.slice(0, 5)).map((row) => (
                      <tr key={row.installmentNo} className="hover:bg-slate-50/60">
                        <td className="px-3 py-2">{row.installmentNo}</td>
                        <td className="px-3 py-2">{formatDateDisplay(row.dueDate)}</td>
                        <td className="px-3 py-2 text-right">{formatINR(row.principalDue)}</td>
                        <td className="px-3 py-2 text-right text-purple-700">{formatINR(row.interestDue)}</td>
                        <td className="px-3 py-2 text-right font-bold text-slate-900">{formatINR(row.dueAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 glass-panel rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">{t('collectionVelocity')}</h2>
              <p className="text-xs text-slate-500">Cash vs Bank/UPI recovery over last 7 days</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={velocityData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colCash" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value) => formatINR(value)}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    fontSize: '13px',
                  }}
                />
                <Area type="monotone" dataKey="Total" stroke="#2563EB" strokeWidth={2} fill="url(#colTotal)" />
                <Area type="monotone" dataKey="Cash" stroke="#10B981" strokeWidth={2} fill="url(#colCash)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">{t('linePerformance')}</h2>
              <p className="text-xs text-slate-500">Collected vs Active Outstanding by route</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={linePerformanceData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value) => formatINR(value)}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    fontSize: '13px',
                  }}
                />
                <Bar dataKey="Collected" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Outstanding" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 glass-panel rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/70 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">{t('recentCollections')}</h2>
            <button
              type="button"
              onClick={() => onNavigate('collections', { loanType: activeTab, branchId: branchFilter })}
              className="text-[13.5px] font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View all</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-600">
                  <th className="text-left px-4 py-2.5">Receipt</th>
                  <th className="text-left px-4 py-2.5">Customer</th>
                  <th className="text-left px-4 py-2.5">Date</th>
                  <th className="text-left px-4 py-2.5">Mode</th>
                  <th className="text-right px-4 py-2.5">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentCollections.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No collections recorded for this filter.
                    </td>
                  </tr>
                ) : (
                  recentCollections.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono-num font-semibold text-[#2563EB]">{c.id}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{c.customerName}</td>
                      <td className="px-4 py-2.5 text-slate-500">{formatDateDisplay(c.date)}</td>
                      <td className="px-4 py-2.5 text-slate-600">{c.paymentMode}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num font-bold text-emerald-700">
                        {formatINR(Number(c.paidAmount) + Number(c.penaltyAmount || 0))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">{t('overdueAlerts')}</h2>
            <button
              type="button"
              onClick={() => onNavigate('pending-list', { loanType: activeTab, pendingTab: 'Overdue', branchId: branchFilter })}
              className="text-[13.5px] font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{t('pendingList')}</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {overdueAlerts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Zero overdue accounts in this view.
              </div>
            ) : (
              overdueAlerts.map(({ loan, customer, overdueAmount, maxOverdueDays }) => (
                <div key={loan.id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-slate-900 truncate">
                      {customer?.name || loan.customerId}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {loan.id} · {loan.loanType} ·{' '}
                      <span className="text-rose-600 font-semibold">{maxOverdueDays}d overdue</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-[14px] font-bold font-mono-num text-rose-600">
                      {formatINR(overdueAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onQuickCollect(loan.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
                    >
                      Collect
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
