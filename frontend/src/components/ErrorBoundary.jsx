import { Component } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected error occurred while loading this page.',
    };
  }

  componentDidCatch() {
    // Error is already captured in state for user-friendly recovery UI.
  }

  handleReload = () => {
    window.location.reload();
  };

  handleHome = () => {
    window.location.href = '/';
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isChunkError = /dynamically imported module|loading chunk|failed to fetch/i.test(
      this.state.errorMessage
    );

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] px-4 py-8 text-[#0F172A]">
        <div className="w-full max-w-md rounded-2xl border border-[#E8E4DC] bg-white p-5 sm:p-6 text-center shadow-editorial">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/70">
            <AlertTriangle className="h-6 w-6" />
          </span>
          <h1 className="mt-4 font-display text-xl font-bold text-[#0F172A]">
            {isChunkError ? 'A new version is available' : 'Something went wrong'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
            {isChunkError
              ? 'We updated TravelAI while this tab was open. Reload to get the latest version.'
              : 'This screen hit an unexpected snag. Try reloading or head back to the home page.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="btn-primary h-9 px-5"
            >
              <RotateCcw className="h-4 w-4" /> Reload Page
            </button>
            <button
              type="button"
              onClick={this.handleHome}
              className="btn-secondary h-9 px-5"
            >
              <Home className="h-4 w-4" /> Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
