import { motion } from 'motion/react';
import { cn } from '../lib/cn';

/**
 * Calm's loading pieces (0.5.0). Ring: a thin blue arc for "working" inline. Dots: three soft dots, the assistant
 * "typing". Shimmer: a skeleton block while something loads. Line: a hairline that sweeps, for page-level loading.
 */
export function Ring({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-4 animate-spin text-primary [animation-duration:0.9s]', className)} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="2.5" />
      <path d="M21.5 12a9.5 9.5 0 0 0-9.5-9.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function Dots({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1', className)} aria-label="Working">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="size-1.5 rounded-full bg-current"
          animate={{ opacity: [0.25, 1, 0.25], y: [0, -2, 0] }}
          transition={{ duration: 1, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
        />
      ))}
    </span>
  );
}

export function Shimmer({ className }: { className?: string }) {
  return <span className={cn('skel block h-4 w-full', className)} aria-hidden="true" />;
}

export function Line({ className }: { className?: string }) {
  return (
    <span className={cn('relative block h-0.5 w-full overflow-hidden rounded-full bg-tint/[0.06]', className)} aria-hidden="true">
      <span className="boot-sweep absolute inset-y-0 w-1/3 rounded-full bg-primary" />
    </span>
  );
}

/** Rows of skeleton that look like the list that's coming. */
export function RowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-xl border border-line p-3">
          <span className="skel size-9 rounded-[10px]" />
          <div className="flex flex-1 flex-col gap-2">
            <Shimmer className="h-3.5 w-2/5" />
            <Shimmer className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
