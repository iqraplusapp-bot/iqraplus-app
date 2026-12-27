import React, { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Terjadi kesalahan tak terduga.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F8F6] dark:bg-[#0D1210] p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6">
            <h1 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Ada kendala saat memuat tampilan
            </h1>
            <p className="mt-2 text-sm text-[#4F5E56] dark:text-[#9FB0A7] leading-relaxed">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F5132] text-white hover:bg-[#0B3E26] transition-colors"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
