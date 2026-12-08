import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertIcon, SyncIcon } from '@primer/octicons-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  props: Props;
  public state: State = {
    hasError: false,
  };

  constructor(props: Props) {
    super(props);
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f6f8fa] flex items-center justify-center p-4 font-sans text-[#1f2328]">
          <div className="max-w-md w-full bg-white rounded-xl shadow-lg border border-[#d0d7de] p-6 text-center space-y-4">
            <div className="w-12 h-12 bg-[#ffebe9] text-[#cf222e] border border-[#ff8182]/50 rounded-lg flex items-center justify-center mx-auto">
              <AlertIcon size={24} />
            </div>
            <h2 className="text-lg font-semibold text-[#1f2328]">Something went wrong</h2>
            <p className="text-xs text-[#656d76]">
              {this.state.error?.message ||
                'An unexpected error occurred while rendering the application.'}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.clear();
                  } catch {}
                  window.location.reload();
                }}
                className="w-full bg-[#1f883d] hover:bg-[#1a7f37] text-white font-semibold py-2.5 px-4 rounded-md text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <SyncIcon size={16} />
                <span>Reset Data &amp; Reload App</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
