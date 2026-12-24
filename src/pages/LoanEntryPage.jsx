import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  Edit2,
  Wallet,
  BookOpen,
  Printer,
  Trash2,
  CheckSquare,
  FileText,
  Calculator,
  MapPin,
  UserPlus,
  UserCheck,
  Upload,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Search,
  CalendarClock,
  PenTool,
  IdCard,
  Eraser,
  ShieldAlert,
  RefreshCw,
  ArrowRightLeft,
  QrCode,
  Scale,
  Ban,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { ActionMenu, ActiveFilterBanner, EmptyState, Modal, PageHeader, StatusIndicator } from '../components/CommonUI.jsx';
import { TableToolbar } from '../components/TableToolbar.jsx';
import { LoanApplicationPrintModal } from '../components/LoanApplicationPrintModal.jsx';
import { PromissoryNoticeModal } from '../components/PromissoryNoticeModal.jsx';
import { MiniPassbookModal } from '../components/MiniPassbookModal.jsx';
import { CollectPaymentModal } from '../components/CollectPaymentModal.jsx';
import { ReceiptPrintModal } from '../components/ReceiptPrintModal.jsx';
import {
  buildDueReminderMessage,
  buildWhatsAppMiniPassbook,
  buildWhatsAppUrl,
  exportToCSV,
  formatDateDisplay,
  formatINR,
  getTodayISO,
  parseCSVText,
  readFileAsOptimizedDataUrl,
  validateAadhaar,
  validateMobile,
} from '../utils/formatters.js';
import {
  calculateInstallmentPenalty,
  calculateOverduePenalty,
  generateLoanPlan,
  getInstallmentDisplayStatus,
  getLoanMetrics,
  INTEREST_MODES,
  LOAN_TYPES,
  normalizeLoanTypeFilter,
  normalizePenaltyRule,
} from '../utils/loanCalculator.js';
import { getNameSuggestions, NAME_SCRIPT_MAPS, transliterateName } from '../utils/nameTransliteration.js';

function SignatureCanvasPad({ value, onChange }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);

  const getCoords = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e) => {
    drawingRef.current = true;
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0F172A';
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (canvasRef.current) {
      onChange(canvasRef.current.toDataURL('image/png'));
    }
  };

  const clearPad = () => {
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
    onChange('');
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-600 flex items-center gap-1">
          <PenTool className="w-3.5 h-3.5 text-[#2563EB]" />
          Digital Signature Pad
        </span>
        <button
          type="button"
          onClick={clearPad}
          className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline cursor-pointer"
        >
          <Eraser className="w-3 h-3" />
          Clear
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={340}
        height={90}
        onMouseDown={startDraw}
        onMouseMove={draw}
        onMouseUp={endDraw}
        onMouseLeave={endDraw}
        onTouchStart={startDraw}
        onTouchMove={draw}
        onTouchEnd={endDraw}
        className="w-full h-24 bg-white border border-slate-300 rounded-lg cursor-crosshair touch-none"
      />
      {value && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="text-[11px] text-emerald-700 font-medium">Signature captured ✓</div>
          <img
            src={value}
            alt="Saved signature"
            className="h-8 max-w-[140px] object-contain bg-white border border-slate-200 rounded px-1"
          />
        </div>
      )}
    </div>
  );
}

export function LoanEntryPage({ onQuickCollect, onOpenPassbookQR }) {
  const {
    state,
    authUser,
    enabledLoanTypes,
    isLoanTypeEnabled,
    isDateLocked,
    createLoan,
    updateLoan,
    renewTopUpLoan,
    addLoansBulk,
    addLoanPTP,
    deleteLoan,
    recordPreClosure,
    submitSettlementRequest,
    transferBranch,
    recordCollection,
    voidReceipt,
    navFilter,
    clearNavFilter,
    showToast,
    t,
  } = useApp();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [lineFilter, setLineFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    if (navFilter?.nonce > 0) {
      setTypeFilter(normalizeLoanTypeFilter(navFilter.loanType) || 'ALL');
      setStatusFilter(navFilter.status || 'ALL');
      setBranchFilter(navFilter.branchId || 'ALL');
      setLineFilter('ALL');
    }
  }, [navFilter]);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingLoanId, setEditingLoanId] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState([]);
  const csvRef = useRef(null);

  const [fullViewLoanId, setFullViewLoanId] = useState(null);
  const [fullViewTab, setFullViewTab] = useState('customer'); // customer | loan | nominee | payments | ptp
  const [ptpForm, setPtpForm] = useState({ date: getTodayISO(), note: '', nextReminderDate: getTodayISO() });

  const [quickCollectLoanId, setQuickCollectLoanId] = useState(null);
  const [quickCollectInstallmentNo, setQuickCollectInstallmentNo] = useState(null);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [miniPassbookLoanId, setMiniPassbookLoanId] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidPin, setVoidPin] = useState('');

  const [printAppLoan, setPrintAppLoan] = useState(null);
  const [preCloseLoan, setPreCloseLoan] = useState(null);
  const [partPayAmount, setPartPayAmount] = useState('');
  const [partPayMode, setPartPayMode] = useState('Cash');
  const [custLookupQuery, setCustLookupQuery] = useState('');
  const [blacklistOverrideAck, setBlacklistOverrideAck] = useState(false);
  const [noticeModal, setNoticeModal] = useState(null); // { loan, mode }

  const defaultLoanType = enabledLoanTypes[0] || LOAN_TYPES.DAILY;
  const [renewLoan, setRenewLoan] = useState(null);
  const [renewForm, setRenewForm] = useState({
    loanType: defaultLoanType,
    principal: 30000,
    interestRate: 12,
    tenure: 12,
    interestMode: INTEREST_MODES.FLAT,
    docCharges: 250,
    startDate: getTodayISO(),
    disbursementMode: 'Cash',
    adjustOutstanding: true,
  });

  const [transferLoanModal, setTransferLoanModal] = useState(null);
  const [transferLoanForm, setTransferLoanForm] = useState({
    targetBranchId: state.branches[0]?.id || '',
    targetLineId: state.lines[0]?.id || '',
    reason: '',
  });

  const [preCloseForm, setPreCloseForm] = useState({
    settlementType: 'Foreclosure', // Foreclosure | Part-Payment
    principalBalance: 0,
    accruedInterest: 0,
    penaltyDue: 0,
    rebateAmount: 0,
    penaltyWaiver: 0,
    principalReduction: 0,
    settlementAmount: 0,
    paymentMode: 'Cash',
    cashAmount: 0,
    bankAmount: 0,
    remarks: 'Pre-closure settlement',
  });

  const emptyNewCustomer = {
    name: '',
    mobile: '',
    aadhaar: '',
    pan: '',
    address: '',
    branchId: state.branches[0]?.id || '',
    lineId: state.lines[0]?.id || '',
    lat: '',
    lng: '',
    photo: '',
    idProof: '',
    signature: '',
    guarantorName: '',
    guarantorMobile: '',
    guarantorRelation: 'Spouse',
  };

  const emptyNominee = {
    name: '',
    relation: 'Spouse',
    mobile: '',
    aadhaar: '',
    address: '',
  };

  const getDefaultsForType = (newType) => {
    if (newType === LOAN_TYPES.DAILY) {
      return {
        loanType: newType,
        interestMode: INTEREST_MODES.PRE_DEDUCTED,
        tenure: 100,
        interestRate: 10,
        penaltyType: 'none',
        penaltyValue: 0,
        penaltyBasis: 'cycle',
        penaltyGraceDays: 0,
      };
    }
    if (newType === LOAN_TYPES.WEEKLY) {
      return {
        loanType: newType,
        interestMode: INTEREST_MODES.FLAT,
        tenure: 12,
        interestRate: 12,
        penaltyType: 'percent',
        penaltyValue: 2,
        penaltyBasis: 'cycle',
        penaltyGraceDays: 0,
      };
    }
    if (newType === LOAN_TYPES.BIWEEKLY) {
      return {
        loanType: newType,
        interestMode: INTEREST_MODES.FLAT,
        tenure: 10,
        interestRate: 15,
        penaltyType: 'percent',
        penaltyValue: 2,
        penaltyBasis: 'cycle',
        penaltyGraceDays: 0,
      };
    }
    if (newType === LOAN_TYPES.MONTHLY_EMI) {
      return {
        loanType: newType,
        interestMode: INTEREST_MODES.REDUCING,
        tenure: 12,
        interestRate: 2,
        penaltyType: 'percent',
        penaltyValue: 2,
        penaltyBasis: 'cycle',
        penaltyGraceDays: 0,
      };
    }
    return {
      loanType: LOAN_TYPES.MONTHLY_INT,
      interestMode: INTEREST_MODES.INTEREST_ONLY,
      tenure: 12,
      interestRate: 2.5,
      penaltyType: 'percent',
      penaltyValue: 2,
      penaltyBasis: 'cycle',
      penaltyGraceDays: 5,
    };
  };

  const firstTypeDefaults = getDefaultsForType(defaultLoanType);

  const initialForm = {
    customerMode: 'existing',
    customerId: state.customers[0]?.id || '',
    newCustomer: emptyNewCustomer,
    kycSnapshot: { photo: '', idProof: '', signature: '' },
    nominee: emptyNominee,
    schemeId: '',
    schemeName: '',
    loanType: firstTypeDefaults.loanType,
    principal: 25000,
    interestInputType: 'percent',
    interestRate: firstTypeDefaults.interestRate,
    interestAmountDirect: 2500,
    tenure: firstTypeDefaults.tenure,
    interestMode: firstTypeDefaults.interestMode,
    docCharges: 250,
    rounding: 1,
    dayBasis: '30-day',
    referredBy: '',
    referralCommission: 0,
    startDate: getTodayISO(),
    collectionWeekday: 1,
    disbursementMode: 'Cash',
    disbCashAmount: 0,
    disbBankAmount: 0,
    penaltyType: firstTypeDefaults.penaltyType,
    penaltyValue: firstTypeDefaults.penaltyValue,
    penaltyBasis: firstTypeDefaults.penaltyBasis,
    penaltyGraceDays: firstTypeDefaults.penaltyGraceDays,
  };

  const [form, setForm] = useState(initialForm);
  const [newCustomerNameLanguage, setNewCustomerNameLanguage] = useState('ta');
  const [newCustomerNameDraft, setNewCustomerNameDraft] = useState('');
  const [newCustomerNameSuggestions, setNewCustomerNameSuggestions] = useState([]);
  const [newCustomerAddressLanguage, setNewCustomerAddressLanguage] = useState('ta');
  const [newCustomerAddressDraft, setNewCustomerAddressDraft] = useState('');
  const [nomineeNameLanguage, setNomineeNameLanguage] = useState('ta');
  const [nomineeNameDraft, setNomineeNameDraft] = useState('');
  const [nomineeNameSuggestions, setNomineeNameSuggestions] = useState([]);
  const [nomineeAddressLanguage, setNomineeAddressLanguage] = useState('ta');
  const [nomineeAddressDraft, setNomineeAddressDraft] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (typeFilter !== 'ALL' && !isLoanTypeEnabled(typeFilter)) {
      setTypeFilter('ALL');
    }
  }, [typeFilter, isLoanTypeEnabled]);

  useEffect(() => {
    if (!createOpen && !isLoanTypeEnabled(form.loanType) && enabledLoanTypes.length > 0) {
      const next = getDefaultsForType(enabledLoanTypes[0]);
      setForm((prev) => ({ ...prev, ...next }));
    }
  }, [createOpen, form.loanType, enabledLoanTypes, isLoanTypeEnabled]);

  const existingCustMatches = useMemo(() => {
    const q = custLookupQuery.trim().toLowerCase();
    if (!q) return state.customers;
    return (state.customers || []).filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.mobile.includes(q)
    );
  }, [state.customers, custLookupQuery]);

  const selectedExistingCustomer = useMemo(
    () => state.customers.find((c) => c.id === form.customerId),
    [state.customers, form.customerId]
  );

  const handleLoanTypeChange = (newType) => {
    const defaults = getDefaultsForType(newType);
    setForm((prev) => ({
      ...prev,
      ...defaults,
    }));
  };

  const currentPenaltyRule = useMemo(
    () =>
      normalizePenaltyRule(form.loanType, {
        type: form.penaltyType,
        value: Number(form.penaltyValue) || 0,
        basis: form.penaltyBasis || 'cycle',
        graceDays: Number(form.penaltyGraceDays) || 0,
      }),
    [form.loanType, form.penaltyType, form.penaltyValue, form.penaltyBasis, form.penaltyGraceDays]
  );

  const livePlan = useMemo(() => {
    return generateLoanPlan({
      ...form,
      penaltyRule: currentPenaltyRule,
    });
  }, [form, currentPenaltyRule]);

  const captureNewCustGPS = () => {
    if (!navigator.geolocation) {
      setForm((p) => ({
        ...p,
        newCustomer: { ...p.newCustomer, lat: '13.082700', lng: '80.270700' },
      }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((p) => ({
          ...p,
          newCustomer: {
            ...p.newCustomer,
            lat: pos.coords.latitude.toFixed(6),
            lng: pos.coords.longitude.toFixed(6),
          },
        }));
        showToast('GPS captured');
      },
      () => {
        setForm((p) => ({
          ...p,
          newCustomer: { ...p.newCustomer, lat: '13.082700', lng: '80.270700' },
        }));
        showToast('Default coordinates filled');
      }
    );
  };

  const handleKycUpload = (targetMode, field) => async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsOptimizedDataUrl(file, { maxDim: 960, quality: 0.72 });
      if (targetMode === 'new') {
        setForm((p) => ({ ...p, newCustomer: { ...p.newCustomer, [field]: dataUrl } }));
      } else {
        setForm((p) => ({ ...p, kycSnapshot: { ...p.kycSnapshot, [field]: dataUrl } }));
      }
    } catch {
      showToast('Unable to read selected image file', 'error');
    }
  };

  const openEditLoan = (loan) => {
    if (!loan) return;
    if (authUser?.role !== 'SuperAdmin' && authUser?.permissions?.LoanEntry?.edit === false) {
      showToast('Permission denied: Your role does not allow editing loan entries', 'error');
      return;
    }
    if (authUser?.role !== 'SuperAdmin' && isDateLocked(loan.disbursementDate)) {
      showToast(`Audit period locked through ${state.settings?.auditLock?.lockedThroughDate}`, 'error');
      return;
    }
    const cust = (state.customers || []).find((c) => c.id === loan.customerId);
    const normRule = normalizePenaltyRule(loan.loanType, loan.penaltyRule);
    const disbEntry = (state.accountEntries || []).find(
      (a) => a.refId === loan.id && a.type === 'Disbursement'
    );
    setEditingLoanId(loan.id);
    setNomineeNameLanguage(
      Object.entries(NAME_SCRIPT_MAPS).find(([, script]) => script.range.test(loan.nominee?.name || ''))?.[0] || 'en'
    );
    setNomineeNameDraft('');
    setNomineeNameSuggestions([]);
    setNomineeAddressLanguage(
      Object.entries(NAME_SCRIPT_MAPS).find(([, script]) => script.range.test(loan.nominee?.address || ''))?.[0] || 'en'
    );
    setNomineeAddressDraft('');
    setCustLookupQuery('');
    setBlacklistOverrideAck(true);
    setFormError('');
    setForm({
      ...initialForm,
      customerMode: 'existing',
      customerId: loan.customerId,
      editedCustomer: {
        name: cust?.name || '',
        mobile: cust?.mobile || '',
        aadhaar: cust?.aadhaar || '',
        address: cust?.address || '',
        branchId: loan.branchId || cust?.branchId || state.branches[0]?.id || '',
        lineId: loan.lineId || cust?.lineId || state.lines[0]?.id || '',
        lat: cust?.lat || '',
        lng: cust?.lng || '',
      },
      kycSnapshot: {
        photo: loan.kycSnapshot?.photo || cust?.photo || '',
        idProof: loan.kycSnapshot?.idProof || cust?.idProof || '',
        signature: loan.kycSnapshot?.signature || cust?.signature || '',
      },
      nominee: {
        name: loan.nominee?.name || '',
        relation: loan.nominee?.relation || 'Spouse',
        mobile: loan.nominee?.mobile || '',
        aadhaar: loan.nominee?.aadhaar || '',
        address: loan.nominee?.address || '',
      },
      schemeId: loan.schemeId || '',
      schemeName: loan.schemeName || '',
      loanType: loan.loanType,
      principal: Number(loan.principal || 0),
      interestInputType: loan.interestInputType || 'percent',
      interestRate: Number(loan.interestRate || 0),
      interestAmountDirect: Number(loan.interestAmountDirect || loan.totalInterest || 0),
      tenure: Number(loan.tenure || 1),
      interestMode: loan.interestMode,
      docCharges: Number(loan.docCharges || 0),
      rounding: Number(loan.rounding || 1),
      dayBasis: loan.dayBasis || '30-day',
      referredBy: loan.referredBy || '',
      referralCommission: 0,
      startDate: loan.disbursementDate || getTodayISO(),
      collectionWeekday: loan.collectionWeekday ?? 1,
      disbursementMode: loan.disbursementMode || 'Cash',
      disbCashAmount: disbEntry ? Number(disbEntry.cashAmount || 0) : 0,
      disbBankAmount: disbEntry ? Number(disbEntry.bankAmount || 0) : 0,
      penaltyType: normRule.type,
      penaltyValue: normRule.value,
      penaltyBasis: normRule.basis,
      penaltyGraceDays: normRule.graceDays,
    });
    setCreateOpen(true);
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    setFormError('');

    if (editingLoanId) {
      if (form.editedCustomer) {
        if (!String(form.editedCustomer.name || '').trim()) {
          setFormError('Customer full name is required');
          return;
        }
        if (!validateMobile(form.editedCustomer.mobile)) {
          setFormError('Enter valid 10-digit customer mobile number');
          return;
        }
        if (form.editedCustomer.aadhaar && !validateAadhaar(form.editedCustomer.aadhaar)) {
          setFormError('Customer Aadhaar must be 12 digits');
          return;
        }
      }
      if (form.disbursementMode === 'Split') {
        const sum = Number(form.disbCashAmount || 0) + Number(form.disbBankAmount || 0);
        if (Math.round(sum) !== Math.round(livePlan.disbursedAmount)) {
          setFormError(
            `Split amounts (${formatINR(sum)}) must equal Net Disbursed Amount (${formatINR(livePlan.disbursedAmount)})`
          );
          return;
        }
      }
      const updated = updateLoan(editingLoanId, {
        ...form,
        branchId: form.editedCustomer?.branchId || selectedExistingCustomer?.branchId,
        lineId: form.editedCustomer?.lineId || selectedExistingCustomer?.lineId,
        penaltyRule: currentPenaltyRule,
      });
      if (!updated) return;
      setCreateOpen(false);
      setEditingLoanId(null);
      return;
    }

    if (form.customerMode === 'new') {
      if (!form.newCustomer.name.trim()) {
        setFormError('New customer full name is required');
        return;
      }
      if (!validateMobile(form.newCustomer.mobile)) {
        setFormError('Enter valid 10-digit mobile number for new customer');
        return;
      }
      if (!validateAadhaar(form.newCustomer.aadhaar)) {
        setFormError('New customer Aadhaar must be 12 digits');
        return;
      }
    } else if (!form.customerId) {
      setFormError('Please select an existing customer');
      return;
    }

    if (form.disbursementMode === 'Split') {
      const sum = Number(form.disbCashAmount || 0) + Number(form.disbBankAmount || 0);
      if (Math.round(sum) !== Math.round(livePlan.disbursedAmount)) {
        setFormError(
          `Split amounts (${formatINR(sum)}) must equal Net Disbursed Amount (${formatINR(livePlan.disbursedAmount)})`
        );
        return;
      }
    }

    if (form.customerMode === 'existing' && selectedExistingCustomer?.isBlacklisted && !blacklistOverrideAck) {
      setFormError('Customer is flagged Blacklisted. Acknowledge the blacklist warning below to proceed.');
      return;
    }

    const branchId =
      form.customerMode === 'new' ? form.newCustomer.branchId : selectedExistingCustomer?.branchId;
    const lineId =
      form.customerMode === 'new' ? form.newCustomer.lineId : selectedExistingCustomer?.lineId;

    const created = createLoan({
      ...form,
      branchId,
      lineId,
      penaltyRule: currentPenaltyRule,
    });
    if (!created) return;
    setCreateOpen(false);
    if (!created.queued) {
      setPrintAppLoan(created);
    }
  };

  const filteredLoans = useMemo(() => {
    const custMap = new Map((state.customers || []).map((c) => [c.id, c]));
    return (state.loans || []).filter((l) => {
      if (typeFilter !== 'ALL' && l.loanType !== typeFilter) return false;
      if (branchFilter !== 'ALL' && l.branchId !== branchFilter) return false;
      if (lineFilter !== 'ALL' && l.lineId !== lineFilter) return false;
      if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
      if (fromDate && l.disbursementDate < fromDate) return false;
      if (toDate && l.disbursementDate > toDate) return false;
      const q = search.toLowerCase();
      const cust = custMap.get(l.customerId);
      return (
        l.id.toLowerCase().includes(q) ||
        (cust?.name || '').toLowerCase().includes(q) ||
        (cust?.mobile || '').includes(q) ||
        l.customerId.toLowerCase().includes(q)
      );
    });
  }, [state.loans, state.customers, search, typeFilter, branchFilter, lineFilter, statusFilter, fromDate, toDate]);

  const handleExportLoans = () => {
    exportToCSV(
      `vasool360-loans-${getTodayISO()}.csv`,
      ['Loan No', 'Customer ID', 'Customer Name', 'Loan Type', 'Loan Date', 'Loan Amount', 'Principal', 'Interest', 'Penalty', 'Dues Paid/Total', 'Outstanding', 'Status'],
      filteredLoans.map((l) => {
        const cust = state.customers.find((c) => c.id === l.customerId);
        const m = getLoanMetrics(l);
        const paidInst = (l.schedule || []).filter((s) => s.status === 'Paid').length;
        return [
          l.id,
          l.customerId,
          cust?.name || '',
          l.loanType,
          l.disbursementDate,
          l.totalPayable,
          l.principal,
          l.totalInterest,
          m.totalPenaltyPaid,
          `${paidInst}/${(l.schedule || []).length}`,
          m.totalOutstanding,
          l.status,
        ];
      })
    );
    showToast('Loans exported to CSV');
  };

  const handleCSVSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = parseCSVText(reader.result);
          setImportPreview(
            parsed
              .map((r) => ({
                customerId: r.customerid || state.customers[0]?.id || 'CUS-0001',
                loanType: r.loantype || defaultLoanType,
                principal: Number(r.principal || 0),
                interestRate: Number(r.interestrate || 10),
                tenure: Number(r.tenure || 100),
                interestMode: r.interestmode || INTEREST_MODES.PRE_DEDUCTED,
                docCharges: Number(r.doccharges || 0),
                startDate: r.startdate || getTodayISO(),
                disbursementMode: r.disbursementmode || 'Cash',
                nomineeName: r.nomineename || '',
                nomineeRelation: r.nomineerelation || 'Spouse',
              }))
              .filter((x) => x.principal > 0)
          );
        } catch {
          showToast('Unable to parse loan CSV file', 'error');
        }
      };
      reader.onerror = () => showToast('Unable to read CSV file', 'error');
      reader.readAsText(file);
    } catch {
      showToast('CSV import error', 'error');
    }
  };

  const openPreClose = (loan) => {
    const todayIso = getTodayISO();
    const m = getLoanMetrics(loan, todayIso);
    const firstOverdue = (loan.schedule || []).find(
      (s) => Number(s.dueAmount || 0) > Number(s.paidAmount || 0) && s.dueDate < todayIso
    );
    const estPenalty =
      loan.loanType === LOAN_TYPES.DAILY || m.overdueAmount <= 0
        ? 0
        : calculateOverduePenalty(
            m.overdueAmount,
            firstOverdue?.dueDate || todayIso,
            todayIso,
            loan.penaltyRule,
            loan.loanType
          );
    const net = Math.max(0, m.preClosureAmount + estPenalty);
    setPreCloseLoan(loan);
    setPreCloseForm({
      settlementType: 'Foreclosure',
      principalBalance: m.outstandingPrincipal,
      accruedInterest: Math.max(0, m.preClosureAmount - m.outstandingPrincipal),
      penaltyDue: estPenalty,
      rebateAmount: 0,
      penaltyWaiver: 0,
      principalReduction: Math.min(5000, m.outstandingPrincipal),
      settlementAmount: net,
      paymentMode: 'Cash',
      cashAmount: net,
      bankAmount: 0,
      remarks: 'Foreclosure full settlement',
    });
  };

  const recalcSettlement = (next) => {
    const base =
      next.settlementType === 'Foreclosure'
        ? Number(next.principalBalance || 0) + Number(next.accruedInterest || 0) + Number(next.penaltyDue || 0)
        : Number(next.principalReduction || 0) + Number(next.penaltyDue || 0);
    const net = Math.max(0, base - Number(next.rebateAmount || 0) - Number(next.penaltyWaiver || 0));
    setPreCloseForm({ ...next, settlementAmount: net });
  };

  const handlePreCloseSubmit = async (e) => {
    e.preventDefault();
    if (!preCloseLoan) return;
    if (preCloseForm.settlementType === 'Foreclosure') {
      recordPreClosure({
        loanId: preCloseLoan.id,
        settlementAmount: preCloseForm.settlementAmount,
        rebateAmount: preCloseForm.rebateAmount,
        penaltyWaiver: preCloseForm.penaltyWaiver,
        paymentMode: preCloseForm.paymentMode,
        remarks: preCloseForm.remarks,
      });
    } else {
      await recordCollection({
        loanId: preCloseLoan.id,
        dueAmount: preCloseForm.settlementAmount,
        paidAmount: 0,
        penaltyAmount: Math.max(0, Number(preCloseForm.penaltyDue || 0) - Number(preCloseForm.penaltyWaiver || 0)),
        principalReduction: Number(preCloseForm.principalReduction || 0),
        paymentMode: preCloseForm.paymentMode,
        remarks: preCloseForm.remarks || 'Part-payment settlement',
      });
    }
    setPreCloseLoan(null);
  };

  const handleSubmitSettlementForApproval = () => {
    if (!preCloseLoan) return;
    submitSettlementRequest({
      loanId: preCloseLoan.id,
      customerId: preCloseLoan.customerId,
      branchId: preCloseLoan.branchId,
      settlementType: preCloseForm.settlementType,
      principalBalance: preCloseForm.principalBalance,
      accruedInterest: preCloseForm.accruedInterest,
      penaltyDue: preCloseForm.penaltyDue,
      rebateAmount: preCloseForm.rebateAmount,
      penaltyWaiver: preCloseForm.penaltyWaiver,
      principalReduction:
        preCloseForm.settlementType === 'Part-Payment'
          ? Number(preCloseForm.principalReduction || 0)
          : preCloseForm.principalBalance,
      netPayable: Number(preCloseForm.settlementAmount || 0),
      paymentMode: preCloseForm.paymentMode,
      remarks: preCloseForm.remarks,
    });
    setPreCloseLoan(null);
  };

  const openRenewModal = (loan) => {
    const nextType = isLoanTypeEnabled(loan.loanType) ? loan.loanType : defaultLoanType;
    const defs = getDefaultsForType(nextType);
    setRenewLoan(loan);
    setRenewForm({
      loanType: nextType,
      principal: Math.max(loan.principal, 25000),
      interestRate: nextType === loan.loanType ? loan.interestRate : defs.interestRate,
      tenure: nextType === loan.loanType ? loan.tenure : defs.tenure,
      interestMode: nextType === loan.loanType ? loan.interestMode : defs.interestMode,
      docCharges: loan.docCharges || 250,
      startDate: getTodayISO(),
      disbursementMode: 'Cash',
      adjustOutstanding: true,
    });
  };

  const handleRenewSubmit = (e) => {
    e.preventDefault();
    if (!renewLoan) return;
    const newLoan = renewTopUpLoan({
      oldLoanId: renewLoan.id,
      newLoanForm: renewForm,
      adjustOutstanding: renewForm.adjustOutstanding,
    });
    setRenewLoan(null);
    if (newLoan) setPrintAppLoan(newLoan);
  };

  const openTransferLoanModal = (loan) => {
    setTransferLoanModal(loan);
    const otherBranch = state.branches.find((b) => b.id !== loan.branchId) || state.branches[0];
    const brLine = state.lines.find((l) => l.branchId === otherBranch?.id) || state.lines[0];
    setTransferLoanForm({
      targetBranchId: otherBranch?.id || loan.branchId,
      targetLineId: brLine?.id || loan.lineId,
      reason: 'Portfolio branch reassignment',
    });
  };

  const handleTransferLoanSubmit = (e) => {
    e.preventDefault();
    if (!transferLoanModal) return;
    transferBranch({
      entityType: 'Loan',
      id: transferLoanModal.id,
      targetBranchId: transferLoanForm.targetBranchId,
      targetLineId: transferLoanForm.targetLineId,
      reason: transferLoanForm.reason,
    });
    setTransferLoanModal(null);
  };

  const activeFullLoan = fullViewLoanId
    ? state.loans.find((l) => l.id === fullViewLoanId) || null
    : null;
  const activeFullCust = activeFullLoan
    ? state.customers.find((c) => c.id === activeFullLoan.customerId)
    : null;
  const activeFullPayments = activeFullLoan
    ? (state.collections || []).filter((c) => c.loanId === activeFullLoan.id)
    : [];

  const handleMonthlyIntPartPayment = async (e) => {
    e.preventDefault();
    if (!activeFullLoan || Number(partPayAmount) <= 0) return;
    await recordCollection({
      loanId: activeFullLoan.id,
      dueAmount: 0,
      paidAmount: 0,
      penaltyAmount: 0,
      principalReduction: Number(partPayAmount),
      paymentMode: partPayMode,
      remarks: 'Principal part-payment (interest recalculated)',
    });
    setPartPayAmount('');
  };

  const handleAddPTP = (e) => {
    e.preventDefault();
    if (!activeFullLoan || !ptpForm.note.trim()) return;
    addLoanPTP(activeFullLoan.id, ptpForm);
    setPtpForm({ date: getTodayISO(), note: '', nextReminderDate: getTodayISO() });
  };

  const sendWhatsAppDueReminder = (loan, customer) => {
    const m = getLoanMetrics(loan);
    const paidInst = (loan.schedule || []).filter((s) => s.status === 'Paid').length;
    const totalInst = (loan.schedule || []).length;
    const dueAmt =
      m.overdueAmount > 0
        ? m.overdueAmount
        : m.todayDue || m.totalOutstanding || loan.installmentAmount;
    const msg = buildDueReminderMessage({
      lang: state.settings?.language || 'en',
      companyName: state.settings?.company?.name || 'Vasool360',
      customerName: customer?.name,
      loanId: loan.id,
      loanType: loan.loanType,
      dueAmount: dueAmt,
      overdueDays: m.maxOverdueDays,
      paidCount: paidInst,
      totalCount: totalInst,
    });
    window.open(buildWhatsAppUrl(customer?.mobile || '', msg), '_blank', 'noopener,noreferrer');
  };

  const sendWhatsAppMiniPassbook = (loan, customer) => {
    const m = getLoanMetrics(loan);
    const paidInst = (loan.schedule || []).filter((s) => s.status === 'Paid').length;
    const lastReceipt = (state.collections || []).find((c) => c.loanId === loan.id && !c.isVoided) || null;
    const nextPending = (loan.schedule || []).find(
      (s) => Number(s.dueAmount || 0) > Number(s.paidAmount || 0)
    );
    const msg = buildWhatsAppMiniPassbook({
      companyName: state.settings?.company?.name || 'Vasool360',
      customerName: customer?.name,
      customerId: customer?.id,
      loanId: loan.id,
      loanType: loan.loanType,
      totalPaid: m.totalPaid,
      outstanding: m.totalOutstanding,
      paidCount: paidInst,
      totalCount: (loan.schedule || []).length,
      lastReceipt,
      nextDueDate: nextPending?.dueDate || '',
    });
    window.open(buildWhatsAppUrl(customer?.mobile || '', msg), '_blank', 'noopener,noreferrer');
  };

  const applyLoanScheme = (schemeId) => {
    const sch = (state.loanSchemes || []).find((s) => s.id === schemeId);
    if (!sch) {
      setForm((p) => ({ ...p, schemeId: '', schemeName: '' }));
      return;
    }
    const normRule = normalizePenaltyRule(sch.loanType, sch.penaltyRule);
    setForm((p) => ({
      ...p,
      schemeId: sch.id,
      schemeName: sch.name,
      loanType: sch.loanType,
      interestMode: sch.interestMode,
      interestInputType: 'percent',
      interestRate: sch.interestRate,
      tenure: sch.tenure,
      docCharges: sch.docCharges,
      rounding: sch.rounding || 1,
      dayBasis: sch.dayBasis || '30-day',
      penaltyType: normRule.type,
      penaltyValue: normRule.value,
      penaltyBasis: normRule.basis,
      penaltyGraceDays: normRule.graceDays,
    }));
  };

  return (
    <div>
      <PageHeader
        title={t('loanEntry')}
        subtitle="Disburse across 5 engines with Existing/New customer lookup, Photo/ID/Signature KYC, 360° Full View & PTP Follow-up"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search Loan No, Customer ID, Name, or Mobile..."
        primaryActionLabel={t('create')}
        onPrimaryAction={() => {
          setEditingLoanId(null);
          setNewCustomerNameLanguage('ta');
          setNewCustomerNameDraft('');
          setNewCustomerNameSuggestions([]);
          setNewCustomerAddressLanguage('ta');
          setNewCustomerAddressDraft('');
          setNomineeNameLanguage('ta');
          setNomineeNameDraft('');
          setNomineeNameSuggestions([]);
          setNomineeAddressLanguage('ta');
          setNomineeAddressDraft('');
          setForm({ ...initialForm, customerId: state.customers[0]?.id || '' });
          setCustLookupQuery('');
          setBlacklistOverrideAck(false);
          setFormError('');
          setCreateOpen(true);
        }}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[13.5px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#2563EB]" />
              <span>{t('importCsv')}</span>
            </button>
            <button
              type="button"
              onClick={handleExportLoans}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[13.5px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>{t('exportCsv')}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[13.5px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-600" />
              <span>{t('print')}</span>
            </button>
          </div>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">All Branches</option>
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <select
              value={lineFilter}
              onChange={(e) => setLineFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">All Lines</option>
              {state.lines.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">All Loan Types</option>
              {enabledLoanTypes.map((lt) => (
                <option key={lt} value={lt}>{lt}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">All Status</option>
              <option value="Active">Active</option>
              <option value="Closed">Closed</option>
            </select>
          </div>
        }
      />

      <ActiveFilterBanner
        items={[
          typeFilter !== 'ALL' ? typeFilter : null,
          statusFilter !== 'ALL' ? statusFilter : null,
          branchFilter !== 'ALL' ? state.branches.find((b) => b.id === branchFilter)?.name || branchFilter : null,
          lineFilter !== 'ALL' ? state.lines.find((l) => l.id === lineFilter)?.name || lineFilter : null,
        ]}
        onClear={() => {
          setTypeFilter('ALL');
          setStatusFilter('ALL');
          setBranchFilter('ALL');
          setLineFilter('ALL');
          setFromDate('');
          setToDate('');
          clearNavFilter();
        }}
      />

      <TableToolbar
        fromDate={fromDate}
        toDate={toDate}
        onDateChange={(f, tVal) => {
          setFromDate(f);
          setToDate(tVal);
        }}
        onExportCSV={handleExportLoans}
        onImportRows={(rows) => {
          const parsed = rows
            .map((r) => ({
              customerId: r.customerid || state.customers[0]?.id || 'CUS-0001',
              loanType: r.loantype || LOAN_TYPES.DAILY,
              principal: Number(r.principal || 0),
              interestRate: Number(r.interestrate || 10),
              tenure: Number(r.tenure || 100),
              interestMode: r.interestmode || INTEREST_MODES.PRE_DEDUCTED,
              docCharges: Number(r.doccharges || 0),
              startDate: r.startdate || getTodayISO(),
              disbursementMode: r.disbursementmode || 'Cash',
              nomineeName: r.nomineename || '',
              nomineeRelation: r.nomineerelation || 'Spouse',
            }))
            .filter((x) => x.principal > 0);
          if (parsed.length > 0) addLoansBulk(parsed);
        }}
        onDownloadSampleCSV={() =>
          exportToCSV(
            'vasool360-loan-import-template.csv',
            ['customerId', 'loanType', 'principal', 'interestRate', 'tenure', 'interestMode', 'docCharges', 'startDate', 'disbursementMode', 'nomineeName'],
            [['CUS-0001', 'Daily', '20000', '10', '100', 'Pre-deducted', '200', getTodayISO(), 'Cash', 'Lakshmi M']]
          )
        }
        importTitle="Import Loans via CSV"
        importSubtitle="Headers: customerId, loanType, principal, interestRate, tenure, interestMode, startDate"
      />

      <div className="glass-panel rounded-xl overflow-hidden">
        {filteredLoans.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No loans found"
            description="Create a new loan to auto-generate the repayment schedule and disbursement entry."
            actionLabel="Create Loan"
            onAction={() => {
              setEditingLoanId(null);
              setNewCustomerNameLanguage('ta');
              setNewCustomerNameDraft('');
              setNewCustomerNameSuggestions([]);
              setNewCustomerAddressLanguage('ta');
              setNewCustomerAddressDraft('');
              setNomineeNameLanguage('ta');
              setNomineeNameDraft('');
              setNomineeNameSuggestions([]);
              setNomineeAddressLanguage('ta');
              setNomineeAddressDraft('');
              setForm({ ...initialForm, customerId: state.customers[0]?.id || '' });
              setCustLookupQuery('');
              setBlacklistOverrideAck(false);
              setFormError('');
              setCreateOpen(true);
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 whitespace-nowrap">
                  <th className="text-left px-3.5 py-3">Loan No</th>
                  <th className="text-left px-3.5 py-3">Customer</th>
                  <th className="text-left px-3.5 py-3">Loan Type</th>
                  <th className="text-left px-3.5 py-3">Loan Date</th>
                  <th className="text-right px-3.5 py-3">Loan Amount</th>
                  <th className="text-right px-3.5 py-3">Principal</th>
                  <th className="text-right px-3.5 py-3">Int</th>
                  <th className="text-right px-3.5 py-3">Penalty</th>
                  <th className="text-center px-3.5 py-3">Total Dues</th>
                  <th className="text-right px-3.5 py-3">Outstanding</th>
                  <th className="text-left px-3.5 py-3">Status</th>
                  <th className="text-right px-3.5 py-3 no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLoans.map((l) => {
                  const cust = state.customers.find((c) => c.id === l.customerId);
                  const m = getLoanMetrics(l);
                  const totalInst = (l.schedule || []).length;
                  const paidInst = (l.schedule || []).filter((s) => s.status === 'Paid').length;
                  return (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-3 font-mono-num font-bold text-[#2563EB] whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setFullViewLoanId(l.id);
                            setFullViewTab('customer');
                          }}
                          className="hover:underline cursor-pointer"
                        >
                          {l.id}
                        </button>
                        {l.renewedFromLoanId && (
                          <div className="text-[11px] font-sans font-semibold text-indigo-600">
                            Top-Up of {l.renewedFromLoanId}
                          </div>
                        )}
                        {l.renewedToLoanId && (
                          <div className="text-[11px] font-sans font-semibold text-slate-500">
                            Renewed → {l.renewedToLoanId}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-900">{cust?.name || l.customerId}</span>
                          {cust?.isBlacklisted && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                              BLACKLISTED
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 font-mono-num">
                          {l.customerId} · {cust?.mobile}
                        </div>
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{l.loanType}</div>
                        <div className="text-xs text-slate-500">{l.interestMode}</div>
                      </td>
                      <td className="px-3.5 py-3 font-mono-num text-slate-600 whitespace-nowrap">
                        {formatDateDisplay(l.disbursementDate)}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono-num font-bold text-slate-900 whitespace-nowrap">
                        {formatINR(l.totalPayable)}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono-num text-slate-700 whitespace-nowrap">
                        {formatINR(l.principal)}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono-num text-purple-700 whitespace-nowrap">
                        {formatINR(l.totalInterest)}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono-num text-rose-600 whitespace-nowrap">
                        {formatINR(m.totalPenaltyPaid)}
                      </td>
                      <td className="px-3.5 py-3 text-center font-mono-num font-bold whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-800">
                          {paidInst}/{totalInst}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono-num font-bold text-rose-600 whitespace-nowrap">
                        {formatINR(m.totalOutstanding)}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <StatusIndicator status={l.status} />
                      </td>
                      <td className="px-3.5 py-3 text-right no-print">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={l.status === 'Closed'}
                            onClick={() => setQuickCollectLoanId(l.id)}
                            title={l.status === 'Closed' ? 'Loan Closed' : 'Quick Collect'}
                            aria-label={`Quick Collect ${l.id}`}
                            className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Wallet className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => sendWhatsAppDueReminder(l, cust)}
                            title="WhatsApp Due Reminder"
                            aria-label={`WhatsApp Due Reminder ${l.id}`}
                            className="p-1.5 rounded-lg border border-green-200 bg-green-50 text-green-700 hover:bg-green-100 hover:border-green-300 transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setMiniPassbookLoanId(l.id)}
                            title="Mini Passbook"
                            aria-label={`Mini Passbook ${l.id}`}
                            className="p-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 hover:border-indigo-300 transition-colors cursor-pointer"
                          >
                            <BookOpen className="w-4 h-4" />
                          </button>
                          <ActionMenu
                            items={[
                              {
                                label: 'Full View (360° Loan Drawer)',
                                icon: Eye,
                                onClick: () => {
                                  setFullViewLoanId(l.id);
                                  setFullViewTab('customer');
                                },
                              },
                              {
                                label: 'Edit Loan',
                                icon: Edit2,
                                onClick: () => openEditLoan(l),
                              },
                              ...(l.status !== 'Closed'
                                ? [
                                    {
                                      label: 'Top-Up / Renew Loan',
                                      icon: RefreshCw,
                                      onClick: () => openRenewModal(l),
                                    },
                                    {
                                      label: 'Part-Payment & Foreclosure',
                                      icon: CheckSquare,
                                      onClick: () => openPreClose(l),
                                    },
                                  ]
                                : []),
                              {
                                label: 'Print Loan Application',
                                icon: Printer,
                                onClick: () => setPrintAppLoan(l),
                              },
                              {
                                label: 'Void / Audit History',
                                icon: ShieldAlert,
                                onClick: () => {
                                  setFullViewLoanId(l.id);
                                  setFullViewTab('payments');
                                },
                              },
                              {
                                label: 'Promissory Note / Legal Notice',
                                icon: Scale,
                                onClick: () => setNoticeModal({ loan: l, mode: 'promissory' }),
                              },
                              {
                                label: 'Customer Passbook & QR',
                                icon: QrCode,
                                onClick: () => onOpenPassbookQR?.(l.customerId),
                              },
                              {
                                label: 'Branch Transfer',
                                icon: ArrowRightLeft,
                                onClick: () => openTransferLoanModal(l),
                              },
                              {
                                label: 'Delete Loan',
                                icon: Trash2,
                                danger: true,
                                onClick: () => deleteLoan(l.id),
                              },
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bulk Import Loans CSV Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Loans via CSV / Excel"
        subtitle="Headers: customerId, loanType, principal, interestRate, tenure, interestMode, startDate"
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() =>
                exportToCSV(
                  'vasool360-loan-import-template.csv',
                  ['customerId', 'loanType', 'principal', 'interestRate', 'tenure', 'interestMode', 'docCharges', 'startDate', 'disbursementMode', 'nomineeName'],
                  [['CUS-0001', 'Daily', '20000', '10', '100', 'Pre-deducted', '200', getTodayISO(), 'Cash', 'Lakshmi M']]
                )
              }
              className="mr-auto inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-semibold text-[#2563EB] bg-blue-50 rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Download Sample CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importPreview.length === 0}
              onClick={() => {
                addLoansBulk(importPreview);
                setImportPreview([]);
                setImportOpen(false);
                if (csvRef.current) csvRef.current.value = '';
              }}
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] disabled:opacity-40 rounded-lg cursor-pointer"
            >
              Import {importPreview.length} Loans
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center bg-slate-50">
            <input ref={csvRef} type="file" accept=".csv,text/csv" onChange={handleCSVSelect} className="block mx-auto text-sm" />
          </div>
          {importPreview.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
              <table className="w-full text-xs font-mono-num">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="text-left px-3 py-2">Customer</th>
                    <th className="text-left px-3 py-2">Loan Type</th>
                    <th className="text-right px-3 py-2">Principal</th>
                    <th className="text-right px-3 py-2">Tenure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importPreview.map((r, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2">{r.customerId}</td>
                      <td className="px-3 py-2">{r.loanType}</td>
                      <td className="px-3 py-2 text-right">{formatINR(r.principal)}</td>
                      <td className="px-3 py-2 text-right">{r.tenure}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      {/* Create / Edit Loan Modal */}
      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setEditingLoanId(null);
        }}
        title={editingLoanId ? `Edit Loan — ${editingLoanId}` : 'New Loan Entry & Disbursement'}
        subtitle={
          editingLoanId
            ? 'Modify Customer Details, KYC / Signature, Loan Terms (recalculates schedule & preserves receipts), and Nominee'
            : 'Existing Customer Smart Search or New Customer KYC (Photo, ID Proof, Signature) · 5 Loan Engines · Nominee'
        }
        size="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                setEditingLoanId(null);
              }}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="loan-entry-form"
              className="px-5 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              {editingLoanId ? 'Update Loan & Sync Schedule' : 'Save & Disburse Loan'}
            </button>
          </>
        }
      >
        <form id="loan-entry-form" onSubmit={handleCreateSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-[13.5px]">
          <div className="lg:col-span-7 space-y-5">
            {/* Top Selector: Existing vs New Customer (Create mode only) */}
            {!editingLoanId && (
              <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, customerMode: 'existing' })}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    form.customerMode === 'existing'
                      ? 'bg-white text-[#2563EB] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Existing Customer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, customerMode: 'new' })}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    form.customerMode === 'new'
                      ? 'bg-white text-[#2563EB] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>New Customer</span>
                </button>
              </div>
            )}

            {/* Section 1: Customer Details */}
            <div className="border border-slate-200 rounded-xl p-4 space-y-3.5">
              <h3 className="font-bold text-slate-900 border-b border-slate-200 pb-2">
                1. Customer Details & KYC Documents
              </h3>

              {form.customerMode === 'existing' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Smart Search Existing Customer (ID, Mobile, or Name) *
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={custLookupQuery}
                        onChange={(e) => setCustLookupQuery(e.target.value)}
                        placeholder="Type CUS-0001, 9840100101, or Murugan..."
                        className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                      />
                    </div>
                    <select
                      value={form.customerId}
                      onChange={(e) => {
                        setForm({ ...form, customerId: e.target.value });
                        setBlacklistOverrideAck(false);
                      }}
                      className="w-full mt-2 px-3 py-2 border border-slate-200 rounded-lg bg-white font-medium"
                    >
                      {existingCustMatches.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id} — {c.name} ({c.mobile}){c.isBlacklisted ? ' [BLACKLISTED]' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedExistingCustomer?.isBlacklisted && (
                    <div className="bg-rose-50 border border-rose-300 rounded-xl p-3.5 space-y-2">
                      <div className="flex items-start gap-2 text-rose-800">
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                        <div className="text-xs">
                          <div className="font-bold uppercase tracking-wide">Blacklist Alert — Defaulter Flag Active</div>
                          <div className="mt-0.5">{selectedExistingCustomer.blacklistReason || 'Customer marked High Risk / Defaulter'}</div>
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-semibold text-rose-900 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={blacklistOverrideAck}
                          onChange={(e) => setBlacklistOverrideAck(e.target.checked)}
                          className="w-4 h-4 accent-rose-600"
                        />
                        <span>Override Blacklist Warning &amp; Authorize New Disbursement</span>
                      </label>
                    </div>
                  )}

                  {editingLoanId && form.editedCustomer ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name *</label>
                          <input
                            type="text"
                            required
                            value={form.editedCustomer.name}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                editedCustomer: { ...p.editedCustomer, name: e.target.value },
                              }))
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Mobile (10-digit) *</label>
                          <input
                            type="text"
                            maxLength={10}
                            required
                            value={form.editedCustomer.mobile}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                editedCustomer: {
                                  ...p.editedCustomer,
                                  mobile: e.target.value.replace(/\D/g, ''),
                                },
                              }))
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Aadhaar (12-digit)</label>
                          <input
                            type="text"
                            maxLength={12}
                            value={form.editedCustomer.aadhaar}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                editedCustomer: {
                                  ...p.editedCustomer,
                                  aadhaar: e.target.value.replace(/\D/g, ''),
                                },
                              }))
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono-num"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">Branch</label>
                            <select
                              value={form.editedCustomer.branchId}
                              onChange={(e) =>
                                setForm((p) => ({
                                  ...p,
                                  editedCustomer: { ...p.editedCustomer, branchId: e.target.value },
                                }))
                              }
                              className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg"
                            >
                              {state.branches.map((b) => (
                                <option key={b.id} value={b.id}>{b.name}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">Line</label>
                            <select
                              value={form.editedCustomer.lineId}
                              onChange={(e) =>
                                setForm((p) => ({
                                  ...p,
                                  editedCustomer: { ...p.editedCustomer, lineId: e.target.value },
                                }))
                              }
                              className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg"
                            >
                              {state.lines.map((l) => (
                                <option key={l.id} value={l.id}>{l.name}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                        <input
                          type="text"
                          value={form.editedCustomer.address}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              editedCustomer: { ...p.editedCustomer, address: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200">
                        <label className="flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium cursor-pointer hover:bg-slate-100">
                          <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                          <span>{form.kycSnapshot.photo ? 'Photo Attached ✓' : 'Update Photo'}</span>
                          <input type="file" accept="image/*" onChange={handleKycUpload('existing', 'photo')} className="hidden" />
                        </label>
                        <label className="flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium cursor-pointer hover:bg-slate-100">
                          <IdCard className="w-3.5 h-3.5 text-[#2563EB]" />
                          <span>{form.kycSnapshot.idProof ? 'ID Proof Attached ✓' : 'Upload ID Proof'}</span>
                          <input type="file" accept="image/*" onChange={handleKycUpload('existing', 'idProof')} className="hidden" />
                        </label>
                      </div>
                      {(form.kycSnapshot.photo || form.kycSnapshot.idProof) && (
                        <div className="flex flex-wrap gap-3">
                          {form.kycSnapshot.photo && (
                            <img src={form.kycSnapshot.photo} alt="Photo" className="w-16 h-16 rounded-lg object-cover border border-slate-200" />
                          )}
                          {form.kycSnapshot.idProof && (
                            <img src={form.kycSnapshot.idProof} alt="ID Proof" className="w-24 h-16 rounded-lg object-cover border border-slate-200" />
                          )}
                        </div>
                      )}
                      <SignatureCanvasPad
                        value={form.kycSnapshot.signature}
                        onChange={(sig) =>
                          setForm((p) => ({ ...p, kycSnapshot: { ...p.kycSnapshot, signature: sig } }))
                        }
                      />
                    </div>
                  ) : (
                    selectedExistingCustomer && (
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <span className="text-slate-500">Name:</span>{' '}
                            <span className="font-bold text-slate-900">{selectedExistingCustomer.name}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Mobile:</span>{' '}
                            <span className="font-mono-num font-semibold">{selectedExistingCustomer.mobile}</span>
                          </div>
                          <div className="sm:col-span-2">
                            <span className="text-slate-500">Address:</span> {selectedExistingCustomer.address}
                          </div>
                          <div>
                            <span className="text-slate-500">GPS:</span>{' '}
                            <span className="font-mono-num">
                              {selectedExistingCustomer.lat && selectedExistingCustomer.lng
                                ? `${selectedExistingCustomer.lat}, ${selectedExistingCustomer.lng}`
                                : 'Not set'}
                            </span>
                          </div>
                        </div>

                        {/* Optional KYC refresh uploads for Existing Customer */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200">
                          <label className="flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium cursor-pointer hover:bg-slate-100">
                            <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span>{form.kycSnapshot.photo ? 'Photo Attached ✓' : 'Update Photo'}</span>
                            <input type="file" accept="image/*" onChange={handleKycUpload('existing', 'photo')} className="hidden" />
                          </label>
                          <label className="flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium cursor-pointer hover:bg-slate-100">
                            <IdCard className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span>{form.kycSnapshot.idProof ? 'ID Proof Attached ✓' : 'Upload ID Proof'}</span>
                            <input type="file" accept="image/*" onChange={handleKycUpload('existing', 'idProof')} className="hidden" />
                          </label>
                        </div>
                        <SignatureCanvasPad
                          value={form.kycSnapshot.signature}
                          onChange={(sig) =>
                            setForm((p) => ({ ...p, kycSnapshot: { ...p.kycSnapshot, signature: sig } }))
                          }
                        />
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label htmlFor="loan-new-customer-name" className="font-medium text-slate-700">Full Name *</label>
                        <select
                          aria-label="New customer name language"
                          value={newCustomerNameLanguage}
                          onChange={(e) => {
                            const nextLanguage = e.target.value;
                            const sourceName = newCustomerNameDraft || form.newCustomer.name;
                            setNewCustomerNameLanguage(nextLanguage);
                            setNewCustomerNameSuggestions([]);
                            setNewCustomerNameDraft(sourceName);
                            setForm((prev) => ({
                              ...prev,
                              newCustomer: {
                                ...prev.newCustomer,
                                name: NAME_SCRIPT_MAPS[nextLanguage]
                                  ? transliterateName(sourceName, nextLanguage)
                                  : sourceName,
                              },
                            }));
                          }}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus:border-[#2563EB]"
                        >
                          <option value="ta">தமிழ்</option>
                          <option value="ml">മലയാളം</option>
                          <option value="hi">हिन्दी</option>
                          <option value="kn">ಕನ್ನಡ</option>
                          <option value="te">తెలుగు</option>
                          <option value="en">English</option>
                        </select>
                      </div>
                      <input
                        id="loan-new-customer-name"
                        type="text"
                        lang={newCustomerNameLanguage}
                        value={form.newCustomer.name}
                        onChange={(e) => {
                          const inputValue = e.target.value;
                          setNewCustomerNameDraft(inputValue);
                          setForm((prev) => ({
                            ...prev,
                            newCustomer: {
                              ...prev.newCustomer,
                              name: NAME_SCRIPT_MAPS[newCustomerNameLanguage]
                                ? transliterateName(inputValue, newCustomerNameLanguage)
                                : inputValue,
                            },
                          }));
                          setNewCustomerNameSuggestions([]);
                        }}
                        onKeyDown={(e) => {
                          if (!NAME_SCRIPT_MAPS[newCustomerNameLanguage]) return;
                          if (e.key === 'Backspace' || e.key === 'Delete') {
                            e.preventDefault();
                            const nextSource = e.ctrlKey || e.metaKey ? '' : newCustomerNameDraft.slice(0, -1);
                            setNewCustomerNameDraft(nextSource);
                            setForm((prev) => ({
                              ...prev,
                              newCustomer: { ...prev.newCustomer, name: transliterateName(nextSource, newCustomerNameLanguage) },
                            }));
                            setNewCustomerNameSuggestions([]);
                          } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                            e.preventDefault();
                            const nextSource = `${newCustomerNameDraft}${e.key}`;
                            setNewCustomerNameDraft(nextSource);
                            setForm((prev) => ({
                              ...prev,
                              newCustomer: { ...prev.newCustomer, name: transliterateName(nextSource, newCustomerNameLanguage) },
                            }));
                            setNewCustomerNameSuggestions([]);
                          }
                        }}
                        onPaste={(e) => {
                          if (!NAME_SCRIPT_MAPS[newCustomerNameLanguage]) return;
                          e.preventDefault();
                          const nextSource = `${newCustomerNameDraft}${e.clipboardData.getData('text')}`;
                          setNewCustomerNameDraft(nextSource);
                          setForm((prev) => ({
                            ...prev,
                            newCustomer: { ...prev.newCustomer, name: transliterateName(nextSource, newCustomerNameLanguage) },
                          }));
                          setNewCustomerNameSuggestions([]);
                        }}
                        onBlur={() => {
                          if (NAME_SCRIPT_MAPS[newCustomerNameLanguage]) {
                            setNewCustomerNameSuggestions(
                              getNameSuggestions(newCustomerNameDraft, form.newCustomer.name, newCustomerNameLanguage)
                            );
                          }
                        }}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                      />
                      {NAME_SCRIPT_MAPS[newCustomerNameLanguage] && (
                        <p className="mt-1 text-xs text-slate-500">English letters type pannumbodhe selected language script-la varum. Save panna munnadi spelling check pannunga.</p>
                      )}
                      {newCustomerNameSuggestions.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-2" aria-label="Name spelling suggestions">
                          <span className="text-xs text-slate-500">Suggested spellings:</span>
                          {newCustomerNameSuggestions.map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              onClick={() => {
                                setForm((prev) => ({
                                  ...prev,
                                  newCustomer: { ...prev.newCustomer, name: suggestion },
                                }));
                                setNewCustomerNameSuggestions([]);
                              }}
                              className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                            >
                              {suggestion}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Mobile (10-digit) *</label>
                      <input
                        type="text"
                        maxLength={10}
                        value={form.newCustomer.mobile}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            newCustomer: { ...form.newCustomer, mobile: e.target.value.replace(/\D/g, '') },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Aadhaar (12-digit) *</label>
                      <input
                        type="text"
                        maxLength={12}
                        value={form.newCustomer.aadhaar}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            newCustomer: { ...form.newCustomer, aadhaar: e.target.value.replace(/\D/g, '') },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Branch</label>
                      <select
                        value={form.newCustomer.branchId}
                        onChange={(e) =>
                          setForm({ ...form, newCustomer: { ...form.newCustomer, branchId: e.target.value } })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                      >
                        {state.branches.map((b) => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Line</label>
                      <select
                        value={form.newCustomer.lineId}
                        onChange={(e) =>
                          setForm({ ...form, newCustomer: { ...form.newCustomer, lineId: e.target.value } })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                      >
                        {state.lines.map((l) => (
                          <option key={l.id} value={l.id}>{l.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label htmlFor="loan-new-customer-address" className="font-medium text-slate-700">Address *</label>
                      <select
                        aria-label="New customer address language"
                        value={newCustomerAddressLanguage}
                        onChange={(e) => {
                          const nextLanguage = e.target.value;
                          const sourceAddress = newCustomerAddressDraft || form.newCustomer.address;
                          setNewCustomerAddressLanguage(nextLanguage);
                          setNewCustomerAddressDraft(sourceAddress);
                          setForm((prev) => ({
                            ...prev,
                            newCustomer: {
                              ...prev.newCustomer,
                              address: NAME_SCRIPT_MAPS[nextLanguage]
                                ? transliterateName(sourceAddress, nextLanguage)
                                : sourceAddress,
                            },
                          }));
                        }}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus:border-[#2563EB]"
                      >
                        <option value="ta">தமிழ்</option>
                        <option value="ml">മലയാളം</option>
                        <option value="hi">हिन्दी</option>
                        <option value="kn">ಕನ್ನಡ</option>
                        <option value="te">తెలుగు</option>
                        <option value="en">English</option>
                      </select>
                    </div>
                    <input
                      id="loan-new-customer-address"
                      type="text"
                      lang={newCustomerAddressLanguage}
                      value={form.newCustomer.address}
                      onChange={(e) => {
                        const inputValue = e.target.value;
                        setNewCustomerAddressDraft(inputValue);
                        setForm((prev) => ({
                          ...prev,
                          newCustomer: {
                            ...prev.newCustomer,
                            address: NAME_SCRIPT_MAPS[newCustomerAddressLanguage]
                              ? transliterateName(inputValue, newCustomerAddressLanguage)
                              : inputValue,
                          },
                        }));
                      }}
                      onKeyDown={(e) => {
                        if (!NAME_SCRIPT_MAPS[newCustomerAddressLanguage]) return;
                        if (e.key === 'Backspace' || e.key === 'Delete') {
                          e.preventDefault();
                          const nextSource = e.ctrlKey || e.metaKey ? '' : newCustomerAddressDraft.slice(0, -1);
                          setNewCustomerAddressDraft(nextSource);
                          setForm((prev) => ({
                            ...prev,
                            newCustomer: { ...prev.newCustomer, address: transliterateName(nextSource, newCustomerAddressLanguage) },
                          }));
                        } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                          e.preventDefault();
                          const nextSource = `${newCustomerAddressDraft}${e.key}`;
                          setNewCustomerAddressDraft(nextSource);
                          setForm((prev) => ({
                            ...prev,
                            newCustomer: { ...prev.newCustomer, address: transliterateName(nextSource, newCustomerAddressLanguage) },
                          }));
                        }
                      }}
                      onPaste={(e) => {
                        if (!NAME_SCRIPT_MAPS[newCustomerAddressLanguage]) return;
                        e.preventDefault();
                        const nextSource = `${newCustomerAddressDraft}${e.clipboardData.getData('text')}`;
                        setNewCustomerAddressDraft(nextSource);
                        setForm((prev) => ({
                          ...prev,
                          newCustomer: { ...prev.newCustomer, address: transliterateName(nextSource, newCustomerAddressLanguage) },
                        }));
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                    {NAME_SCRIPT_MAPS[newCustomerAddressLanguage] && (
                      <p className="mt-1 text-xs text-slate-500">English letters type pannumbodhe selected language script-la varum. Address-ai save panna munnadi check pannunga.</p>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Latitude</label>
                      <input
                        type="text"
                        value={form.newCustomer.lat}
                        onChange={(e) =>
                          setForm({ ...form, newCustomer: { ...form.newCustomer, lat: e.target.value } })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Longitude</label>
                      <input
                        type="text"
                        value={form.newCustomer.lng}
                        onChange={(e) =>
                          setForm({ ...form, newCustomer: { ...form.newCustomer, lng: e.target.value } })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={captureNewCustGPS}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Capture GPS</span>
                    </button>
                  </div>

                  {/* Customer Image, ID Proof & Digital Signature */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <label className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer hover:bg-slate-100">
                      <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>{form.newCustomer.photo ? 'Customer Photo ✓' : 'Upload Customer Photo'}</span>
                      <input type="file" accept="image/*" onChange={handleKycUpload('new', 'photo')} className="hidden" />
                    </label>
                    <label className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer hover:bg-slate-100">
                      <IdCard className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>{form.newCustomer.idProof ? 'ID Proof Uploaded ✓' : 'Upload ID Proof'}</span>
                      <input type="file" accept="image/*" onChange={handleKycUpload('new', 'idProof')} className="hidden" />
                    </label>
                  </div>
                  <SignatureCanvasPad
                    value={form.newCustomer.signature}
                    onChange={(sig) =>
                      setForm((p) => ({ ...p, newCustomer: { ...p.newCustomer, signature: sig } }))
                    }
                  />
                </div>
              )}
            </div>

            {/* Section 2: Loan Details */}
            <div className="border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <h3 className="font-bold text-slate-900">2. Loan Details &amp; Scheme Preset</h3>
                {(state.loanSchemes || []).some((s) => isLoanTypeEnabled(s.loanType)) && (
                  <select
                    value={form.schemeId || ''}
                    onChange={(e) => applyLoanScheme(e.target.value)}
                    className="px-2.5 py-1 text-xs font-semibold text-[#0F296B] bg-blue-50 border border-blue-200 rounded-lg"
                  >
                    <option value="">-- Apply Saved Loan Scheme --</option>
                    {(state.loanSchemes || [])
                      .filter((s) => isLoanTypeEnabled(s.loanType))
                      .map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Loan Type *</label>
                  <select
                    value={form.loanType}
                    onChange={(e) => handleLoanTypeChange(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    {enabledLoanTypes.map((lt) => (
                      <option key={lt} value={lt}>{lt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Interest Mode</label>
                  <select
                    value={form.interestMode}
                    onChange={(e) => setForm({ ...form, interestMode: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {form.loanType === LOAN_TYPES.DAILY && (
                      <>
                        <option value={INTEREST_MODES.PRE_DEDUCTED}>Pre-deducted (Thandal)</option>
                        <option value={INTEREST_MODES.FLAT}>Flat Interest</option>
                      </>
                    )}
                    {(form.loanType === LOAN_TYPES.WEEKLY || form.loanType === LOAN_TYPES.BIWEEKLY) && (
                      <>
                        <option value={INTEREST_MODES.FLAT}>Flat Interest</option>
                        <option value={INTEREST_MODES.PRE_DEDUCTED}>Pre-deducted</option>
                      </>
                    )}
                    {form.loanType === LOAN_TYPES.MONTHLY_EMI && (
                      <>
                        <option value={INTEREST_MODES.REDUCING}>Reducing Balance</option>
                        <option value={INTEREST_MODES.FLAT}>Flat Rate</option>
                      </>
                    )}
                    {form.loanType === LOAN_TYPES.MONTHLY_INT && (
                      <option value={INTEREST_MODES.INTEREST_ONLY}>Interest Only (Open Principal)</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Principal (₹) *</label>
                  <input
                    type="number"
                    min={500}
                    required
                    value={form.principal}
                    onChange={(e) => setForm({ ...form, principal: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {form.loanType === LOAN_TYPES.MONTHLY_EMI || form.loanType === LOAN_TYPES.MONTHLY_INT
                      ? 'Interest (% / mo)'
                      : form.interestInputType === 'percent'
                      ? 'Interest (%)'
                      : 'Interest (₹)'}
                  </label>
                  <div className="flex gap-1">
                    {form.interestInputType === 'percent' ? (
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        value={form.interestRate}
                        onChange={(e) => setForm({ ...form, interestRate: Number(e.target.value) })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                      />
                    ) : (
                      <input
                        type="number"
                        min={0}
                        value={form.interestAmountDirect}
                        onChange={(e) => setForm({ ...form, interestAmountDirect: Number(e.target.value) })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                      />
                    )}
                    {form.loanType !== LOAN_TYPES.MONTHLY_EMI && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            interestInputType: form.interestInputType === 'percent' ? 'amount' : 'percent',
                          })
                        }
                        className="px-2.5 py-2 border border-slate-200 rounded-lg bg-slate-50 font-semibold cursor-pointer"
                      >
                        {form.interestInputType === 'percent' ? '%' : '₹'}
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tenure</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    required
                    value={form.tenure}
                    onChange={(e) => setForm({ ...form, tenure: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Doc Charges (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.docCharges}
                    onChange={(e) => setForm({ ...form, docCharges: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Disbursement Date</label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={form.disbursementMode}
                    onChange={(e) => setForm({ ...form, disbursementMode: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="Split">Split (Cash + Bank)</option>
                  </select>
                </div>
              </div>

              {form.disbursementMode === 'Split' && (
                <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Cash Disbursed (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={form.disbCashAmount}
                      onChange={(e) => setForm({ ...form, disbCashAmount: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Bank/UPI Disbursed (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={form.disbBankAmount}
                      onChange={(e) => setForm({ ...form, disbBankAmount: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-mono-num"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Rounding Rule</label>
                  <select
                    value={form.rounding || 1}
                    onChange={(e) => setForm({ ...form, rounding: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono-num"
                  >
                    <option value={1}>Nearest ₹1</option>
                    <option value={5}>Nearest ₹5</option>
                    <option value={10}>Nearest ₹10</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Day Basis</label>
                  <select
                    value={form.dayBasis || '30-day'}
                    onChange={(e) => setForm({ ...form, dayBasis: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="30-day">30-Day Standard</option>
                    <option value="actual">Actual Calendar Days</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Introducer / Referral</label>
                  <input
                    type="text"
                    value={form.referredBy || ''}
                    onChange={(e) => setForm({ ...form, referredBy: e.target.value })}
                    placeholder="Optional referrer"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Referral Fee (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.referralCommission || 0}
                    onChange={(e) => setForm({ ...form, referralCommission: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
              </div>

              {/* Late Penalty Rule */}
              <div className="pt-2 border-t border-slate-100">
                {form.loanType === LOAN_TYPES.DAILY ? (
                  <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">Late Penalty Rule:</span>
                    <span className="font-semibold text-emerald-700">
                      Daily Collection — Late penalty is permanently disabled (₹0)
                    </span>
                  </div>
                ) : (
                  <div className="bg-amber-50/50 border border-amber-200/80 rounded-lg p-3 space-y-2">
                    <div className="text-xs font-bold text-amber-900">
                      Overdue Penalty Configuration ({form.loanType})
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Rule Type</label>
                        <select
                          value={form.penaltyType}
                          onChange={(e) => setForm({ ...form, penaltyType: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-xs font-semibold"
                        >
                          <option value="none">No Penalty (₹0)</option>
                          <option value="percent">% of Overdue</option>
                          <option value="fixed">Flat ₹ Fee</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          {form.penaltyType === 'fixed' ? 'Amount (₹)' : 'Rate (%)'}
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          disabled={form.penaltyType === 'none'}
                          value={form.penaltyType === 'none' ? 0 : form.penaltyValue}
                          onChange={(e) => setForm({ ...form, penaltyValue: Number(e.target.value) || 0 })}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white font-mono-num text-xs disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Basis</label>
                        <select
                          disabled={form.penaltyType === 'none'}
                          value={form.penaltyBasis || 'cycle'}
                          onChange={(e) => setForm({ ...form, penaltyBasis: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-xs disabled:opacity-50"
                        >
                          <option value="cycle">Per Overdue Cycle</option>
                          <option value="day">Per Late Day</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Grace Days</label>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          disabled={form.penaltyType === 'none'}
                          value={form.penaltyType === 'none' ? 0 : form.penaltyGraceDays ?? 0}
                          onChange={(e) => setForm({ ...form, penaltyGraceDays: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white font-mono-num text-xs disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Section 3: Nominee Details */}
            <div className="border border-slate-200 rounded-xl p-4 space-y-3">
              <h3 className="font-bold text-slate-900 border-b border-slate-200 pb-2">
                3. Nominee Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label htmlFor="loan-nominee-name" className="font-medium text-slate-700">Nominee Name *</label>
                    <select
                      aria-label="Nominee name language"
                      value={nomineeNameLanguage}
                      onChange={(e) => {
                        const nextLanguage = e.target.value;
                        const sourceName = nomineeNameDraft || form.nominee.name;
                        setNomineeNameLanguage(nextLanguage);
                        setNomineeNameDraft(sourceName);
                        setNomineeNameSuggestions([]);
                        setForm((prev) => ({
                          ...prev,
                          nominee: {
                            ...prev.nominee,
                            name: NAME_SCRIPT_MAPS[nextLanguage]
                              ? transliterateName(sourceName, nextLanguage)
                              : sourceName,
                          },
                        }));
                      }}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="ta">தமிழ்</option>
                      <option value="ml">മലയാളം</option>
                      <option value="hi">हिन्दी</option>
                      <option value="kn">ಕನ್ನಡ</option>
                      <option value="te">తెలుగు</option>
                      <option value="en">English</option>
                    </select>
                  </div>
                  <input
                    id="loan-nominee-name"
                    type="text"
                    required
                    lang={nomineeNameLanguage}
                    value={form.nominee.name}
                    onChange={(e) => {
                      const inputValue = e.target.value;
                      setNomineeNameDraft(inputValue);
                      setForm((prev) => ({
                        ...prev,
                        nominee: {
                          ...prev.nominee,
                          name: NAME_SCRIPT_MAPS[nomineeNameLanguage]
                            ? transliterateName(inputValue, nomineeNameLanguage)
                            : inputValue,
                        },
                      }));
                      setNomineeNameSuggestions([]);
                    }}
                    onKeyDown={(e) => {
                      if (!NAME_SCRIPT_MAPS[nomineeNameLanguage]) return;
                      if (e.key === 'Backspace' || e.key === 'Delete') {
                        e.preventDefault();
                        const nextSource = e.ctrlKey || e.metaKey ? '' : nomineeNameDraft.slice(0, -1);
                        setNomineeNameDraft(nextSource);
                        setForm((prev) => ({
                          ...prev,
                          nominee: { ...prev.nominee, name: transliterateName(nextSource, nomineeNameLanguage) },
                        }));
                        setNomineeNameSuggestions([]);
                      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                        e.preventDefault();
                        const nextSource = `${nomineeNameDraft}${e.key}`;
                        setNomineeNameDraft(nextSource);
                        setForm((prev) => ({
                          ...prev,
                          nominee: { ...prev.nominee, name: transliterateName(nextSource, nomineeNameLanguage) },
                        }));
                        setNomineeNameSuggestions([]);
                      }
                    }}
                    onPaste={(e) => {
                      if (!NAME_SCRIPT_MAPS[nomineeNameLanguage]) return;
                      e.preventDefault();
                      const nextSource = `${nomineeNameDraft}${e.clipboardData.getData('text')}`;
                      setNomineeNameDraft(nextSource);
                      setForm((prev) => ({
                        ...prev,
                        nominee: { ...prev.nominee, name: transliterateName(nextSource, nomineeNameLanguage) },
                      }));
                      setNomineeNameSuggestions([]);
                    }}
                    onBlur={() => {
                      if (NAME_SCRIPT_MAPS[nomineeNameLanguage]) {
                        setNomineeNameSuggestions(
                          getNameSuggestions(nomineeNameDraft, form.nominee.name, nomineeNameLanguage)
                        );
                      }
                    }}
                    placeholder="Full name of nominee"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                  {NAME_SCRIPT_MAPS[nomineeNameLanguage] && (
                    <p className="mt-1 text-xs text-slate-500">English letters type pannumbodhe selected language script-la varum.</p>
                  )}
                  {nomineeNameSuggestions.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-2" aria-label="Nominee name spelling suggestions">
                      <span className="text-xs text-slate-500">Suggested spellings:</span>
                      {nomineeNameSuggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => {
                            setForm((prev) => ({ ...prev, nominee: { ...prev.nominee, name: suggestion } }));
                            setNomineeNameSuggestions([]);
                          }}
                          className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Relationship</label>
                  <select
                    value={form.nominee.relation}
                    onChange={(e) =>
                      setForm({ ...form, nominee: { ...form.nominee, relation: e.target.value } })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Spouse">Spouse</option>
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Son / Daughter">Son / Daughter</option>
                    <option value="Brother / Sister">Brother / Sister</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nominee Mobile</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={form.nominee.mobile}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        nominee: { ...form.nominee, mobile: e.target.value.replace(/\D/g, '') },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nominee Aadhaar / ID</label>
                  <input
                    type="text"
                    maxLength={12}
                    value={form.nominee.aadhaar}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        nominee: { ...form.nominee, aadhaar: e.target.value.replace(/\D/g, '') },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="loan-nominee-address" className="font-medium text-slate-700">Nominee Address</label>
                  <select
                    aria-label="Nominee address language"
                    value={nomineeAddressLanguage}
                    onChange={(e) => {
                      const nextLanguage = e.target.value;
                      const sourceAddress = nomineeAddressDraft || form.nominee.address;
                      setNomineeAddressLanguage(nextLanguage);
                      setNomineeAddressDraft(sourceAddress);
                      setForm((prev) => ({
                        ...prev,
                        nominee: {
                          ...prev.nominee,
                          address: NAME_SCRIPT_MAPS[nextLanguage]
                            ? transliterateName(sourceAddress, nextLanguage)
                            : sourceAddress,
                        },
                      }));
                    }}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="ta">தமிழ்</option>
                    <option value="ml">മലയാളം</option>
                    <option value="hi">हिन्दी</option>
                    <option value="kn">ಕನ್ನಡ</option>
                    <option value="te">తెలుగు</option>
                    <option value="en">English</option>
                  </select>
                </div>
                <input
                  id="loan-nominee-address"
                  type="text"
                  lang={nomineeAddressLanguage}
                  value={form.nominee.address}
                  onChange={(e) => {
                    const inputValue = e.target.value;
                    setNomineeAddressDraft(inputValue);
                    setForm((prev) => ({
                      ...prev,
                      nominee: {
                        ...prev.nominee,
                        address: NAME_SCRIPT_MAPS[nomineeAddressLanguage]
                          ? transliterateName(inputValue, nomineeAddressLanguage)
                          : inputValue,
                      },
                    }));
                  }}
                  onKeyDown={(e) => {
                    if (!NAME_SCRIPT_MAPS[nomineeAddressLanguage]) return;
                    if (e.key === 'Backspace' || e.key === 'Delete') {
                      e.preventDefault();
                      const nextSource = e.ctrlKey || e.metaKey ? '' : nomineeAddressDraft.slice(0, -1);
                      setNomineeAddressDraft(nextSource);
                      setForm((prev) => ({
                        ...prev,
                        nominee: { ...prev.nominee, address: transliterateName(nextSource, nomineeAddressLanguage) },
                      }));
                    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                      e.preventDefault();
                      const nextSource = `${nomineeAddressDraft}${e.key}`;
                      setNomineeAddressDraft(nextSource);
                      setForm((prev) => ({
                        ...prev,
                        nominee: { ...prev.nominee, address: transliterateName(nextSource, nomineeAddressLanguage) },
                      }));
                    }
                  }}
                  onPaste={(e) => {
                    if (!NAME_SCRIPT_MAPS[nomineeAddressLanguage]) return;
                    e.preventDefault();
                    const nextSource = `${nomineeAddressDraft}${e.clipboardData.getData('text')}`;
                    setNomineeAddressDraft(nextSource);
                    setForm((prev) => ({
                      ...prev,
                      nominee: { ...prev.nominee, address: transliterateName(nextSource, nomineeAddressLanguage) },
                    }));
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
                {NAME_SCRIPT_MAPS[nomineeAddressLanguage] && (
                  <p className="mt-1 text-xs text-slate-500">English letters type pannumbodhe selected language script-la varum.</p>
                )}
              </div>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg font-semibold">
                {formError}
              </div>
            )}
          </div>

          {/* Right Live Calculation Preview */}
          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between h-fit lg:sticky lg:top-0">
            <div>
              <div className="flex items-center gap-2 font-bold text-slate-900 mb-3">
                <Calculator className="w-4 h-4 text-[#2563EB]" />
                <span>Live Plan Preview</span>
              </div>

              <div className="space-y-2 border-b border-slate-200 pb-3 mb-3 font-mono-num">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-sans">Sanctioned Principal:</span>
                  <span className="font-semibold">{formatINR(livePlan.principal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-sans">Total Interest:</span>
                  <span className="font-semibold text-purple-700">{formatINR(livePlan.totalInterest)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-sans">Doc Charges:</span>
                  <span>{formatINR(livePlan.docCharges)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-base">
                  <span className="font-bold text-slate-800 font-sans">Net Disbursed:</span>
                  <span className="font-bold text-emerald-700">{formatINR(livePlan.disbursedAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 font-sans">Installment Due:</span>
                  <span className="font-bold text-[#2563EB]">{formatINR(livePlan.installmentAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 font-sans">Total Repayable:</span>
                  <span className="font-bold">{formatINR(livePlan.totalPayable)}</span>
                </div>
              </div>

              <div className="text-xs font-semibold text-slate-600 mb-1.5">
                First 5 Due Dates ({livePlan.schedule.length} total)
              </div>
              <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg bg-white">
                <table className="w-full text-xs font-mono-num">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="px-2 py-1.5 text-left">#</th>
                      <th className="px-2 py-1.5 text-left">Due Date</th>
                      <th className="px-2 py-1.5 text-right">Prin</th>
                      <th className="px-2 py-1.5 text-right">Int</th>
                      <th className="px-2 py-1.5 text-right">Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {livePlan.schedule.slice(0, 5).map((s) => (
                      <tr key={s.installmentNo}>
                        <td className="px-2 py-1.5">{s.installmentNo}</td>
                        <td className="px-2 py-1.5">{formatDateDisplay(s.dueDate)}</td>
                        <td className="px-2 py-1.5 text-right">{formatINR(s.principalDue)}</td>
                        <td className="px-2 py-1.5 text-right">{formatINR(s.interestDue)}</td>
                        <td className="px-2 py-1.5 text-right font-semibold">{formatINR(s.dueAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </form>
      </Modal>

      {/* 360° Full View Drawer / Modal (Customer Details · Loan Details · Nominee · Payment History · PTP Follow-Up + WhatsApp) */}
      <Modal
        open={Boolean(activeFullLoan)}
        onClose={() => setFullViewLoanId(null)}
        title={activeFullLoan ? `360° Loan Profile — ${activeFullLoan.id}` : ''}
        subtitle={
          activeFullLoan
            ? `${activeFullCust?.name || activeFullLoan.customerId} · ${activeFullLoan.loanType} · Disbursed ${formatDateDisplay(activeFullLoan.disbursementDate)}`
            : ''
        }
        size="xl"
        footer={
          activeFullLoan && (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => sendWhatsAppDueReminder(activeFullLoan, activeFullCust)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-[13px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Due Reminder</span>
                </button>
                <button
                  type="button"
                  onClick={() => sendWhatsAppMiniPassbook(activeFullLoan, activeFullCust)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-[13px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Mini Passbook</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                {activeFullLoan.status !== 'Closed' && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = activeFullLoan.id;
                      setFullViewLoanId(null);
                      setQuickCollectInstallmentNo(null);
                      setQuickCollectLoanId(targetId);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-[13.5px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                  >
                    <Wallet className="w-4 h-4" />
                    <span>Quick Collect</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPrintAppLoan(activeFullLoan)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-[13.5px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Agreement</span>
                </button>
              </div>
            </div>
          )
        }
      >
        {activeFullLoan && (
          <div className="space-y-4">
            {/* Summary Metrics */}
            {(() => {
              const m = getLoanMetrics(activeFullLoan);
              return (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 font-mono-num">
                  <div>
                    <div className="text-xs text-slate-500 font-sans">Principal</div>
                    <div className="text-base font-bold text-slate-900">{formatINR(activeFullLoan.principal)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 font-sans">Total Paid</div>
                    <div className="text-base font-bold text-emerald-700">{formatINR(m.totalPaid)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 font-sans">Penalty Paid</div>
                    <div className="text-base font-bold text-amber-700">{formatINR(m.totalPenaltyPaid)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 font-sans">Overdue</div>
                    <div className="text-base font-bold text-rose-600">{formatINR(m.overdueAmount)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 font-sans">Total Balance</div>
                    <div className="text-base font-bold text-[#2563EB]">{formatINR(m.totalOutstanding)}</div>
                  </div>
                </div>
              );
            })()}

            {/* 5 Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
              {[
                { id: 'customer', label: 'Customer Details' },
                { id: 'loan', label: 'Loan Schedule' },
                { id: 'nominee', label: 'Nominee Details' },
                { id: 'payments', label: `Payment History (${activeFullPayments.length})` },
                { id: 'ptp', label: `PTP Follow-Up (${(activeFullLoan.ptpLogs || []).length})` },
              ].map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setFullViewTab(tb.id)}
                  className={`px-3.5 py-2 text-[13.5px] font-semibold rounded-lg cursor-pointer ${
                    fullViewTab === tb.id
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tb.label}
                </button>
              ))}
            </div>

            {fullViewTab === 'customer' && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-white border border-slate-200 rounded-xl p-4">
                <div className="md:col-span-7 space-y-2 text-[14px]">
                  <div className="font-bold text-base text-slate-900">
                    {activeFullCust?.name} ({activeFullCust?.id})
                  </div>
                  <div><span className="text-slate-500">Mobile:</span> <span className="font-mono-num font-semibold">{activeFullCust?.mobile}</span></div>
                  <div><span className="text-slate-500">Aadhaar:</span> <span className="font-mono-num font-semibold">{activeFullCust?.aadhaar}</span></div>
                  <div><span className="text-slate-500">PAN:</span> <span className="font-mono-num font-semibold">{activeFullCust?.pan || 'N/A'}</span></div>
                  <div><span className="text-slate-500">Address:</span> {activeFullCust?.address}</div>
                  <div>
                    <span className="text-slate-500">GPS Location:</span>{' '}
                    <span className="font-mono-num">
                      {activeFullCust?.lat && activeFullCust?.lng ? `${activeFullCust.lat}, ${activeFullCust.lng}` : 'Not tagged'}
                    </span>
                  </div>
                </div>
                <div className="md:col-span-5 flex flex-wrap gap-3 items-start">
                  {(activeFullLoan.kycSnapshot?.photo || activeFullCust?.photo) && (
                    <div>
                      <div className="text-[11px] text-slate-500 mb-1">Borrower Photo</div>
                      <img
                        src={activeFullLoan.kycSnapshot?.photo || activeFullCust?.photo}
                        alt="Photo"
                        className="w-24 h-24 rounded-xl object-cover border border-slate-200"
                      />
                    </div>
                  )}
                  {(activeFullLoan.kycSnapshot?.idProof || activeFullCust?.idProof) && (
                    <div>
                      <div className="text-[11px] text-slate-500 mb-1">ID Proof</div>
                      <img
                        src={activeFullLoan.kycSnapshot?.idProof || activeFullCust?.idProof}
                        alt="ID Proof"
                        className="w-28 h-24 rounded-xl object-cover border border-slate-200"
                      />
                    </div>
                  )}
                  {(activeFullLoan.kycSnapshot?.signature || activeFullCust?.signature) && (
                    <div>
                      <div className="text-[11px] text-slate-500 mb-1">Signature</div>
                      <img
                        src={activeFullLoan.kycSnapshot?.signature || activeFullCust?.signature}
                        alt="Signature"
                        className="w-36 h-20 rounded-xl object-contain bg-slate-50 border border-slate-200 p-1"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {fullViewTab === 'loan' && (
              <div className="space-y-4">
                {activeFullLoan.loanType === LOAN_TYPES.MONTHLY_INT && activeFullLoan.status !== 'Closed' && (
                  <form
                    onSubmit={handleMonthlyIntPartPayment}
                    className="flex flex-wrap items-end gap-3 bg-blue-50/70 border border-blue-200 rounded-xl p-3"
                  >
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Principal Part-Payment (Auto-recalculates future monthly interest)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={getLoanMetrics(activeFullLoan).outstandingPrincipal}
                        value={partPayAmount}
                        onChange={(e) => setPartPayAmount(e.target.value)}
                        placeholder="Enter principal reduction ₹"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">Mode</label>
                      <select
                        value={partPayMode}
                        onChange={(e) => setPartPayMode(e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="Cash">Cash</option>
                        <option value="Bank">Bank</option>
                        <option value="UPI">UPI</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[#2563EB] text-white font-semibold rounded-lg hover:bg-blue-700 cursor-pointer"
                    >
                      Apply Part-Payment
                    </button>
                  </form>
                )}

                <div className="max-h-80 overflow-y-auto border border-slate-200 rounded-xl">
                  <table className="w-full font-mono-num">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="text-left px-3 py-2.5">#</th>
                        <th className="text-left px-3 py-2.5">Due Date</th>
                        <th className="text-right px-3 py-2.5">Principal</th>
                        <th className="text-right px-3 py-2.5">Interest</th>
                        <th className="text-right px-3 py-2.5">Auto Penalty</th>
                        <th className="text-right px-3 py-2.5">Due Amt</th>
                        <th className="text-right px-3 py-2.5">Paid Amt</th>
                        <th className="text-left px-3 py-2.5">Paid Date</th>
                        <th className="text-left px-3 py-2.5">Status</th>
                        {activeFullLoan.status !== 'Closed' && (
                          <th className="text-right px-3 py-2.5 font-sans">Action</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(activeFullLoan.schedule || []).map((s) => {
                        const rowStatus = getInstallmentDisplayStatus(
                          s,
                          activeFullLoan.schedule || []
                        );
                        const rowPenalty = calculateInstallmentPenalty(s, activeFullLoan);
                        const isPaid = s.status === 'Paid' || Number(s.paidAmount || 0) >= Number(s.dueAmount || 0);
                        return (
                          <tr key={s.installmentNo} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2 font-bold">{s.installmentNo}</td>
                            <td className="px-3 py-2">{formatDateDisplay(s.dueDate)}</td>
                            <td className="px-3 py-2 text-right">{formatINR(s.principalDue)}</td>
                            <td className="px-3 py-2 text-right">{formatINR(s.interestDue)}</td>
                            <td className="px-3 py-2 text-right text-rose-600">
                              {activeFullLoan.loanType === LOAN_TYPES.DAILY ? '₹0' : formatINR(rowPenalty)}
                            </td>
                            <td className="px-3 py-2 text-right font-bold">{formatINR(s.dueAmount)}</td>
                            <td className="px-3 py-2 text-right text-emerald-700">{formatINR(s.paidAmount)}</td>
                            <td className="px-3 py-2 text-slate-500">{s.paidDate ? formatDateDisplay(s.paidDate) : '-'}</td>
                            <td className="px-3 py-2 font-sans">
                              <StatusIndicator status={rowStatus} />
                              {s.deferredPrincipal && (
                                <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-sans font-semibold">
                                  Due Deferred
                                </span>
                              )}
                            </td>
                            {activeFullLoan.status !== 'Closed' && (
                              <td className="px-3 py-2 text-right font-sans">
                                {!isPaid ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const lId = activeFullLoan.id;
                                      const iNo = Number(s.installmentNo);
                                      setFullViewLoanId(null);
                                      setQuickCollectInstallmentNo(iNo);
                                      setQuickCollectLoanId(lId);
                                    }}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md cursor-pointer"
                                  >
                                    Collect #{s.installmentNo}
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-slate-400">Settled</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {fullViewTab === 'nominee' && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-[14px]">
                <div><span className="text-slate-500">Nominee Name:</span> <strong className="text-slate-900">{activeFullLoan.nominee?.name || '-'}</strong></div>
                <div><span className="text-slate-500">Relationship:</span> <strong>{activeFullLoan.nominee?.relation || '-'}</strong></div>
                <div><span className="text-slate-500">Mobile:</span> <span className="font-mono-num font-semibold">{activeFullLoan.nominee?.mobile || '-'}</span></div>
                <div><span className="text-slate-500">Aadhaar / ID:</span> <span className="font-mono-num font-semibold">{activeFullLoan.nominee?.aadhaar || '-'}</span></div>
                <div className="sm:col-span-2"><span className="text-slate-500">Address:</span> {activeFullLoan.nominee?.address || '-'}</div>
              </div>
            )}

            {fullViewTab === 'payments' && (
              <div className="space-y-4">
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  {activeFullPayments.length === 0 ? (
                    <div className="p-8 text-center text-slate-400">No payments recorded yet for this loan.</div>
                  ) : (
                    <table className="w-full font-mono-num">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="text-left px-3.5 py-2.5">Receipt</th>
                          <th className="text-left px-3.5 py-2.5">Date</th>
                          <th className="text-left px-3.5 py-2.5 font-sans">Mode &amp; Dues</th>
                          <th className="text-right px-3.5 py-2.5">Paid</th>
                          <th className="text-right px-3.5 py-2.5">Penalty</th>
                          <th className="text-left px-3.5 py-2.5 font-sans">Remarks</th>
                          <th className="text-right px-3.5 py-2.5 font-sans">Audit Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeFullPayments.map((p) => (
                          <tr key={p.id} className={p.isVoided ? 'bg-rose-50/40 opacity-75' : ''}>
                            <td className="px-3.5 py-2.5 font-bold text-[#2563EB]">{p.id}</td>
                            <td className="px-3.5 py-2.5">{formatDateDisplay(p.date)}</td>
                            <td className="px-3.5 py-2.5 font-sans">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <StatusIndicator status={p.isVoided ? 'Voided' : 'Paid'} />
                                <span className="text-xs text-slate-600">({p.paymentMode})</span>
                              </div>
                              {Array.isArray(p.installmentIdsPaid) && p.installmentIdsPaid.length > 0 && (
                                <div className="text-[11px] font-mono-num font-semibold text-[#2563EB] mt-0.5">
                                  Dues: #{p.installmentIdsPaid.join(', #')}
                                  {Array.isArray(p.skippedInstallmentIds) && p.skippedInstallmentIds.length > 0 && (
                                    <span className="ml-1 text-amber-700">
                                      (Skipped #{p.skippedInstallmentIds.join(', #')})
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-emerald-700 font-bold">{formatINR(p.paidAmount)}</td>
                            <td className="px-3.5 py-2.5 text-right text-rose-600">{formatINR(p.penaltyAmount)}</td>
                            <td className="px-3.5 py-2.5 font-sans text-xs text-slate-600">
                              <div>{p.remarks || '-'}</div>
                              {p.isVoided && p.voidReason && (
                                <div className="text-rose-700 font-semibold mt-0.5">
                                  Voided: {p.voidReason} (by {p.voidedBy})
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-sans">
                              {!p.isVoided ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVoidTarget(p);
                                    setVoidReason('');
                                    setVoidPin('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Void</span>
                                </button>
                              ) : (
                                <span className="text-[11px] font-semibold text-rose-600">Voided</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {(state.activityAuditLogs || []).some((a) => a.loanId === activeFullLoan.id) && (
                  <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-3.5 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wide text-amber-900">
                      Selective Installment Activity Audit Trail
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {(state.activityAuditLogs || [])
                        .filter((a) => a.loanId === activeFullLoan.id)
                        .map((a) => (
                          <div
                            key={a.id}
                            className="flex flex-wrap items-center justify-between gap-2 bg-white border border-amber-100 rounded-lg px-3 py-2"
                          >
                            <div>
                              <span className="font-mono-num font-bold text-[#2563EB]">{a.id}</span> ·{' '}
                              <span className="font-semibold text-slate-900">{a.action}</span>{' '}
                              <span className="font-mono-num text-slate-700">({a.receiptId})</span> —{' '}
                              <span className="text-slate-700">{a.note}</span>
                            </div>
                            <div className="text-slate-500 font-mono-num">
                              {formatDateDisplay(a.date)} by {a.staffName}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {(state.voidAuditLogs || []).some((v) => v.loanId === activeFullLoan.id) && (
                  <div className="border border-rose-200 bg-rose-50/40 rounded-xl p-3.5 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wide text-rose-800">
                      Void &amp; Reversal Audit Trail
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {(state.voidAuditLogs || [])
                        .filter((v) => v.loanId === activeFullLoan.id)
                        .map((v) => (
                          <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 bg-white border border-rose-100 rounded-lg px-3 py-2">
                            <div>
                              <span className="font-mono-num font-bold text-rose-700">{v.id}</span> · Receipt{' '}
                              <span className="font-mono-num font-semibold">{v.receiptId}</span> ({formatINR(v.amount)}) —{' '}
                              <span className="text-slate-700">{v.reason}</span>
                            </div>
                            <div className="text-slate-500 font-mono-num">
                              {formatDateDisplay(v.voidedAt)} by {v.voidedBy}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {fullViewTab === 'ptp' && (
              <div className="space-y-4">
                <form onSubmit={handleAddPTP} className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Follow-up Date</label>
                    <input
                      type="date"
                      value={ptpForm.date}
                      onChange={(e) => setPtpForm({ ...ptpForm, date: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono-num text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Next Promise Date</label>
                    <input
                      type="date"
                      value={ptpForm.nextReminderDate}
                      onChange={(e) => setPtpForm({ ...ptpForm, nextReminderDate: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono-num text-xs"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Promise / Note *</label>
                    <input
                      type="text"
                      required
                      value={ptpForm.note}
                      onChange={(e) => setPtpForm({ ...ptpForm, note: e.target.value })}
                      placeholder="e.g. Promised to pay ₹1,500 by Friday evening"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#2563EB] text-white text-xs font-semibold rounded-lg hover:bg-blue-700 cursor-pointer"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>Log PTP</span>
                    </button>
                  </div>
                </form>

                <div className="space-y-2.5">
                  {(activeFullLoan.ptpLogs || []).length === 0 ? (
                    <div className="p-6 text-center text-slate-400 border border-slate-200 rounded-xl">
                      No PTP follow-ups logged yet.
                    </div>
                  ) : (
                    (activeFullLoan.ptpLogs || []).map((log) => (
                      <div key={log.id} className="border border-slate-200 rounded-xl p-3.5 flex items-start justify-between gap-3 bg-white">
                        <div>
                          <div className="font-semibold text-slate-900">{log.note}</div>
                          <div className="text-xs text-slate-500 mt-1">
                            Logged on {formatDateDisplay(log.date)} by {log.loggedBy}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="inline-block px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-xs font-mono-num font-semibold">
                            Remind: {formatDateDisplay(log.nextReminderDate)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Interactive Part-Payment & Foreclosure Calculator Modal */}
      <Modal
        open={Boolean(preCloseLoan)}
        onClose={() => setPreCloseLoan(null)}
        title={preCloseLoan ? `Part-Payment & Foreclosure Calculator — ${preCloseLoan.id}` : ''}
        subtitle="Compute remaining principal, accrued interest, rebates & submit to Approvals Hub or settle immediately"
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPreCloseLoan(null)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmitSettlementForApproval}
              className="px-4 py-2 text-[13.5px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg cursor-pointer"
            >
              Submit to Approvals Hub
            </button>
            <button
              type="submit"
              form="preclose-form"
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
            >
              {preCloseForm.settlementType === 'Foreclosure' ? 'Immediate Settle & Close' : 'Apply Part-Payment Now'}
            </button>
          </>
        }
      >
        {preCloseLoan && (
          <form id="preclose-form" onSubmit={handlePreCloseSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              {['Foreclosure', 'Part-Payment'].map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => recalcSettlement({ ...preCloseForm, settlementType: tp })}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    preCloseForm.settlementType === tp
                      ? 'bg-white text-[#2563EB] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tp === 'Foreclosure' ? 'Full Foreclosure' : 'Principal Part-Payment'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 font-mono-num">
              <div>
                <div className="text-xs text-slate-500 font-sans">Remaining Principal</div>
                <div className="text-base font-bold text-slate-900">{formatINR(preCloseForm.principalBalance)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 font-sans">Accrued / Overdue Int</div>
                <div className="text-base font-bold text-purple-700">{formatINR(preCloseForm.accruedInterest)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 font-sans">Overdue Penalty</div>
                <div className="text-base font-bold text-rose-600">{formatINR(preCloseForm.penaltyDue)}</div>
              </div>
            </div>

            {preCloseForm.settlementType === 'Part-Payment' && (
              <div>
                <label className="block font-medium text-slate-700 mb-1">Principal Reduction Amount (₹)</label>
                <input
                  type="number"
                  min={100}
                  max={preCloseForm.principalBalance}
                  value={preCloseForm.principalReduction}
                  onChange={(e) =>
                    recalcSettlement({ ...preCloseForm, principalReduction: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num font-bold"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Interest Rebate (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={preCloseForm.rebateAmount}
                  onChange={(e) => recalcSettlement({ ...preCloseForm, rebateAmount: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Penalty Waiver (₹)</label>
                <input
                  type="number"
                  min={0}
                  max={preCloseForm.penaltyDue}
                  value={preCloseForm.penaltyWaiver}
                  onChange={(e) => recalcSettlement({ ...preCloseForm, penaltyWaiver: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Payment Mode</label>
                <select
                  value={preCloseForm.paymentMode}
                  onChange={(e) => setPreCloseForm({ ...preCloseForm, paymentMode: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Cash">Cash</option>
                  <option value="Bank">Bank</option>
                  <option value="UPI">UPI</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center bg-emerald-50/70 border border-emerald-200 rounded-xl p-4">
              <div>
                <div className="text-xs font-semibold text-emerald-800 uppercase">Net Settlement Payable</div>
                <input
                  type="number"
                  required
                  value={preCloseForm.settlementAmount}
                  onChange={(e) => setPreCloseForm({ ...preCloseForm, settlementAmount: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 border border-emerald-300 rounded-lg bg-white font-mono-num text-lg font-extrabold text-emerald-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Settlement Remarks</label>
                <input
                  type="text"
                  value={preCloseForm.remarks}
                  onChange={(e) => setPreCloseForm({ ...preCloseForm, remarks: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs"
                />
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Top-Up / Renewal Loan Modal */}
      <Modal
        open={Boolean(renewLoan)}
        onClose={() => setRenewLoan(null)}
        title={renewLoan ? `Top-Up / Renew Loan — ${renewLoan.id}` : ''}
        subtitle="Settle remaining loan balance and open a linked renewal loan in one click"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRenewLoan(null)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="renew-loan-form"
              className="px-5 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Confirm Top-Up &amp; Disburse
            </button>
          </>
        }
      >
        {renewLoan && (() => {
          const oldMetrics = getLoanMetrics(renewLoan);
          const adjAmt = renewForm.adjustOutstanding ? oldMetrics.preClosureAmount : 0;
          const previewPlan = generateLoanPlan(renewForm);
          const netCashToCustomer = Math.max(0, previewPlan.disbursedAmount - adjAmt);
          return (
            <form id="renew-loan-form" onSubmit={handleRenewSubmit} className="space-y-4 text-[13.5px]">
              <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 space-y-1.5 font-mono-num">
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Closing Old Loan ({renewLoan.id}):</span>
                  <span className="font-bold text-rose-600">{formatINR(oldMetrics.preClosureAmount)}</span>
                </div>
                <label className="flex items-center gap-2 font-sans text-xs font-semibold text-slate-800 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={renewForm.adjustOutstanding}
                    onChange={(e) => setRenewForm({ ...renewForm, adjustOutstanding: e.target.checked })}
                    className="w-4 h-4 accent-[#2563EB]"
                  />
                  <span>Adjust old outstanding from new Top-Up disbursement</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">New Loan Engine</label>
                  <select
                    value={renewForm.loanType}
                    onChange={(e) => {
                      const lt = e.target.value;
                      const defs = getDefaultsForType(lt);
                      setRenewForm({
                        ...renewForm,
                        loanType: lt,
                        interestMode: defs.interestMode,
                        interestRate: defs.interestRate,
                        tenure: defs.tenure,
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {enabledLoanTypes.map((lt) => (
                      <option key={lt} value={lt}>{lt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">New Principal (₹) *</label>
                  <input
                    type="number"
                    min={1000}
                    required
                    value={renewForm.principal}
                    onChange={(e) => setRenewForm({ ...renewForm, principal: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Rate (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={renewForm.interestRate}
                    onChange={(e) => setRenewForm({ ...renewForm, interestRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tenure</label>
                  <input
                    type="number"
                    min={1}
                    value={renewForm.tenure}
                    onChange={(e) => setRenewForm({ ...renewForm, tenure: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Mode</label>
                  <select
                    value={renewForm.disbursementMode}
                    onChange={(e) => setRenewForm({ ...renewForm, disbursementMode: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank">Bank</option>
                    <option value="UPI">UPI</option>
                  </select>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono-num space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">New Installment:</span>
                  <span className="font-bold text-[#2563EB]">{formatINR(previewPlan.installmentAmount)}</span>
                </div>
                <div className="flex justify-between text-sm pt-1 border-t border-slate-200">
                  <span className="font-sans font-bold text-slate-800">Net Take-Home Cash:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(netCashToCustomer)}</span>
                </div>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Loan Branch Transfer Modal */}
      <Modal
        open={Boolean(transferLoanModal)}
        onClose={() => setTransferLoanModal(null)}
        title={transferLoanModal ? `Transfer Loan Portfolio — ${transferLoanModal.id}` : ''}
        subtitle="Move loan account to another branch and collection route with audit trail"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setTransferLoanModal(null)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="transfer-loan-form"
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Confirm Transfer
            </button>
          </>
        }
      >
        <form id="transfer-loan-form" onSubmit={handleTransferLoanSubmit} className="space-y-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Target Branch *</label>
            <select
              value={transferLoanForm.targetBranchId}
              onChange={(e) => {
                const brId = e.target.value;
                const ln = state.lines.find((l) => l.branchId === brId) || state.lines[0];
                setTransferLoanForm({ ...transferLoanForm, targetBranchId: brId, targetLineId: ln?.id || '' });
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
            >
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Target Line *</label>
            <select
              value={transferLoanForm.targetLineId}
              onChange={(e) => setTransferLoanForm({ ...transferLoanForm, targetLineId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
            >
              {state.lines.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Transfer Reason</label>
            <input
              type="text"
              value={transferLoanForm.reason}
              onChange={(e) => setTransferLoanForm({ ...transferLoanForm, reason: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>

      <PromissoryNoticeModal
        loan={noticeModal?.loan || null}
        initialMode={noticeModal?.mode || 'promissory'}
        onClose={() => setNoticeModal(null)}
      />

      <LoanApplicationPrintModal loan={printAppLoan} onClose={() => setPrintAppLoan(null)} />

      <MiniPassbookModal
        loan={miniPassbookLoanId ? state.loans.find((x) => x.id === miniPassbookLoanId) || null : null}
        onClose={() => setMiniPassbookLoanId(null)}
      />

      <CollectPaymentModal
        open={Boolean(quickCollectLoanId)}
        loanId={quickCollectLoanId}
        initialSelectedInstallmentNo={quickCollectInstallmentNo}
        allowLoanSwitch={false}
        onClose={() => {
          setQuickCollectLoanId(null);
          setQuickCollectInstallmentNo(null);
        }}
        onSuccess={(rcp) => {
          if (rcp && !rcp.queuedOffline && !rcp.queued) {
            setActiveReceipt(rcp);
          }
        }}
      />

      <ReceiptPrintModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />

      {/* Void Receipt Modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={voidTarget ? `Void Receipt — ${voidTarget.id}` : ''}
        subtitle="Posts a reversal entry in Accounts & Audit Log (or routes to Maker–Checker Approvals)"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setVoidTarget(null)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="loan-void-receipt-form"
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
            >
              {authUser?.role === 'SuperAdmin' ? 'Confirm Void' : 'Submit Void Request'}
            </button>
          </>
        }
      >
        <form
          id="loan-void-receipt-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!voidTarget || !voidReason.trim()) return;
            voidReceipt({
              receiptId: voidTarget.id,
              reason: voidReason.trim(),
              managerPin: voidPin.trim(),
            });
            setVoidTarget(null);
          }}
          className="space-y-3"
        >
          <div>
            <label className="block font-medium text-slate-700 mb-1">Reason for Voiding *</label>
            <input
              type="text"
              required
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="e.g. Wrong loan ID selected or bounced UPI"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          {authUser?.role !== 'SuperAdmin' && (
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Manager PIN (leave blank to route to Approvals Hub)
              </label>
              <input
                type="password"
                value={voidPin}
                onChange={(e) => setVoidPin(e.target.value)}
                placeholder="Enter manager PIN"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
