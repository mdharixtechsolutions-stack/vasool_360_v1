import { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Smartphone, Download, WifiOff, MapPin, ShieldCheck, Navigation, ScanLine } from 'lucide-react';
import { PageHeader } from '../components/CommonUI.jsx';
import { useApp } from '../context/AppContext.jsx';

const capabilities = [
  {
    title: 'CRM sign-in and role permissions',
    description: 'Uses the existing CRM login and API. Admin or staff access is decided by the server.',
    icon: ShieldCheck,
  },
  {
    title: 'Assigned collection route',
    description: 'Collection Staff see customers from their assigned line and the route order saved in CRM.',
    icon: Navigation,
  },
  {
    title: 'GPS with collection',
    description: 'The app can attach the current location when the user grants location permission.',
    icon: MapPin,
  },
  {
    title: 'Offline collection queue',
    description: 'A collection can be queued on the phone and manually synced after the CRM connection returns.',
    icon: WifiOff,
  },
];

export function MobileAppPage({ isModal = false }) {
  const { t } = useApp();
  const [downloadOrigin, setDownloadOrigin] = useState(() => window.location.origin);
  const downloadUrl = useMemo(() => {
    const origin = downloadOrigin.trim().replace(/\/+$/, '');
    return origin ? `${origin}/downloads/Vasool360-Mobile.apk` : '';
  }, [downloadOrigin]);

  return (
    <div className="space-y-5">
      {!isModal && (
        <PageHeader
          title={t('mobileAppApk')}
          subtitle="Flutter Android app connected to the Vasool360 CRM API"
        />
      )}

      <section className="glass-panel rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Smartphone className="mt-1 h-6 w-6 shrink-0 text-[#2563EB]" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Vasool360 Mobile</h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">
                One app for Admin and Collection Staff. Sign in with the same account used by the CRM; the API applies the account’s role and permissions.
              </p>
            </div>
          </div>
          <a
            href={downloadUrl || '/downloads/Vasool360-Mobile.apk'}
            download
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
          >
            <Download className="h-4 w-4" />
            Download Android APK
          </a>
        </div>
        <p className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-500">
          API URL defaults to the Android emulator address. For a physical phone, enter the CRM computer’s reachable LAN address on the sign-in screen.
        </p>
        <div className="mt-5 grid gap-5 border-t border-slate-200 pt-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ScanLine className="h-4 w-4 text-[#2563EB]" />
              Scan to download on your phone
            </h3>
            <label htmlFor="mobile-download-origin" className="mt-3 block text-xs font-semibold text-slate-700">
              CRM address reachable from the phone
            </label>
            <input
              id="mobile-download-origin"
              type="url"
              value={downloadOrigin}
              onChange={(event) => setDownloadOrigin(event.target.value)}
              placeholder="http://192.168.1.20:3000"
              className="mt-1 w-full max-w-xl rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-slate-500">
              If this page is open at localhost, replace it with the PC’s Wi-Fi IPv4 address and port 3000. Keep the phone and PC on the same network.
            </p>
            {downloadUrl && <p className="mt-2 break-all text-[11px] text-slate-500">{downloadUrl}</p>}
          </div>
          {downloadUrl ? (
            <div className="justify-self-start rounded-xl border border-slate-200 bg-white p-3 md:justify-self-end">
              <QRCodeSVG value={downloadUrl} size={184} level="M" includeMargin />
            </div>
          ) : (
            <p className="text-sm text-rose-700">Enter a reachable CRM address to create the download QR code.</p>
          )}
        </div>
      </section>

      <section className="glass-panel rounded-xl p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-900">Implemented in the Flutter app</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {capabilities.map(({ title, description, icon: Icon }) => (
            <article key={title} className="rounded-lg border border-slate-200 bg-white/70 p-3">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Icon className="h-4 w-4 shrink-0 text-[#2563EB]" />
                {title}
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <p className="text-xs leading-relaxed text-slate-500">
        This app does not currently provide background GPS/geofencing, Bluetooth receipt printing, WhatsApp receipts, or automatic background syncing. Collection writes still go through the CRM API and its accounting rules.
      </p>
    </div>
  );
}
