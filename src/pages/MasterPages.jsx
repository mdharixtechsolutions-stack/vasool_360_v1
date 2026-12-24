import React, { useEffect, useMemo, useState } from 'react';
import {
  Edit2,
  Trash2,
  Power,
  Building2,
  Route,
  Coins,
  MapPin,
  ArrowUp,
  ArrowDown,
  Navigation,
  Save,
  GripVertical,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { ActionMenu, ActiveFilterBanner, EmptyState, Modal, PageHeader, StatusIndicator } from '../components/CommonUI.jsx';
import { formatDateDisplay, formatINR, getTodayISO } from '../utils/formatters.js';
import { doesLineMatchLoanType, LOAN_TYPES, normalizeLoanTypeFilter } from '../utils/loanCalculator.js';
import { getNameSuggestions, NAME_SCRIPT_MAPS, transliterateName } from '../utils/nameTransliteration.js';

export function BranchMasterPage() {
  const { state, addBranch, updateBranch, deleteBranch, t } = useApp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [branchNameLanguage, setBranchNameLanguage] = useState('ta');
  const [branchNameDraft, setBranchNameDraft] = useState('');
  const [branchNameSuggestions, setBranchNameSuggestions] = useState([]);
  const [form, setForm] = useState({ name: '', code: '', address: '', contact: '', status: 'Active' });

  const filtered = useMemo(() => {
    return (state.branches || []).filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      const q = search.toLowerCase();
      return (
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q)
      );
    });
  }, [state.branches, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setBranchNameLanguage('ta');
    setBranchNameDraft('');
    setBranchNameSuggestions([]);
    setForm({ name: '', code: '', address: '', contact: '', status: 'Active' });
    setModalOpen(true);
  };

  const openEdit = (branch) => {
    setEditing(branch);
    const branchScript = Object.entries(NAME_SCRIPT_MAPS).find(([, script]) => script.range.test(branch.name || ''))?.[0];
    setBranchNameLanguage(branchScript || 'en');
    setBranchNameDraft(branch.name || '');
    setBranchNameSuggestions([]);
    setForm({
      name: branch.name,
      code: branch.code,
      address: branch.address,
      contact: branch.contact,
      status: branch.status,
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (editing) updateBranch(editing.id, form);
    else addBranch(form);
    setModalOpen(false);
  };

  return (
    <div>
      <PageHeader
        title={t('branchMaster')}
        subtitle="Manage operating branches, codes, and branch status"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search branch name, code, or city..."
        primaryActionLabel={t('create')}
        onPrimaryAction={openCreate}
        filters={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="ALL">All Status</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        }
      />

      <div className="glass-panel rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No branches found"
            description="Create a branch to organize lines, staff, and loan portfolios."
            actionLabel="Create Branch"
            onAction={openCreate}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="text-left px-4 py-3">Branch ID</th>
                  <th className="text-left px-4 py-3">Branch Name</th>
                  <th className="text-left px-4 py-3">Code</th>
                  <th className="text-left px-4 py-3">Address</th>
                  <th className="text-left px-4 py-3">Contact</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono-num font-semibold text-slate-700">{b.id}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{b.name}</td>
                    <td className="px-4 py-3 font-mono-num text-slate-600">{b.code}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">{b.address}</td>
                    <td className="px-4 py-3 font-mono-num text-slate-700">{b.contact}</td>
                    <td className="px-4 py-3"><StatusIndicator status={b.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <ActionMenu
                        items={[
                          { label: 'Edit Branch', icon: Edit2, onClick: () => openEdit(b) },
                          {
                            label: b.status === 'Active' ? 'Mark Inactive' : 'Mark Active',
                            icon: Power,
                            onClick: () => updateBranch(b.id, { status: b.status === 'Active' ? 'Inactive' : 'Active' }),
                          },
                          { label: 'Delete Branch', icon: Trash2, danger: true, onClick: () => deleteBranch(b.id) },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Branch (${editing.id})` : 'Create New Branch'}
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button type="submit" form="branch-form" className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer">
              {editing ? 'Save Changes' : 'Create Branch'}
            </button>
          </>
        }
      >
        <form id="branch-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor="branch-name" className="font-medium text-slate-700">Branch Name *</label>
                <select
                  aria-label="Branch name language"
                  value={branchNameLanguage}
                  onChange={(e) => {
                    const nextLanguage = e.target.value;
                    const sourceName = branchNameDraft || form.name;
                    setBranchNameLanguage(nextLanguage);
                    setBranchNameDraft(sourceName);
                    setBranchNameSuggestions([]);
                    setForm((prev) => ({
                      ...prev,
                      name: NAME_SCRIPT_MAPS[nextLanguage]
                        ? transliterateName(sourceName, nextLanguage)
                        : sourceName,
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
                id="branch-name"
                type="text"
                required
                lang={branchNameLanguage}
                value={form.name}
                onChange={(e) => {
                  const inputValue = e.target.value;
                  setBranchNameDraft(inputValue);
                  setForm((prev) => ({
                    ...prev,
                    name: NAME_SCRIPT_MAPS[branchNameLanguage]
                      ? transliterateName(inputValue, branchNameLanguage)
                      : inputValue,
                  }));
                  setBranchNameSuggestions([]);
                }}
                onKeyDown={(e) => {
                  if (!NAME_SCRIPT_MAPS[branchNameLanguage]) return;
                  if (e.key === 'Backspace' || e.key === 'Delete') {
                    e.preventDefault();
                    const nextSource = e.ctrlKey || e.metaKey ? '' : branchNameDraft.slice(0, -1);
                    setBranchNameDraft(nextSource);
                    setForm((prev) => ({ ...prev, name: transliterateName(nextSource, branchNameLanguage) }));
                    setBranchNameSuggestions([]);
                  } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                    e.preventDefault();
                    const nextSource = `${branchNameDraft}${e.key}`;
                    setBranchNameDraft(nextSource);
                    setForm((prev) => ({ ...prev, name: transliterateName(nextSource, branchNameLanguage) }));
                    setBranchNameSuggestions([]);
                  }
                }}
                onPaste={(e) => {
                  if (!NAME_SCRIPT_MAPS[branchNameLanguage]) return;
                  e.preventDefault();
                  const nextSource = `${branchNameDraft}${e.clipboardData.getData('text')}`;
                  setBranchNameDraft(nextSource);
                  setForm((prev) => ({ ...prev, name: transliterateName(nextSource, branchNameLanguage) }));
                  setBranchNameSuggestions([]);
                }}
                onBlur={() => {
                  if (NAME_SCRIPT_MAPS[branchNameLanguage]) {
                    setBranchNameSuggestions(getNameSuggestions(branchNameDraft, form.name, branchNameLanguage));
                  }
                }}
                placeholder="e.g. Salem Fairlands"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
              {NAME_SCRIPT_MAPS[branchNameLanguage] && (
                <p className="mt-1 text-xs text-slate-500">English letters type pannumbodhe selected language script-la varum. Save panna munnadi spelling check pannunga.</p>
              )}
              {branchNameSuggestions.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-2" aria-label="Branch name spelling suggestions">
                  <span className="text-xs text-slate-500">Suggested spellings:</span>
                  {branchNameSuggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        setForm((prev) => ({ ...prev, name: suggestion }));
                        setBranchNameSuggestions([]);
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
              <label className="block font-medium text-slate-700 mb-1">Branch Code *</label>
              <input type="text" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="e.g. SLM-04" className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Contact Mobile *</label>
              <input type="text" required value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Full Address *</label>
            <textarea rows={2} required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function LineMasterPage() {
  const { state, enabledLoanTypes, addLine, updateLine, deleteLine, t } = useApp();
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [freqFilter, setFreqFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [routeLanguage, setRouteLanguage] = useState('ta');
  const [routeNameDraft, setRouteNameDraft] = useState('');
  const [routeNameSuggestions, setRouteNameSuggestions] = useState([]);

  const enabledFrequencies = useMemo(() => {
    const freqs = [];
    if (enabledLoanTypes.includes(LOAN_TYPES.DAILY)) freqs.push('Daily');
    if (enabledLoanTypes.includes(LOAN_TYPES.WEEKLY)) freqs.push('Weekly');
    if (enabledLoanTypes.includes(LOAN_TYPES.BIWEEKLY)) freqs.push('Biweekly');
    if (
      enabledLoanTypes.includes(LOAN_TYPES.MONTHLY_EMI) ||
      enabledLoanTypes.includes(LOAN_TYPES.MONTHLY_INT)
    ) {
      freqs.push('Monthly');
    }
    return freqs.length > 0 ? freqs : ['Daily'];
  }, [enabledLoanTypes]);

  useEffect(() => {
    if (freqFilter !== 'ALL' && !enabledFrequencies.includes(freqFilter)) {
      setFreqFilter('ALL');
    }
  }, [freqFilter, enabledFrequencies]);

  const [form, setForm] = useState({
    name: '',
    branchId: state.branches[0]?.id || '',
    frequency: enabledFrequencies[0] || 'Daily',
    staffId: state.staff[0]?.id || '',
    status: 'Active',
  });

  const filtered = useMemo(() => {
    return (state.lines || []).filter((l) => {
      if (branchFilter !== 'ALL' && l.branchId !== branchFilter) return false;
      if (freqFilter !== 'ALL' && l.frequency !== freqFilter) return false;
      return l.name.toLowerCase().includes(search.toLowerCase());
    });
  }, [state.lines, search, branchFilter, freqFilter]);

  const openCreate = () => {
    setEditing(null);
    setRouteLanguage('ta');
    setRouteNameDraft('');
    setRouteNameSuggestions([]);
    setForm({
      name: '',
      branchId: state.branches[0]?.id || '',
      frequency: enabledFrequencies[0] || 'Daily',
      staffId: state.staff[0]?.id || '',
      status: 'Active',
    });
    setModalOpen(true);
  };

  const openEdit = (line) => {
    setEditing(line);
    const lineScript = Object.entries(NAME_SCRIPT_MAPS).find(([, script]) => script.range.test(line.name || ''))?.[0];
    setRouteLanguage(lineScript || 'en');
    setRouteNameDraft(line.name || '');
    setRouteNameSuggestions([]);
    setForm({ name: line.name, branchId: line.branchId, frequency: line.frequency, staffId: line.staffId, status: line.status });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (editing) updateLine(editing.id, form);
    else addLine(form);
    setModalOpen(false);
  };

  return (
    <div>
      <PageHeader
        title={t('lineMaster')}
        subtitle="Configure collection routes, frequencies, and assigned agents"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search line / route name..."
        primaryActionLabel={t('create')}
        onPrimaryAction={openCreate}
        filters={
          <div className="flex items-center gap-2.5">
            <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700">
              <option value="ALL">All Branches</option>
              {state.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select value={freqFilter} onChange={(e) => setFreqFilter(e.target.value)} className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700">
              <option value="ALL">All Frequencies</option>
              {enabledFrequencies.map((fq) => (
                <option key={fq} value={fq}>{fq}</option>
              ))}
            </select>
          </div>
        }
      />

      <div className="glass-panel rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={Route} title="No lines configured" description="Create collection lines and map them to branches and field agents." actionLabel="Create Line" onAction={openCreate} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="text-left px-4 py-3">Line ID</th>
                  <th className="text-left px-4 py-3">Line / Route Name</th>
                  <th className="text-left px-4 py-3">Mapped Branch</th>
                  <th className="text-left px-4 py-3">Frequency</th>
                  <th className="text-left px-4 py-3">Assigned Staff / Agent</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((l) => {
                  const br = state.branches.find((b) => b.id === l.branchId);
                  const st = state.staff.find((s) => s.id === l.staffId);
                  return (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono-num font-semibold text-slate-700">{l.id}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{l.name}</td>
                      <td className="px-4 py-3 text-slate-600">{br?.name || l.branchId}</td>
                      <td className="px-4 py-3 text-slate-700 font-medium">{l.frequency}</td>
                      <td className="px-4 py-3 text-slate-700">{st?.name || 'Unassigned'}</td>
                      <td className="px-4 py-3"><StatusIndicator status={l.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <ActionMenu
                          items={[
                            { label: 'Edit Line', icon: Edit2, onClick: () => openEdit(l) },
                            { label: 'Delete Line', icon: Trash2, danger: true, onClick: () => deleteLine(l.id) },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Line (${editing.id})` : 'Create Collection Line'}
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button type="submit" form="line-form" className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer">
              {editing ? 'Save Changes' : 'Create Line'}
            </button>
          </>
        }
      >
        <form id="line-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="line-route-name" className="font-medium text-slate-700">Line / Route Name *</label>
              <select
                aria-label="Route name language"
                value={routeLanguage}
                onChange={(e) => {
                  const nextLanguage = e.target.value;
                  const sourceName = routeNameDraft || form.name;
                  setRouteLanguage(nextLanguage);
                  setRouteNameDraft(sourceName);
                  setRouteNameSuggestions([]);
                  setForm((prev) => ({
                    ...prev,
                    name: NAME_SCRIPT_MAPS[nextLanguage]
                      ? transliterateName(sourceName, nextLanguage)
                      : sourceName,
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
              id="line-route-name"
              type="text"
              required
              lang={routeLanguage}
              value={form.name}
              onChange={(e) => {
                const inputValue = e.target.value;
                setRouteNameDraft(inputValue);
                setForm((prev) => ({
                  ...prev,
                  name: NAME_SCRIPT_MAPS[routeLanguage]
                    ? transliterateName(inputValue, routeLanguage)
                    : inputValue,
                }));
                setRouteNameSuggestions([]);
              }}
              onKeyDown={(e) => {
                if (!NAME_SCRIPT_MAPS[routeLanguage]) return;
                if (e.key === 'Backspace' || e.key === 'Delete') {
                  e.preventDefault();
                  const nextSource = e.ctrlKey || e.metaKey ? '' : routeNameDraft.slice(0, -1);
                  setRouteNameDraft(nextSource);
                  setForm((prev) => ({ ...prev, name: transliterateName(nextSource, routeLanguage) }));
                  setRouteNameSuggestions([]);
                } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                  e.preventDefault();
                  const nextSource = `${routeNameDraft}${e.key}`;
                  setRouteNameDraft(nextSource);
                  setForm((prev) => ({ ...prev, name: transliterateName(nextSource, routeLanguage) }));
                  setRouteNameSuggestions([]);
                }
              }}
              onPaste={(e) => {
                if (!NAME_SCRIPT_MAPS[routeLanguage]) return;
                e.preventDefault();
                const nextSource = `${routeNameDraft}${e.clipboardData.getData('text')}`;
                setRouteNameDraft(nextSource);
                setForm((prev) => ({ ...prev, name: transliterateName(nextSource, routeLanguage) }));
                setRouteNameSuggestions([]);
              }}
              onBlur={() => {
                if (NAME_SCRIPT_MAPS[routeLanguage]) {
                  setRouteNameSuggestions(getNameSuggestions(routeNameDraft, form.name, routeLanguage));
                }
              }}
              placeholder="e.g. Mylapore Evening Daily"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
            {NAME_SCRIPT_MAPS[routeLanguage] && (
              <p className="mt-1 text-xs text-slate-500">English letters type pannumbodhe selected language script-la varum. Save panna munnadi spelling check pannunga.</p>
            )}
            {routeNameSuggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-2" aria-label="Route name spelling suggestions">
                <span className="text-xs text-slate-500">Suggested spellings:</span>
                {routeNameSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({ ...prev, name: suggestion }));
                      setRouteNameSuggestions([]);
                    }}
                    className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Mapped Branch *</label>
              <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                {state.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Collection Frequency *</label>
              <select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                {Array.from(new Set([...enabledFrequencies, ...(editing?.frequency ? [editing.frequency] : [])])).map((fq) => (
                  <option key={fq} value={fq}>{fq}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Assigned Staff / Agent *</label>
              <select value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                {state.staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// =========================================================================
// Master -> Line Route Point (Google Maps Route Sequencing & GPS Planner)
// =========================================================================
function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function LineRoutePointPage() {
  const { state, updateLineRouteOrder, showToast, t } = useApp();
  const [selectedLineId, setSelectedLineId] = useState(state.lines[0]?.id || 'LN-01');
  const [dragIndex, setDragIndex] = useState(null);

  const lineCustomers = useMemo(() => {
    return (state.customers || []).filter((c) => c.lineId === selectedLineId);
  }, [state.customers, selectedLineId]);

  const computeOrderedStops = () => {
    const savedIds = state.lineRouteOrders?.[selectedLineId] || [];
    const custMap = new Map(lineCustomers.map((c) => [c.id, c]));
    const ordered = [];
    savedIds.forEach((id) => {
      if (custMap.has(id)) {
        ordered.push(custMap.get(id));
        custMap.delete(id);
      }
    });
    custMap.forEach((c) => ordered.push(c));
    return ordered;
  };

  const [stops, setStops] = useState(() => computeOrderedStops());

  useEffect(() => {
    setStops(computeOrderedStops());
  }, [selectedLineId, state.customers, state.lineRouteOrders]);

  const moveStop = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= stops.length) return;
    const next = [...stops];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setStops(next);
  };

  const handleDrop = (targetIdx) => {
    if (dragIndex === null || dragIndex === targetIdx) return;
    const next = [...stops];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIdx, 0, moved);
    setStops(next);
    setDragIndex(null);
  };

  const handleSaveSequence = () => {
    updateLineRouteOrder(
      selectedLineId,
      stops.map((s) => s.id)
    );
  };

  const validGpsStops = stops.filter((s) => s.lat && s.lng && !Number.isNaN(Number(s.lat)) && !Number.isNaN(Number(s.lng)));

  const totalRouteKm = useMemo(() => {
    let km = 0;
    for (let i = 1; i < validGpsStops.length; i++) {
      km += haversineKm(
        Number(validGpsStops[i - 1].lat),
        Number(validGpsStops[i - 1].lng),
        Number(validGpsStops[i].lat),
        Number(validGpsStops[i].lng)
      );
    }
    return km;
  }, [validGpsStops]);

  const googleMapsRouteUrl = useMemo(() => {
    if (validGpsStops.length === 0) return null;
    if (validGpsStops.length === 1) {
      return `https://www.google.com/maps/search/?api=1&query=${validGpsStops[0].lat},${validGpsStops[0].lng}`;
    }
    return `https://www.google.com/maps/dir/${validGpsStops.map((s) => `${s.lat},${s.lng}`).join('/')}`;
  }, [validGpsStops]);

  // Normalized SVG map plot coordinates
  const mapPoints = useMemo(() => {
    if (validGpsStops.length === 0) return [];
    const lats = validGpsStops.map((s) => Number(s.lat));
    const lngs = validGpsStops.map((s) => Number(s.lng));
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latSpan = maxLat - minLat || 0.01;
    const lngSpan = maxLng - minLng || 0.01;

    return validGpsStops.map((s, idx) => {
      const nx = 60 + ((Number(s.lng) - minLng) / lngSpan) * 380;
      const ny = 240 - ((Number(s.lat) - minLat) / latSpan) * 190;
      return { cust: s, stopNo: idx + 1, x: nx, y: ny };
    });
  }, [validGpsStops]);

  const selectedLine = state.lines.find((l) => l.id === selectedLineId);
  const assignedAgent = state.staff.find((s) => s.id === selectedLine?.staffId);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('lineRoutePoint')}
        subtitle="Drag & drop or reorder customer visit stops (#1 → #2 → #3) and launch multi-stop Google Maps navigation"
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSaveSequence}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Route Order</span>
            </button>
            {googleMapsRouteUrl && (
              <a
                href={googleMapsRouteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[13.5px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
              >
                <Navigation className="w-4 h-4" />
                <span>Open in Google Maps ({validGpsStops.length} Stops)</span>
              </a>
            )}
          </div>
        }
        filters={
          <div className="flex flex-wrap items-center gap-4 w-full justify-between">
            <div className="flex items-center gap-2.5">
              <label className="text-[13.5px] font-semibold text-slate-700">Select Collection Line:</label>
              <select
                value={selectedLineId}
                onChange={(e) => setSelectedLineId(e.target.value)}
                className="px-3.5 py-2 text-[14px] font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              >
                {state.lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.frequency})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-5 text-[13.5px] text-slate-600">
              <span>Agent: <strong className="text-slate-900">{assignedAgent?.name || 'Unassigned'}</strong></span>
              <span>Total Stops: <strong className="font-mono-num text-[#2563EB]">{stops.length}</strong></span>
              <span>Est. Beat Distance: <strong className="font-mono-num text-emerald-700">{totalRouteKm.toFixed(2)} km</strong></span>
            </div>
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Interactive Reorderable Route Stops List */}
        <div className="xl:col-span-6 glass-panel rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Ordered Visit Sequence (Drag or Move)</h2>
            <span className="text-xs text-slate-500">Syncs to Mobile Staff App</span>
          </div>

          {stops.length === 0 ? (
            <EmptyState
              icon={MapPin}
              title="No customers mapped to this line"
              description="Assign customers to this collection line to plan GPS route stops."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {stops.map((c, idx) => (
                <div
                  key={c.id}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDrop(idx)}
                  className={`flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50 transition-colors cursor-grab ${
                    dragIndex === idx ? 'bg-blue-50/70' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                    <div className="w-8 h-8 rounded-full bg-[#2563EB] text-white font-mono-num font-bold text-xs flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {c.name} <span className="text-xs font-mono-num text-[#2563EB] font-semibold">({c.id})</span>
                      </div>
                      <div className="text-xs text-slate-500 truncate">{c.address}</div>
                      <div className="text-xs font-mono-num text-slate-400 mt-0.5">
                        {c.lat && c.lng ? `GPS: ${c.lat}, ${c.lng}` : 'GPS coordinates missing'} · Mob: {c.mobile}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {c.lat && c.lng && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open pin in Google Maps"
                        className="p-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg mr-1"
                      >
                        <MapPin className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveStop(idx, -1)}
                      className="p-1.5 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move Up"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === stops.length - 1}
                      onClick={() => moveStop(idx, 1)}
                      className="p-1.5 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move Down"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: GPS Route Plotter Map Visualizer */}
        <div className="xl:col-span-6 glass-panel rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">GPS Route Sequence Visualizer</h2>
              <p className="text-xs text-slate-500">Live coordinate map showing Stop #1 → Stop #{validGpsStops.length}</p>
            </div>
            {googleMapsRouteUrl && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(googleMapsRouteUrl);
                  showToast('Google Maps multi-stop route URL copied');
                }}
                className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                Copy Route Link
              </button>
            )}
          </div>

          <div className="flex-1 min-h-[290px] bg-[#EEF4FF] border border-blue-200 rounded-xl relative overflow-hidden flex items-center justify-center">
            {mapPoints.length === 0 ? (
              <div className="text-xs text-slate-500 text-center p-6">
                No GPS coordinates tagged on customers in this line yet.
              </div>
            ) : (
              <svg viewBox="0 0 500 280" className="w-full h-full">
                {/* Map Grid */}
                <defs>
                  <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
                    <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#DCE7FA" strokeWidth="1" />
                  </pattern>
                </defs>
                <rect width="500" height="280" fill="url(#grid)" />

                {/* Connecting Path */}
                {mapPoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="3"
                    strokeDasharray="7 5"
                    points={mapPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                )}

                {/* Stop Pins */}
                {mapPoints.map((pt) => (
                  <g key={pt.cust.id}>
                    <circle cx={pt.x} cy={pt.y} r="15" fill={pt.stopNo === 1 ? '#10B981' : '#2563EB'} stroke="#FFFFFF" strokeWidth="3" />
                    <text
                      x={pt.x}
                      y={pt.y + 4}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="11"
                      fontWeight="bold"
                    >
                      {pt.stopNo}
                    </text>
                    <rect
                      x={Math.min(355, Math.max(8, pt.x - 55))}
                      y={pt.y + 19}
                      width="120"
                      height="20"
                      rx="5"
                      fill="#FFFFFF"
                      stroke="#CBD5E1"
                    />
                    <text
                      x={Math.min(415, Math.max(68, pt.x + 5))}
                      y={pt.y + 32}
                      textAnchor="middle"
                      fill="#0F172A"
                      fontSize="10"
                      fontWeight="600"
                    >
                      {pt.cust.name.slice(0, 16)}
                    </text>
                  </g>
                ))}
              </svg>
            )}
          </div>
        </div>
      </div>

      {/* Web vs Mobile GPS Architecture Boundary & Live GPS Audit Feed */}
      <div className="glass-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200/80">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Live GPS Audit Map &amp; Web vs Mobile Geo-Fence Architecture
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              <strong>Web Console:</strong> Captures single-moment GPS snapshot on Customer KYC, Login &amp; Collection receipt save with Google Maps pin audit.{' '}
              <strong>React Native Mobile APK:</strong> Runs continuous background GPS tracking &amp; strict geo-fence radius lock on route.
            </p>
          </div>
          <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1 rounded-lg">
            Web Audit Mode · Mobile APK Geo-Fence Ready
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="text-left px-3 py-2">Receipt / Event</th>
                <th className="text-left px-3 py-2">Staff / Agent</th>
                <th className="text-left px-3 py-2">Loan / Branch</th>
                <th className="text-left px-3 py-2">Captured Coordinates</th>
                <th className="text-left px-3 py-2">Timestamp</th>
                <th className="text-right px-3 py-2">Map Pin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(state.collections || [])
                .filter((c) => c.gpsLat && c.gpsLng)
                .slice(0, 6)
                .map((c) => {
                  const st = state.staff.find((s) => s.id === c.staffId);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-mono-num font-bold text-[#2563EB]">{c.id}</td>
                      <td className="px-3 py-2 font-medium text-slate-800">{st?.name || c.staffId}</td>
                      <td className="px-3 py-2 font-mono-num text-slate-600">{c.loanId} · {c.lineId}</td>
                      <td className="px-3 py-2 font-mono-num text-emerald-700 font-semibold">
                        {c.gpsLat}, {c.gpsLng}
                      </td>
                      <td className="px-3 py-2 font-mono-num text-slate-500">{c.gpsCapturedAt || c.date}</td>
                      <td className="px-3 py-2 text-right">
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${c.gpsLat},${c.gpsLng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Verify Pin</span>
                        </a>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function LineInvestEntryPage() {
  const { state, enabledLoanTypes, addLineInvestment, deleteLineInvestment, navFilter, clearNavFilter, t } = useApp();
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [lineFilter, setLineFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (navFilter?.nonce > 0) {
      setTypeFilter(normalizeLoanTypeFilter(navFilter.loanType) || 'ALL');
      setBranchFilter(navFilter.branchId || 'ALL');
      setLineFilter('ALL');
    }
  }, [navFilter]);

  const [form, setForm] = useState({
    date: getTodayISO(),
    lineId: state.lines[0]?.id || '',
    staffId: state.lines[0]?.staffId || state.staff[0]?.id || '',
    entryType: 'Invest',
    amount: 25000,
    paymentMode: 'Cash',
    remarks: '',
  });

  const lineSummaries = useMemo(() => {
    return (state.lines || [])
      .filter((ln) => {
        if (branchFilter !== 'ALL' && ln.branchId !== branchFilter) return false;
        if (lineFilter !== 'ALL' && ln.id !== lineFilter) return false;
        if (typeFilter !== 'ALL' && !doesLineMatchLoanType(ln, state.loans, typeFilter)) return false;
        return true;
      })
      .map((ln) => {
        const invs = (state.lineInvestments || []).filter((i) => i.lineId === ln.id);
        const investedCapital = invs.filter((i) => i.entryType === 'Invest').reduce((s, i) => s + Number(i.amount || 0), 0);
        const manualIncome = invs.filter((i) => i.entryType === 'Line Income').reduce((s, i) => s + Number(i.amount || 0), 0);
        const lineExpenses = invs.filter((i) => i.entryType === 'Line Expense').reduce((s, i) => s + Number(i.amount || 0), 0);

        const lineLoans = (state.loans || []).filter(
          (l) => l.lineId === ln.id && (typeFilter === 'ALL' || l.loanType === typeFilter)
        );
        const lineLoanIdSet = new Set(lineLoans.map((l) => l.id));
        const disbursedFromLine = lineLoans.reduce((s, l) => s + Number(l.disbursedAmount || 0), 0);
        const docIncome = lineLoans.reduce((s, l) => s + Number(l.docCharges || 0), 0);
        const collectedOnLine = (state.collections || [])
          .filter((c) => c.lineId === ln.id && !c.isVoided && (typeFilter === 'ALL' || lineLoanIdSet.has(c.loanId)))
          .reduce((s, c) => s + Number(c.paidAmount || 0) + Number(c.penaltyAmount || 0), 0);

        const lineIncome = manualIncome + docIncome + collectedOnLine;
        const availableBalance = investedCapital + lineIncome - disbursedFromLine - lineExpenses;
        const staffMem = state.staff.find((st) => st.id === ln.staffId);
        const branch = state.branches.find((b) => b.id === ln.branchId);

        return {
          line: ln,
          branch,
          staffMem,
          investedCapital,
          disbursedFromLine,
          lineIncome,
          lineExpenses,
          availableBalance,
        };
      });
  }, [state.lines, state.lineInvestments, state.loans, state.collections, state.staff, state.branches, branchFilter, typeFilter, lineFilter]);

  const filteredEntries = useMemo(() => {
    const lineMap = new Map((state.lines || []).map((ln) => [ln.id, ln]));
    return (state.lineInvestments || []).filter((e) => {
      if (branchFilter !== 'ALL' && e.branchId !== branchFilter) return false;
      if (lineFilter !== 'ALL' && e.lineId !== lineFilter) return false;
      if (typeFilter !== 'ALL') {
        const ln = lineMap.get(e.lineId);
        if (!doesLineMatchLoanType(ln, state.loans, typeFilter)) return false;
      }
      const q = search.toLowerCase();
      return (
        e.id.toLowerCase().includes(q) ||
        e.entryType.toLowerCase().includes(q) ||
        (e.remarks || '').toLowerCase().includes(q)
      );
    });
  }, [state.lineInvestments, state.lines, state.loans, branchFilter, typeFilter, lineFilter, search]);

  const handleLineSelect = (lineId) => {
    const ln = state.lines.find((l) => l.id === lineId);
    setForm((prev) => ({
      ...prev,
      lineId,
      staffId: ln?.staffId || prev.staffId,
    }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    const ln = state.lines.find((l) => l.id === form.lineId);
    addLineInvestment({
      ...form,
      branchId: ln?.branchId || 'BR-01',
    });
    setModalOpen(false);
    setForm((p) => ({ ...p, remarks: '' }));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('lineInvestEntry')}
        subtitle="Allocate line funds, track disbursements, field expenses & live route balances (synced to Accounts)"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search entry ID, type, or remarks..."
        primaryActionLabel="Add Line Entry"
        onPrimaryAction={() => setModalOpen(true)}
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
              value={lineFilter}
              onChange={(e) => setLineFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">All Lines</option>
              {state.lines.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
        }
      />

      <ActiveFilterBanner
        items={[
          typeFilter !== 'ALL' ? typeFilter : null,
          branchFilter !== 'ALL' ? state.branches.find((b) => b.id === branchFilter)?.name || branchFilter : null,
          lineFilter !== 'ALL' ? state.lines.find((l) => l.id === lineFilter)?.name || lineFilter : null,
        ]}
        onClear={() => {
          setTypeFilter('ALL');
          setBranchFilter('ALL');
          setLineFilter('ALL');
          clearNavFilter();
        }}
      />

      <div className="glass-panel rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Line-wise Capital & Live Balance Summary</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="text-left px-4 py-3">Line / Route</th>
                <th className="text-left px-4 py-3">Staff / Agent</th>
                <th className="text-right px-4 py-3">Invested Capital</th>
                <th className="text-right px-4 py-3">Disbursed</th>
                <th className="text-right px-4 py-3">Line Inflow (Col/Inc)</th>
                <th className="text-right px-4 py-3">Line Expenses</th>
                <th className="text-right px-4 py-3">Available Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-num">
              {lineSummaries.map((row) => (
                <tr key={row.line.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-sans">
                    <div className="font-semibold text-slate-900">{row.line.name}</div>
                    <div className="text-xs text-slate-500">{row.branch?.name} · {row.line.frequency}</div>
                  </td>
                  <td className="px-4 py-3 font-sans text-slate-700">{row.staffMem?.name || '-'}</td>
                  <td className="px-4 py-3 text-right font-semibold text-[#2563EB]">{formatINR(row.investedCapital)}</td>
                  <td className="px-4 py-3 text-right text-slate-700">{formatINR(row.disbursedFromLine)}</td>
                  <td className="px-4 py-3 text-right text-emerald-700 font-semibold">{formatINR(row.lineIncome)}</td>
                  <td className="px-4 py-3 text-right text-rose-600">{formatINR(row.lineExpenses)}</td>
                  <td className={`px-4 py-3 text-right font-bold ${row.availableBalance >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {formatINR(row.availableBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="glass-panel rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">Line Investment & Field Expense Entries</h2>
        </div>
        {filteredEntries.length === 0 ? (
          <EmptyState icon={Coins} title="No line investment entries" description="Allocate capital or record field expenses for a collection line." actionLabel="Add Line Entry" onAction={() => setModalOpen(true)} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="text-left px-4 py-3">Entry ID</th>
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-left px-4 py-3">Line</th>
                  <th className="text-left px-4 py-3">Staff</th>
                  <th className="text-left px-4 py-3">Entry Type</th>
                  <th className="text-left px-4 py-3">Mode</th>
                  <th className="text-left px-4 py-3">Remarks</th>
                  <th className="text-right px-4 py-3">Amount</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEntries.map((item) => {
                  const ln = state.lines.find((l) => l.id === item.lineId);
                  const st = state.staff.find((s) => s.id === item.staffId);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono-num font-bold text-[#2563EB]">{item.id}</td>
                      <td className="px-4 py-3 text-slate-600">{formatDateDisplay(item.date)}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{ln?.name || item.lineId}</td>
                      <td className="px-4 py-3 text-slate-700">{st?.name || item.staffId}</td>
                      <td className="px-4 py-3 font-medium">
                        <StatusIndicator status={item.entryType === 'Line Expense' ? 'Overdue' : item.entryType === 'Line Income' ? 'Active' : 'Closed'} />
                        <span className="ml-1.5 text-slate-700">{item.entryType}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{item.paymentMode}</td>
                      <td className="px-4 py-3 text-slate-500 max-w-xs truncate">{item.remarks || '-'}</td>
                      <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900">{formatINR(item.amount)}</td>
                      <td className="px-4 py-3 text-right">
                        <ActionMenu items={[{ label: 'Delete Entry', icon: Trash2, danger: true, onClick: () => deleteLineInvestment(item.id) }]} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Line-wise Investment / Expense Entry"
        subtitle="Automatically updates Cash/Bank Book & Day Book in Accounts"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button type="submit" form="line-invest-form" className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer">
              Post Line Entry
            </button>
          </>
        }
      >
        <form id="line-invest-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Entry Type *</label>
              <select value={form.entryType} onChange={(e) => setForm({ ...form, entryType: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-medium">
                <option value="Invest">Invest Capital to Line</option>
                <option value="Line Income">Line Income / Fee</option>
                <option value="Line Expense">Line Expense (Fuel/Tea/Field)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Date *</label>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Select Line *</label>
              <select value={form.lineId} onChange={(e) => handleLineSelect(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                {state.lines.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.frequency})</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Assigned Staff *</label>
              <select value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                {state.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Amount (₹) *</label>
              <input type="number" min={1} required value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num font-bold" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Payment Mode *</label>
              <select value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                <option value="Cash">Cash</option>
                <option value="Bank">Bank / UPI</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Remarks</label>
            <input type="text" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="e.g. Morning float handover or agent fuel bill" className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
        </form>
      </Modal>
    </div>
  );
}
