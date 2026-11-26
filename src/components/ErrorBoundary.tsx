import React, { Component, type ReactNode } from 'react';
import { RefreshCw, Home, Trash2 } from 'lucide-react';
import { purgeAccufastStorage } from '../lib/storage-cleanup';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Uncaught error caught by ErrorBoundary:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    window.location.href = '/';
  };

  private handleClearCache = () => {
    try {
      purgeAccufastStorage();
    } catch {
      // ignore
    }
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#F7F7F7] px-6 py-10 text-center font-sans">
          <img src="/illustrations/error-500.jpg" alt="" className="w-full max-w-[520px] max-h-[48vh] object-contain select-none" draggable={false} />
          <h1 className="text-[22px] font-bold text-[#212B36] mt-4">Oops, something went wrong</h1>
          <p className="text-[14px] text-[#646B72] mt-1.5">Your saved data is safe.</p>
          {this.state.error?.message && (
            <div className="mt-3 max-w-md w-full p-3 bg-white border border-[#E6EAED] rounded-lg text-[12px] text-[#646B72] text-left overflow-x-auto max-h-24">
              {this.state.error.message}
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button type="button" onClick={this.handleReload} className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#FE9F43] hover:bg-[#E8892B] text-white text-[14px] font-semibold cursor-pointer">
              <RefreshCw className="w-4 h-4" />Reload
            </button>
            <button type="button" onClick={this.handleGoHome} className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#092C4C] text-white text-[14px] font-semibold cursor-pointer">
              <Home className="w-4 h-4" />Home
            </button>
            <button type="button" onClick={this.handleClearCache} className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-white border border-[#E6EAED] text-[#212B36] text-[14px] font-semibold cursor-pointer">
              <Trash2 className="w-4 h-4" />Clear cache
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
