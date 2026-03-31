import React from "react";

interface State { hasError: boolean; error: Error | null }

export class ErrorBoundary extends React.Component<{ children: React.ReactNode; fallback?: React.ReactNode }, State> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-8">
          <div className="max-w-lg w-full border border-destructive/30 bg-destructive/5 rounded-xl p-8 text-center space-y-4">
            <p className="text-4xl">⚠️</p>
            <h2 className="text-xl font-display font-bold text-destructive">SYSTEM_ERROR</h2>
            <p className="text-sm text-muted-foreground font-mono">{this.state.error?.message ?? "An unexpected error occurred."}</p>
            <button
              onClick={() => { this.setState({ hasError: false, error: null }); window.location.reload(); }}
              className="mt-4 px-4 py-2 rounded-md bg-primary/10 border border-primary/30 text-primary text-sm font-mono hover:bg-primary/20 transition-colors"
            >
              RELOAD_SYSTEM
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
