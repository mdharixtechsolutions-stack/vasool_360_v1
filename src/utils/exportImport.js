// UTF-8 BOM CSV Export (Tamil & Indian scripts Excel-safe), CSV Import Parser, and JSON/SQL DB Snapshot Utilities

/**
 * Exports tabular data to a UTF-8 BOM CSV file safe for Microsoft Excel & Indian scripts.
 * @param {string} filename
 * @param {string[]} headers
 * @param {Array<Array>} rows
 */
export function exportToCSV(filename, headers = [], rows = []) {
  try {
    const escapeCell = (cell) => {
      const str = String(cell ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const csvBody = [
      (headers || []).map(escapeCell).join(','),
      ...(rows || []).map((r) => (Array.isArray(r) ? r.map(escapeCell).join(',') : '')),
    ].join('\r\n');

    // Prepend UTF-8 BOM (\uFEFF) so Microsoft Excel opens Tamil, Malayalam, Telugu, Kannada & Hindi cleanly
    const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = String(filename || 'vasool360-export.csv');
    link.setAttribute('download', safeName.endsWith('.csv') ? safeName : `${safeName}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error('Failed to export CSV:', err);
  }
}

/**
 * Parses CSV text (stripping UTF-8 BOM if present) into lowercase-keyed row objects.
 * @param {string} text
 * @returns {Array<Object>}
 */
export function parseCSVText(text) {
  try {
    const cleanText = String(text || '').replace(/^\uFEFF/, '');
    const lines = cleanText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];

    const splitLine = (line) => {
      const out = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };

    const headers = splitLine(lines[0]).map((h) => h.toLowerCase().trim());
    return lines.slice(1).map((ln) => {
      const vals = splitLine(ln);
      const obj = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = vals[idx] ?? '';
      });
      return obj;
    });
  } catch (err) {
    console.error('Failed to parse CSV:', err);
    return [];
  }
}

/**
 * Triggers browser download of a formatted JSON file.
 * @param {string} filename
 * @param {*} data
 */
export function downloadJSONFile(filename, data) {
  try {
    const json = JSON.stringify(data ?? {}, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename || 'vasool360-backup.json');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error('Failed to download JSON backup:', err);
  }
}

function sqlVal(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '0';
  if (typeof val === 'boolean') return val ? '1' : '0';
  const s = typeof val === 'object' ? JSON.stringify(val) : String(val);
  return `'${s.replace(/'/g, "''")}'`;
}

/**
 * Exports current state into portable MySQL/MariaDB INSERT statements.
 * @param {Object} state
 */
export function exportStateToSQL(state = {}) {
  try {
    const lines = [
      '-- Vasool360 MySQL / MariaDB Portable Snapshot',
      `-- Generated At: ${new Date().toISOString()}`,
      `-- Tenant: ${state.settings?.company?.name || 'Vasool360'}`,
      '',
    ];

    const tables = [
      ['branches', state.branches || []],
      ['collection_lines', state.lines || []],
      ['customers', state.customers || []],
      ['loans', (state.loans || []).map(({ schedule, ...rest }) => rest)],
      ['collections', state.collections || []],
      ['account_ledgers', state.accountLedgers || []],
      ['account_entries', state.accountEntries || []],
      ['staff', (state.staff || []).map(({ permissions, ...rest }) => rest)],
      ['document_vault', state.documentVault || []],
      ['referrals', state.referrals || []],
    ];

    tables.forEach(([tbl, rows]) => {
      lines.push(`-- Table: ${tbl} (${rows.length} rows)`);
      rows.forEach((row) => {
        const cols = Object.keys(row || {});
        if (cols.length === 0) return;
        const colList = cols.map((c) => `\`${c}\``).join(', ');
        const valList = cols.map((c) => sqlVal(row[c])).join(', ');
        lines.push(`INSERT INTO \`${tbl}\` (${colList}) VALUES (${valList});`);
      });
      lines.push('');
    });

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'application/sql;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `vasool360-db-snapshot-${new Date().toISOString().slice(0, 10)}.sql`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error('Failed to export SQL snapshot:', err);
  }
}
