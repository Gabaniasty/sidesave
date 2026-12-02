/**
 * Small pieces for showing numbers read from the save: a number that counts up to its value, a progress ring and a
 * progress bar. They only ever draw what they're given; nothing here makes a number up.
 */
import { animate, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PolarAngleAxis, RadialBar, RadialBarChart } from 'recharts';
import { cn } from '../lib/cn';

const int = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** Counts up from where it was to `value` (straight to it with reduced motion). */
export function CountUp({ value, format = (n) => int.format(n), className }: { value: number; format?: (n: number) => string; className?: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const from = useRef(reduce ? value : 0);
  useEffect(() => {
    if (reduce) {
      from.current = value;
      setShown(value);
      return;
    }
    const c = animate(from.current, value, {
      duration: 0.9,
      ease: [0.2, 0.7, 0.2, 1],
      onUpdate: (v) => {
        from.current = v;
        setShown(v);
      },
    });
    return () => c.stop();
  }, [value, reduce]);
  return <span className={cn('tabular', className)}>{format(shown)}</span>;
}

export const TONE = {
  primary: 'var(--primary)',
  ok: 'var(--ok)',
  warn: 'var(--warn)',
  ink: 'rgb(243 241 236 / 0.82)',
} as const;
export type Tone = keyof typeof TONE;

/** A ring filled to value/of, with whatever goes in the middle. */
export function Ring({ value, of, size = 112, thickness = 9, tone = 'primary', children }: { value: number; of: number; size?: number; thickness?: number; tone?: Tone; children?: ReactNode }) {
  const reduce = useReducedMotion();
  const pct = of > 0 ? Math.max(0, Math.min(100, (value / of) * 100)) : 0;
  const outer = size / 2;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <RadialBarChart
        width={size}
        height={size}
        cx={outer}
        cy={outer}
        innerRadius={outer - thickness}
        outerRadius={outer}
        barSize={thickness}
        data={[{ v: pct }]}
        startAngle={90}
        endAngle={-270}
        margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
      >
        <PolarAngleAxis type="number" domain={[0, 100]} tick={false} axisLine={false} angleAxisId={0} />
        <RadialBar
          dataKey="v"
          angleAxisId={0}
          cornerRadius={thickness}
          background={{ fill: 'rgb(255 255 255 / 0.07)' }}
          fill={TONE[tone]}
          isAnimationActive={!reduce}
          animationDuration={900}
          animationEasing="ease-out"
        />
      </RadialBarChart>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** A slim bar filled to value/of; `next` shows where a pending change takes it. */
export function Meter({ value, of, next, tone = 'primary', className }: { value: number; of: number; next?: number; tone?: Tone; className?: string }) {
  const w = (n: number) => `${of > 0 ? Math.max(0, Math.min(100, (n / of) * 100)) : 0}%`;
  return (
    <div className={cn('relative h-1.5 overflow-hidden rounded-full bg-white/[0.07]', className)}>
      {next != null && next > value && (
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full bg-primary/30 bar-flow"
          initial={{ width: w(value) }}
          animate={{ width: w(next) }}
          transition={{ duration: 0.7, ease: [0.2, 0.7, 0.2, 1] }}
        />
      )}
      <motion.div
        className="absolute inset-y-0 left-0 rounded-full"
        style={{ background: TONE[tone] }}
        initial={{ width: 0 }}
        animate={{ width: w(next != null && next < value ? next : value) }}
        transition={{ duration: 0.8, ease: [0.2, 0.7, 0.2, 1] }}
      />
    </div>
  );
}
