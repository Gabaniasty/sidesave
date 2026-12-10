import { Check, ChevronDown, FolderOpen, Gamepad2, Hourglass, Lock, RotateCw, ShieldCheck, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CeTransferHelp } from '../components/CeTransferHelp';
import { useGarlic } from '../components/GarlicStatus';
import { Ipv6Help } from '../components/Ipv6Help';
import { JobLine, STAGES } from '../components/job';
import { ErrorNote, Numbered, PathChips, Step } from '../components/layout';
import { Button, Panel, Tag } from '../components/ui';
import { cn } from '../lib/cn';
import { lines, toPatch, type Draft } from '../lib/draft';
import { fixFor } from '../lib/fixes';
import { useEngine } from '../lib/engine';
import { getWaiting, setWaiting } from '../lib/safety';
import { api, errorText, slotTitle, type SgError, type SgState, type Slot } from '../lib/sg';
import { shellLog } from '../lib/shell';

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

/** Failures on GarlicSaves' side, worth trying again by themselves. */
const RETRYABLE = new Set(['garlic_unavailable', 'garlic_unreachable', 'garlic_rate_limited', 'key_rate_limited', 'key_timeout', 'request_failed', 'engine_offline']);

export function Send({
  mode,
  slot,
  draft,
  onBack,
  onDone,
  onFix,
  onSaves,
}: {
  /** restoreAll: every save's original goes back (My saves, after a send-back GarlicSaves cut short). */
  mode: 'edits' | 'restore' | 'restoreAll';
  slot: Slot;
  draft: Draft;
  onBack: () => void;
  onDone: () => void;
  /** Apply a fix to the picks and go back to the editor. */
  onFix: (fn: (d: Draft) => Draft) => void;
  /** Open My saves: where every save is kept, and the way back when a send-back stops. */
  onSaves: () => void;
}) {
  const { state, act, refresh } = useEngine();
  const [error, setError] = useState<string | null>(null);
  // The PS5 save was already deleted for a send-back that didn't finish (safety.ts): those steps are done, so the
  // player goes straight to Send instead of doing everything again.
  const [ticks, setTicks] = useState<Record<string, boolean>>(() => (getWaiting() ? { sync: true, del: true } : ({} as Record<string, boolean>)));
  // Ticking "I deleted it" remembers that the PS5 is waiting (unticking forgets it); a send-back that finishes clears it.
  const delWas = useRef(!!ticks.del);
  useEffect(() => {
    if (!!ticks.del === delWas.current) return;
    delWas.current = !!ticks.del;
    setWaiting(ticks.del ? { at: Date.now(), mode, file: slot.file, selectionId: state?.selectionId } : null);
  }, [ticks.del, mode, slot.file, state?.selectionId]);
  const [sending, setSending] = useState(false);
  const started = useRef(false);

  const runPatch = useCallback(async () => {
    if (!state) return;
    setError(
      mode === 'edits'
        ? await act('/api/patch', toPatch(draft, slot, state.selectionId))
        : mode === 'restoreAll'
          ? await act('/api/restore', { selectionId: state.selectionId })
          : await act('/api/restore', { slot: slot.file, selectionId: state.selectionId }),
    );
  }, [state, act, draft, slot, mode]);
  // Save the changes into the spare (or put the originals back) as soon as this screen opens. A ready-made save with no
  // changes on top is already locked and in place (its recover job did that), so there is nothing to save.
  const presetOnly = mode === 'edits' && !!slot.recovered && lines(draft).length === 0;
  useEffect(() => {
    if (started.current || !state) return;
    started.current = true;
    if (presetOnly && state.readyToUpload) return;
    void runPatch();
  }, [state, runPatch, presetOnly]);

  const job = state?.job;
  const patchJob = job?.kind === 'patch' || job?.kind === 'restore' ? job : null;

  // Self-recovery: when GarlicSaves was down, busy or limiting (not a problem with the save or the picks), try again by
  // itself, twice, after 20 s then 60 s. The countdown shows, with "Try now". Nothing is written until a try works.
  const autoFor = useRef<number | null>(null);
  const tries = useRef(0);
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!patchJob || patchJob.status !== 'error' || patchJob.id === autoFor.current) return;
    autoFor.current = patchJob.id;
    const code = patchJob.error?.code ?? '';
    if (RETRYABLE.has(code) && tries.current < 2) {
      const wait = tries.current === 0 ? 20 : 60;
      tries.current += 1;
      shellLog('watchdog', `saving the edit failed (${code}); trying again in ${wait} s`, { try: tries.current });
      setRetryAt(Date.now() + wait * 1000);
    }
  }, [patchJob]);
  useEffect(() => {
    if (!retryAt) return;
    const t = setInterval(() => {
      if (Date.now() >= retryAt) {
        setRetryAt(null);
        void runPatch();
      } else tick((n) => n + 1);
    }, 500);
    return () => clearInterval(t);
  }, [retryAt, runPatch]);
  const retryNow = () => {
    setRetryAt(null);
    void runPatch();
  };
  const uploadJob = job?.kind === 'upload' ? job : null;
  const saved = !!state?.readyToUpload && !(patchJob?.status === 'running');
  const sent = uploadJob?.status === 'done';
  const waitingForPs5 = sending && uploadJob?.status === 'running' && ['preparing', 'waiting_console', 'console_connected', 'waiting_receipts'].includes(uploadJob.stage);
  // The PS5 has connected and now shows "Select what to transfer": the moment the player has to choose.
  const choosing = waitingForPs5 && uploadJob?.stage === 'console_connected';

  useEffect(() => {
    if (sending && sent) {
      setWaiting(null); // the PS5 has its saves again
      onDone();
    }
  }, [sending, sent, onDone]);

  // 0.4.2 safety net: lock (encrypt) the edited save BEFORE the player deletes the save on the PS5. That is the step
  // that needs GarlicSaves' consoles; when GarlicSaves is down it fails here, while the PS5 still has its save, instead
  // of after the delete. The delete step stays held until it worked. An engine without /api/prepare-send (not_found)
  // keeps the old order. Tried again by itself while it fails for GarlicSaves (nothing is touched until it works).
  const prepJob = job?.kind === 'prepare' ? job : null;
  const [prepUnsupported, setPrepUnsupported] = useState(false);
  const [lockedOnce, setLockedOnce] = useState(false);
  const prepStarted = useRef(false);
  const [prepRetryAt, setPrepRetryAt] = useState<number | null>(null);
  const startPrep = useCallback(async () => {
    setPrepRetryAt(null);
    try {
      await api('/api/prepare-send', {});
    } catch (e) {
      const code = (e as SgError).code;
      if (code === 'not_found') setPrepUnsupported(true);
      else setError(errorText(code, (e as SgError).detail));
    }
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (patchJob?.status === 'running') {
      prepStarted.current = false; // new edits: lock them again
      setLockedOnce(false);
    }
  }, [patchJob?.status]);
  useEffect(() => {
    if (!saved || prepStarted.current || sending || uploadJob?.status === 'running') return;
    prepStarted.current = true;
    void startPrep();
  }, [saved, sending, uploadJob?.status, startPrep]);
  useEffect(() => {
    if (prepJob?.status === 'done') setLockedOnce(true);
  }, [prepJob?.status]);
  const locked = prepUnsupported || lockedOnce;
  const prepTries = useRef(0);
  const prepFailedFor = useRef<number | null>(null);
  useEffect(() => {
    if (!prepJob || prepJob.status !== 'error' || prepJob.id === prepFailedFor.current) return;
    prepFailedFor.current = prepJob.id;
    if (!RETRYABLE.has(prepJob.error?.code ?? '') && prepJob.error?.code !== 'key_service_busy') return;
    // 30 s, then longer each time up to 3 min, with a random spread so held players don't all ask at once.
    const wait = Math.min(180, 30 * 1.5 ** prepTries.current) + Math.random() * 15;
    prepTries.current += 1;
    setPrepRetryAt(Date.now() + wait * 1000);
  }, [prepJob]);
  useEffect(() => {
    if (!prepRetryAt) return;
    const t = setInterval(() => {
      if (Date.now() >= prepRetryAt) void startPrep();
      else tick((n) => n + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [prepRetryAt, startPrep]);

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

  // Engine 1.56.0: before the player deletes the save on the PS5, check that transfer keys can come right now. While
  // GarlicSaves is rate limiting, paused or busy (or unreachable), the send-back would be refused at once, and a
  // deleted PS5 save would sit waiting. state.keyService is free (nothing is sent to find out); /api/key-check also
  // asks whether GarlicSaves answers at all. Asked when the save is ready, then every 30 s only while it says no.
  const [keyCheck, setKeyCheck] = useState<SgState['keyService']>(null);
  const checkKeys = useCallback(async () => {
    try {
      setKeyCheck(await api<NonNullable<SgState['keyService']>>('/api/key-check'));
    } catch {
      setKeyCheck(null); // an engine without the check: rely on the send-back's own answer
    }
  }, []);
  useEffect(() => {
    if (saved) void checkKeys();
  }, [saved, checkKeys]);
  // The app-wide GarlicSaves check (top bar light) also holds the line when GarlicSaves stopped answering altogether.
  const garlic = useGarlic();
  const keys =
    state?.keyService?.ready === false
      ? state.keyService
      : keyCheck?.ready === false
        ? keyCheck
        : garlic.level === 'down'
          ? { ready: false, why: 'unreachable', seconds: null }
          : null;
  const holding = !!keys;
  useEffect(() => {
    if (!holding || !saved) return;
    // Every 30-50 s, so players held at the same moment don't all ask again in the same second.
    const t = setInterval(() => void checkKeys(), 30_000 + Math.floor(Math.random() * 20_000));
    return () => clearInterval(t);
  }, [holding, saved, checkKeys]);
  const keysBlocked = !!keys && uploadJob?.status !== 'running';
  // Their turn: tell them, also when the window is behind another one.
  const wasBlocked = useRef(false);
  useEffect(() => {
    if (wasBlocked.current && !keysBlocked && saved && !document.hasFocus()) {
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted')
          new Notification('GTA 6 Unlocks: your turn', { body: 'GarlicSaves is ready. You can send your save back to the PS5 now.' });
      } catch {
        /* no notifications here */
      }
    }
    wasBlocked.current = keysBlocked;
  }, [keysBlocked, saved]);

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

  const nowOnPs5 = (
    <Panel className="flex flex-col gap-[clamp(10px,1.8vh,16px)] border-select p-[clamp(16px,2.4vh,24px)]">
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
          <div className="flex flex-col gap-1.5">
            <span>Open</span>
            <PathChips parts={['Settings', 'System', 'System Software', 'Data Transfer']} />
          </div>,
          <>
            Pick <strong className="font-medium">Save Garage</strong> from the list (that's this app).
          </>,
          <div className="flex flex-col gap-1.5">
            <span>
              On <strong className="font-medium">Select what to transfer</strong>, tick <strong className="font-medium">User data</strong> only:
            </span>
            <PathChips parts={['User data ✓', 'Console settings ✗']} />
          </div>,
          <div className="flex flex-col gap-1.5">
            <span>
              Press <strong className="font-medium">Start transfer</strong>, then <strong className="font-medium">Yes</strong> when the PS5 asks to confirm.
            </span>
          </div>,
          <>
            Now wait. The PS5 counts to 100% and restarts by itself; that's normal. Leave it and keep this window open.
          </>,
        ].slice(choosing ? 2 : 0)}
        start={choosing ? 3 : 1}
      />
    </Panel>
  );

  return (
    <Step
      title={mode === 'edits' ? 'Send it back to your PS5' : mode === 'restoreAll' ? 'Put all your original saves back' : 'Put your original saves back'}
      lead={uploadJob?.status === 'running' ? undefined : 'Two things on your PS5 first, then press Send. The app tells you what to pick on the PS5 after that.'}
      onBack={uploadJob?.status === 'running' ? undefined : onBack}
      footerNote={
        uploadJob?.status === 'running'
          ? 'Sending. Keep this window open.'
          : !saved
            ? 'Getting your changes ready…'
            : !locked
              ? 'Locking your save first. Don’t delete anything on your PS5 yet.'
            : !ready
              ? `Finish step ${BEFORE.map((s, i) => (ticks[s.id] ? null : i + 1)).filter(Boolean).join(' and ')} on your PS5 and press “I did this”. Then Send unlocks.`
              : 'Ready. Press Send, then pick Save Garage in Data Transfer on your PS5.'
      }
      primary={
        <Button disabled={!saved || !locked || !ready || emptyPayload || keysBlocked || uploadJob?.status === 'running'} onClick={() => void send()}>
          <Upload className="size-4" />
          Send to PS5
        </Button>
      }
      aside={
        <div className="flex flex-col gap-4">
          {waitingForPs5 && <CeTransferHelp compact />}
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
            ) : prepJob && prepJob.status !== 'done' ? (
              <JobLine job={prepJob} stages={STAGES.prepare} />
            ) : saved ? (
              <span className="text-[14px] leading-relaxed"><strong className="font-medium text-ok">Your changes are saved and ready.</strong> Now do steps 1 and 2 on your PS5 (left), then press Send to PS5.</span>
            ) : (
              <span className="text-[14px] text-muted-foreground">Getting your saves ready…</span>
            )}
            {patchJob?.status === 'done' && saved && !sending && (
              <span className="text-[14px] leading-relaxed"><strong className="font-medium text-ok">Your changes are saved and ready.</strong> Now do steps 1 and 2 on your PS5 (left), then press Send to PS5.</span>
            )}
            {error && <ErrorNote>{error}</ErrorNote>}
            {patchJob?.status === 'error' && !sending && (
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm" onClick={retryNow}>
                  Try again{retryAt ? ` now (auto in ${Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))} s)` : ''}
                </Button>
                {retryAt && <span className="text-[12.5px] text-muted-foreground">GarlicSaves didn’t manage it this time. Trying again by itself ({tries.current} of 2).</span>}
              </div>
            )}
          </Panel>

          {patchJob?.status === 'error' && mode === 'edits' && !RETRYABLE.has(patchJob.error?.code ?? '') && (() => {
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

          <FileList
            files={(state?.slots ?? []).map((s) => ({ key: s.file, title: slotTitle(s), edited: mode === 'edits' && s.file === slot.file }))}
            count={state?.fileCount}
            restore={mode !== 'edits'}
          />
        </div>
      }
    >
      {waitingForPs5 ? (
        nowOnPs5
      ) : (
      <ol className="flex flex-col gap-[clamp(8px,1.4vh,12px)]">
          {saved && !prepUnsupported && !ticks.del && (
            <LockCard
              locked={locked}
              failed={prepJob?.status === 'error'}
              retryIn={prepRetryAt ? Math.max(0, Math.ceil((prepRetryAt - Date.now()) / 1000)) : null}
              onRetry={() => void startPrep()}
            />
          )}
          {(uploadJob?.status === 'error' || (ticks.del && getWaiting() && !sending)) && <SafeCard failed={uploadJob?.status === 'error'} onSaves={onSaves} />}
          {keysBlocked && <KeyServiceCard keys={keys!} onCheck={() => void checkKeys()} />}
          {BEFORE.map((s, i) => {
            const done = !!ticks[s.id];
            const hold = (keysBlocked || !locked) && s.id === 'del' && !done;
            return (
              <li key={s.id} className={cn('glass flex items-start gap-3 rounded-2xl px-4 py-[clamp(10px,1.8vh,16px)] transition-colors', done && 'border-ok/40')}>
                <span className={cn('tabular grid size-7 shrink-0 place-items-center rounded-full font-mono text-[13px]', done ? 'bg-ok text-background' : 'bg-tint/[0.08]')}>
                  {done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <span className="pt-0.5 text-[15.5px] font-medium">On your PS5: {s.title.charAt(0).toLowerCase() + s.title.slice(1)}</span>
                    <Button
                      variant={done ? 'ghost' : 'secondary'}
                      size="sm"
                      className="shrink-0"
                      onClick={() => setTicks((t) => ({ ...t, [s.id]: !t[s.id] }))}
                      disabled={hold}
                      title={hold ? (locked ? 'Wait until GarlicSaves can give transfer keys before you delete the save' : 'Wait until your save is locked before you delete the save on your PS5') : undefined}
                    >
                      {done ? 'Done · undo' : (<><Check className="size-3.5" />I did this</>)}
                    </Button>
                  </div>
                  <p className="text-[14px] leading-[1.5] text-muted-foreground">{s.body}</p>
                  <PathChips parts={[...s.path]} />
                </div>
              </li>
            );
          })}
          <li className={cn('glass flex items-start gap-3 rounded-2xl px-4 py-[clamp(10px,1.8vh,16px)]', !ready && 'opacity-60')}>
            <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-tint/[0.08] font-mono text-[13px]">3</span>
            <p className="pt-0.5 text-[15px] leading-relaxed">
              Press <strong className="font-medium">Send to PS5</strong> (bottom right). Then on the PS5 open Data Transfer and pick{' '}
              <strong className="font-medium">Save Garage</strong>. This screen shows you where.
            </p>
          </li>
        </ol>
      )}
    </Step>
  );
}

/** What goes back to the PS5: a one-line summary, the full list one click away (it can be long). */
function FileList({ files, count, restore }: { files: { key: string; title: string; edited: boolean }[]; count?: number; restore: boolean }) {
  const [open, setOpen] = useState(false);
  const edited = files.filter((f) => f.edited);
  return (
    <Panel className="flex flex-col">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center justify-between gap-3 rounded-[inherit] px-5 py-3.5 text-left text-[14px] transition-colors hover:bg-tint/[0.04]"
      >
        <span className="min-w-0">
          <span className="font-medium">Going back to your PS5{count ? ` · ${count} files` : ''}</span>
          <span className="block truncate text-[12.5px] text-muted-foreground">
            {edited.length ? `${edited.map((f) => f.title).join(', ')} edited · every other save goes back as it was` : restore ? 'Your original saves' : 'Every save goes back as it was'}
          </span>
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="flex max-h-[min(260px,32vh)] flex-col overflow-y-auto border-t border-line py-1.5">
          {files.map((f) => (
            <li key={f.key} className="flex h-10 items-center justify-between gap-4 px-5 text-[14px]">
              <span className="flex items-center gap-2.5">
                {f.edited ? <span className="size-2 rounded-full bg-select" /> : <Lock className="size-3.5 text-muted-foreground" />}
                {f.title}
              </span>
              {f.edited ? <Tag tone="select">Edited</Tag> : <span className="text-[13px] text-muted-foreground">{restore ? 'Original' : 'Unchanged'}</span>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/**
 * GarlicSaves can't give transfer keys right now (engine 1.56.0 state.keyService / GET /api/key-check). Shown instead of
 * letting the player delete the save on the PS5: the send-back would be refused at once. Nothing is lost by waiting.
 */
function KeyServiceCard({ keys, onCheck }: { keys: NonNullable<SgState['keyService']>; onCheck: () => void }) {
  const secs = typeof keys.seconds === 'number' && keys.seconds > 0 ? keys.seconds : null;
  const left = secs ? (secs >= 90 ? `about ${Math.ceil(secs / 60)} minutes` : `${secs} seconds`) : null;
  const why =
    keys.why === 'limited'
      ? 'GarlicSaves asked this app to slow down for a while.'
      : keys.why === 'paused'
        ? 'GarlicSaves was too busy twice in a row, so the app gives it a short break.'
        : keys.why === 'unreachable'
          ? 'GarlicSaves isn’t answering at the moment.'
          : 'GarlicSaves’ key service is busy right now.';
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-warn/40 bg-warn-soft px-4 py-[clamp(10px,1.8vh,16px)]">
      <Hourglass className="mt-0.5 size-5 shrink-0 text-warn" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-[15.5px] font-medium">You’re in line: don’t delete the save on your PS5 yet</span>
        <p className="text-[14px] leading-[1.5] text-muted-foreground">
          {why} Sending needs its transfer keys{left ? `, which should be back in ${left}` : ''}. Your edits are safe on this computer. The app checks
          again by itself and unlocks the steps below as soon as it’s your turn.
        </p>
        <Button variant="secondary" size="sm" className="self-start" onClick={onCheck}>
          <RotateCw className="size-3.5" />
          Check again
        </Button>
      </div>
    </li>
  );
}

/** Before the delete step: the edited save is locked (encrypted) first, so a GarlicSaves outage stops it here. */
function LockCard({ locked, failed, retryIn, onRetry }: { locked: boolean; failed: boolean; retryIn: number | null; onRetry: () => void }) {
  return (
    <li className={cn('glass flex items-start gap-3 rounded-2xl px-4 py-[clamp(10px,1.8vh,16px)]', locked ? 'border-ok/40' : failed && 'border-warn/40')}>
      <span className={cn('grid size-7 shrink-0 place-items-center rounded-full', locked ? 'bg-ok text-background' : 'bg-tint/[0.08]')}>
        {locked ? <Check className="size-4" strokeWidth={3} /> : failed ? <Hourglass className="size-4 text-warn" /> : <RotateCw className="size-4 animate-spin" />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="pt-0.5 text-[15.5px] font-medium">
          {locked ? 'Your save is locked and ready' : failed ? 'GarlicSaves can’t lock your save right now' : 'Locking your save first…'}
        </span>
        <p className="text-[14px] leading-[1.5] text-muted-foreground">
          {locked
            ? 'The part that needs GarlicSaves’ consoles is done, so it’s safe to delete the save on your PS5 now.'
            : failed
              ? 'Nothing on your PS5 has changed. Don’t delete anything yet: the app keeps trying and unlocks the next step when it works.'
              : 'GarlicSaves locks your edited save to your account before you delete anything on your PS5. Usually under a minute.'}
        </p>
        {failed && !locked && (
          <span className="flex flex-wrap items-center gap-3 pt-1">
            <Button size="sm" variant="secondary" onClick={onRetry}>
              <RotateCw className="size-3.5" />
              Try now{retryIn != null ? ` (auto in ${retryIn} s)` : ''}
            </Button>
          </span>
        )}
      </div>
    </li>
  );
}

/** After the PS5 save was deleted: the saves are on this computer, and My saves is the way back. */
function SafeCard({ failed, onSaves }: { failed: boolean; onSaves: () => void }) {
  return (
    <li className="glass flex items-start gap-3 rounded-2xl border-ok/40 px-4 py-[clamp(10px,1.8vh,16px)]">
      <ShieldCheck className="mt-0.5 size-6 shrink-0 text-ok" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="pt-0.5 text-[15.5px] font-medium">{failed ? 'It stopped, but your saves are safe' : 'Your PS5 is waiting for its saves'}</span>
        <p className="text-[14px] leading-[1.5] text-muted-foreground">
          Every save is kept on this computer, the edited one and your originals. Press Send again when GarlicSaves is up, or open My saves to put your
          original saves back instead. You don’t have to copy anything again.
        </p>
        <span className="pt-1">
          <Button size="sm" variant="secondary" onClick={onSaves}>
            <FolderOpen className="size-3.5" />
            My saves
          </Button>
        </span>
      </div>
    </li>
  );
}
