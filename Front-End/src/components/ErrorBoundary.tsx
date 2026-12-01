import { Component, type ReactNode } from "react";

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <main className="app-error"><h1>Something went wrong</h1><button onClick={() => window.location.assign("/")}>Return home</button></main>;
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
