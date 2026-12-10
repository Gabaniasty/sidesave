import { ArrowRight, Gamepad2, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Button } from '../components/ui';
import { Callout, Card, Path } from '../kit/Page';
import { easeOut, page, pop, rise, spring } from '../kit/motion';
import { cn } from '../lib/cn';
import { missionName, slotTitle, type Slot } from '../lib/sg';

/** A few soft dots that drift out from the check and fade: angle (deg), distance (px), size (px), colour token. */
const CONFETTI = [
  { a: -150, d: 92, s: 8, c: 'bg-primary' },
  { a: -118, d: 112, s: 6, c: 'bg-ok' },
  { a: -78, d: 104, s: 7, c: 'bg-warn' },
  { a: -42, d: 96, s: 6, c: 'bg-select' },
  { a: -12, d: 116, s: 8, c: 'bg-ok' },
  { a: 24, d: 98, s: 5, c: 'bg-primary' },
  { a: 156, d: 104, s: 6, c: 'bg-warn' },
  { a: 192, d: 90, s: 5, c: 'bg-select' },
  { a: 128, d: 118, s: 7, c: 'bg-ok' },
  { a: 60, d: 110, s: 5, c: 'bg-primary' },
];

/**
 * Done (0.5.0): a short celebration, then the one thing to do in the game. A big check draws itself in a soft ring
 * while a few dots drift out; the title; the Load Game instruction as a callout; one primary action and a text link.
 */
export function Done({ slot, restored, onMore, onRestore }: { slot: Slot; restored: boolean; onMore: () => void; onRestore: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <motion.div variants={page} initial="initial" animate="enter" className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-6 px-6 pt-14 pb-10 text-center">
        <Celebrate />

        <motion.div variants={rise} className="flex flex-col items-center gap-2">
          <span className="eyebrow text-ok">{restored ? 'Restored' : 'Sent'}</span>
          <h1 className="text-[30px] leading-[1.12] font-semibold tracking-[-0.03em]">
            {restored ? 'Your original saves are back.' : 'Your edited save is on the PS5.'}
          </h1>
          <p className="max-w-[46ch] text-[15px] leading-relaxed text-muted-foreground">
            {restored ? 'Everything is as it was before you edited.' : 'Load it from the game’s menu. Your other saves are exactly where they were.'}
          </p>
        </motion.div>

        {!restored && (
          <div className="w-full text-left">
            <Callout tone="select" icon={Gamepad2} title="In GTA VI: Load Game, not Continue">
              <span className="flex flex-col gap-2.5">
                <Path parts={['Pause menu', 'Game', 'Load Game', `${slotTitle(slot)} · ${missionName(slot)}`]} />
                <span>
                  Load the spare, not Continue. The game's autosave follows whichever save you play, so to go back to your normal game, load your own save the
                  same way.
                </span>
              </span>
            </Callout>
          </div>
        )}

        <motion.div variants={rise} className="flex flex-col items-center gap-3 pt-1">
          <Button size="lg" onClick={onMore} className="group">
            Make more changes
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Button>
          {!restored && !confirm && (
            <button type="button" onClick={() => setConfirm(true)} className="text-[13px] font-medium text-muted-foreground hover:text-foreground hover:underline">
              Put my originals back instead
            </button>
          )}
        </motion.div>

        <AnimatePresence initial={false}>
          {!restored && confirm && (
            <motion.div key="confirm" variants={pop} initial="initial" animate="enter" exit="exit" className="w-full">
              <Card className="flex flex-col items-center gap-4 p-5">
                <span className="flex items-center gap-2 text-[14px] font-medium">
                  <RotateCcw className="size-4 text-muted-foreground" strokeWidth={1.75} />
                  Put your original saves back?
                </span>
                <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                  This sends the saves exactly as they were before editing. You'll do the same three PS5 steps as before.
                </p>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={onRestore}>
                    Restore originals
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
                    Cancel
                  </Button>
                </div>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

/** The big check: a soft ring pops in, the tick draws itself, a few dots drift out and fade. */
function Celebrate() {
  return (
    <motion.div variants={rise} className="relative grid size-28 place-items-center" aria-hidden="true">
      {CONFETTI.map((p, i) => {
        const r = (p.a * Math.PI) / 180;
        return (
          <motion.span
            key={i}
            className={cn('absolute top-1/2 left-1/2 rounded-full opacity-0', p.c)}
            style={{ width: p.s, height: p.s, marginLeft: -p.s / 2, marginTop: -p.s / 2 }}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
            animate={{ x: Math.cos(r) * p.d, y: Math.sin(r) * p.d, opacity: [0, 0.9, 0], scale: [0.4, 1, 0.8] }}
            transition={{ duration: 1.5, delay: 0.35 + (i % 4) * 0.05, ease: easeOut, times: [0, 0.25, 1] }}
          />
        );
      })}
      <motion.span
        className="absolute inset-3 rounded-full bg-ok-soft"
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: [0.4, 1.12, 1], opacity: 1 }}
        transition={{ duration: 0.7, ease: easeOut }}
      />
      <motion.span className="relative grid size-16 place-items-center rounded-full bg-ok shadow-[var(--lift-2)]" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring, delay: 0.12 }}>
        <svg viewBox="0 0 24 24" className="size-8 text-on-status" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round">
          <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.38, ease: easeOut }} />
        </svg>
      </motion.span>
    </motion.div>
  );
}
