import { Component, type ReactNode } from 'react';
import { Button } from './ui';

/** Keeps a problem in one editor tab inside that tab: the other tabs, and every change already picked, stay. */
export class TabBoundary extends Component<{ name: string; children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`[${this.props.name}]`, error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex flex-col items-start gap-3 rounded-xl border border-bad/25 bg-bad-soft p-5 text-[14px] leading-relaxed">
        <span className="font-medium text-bad">The {this.props.name} tab hit a problem it couldn’t show.</span>
        <span className="text-foreground/80">
          Your other changes are safe. Try again, or carry on in another tab. Details: {this.state.error.message}
        </span>
        <Button size="sm" variant="secondary" onClick={() => this.setState({ error: null })}>
          Try again
        </Button>
      </div>
    );
  }
}
