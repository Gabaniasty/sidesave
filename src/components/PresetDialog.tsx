import { AlertTriangle, ArrowRight, Check, CheckCircle2, ShieldCheck, Sparkles, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { SAVE_PRESETS, type SavePreset } from '../lib/savePresets';
import { errorText, missionName, recoverSlot, SgError, slotTitle, type Job, type Slot } from '../lib/sg';
import { shellLog } from '../lib/shell';
import { JobLine, STAGES } from './job';
import { Button } from './ui';

type Phase = 'pick' | 'loading' | 'applying' | 'done' | 'error';

/**
 * Ready-made saves: pick one, and it replaces the save chosen on the Choose screen. The engine keeps that save's own file
 * on this PC first (Put the original back undoes it) and the engine locks the new one to the player's account with GarlicSaves when it is sent back (engine 1.56.0).
 * Then the editor opens on it, so the player can still change anything before sending.
 */
export function PresetDialog({ open, target, onClose, onApplied }: { open: boolean; target: Slot | null; onClose: () => void; onApplied: (file: string, preset: SavePreset) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { state } = useEngine();
  const [pick, setPick] = useState<SavePreset>(SAVE_PRESETS[0]);
  const [phase, setPhase] = useState<Phase>('pick');
  const [error, setError] = useState<string | null>(null);
  const jobFrom = useRef<number | null>(null);
  const busy = phase === 'loading' || phase === 'applying';

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setPhase('pick');
      setError(null);
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open]);

  // Follow the engine's recover job to its end.
  const job = state?.job;
  const recoverJob = job?.kind === 'recover' && job.id !== jobFrom.current ? job : null;
  useEffect(() => {
    if (phase !== 'applying' || !recoverJob || recoverJob.status === 'running') return;
    if (recoverJob.status === 'done') {
      shellLog('presets', `applied "${pick.id}" to ${target?.file}`);
      setPhase('done');
    } else {
      const code = recoverJob.error?.code;
      shellLog('presets', `applying "${pick.id}" failed`, { code });
      setError(errorText(code, recoverJob.error?.detail, recoverJob.log));
      setPhase('error');
    }
  }, [phase, recoverJob, pick.id, target?.file]);

  const apply = async () => {
    if (!target || !state?.selectionId) return;
    setError(null);
    setPhase('loading');
    jobFrom.current = job?.id ?? null;
    try {
      const r = await fetch(pick.url, { cache: 'no-store' });
      const data = r.ok ? await r.arrayBuffer() : null;
      // The file is part of the app: one that isn't exactly as shipped is never sent.
      if (!data || data.byteLength !== pick.bytes) throw new SgError('preset_missing');
      shellLog('presets', `putting "${pick.id}" into ${target.file}`);
      await recoverSlot(target.file, pick.source, state.selectionId, data);
      setPhase('applying');
    } catch (e) {
      const code = e instanceof SgError ? e.code : 'request_failed';
      setError(
        code === 'preset_missing'
          ? 'The ready-made save in this app is damaged or missing. Reinstall the app from the download page, then try again.'
          : errorText(code, e instanceof SgError ? e.detail : undefined),
      );
      setPhase('error');
    }
  };

  const close = () => {
    if (busy) return;
    if (phase === 'done' && target) onApplied(target.file, pick);
    else onClose();
  };

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === ref.current && close()}
      aria-labelledby="preset-title"
      className="no-drag m-auto max-h-[min(860px,calc(100vh-32px))] w-[min(1040px,calc(100vw-32px))] overflow-hidden rounded-[20px] border border-line bg-panel p-0 text-foreground shadow-[var(--lift-2)] backdrop:bg-[rgb(16_24_40/0.45)] backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[inherit] flex-col">
        <header className="flex items-start justify-between gap-4 px-7 pt-6 pb-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="eyebrow text-muted-foreground">Ready-made saves</span>
            <h2 id="preset-title" className="text-[24px] leading-tight">
              Start from a save with progress
            </h2>
            {target && (
              <p className="text-[14px] text-muted-foreground">
                Replaces <strong className="font-semibold text-foreground">{slotTitle(target)}</strong> ({missionName(target)}). Your other saves go back as they were.
              </p>
            )}
          </div>
          <button type="button" aria-label="Close" onClick={close} disabled={busy} className="grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-tint/[0.07] hover:text-foreground disabled:opacity-40">
            <X className="size-[18px]" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-2">
          {phase === 'pick' || phase === 'error' ? (
            <div role="radiogroup" aria-label="Ready-made saves" className="grid gap-3 md:grid-cols-3">
              {SAVE_PRESETS.map((p, i) => (
                <PresetCard key={p.id} preset={p} on={p.id === pick.id} delay={i * 0.06} onPick={() => setPick(p)} />
              ))}
            </div>
          ) : (
            <Progress preset={pick} phase={phase} job={recoverJob} target={target} />
          )}
          {error && (
            <p role="alert" className="mt-3 flex items-start gap-2.5 rounded-2xl bg-bad-soft px-4 py-3 text-[13.5px] leading-snug text-bad">
              <AlertTriangle className="mt-px size-4 shrink-0" />
              {error}
            </p>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-7 py-4">
          <span className="flex min-w-0 flex-1 items-start gap-2 text-[12.5px] leading-snug text-muted-foreground">
            <ShieldCheck className="mt-px size-4 shrink-0 text-ok" />
            {target ? `${slotTitle(target)}'s own save stays on this PC. Put the original back undoes this at any time.` : 'Pick one of your saves first.'}
          </span>
          {phase === 'done' ? (
            <Button onClick={close}>
              Open it in the editor
              <ArrowRight className="size-4" />
            </Button>
          ) : (
            <span className="flex items-center gap-2">
              <Button variant="ghost" onClick={close} disabled={busy}>
                Cancel
              </Button>
              <Button onClick={() => void apply()} disabled={!target || busy || !state?.selectionId}>
                <Sparkles className="size-4" />
                {busy ? 'Working…' : phase === 'error' ? 'Try again' : `Replace ${target ? slotTitle(target) : 'the save'}`}
              </Button>
            </span>
          )}
        </footer>
      </div>
    </dialog>
  );
}

function PresetCard({ preset: p, on, delay, onPick }: { preset: SavePreset; on: boolean; delay: number; onPick: () => void }) {
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onPick}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}
      className={cn(
        'flex flex-col overflow-hidden rounded-[22px] border bg-raised text-left transition-[border-color,box-shadow,transform] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring',
        on ? 'border-primary/70 shadow-[0_0_0_1px_var(--glow),0_18px_40px_-18px_var(--glow)]' : 'border-line hover:-translate-y-0.5 hover:border-line-strong',
      )}
    >
      <div className="relative h-[clamp(92px,15vh,140px)] shrink-0 overflow-hidden">
        <img src={p.art} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_30%,rgb(18_13_38/0.85))]" />
        <span className={cn('absolute top-3 right-3 grid size-6 place-items-center rounded-full border-2', on ? 'border-primary bg-primary text-primary-foreground' : 'border-white/70 bg-black/20')}>
          {on && <Check className="size-3.5" strokeWidth={3} />}
        </span>
        <div className="absolute right-4 bottom-3 left-4 flex items-end justify-between gap-3 text-[#fff3ea]">
          <span className="display text-[21px] leading-none">{p.title}</span>
          <span className="flex flex-col items-end leading-none">
            <span className="display text-[22px]">{p.completion}%</span>
            <span className="text-[10.5px] opacity-80">of 100% · story {p.story}%</span>
          </span>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <p className="text-[13px] leading-snug text-muted-foreground">{p.tagline}</p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {p.facts.map((f) => (
            <div key={f.label} className="flex flex-col">
              <dt className="text-[11px] text-muted-foreground">{f.label}</dt>
              <dd className="truncate text-[13.5px] font-semibold">{f.value}</dd>
            </div>
          ))}
        </dl>
        <ul className="flex flex-col gap-1">
          {p.done.slice(0, 4).map((d) => (
            <li key={d} className="flex items-center gap-2 text-[12.5px]">
              <CheckCircle2 className="size-3.5 shrink-0 text-ok" />
              {d}
            </li>
          ))}
          {p.done.length > 4 && <li className="pl-5.5 text-[12px] text-muted-foreground">+ {p.done.length - 4} more: {p.done.slice(4).join(', ')}</li>}
        </ul>
        {p.cautions.map((c) => (
          <p key={c} className="flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-[12px] leading-snug text-warn">
            <AlertTriangle className="mt-px size-3.5 shrink-0" />
            {c}
          </p>
        ))}
      </div>
    </motion.button>
  );
}

function Progress({ preset, phase, job, target }: { preset: SavePreset; phase: Phase; job: Job | null; target: Slot | null }) {
  return (
    <div className="flex flex-col gap-4 py-2">
      <div className="flex items-center gap-4">
        <img src={preset.art} alt="" className="size-16 shrink-0 rounded-2xl object-cover" draggable={false} />
        <div className="flex min-w-0 flex-col">
          <span className="text-[16px] font-semibold">
            {phase === 'done' ? `${target ? slotTitle(target) : 'Your save'} now holds “${preset.title}”` : `Putting “${preset.title}” into ${target ? slotTitle(target) : 'your save'}…`}
          </span>
          <span className="text-[13px] text-muted-foreground">
            {phase === 'done'
              ? 'It’s in place and ready to send (it’s locked to your account as it goes back). Change anything you like in the editor first, or go straight to Review and send.'
              : 'Checking the save and putting it in place. Keep this window open.'}
          </span>
        </div>
      </div>
      {phase === 'loading' && <p className="text-[13px] text-muted-foreground">Getting the save ready…</p>}
      {job && phase !== 'done' && <JobLine job={job} stages={STAGES.recover} />}
      {phase === 'done' && (
        <p className="flex items-center gap-2 rounded-2xl bg-ok-soft px-4 py-3 text-[13.5px] text-ok">
          <CheckCircle2 className="size-4" />
          Done. Nothing has been sent to your PS5 yet.
        </p>
      )}
    </div>
  );
}
