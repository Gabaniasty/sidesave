import { ArrowRight, ChevronDown, Info, Link2, RotateCcw, Unlink } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { openHelp } from '../components/HelpCenter';
import { JobLine, STAGES } from '../components/job';
import { ErrorNote } from '../components/layout';
import { Button, DoneMark } from '../components/ui';
import { Ring } from '../kit/Loader';
import { Card, Chip, Page, PageFooter, Path } from '../kit/Page';
import { fade, pop, rise, stagger } from '../kit/motion';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';

/**
 * Pair (0.5.0): one focused card in the middle. The PS5 menu path on top, then the single thing that matters right
 * now: start pairing, the PS5 being waited on (a ring and one line, with the engine's real stages under it), or the
 * check that pops in once it's paired. The rare help sits folded under "Having trouble?".
 */
export function Pair({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { state, act } = useEngine();
  const [error, setError] = useState<string | null>(null);
  const job = state?.job?.kind === 'pair' ? state.job : null;
  const running = job?.status === 'running';
  const [confirmForget, setConfirmForget] = useState(false);
  const forget = async () => {
    setConfirmForget(false);
    setError(await act('/api/pair/forget', {}));
  };
  const pair = async () => setError(await act('/api/pair', {}));

  const phase = state?.paired && !running ? 'paired' : job && job.status !== 'done' ? (job.status === 'error' ? 'failed' : 'waiting') : 'idle';
  const waitingOnPs5 = job?.stage === 'pair_waiting_console';

  return (
    <Page
      center
      width="sm"
      title="Pair your PS5"
      subtitle="Your PS5 moves saves with its own Data Transfer. Pairing lets it trust this PC. Once per PS5."
      footer={
        <PageFooter
          onBack={running ? undefined : onBack}
          note={running ? 'Keep Data Transfer open on the PS5.' : undefined}
          primary={
            <Button disabled={!state?.paired || running} onClick={onNext}>
              Continue
              <ArrowRight className="size-4" />
            </Button>
          }
        />
      }
    >
      <Card className="flex flex-col overflow-hidden">
        {/* Where to go on the PS5. */}
        <div className="flex flex-col items-center gap-2.5 border-b border-line bg-subtle/60 px-6 py-5 text-center">
          <span className="eyebrow text-muted-foreground">On your PS5, open</span>
          <span className="flex justify-center [&>span]:justify-center">
            <Path parts={['Settings', 'System', 'System Software', 'Data Transfer']} />
          </span>
          <span className="text-[13px] text-muted-foreground">
            Then pick <strong className="font-medium text-foreground">Save Garage Pairing</strong> from the list.
          </span>
        </div>

        {/* The one thing that matters now. */}
        <div className="flex min-h-[260px] flex-col justify-center px-6 py-7 sm:px-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={phase} variants={fade} initial="initial" animate="enter" exit="exit" className="flex flex-col">
              {phase === 'idle' && (
                <div className="flex flex-col items-center gap-4 text-center">
                  <span className="grid size-14 place-items-center rounded-2xl bg-select-soft text-select">
                    <Link2 className="size-6" strokeWidth={1.75} />
                  </span>
                  <p className="max-w-[40ch] text-[14px] leading-relaxed text-muted-foreground">
                    Start here first, then open Data Transfer on the PS5. It finds this PC by itself.
                  </p>
                  <Button size="lg" onClick={() => void pair()}>
                    <Link2 className="size-4" />
                    Start pairing
                  </Button>
                </div>
              )}

              {(phase === 'waiting' || phase === 'failed') && job && (
                <div className="flex flex-col gap-6">
                  {phase === 'waiting' && (
                    <div className="flex flex-col items-center gap-3 text-center" aria-live="polite">
                      <Ring className="size-9" />
                      <span className="text-[15px] font-medium">
                        {waitingOnPs5 ? (
                          <>
                            On your PS5, pick <span className="text-select">Save Garage Pairing</span>
                          </>
                        ) : (
                          'The PS5 answered. Reading its request…'
                        )}
                      </span>
                    </div>
                  )}
                  <JobLine job={job} stages={STAGES.pair} />
                  {phase === 'failed' && (
                    <Button className="self-center" onClick={() => void pair()}>
                      <RotateCcw className="size-4" />
                      Try again
                    </Button>
                  )}
                </div>
              )}

              {phase === 'paired' && (
                <motion.div variants={stagger(0.08)} initial="initial" animate="enter" className="flex flex-col items-center gap-4 text-center">
                  <motion.span variants={pop} className="relative grid place-items-center">
                    <motion.span
                      className="absolute size-16 rounded-full bg-ok-soft"
                      initial={{ scale: 0.6, opacity: 0.9 }}
                      animate={{ scale: 1.8, opacity: 0 }}
                      transition={{ duration: 0.9, ease: 'easeOut' }}
                      aria-hidden="true"
                    />
                    <DoneMark size={56} />
                  </motion.span>
                  <motion.div variants={rise} className="flex flex-col items-center gap-2">
                    <span className="text-[20px] font-semibold tracking-[-0.02em]">Paired with this PS5</span>
                    <Chip tone="neutral">CE-112069-9 on the PS5 is normal</Chip>
                  </motion.div>
                  <motion.p variants={rise} className="max-w-[44ch] text-[13.5px] leading-relaxed text-muted-foreground">
                    The PS5 now shows <strong className="font-medium text-foreground">Can’t transfer data</strong>. Pairing only reads its request: press OK
                    and go back to the home screen.
                  </motion.p>
                  <motion.div variants={rise} className="w-full">
                    <AnimatePresence mode="wait" initial={false}>
                      {confirmForget ? (
                        <motion.div key="confirm" variants={fade} initial="initial" animate="enter" exit="exit" className="flex flex-col gap-3 rounded-xl border border-line bg-subtle p-4 text-left">
                          <span className="text-[13.5px] leading-relaxed">
                            Forget the pairing with this PS5? You pair again before the next copy. Nothing on the PS5 or in your saves changes.
                          </span>
                          <span className="flex gap-2">
                            <Button size="sm" variant="secondary" onClick={() => void forget()}>
                              <Unlink className="size-3.5" />
                              Yes, forget it
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setConfirmForget(false)}>
                              Cancel
                            </Button>
                          </span>
                        </motion.div>
                      ) : (
                        <motion.span key="link" variants={fade} initial="initial" animate="enter" exit="exit" className="block">
                          <button type="button" onClick={() => setConfirmForget(true)} className="text-[13px] font-medium text-muted-foreground hover:text-foreground hover:underline">
                            Forget this pairing
                          </button>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.div>
                </motion.div>
              )}
            </motion.div>
          </AnimatePresence>

          <AnimatePresence initial={false}>
            {error && (
              <motion.div key="error" variants={fade} initial="initial" animate="enter" exit="exit" className="pt-5">
                <ErrorNote>{error}</ErrorNote>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </Card>

      <motion.div variants={rise} className="flex justify-center">
        <Trouble />
      </motion.div>
    </Page>
  );
}

/** "Having trouble?": the rare help, folded away. */
function Trouble() {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex w-full flex-col items-center">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground"
      >
        Having trouble?
        <ChevronDown className={cn('size-3.5 transition-transform duration-200', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 0.61, 0.36, 1] }}
            className="w-full overflow-hidden"
          >
            <ul className="mt-3 flex flex-col gap-2.5 rounded-2xl border border-line bg-subtle/60 p-4 text-left text-[13px] leading-relaxed text-muted-foreground">
              <Tip>
                <strong className="font-medium text-foreground">Not showing up on the PS5?</strong> Make sure Windows has your home network set to Private, then close and
                reopen Data Transfer on the PS5.
              </Tip>
              <Tip>
                <strong className="font-medium text-foreground">Why “Save Garage”?</strong> That’s the name of the engine inside this app.
              </Tip>
              <Tip>
                <button type="button" onClick={openHelp} className="font-medium text-select hover:underline">
                  Run the connection check
                </button>{' '}
                to test the network and firewall, with a one-click fix.
              </Tip>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Tip({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <Info className="mt-[3px] size-3.5 shrink-0 text-faint" strokeWidth={1.75} />
      <span>{children}</span>
    </li>
  );
}
