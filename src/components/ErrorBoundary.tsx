import React from "react";

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("LunarQuest render failure", error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--surface-window)] p-8 text-[var(--text-primary)]">
        <div className="max-w-md space-y-4 border border-[var(--border-strong)] bg-[var(--surface-raised)] p-6">
          <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-tertiary)]">
            Runtime fault
          </div>
          <h1 className="text-lg font-semibold tracking-tight">LunarQuest could not render this view.</h1>
          <p className="text-sm leading-6 text-[var(--text-secondary)]">{this.state.error.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="border border-[var(--border-strong)] bg-[var(--text-primary)] px-4 py-2 text-xs font-semibold text-[var(--text-inverted)]"
          >
            Reload application
          </button>
        </div>
      </div>
    );
  }
}
