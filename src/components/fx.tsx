import { motion } from 'motion/react';
import { cn } from '../lib/cn';

/**
 * Text that arrives word by word, each word sharpening out of a blur as it rises. Used for headlines on the intro
 * and the welcome screen; everything else in the app just fades.
 */
export function BlurText({ text, className, delay = 0, step = 0.07 }: { text: string; className?: string; delay?: number; step?: number }) {
  const words = text.split(' ');
  return (
    <span className={cn('inline', className)} aria-label={text}>
      {words.map((w, i) => (
        <motion.span
          key={i + w}
          aria-hidden="true"
          className="inline-block whitespace-pre"
          initial={{ opacity: 0, y: '0.35em', filter: 'blur(10px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ delay: delay + i * step, duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }}
        >
          {w + (i < words.length - 1 ? ' ' : '')}
        </motion.span>
      ))}
    </span>
  );
}

/** A soft light that passes over its parent now and then (the parent needs `relative overflow-hidden`). */
export function Shine({ every = 4 }: { every?: number }) {
  return (
    <motion.span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent"
      animate={{ left: ['-50%', '150%'] }}
      transition={{ duration: 1.1, ease: 'easeInOut', repeat: Infinity, repeatDelay: every }}
    />
  );
}
