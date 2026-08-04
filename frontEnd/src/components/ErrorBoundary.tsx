import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { failed: boolean };

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep diagnostics useful without exposing stack traces to customers.
    console.error("YasGo interface error", { message: error.message, info });
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="page error-page" role="alert">
        <img src="/yasgo-truck-logo.png" alt="YasGo" />
        <span className="eyebrow">A quick reset</span>
        <h1>That screen needs a fresh start.</h1>
        <p>Your session and deliveries are safe. Reload YasGo to continue.</p>
        <button className="button button--primary" onClick={() => window.location.reload()}>
          Reload YasGo
        </button>
      </main>
    );
  }
}
