import React, { useRef, useState } from 'react';
import { Calendar, Download, FileSpreadsheet, Printer, Upload, X } from 'lucide-react';
import { getDatePresetRange } from '../utils/formatters.js';
import { parseCSVText } from '../utils/exportImport.js';

/**
 * Reusable Table Toolbar for Date Filtering + Quick Presets + CSV Import + UTF-8 BOM CSV Export + Clean Print
 */
export function TableToolbar({
  fromDate = '',
  toDate = '',
  onDateChange,
  showDateFilter = true,
  onExportCSV,
  onImportRows,
  onDownloadSampleCSV,
  importTitle = 'Import Records from CSV',
  importSubtitle = 'Select a UTF-8 .csv file exported from Excel or Vasool360',
  onPrint,
  extraLeft = null,
  extraRight = null,
}) {
  const [importOpen, setImportOpen] = useState(false);
  const [previewRows, setPreviewRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [activePreset, setActivePreset] = useState('');
  const fileRef = useRef(null);

  const presets = [
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: 'week', label: 'This Week' },
    { id: 'month', label: 'This Month' },
    { id: 'all', label: 'All' },
  ];

  const applyPreset = (id) => {
    setActivePreset(id);
    const { from, to } = getDatePresetRange(id);
    onDateChange?.(from, to);
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = parseCSVText(reader.result);
          setPreviewRows(parsed);
        } catch {
          setPreviewRows([]);
        }
      };
      reader.onerror = () => setPreviewRows([]);
      reader.readAsText(file);
    } catch {
      setPreviewRows([]);
    }
  };

  const handleConfirmImport = () => {
    if (previewRows.length === 0) return;
    onImportRows?.(previewRows);
    setPreviewRows([]);
    setFileName('');
    setImportOpen(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const previewKeys = previewRows.length > 0 ? Object.keys(previewRows[0]).slice(0, 5) : [];

  return (
    <>
      <div className="glass-panel rounded-xl px-3.5 py-2.5 mb-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5">
          {showDateFilter && onDateChange && (
            <>
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <Calendar className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                <span className="font-semibold">From</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setActivePreset('');
                    onDateChange(e.target.value, toDate);
                  }}
                  className="px-2.5 py-1.5 text-xs font-mono-num bg-white border border-slate-200 rounded-lg text-slate-800"
                />
                <span className="font-semibold">To</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setActivePreset('');
                    onDateChange(fromDate, e.target.value);
                  }}
                  className="px-2.5 py-1.5 text-xs font-mono-num bg-white border border-slate-200 rounded-lg text-slate-800"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 bg-slate-100/90 p-0.5 rounded-lg border border-slate-200/80">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activePreset === p.id
                        ? 'bg-[#2563EB] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </>
          )}
          {extraLeft}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {extraRight}
          {onImportRows && (
            <button
              type="button"
              onClick={() => {
                setPreviewRows([]);
                setFileName('');
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Import CSV</span>
            </button>
          )}
          {onExportCSV && (
            <button
              type="button"
              onClick={onExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => (onPrint ? onPrint() : window.print())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Reusable CSV Import Modal */}
      {importOpen && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm no-print"
          onClick={() => setImportOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">{importTitle}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{importSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center bg-slate-50/70">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileSelect}
                  className="block mx-auto text-xs text-slate-600"
                />
                <p className="text-xs text-slate-500 mt-2">
                  {fileName
                    ? `Loaded "${fileName}" — ${previewRows.length} valid row(s) detected`
                    : 'Choose a .csv file to preview rows before inserting into live state.'}
                </p>
              </div>

              {previewRows.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        {previewKeys.map((k) => (
                          <th key={k} className="text-left px-3 py-2 capitalize">
                            {k}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewRows.slice(0, 15).map((r, i) => (
                        <tr key={i}>
                          {previewKeys.map((k) => (
                            <td key={k} className="px-3 py-1.5 text-slate-700 truncate max-w-[160px]">
                              {r[k]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/60 flex items-center justify-between gap-2">
              <div>
                {onDownloadSampleCSV && (
                  <button
                    type="button"
                    onClick={onDownloadSampleCSV}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#2563EB] bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Sample CSV</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={previewRows.length === 0}
                  onClick={handleConfirmImport}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-40 rounded-lg cursor-pointer"
                >
                  Import {previewRows.length} Record(s)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
