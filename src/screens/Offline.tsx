import { ChevronDown, Play, PlugZap } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId, useState } from 'react';
import { APP_NAME } from '../components/layout';
import { Button } from '../components/ui';
import { Ring } from '../kit/Loader';
import { Hero } from '../kit/Page';
import { ease, rise } from '../kit/motion';
import { cn } from '../lib/cn';

/**
 * The save engine isn't answering: one calm centred state. What to do (reopen the app), a live "still looking" line,
 * the demo as the one action and Back as a link. The project-folder way of starting it is folded away.
 */
export function Offline({ onBack, onDemo }: { onBack: () => void; onDemo: () => void }) {
  const [more, setMore] = useState(false);
  const id = useId();
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="m-auto flex w-full max-w-[560px] flex-col items-center gap-2 px-6 py-10">
        <Hero
          icon={PlugZap}
          tone="warn"
          title="The save engine isn’t answering"
          actions={
            <div className="flex flex-col items-center gap-3">
              <Button size="lg" onClick={onDemo}>
                <Play className="size-4" />
                Try the demo instead
              </Button>
              <button type="button" onClick={onBack} className="text-[13px] font-medium text-muted-foreground hover:text-foreground hover:underline">
                Back to home
              </button>
            </div>
          }
        >
          <p>
            The part that talks to your PS5 and to GarlicSaves runs on its own, and it isn’t running yet. Close {APP_NAME} and open it again:
            it starts the engine by itself.
          </p>
          <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-line bg-subtle px-3 py-1.5 text-[13px]" aria-live="polite">
            <Ring className="size-3.5" />
            Looking for the engine. This screen moves on by itself.
          </span>
        </Hero>

        <motion.div variants={rise} initial="initial" animate="enter" className="flex w-full flex-col items-center">
          <button type="button" aria-expanded={more} aria-controls={id} onClick={() => setMore((m) => !m)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-select hover:underline">
            Running from the project folder?
            <ChevronDown className={cn('size-3.5 transition-transform duration-200', more && 'rotate-180')} />
          </button>
          <AnimatePresence initial={false}>
            {more && (
              <motion.div id={id} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease }} className="w-full overflow-hidden">
                <p className="mt-3 rounded-xl border border-line bg-subtle/60 px-4 py-3 text-center text-[13.5px] leading-relaxed text-muted-foreground">
                  Double-click <strong className="font-medium text-foreground">start.bat</strong> and leave its window open.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
}
