import { ArrowRight, Download, Power } from 'lucide-react';
import { useState } from 'react';
import { JobLine, STAGES } from '../components/job';
import { ErrorNote, Numbered, PathChips, Step } from '../components/layout';
import { Button, Panel, StatusLine } from '../components/ui';
import { useEngine } from '../lib/engine';

export function CopySaves({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { state, act } = useEngine();
  const [error, setError] = useState<string | null>(null);
  const job = state?.job?.kind === 'download' ? state.job : null;
  const running = job?.status === 'running';
  const ready = !!state?.hasSession && !running;
  const start = async () => setError(await act('/api/download', {}));

  return (
    <Step
      title="Copy your saves"
      lead="First make a spare save in the game. That spare is the one you'll edit, so your real save is never touched."
      onBack={running ? undefined : onBack}
      primary={
        <Button disabled={!ready} onClick={onNext}>
          Continue
          <ArrowRight className="size-4" />
        </Button>
      }
      aside={
        <Panel className="flex min-h-[300px] flex-col gap-6 p-6">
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
                <Button key={a.id} variant="secondary" className="justify-between" onClick={async () => setError(await act('/api/choose-account', { owner: a.id }))}>
                  {a.name}
                  <span className="text-muted-foreground">{a.saves} saves</span>
                </Button>
              ))}
            </div>
          ) : job ? (
            <JobLine job={job} stages={STAGES.download} />
          ) : ready ? (
            <StatusLine state="done">Your saves are on this computer, with a backup</StatusLine>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-6">
              <div className="flex flex-col gap-2">
                <span className="text-[15px] font-medium">Ready when you are</span>
                <span className="text-[14px] leading-relaxed text-muted-foreground">
                  Every save comes over, plus a backup on this computer. Nothing on the PS5 changes in this step.
                </span>
              </div>
              <Button size="lg" className="self-start" onClick={() => void start()}>
                <Download className="size-4" />
                Copy from PS5
              </Button>
            </div>
          )}
          {job?.status === 'error' && (
            <Button variant="secondary" className="self-start" onClick={() => void start()}>
              Try again
            </Button>
          )}
          {ready && job?.status !== 'running' && (
            <Button variant="ghost" size="sm" className="self-start" onClick={() => void start()}>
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
          <>Press the PS button to go back to the PS5 home screen.</>,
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
