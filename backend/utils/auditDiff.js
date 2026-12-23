import { isMysqlConnected } from '../config/db.js';
import { formatNextCode, getTodayISO } from '../../src/utils/formatters.js';

export async function recordActivityDiff(
  connOrStore,
  {
    action,
    entityType,
    entityId,
    loanId = null,
    customerId = null,
    receiptId = null,
    staffId = '',
    staffName = 'System',
    diff = {},
    note = '',
    date = getTodayISO(),
  }
) {
  if (isMysqlConnected() && typeof connOrStore?.execute === 'function') {
    const [rows] = await connOrStore.execute('SELECT id FROM activity_diffs ORDER BY id DESC LIMIT 1');
    const last = rows[0]?.id || 'AUD-0000';
    const nextNum = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
    const audId = `AUD-${String(nextNum).padStart(4, '0')}`;
    await connOrStore.execute(
      `INSERT INTO activity_diffs
       (id, action_name, entity_type, entity_id, loan_id, customer_id, receipt_id, staff_id, staff_name, diff_json, note, event_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        audId,
        action,
        entityType,
        entityId,
        loanId,
        customerId,
        receiptId,
        staffId,
        staffName,
        JSON.stringify(diff || {}),
        note,
        date,
      ]
    );
    return audId;
  }

  const store = connOrStore;
  const audId = formatNextCode('AUD-', store.activityAuditLogs || [], 'id', 4);
  const entry = {
    id: audId,
    timestamp: new Date().toISOString(),
    date,
    staffId,
    staffName,
    action,
    entityType,
    entityId,
    loanId,
    customerId,
    receiptId,
    ...(diff || {}),
    note,
  };
  store.activityAuditLogs = [entry, ...(store.activityAuditLogs || [])].slice(0, 150);
  return audId;
}

export async function recordGeoLog(
  connOrStore,
  { staffId = null, username = '', branchId = '', eventType = 'Login', lat = null, lng = null, deviceId = '', status = 'Success' }
) {
  if (isMysqlConnected() && typeof connOrStore?.execute === 'function') {
    const geoId = `GEO-${Date.now().toString().slice(-8)}`;
    await connOrStore.execute(
      `INSERT INTO geo_logs (id, staff_id, username, branch_id, event_type, lat, lng, device_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        geoId,
        staffId,
        username,
        branchId,
        eventType,
        lat !== '' && lat !== null ? Number(lat) : null,
        lng !== '' && lng !== null ? Number(lng) : null,
        deviceId,
        status,
      ]
    );
    return geoId;
  }

  const store = connOrStore;
  const geoId = `GEO-${Date.now().toString().slice(-8)}`;
  const row = {
    id: geoId,
    staffId,
    username,
    branchId,
    eventType,
    lat: lat || '',
    lng: lng || '',
    deviceId,
    status,
    timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
  };
  store.loginAuditLogs = [
    {
      id: `LOG-${Date.now().toString().slice(-6)}`,
      timestamp: row.timestamp,
      staffId: staffId || '',
      username,
      role: '',
      branchId,
      deviceId,
      deviceSummary: deviceId || 'Web Browser',
      gpsLat: lat || '',
      gpsLng: lng || '',
      status,
    },
    ...(store.loginAuditLogs || []),
  ].slice(0, 100);
  return geoId;
}
