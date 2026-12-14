import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class FirebaseErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let friendly = 'An unexpected error occurred while synchronizing workspace data.';
      try {
        const parsed = JSON.parse(this.state.errorMessage) as {
          error?: string;
          operationType?: string;
        };
        if (parsed?.error) {
          friendly = `Cloud data operation (${parsed.operationType || 'sync'}) could not be completed: ${parsed.error}`;
        }
      } catch {
        friendly = this.state.errorMessage || friendly;
      }

      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] p-6 text-[#0F172A]">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3 text-amber-700">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-base font-bold text-[#091729]">
                  Workspace Recovery
                </h1>
                <p className="text-xs text-[#64748B]">GLOBAL E-MARKETPLACE</p>
              </div>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[#334155]">{friendly}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.reload();
              }}
              className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#091729] px-4 text-xs font-semibold text-white hover:bg-[#1E4FD6]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reload Marketplace</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
