import { ArrowRight, Download, Power, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GarlicNote, useGarlic, useWaitingLine, WaitingLineCard } from '../components/GarlicStatus';
import { JobLine, STAGES } from '../components/job';
import { ErrorNote, Numbered, PathChips, Step } from '../components/layout';
import { Button, Panel, StatusLine } from '../components/ui';
import { useEngine } from '../lib/engine';
import { droppedEarly, ps5LeftWaiting } from '../lib/sg';

/** Automatic tries after the PS5 drops the connection before the copy starts, and the wait before each (plus a random
 * few seconds, so copies that stopped at the same moment don't all come back at once). */
const AUTO_TRIES = 2;
const AUTO_WAIT = 20;

/** The store region of a GTA VI copy, as the engine reads it from the PS5's catalogue (state.titleCopy, job.accounts). */
const REGION: Record<string, string> = { americas: 'Americas copy', europe: 'Europe copy', japan: 'Japan copy', asia: 'Asia copy', korea: 'Korea copy' };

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

  return (
    <Step
      title="Copy your saves"
      lead="First make a spare save in the game. That spare is the one you'll edit, so your real save is never touched."
      onBack={running ? undefined : onBack}
      footerNote={
        running ? undefined : (
          <button type="button" onClick={onSaves} className="text-left text-primary underline-offset-4 hover:underline">
            Copied before? Your earlier saves are all kept on this computer: My saves
          </button>
        )
      }
      primary={
        <Button disabled={!ready} onClick={onNext}>
          Continue
          <ArrowRight className="size-4" />
        </Button>
      }
      aside={
        <Panel className="flex min-h-[300px] flex-col gap-6 p-6">
          {inLine ? (
            <WaitingLineCard line={queue.line!} status={garlic} onNow={queue.now} onLeave={queue.leave}>
              Your copy starts by itself the moment it’s your turn. Stay near your PS5: when it starts, you’ll be asked to hold the power button. Nothing on your PS5 changes while you wait.
            </WaitingLineCard>
          ) : (
            <GarlicNote status={garlic} />
          )}
          {job?.stage === 'need_power' && running ? (
            <div className="flex flex-col items-start gap-4">
              <span className="soft-pulse grid size-14 place-items-center rounded-full bg-select-soft text-select">
                <Power className="size-6" strokeWidth={2} />
              </span>
              <span className="text-[18px] font-medium">Hold the PS5 power button for 1 second</span>
              <span className="text-[14px] leading-relaxed text-muted-foreground">Press and hold about 1 second, until it beeps, then let go. The PS5 restarts into transfer mode: that's normal. Don't touch it until this finishes.</span>
            </div>
          ) : job?.stage === 'choose_account' && running ? (
            <div className="flex flex-col gap-3">
              <span className="text-[15px] font-medium">Which PS5 account?</span>
              {(job.accounts ?? []).map((a) => (
                // Engine 1.56.0 lists one entry per account and GTA VI title ID (a copy from two store regions shows
                // twice) and takes the pair back; older engines listed accounts with a save count.
                <Button
                  key={`${a.id}:${a.title ?? ''}`}
                  variant="secondary"
                  className="justify-between"
                  onClick={async () => setError(await act('/api/choose-account', a.title ? { owner: a.id, title: a.title } : { owner: a.id }))}
                >
                  {a.name}
                  <span className="text-muted-foreground">
                    {[a.region ? REGION[a.region] ?? a.region : null, a.savedAt ? `saved ${new Date(a.savedAt).toLocaleDateString()}` : null, a.saves != null ? `${a.saves} saves` : null]
                      .filter(Boolean)
                      .join(' · ') || a.title}
                  </span>
                </Button>
              ))}
            </div>
          ) : inLine ? null : job ? (
            <JobLine job={job} stages={STAGES.download} />
          ) : ready ? (
            <StatusLine state="done">Your saves are on this computer, with a backup</StatusLine>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-6">
              <div className="flex flex-col gap-2">
                <span className="text-[15px] font-medium">Ready when you are</span>
                <span className="text-[14px] leading-relaxed text-muted-foreground">
                  {garlic.blocked
                    ? 'GarlicSaves can’t take a copy right now. Join the line and the copy starts by itself on your turn. Nothing on the PS5 changes while you wait.'
                    : 'Every save comes over, plus a backup on this computer. Nothing on the PS5 changes in this step.'}
                </span>
              </div>
              <Button size="lg" className="self-start" onClick={queue.join}>
                <Download className="size-4" />
                {garlic.blocked ? 'Join the line' : 'Copy from PS5'}
              </Button>
            </div>
          )}
          {job?.status === 'error' && wait != null && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-tint/[0.03] px-4 py-3 text-[14px]">
              <RotateCw className="size-4 animate-spin text-primary [animation-duration:2.5s]" />
              <span className="flex-1">
                Trying again by itself in <span className="tabular font-medium">{wait} s</span> (try {auto + 2} of {AUTO_TRIES + 1}). Keep the PS5 on its home screen.
              </span>
              <Button variant="ghost" size="sm" onClick={() => setWait(null)}>
                Stop
              </Button>
            </div>
          )}
          {ps5LeftWaiting(job) && wait == null && (
            <div className="flex flex-col gap-3 rounded-xl border border-warn/30 bg-warn-soft/40 px-4 py-3 text-[14px] leading-relaxed">
              <span className="font-medium">Your PS5 is still on “Preparing to transfer”, waiting for this computer.</span>
              <span className="text-muted-foreground">
                Reconnect to it: no power button, no restart. Nothing on your PS5 was changed, since copying only reads your saves.
              </span>
              <Button className="self-start" onClick={() => void reconnect()}>
                <RotateCw className="size-4" />
                Reconnect to the waiting PS5
              </Button>
              <details className="text-[13px] text-muted-foreground">
                <summary className="cursor-pointer select-none">If the PS5 isn’t on that screen any more</summary>
                <ol className="mt-2 ml-4 list-decimal">
                  <li>If it’s stuck, hold the PS5 power button for about 7 seconds, until the second beep. It turns off.</li>
                  <li>Wait until its light is off, then press the power button once to turn it on.</li>
                  <li>Stay on the home screen with nothing open and press Try again (this asks for the power button once more).</li>
                </ol>
              </details>
            </div>
          )}
          {job?.status === 'error' && wait == null && !inLine && (
            <Button variant="secondary" className="self-start" onClick={queue.join}>
              {ps5LeftWaiting(job) ? 'Start over (asks for the power button)' : 'Try again'}
            </Button>
          )}
          {ready && job?.status !== 'running' && !inLine && (
            <Button variant="ghost" size="sm" className="self-start" onClick={queue.join}>
              Copy again
            </Button>
          )}
          {error && <ErrorNote>{error}</ErrorNote>}
        </Panel>
      }
    >
      <Numbered
        items={[
          <div className="flex flex-col gap-2">
            <span>
              In GTA VI, save into an <strong className="font-medium">empty slot</strong>. This is your spare copy.
            </span>
            <PathChips parts={['Pause menu', 'Game', 'Save Game', 'an empty slot']} />
          </div>,
          <div className="flex flex-col gap-2">
            <span>
              Close GTA VI completely, so the PS5 is on its home screen with nothing open. A game left open can make the PS5 drop the connection.
            </span>
            <PathChips parts={['PS button', 'highlight GTA VI', 'Options button', 'Close Game']} />
          </div>,
          <>
            Click <strong className="font-medium">Copy from PS5</strong> here.
          </>,
          <>
            When this app asks, hold the <strong className="font-medium">PS5 power button</strong> for about 1 second
            until it beeps. The PS5 restarts into transfer mode and sends the saves. That's normal.
          </>,
        ]}
      />
    </Step>
  );
}
