import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something interrupted your session. Please refresh or return to the homepage.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'You do not have permission to perform this action.';
      }
      return (
        <div className="min-h-screen bg-[#050507] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-white/10 bg-[#101015] rounded-2xl p-8 text-center">
            <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF37] mb-3">
              SheeGlam Hair &amp; Beauty Parlour
            </p>
            <h1 className="font-display text-3xl font-semibold mb-3">
              We hit a quick pause
            </h1>
            <p className="text-sm text-neutral-300 mb-6 leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/';
              }}
              className="px-6 py-3 rounded-lg bg-[#FF2D7A] text-white text-sm font-semibold hover:bg-[#e32269] transition-colors"
            >
              Return Home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
