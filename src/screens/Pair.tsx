import { ArrowRight, Link2, Unlink } from 'lucide-react';
import { useState } from 'react';
import { JobLine, STAGES } from '../components/job';
import { ErrorNote, Numbered, PathChips, Step } from '../components/layout';
import { Button, Panel, StatusLine } from '../components/ui';
import { useEngine } from '../lib/engine';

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

  return (
    <Step
      title="Pair your PS5"
      lead="Your PS5 moves saves with its own Data Transfer feature. Pairing lets it trust this computer. You only do this once per PS5."
      onBack={running ? undefined : onBack}
      primary={
        <Button disabled={!state?.paired || running} onClick={onNext}>
          Continue
          <ArrowRight className="size-4" />
        </Button>
      }
      aside={
        <Panel className="flex flex-col gap-6 p-6">
          {state?.paired && !running ? (
            <div className="flex flex-col gap-4">
              <StatusLine state="done">Paired with this PS5</StatusLine>
              {confirmForget ? (
                <div className="flex flex-col gap-3 rounded-xl border border-line bg-white/[0.03] p-4">
                  <span className="text-[14px] leading-relaxed">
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
                </div>
              ) : (
                <Button size="sm" variant="ghost" className="self-start" onClick={() => setConfirmForget(true)}>
                  <Unlink className="size-3.5" />
                  Forget this pairing
                </Button>
              )}
            </div>
          ) : job && job.status !== 'done' ? (
            <JobLine job={job} stages={STAGES.pair} />
          ) : (
            <Button className="self-start" onClick={async () => setError(await act('/api/pair', {}))}>
              <Link2 className="size-4" />
              Start pairing
            </Button>
          )}
          {job?.status === 'error' && (
            <Button variant="secondary" className="self-start" onClick={async () => setError(await act('/api/pair', {}))}>
              Try again
            </Button>
          )}
          {error && <ErrorNote>{error}</ErrorNote>}
        </Panel>
      }
    >
      <Numbered
        items={[
          <>
            Press <strong className="font-medium">Start pairing</strong> here.
          </>,
          <div className="flex flex-col gap-2">
            <span>On your PS5, open</span>
            <PathChips parts={['Settings', 'System', 'System Software', 'Data Transfer']} />
          </div>,
          <>
            The PS5 looks for devices. Pick <strong className="font-medium">Save Garage Pairing</strong> (the engine
            inside this app uses that name).
          </>,
          <>
            When this screen says Paired, the PS5 shows <strong className="font-medium">Can’t transfer data</strong>{' '}
            (CE-112069-9). That’s normal: pairing only reads its request. Press OK and go back to the home screen.
          </>,
        ]}
      />
      <p className="mt-6 text-[13px] leading-relaxed text-muted-foreground">
        Not showing up on the PS5? Make sure Windows has your home network set to Private, then close and reopen Data
        Transfer on the PS5.
      </p>
    </Step>
  );
}
