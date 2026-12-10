/**
 * Calm's motion (0.5.0): short, soft and purposeful. Pages rise in with a light blur, lists arrive one row after the
 * other, things that change pop gently, and nothing bounces. Everything respects "reduce motion" (MotionConfig in App).
 */
import type { Transition, Variants } from 'motion/react';

export const ease = [0.22, 0.61, 0.36, 1] as const;
export const easeOut = [0.16, 1, 0.3, 1] as const;

export const soft: Transition = { duration: 0.32, ease };
export const spring: Transition = { type: 'spring', stiffness: 380, damping: 32, mass: 0.8 };

/** A whole page: rises 10px out of a slight blur. */
export const page: Variants = {
  initial: { opacity: 0, y: 10, filter: 'blur(4px)' },
  enter: { opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' }, transition: { duration: 0.42, ease: easeOut, when: 'beforeChildren', staggerChildren: 0.05 } },
  exit: { opacity: 0, y: -6, filter: 'blur(2px)', transition: { duration: 0.18, ease } },
};

/** A group whose children come in one after another. */
export const stagger = (gap = 0.05, delay = 0): Variants => ({
  initial: {},
  enter: { transition: { staggerChildren: gap, delayChildren: delay } },
});

/** One child of a stagger: rises a little. */
export const rise: Variants = {
  initial: { opacity: 0, y: 8 },
  enter: { opacity: 1, y: 0, transition: { duration: 0.38, ease: easeOut } },
};

/** Fades in place (no movement), for text that replaces text. */
export const fade: Variants = {
  initial: { opacity: 0 },
  enter: { opacity: 1, transition: { duration: 0.25, ease } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

/** Something new that should be noticed: a soft scale-in. */
export const pop: Variants = {
  initial: { opacity: 0, scale: 0.94 },
  enter: { opacity: 1, scale: 1, transition: spring },
  exit: { opacity: 0, scale: 0.97, transition: { duration: 0.14 } },
};

/** Menus and popovers: drop 4px and fade. */
export const menu: Variants = {
  initial: { opacity: 0, y: -4, scale: 0.98 },
  enter: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease: easeOut } },
  exit: { opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } },
};
