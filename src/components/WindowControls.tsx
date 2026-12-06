import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * The window's own minimise / maximise / close buttons. The desktop window is frameless, so the app draws these and
 * drives the real window through window.sidesave.win. Marked no-drag so they always take clicks, even though the bar
 * around them drags the window. Renders nothing in the browser (demo) where there's no window to drive.
 */
export function WindowControls({ className }: { className?: string }) {
  const win = typeof window !== 'undefined' ? window.sidesave?.win : undefined;
  const [max, setMax] = useState(false);

  useEffect(() => {
    if (!win) return;
    void win.isMaximized().then(setMax);
    return win.onMaximizeChange(setMax);
  }, [win]);

  if (!win) return null;

  return (
    <div className={cn('no-drag flex shrink-0 items-center', className)}>
      <Btn label="Minimise" onClick={() => win.minimize()}>
        <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden="true">
          <line x1="1" y1="5" x2="9" y2="5" stroke="currentColor" strokeWidth="1" />
        </svg>
      </Btn>
      <Btn label={max ? 'Restore' : 'Maximise'} onClick={() => win.toggleMaximize()}>
        {max ? (
          <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1">
            <rect x="1" y="2.6" width="5.4" height="5.4" />
            <path d="M3.2 2.6 V1 H8.6 V6.4 H7" />
          </svg>
        ) : (
          <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1">
            <rect x="1" y="1" width="8" height="8" />
          </svg>
        )}
      </Btn>
      <Btn label="Close" close onClick={() => win.close()}>
        <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden="true" stroke="currentColor" strokeWidth="1.1">
          <line x1="1.2" y1="1.2" x2="8.8" y2="8.8" />
          <line x1="8.8" y1="1.2" x2="1.2" y2="8.8" />
        </svg>
      </Btn>
    </div>
  );
}

function Btn({ label, onClick, close, children }: { label: string; onClick: () => void; close?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'grid h-8 w-11 place-items-center text-muted-foreground transition-colors first:rounded-l-lg last:rounded-r-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        close ? 'hover:bg-[#e81123] hover:text-white' : 'hover:bg-white/[0.09] hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}
