import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

/**
 * Top-level React Error Boundary for Vasool360.
 * Prevents unexpected runtime errors from causing a blank white screen
 * and gives operators one-click recovery or local cache reset.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Vasool360 runtime error boundary caught:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetStorage = () => {
    try {
      localStorage.removeItem('vasool360_state_v4');
      if (typeof window !== 'undefined' && window.indexedDB) {
        window.indexedDB.deleteDatabase('vasool360_state_db');
      }
    } catch {
      // Ignore storage removal errors
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center p-6 bg-slate-100 text-slate-900">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-xl p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900">Something went wrong</h1>
                <p className="text-sm text-slate-600 mt-1">
                  Vasool360 encountered an unexpected display error. Reload the app to resume your work safely.
                </p>
              </div>
            </div>

            {this.state.error?.message && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono-num text-rose-700 break-words">
                {this.state.error.message}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={this.handleResetStorage}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset Local Cache</span>
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reload Vasool360</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
