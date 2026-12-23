import React, { useMemo, useState } from 'react';
import {
  Building2,
  Lock,
  User,
  Eye,
  EyeOff,
  Calendar,
  CalendarDays,
  CalendarRange,
  Landmark,
  Percent,
  CheckCircle2,
  ShieldCheck,
  Headphones,
  ArrowRight,
  Clock,
  IndianRupee,
  Users,
  Smartphone,
  Printer,
  Laptop,
  MapPin,
  TrendingUp,
  Globe,
  Phone,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';

function HarixBrandHeader({ customLogo }) {
  return (
    <div className="flex items-center gap-3.5">
      {customLogo ? (
        <img
          src={customLogo}
          alt="HARIX TECH SOLUTIONS"
          className="h-12 w-auto object-contain rounded-xl bg-white p-1.5 shadow-md"
        />
      ) : (
        <div className="flex items-center gap-2.5 bg-white px-3.5 py-2 rounded-xl shadow-md border border-amber-200/80">
          <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <rect width="36" height="36" rx="8" fill="#0B1E5B" />
            <path d="M9 10H14V26H9V10Z" fill="#FFFFFF" />
            <path d="M22 10H27V26H22V10Z" fill="#FFFFFF" />
            <path d="M14 16H22V20H14V16Z" fill="#F59E0B" />
            <circle cx="29" cy="7" r="3" fill="#F59E0B" />
          </svg>
          <div className="leading-tight">
            <div className="text-xs font-extrabold tracking-wider text-[#0B1E5B]">HARIX</div>
            <div className="text-[10px] font-bold tracking-widest text-[#D97706]">TECH SOLUTIONS</div>
          </div>
        </div>
      )}

      <div className="h-9 w-px bg-white/25 hidden sm:block" />

      <div className="text-white">
        <div className="text-2xl font-extrabold tracking-tight leading-none">Vasool360</div>
        <p className="text-xs text-amber-300 font-semibold tracking-wider mt-1">Track • Collect • Grow</p>
      </div>
    </div>
  );
}

function isNowWithinWindow(nowHHMM, fromHHMM, toHHMM) {
  if (!fromHHMM || !toHHMM) return true;
  if (fromHHMM <= toHHMM) {
    return nowHHMM >= fromHHMM && nowHHMM <= toHHMM;
  }
  return nowHHMM >= fromHHMM || nowHHMM <= toHHMM;
}

export function LoginPage() {
  const { state, login } = useApp();
  const [branchId, setBranchId] = useState(state.branches[0]?.id || 'BR-01');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [needsOverride, setNeedsOverride] = useState(false);

  const windowCheck = useMemo(() => {
    const cleanUser = String(username || '').trim().toLowerCase();
    const matched = (state.staff || []).find((s) => s.username?.toLowerCase() === cleanUser);
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (!matched) {
      return {
        matched: null,
        nowHHMM,
        from: '06:00',
        to: '22:00',
        isSuperAdmin: false,
        inWindow: true,
      };
    }
    const roleWin = state.roleTimeWindows?.[matched.role] || {};
    const from = matched.loginFrom || roleWin.loginFrom || '00:00';
    const to = matched.loginTo || roleWin.loginTo || '23:59';
    const isSuperAdmin = matched.role === 'SuperAdmin';
    const inWindow = isSuperAdmin || isNowWithinWindow(nowHHMM, from, to);
    return {
      matched,
      nowHHMM,
      from,
      to,
      isSuperAdmin,
      inWindow,
    };
  }, [username, state.staff, state.roleTimeWindows]);

  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNeedsOverride(false);
    setSubmitting(true);
    try {
      const res = await login({ username, password, branchId });
      if (!res?.ok) {
        setError(res?.error || 'Login failed');
        if (res?.needsOverride) setNeedsOverride(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSuperAdminOverride = async () => {
    setSubmitting(true);
    try {
      const res = await login({ username, password, branchId, superAdminOverride: true });
      if (!res?.ok) {
        setError(res?.error || 'Override login failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const loanEngines = [
    { title: 'Daily Collection', sub: 'Thandal / Flat', icon: Calendar, iconBg: 'bg-blue-50 text-[#1D4ED8]' },
    { title: 'Weekly EMI', sub: 'Fixed Weekday', icon: CalendarDays, iconBg: 'bg-amber-50 text-[#D97706]' },
    { title: 'Bi-Weekly EMI', sub: '14-Day Cycle', icon: CalendarRange, iconBg: 'bg-sky-50 text-[#0284C7]' },
    { title: 'Monthly EMI', sub: 'Flat & Reducing', icon: Landmark, iconBg: 'bg-emerald-50 text-[#059669]' },
    { title: 'Monthly Interest', sub: 'Open Principal', icon: Percent, iconBg: 'bg-orange-50 text-[#EA580C]' },
  ];

  const highlights = [
    'Manage Collections Easily',
    'Track EMI & Interest',
    'Get Real-Time Reports',
    'Grow Your Business Smarter',
  ];

  return (
    <div
      className="min-h-screen w-full flex flex-col justify-between relative overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, #06133B 0%, #0B2268 46%, #1D4ED8 100%)',
      }}
    >
      {/* Layered Financial & Product Background Canvas */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.09]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.35) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />

      {/* Ambient Royal Blue & Gold Radial Glows */}
      <div
        className="absolute -top-36 right-0 w-[520px] h-[520px] rounded-full pointer-events-none opacity-25 blur-3xl"
        style={{ background: '#F59E0B' }}
      />
      <div
        className="absolute -bottom-36 -left-24 w-[480px] h-[480px] rounded-full pointer-events-none opacity-20 blur-3xl"
        style={{ background: '#38BDF8' }}
      />

      {/* Background Product Watermark Layer (Stacked Coins + Trend Curve) */}
      <svg
        viewBox="0 0 1200 700"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none opacity-15"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="bgChartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 560 C180 530, 260 440, 420 455 C560 470, 680 340, 840 315 C980 295, 1080 185, 1200 130 L1200 700 L0 700 Z"
          fill="url(#bgChartGrad)"
        />
        <path
          d="M0 560 C180 530, 260 440, 420 455 C560 470, 680 340, 840 315 C980 295, 1080 185, 1200 130"
          stroke="#FCD34D"
          strokeWidth="3"
          fill="none"
          strokeDasharray="8 8"
        />
      </svg>

      {/* Dark Royal-Blue Contrast Overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 22% 38%, rgba(7, 22, 69, 0.45) 0%, rgba(7, 22, 69, 0.72) 100%)',
        }}
      />

      {/* Top Branding Bar */}
      <header className="relative z-10 w-full px-4 sm:px-8 lg:px-12 pt-5 pb-2 flex flex-wrap items-center justify-between gap-3">
        <HarixBrandHeader customLogo={state.settings?.company?.logo} />
        <div className="hidden md:flex items-center gap-4 text-xs text-blue-100/90 font-medium bg-[#06143B]/65 backdrop-blur-md px-4 py-2 rounded-xl border border-white/15">
          <span className="inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-amber-400" />
            <span>harixtechsolutions.com</span>
          </span>
          <span className="text-white/25">|</span>
          <span className="inline-flex items-center gap-1.5 font-mono-num">
            <Phone className="w-3.5 h-3.5 text-sky-300" />
            <span>9342009690 / 9342009689</span>
          </span>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="relative z-10 flex-1 w-full px-4 sm:px-8 lg:px-12 py-5 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Side: Royal Blue & Gold Product Showcase Canvas */}
          <div className="lg:col-span-7 text-white space-y-5">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#06143B]/90 border border-amber-400/40 text-amber-300 text-xs sm:text-sm font-bold shadow-md">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Smart Collection Management for Your Business</span>
            </div>

            <div>
              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-tight text-white">
                Complete Microfinance &amp; Collection Control
              </h1>
              <p className="text-[14.5px] sm:text-[15px] text-blue-100 mt-2.5 max-w-2xl leading-relaxed">
                Unify web branch operations, React Native GPS beat routes, Bluetooth 54mm/80mm thermal receipt printing, and real-time double-entry accounting.
              </p>
            </div>

            {/* 5 Crisp White Rounded Loan Engine Badges */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5">
              {loanEngines.map((eng) => {
                const Icon = eng.icon;
                return (
                  <div
                    key={eng.title}
                    className="bg-white/95 backdrop-blur-md rounded-2xl p-3 shadow-lg border border-white/70 text-slate-900 flex flex-col justify-between hover:-translate-y-0.5 transition-transform"
                  >
                    <div className={`w-9 h-9 rounded-xl ${eng.iconBg} flex items-center justify-center mb-2`}>
                      <Icon className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <div className="text-[13px] font-bold text-slate-900 leading-snug">{eng.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{eng.sub}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Product Visual Ecosystem Strip: Laptop Dashboard + Mobile GPS Route + Thermal Printer + Stacked Coins */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-1">
              {/* 1. Laptop Dashboard Preview */}
              <div className="bg-[#06143B]/80 backdrop-blur-md border border-white/20 rounded-2xl p-3 shadow-lg">
                <div className="flex items-center justify-between text-[11px] font-bold text-blue-100 mb-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Laptop className="w-3.5 h-3.5 text-sky-300" />
                    <span>Web Dashboard</span>
                  </span>
                  <span className="text-emerald-300 font-mono-num">LIVE</span>
                </div>
                <div className="bg-slate-900/90 border border-white/15 rounded-xl p-2 space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="bg-white/10 rounded px-1.5 py-1">
                      <div className="text-[9px] text-blue-200">Collected</div>
                      <div className="text-[11px] font-mono-num font-bold text-emerald-300">₹1,42,800</div>
                    </div>
                    <div className="bg-white/10 rounded px-1.5 py-1">
                      <div className="text-[9px] text-blue-200">Recovery</div>
                      <div className="text-[11px] font-mono-num font-bold text-amber-300">96.4%</div>
                    </div>
                  </div>
                  <div className="flex items-end gap-1 h-8 pt-1 px-0.5">
                    <span className="flex-1 bg-sky-400/70 rounded-t h-4" />
                    <span className="flex-1 bg-sky-400/85 rounded-t h-5" />
                    <span className="flex-1 bg-emerald-400/85 rounded-t h-7" />
                    <span className="flex-1 bg-amber-400 rounded-t h-8" />
                    <span className="flex-1 bg-emerald-400 rounded-t h-6" />
                  </div>
                </div>
              </div>

              {/* 2. React Native Mobile GPS Route Preview */}
              <div className="bg-[#06143B]/80 backdrop-blur-md border border-white/20 rounded-2xl p-3 shadow-lg">
                <div className="flex items-center justify-between text-[11px] font-bold text-blue-100 mb-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-emerald-300" />
                    <span>Mobile GPS Route</span>
                  </span>
                  <MapPin className="w-3.5 h-3.5 text-amber-400" />
                </div>
                <div className="bg-slate-900/90 border border-white/15 rounded-xl p-2 space-y-1.5 text-[10px] font-mono-num">
                  <div className="flex items-center justify-between text-emerald-300">
                    <span>1. T.Nagar Market</span>
                    <span>Paid</span>
                  </div>
                  <div className="flex items-center justify-between text-amber-300">
                    <span>2. Ranganathan St</span>
                    <span>₹300</span>
                  </div>
                  <div className="flex items-center justify-between text-blue-200/80">
                    <span>3. Pondy Bazaar</span>
                    <span>0.4km</span>
                  </div>
                </div>
              </div>

              {/* 3. Bluetooth 54mm / 80mm Thermal Receipt Printer */}
              <div className="bg-[#06143B]/80 backdrop-blur-md border border-white/20 rounded-2xl p-3 shadow-lg">
                <div className="flex items-center justify-between text-[11px] font-bold text-blue-100 mb-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Printer className="w-3.5 h-3.5 text-amber-300" />
                    <span>54/80mm Bluetooth</span>
                  </span>
                  <span className="text-[10px] text-sky-300">BT 5.0</span>
                </div>
                <div className="bg-white rounded-lg p-2 text-slate-900 font-mono-num text-[9.5px] leading-tight border-b-2 border-dashed border-slate-400 shadow-inner">
                  <div className="font-extrabold text-center text-[#0B1E5B]">VASOOL360 RECEIPT</div>
                  <div className="flex justify-between mt-1">
                    <span>RCP-0018</span>
                    <span className="font-bold text-emerald-700">₹1,200</span>
                  </div>
                  <div className="text-[8.5px] text-slate-500 flex justify-between mt-0.5">
                    <span>Due #4 Paid</span>
                    <span>UPI</span>
                  </div>
                </div>
              </div>

              {/* 4. Stacked ₹ Coins & Portfolio Growth */}
              <div className="bg-[#06143B]/80 backdrop-blur-md border border-white/20 rounded-2xl p-3 shadow-lg flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-bold text-blue-100 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-amber-400" />
                    <span>Capital Growth</span>
                  </span>
                  <span className="text-amber-300 font-mono-num">+28%</span>
                </div>
                <svg viewBox="0 0 130 58" className="w-full h-14" aria-hidden="true">
                  {/* Stacked Gold ₹ Coins */}
                  <ellipse cx="28" cy="49" rx="16" ry="4.5" fill="#B45309" />
                  <rect x="12" y="40" width="32" height="9" fill="#D97706" />
                  <ellipse cx="28" cy="40" rx="16" ry="4.5" fill="#F59E0B" />
                  <rect x="12" y="31" width="32" height="9" fill="#D97706" />
                  <ellipse cx="28" cy="31" rx="16" ry="4.5" fill="#FBBF24" />
                  <rect x="12" y="22" width="32" height="9" fill="#F59E0B" />
                  <ellipse cx="28" cy="22" rx="16" ry="4.5" fill="#FEF08A" />
                  <text x="28" y="25" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#92400E">₹</text>

                  {/* Growth Bars & Arrow */}
                  <rect x="58" y="35" width="11" height="17" rx="2" fill="#60A5FA" />
                  <rect x="74" y="27" width="11" height="25" rx="2" fill="#38BDF8" />
                  <rect x="90" y="18" width="11" height="34" rx="2" fill="#34D399" />
                  <rect x="106" y="10" width="11" height="42" rx="2" fill="#FBBF24" />
                  <path d="M58 29 L78 21 L94 13 L115 5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none" />
                </svg>
              </div>
            </div>

            {/* 4 Gold Checkmark Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 pt-1">
              {highlights.map((item) => (
                <div key={item} className="flex items-center gap-2 text-[13.5px] font-semibold text-white">
                  <CheckCircle2 className="w-4.5 h-4.5 text-amber-400 shrink-0" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Side: True Glassmorphism Floating Login Card */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <div className="w-full max-w-md bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/60 p-6 sm:p-8 text-slate-900 relative">
              {/* Top Circular Gold/Blue Users-Rupee Badge */}
              <div className="flex flex-col items-center text-center mb-5">
                <div className="w-15 h-15 rounded-full bg-gradient-to-br from-[#F59E0B] via-[#D97706] to-[#0B1E5B] p-0.5 shadow-lg mb-3">
                  <div className="w-full h-full rounded-full bg-[#0B1E5B] flex items-center justify-center relative text-white">
                    <Users className="w-6 h-6 text-white" />
                    <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-400 text-[#0B1E5B] flex items-center justify-center font-extrabold text-xs shadow">
                      <IndianRupee className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
                <h2 className="text-2xl font-extrabold text-[#0B1E5B] tracking-tight">
                  Vasool360 — Sign In
                </h2>
                <p className="text-[13.5px] text-slate-600 mt-0.5">
                  Sign in with your branch credentials
                </p>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50/95 border border-rose-200 text-xs text-rose-700 space-y-2">
                  <div className="font-semibold flex items-start gap-2">
                    <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                  {needsOverride && (
                    <button
                      type="button"
                      onClick={handleSuperAdminOverride}
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg text-xs cursor-pointer"
                    >
                      SuperAdmin Override Login
                    </button>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-[13.5px] font-bold text-slate-700 mb-1.5">Username</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter your username"
                      required
                      className="w-full pl-10 pr-3.5 py-2.5 text-[14.5px] bg-white/80 border border-slate-200/90 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-[#0B1E5B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[13.5px] font-bold text-slate-700 mb-1.5">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      required
                      className="w-full pl-10 pr-10 py-2.5 text-[14.5px] bg-white/80 border border-slate-200/90 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-[#0B1E5B]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[13.5px] font-bold text-slate-700 mb-1.5">Select Branch</label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 text-[14.5px] bg-white/80 border border-slate-200/90 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-[#0B1E5B]"
                    >
                      {state.branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Live Login Time Window Guard Display */}
                <div
                  className={`rounded-xl px-3.5 py-2.5 border text-xs flex items-center justify-between gap-2 ${
                    windowCheck.inWindow
                      ? 'bg-emerald-50/85 border-emerald-200/90 text-emerald-900'
                      : 'bg-amber-50/90 border-amber-300 text-amber-900'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Clock className="w-4 h-4 shrink-0" />
                    <div className="truncate">
                      <span className="font-semibold">Login Window: </span>
                      <span className="font-mono-num font-bold">
                        {windowCheck.isSuperAdmin
                          ? '00:00 – 23:59 (24x7)'
                          : `${windowCheck.from} – ${windowCheck.to}`}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono-num font-bold shrink-0">
                    {windowCheck.nowHHMM} · {windowCheck.inWindow ? 'Allowed' : 'Restricted'}
                  </span>
                </div>

                <button
                  type="submit"
                  className="w-full mt-1 inline-flex items-center justify-center gap-2 px-4 py-3 text-[15px] font-bold text-white bg-[#0B1E5B] hover:bg-[#071645] rounded-xl shadow-lg shadow-blue-900/25 transition-all cursor-pointer"
                >
                  <span>Login to Vasool360</span>
                  <ArrowRight className="w-4 h-4 text-amber-400" />
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  SuperAdmin: <strong className="font-mono-num text-slate-900">admin / 123</strong>
                </span>
                <span>
                  Staff: <strong className="font-mono-num text-slate-900">praba / 123</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full px-4 sm:px-8 lg:px-12 py-3.5 border-t border-white/15 bg-slate-950/30 text-xs sm:text-sm text-blue-100">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-amber-400" />
              <span>Your Data is Safe &amp; Secure</span>
            </span>
            <span className="text-white/30 hidden sm:inline">|</span>
            <span className="inline-flex items-center gap-1.5">
              <Headphones className="w-4 h-4 text-sky-300" />
              <span>24/7 Support</span>
            </span>
            <span className="text-white/30 hidden md:inline">|</span>
            <span className="font-mono-num text-amber-300 font-semibold">
              harixtechsolutions.com | 9342009690 / 9342009689
            </span>
          </div>
          <div className="text-blue-200/85 text-xs font-medium">
            © {new Date().getFullYear()} Harix Tech Solutions
          </div>
        </div>
      </footer>
    </div>
  );
}
