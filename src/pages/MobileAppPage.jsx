import React, { useMemo, useState } from 'react';
import {
  Smartphone,
  Download,
  WifiOff,
  MapPin,
  Printer,
  MessageCircle,
  Coins,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  Navigation,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { PageHeader } from '../components/CommonUI.jsx';
import { formatINR, getTodayISO } from '../utils/formatters.js';

export function MobileAppPage({ isModal = false }) {
  const { state, financialTotals, showToast, t } = useApp();
  const [downloadedBuild, setDownloadedBuild] = useState(null);
  const today = getTodayISO();

  const todayCollected = useMemo(() => {
    return (state.collections || [])
      .filter((c) => !c.isVoided && c.date === today)
      .reduce((s, c) => s + Number(c.paidAmount || 0), 0);
  }, [state.collections, today]);

  const approvedDeviceCount = useMemo(
    () => (state.authorizedDevices || []).filter((d) => d.status === 'Approved').length,
    [state.authorizedDevices]
  );

  // First Line's ordered GPS stops
  const firstLine = state.lines[0];
  const orderedStopIds = state.lineRouteOrders?.[firstLine?.id || 'LN-01'] || [];
  const orderedCusts = orderedStopIds
    .map((id) => state.customers.find((c) => c.id === id))
    .filter(Boolean);
  const sampleCust = orderedCusts[0] || state.customers[0];

  const handleDownloadApk = (appVariant, version, fileName) => {
    setDownloadedBuild(appVariant);
    const buildManifest = {
      app: 'Vasool360 Mobile Suite',
      variant: appVariant,
      version,
      packageId:
        appVariant === 'Admin'
          ? 'com.harixtech.vasool360.admin'
          : 'com.harixtech.vasool360.staff',
      platform: 'Android (React Native 0.76)',
      minAndroidSdk: 'Android 9.0 (API 28+)',
      features: [
        'Line Route Point #1 → #2 → #3 GPS Sequencing & Google Maps',
        'Offline SQLite Sync',
        'Bluetooth 54mm/80mm ESC/POS Thermal Print',
        'Multi-Language WhatsApp Receipt & Reminder',
        'Line-wise Invest & Expense View',
      ],
      company: state.settings?.company?.name,
    };

    const blob = new Blob([JSON.stringify(buildManifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`${appVariant} APK package (${version}) manifest downloaded`);
  };

  const features = [
    {
      title: 'Line Route Point GPS Beat',
      desc: 'Follow ordered Stop #1 → #2 → #3 Google Maps navigation set by office.',
      icon: Navigation,
    },
    {
      title: 'Offline-First Collection Sync',
      desc: 'Collect installments in low-network rural beats and auto-sync when online.',
      icon: WifiOff,
    },
    {
      title: 'Bluetooth Thermal Print',
      desc: 'Direct ESC/POS 54mm & 80mm receipt printing on portable Bluetooth printers.',
      icon: Printer,
    },
    {
      title: '6-Language WhatsApp Receipts',
      desc: 'Send instant formatted payment confirmation & balance reminders.',
      icon: MessageCircle,
    },
    {
      title: 'Line Invest & Float View',
      desc: 'Agents & owners view real-time Line Invested Capital & Available Cash.',
      icon: Coins,
    },
    {
      title: 'Role & Time-Window Lock',
      desc: 'Respects staff login time windows & SuperAdmin overrides configured in web.',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-5">
      {!isModal && (
        <PageHeader
          title={t('mobileAppApk')}
          subtitle="React Native Android APK Hub for Management (Admin) & Field Agents (Collection Staff)"
        />
      )}

      {/* Web vs Mobile Geo-Fence Architecture Split + Live Terminal Count */}
      <div className="glass-panel rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="border border-slate-200 rounded-lg p-3 bg-white/70 space-y-1">
          <div className="font-bold text-slate-900">Web Console (On-Demand GPS)</div>
          <p className="text-slate-500 leading-relaxed">
            Captures single-moment coordinates on Collection &amp; Loan Entry save, renders the Live GPS Audit Map, and enforces browser terminal whitelisting.
          </p>
        </div>
        <div className="border border-emerald-200 rounded-lg p-3 bg-emerald-50/50 space-y-1">
          <div className="font-bold text-emerald-900">React Native APK (Background Geo-Fence)</div>
          <p className="text-emerald-800/80 leading-relaxed">
            Runs continuous background beat location tracking and strict customer doorstep geo-fence radius locking (100m–250m) offline &amp; online.
          </p>
        </div>
        <div className="border border-blue-200 rounded-lg p-3 bg-blue-50/50 flex flex-col justify-between">
          <div className="font-bold text-[#0F296B]">Authorized Handhelds &amp; Terminals</div>
          <div className="text-2xl font-extrabold font-mono-num text-[#2563EB] mt-1">
            {approvedDeviceCount} Approved
          </div>
          <div className="text-[11px] text-slate-500">
            Device Lock: {state.settings?.deviceSecurity?.enforceRegisteredDevice ? 'Enforced' : 'Monitoring'}
          </div>
        </div>
      </div>

      {/* APK Download Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-panel rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-[#2563EB]" />
              <h2 className="text-sm font-bold text-slate-900">Vasool360 Admin APK</h2>
              <span className="text-xs font-mono-num font-bold text-[#2563EB]">v2.6.0</span>
            </div>
            <p className="text-xs text-slate-500">
              Live Branch KPIs, Line Investment Allocation, Staff GPS Audit &amp; Approvals Hub.
            </p>
            <div className="text-[11px] font-mono-num text-slate-400">
              Build: 2026.12 · 28.4 MB · Android 9.0+ (ARM64)
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleDownloadApk('Admin', 'v2.6.0', 'Vasool360-Admin-v2.6.0.apk.json')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-[#2563EB] hover:bg-blue-700 rounded-xl shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{downloadedBuild === 'Admin' ? 'Downloaded' : 'Download Admin APK'}</span>
          </button>
        </div>

        <div className="glass-panel rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-900">Vasool360 Collection Staff APK</h2>
              <span className="text-xs font-mono-num font-bold text-emerald-700">v2.6.0</span>
            </div>
            <p className="text-xs text-slate-500">
              Continuous Geo-Fence Lock, Line Route #1→#2→#3 GPS Navigation, Offline Sync &amp; 54/80mm Print.
            </p>
            <div className="text-[11px] font-mono-num text-slate-400">
              Build: 2026.12 · 24.1 MB · Android 9.0+ (ARM64)
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleDownloadApk('Staff', 'v2.6.0', 'Vasool360-Staff-v2.6.0.apk.json')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{downloadedBuild === 'Staff' ? 'Downloaded' : 'Download Staff APK'}</span>
          </button>
        </div>
      </div>

      {/* React Native Mobile UI Interactive Previews */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-4">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            React Native App Previews (Synced with Live State & Route Sequence)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 justify-items-center">
            {/* Admin Mobile Frame */}
            <div className="w-full max-w-[265px] bg-slate-900 rounded-[26px] p-2.5 shadow-lg">
              <div className="bg-[#F8FAFC] rounded-[20px] overflow-hidden text-xs">
                <div className="bg-[#0F296B] text-white px-4 py-3 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm">Vasool360 Admin</div>
                    <div className="text-[10px] text-amber-300">Harix Tech Solutions</div>
                  </div>
                  <span className="text-[10px] font-mono-num bg-white/15 px-2 py-0.5 rounded">LIVE</span>
                </div>
                <div className="p-3 space-y-2.5">
                  <div className="glass-panel rounded-xl p-2.5">
                    <div className="text-[10px] text-slate-500">Today Collected</div>
                    <div className="text-base font-bold font-mono-num text-emerald-700">
                      {formatINR(todayCollected)}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="glass-panel rounded-xl p-2">
                      <div className="text-[10px] text-slate-500">Line Invest</div>
                      <div className="text-xs font-bold font-mono-num text-[#2563EB]">
                        {formatINR(financialTotals.totalLineInvestment)}
                      </div>
                    </div>
                    <div className="glass-panel rounded-xl p-2">
                      <div className="text-[10px] text-slate-500">Cash in Hand</div>
                      <div className="text-xs font-bold font-mono-num text-slate-900">
                        {formatINR(financialTotals.cashInHand)}
                      </div>
                    </div>
                  </div>
                  <div className="glass-panel rounded-xl p-2.5 space-y-1">
                    <div className="text-[10px] font-bold text-slate-700">Active Lines ({state.lines.length})</div>
                    {state.lines.slice(0, 3).map((ln) => (
                      <div key={ln.id} className="flex justify-between text-[10px] border-t border-slate-100 pt-1">
                        <span className="truncate text-slate-700">{ln.name}</span>
                        <span className="text-[#2563EB] font-semibold">{ln.frequency}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Collection Staff Mobile Frame */}
            <div className="w-full max-w-[265px] bg-slate-900 rounded-[26px] p-2.5 shadow-lg">
              <div className="bg-[#F8FAFC] rounded-[20px] overflow-hidden text-xs">
                <div className="bg-emerald-700 text-white px-4 py-3 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm">Field Collector</div>
                    <div className="text-[10px] text-emerald-100">{firstLine?.name || 'Route Beat'}</div>
                  </div>
                  <MapPin className="w-4 h-4 text-emerald-200" />
                </div>
                <div className="p-3 space-y-2.5">
                  <div className="glass-panel rounded-xl p-2.5 space-y-1">
                    <div className="text-[10px] font-bold text-[#2563EB]">NEXT STOP #1 → #{orderedCusts.length || 1}</div>
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-slate-900">{sampleCust?.name || 'Muruganandam S'}</span>
                      <span className="text-[10px] font-mono-num text-[#2563EB]">{sampleCust?.id}</span>
                    </div>
                    <div className="text-[10px] font-mono-num text-slate-400">
                      GPS: {sampleCust?.lat || '13.0418'}, {sampleCust?.lng || '80.2341'}
                    </div>
                  </div>

                  <div className="glass-panel rounded-xl p-2.5 space-y-2">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500">Due Today:</span>
                      <span className="font-bold font-mono-num text-slate-900">₹300</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="py-1.5 text-center bg-emerald-600 text-white rounded-lg font-semibold text-[10px]">
                        Collect Cash
                      </div>
                      <div className="py-1.5 text-center bg-blue-50 text-[#2563EB] border border-blue-200 rounded-lg font-semibold text-[10px]">
                        BT Print 54mm
                      </div>
                    </div>
                  </div>

                  <div className="glass-panel rounded-xl p-2 flex items-center justify-between text-[10px]">
                    <span className="text-slate-600">Route Beat Stops</span>
                    <span className="text-emerald-700 font-bold">{orderedCusts.length} GPS Pins Ready</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Features & Release Notes */}
        <div className="xl:col-span-5 space-y-4">
          <div className="glass-panel rounded-xl p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Mobile Suite Capabilities</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {features.map((f) => {
                const Icon = f.icon;
                return (
                  <div key={f.title} className="border border-slate-200 rounded-lg p-2.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Icon className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      <span>{f.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">{f.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="glass-panel rounded-xl p-4 flex items-start gap-3">
            <div className="w-14 h-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
              <QrCode className="w-8 h-8 text-slate-700" />
            </div>
            <div className="text-xs space-y-1">
              <div className="font-bold text-slate-900">Release Notes · v2.5.0 (React Native)</div>
              <div className="text-[11px] text-slate-500 space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>Synced Line Route Point #1→#2→#3 GPS Navigation</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>54mm / 80mm Bluetooth ESC/POS thermal driver</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>Staff Login Time Window & SuperAdmin override</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
