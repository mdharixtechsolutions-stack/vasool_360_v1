// Currency, Date, Validation, DOB Age, Date Presets, GPS, and Multi-Language WhatsApp Utilities for Vasool360
import { exportToCSV, parseCSVText } from './exportImport.js';

export { exportToCSV, parseCSVText };

/**
 * Safely converts an unknown input into a finite number.
 * @param {*} val
 * @param {number} fallback
 * @returns {number}
 */
function toFiniteNumber(val, fallback = 0) {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

/**
 * Formats an amount as Indian Rupees (₹) with tabular Indian grouping.
 * @param {number|string} amount
 * @param {boolean} showDecimals
 * @returns {string}
 */
export function formatINR(amount, showDecimals = false) {
  const num = toFiniteNumber(amount, 0);
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: showDecimals ? 2 : 0,
      maximumFractionDigits: showDecimals ? 2 : 0,
    }).format(num);
  } catch {
    return `₹${Math.round(num)}`;
  }
}

/**
 * Formats a plain numeric value using Indian number grouping.
 * @param {number|string} val
 * @returns {string}
 */
export function formatNumber(val) {
  const num = toFiniteNumber(val, 0);
  try {
    return new Intl.NumberFormat('en-IN').format(num);
  } catch {
    return String(num);
  }
}

/**
 * Returns today's local date in ISO YYYY-MM-DD format.
 * @returns {string}
 */
export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Adds a signed number of days to an ISO YYYY-MM-DD date string.
 * @param {string} dateISO
 * @param {number} days
 * @returns {string}
 */
export function addDaysISO(dateISO, days) {
  const safeISO = dateISO && String(dateISO).includes('-') ? String(dateISO) : getTodayISO();
  const [y, m, d] = safeISO.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + toFiniteNumber(days, 0));
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Adds a signed number of calendar months to an ISO YYYY-MM-DD date string.
 * @param {string} dateISO
 * @param {number} months
 * @returns {string}
 */
export function addMonthsISO(dateISO, months) {
  const safeISO = dateISO && String(dateISO).includes('-') ? String(dateISO) : getTodayISO();
  const [y, m, d] = safeISO.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1 + toFiniteNumber(months, 0), d || 1);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Calculates signed day difference (toISO - fromISO) in whole calendar days.
 * @param {string} fromISO
 * @param {string} toISO
 * @returns {number}
 */
export function diffDaysISO(fromISO, toISO) {
  if (!fromISO || !toISO) return 0;
  const [y1, m1, d1] = String(fromISO).split('-').map(Number);
  const [y2, m2, d2] = String(toISO).split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const t1 = new Date(y1, m1 - 1, d1).getTime();
  const t2 = new Date(y2, m2 - 1, d2).getTime();
  const diff = Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
  return Number.isFinite(diff) ? diff : 0;
}

/**
 * Formats an ISO date string into DD MMM YYYY display text.
 * @param {string} dateISO
 * @returns {string}
 */
export function formatDateDisplay(dateISO) {
  if (!dateISO) return '-';
  const parts = String(dateISO).split('-');
  if (parts.length !== 3) return String(dateISO);
  const [y, m, d] = parts;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = parseInt(m, 10) - 1;
  return `${d} ${months[idx] || m} ${y}`;
}

/**
 * Computes age in whole years from DOB ISO date string.
 * @param {string} dobISO
 * @param {string} asOfISO
 * @returns {number|string}
 */
export function calculateAgeFromDOB(dobISO, asOfISO = getTodayISO()) {
  if (!dobISO) return '';
  const [by, bm, bd] = String(dobISO).split('-').map(Number);
  const [ay, am, ad] = String(asOfISO).split('-').map(Number);
  if (!by || !bm || !bd || !ay || !am || !ad) return '';
  let age = ay - by;
  if (am < bm || (am === bm && ad < bd)) age -= 1;
  return age >= 0 && age <= 120 ? age : '';
}

/**
 * Returns { from, to } ISO date strings for common toolbar date presets.
 * @param {string} presetId
 * @returns {{ from: string, to: string }}
 */
export function getDatePresetRange(presetId) {
  const today = getTodayISO();
  if (presetId === 'today') return { from: today, to: today };
  if (presetId === 'yesterday') {
    const yest = addDaysISO(today, -1);
    return { from: yest, to: yest };
  }
  if (presetId === 'week') {
    const [y, m, d] = today.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const day = dt.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    return { from: addDaysISO(today, diffToMon), to: today };
  }
  if (presetId === 'month') {
    return { from: `${today.slice(0, 7)}-01`, to: today };
  }
  return { from: '', to: '' };
}

/**
 * Captures a single-moment on-demand browser GPS snapshot (with safe fallback).
 * Accepts either options ({ timeoutMs, fallback }) or legacy fallback coordinates ({ lat, lng }).
 * Always returns { ok, lat, lng, source, capturedAt }.
 * @param {Object} optionsOrFallback
 * @returns {Promise<{ ok: boolean, lat: string, lng: string, source: string, capturedAt: string }>}
 */
export function captureBrowserLocationSnapshot(optionsOrFallback = {}) {
  const defaultCoords = { lat: '13.082700', lng: '80.270700' };
  const fallback =
    optionsOrFallback?.lat && optionsOrFallback?.lng
      ? { lat: String(optionsOrFallback.lat), lng: String(optionsOrFallback.lng) }
      : optionsOrFallback?.fallback?.lat && optionsOrFallback?.fallback?.lng
      ? optionsOrFallback.fallback
      : defaultCoords;
  const timeoutMs = toFiniteNumber(optionsOrFallback?.timeoutMs, 3500);
  const stamp = () => `${getTodayISO()} ${new Date().toTimeString().slice(0, 5)}`;

  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ok: true, ...fallback, source: 'Simulated Desktop GPS', capturedAt: stamp() });
      return;
    }
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            ok: true,
            lat: pos.coords.latitude.toFixed(6),
            lng: pos.coords.longitude.toFixed(6),
            source: 'Browser GPS',
            capturedAt: stamp(),
          }),
        () => resolve({ ok: true, ...fallback, source: 'Fallback Branch GPS', capturedAt: stamp() }),
        { timeout: timeoutMs }
      );
    } catch {
      resolve({ ok: true, ...fallback, source: 'Fallback Branch GPS', capturedAt: stamp() });
    }
  });
}

/**
 * Collects client device summary and persistent browser fingerprint for audit security.
 */
export function getClientDeviceSummary() {
  if (typeof navigator === 'undefined') {
    return {
      fingerprint: 'WEB-DEV-01',
      label: 'Desktop Browser • Web Client',
      platform: 'Desktop',
      browser: 'Web Client',
      deviceId: 'WEB-DEV-01',
      osBrowser: 'Desktop Browser',
      ipAddress: '103.48.198.12',
    };
  }
  const ua = navigator.userAgent || '';
  const browser = ua.includes('Edg')
    ? 'Edge'
    : ua.includes('Chrome')
    ? 'Chrome'
    : ua.includes('Firefox')
    ? 'Firefox'
    : ua.includes('Safari')
    ? 'Safari'
    : 'Web Client';
  const os = ua.includes('Android')
    ? 'Android Mobile'
    : ua.includes('Windows')
    ? 'Windows Desktop'
    : ua.includes('Mac')
    ? 'macOS Desktop'
    : 'Linux Desktop';
  let devId = '';
  try {
    devId = localStorage.getItem('vasool360_device_id');
    if (!devId) {
      devId = `DEV-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      localStorage.setItem('vasool360_device_id', devId);
    }
  } catch {
    devId = 'DEV-WEB01';
  }
  return {
    fingerprint: devId,
    label: `${os} (${browser})`,
    platform: os,
    browser,
    deviceId: devId,
    osBrowser: `${os} · ${browser}`,
    ipAddress: '103.48.198.14',
  };
}

export function validateMobile(mobile) {
  return /^[6-9]\d{9}$/.test(String(mobile || '').trim());
}

export function validateAadhaar(aadhaar) {
  const clean = String(aadhaar || '').replace(/\s+/g, '');
  return /^\d{12}$/.test(clean);
}

export function validatePAN(pan) {
  if (!pan) return true;
  return /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(String(pan).trim().toUpperCase());
}

/**
 * Generates the next padded sequential code (e.g. CUS-0009, RCP-0014).
 * @param {string} prefix
 * @param {Array} list
 * @param {string} field
 * @param {number} pad
 * @returns {string}
 */
export function formatNextCode(prefix, list, field = 'id', pad = 4) {
  let maxNum = 0;
  (list || []).forEach((item) => {
    const val = String(item?.[field] || '');
    const match = val.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  });
  return `${prefix}${String(maxNum + 1).padStart(pad, '0')}`;
}

export function buildWhatsAppUrl(mobile, message) {
  const clean = String(mobile || '').replace(/\D/g, '');
  const phone = clean.length === 10 ? `91${clean}` : clean;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message || '')}`;
}

export function buildDueReminderMessage({
  lang = 'en',
  companyName = 'Vasool360',
  customerName,
  loanId,
  loanType,
  dueAmount,
  overdueDays = 0,
  paidCount = 0,
  totalCount = 0,
}) {
  const amtText = formatINR(dueAmount);
  const hasRatio = Number(totalCount) > 0;
  const ratioText = hasRatio ? `${Number(paidCount) || 0}/${Number(totalCount)}` : '';

  if (lang === 'ta') {
    return `வணக்கம் ${customerName || 'வாடிக்கையாளர்'},\n${companyName} நினைவூட்டல்.\nகடன் எண்: ${loanId} (${loanType})${hasRatio ? `\nதவணை நிலை (செலுத்தியது/மொத்தம்): ${ratioText}` : ''}\nநிலுவைத் தொகை: ${amtText}${overdueDays > 0 ? ` (${overdueDays} நாட்கள் தாமதம்)` : ''}.\nதயவுசெய்து இன்று செலுத்தவும். நன்றி!`;
  }
  if (lang === 'ml') {
    return `നമസ്കാരം ${customerName || 'കസ്റ്റമർ'},\n${companyName} ഓർമ്മപ്പെടുത്തൽ.\nലോൺ നമ്പർ: ${loanId} (${loanType})${hasRatio ? `\nതവണകൾ (അടച്ചത്/ആകെ): ${ratioText}` : ''}\nബാക്കി തുക: ${amtText}${overdueDays > 0 ? ` (${overdueDays} ദിവസം വൈകി)` : ''}.\nദയവായി ഇന്ന് അടയ്ക്കുക. നന്ദി!`;
  }
  if (lang === 'te') {
    return `నమస్కారం ${customerName || 'కస్టమర్'},\n${companyName} రిమైండర్.\nలోన్ నంబర్: ${loanId} (${loanType})${hasRatio ? `\nవాయిదాలు (చెల్లించినవి/మొత్తం): ${ratioText}` : ''}\nబాకీ మొత్తం: ${amtText}${overdueDays > 0 ? ` (${overdueDays} రోజులు ఆలస్యం)` : ''}.\nదయచేసి ఈరోజు చెల్లించండి. ధన్యవాదాలు!`;
  }
  if (lang === 'kn') {
    return `ನಮಸ್ಕಾರ ${customerName || 'ಗ್ರಾಹಕರೇ'},\n${companyName} ಜ್ಞಾಪನೆ.\nಸಾಲ ಸಂಖ್ಯೆ: ${loanId} (${loanType})${hasRatio ? `\nಕಂತುಗಳು (ಪಾವತಿಸಿದ/ಒಟ್ಟು): ${ratioText}` : ''}\nಬಾಕಿ ಮೊತ್ತ: ${amtText}${overdueDays > 0 ? ` (${overdueDays} ದಿನ ತಡವಾಗಿದೆ)` : ''}.\nದಯವಿಟ್ಟು ಇಂದು ಪಾವತಿಸಿ. ಧನ್ಯವಾದಗಳು!`;
  }
  if (lang === 'hi') {
    return `नमस्ते ${customerName || 'ग्राहक'},\n${companyName} की ओर से अनुस्मारक।\nलोन आईडी: ${loanId} (${loanType})${hasRatio ? `\nकिश्तें (जमा/कुल): ${ratioText}` : ''}\nबकाया राशि: ${amtText}${overdueDays > 0 ? ` (${overdueDays} दिन बकाया)` : ''}।\nकृपया आज भुगतान करें। धन्यवाद!`;
  }
  return `Dear ${customerName || 'Customer'},\nFriendly payment reminder from ${companyName}.\nLoan ID: ${loanId} (${loanType})${hasRatio ? `\nDues (Paid/Total): ${ratioText}` : ''}\nPending Due: ${amtText}${overdueDays > 0 ? ` (${overdueDays} days overdue)` : ''}.\nKindly arrange payment today. Thank you!`;
}

export function buildScheduledReminderMessage({
  bucket = 'today',
  lang = 'en',
  companyName = 'Vasool360',
  customerName,
  loanId,
  loanType,
  dueAmount,
  dueDate,
  overdueDays = 0,
}) {
  const amtText = formatINR(dueAmount);
  const dateText = dueDate ? (String(dueDate).includes('-') && String(dueDate).length === 10 ? formatDateDisplay(dueDate) : dueDate) : '';
  const normBucket = String(bucket || '').toLowerCase();
  const isTomorrow = normBucket === 'tomorrow' || normBucket === 'due tomorrow';
  const isPtp = normBucket === 'ptp' || normBucket.includes('ptp');

  if (lang === 'ta') {
    if (isTomorrow) {
      return `வணக்கம் ${customerName || 'வாடிக்கையாளர்'},\n${companyName} முன் அறிவிப்பு.\nகடன் எண்: ${loanId} (${loanType})\nநாளை (${dateText}) செலுத்த வேண்டிய தவணை: ${amtText}.\nசரியான நேரத்தில் செலுத்தவும். நன்றி!`;
    }
    if (isPtp) {
      return `வணக்கம் ${customerName || 'வாடிக்கையாளர்'},\n${companyName} வாக்குறுதி நினைவூட்டல் (${dateText}).\nகடன் எண்: ${loanId}\nதொகை: ${amtText}.\nதாங்கள் உறுதியளித்தபடி இன்று செலுத்தவும். நன்றி!`;
    }
  }
  if (isTomorrow) {
    return `Dear ${customerName || 'Customer'},\nUpcoming installment reminder from ${companyName}.\nLoan ID: ${loanId} (${loanType})\nDue Tomorrow (${dateText}): ${amtText}.\nPlease keep funds ready for collection. Thank you!`;
  }
  if (isPtp) {
    return `Dear ${customerName || 'Customer'},\nPromise-to-Pay follow-up from ${companyName}.\nLoan ID: ${loanId} (${loanType})\nCommitted Date: ${dateText} · Amount: ${amtText}.\nKindly honor your scheduled payment today. Thank you!`;
  }
  return buildDueReminderMessage({ lang, companyName, customerName, loanId, loanType, dueAmount, overdueDays });
}

export function buildLegalNoticeMessage({
  lang = 'en',
  companyName = 'Vasool360',
  customerName,
  loanId,
  outstandingAmount,
  overdueDays = 0,
}) {
  const amtText = formatINR(outstandingAmount);
  if (lang === 'ta') {
    return `*சட்டபூர்வ நிலுவை அறிவிப்பு - ${companyName}*\nஅனுப்புநர்: ${companyName}\nபெறுநர்: ${customerName}\nகடன் எண்: ${loanId}\nமொத்த நிலுவை: ${amtText} (${overdueDays} நாட்கள் தாமதம்).\n7 நாட்களுக்குள் நிலுவைத் தொகையை செலுத்தாவிட்டால் சட்ட நடவடிக்கை எடுக்கப்படும்.`;
  }
  return `*FORMAL OVERDUE DEMAND NOTICE - ${companyName}*\nBorrower: ${customerName}\nLoan Account: ${loanId}\nTotal Outstanding: ${amtText} (${overdueDays} days overdue).\nYou are requested to clear the overdue balance within 7 days to avoid legal recovery proceedings.`;
}

/**
 * Generates a customer-safe WhatsApp Mini Passbook summary without exposing internal notes.
 */
export function buildWhatsAppMiniPassbook({
  companyName = 'Vasool360',
  customerName,
  customerId,
  loanId,
  loanType,
  paidCount = 0,
  totalCount = 0,
  totalPaid = 0,
  outstanding = 0,
  lastReceipt = null,
  nextDueDate = '',
}) {
  const ratio = `${paidCount}/${totalCount}`;
  const lastLine = lastReceipt
    ? `Last Receipt: ${lastReceipt.id} (${formatINR(toFiniteNumber(lastReceipt.paidAmount) + toFiniteNumber(lastReceipt.penaltyAmount))} on ${formatDateDisplay(lastReceipt.date)})`
    : 'Last Receipt: Initial Disbursement';
  const nextLine = nextDueDate ? `Next Due Date: ${formatDateDisplay(nextDueDate)}` : 'Next Due Date: Settled';
  const custBadge = customerId ? ` (${customerId})` : '';
  return [
    `*${companyName} — Mini Passbook Statement*`,
    `Customer: ${customerName || 'Borrower'}${custBadge}`,
    `Loan Account: ${loanId} (${loanType || 'Loan'})`,
    `Installments (Paid/Total): ${ratio}`,
    `Total Paid: ${formatINR(totalPaid)}`,
    `Balance Outstanding: ${formatINR(outstanding)}`,
    lastLine,
    nextLine,
    `Thank you for banking with us!`,
  ].join('\n');
}

/**
 * Reads an uploaded File as a Data URL, downscaling/compressing raster images
 * so KYC photos, ID proofs, and company logos do not bloat localStorage quota.
 * @param {File} file
 * @param {{ maxDim?: number, quality?: number }} options
 * @returns {Promise<string>}
 */
export function readFileAsOptimizedDataUrl(file, { maxDim = 960, quality = 0.72 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file provided'));
      return;
    }
    const readRaw = () => {
      try {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Unable to read file'));
        reader.readAsDataURL(file);
      } catch (err) {
        reject(err);
      }
    };

    const isRasterImage =
      typeof document !== 'undefined' &&
      String(file.type || '').startsWith('image/') &&
      !String(file.type || '').includes('svg');

    if (!isRasterImage) {
      readRaw();
      return;
    }

    try {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Unable to read image file'));
      reader.onload = () => {
        const rawUrl = String(reader.result || '');
        const img = new Image();
        img.onload = () => {
          try {
            const w = img.naturalWidth || img.width || 0;
            const h = img.naturalHeight || img.height || 0;
            if (!w || !h) {
              resolve(rawUrl);
              return;
            }
            const scale = Math.min(1, maxDim / Math.max(w, h));
            const targetW = Math.max(1, Math.round(w * scale));
            const targetH = Math.max(1, Math.round(h * scale));
            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(rawUrl);
              return;
            }
            ctx.drawImage(img, 0, 0, targetW, targetH);
            const mime = file.type === 'image/png' && rawUrl.length < 180000 ? 'image/png' : 'image/jpeg';
            const compressed = canvas.toDataURL(mime, quality);
            resolve(compressed && compressed.length < rawUrl.length ? compressed : rawUrl);
          } catch {
            resolve(rawUrl);
          }
        };
        img.onerror = () => resolve(rawUrl);
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    } catch {
      readRaw();
    }
  });
}
