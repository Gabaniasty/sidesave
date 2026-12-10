import { Check, ChevronDown, FolderOpen, Gamepad2, Hourglass, Lock, RotateCcw, RotateCw, ShieldCheck, Upload, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CeTransferHelp } from '../components/CeTransferHelp';
import { useGarlic } from '../components/GarlicStatus';
import { Ipv6Help } from '../components/Ipv6Help';
import { JobLine, STAGES, hintText } from '../components/job';
import { ErrorNote } from '../components/layout';
import { Bar, Button, IconWell } from '../components/ui';
import { Ring } from '../kit/Loader';
import { Callout, Card, Chip, Page, PageFooter, Path, Stepper, type StepState } from '../kit/Page';
import { fade, pop, rise } from '../kit/motion';
import { cn } from '../lib/cn';
import { lines, toPatch, type Draft } from '../lib/draft';
import { fixFor } from '../lib/fixes';
import { useEngine } from '../lib/engine';
import { getWaiting, setWaiting } from '../lib/safety';
import { api, errorText, slotTitle, stageText, type Job, type SgError, type SgState, type Slot } from '../lib/sg';
import { shellLog } from '../lib/shell';

/*
 * Send (0.5.0 layout): the whole screen is one vertical Stepper. 1 Lock your save, 2 Delete the game's save on your
 * PS5, 3 Send, 4 Load it in the game. Only the step to do now is open; done steps fold to one line with a check. A
 * slim summary on top says what goes back. Everything below up to the render is 0.4.2's logic, unchanged.
 */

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

  // ---- Presentation (0.5.0). Which step is which, read off the 0.4.2 state above; nothing here decides anything. ----
  const running = uploadJob?.status === 'running';
  const s1Done = (saved && locked) || sending || running;
  const s1Failed = (patchJob?.status === 'error' && !sending) || (prepJob?.status === 'error' && !locked);
  const s1: StepState = s1Done ? 'done' : s1Failed ? 'blocked' : 'now';
  const s2: StepState = ready ? 'done' : !s1Done ? 'next' : keysBlocked ? 'blocked' : 'now';
  const s3: StepState = sent
    ? 'done'
    : !(s1Done && ready)
      ? 'next'
      : keysBlocked || emptyPayload || (uploadJob?.status === 'error' && sending)
        ? 'blocked'
        : 'now';
  const current = s1 !== 'done' ? 1 : s2 !== 'done' ? 2 : 3;
  const safeNow = uploadJob?.status === 'error' || (!!ticks.del && !!getWaiting() && !sending);
  const toggle = (id: string) => setTicks((t) => ({ ...t, [id]: !t[id] }));
  const secsTo = (at: number | null) => (at ? Math.max(0, Math.ceil((at - Date.now()) / 1000)) : null);
  const prepIn = secsTo(prepRetryAt);
  const patchIn = secsTo(retryAt);
  const keysNote = keysBlocked ? <KeyServiceCard keys={keys!} onCheck={() => void checkKeys()} /> : null;
  const files = (state?.slots ?? []).map((s) => ({ key: s.file, title: slotTitle(s), edited: mode === 'edits' && s.file === slot.file }));
  const missing = BEFORE.filter((s) => !ticks[s.id]).map((s) => (s.id === 'sync' ? 'turn off auto-sync' : 'delete the save'));

  const task = (s: (typeof BEFORE)[number], label?: string) => {
    const done = !!ticks[s.id];
    const hold = (keysBlocked || !locked) && s.id === 'del' && !done;
    return (
      <Task
        key={s.id}
        label={label}
        title={s.title}
        body={s.body}
        path={[...s.path]}
        done={done}
        hold={hold}
        holdWhy={hold ? (locked ? 'Wait until GarlicSaves can give transfer keys before you delete the save' : 'Wait until your save is locked before you delete the save on your PS5') : undefined}
        onToggle={() => toggle(s.id)}
      />
    );
  };

  const step1Title = s1Done
    ? prepUnsupported
      ? mode === 'edits'
        ? 'Your changes are saved and ready'
        : 'Your originals are ready'
      : 'Your save is locked'
    : patchJob?.status === 'error' && !sending
      ? mode === 'edits'
        ? 'Saving your changes stopped'
        : 'Getting your originals ready stopped'
      : !saved
        ? mode === 'edits'
          ? 'Saving your changes'
          : 'Getting your originals ready'
        : prepJob?.status === 'error'
          ? 'Waiting for GarlicSaves to lock your save'
          : 'Locking your save';

  const step1 = (
    <Reveal>
      {patchJob ? (
        <JobLine job={patchJob} stages={STAGES.patch} />
      ) : prepJob && prepJob.status !== 'done' ? (
        <JobLine job={prepJob} stages={STAGES.prepare} />
      ) : !saved ? (
        <span className="flex items-center gap-2.5 text-muted-foreground">
          <Ring />
          Getting your saves ready
        </span>
      ) : null}
      {prepJob?.status === 'running' && (
        <p className="text-[13px] leading-relaxed text-muted-foreground">GarlicSaves locks your edited save to your account before anything on your PS5 changes. Usually under a minute.</p>
      )}
      {saved && !prepUnsupported && !locked && prepJob?.status !== 'running' && (
        <LockCard locked={locked} failed={prepJob?.status === 'error'} retryIn={prepIn} onRetry={() => void startPrep()} resumed={!!ticks.del} />
      )}
      {patchJob?.status === 'error' && !sending && (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="secondary" onClick={retryNow}>
            <RotateCw className="size-3.5" />
            Try again{retryAt ? ` now (auto in ${patchIn} s)` : ''}
          </Button>
          {retryAt && <span className="text-[12.5px] text-muted-foreground">GarlicSaves didn’t manage it this time. Trying again by itself ({tries.current} of 2).</span>}
        </div>
      )}
      {patchJob?.status === 'error' && mode === 'edits' && !RETRYABLE.has(patchJob.error?.code ?? '') && (
        <FixPanel fix={fixFor(patchJob.error?.code, draft)} code={patchJob.error?.code} onFix={onFix} onBack={onBack} />
      )}
      {current === 1 && keysNote}
      {saved && !locked && !ticks.sync && task(BEFORE[0], 'While you wait')}
    </Reveal>
  );

  const step2 = (
    <Reveal>
      {BEFORE.map((s) => task(s))}
      {current === 2 && keysNote}
    </Reveal>
  );

  const step3 = (
    <Reveal>
      {running && uploadJob ? (
        <>
          <UploadProgress job={uploadJob} />
          {waitingForPs5 && <Ps5Guide choosing={choosing} />}
          {waitingForPs5 && <CeTransferHelp compact />}
        </>
      ) : !(uploadJob && sending) ? (
        <p className="text-muted-foreground">
          Press <strong className="font-medium text-foreground">Send to PS5</strong> below. Then on your PS5 open Data Transfer and pick{' '}
          <strong className="font-medium text-foreground">Save Garage</strong>. This screen shows you where.
        </p>
      ) : (
        <JobLine job={uploadJob} stages={STAGES.upload} />
      )}
      {uploadJob?.status === 'error' && <CeTransferHelp />}
      {emptyPayload && (
        <ErrorNote>
          The prepared save has no files to send, so Send is held. Nothing was changed. Copy your saves from the PS5 again, then come back — this keeps a broken
          transfer from ever reaching your console.
        </ErrorNote>
      )}
      {current === 3 && keysNote}
      {running && uploadJob && (
        <details className="group rounded-xl border border-line bg-subtle/60">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2.5 text-[13px] font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            Details
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="border-t border-line p-3.5">
            <JobLine job={uploadJob} stages={STAGES.upload} />
          </div>
        </details>
      )}
    </Reveal>
  );

  return (
    <Page
      title={mode === 'edits' ? 'Send it back to your PS5' : mode === 'restoreAll' ? 'Put all your original saves back' : 'Put your original saves back'}
      subtitle={running ? undefined : 'Your save is locked first, then two things on your PS5, then Send. The app tells you what to pick on the PS5 after that.'}
      width="md"
      footer={
        <PageFooter
          onBack={uploadJob?.status === 'running' ? undefined : onBack}
          note={
            uploadJob?.status === 'running'
              ? 'Sending. Keep this window open.'
              : !saved
                ? 'Getting your changes ready…'
                : !locked
                  ? 'Locking your save first. Don’t delete anything on your PS5 yet.'
                  : !ready
                    ? `On your PS5: ${missing.join(' and ')}, then press “I did this”. Then Send unlocks.`
                    : 'Ready. Press Send, then pick Save Garage in Data Transfer on your PS5.'
          }
          primary={
            <Button disabled={!saved || !locked || !ready || emptyPayload || keysBlocked || uploadJob?.status === 'running'} onClick={() => void send()}>
              <Upload className="size-4" />
              Send to PS5
            </Button>
          }
        />
      }
    >
      <Summary mode={mode} slot={slot} changes={lines(draft).length} files={files} count={state?.fileCount} />

      <AnimatePresence initial={false}>
        {safeNow && (
          <motion.div key="safe" variants={rise} initial="initial" animate="enter" exit={{ opacity: 0, y: -4 }}>
            <SafeCard failed={uploadJob?.status === 'error'} onSaves={onSaves} />
          </motion.div>
        )}
        {error && (
          <motion.div key="error" variants={rise} initial="initial" animate="enter" exit={{ opacity: 0, y: -4 }}>
            <ErrorNote>{error}</ErrorNote>
          </motion.div>
        )}
      </AnimatePresence>

      <Card className="p-5 sm:p-6">
        <Stepper
          steps={[
            {
              key: 'lock',
              title: step1Title,
              state: s1,
              busy: s1 === 'now',
              body: step1,
              action: s1Done ? (
                <Chip tone="ok" icon={Lock}>
                  {prepUnsupported ? 'Ready' : 'Locked'}
                </Chip>
              ) : prepIn != null && !locked ? (
                <Chip tone="warn" icon={Hourglass}>
                  <span className="tabular">Trying again in {prepIn} s</span>
                </Chip>
              ) : patchIn != null ? (
                <Chip tone="warn" icon={Hourglass}>
                  <span className="tabular">Trying again in {patchIn} s</span>
                </Chip>
              ) : undefined,
            },
            {
              key: 'ps5',
              title: 'Delete the game’s save on your PS5',
              state: s2,
              body: step2,
              action:
                ready && !waitingForPs5 ? (
                  <Button variant="ghost" size="sm" className="-my-1" onClick={() => toggle('del')}>
                    Undo
                  </Button>
                ) : undefined,
            },
            {
              key: 'send',
              title: waitingForPs5 ? (choosing ? 'Pick what to transfer on your PS5' : 'Open Data Transfer on your PS5') : running ? 'Sending to your PS5' : 'Send it to your PS5',
              state: s3,
              busy: running,
              body: step3,
              action: running ? <Chip tone="select">Keep this window open</Chip> : undefined,
            },
            {
              key: 'load',
              title: mode === 'edits' ? 'Load it in the game' : 'Play on, as before',
              state: sent ? 'now' : 'next',
              body: <span>In GTA VI choose Load Game, not Continue.</span>,
            },
          ]}
        />
      </Card>

      {!safeNow && (
        <motion.p variants={rise} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0 text-ok" strokeWidth={1.75} />
          Your saves are safe on this PC, the edited one and every original.
          <button type="button" onClick={onSaves} className="font-medium text-select hover:underline">
            My saves
          </button>
        </motion.p>
      )}

      <motion.div variants={rise}>
        <Ipv6Help />
      </motion.div>
    </Page>
  );
}

/** A step's open body: fades in when the step becomes the one to do. */
function Reveal({ children }: { children: ReactNode }) {
  return (
    <motion.div variants={fade} initial="initial" animate="enter" className="flex flex-col gap-3 pt-1 text-foreground">
      {children}
    </motion.div>
  );
}

/** One thing to do on the PS5, with its menu path and the "I did this" tick (held while it isn't safe yet). */
function Task({
  label,
  title,
  body,
  path,
  done,
  hold,
  holdWhy,
  onToggle,
}: {
  label?: string;
  title: string;
  body: string;
  path: string[];
  done: boolean;
  hold: boolean;
  holdWhy?: string;
  onToggle: () => void;
}) {
  return (
    <motion.div layout="position" className={cn('flex flex-col gap-2.5 rounded-xl border bg-panel p-3.5 transition-colors duration-300', done ? 'border-ok/30' : 'border-line')}>
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 items-start gap-2.5">
          <span
            className={cn(
              'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border transition-colors duration-300',
              done ? 'border-transparent bg-ok text-on-status' : 'border-line-strong bg-panel',
            )}
          >
            {done && <Check className="size-3" strokeWidth={3} />}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            {label && <span className="eyebrow text-muted-foreground">{label}</span>}
            <span className={cn('text-[14px] font-medium', done && 'text-muted-foreground')}>{title}</span>
          </span>
        </span>
        <Button variant={done ? 'ghost' : 'secondary'} size="sm" className="shrink-0" onClick={onToggle} disabled={hold} title={holdWhy}>
          {done ? (
            'Done · undo'
          ) : (
            <>
              <Check className="size-3.5" />I did this
            </>
          )}
        </Button>
      </div>
      {!done && (
        <div className="flex flex-col gap-2 pl-[30px]">
          <p className="text-[13px] leading-relaxed text-muted-foreground">{body}</p>
          <Path parts={path} />
          {hold && holdWhy && (
            <span className="flex items-center gap-1.5 text-[12.5px] text-warn">
              <Hourglass className="size-3.5 shrink-0" />
              {holdWhy}.
            </span>
          )}
        </div>
      )}
    </motion.div>
  );
}

/** The slim card on top: what goes back to the PS5, the full list one click away (it can be long). */
function Summary({
  mode,
  slot,
  changes,
  files,
  count,
}: {
  mode: 'edits' | 'restore' | 'restoreAll';
  slot: Slot;
  changes: number;
  files: { key: string; title: string; edited: boolean }[];
  count?: number;
}) {
  const [open, setOpen] = useState(false);
  const restore = mode !== 'edits';
  const title = mode === 'edits' ? slotTitle(slot) : mode === 'restoreAll' ? 'Putting all your originals back' : 'Putting your originals back';
  const meta =
    mode === 'edits'
      ? `${changes ? `${changes} change${changes === 1 ? '' : 's'}` : 'Ready-made save'} · every other save goes back as it was`
      : mode === 'restoreAll'
        ? 'Every save exactly as it came off your PS5'
        : `${slotTitle(slot)} and every other save, as they were before you edited`;
  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3.5">
        <IconWell tone="select">{restore ? <RotateCcw strokeWidth={1.75} /> : <Upload strokeWidth={1.75} />}</IconWell>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[14px] font-medium">{title}</span>
          <span className="truncate text-[12.5px] text-muted-foreground">{meta}</span>
        </span>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-tint/[0.06] hover:text-foreground"
        >
          <span className="tabular">{count ? `${count} files` : 'What goes back'}</span>
          <ChevronDown className={cn('size-4 transition-transform duration-300', open && 'rotate-180')} />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            key="files"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 0.61, 0.36, 1] }}
            className="flex max-h-[min(260px,32vh)] flex-col overflow-y-auto border-t border-line py-1.5"
          >
            {files.map((f) => (
              <li key={f.key} className="flex h-10 shrink-0 items-center justify-between gap-4 px-4 text-[13.5px]">
                <span className="flex items-center gap-2.5">
                  {f.edited ? <span className="size-2 rounded-full bg-select" /> : <Lock className="size-3.5 text-faint" />}
                  {f.title}
                </span>
                {f.edited ? <Chip tone="select">Edited</Chip> : <span className="text-[12.5px] text-muted-foreground">{restore ? 'Original' : 'Unchanged'}</span>}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </Card>
  );
}

/** The transfer while it runs: the stage in words and a live bar (a real percentage only when the engine counts files). */
function UploadProgress({ job }: { job: Job }) {
  const at = STAGES.upload.indexOf(job.stage);
  const p = job.progress;
  const ratio = p && typeof p.files === 'number' && typeof p.total === 'number' && p.total > 0 ? Math.min(1, p.files / p.total) : null;
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-panel p-3.5" aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={job.stage} variants={fade} initial="initial" animate="enter" exit="exit" className="truncate text-[14px] font-medium">
            {stageText(job.stage)}
          </motion.span>
        </AnimatePresence>
        <span className="tabular shrink-0 text-[12.5px] text-muted-foreground">
          {ratio !== null ? `${Math.round(ratio * 100)}%` : `Step ${Math.max(1, at + 1)} of ${STAGES.upload.length}`}
        </span>
      </div>
      <Bar value={ratio} />
      {job.hint && <p className="text-[13px] leading-relaxed text-warn">{hintText(job.hint.code)}</p>}
    </div>
  );
}

/** What to do on the PS5 once Send is pressed. When the PS5 asks what to transfer, that moment is called out. */
function Ps5Guide({ choosing }: { choosing: boolean }) {
  const items: ReactNode[] = [
    <div className="flex flex-col gap-1.5">
      <span>Open</span>
      <Path parts={['Settings', 'System', 'System Software', 'Data Transfer']} />
    </div>,
    <>
      Pick <strong className="font-medium">Save Garage</strong> from the list (that's this app).
    </>,
    <div className="flex flex-col gap-1.5">
      <span>
        On <strong className="font-medium">Select what to transfer</strong>, tick <strong className="font-medium">User data</strong> only:
      </span>
      <Path parts={['User data ✓', 'Console settings ✗']} />
    </div>,
    <>
      Press <strong className="font-medium">Start transfer</strong>, then <strong className="font-medium">Yes</strong> when the PS5 asks to confirm.
    </>,
    <>Now wait. The PS5 counts to 100% and restarts by itself; that's normal. Leave it and keep this window open.</>,
  ];
  const start = choosing ? 3 : 1;
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-primary/20 bg-select-soft/40 p-4">
      <span className="flex items-center gap-2 text-[14px] font-medium">
        <Gamepad2 className="size-[18px] text-select" strokeWidth={1.75} />
        Now on your PS5
      </span>
      <AnimatePresence initial={false}>
        {choosing && (
          <motion.div key="choosing" variants={pop} initial="initial" animate="enter" exit="exit" className="flex flex-col gap-1.5 rounded-lg border border-primary/25 bg-panel px-3.5 py-3 text-[13.5px] leading-relaxed shadow-[var(--lift-1)]">
            <strong className="font-medium">Your PS5 is connected and asks what to transfer. Do this now:</strong>
            <span className="text-muted-foreground">
              Tick <strong className="font-medium text-foreground">User data</strong> only. Do <strong className="font-medium text-foreground">not</strong> tick Console
              settings. Press <strong className="font-medium text-foreground">Start transfer</strong>, then <strong className="font-medium text-foreground">Yes</strong>.
              Then leave the PS5 alone and wait: this app does the rest.
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      <ol className="flex flex-col gap-2.5">
        {items.slice(choosing ? 2 : 0).map((it, i) => (
          <li key={i + start} className="flex gap-3 text-[13.5px] leading-relaxed">
            <span className="tabular grid size-5 shrink-0 place-items-center rounded-full border border-line-strong bg-panel text-[11px] font-semibold text-muted-foreground">
              {i + start}
            </span>
            <div className="min-w-0">{it}</div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The non-retryable patch failure: what's wrong in the picks, and the one way to fix it. */
function FixPanel({
  fix,
  code,
  onFix,
  onBack,
}: {
  fix: ReturnType<typeof fixFor>;
  code?: string;
  onFix: (fn: (d: Draft) => Draft) => void;
  onBack: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-warn/30 bg-panel p-4">
      <span className="eyebrow text-warn">How to fix it</span>
      {fix ? (
        <>
          <span className="text-[14.5px] font-medium">The problem is in {fix.part}</span>
          <span className="text-[13.5px] leading-relaxed text-muted-foreground">{fix.what}</span>
          <span className="text-[13.5px] leading-relaxed">{fix.how}</span>
          {fix.items && fix.items.length > 0 && (
            <ul className="flex flex-col gap-1.5 rounded-xl border border-line bg-subtle/60 p-3">
              {fix.items.map((it, i) => (
                <li key={i} className="flex items-start gap-2 text-[13.5px] leading-snug">
                  <X className="mt-0.5 size-4 shrink-0 text-warn" strokeWidth={2.25} aria-hidden="true" />
                  <span className="min-w-0">{it}</span>
                </li>
              ))}
            </ul>
          )}
          <span className="flex flex-wrap items-center gap-2 pt-1">
            {fix.remove && (
              <Button size="sm" onClick={() => onFix(fix.remove!)}>
                {fix.removeLabel ?? (fix.items && fix.items.length > 1 ? 'Remove these and go back' : 'Remove it and go back')}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={onBack}>
              Back to my changes
            </Button>
          </span>
          <span className="text-[12.5px] text-muted-foreground">Nothing was written. All your other picks are kept.</span>
        </>
      ) : (
        <>
          <span className="text-[13.5px] leading-relaxed">
            Nothing is picked, so there is nothing to remove. The engine refused the save itself ({code ?? 'no code'}). Copy your saves from the PS5 again and
            retry. If it keeps failing, send the details above to support.
          </span>
          <Button size="sm" variant="secondary" className="self-start" onClick={onBack}>
            Back to my changes
          </Button>
        </>
      )}
    </div>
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
    <Callout
      tone="warn"
      icon={Hourglass}
      title="You’re in line: don’t delete the save on your PS5 yet"
      action={
        <Button variant="secondary" size="sm" onClick={onCheck}>
          <RotateCw className="size-3.5" />
          Check again
        </Button>
      }
    >
      {why} Sending needs its transfer keys{left ? `, which should be back in ${left}` : ''}. Your edits are safe on this computer. The app checks again by
      itself and unlocks the next step as soon as it’s your turn.
    </Callout>
  );
}

/** Before the delete step: the edited save is locked (encrypted) first, so a GarlicSaves outage stops it here. */
function LockCard({ locked, failed, retryIn, onRetry, resumed }: { locked: boolean; failed: boolean; retryIn: number | null; onRetry: () => void; resumed?: boolean }) {
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border p-3.5', locked ? 'border-ok/30 bg-ok-soft' : failed ? 'border-warn/30 bg-warn-soft' : 'border-line bg-subtle/60')}>
      <span className="mt-0.5 shrink-0">
        {locked ? <ShieldCheck className="size-[18px] text-ok" /> : failed ? <Hourglass className="size-[18px] text-warn" /> : <Ring className="size-[18px]" />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[14px] font-medium">
          {locked ? 'Your save is locked and ready' : failed ? 'GarlicSaves can’t lock your save right now' : 'Locking your save first…'}
        </span>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          {locked
            ? 'The part that needs GarlicSaves’ consoles is done, so it’s safe to delete the save on your PS5 now.'
            : failed
              ? resumed
                ? 'Your saves are safe on this computer. The app keeps trying and unlocks Send when it works.'
                : 'Nothing on your PS5 has changed. Don’t delete anything yet: the app keeps trying and unlocks the next step when it works.'
              : resumed
                ? 'GarlicSaves locks your save to your account before it goes back. Usually under a minute.'
                : 'GarlicSaves locks your edited save to your account before you delete anything on your PS5. Usually under a minute.'}
        </p>
        {failed && !locked && (
          <span className="pt-1.5">
            <Button size="sm" variant="secondary" onClick={onRetry}>
              <RotateCw className="size-3.5" />
              Try now{retryIn != null ? ` (auto in ${retryIn} s)` : ''}
            </Button>
          </span>
        )}
      </div>
    </div>
  );
}

/** After the PS5 save was deleted: the saves are on this computer, and My saves is the way back. */
function SafeCard({ failed, onSaves }: { failed: boolean; onSaves: () => void }) {
  return (
    <Callout
      tone="ok"
      icon={ShieldCheck}
      title={failed ? 'It stopped, but your saves are safe' : 'Your PS5 is waiting for its saves'}
      action={
        <Button size="sm" variant="secondary" onClick={onSaves}>
          <FolderOpen className="size-3.5" />
          My saves
        </Button>
      }
    >
      Every save is kept on this computer, the edited one and your originals. Press Send again when GarlicSaves is up, or open My saves to put your original
      saves back instead. You don’t have to copy anything again.
    </Callout>
  );
}
