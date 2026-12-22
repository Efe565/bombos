import { Component, type ReactNode } from "react";

/** Tek bir kutu çizilirken hata verirse yalnızca o kutu düşer, tuvalin geri kalanı çalışır. */
export class ErrorBoundary extends Component<
  { children: ReactNode; fallback: (retry: () => void) => ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback(() => this.setState({ failed: false })) : this.props.children;
  }
}
