import { Check, Gamepad2, Lock, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CeTransferHelp } from '../components/CeTransferHelp';
import { Ipv6Help } from '../components/Ipv6Help';
import { JobLine, STAGES } from '../components/job';
import { ErrorNote, Numbered, PathChips, Step } from '../components/layout';
import { Button, Panel, Tag } from '../components/ui';
import { cn } from '../lib/cn';
import { lines, toPatch, type Draft } from '../lib/draft';
import { fixFor } from '../lib/fixes';
import { useEngine } from '../lib/engine';
import { errorText, slotTitle, type Slot } from '../lib/sg';

/** What to do on the PS5 before pressing Send. */
const BEFORE = [
  {
    id: 'sync',
    title: 'Turn off auto-sync of saved data',
    body: 'Otherwise the PS Plus cloud copy can replace the new one.',
    path: ['Settings', 'Saved Data and Game/App Settings', 'Auto-Sync Saved Data', 'Off'],
  },
  {
    id: 'del',
    title: 'Delete the GTA VI saved data on your PS5',
    body: 'The PS5 only takes a transfer when the game has no saves. Skip this and the PS5 shows “Couldn’t transfer data (CE-112069-9)”. Every save comes back in this transfer, and the backup on this computer stays.',
    path: ['Settings', 'Saved Data and Game/App Settings', 'Saved Data (PS5)', 'Console Storage', 'Delete', 'Grand Theft Auto VI'],
  },
] as const;

export function Send({
  mode,
  slot,
  draft,
  onBack,
  onDone,
  onFix,
}: {
  mode: 'edits' | 'restore';
  slot: Slot;
  draft: Draft;
  onBack: () => void;
  onDone: () => void;
  /** Apply a fix to the picks and go back to the editor. */
  onFix: (fn: (d: Draft) => Draft) => void;
}) {
  const { state, act } = useEngine();
  const [error, setError] = useState<string | null>(null);
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState(false);
  const started = useRef(false);

  // Save the changes into the spare (or put the originals back) as soon as this screen opens.
  useEffect(() => {
    if (started.current || !state) return;
    started.current = true;
    void (async () => {
      setError(mode === 'edits' ? await act('/api/patch', toPatch(draft, slot, state.selectionId)) : await act('/api/restore', { slot: slot.file, selectionId: state.selectionId }));
    })();
  }, [state, act, draft, slot, mode]);

  const job = state?.job;
  const patchJob = job?.kind === 'patch' || job?.kind === 'restore' ? job : null;
  const uploadJob = job?.kind === 'upload' ? job : null;
  const saved = !!state?.readyToUpload && !(patchJob?.status === 'running');
  const sent = uploadJob?.status === 'done';
  const waitingForPs5 = sending && uploadJob?.status === 'running' && ['preparing', 'waiting_console', 'console_connected', 'waiting_receipts'].includes(uploadJob.stage);
  // The PS5 has connected and now shows "Select what to transfer": the moment the player has to choose.
  const choosing = waitingForPs5 && uploadJob?.stage === 'console_connected';

  useEffect(() => {
    if (sending && sent) onDone();
  }, [sending, sent, onDone]);

  // Always-on record: the moment an apply (or a restore) finishes — worked or failed — write a dated receipt to the PC
  // (logs\edits) with exactly what was changed and the request sent to the engine. So if something looks wrong in the
  // game afterwards (e.g. the hair shop stuck), there's a precise file to send back, no guessing. Once per job.
  const logged = useRef<number | null>(null);
  useEffect(() => {
    if (!patchJob || patchJob.status === 'running' || patchJob.id === logged.current) return;
    logged.current = patchJob.id;
    const saver = typeof window !== 'undefined' ? window.sidesave?.saveEditLog : undefined;
    if (!saver) return;
    void saver({
      kind: patchJob.kind,
      save: slotTitle(slot),
      file: slot.file,
      status: patchJob.status,
      code: patchJob.error?.code ?? null,
      message: patchJob.status === 'error' ? errorText(patchJob.error?.code, patchJob.error?.detail, patchJob.log) : null,
      changes: mode === 'edits' ? lines(draft).map((l) => ({ group: l.group, label: l.label, value: l.value })) : [],
      payload: mode === 'edits' ? toPatch(draft, slot, state?.selectionId) : null,
    }).catch(() => {});
  }, [patchJob, draft, slot, mode, state]);

  const ready = BEFORE.every((s) => ticks[s.id]);
  // Non-destructive pre-send check: the engine marks readyToUpload once it has produced the re-locked save; it should
  // carry files. If it somehow reports ready with nothing to send, hold Send rather than start a transfer the PS5
  // would reject — nothing here is deleted or changed, the user just re-copies from the PS5.
  const emptyPayload = saved && !state?.fileCount;
  const send = async () => {
    setSending(true);
    const e = await act('/api/upload', {});
    if (e) {
      setSending(false);
      setError(e);
    }
  };

  return (
    <Step
      title={mode === 'edits' ? 'Send it back to your PS5' : 'Put your original saves back'}
      lead="Two things on your PS5 first, then press Send. The app tells you what to pick on the PS5 after that."
      onBack={uploadJob?.status === 'running' ? undefined : onBack}
      footerNote={
        uploadJob?.status === 'running'
          ? 'Sending. Keep this window open.'
          : !saved
            ? 'Getting your changes ready…'
            : !ready
              ? `Finish step ${BEFORE.map((s, i) => (ticks[s.id] ? null : i + 1)).filter(Boolean).join(' and ')} on your PS5 and press “I did this”. Then Send unlocks.`
              : 'Ready. Press Send, then pick Save Garage in Data Transfer on your PS5.'
      }
      primary={
        <Button disabled={!saved || !ready || emptyPayload || uploadJob?.status === 'running'} onClick={() => void send()}>
          <Upload className="size-4" />
          Send to PS5
        </Button>
      }
      aside={
        <div className="flex flex-col gap-4">
          {waitingForPs5 && (
            <Panel className="flex flex-col gap-4 border-select p-6">
              <span className="flex items-center gap-3 text-[16px] font-medium">
                <Gamepad2 className="size-5 text-select" />
                Now on your PS5
              </span>
              {choosing && (
                <div className="flex flex-col gap-2 rounded-xl bg-select-soft px-4 py-3 text-[14.5px] leading-relaxed">
                  <strong className="font-medium">Your PS5 is connected and asks what to transfer. Do this now:</strong>
                  <span>
                    Tick <strong className="font-medium">User data</strong> only. Do <strong className="font-medium">not</strong> tick Console settings. Press{' '}
                    <strong className="font-medium">Start transfer</strong>, then <strong className="font-medium">Yes</strong>. Then leave the PS5 alone and wait: this app does
                    the rest.
                  </span>
                </div>
              )}
              <Numbered
                items={[
                  <div className="flex flex-col gap-2">
                    <span>Open</span>
                    <PathChips parts={['Settings', 'System', 'System Software', 'Data Transfer']} />
                  </div>,
                  <>
                    Pick <strong className="font-medium">Save Garage</strong> from the list (that's this app).
                  </>,
                  <div className="flex flex-col gap-2">
                    <span>
                      On <strong className="font-medium">Select what to transfer</strong>: tick <strong className="font-medium">User data</strong> only. Do{' '}
                      <strong className="font-medium">not</strong> select <strong className="font-medium">Console settings</strong>.
                    </span>
                    <PathChips parts={['User data ✓', 'Console settings ✗']} />
                  </div>,
                  <div className="flex flex-col gap-2">
                    <span>
                      Press <strong className="font-medium">Start transfer</strong>, then <strong className="font-medium">Yes</strong> when the PS5 asks to confirm.
                    </span>
                    <PathChips parts={['Start transfer', 'Yes']} />
                  </div>,
                  <>
                    Now just wait. The PS5 shows Preparing, counts to 100% and restarts by itself. That's normal. Don't touch the PS5 and keep this window
                    open: the app does the rest and tells you when your saves are back.
                  </>,
                ]}
              />
              <CeTransferHelp compact />
            </Panel>
          )}
          {uploadJob?.status === 'error' && <CeTransferHelp />}
          {emptyPayload && (
            <Panel className="border-warn/40 p-5">
              <ErrorNote>
                The prepared save has no files to send, so Send is held. Nothing was changed. Copy your saves from the PS5 again, then come back — this
                keeps a broken transfer from ever reaching your console.
              </ErrorNote>
            </Panel>
          )}
          <Panel className="flex flex-col gap-4 p-5">
            {uploadJob && sending ? (
              <JobLine job={uploadJob} stages={STAGES.upload} />
            ) : patchJob ? (
              <JobLine job={patchJob} stages={STAGES.patch} />
            ) : saved ? (
              <span className="text-[14px] leading-relaxed"><strong className="font-medium text-ok">Your changes are saved and ready.</strong> Now do steps 1 and 2 on your PS5 (left), then press Send to PS5.</span>
            ) : (
              <span className="text-[14px] text-muted-foreground">Getting your saves ready…</span>
            )}
            {patchJob?.status === 'done' && saved && !sending && (
              <span className="text-[14px] leading-relaxed"><strong className="font-medium text-ok">Your changes are saved and ready.</strong> Now do steps 1 and 2 on your PS5 (left), then press Send to PS5.</span>
            )}
            {error && <ErrorNote>{error}</ErrorNote>}
          </Panel>

          {patchJob?.status === 'error' && mode === 'edits' && (() => {
            const fix = fixFor(patchJob.error?.code, draft);
            return (
              <Panel className="flex flex-col gap-3 border-warn/40 p-5">
                <span className="text-[12px] font-medium tracking-[0.1em] text-warn uppercase">How to fix it</span>
                {fix ? (
                  <>
                    <span className="text-[15px] font-medium">The problem is in {fix.part}</span>
                    <span className="text-[14px] leading-relaxed text-muted-foreground">{fix.what}</span>
                    <span className="text-[14px] leading-relaxed">{fix.how}</span>
                    {fix.items && fix.items.length > 0 && (
                      <ul className="flex flex-col gap-1.5 rounded-xl border border-line bg-tint/[0.03] p-3">
                        {fix.items.map((it, i) => (
                          <li key={i} className="flex items-start gap-2 text-[14px] leading-snug">
                            <X className="mt-0.5 size-4 shrink-0 text-warn" strokeWidth={2.25} aria-hidden="true" />
                            <span className="min-w-0">{it}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <span className="flex flex-wrap gap-2 pt-1">
                      {fix.remove && (
                        <Button onClick={() => onFix(fix.remove!)}>
                          {fix.removeLabel ?? (fix.items && fix.items.length > 1 ? 'Remove these and go back' : 'Remove it and go back')}
                        </Button>
                      )}
                      <Button variant="secondary" onClick={onBack}>
                        Back to my changes
                      </Button>
                    </span>
                    <span className="text-[12.5px] text-muted-foreground">Nothing was written. All your other picks are kept.</span>
                  </>
                ) : (
                  <>
                    <span className="text-[14px] leading-relaxed">
                      Nothing is picked, so there is nothing to remove. The engine refused the save itself ({patchJob.error?.code ?? 'no code'}).
                      Copy your saves from the PS5 again and retry. If it keeps failing, send the details above to support.
                    </span>
                    <Button variant="secondary" className="self-start" onClick={onBack}>
                      Back to my changes
                    </Button>
                  </>
                )}
              </Panel>
            );
          })()}

          <Ipv6Help />

          <Panel className="flex flex-col">
            <div className="border-b border-line px-5 py-4 text-[14px] font-medium">
              Going back to your PS5{state?.fileCount ? ` · ${state.fileCount} files` : ''}
            </div>
            <ul className="flex flex-col py-2">
              {(state?.slots ?? []).map((s) => {
                const edited = mode === 'edits' && s.file === slot.file;
                return (
                  <li key={s.file} className="flex h-11 items-center justify-between gap-4 px-5 text-[14px]">
                    <span className="flex items-center gap-2.5">
                      {edited ? <span className="size-2 rounded-full bg-select" /> : <Lock className="size-3.5 text-muted-foreground" />}
                      {slotTitle(s)}
                    </span>
                    {edited ? <Tag tone="select">Edited</Tag> : <span className="text-[13px] text-muted-foreground">{mode === 'restore' ? 'Original' : 'Unchanged'}</span>}
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
      }
    >
      <ol className="flex flex-col gap-3">
        {BEFORE.map((s, i) => {
          const done = !!ticks[s.id];
          return (
            <li key={s.id} className={cn('glass flex flex-col gap-3 rounded-2xl p-5 transition-colors', done && 'border-ok/40')}>
              <div className="flex items-start gap-3">
                <span className={cn('tabular grid size-7 shrink-0 place-items-center rounded-full font-mono text-[13px]', done ? 'bg-ok text-background' : 'bg-tint/[0.08]')}>
                  {done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-[15.5px] font-medium">On your PS5: {s.title.charAt(0).toLowerCase() + s.title.slice(1)}</span>
                  <p className="text-[14px] leading-relaxed text-muted-foreground">{s.body}</p>
                  <PathChips parts={[...s.path]} />
                </div>
              </div>
              <Button
                variant={done ? 'ghost' : 'secondary'}
                size="sm"
                className="self-end"
                onClick={() => setTicks((t) => ({ ...t, [s.id]: !t[s.id] }))}
              >
                {done ? 'Done · undo' : (<><Check className="size-3.5" />I did this</>)}
              </Button>
            </li>
          );
        })}
        <li className={cn('glass flex items-start gap-3 rounded-2xl p-5', !ready && 'opacity-60')}>
          <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-tint/[0.08] font-mono text-[13px]">3</span>
          <p className="pt-0.5 text-[15px] leading-relaxed">
            Press <strong className="font-medium">Send to PS5</strong> (bottom right). Then on the PS5 open Data Transfer and pick{' '}
            <strong className="font-medium">Save Garage</strong>. This screen shows you where.
          </p>
        </li>
      </ol>
    </Step>
  );
}
