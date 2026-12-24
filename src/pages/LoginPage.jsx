import React, { useMemo, useState } from 'react';
import {
  Building2,
  Lock,
  User,
  Eye,
  EyeOff,
  Headphones,
  ArrowRight,
  Clock,
  IndianRupee,
  Users,
  Globe,
  Phone,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import loginBanner from '../../assets/login_banner.png';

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
  const [branchId, setBranchId] = useState(state.branches[0]?.id || '');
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

  return (
    <div
      className="login-page relative flex min-h-dvh w-full flex-col justify-between overflow-x-hidden overflow-y-auto lg:h-dvh lg:min-h-0 lg:overflow-hidden"
      style={{
        backgroundColor: '#06133B',
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none bg-cover bg-center"
        style={{
          backgroundImage: `url(${loginBanner})`,
          backgroundPosition: 'center 48%',
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(4, 15, 42, 0.48) 0%, rgba(4, 15, 42, 0.26) 48%, rgba(4, 15, 42, 0.56) 100%), linear-gradient(180deg, rgba(4, 15, 42, 0.2) 0%, rgba(4, 15, 42, 0.1) 55%, rgba(4, 15, 42, 0.48) 100%)',
        }}
      />

      {/* Top Branding Bar */}
      <header className="relative z-10 w-full px-4 sm:px-8 lg:px-12 pt-3 pb-1 flex flex-wrap items-center justify-between gap-2">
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
      <main className="relative z-10 flex-1 w-full px-4 sm:px-8 lg:px-12 py-4 sm:py-5 lg:py-2 flex items-center">
        <div className="w-full flex justify-center lg:justify-end">
          {/* Right Side: True Glassmorphism Floating Login Card */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <div className="w-full max-w-md bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/60 p-4 sm:p-6 text-slate-900 relative">
              {/* Top Circular Gold/Blue Users-Rupee Badge */}
              <div className="flex flex-col items-center text-center mb-3">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#F59E0B] via-[#D97706] to-[#0B1E5B] p-0.5 shadow-lg mb-2">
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

              <form onSubmit={handleSubmit} className="space-y-3">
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
                      {state.branches.length === 0 ? (
                        <option value="" disabled>No branch configured — run npm run setup:admin</option>
                      ) : (
                        state.branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} ({b.code})
                          </option>
                        ))
                      )}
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

            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full px-4 sm:px-8 lg:px-12 py-2 border-t border-white/15 bg-slate-950/30 text-xs sm:text-sm text-blue-100">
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
