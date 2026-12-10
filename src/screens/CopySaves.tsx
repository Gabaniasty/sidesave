import { ArrowRight, Check, ChevronRight, Download, HardDrive, Power, RotateCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GarlicNote, useGarlic, useWaitingLine, WaitingLineCard } from '../components/GarlicStatus';
import { JobLine, STAGES } from '../components/job';
import { ErrorNote } from '../components/layout';
import { Button, IconWell } from '../components/ui';
import { Ring } from '../kit/Loader';
import { Callout, Card, Chip, Hero, Page, PageFooter, Path, Row, RowList, Stepper, type StepState } from '../kit/Page';
import { pop, rise } from '../kit/motion';
import { useEngine } from '../lib/engine';
import { droppedEarly, ps5LeftWaiting, type Job } from '../lib/sg';

/** Automatic tries after the PS5 drops the connection before the copy starts, and the wait before each (plus a random
 * few seconds, so copies that stopped at the same moment don't all come back at once). */
const AUTO_TRIES = 2;
const AUTO_WAIT = 20;

/** The store region of a GTA VI copy, as the engine reads it from the PS5's catalogue (state.titleCopy, job.accounts). */
const REGION: Record<string, string> = { americas: 'Americas copy', europe: 'Europe copy', japan: 'Japan copy', asia: 'Asia copy', korea: 'Korea copy' };

type Phase = 'prepare' | 'line' | 'running' | 'error' | 'done';

/** One phase's body: swaps with a short rise, so the screen visibly turns into the next state. */
function Phased({ k, children }: { k: string; children: ReactNode }) {
  return (
    <motion.div key={k} variants={rise} initial="initial" animate="enter" exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }} className="flex flex-col gap-4">
      {children}
    </motion.div>
  );
}

/**
 * Copy (0.5.0): prepare, then progress. Before: a three-step checklist (spare save, close the game, copy) and the one
 * button. While copying: the screen becomes one live card (the stage, a bar, the power-button moment called out when
 * the PS5 needs it), nothing else. After: how many saves came over and that they're backed up, then Continue.
 */
export function CopySaves({ onBack, onNext, onSaves }: { onBack: () => void; onNext: () => void; onSaves: () => void }) {
  const { state, act } = useEngine();
  const [error, setError] = useState<string | null>(null);
  const job = state?.job?.kind === 'download' ? state.job : null;
  const running = job?.status === 'running';
  const ready = !!state?.hasSession && !running;
  const [auto, setAuto] = useState(0); // automatic tries used since the last one the player started
  const [wait, setWait] = useState<number | null>(null);
  const seen = useRef<number | null>(job?.status === 'error' ? job.id : null); // a failure from before this screen opened isn't retried
  const run = async () => setError(await act('/api/download', {}));
  /** Connect to a PS5 already waiting in Data Transfer mode, with the approval it already gave (no power button). */
  const reconnect = async () => {
    setAuto(0);
    setWait(null);
    setError(await act('/api/download', { resume: true }));
  };
  const start = async () => {
    setAuto(0);
    setWait(null);
    await run();
  };
  // While GarlicSaves is down, limiting us or out of transfer keys, a copy started now would fail or stop halfway:
  // the player waits in line instead, and the copy starts by itself on their turn.
  const garlic = useGarlic();
  const queue = useWaitingLine(garlic, start, 'GarlicSaves is ready and your copy is starting. Hold the PS5 power button when the app asks.');
  const inLine = !!queue.line && !running;

  // The PS5 sometimes drops the connection before anything is copied (a slow key service, or the PS5 busy). Nothing has
  // changed on either side then, so try again by itself, twice, with a short wait the player can see and stop.
  useEffect(() => {
    if (!job || job.status !== 'error' || seen.current === job.id) return;
    seen.current = job.id;
    if (droppedEarly(job) && auto < AUTO_TRIES) setWait(AUTO_WAIT + Math.floor(Math.random() * 12));
  }, [job, auto]);
  useEffect(() => {
    if (wait == null) return;
    if (wait <= 0) {
      setWait(null);
      setAuto((n) => n + 1);
      if (garlic.blocked) queue.join(); // GarlicSaves can't take it right now: wait in line rather than fail again
      else void run();
      return;
    }
    const t = setTimeout(() => setWait((w) => (w == null ? null : w - 1)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wait]);

  // The checklist before the copy: ticked by the player as they go (a guide only, it never holds the copy back).
  const [ticked, setTicked] = useState(0);

  const phase: Phase = running ? 'running' : inLine ? 'line' : job?.status === 'error' ? 'error' : ready ? 'done' : 'prepare';
  const count = state?.slots?.length ?? 0;
  const skipped = state?.skipped?.length ?? 0;

  const subtitle = {
    prepare: 'First make a spare save in the game. That spare is the one you’ll edit, so your real save is never touched.',
    line: 'GarlicSaves can’t take a copy right now. You’re in line, and the copy starts by itself on your turn.',
    running: 'Stay near your PS5 and leave it alone until this finishes. Copying only reads your saves.',
    error: 'The copy stopped before it finished.',
    done: 'Every save is on this computer now, with a backup.',
  }[phase];

  const stepState = (i: number): StepState => (i < ticked ? 'done' : i === ticked ? 'now' : 'next');
  const tick = (i: number) => (
    <Button variant="secondary" size="sm" onClick={() => setTicked(i + 1)}>
      <Check className="size-3.5" />
      Done
    </Button>
  );

  // The PS5 was left on "Preparing to transfer": reconnect to it with the approval it already gave.
  const reconnectNote = (
    <Callout
      tone="warn"
      icon={Power}
      title="Your PS5 is still on “Preparing to transfer”, waiting for this computer."
      action={
        <div className="flex flex-col items-start gap-3">
          <Button onClick={() => void reconnect()}>
            <RotateCw className="size-4" />
            Reconnect to the waiting PS5
          </Button>
          <details className="group text-[13px] text-muted-foreground">
            <summary className="flex cursor-pointer list-none items-center gap-1 select-none hover:text-foreground">
              <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
              If the PS5 isn’t on that screen any more
            </summary>
            <ol className="mt-2 ml-5 flex list-decimal flex-col gap-1">
              <li>If it’s stuck, hold the PS5 power button for about 7 seconds, until the second beep. It turns off.</li>
              <li>Wait until its light is off, then press the power button once to turn it on.</li>
              <li>Stay on the home screen with nothing open and press Start over (this asks for the power button once more).</li>
            </ol>
          </details>
        </div>
      }
    >
      Reconnect to it: no power button, no restart. Nothing on your PS5 was changed, since copying only reads your saves.
    </Callout>
  );

  return (
    <Page
      title={phase === 'done' ? 'Your saves are copied' : 'Copy your saves'}
      subtitle={subtitle}
      width="md"
      footer={
        <PageFooter
          onBack={running ? undefined : onBack}
          note={
            running ? undefined : (
              <button type="button" onClick={onSaves} className="text-left text-select underline-offset-4 hover:underline">
                Copied before? Your earlier saves are kept on this computer: My saves
              </button>
            )
          }
          primary={
            phase === 'prepare' ? (
              <Button onClick={queue.join}>
                <Download className="size-4" />
                {garlic.blocked ? 'Join the line' : 'Copy my saves'}
              </Button>
            ) : ready ? (
              <Button onClick={onNext}>
                Continue
                <ArrowRight className="size-4" />
              </Button>
            ) : undefined
          }
        />
      }
    >
      {!inLine && garlic.level === 'down' && (
        <motion.div variants={rise}>
          <GarlicNote status={garlic} />
        </motion.div>
      )}

      <AnimatePresence mode="wait">
        {phase === 'prepare' && (
          <Phased k="prepare">
            <Card className="p-6">
              <Stepper
                steps={[
                  {
                    key: 'spare',
                    state: stepState(0),
                    title: 'Save into an empty slot in the game',
                    body: (
                      <div className="flex flex-col gap-2.5">
                        <span>This is your spare copy, the one you’ll edit.</span>
                        <Path parts={['Pause menu', 'Game', 'Save Game', 'an empty slot']} />
                      </div>
                    ),
                    action: ticked === 0 ? tick(0) : undefined,
                  },
                  {
                    key: 'close',
                    state: stepState(1),
                    title: 'Close the game',
                    body: (
                      <div className="flex flex-col gap-2.5">
                        <span>Leave the PS5 on its home screen with nothing open. A game left open can make the PS5 drop the connection.</span>
                        <Path parts={['PS button', 'highlight GTA VI', 'Options button', 'Close Game']} />
                      </div>
                    ),
                    action: ticked === 1 ? tick(1) : undefined,
                  },
                  {
                    key: 'copy',
                    state: stepState(2),
                    title: 'Copy',
                    body: (
                      <span>
                        Press <strong className="font-medium text-foreground">{garlic.blocked ? 'Join the line' : 'Copy my saves'}</strong> below. When this app asks, hold the{' '}
                        <strong className="font-medium text-foreground">PS5 power button</strong> for about 1 second, until it beeps. The PS5 restarts into transfer mode and
                        sends the saves: that’s normal.
                      </span>
                    ),
                  },
                ]}
              />
            </Card>
            <Callout tone={garlic.blocked ? 'warn' : 'ok'} icon={garlic.blocked ? TriangleAlert : ShieldCheck}>
              {garlic.blocked
                ? 'GarlicSaves can’t take a copy right now. Join the line and the copy starts by itself on your turn. Nothing on the PS5 changes while you wait.'
                : 'Every save comes over, plus a backup on this computer. Nothing on the PS5 changes in this step.'}
            </Callout>
          </Phased>
        )}

        {phase === 'line' && (
          <Phased k="line">
            <WaitingLineCard line={queue.line!} status={garlic} onNow={queue.now} onLeave={queue.leave}>
              Your copy starts by itself the moment it’s your turn. Stay near your PS5: when it starts, you’ll be asked to hold the power button. Nothing on your PS5 changes while you wait.
            </WaitingLineCard>
            {ps5LeftWaiting(job) && wait == null && reconnectNote}
          </Phased>
        )}

        {phase === 'running' && job && (
          <Phased k="running">
            <LiveCard job={job} onAccount={async (body) => setError(await act('/api/choose-account', body))} />
          </Phased>
        )}

        {phase === 'error' && job && (
          <Phased k="error">
            <Card className="flex flex-col gap-5 p-6">
              <JobLine job={job} stages={STAGES.download} />
              <AnimatePresence>
                {wait != null && (
                  <motion.div
                    key="auto"
                    variants={pop}
                    initial="initial"
                    animate="enter"
                    exit="exit"
                    className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-subtle px-4 py-3 text-[13.5px]"
                  >
                    <Ring />
                    <span className="flex-1">
                      Trying again by itself in <span className="tabular font-medium">{wait} s</span> (try {auto + 2} of {AUTO_TRIES + 1}). Keep the PS5 on its home screen.
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => setWait(null)}>
                      Stop
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
              {ps5LeftWaiting(job) && wait == null && reconnectNote}
              {wait == null && (
                <Button variant="secondary" className="self-start" onClick={queue.join}>
                  <RotateCw className="size-4" />
                  {ps5LeftWaiting(job) ? 'Start over (asks for the power button)' : 'Try again'}
                </Button>
              )}
            </Card>
          </Phased>
        )}

        {phase === 'done' && (
          <Phased k="done">
            <Card className="px-6 pb-4">
              <Hero
                icon={Check}
                tone="ok"
                title={count ? `${count} save${count === 1 ? '' : 's'} came over from your PS5` : 'Your saves are on this computer'}
                actions={
                  <Button variant="ghost" size="sm" onClick={queue.join}>
                    <RotateCw className="size-3.5" />
                    Copy again
                  </Button>
                }
              >
                Every one is backed up on this PC before anything is edited, and nothing on the PS5 changed. Next, pick your spare save.
              </Hero>
              <div className="flex flex-wrap justify-center gap-2 border-t border-line pt-4">
                <Chip tone="ok" icon={HardDrive}>
                  On this PC
                </Chip>
                <Chip tone="ok" icon={ShieldCheck}>
                  Backed up
                </Chip>
                {skipped > 0 && (
                  <Chip tone="warn" icon={TriangleAlert}>
                    {skipped} couldn’t be read, they go back unchanged
                  </Chip>
                )}
              </div>
            </Card>
          </Phased>
        )}
      </AnimatePresence>

      {error && (
        <motion.div variants={rise}>
          <ErrorNote>{error}</ErrorNote>
        </motion.div>
      )}
    </Page>
  );
}

/**
 * The copy while it runs: one card. The stage and a bar across the whole copy at the top; the power-button moment and
 * the account question called out when the PS5 needs them; the engine's own live detail (JobLine) under it.
 */
function LiveCard({
  job,
  onAccount,
}: {
  job: Job;
  onAccount: (body: { owner: string; title?: string }) => void;
}) {
  const stages = STAGES.download;
  const power = job.stage === 'need_power';
  const account = job.stage === 'choose_account';

  return (
    <Card className="flex flex-col gap-5 p-6">
      <div className="flex items-center gap-3 border-b border-line pb-4">
        <IconWell tone="select">
          <Ring className="size-[18px]" />
        </IconWell>
        <span className="flex-1 text-[14px] font-medium">Copying from your PS5</span>
        <Chip tone="neutral">Don’t turn off the PS5</Chip>
      </div>
      {account ? <span className="text-[17px] font-semibold tracking-[-0.01em]">Which PS5 account?</span> : <JobLine job={job} stages={stages} />}

      <AnimatePresence mode="wait" initial={false}>
        {power && (
          <motion.div
            key="power"
            variants={pop}
            initial="initial"
            animate="enter"
            exit="exit"
            className="flex items-start gap-4 rounded-2xl border border-primary/25 bg-select-soft p-5"
            aria-live="assertive"
          >
            <span className="soft-pulse grid size-12 shrink-0 place-items-center rounded-full bg-panel text-select shadow-[var(--lift-1)]">
              <Power className="size-5" strokeWidth={2} />
            </span>
            <span className="flex min-w-0 flex-col gap-1.5">
              <span className="text-[17px] font-semibold tracking-[-0.01em]">Hold the PS5 power button for 1 second</span>
              <span className="text-[14px] leading-relaxed text-muted-foreground">
                Press and hold about 1 second, until it beeps, then let go. The PS5 restarts into transfer mode: that’s normal. Don’t touch it until this finishes.
              </span>
            </span>
          </motion.div>
        )}
        {account && (
          <motion.div key="account" variants={pop} initial="initial" animate="enter" exit="exit" className="flex flex-col gap-3">
            <span className="text-[13.5px] text-muted-foreground">Your PS5 has GTA VI saves on more than one account or copy. Pick the one to copy.</span>
            <RowList>
              {(job.accounts ?? []).map((a) => (
                // Engine 1.56.0 lists one entry per account and GTA VI title ID (a copy from two store regions shows
                // twice) and takes the pair back; older engines listed accounts with a save count.
                <Row
                  key={`${a.id}:${a.title ?? ''}`}
                  title={a.name}
                  meta={
                    [a.region ? REGION[a.region] ?? a.region : null, a.savedAt ? `saved ${new Date(a.savedAt).toLocaleDateString()}` : null, a.saves != null ? `${a.saves} saves` : null]
                      .filter(Boolean)
                      .join(' · ') || a.title
                  }
                  right={<ChevronRight className="size-4 text-faint" />}
                  onClick={() => onAccount(a.title ? { owner: a.id, title: a.title } : { owner: a.id })}
                />
              ))}
            </RowList>
          </motion.div>
        )}
      </AnimatePresence>

    </Card>
  );
}
