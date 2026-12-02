import { ArrowLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Credits } from './Credits';
import { UpdateButton } from './UpdateButton';
import { useEngine } from '../lib/engine';
import { isDemo } from '../lib/sg';
import { Button } from './ui';

export const APP_NAME = 'Sidesave';

export const STEPS = ['Connect', 'Sign in', 'Pair', 'Copy saves', 'Choose save', 'Edit', 'Send back'] as const;

export function Mark({ className }: { className?: string }) {
  // Two stacked slots: your save stays put, the copy sits beside it.
  return (
    <svg viewBox="0 0 24 24" className={cn('size-[22px]', className)} aria-hidden="true">
      <rect x="3" y="5.5" width="11" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <rect x="10" y="3.5" width="11" height="14" rx="2.5" fill="currentColor" />
    </svg>
  );
}

export function TopBar() {
  const { state, offline } = useEngine();
  const [credits, setCredits] = useState(false);
  const ps5 = state?.console;
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line px-5">
      <Credits open={credits} onClose={() => setCredits(false)} />
      <div className="flex items-center gap-2.5">
        <Mark />
        <span className="text-[15px] font-semibold tracking-[-0.01em]">{APP_NAME}</span>
        {isDemo() && (
          <span className="ml-2 rounded-md border border-dashed border-line-strong px-1.5 py-0.5 font-mono text-[11px] text-muted">
            demo
          </span>
        )}
      </div>
      <div className="flex items-center gap-5 text-[13px] text-muted">
        <UpdateButton />
        {state?.garlic?.signedIn && <span className="hidden sm:inline">GarlicSaves · signed in</span>}
        <span className="flex items-center gap-2">
          <span className={cn('size-2 rounded-full', offline ? 'bg-bad' : ps5 ? 'bg-ok' : 'bg-line-strong')} />
          {offline ? 'Engine not running' : ps5 ? `${ps5.name} · ${ps5.host}` : 'No PS5 connected'}
        </span>
        <button
          type="button"
          onClick={() => setCredits(true)}
          title="Based on Save Garage by NotHGM. Credits and licences"
          className="rounded-md px-2 py-1 text-muted hover:bg-subtle hover:text-ink"
        >
          Credits
        </button>
      </div>
    </header>
  );
}

export function Progress({ step }: { step: number }) {
  return (
    <div className="mx-auto w-full max-w-[1080px] px-6 pt-8 sm:px-12">
      <div className="mb-3 flex items-baseline justify-between text-[13px]">
        <span className="text-muted">
          Step <span className="tabular text-ink">{step + 1}</span> of {STEPS.length}
        </span>
        <span className="text-muted">{STEPS[step]}</span>
      </div>
      <ol className="flex gap-1.5" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li
            key={label}
            aria-current={i === step ? 'step' : undefined}
            className={cn('h-[3px] flex-1 rounded-full transition-colors', i <= step ? 'bg-ink' : 'bg-line')}
          >
            <span className="sr-only">
              {label}
              {i < step ? ' (done)' : ''}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

type StepProps = {
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
  aside?: ReactNode;
  onBack?: () => void;
  primary?: ReactNode;
  footerNote?: ReactNode;
  wide?: boolean;
};

/** Words on the left, the thing you act on to the right. Footer stays put. */
export function Step({ title, lead, children, aside, onBack, primary, footerNote, wide }: StepProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          className={cn(
            'screen-in mx-auto grid w-full max-w-[1080px] gap-x-16 gap-y-10 px-6 py-10 sm:px-12 sm:py-12',
            !wide && 'lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]',
            wide && 'max-w-[1240px]',
          )}
        >
          <div className="flex min-w-0 flex-col gap-4">
            <h1 className="text-[30px] leading-[1.15] font-semibold tracking-[-0.025em]">{title}</h1>
            {lead && <p className="max-w-[56ch] text-[16px] leading-relaxed text-muted">{lead}</p>}
            {children && <div className="mt-4 min-w-0">{children}</div>}
          </div>
          {aside && <div className="min-w-0">{aside}</div>}
        </div>
      </div>
      <footer className="shrink-0 border-t border-line bg-bg">
        <div
          className={cn(
            'mx-auto flex w-full max-w-[1080px] items-center justify-between gap-4 px-6 py-4 sm:px-12',
            wide && 'max-w-[1240px]',
          )}
        >
          <div className="flex min-w-0 items-center gap-4">
            {onBack ? (
              <Button variant="ghost" onClick={onBack} className="-ml-3 px-3">
                <ArrowLeft className="size-4" />
                Back
              </Button>
            ) : (
              <span />
            )}
            {footerNote && <span className="hidden truncate text-[13px] text-muted md:inline">{footerNote}</span>}
          </div>
          {primary}
        </div>
      </footer>
    </div>
  );
}

export function Numbered({ items }: { items: ReactNode[] }) {
  return (
    <ol className="flex flex-col">
      {items.map((item, i) => (
        <li key={i} className="flex gap-4 border-t border-line py-4 first:border-t-0 first:pt-0">
          <span className="tabular w-5 shrink-0 pt-px font-mono text-[13px] text-muted">{i + 1}</span>
          <div className="min-w-0 text-[15px] leading-relaxed">{item}</div>
        </li>
      ))}
    </ol>
  );
}

export function PathChips({ parts }: { parts: string[] }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      {parts.map((p, i) => (
        <span key={p + i} className="flex items-center gap-1">
          <span className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-[14px] whitespace-nowrap">{p}</span>
          {i < parts.length - 1 && <span className="text-muted">›</span>}
        </span>
      ))}
    </span>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-bad-soft px-4 py-3 text-[14px] leading-relaxed text-bad">{children}</p>;
}
