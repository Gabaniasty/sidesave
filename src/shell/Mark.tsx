import { cn } from '../lib/cn';
import { isDemo } from '../lib/sg';

/** GTA 6 Unlocks' mark: a blue rounded square with an open lock-ring and the "6". Our own, simple and small. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-6', className)} aria-hidden="true">
      <rect width="24" height="24" rx="7" className="fill-primary" />
      <path d="M8 10.5V9a4 4 0 0 1 7.6-1.7" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
      <text x="12" y="18.4" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="white" fontFamily="Inter Variable, Inter, sans-serif">
        6
      </text>
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <LogoMark />
      <span className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">GTA 6 Unlocks</span>
      {isDemo() && <span className="rounded-md bg-tint/[0.06] px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">demo</span>}
    </span>
  );
}
