import React, { useMemo, useState } from 'react';
import { Edit2, Trash2, Printer, Users, Plus, ShieldCheck, Clock } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { ActionMenu, EmptyState, Modal, PageHeader, StatusIndicator } from '../components/CommonUI.jsx';
import { formatDateDisplay, formatINR, getTodayISO } from '../utils/formatters.js';
import { getNameSuggestions, NAME_SCRIPT_MAPS, transliterateName } from '../utils/nameTransliteration.js';

const STAFF_ROLES = ['SuperAdmin', 'Manager', 'Office Staff', 'Collection Staff'];
const PERM_ACTIONS = ['view', 'create', 'edit', 'delete', 'print'];

export function StaffMasterPage() {
  const { state, addStaff, updateStaff, deleteStaff, t } = useApp();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [staffNameLanguage, setStaffNameLanguage] = useState('ta');
  const [staffNameDraft, setStaffNameDraft] = useState('');
  const [staffNameSuggestions, setStaffNameSuggestions] = useState([]);

  const cloneRolePerms = (role) =>
    JSON.parse(JSON.stringify(state.rolePermissions?.[role] || state.rolePermissions?.['Collection Staff'] || {}));

  const emptyForm = {
    name: '',
    mobile: '',
    branchId: state.branches[0]?.id || '',
    lineId: '',
    role: 'Collection Staff',
    username: '',
    password: '123',
    basicSalary: 15000,
    loginFrom: '06:00',
    loginTo: '21:30',
    status: 'Active',
    joinDate: getTodayISO(),
    permissions: cloneRolePerms('Collection Staff'),
  };

  const [form, setForm] = useState(emptyForm);

  const filtered = useMemo(() => {
    return (state.staff || []).filter((s) => {
      if (roleFilter !== 'ALL' && s.role !== roleFilter) return false;
      const q = search.toLowerCase();
      return s.name.toLowerCase().includes(q) || s.mobile.includes(q) || s.username.toLowerCase().includes(q);
    });
  }, [state.staff, search, roleFilter]);

  const openCreate = () => {
    setEditing(null);
    setStaffNameLanguage('ta');
    setStaffNameDraft('');
    setStaffNameSuggestions([]);
    setForm({ ...emptyForm, permissions: cloneRolePerms('Collection Staff') });
    setModalOpen(true);
  };

  const openEdit = (s) => {
    setEditing(s);
    const staffScript = Object.entries(NAME_SCRIPT_MAPS).find(([, script]) => script.range.test(s.name || ''))?.[0];
    setStaffNameLanguage(staffScript || 'en');
    setStaffNameDraft(s.name || '');
    setStaffNameSuggestions([]);
    setForm({
      ...emptyForm,
      ...s,
      permissions: s.permissions ? JSON.parse(JSON.stringify(s.permissions)) : cloneRolePerms(s.role),
    });
    setModalOpen(true);
  };

  const handleRoleChange = (newRole) => {
    const win = state.roleTimeWindows?.[newRole] || {};
    setForm((prev) => ({
      ...prev,
      role: newRole,
      loginFrom: win.loginFrom || prev.loginFrom,
      loginTo: win.loginTo || prev.loginTo,
      permissions: cloneRolePerms(newRole),
    }));
  };

  const togglePermission = (mod, act, checked) => {
    setForm((prev) => ({
      ...prev,
      permissions: {
        ...(prev.permissions || {}),
        [mod]: {
          ...(prev.permissions?.[mod] || {}),
          [act]: checked,
        },
      },
    }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (editing) updateStaff(editing.id, form);
    else addStaff(form);
    setModalOpen(false);
  };

  const modules = Object.keys(state.rolePermissions?.SuperAdmin || {});

  return (
    <div>
      <PageHeader
        title={t('staffMaster')}
        subtitle="Manage SuperAdmin, Managers, Office Staff & Collection Agents with embedded Role Permissions Matrix & Login Time Windows"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search staff name, mobile, or username..."
        primaryActionLabel={t('create')}
        onPrimaryAction={openCreate}
        filters={
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 text-[13.5px] bg-slate-50 border border-slate-200 rounded-lg"
          >
            <option value="ALL">All Roles</option>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        }
      />

      <div className="glass-panel rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={Users} title="No staff found" description="Add staff members and assign routes." actionLabel="Add Staff" onAction={openCreate} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="text-left px-4 py-3">Staff ID</th>
                  <th className="text-left px-4 py-3">Name & Mobile</th>
                  <th className="text-left px-4 py-3">Role</th>
                  <th className="text-left px-4 py-3">Branch / Line</th>
                  <th className="text-left px-4 py-3">Login Window</th>
                  <th className="text-right px-4 py-3">Basic Salary</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const br = state.branches.find((b) => b.id === s.branchId);
                  const ln = state.lines.find((l) => l.id === s.lineId);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono-num font-bold text-[#2563EB]">{s.id}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{s.name}</div>
                        <div className="text-xs text-slate-500 font-mono-num">{s.mobile} · @{s.username}</div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{s.role}</td>
                      <td className="px-4 py-3">
                        <div>{br?.name || s.branchId}</div>
                        <div className="text-xs text-slate-500">{ln?.name || 'All Lines'}</div>
                      </td>
                      <td className="px-4 py-3 font-mono-num text-slate-600">
                        {s.loginFrom || '08:30'} – {s.loginTo || '20:30'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-semibold">{formatINR(s.basicSalary)}</td>
                      <td className="px-4 py-3"><StatusIndicator status={s.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <ActionMenu
                          items={[
                            { label: 'Edit Staff & Permissions', icon: Edit2, onClick: () => openEdit(s) },
                            { label: 'Delete Staff', icon: Trash2, danger: true, onClick: () => deleteStaff(s.id) },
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

      {/* Create / Edit Staff Modal with Embedded Role & Permission Matrix + Login Window */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Staff & Role Permissions — ${editing.id}` : 'Add Staff & Configure Role Permissions'}
        subtitle="Profile details, Login Time Window enforcement, and Screen-level View/Create/Edit/Delete/Print permissions"
        size="xl"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button type="submit" form="staff-form" className="px-5 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer">
              {editing ? 'Save Staff & Permissions' : 'Create Staff'}
            </button>
          </>
        }
      >
        <form id="staff-form" onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Staff Profile & Login Window */}
          <div className="lg:col-span-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="staff-full-name" className="font-medium text-slate-700">Full Name *</label>
                  <select
                    aria-label="Staff name language"
                    value={staffNameLanguage}
                    onChange={(e) => {
                      const nextLanguage = e.target.value;
                      const sourceName = staffNameDraft || form.name;
                      setStaffNameLanguage(nextLanguage);
                      setStaffNameDraft(sourceName);
                      setStaffNameSuggestions([]);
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
                  id="staff-full-name"
                  type="text"
                  required
                  lang={staffNameLanguage}
                  value={form.name}
                  onChange={(e) => {
                    const inputValue = e.target.value;
                    setStaffNameDraft(inputValue);
                    setForm((prev) => ({
                      ...prev,
                      name: NAME_SCRIPT_MAPS[staffNameLanguage]
                        ? transliterateName(inputValue, staffNameLanguage)
                        : inputValue,
                    }));
                    setStaffNameSuggestions([]);
                  }}
                  onKeyDown={(e) => {
                    if (!NAME_SCRIPT_MAPS[staffNameLanguage]) return;
                    if (e.key === 'Backspace' || e.key === 'Delete') {
                      e.preventDefault();
                      const nextSource = e.ctrlKey || e.metaKey ? '' : staffNameDraft.slice(0, -1);
                      setStaffNameDraft(nextSource);
                      setForm((prev) => ({ ...prev, name: transliterateName(nextSource, staffNameLanguage) }));
                      setStaffNameSuggestions([]);
                    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                      e.preventDefault();
                      const nextSource = `${staffNameDraft}${e.key}`;
                      setStaffNameDraft(nextSource);
                      setForm((prev) => ({ ...prev, name: transliterateName(nextSource, staffNameLanguage) }));
                      setStaffNameSuggestions([]);
                    }
                  }}
                  onPaste={(e) => {
                    if (!NAME_SCRIPT_MAPS[staffNameLanguage]) return;
                    e.preventDefault();
                    const nextSource = `${staffNameDraft}${e.clipboardData.getData('text')}`;
                    setStaffNameDraft(nextSource);
                    setForm((prev) => ({ ...prev, name: transliterateName(nextSource, staffNameLanguage) }));
                    setStaffNameSuggestions([]);
                  }}
                  onBlur={() => {
                    if (NAME_SCRIPT_MAPS[staffNameLanguage]) {
                      setStaffNameSuggestions(getNameSuggestions(staffNameDraft, form.name, staffNameLanguage));
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
                {NAME_SCRIPT_MAPS[staffNameLanguage] && (
                  <p className="mt-1 text-xs text-slate-500">English letters type pannumbodhe selected language script-la varum. Save panna munnadi spelling check pannunga.</p>
                )}
                {staffNameSuggestions.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2" aria-label="Staff name spelling suggestions">
                    <span className="text-xs text-slate-500">Suggested spellings:</span>
                    {staffNameSuggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, name: suggestion }));
                          setStaffNameSuggestions([]);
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
                <label className="block font-medium text-slate-700 mb-1">Mobile *</label>
                <input type="text" required maxLength={10} value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, '') })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Branch</label>
                <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                  {state.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Assigned Line</label>
                <select value={form.lineId} onChange={(e) => setForm({ ...form, lineId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                  <option value="">All / Head Office</option>
                  {state.lines.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Role *</label>
                <select value={form.role} onChange={(e) => handleRoleChange(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold">
                  {STAFF_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Basic Salary (₹)</label>
                <input type="number" required value={form.basicSalary} onChange={(e) => setForm({ ...form, basicSalary: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </div>

            <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Clock className="w-4 h-4 text-[#2563EB]" />
                <span>Permitted Login Time Window</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Login Time From</label>
                  <input type="time" value={form.loginFrom} onChange={(e) => setForm({ ...form, loginFrom: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Login Time To</label>
                  <input type="time" value={form.loginTo} onChange={(e) => setForm({ ...form, loginTo: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono-num" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Login Username *</label>
                <input type="text" required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Password *</label>
                <input type="text" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
              </div>
            </div>
          </div>

          {/* Right: Embedded Role & Screen Permission Matrix */}
          <div className="lg:col-span-7 border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                <span>Role & Permission Matrix ({form.role})</span>
              </div>
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, permissions: cloneRolePerms(p.role) }))}
                className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                Reset to {form.role} Defaults
              </button>
            </div>
            <div className="overflow-x-auto flex-1">
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="text-left px-4 py-2.5">Module / Screen</th>
                    {PERM_ACTIONS.map((a) => (
                      <th key={a} className="text-center px-3 py-2.5 capitalize">{a}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {modules.map((mod) => (
                    <tr key={mod} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-semibold text-slate-800">{mod}</td>
                      {PERM_ACTIONS.map((act) => (
                        <td key={act} className="px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(form.permissions?.[mod]?.[act])}
                            onChange={(e) => togglePermission(mod, act, e.target.checked)}
                            className="w-4 h-4 accent-[#2563EB] cursor-pointer"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AttendancePage() {
  const { state, saveAttendance, t } = useApp();
  const [date, setDate] = useState(getTodayISO());
  const monthPrefix = date.slice(0, 7);

  const statuses = ['Present', 'Absent', 'Half-day', 'Leave'];

  const monthlySummary = useMemo(() => {
    return (state.staff || []).map((st) => {
      const records = (state.attendance || []).filter(
        (a) => a.staffId === st.id && a.date.startsWith(monthPrefix)
      );
      return {
        staff: st,
        present: records.filter((r) => r.status === 'Present').length,
        halfDay: records.filter((r) => r.status === 'Half-day').length,
        absent: records.filter((r) => r.status === 'Absent').length,
        leave: records.filter((r) => r.status === 'Leave').length,
      };
    });
  }, [state.staff, state.attendance, monthPrefix]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('attendance')}
        subtitle="Daily staff attendance tracking and monthly attendance summary"
        filters={
          <div className="flex items-center gap-3">
            <label className="text-[13.5px] font-medium text-slate-700">Attendance Date:</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-mono-num bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        }
      />

      <div className="glass-panel rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 text-sm font-bold text-slate-900">
          Daily Register — {formatDateDisplay(date)}
        </div>
        <table className="w-full">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="text-left px-4 py-3">Staff</th>
              <th className="text-left px-4 py-3">Role</th>
              <th className="text-left px-4 py-3">Status</th>
              <th className="text-left px-4 py-3">Mark Attendance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {state.staff.map((st) => {
              const rec = state.attendance.find((a) => a.date === date && a.staffId === st.id);
              const curStatus = rec?.status || 'Present';
              return (
                <tr key={st.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{st.name}</td>
                  <td className="px-4 py-3 text-slate-600">{st.role}</td>
                  <td className="px-4 py-3"><StatusIndicator status={curStatus} /></td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {statuses.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => saveAttendance(date, st.id, s)}
                          className={`px-3 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                            curStatus === s
                              ? 'bg-[#2563EB] text-white border-[#2563EB]'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="glass-panel rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 text-sm font-bold text-slate-900">
          Monthly Summary ({monthPrefix})
        </div>
        <table className="w-full font-mono-num">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-sans">
              <th className="text-left px-4 py-3">Staff Name</th>
              <th className="text-right px-4 py-3">Present</th>
              <th className="text-right px-4 py-3">Half-day</th>
              <th className="text-right px-4 py-3">Leave</th>
              <th className="text-right px-4 py-3">Absent</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {monthlySummary.map((r) => (
              <tr key={r.staff.id}>
                <td className="px-4 py-2.5 font-sans font-semibold text-slate-900">{r.staff.name}</td>
                <td className="px-4 py-2.5 text-right text-emerald-700 font-bold">{r.present}</td>
                <td className="px-4 py-2.5 text-right text-amber-700">{r.halfDay}</td>
                <td className="px-4 py-2.5 text-right text-slate-600">{r.leave}</td>
                <td className="px-4 py-2.5 text-right text-rose-600">{r.absent}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SalarySlipPage() {
  const { state, generateSalarySlip, t } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [printSlip, setPrintSlip] = useState(null);
  const [form, setForm] = useState({
    staffId: state.staff[0]?.id || '',
    month: getTodayISO().slice(0, 7),
    basicSalary: state.staff[0]?.basicSalary || 15000,
    incentive: 1500,
    deductions: 0,
  });

  const handleStaffSelect = (staffId) => {
    const st = state.staff.find((s) => s.id === staffId);
    setForm((prev) => ({ ...prev, staffId, basicSalary: st?.basicSalary || 0 }));
  };

  const handleCreate = (e) => {
    e.preventDefault();
    const slip = generateSalarySlip(form);
    setModalOpen(false);
    setPrintSlip(slip);
  };

  return (
    <div>
      <PageHeader
        title={t('salarySlip')}
        subtitle="Calculate basic salary, collection incentives, advances/deductions & print slips"
        primaryActionLabel="Generate Salary Slip"
        onPrimaryAction={() => setModalOpen(true)}
      />

      <div className="glass-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full font-mono-num">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-sans">
                <th className="text-left px-4 py-3">Slip ID</th>
                <th className="text-left px-4 py-3">Staff</th>
                <th className="text-left px-4 py-3">Month</th>
                <th className="text-right px-4 py-3">Basic</th>
                <th className="text-right px-4 py-3">Incentive</th>
                <th className="text-right px-4 py-3">Deductions</th>
                <th className="text-right px-4 py-3">Net Pay</th>
                <th className="text-right px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.salarySlips.map((sl) => {
                const st = state.staff.find((s) => s.id === sl.staffId);
                return (
                  <tr key={sl.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-bold text-[#2563EB]">{sl.id}</td>
                    <td className="px-4 py-3 font-sans font-semibold text-slate-900">{st?.name || sl.staffId}</td>
                    <td className="px-4 py-3">{sl.month}</td>
                    <td className="px-4 py-3 text-right">{formatINR(sl.basicSalary)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">+{formatINR(sl.incentive)}</td>
                    <td className="px-4 py-3 text-right text-rose-600">-{formatINR(sl.deductions)}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">{formatINR(sl.netPay)}</td>
                    <td className="px-4 py-3 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => setPrintSlip(sl)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print Slip</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Generate Staff Salary Slip"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button type="submit" form="salary-form" className="inline-flex items-center gap-1.5 px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer">
              <Plus className="w-4 h-4" />
              <span>Generate Slip</span>
            </button>
          </>
        }
      >
        <form id="salary-form" onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Staff Member</label>
              <select value={form.staffId} onChange={(e) => handleStaffSelect(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                {state.staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Salary Month</label>
              <input type="month" required value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Basic Salary (₹)</label>
              <input type="number" required value={form.basicSalary} onChange={(e) => setForm({ ...form, basicSalary: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Incentive (₹)</label>
              <input type="number" min={0} value={form.incentive} onChange={(e) => setForm({ ...form, incentive: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Deductions / Adv (₹)</label>
              <input type="number" min={0} value={form.deductions} onChange={(e) => setForm({ ...form, deductions: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
            </div>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex justify-between font-mono-num font-bold text-base">
            <span className="font-sans">Net Payable Salary:</span>
            <span className="text-emerald-700">
              {formatINR(Number(form.basicSalary) + Number(form.incentive) - Number(form.deductions))}
            </span>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(printSlip)}
        onClose={() => setPrintSlip(null)}
        title="Printable Salary Slip"
        size="md"
        footer={
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] rounded-lg cursor-pointer no-print">
            <Printer className="w-4 h-4" />
            <span>Print Payslip</span>
          </button>
        }
      >
        {printSlip && (() => {
          const st = state.staff.find((s) => s.id === printSlip.staffId);
          return (
            <div id="printable-area" className="border border-slate-300 p-6 text-xs space-y-4">
              <div className="text-center border-b border-slate-300 pb-3">
                <div className="text-base font-bold">{state.settings?.company?.name}</div>
                <div className="text-[11px] text-slate-500">{state.settings?.company?.address}</div>
                <div className="mt-2 font-semibold uppercase tracking-wide">Salary Slip — {printSlip.month}</div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><span className="text-slate-500">Slip No:</span> {printSlip.id}</div>
                <div><span className="text-slate-500">Generated:</span> {formatDateDisplay(printSlip.generatedDate)}</div>
                <div><span className="text-slate-500">Employee:</span> <span className="font-semibold">{st?.name}</span></div>
                <div><span className="text-slate-500">Role:</span> {st?.role}</div>
              </div>
              <div className="border-t border-b border-slate-200 py-3 space-y-1.5 font-mono-num">
                <div className="flex justify-between"><span>Basic Salary:</span><span>{formatINR(printSlip.basicSalary)}</span></div>
                <div className="flex justify-between"><span>Collection Incentive:</span><span className="text-emerald-700">+{formatINR(printSlip.incentive)}</span></div>
                <div className="flex justify-between"><span>Advance / Deductions:</span><span className="text-rose-600">-{formatINR(printSlip.deductions)}</span></div>
              </div>
              <div className="flex justify-between font-mono-num font-bold text-sm">
                <span>NET SALARY PAID:</span>
                <span>{formatINR(printSlip.netPay)}</span>
              </div>
              <div className="pt-8 flex justify-between text-[11px] text-slate-500">
                <span className="border-t border-slate-400 pt-1 px-4">Employee Signature</span>
                <span className="border-t border-slate-400 pt-1 px-4">Authorized Signatory</span>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
