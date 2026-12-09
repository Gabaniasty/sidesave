import * as RadioGroup from '@radix-ui/react-radio-group';
import { ArrowRight, Clock, Info, LoaderCircle, LockKeyhole, RotateCcw, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PresetDialog } from '../components/PresetDialog';
import { Step } from '../components/layout';
import { Button, Tag } from '../components/ui';
import { cn } from '../lib/cn';
import { money } from '../lib/draft';
import { useEngine } from '../lib/engine';
import { errorText, isAutosave, isDecrypted, missionName, slotItems, slotTitle, type Slot } from '../lib/sg';

const fullTime = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : 'Time unknown';

function ago(iso: string | null) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

/** The newest manual save: right after "save into an empty slot", that's the spare. */
export function likelySpare(slots: Slot[]): Slot | null {
  const manual = slots.filter((s) => !isAutosave(s));
  if (!manual.length) return null;
  return [...manual].sort((a, b) => (b.savedAt ?? '').localeCompare(a.savedAt ?? ''))[0];
}

export function ChooseSave({
  file,
  onFile,
  onBack,
  onNext,
  onRestore,
  onPreset,
}: {
  file: string | null;
  onFile: (f: string) => void;
  onBack: () => void;
  onNext: () => void;
  /** Put this save's original back on the PS5. */
  onRestore: (f: string) => void;
  /** A ready-made save went into this save: open it in the editor. */
  onPreset: (f: string) => void;
}) {
  const [presets, setPresets] = useState(false);
  const { state, act } = useEngine();
  const slots = state?.slots ?? [];
  const spare = useMemo(() => likelySpare(slots), [slots]);

  // Saves that are the same moment of the game (same mission, same save time, same money): copies of each other.
  const sig = (s: Slot) => `${missionName(s)}|${s.savedAt?.slice(0, 16)}|${slotItems(s).map((x) => x.value).join(',')}`;
  const twinOf = (s: Slot) =>
    isDecrypted(s) ? slots.find((o) => o.file !== s.file && isDecrypted(o) && !isAutosave(o) && !isAutosave(s) && sig(o) === sig(s)) : undefined;

  useEffect(() => {
    if (!file && spare) onFile(spare.file);
  }, [file, spare, onFile]);

  // Newest first; the autosave last, since it's never edited.
  const ordered = [...slots].sort((a, b) =>
    isAutosave(a) !== isAutosave(b) ? (isAutosave(a) ? 1 : -1) : (b.savedAt ?? '').localeCompare(a.savedAt ?? ''),
  );
  const chosen = slots.find((s) => s.file === file);
  const unlocked = !!chosen && isDecrypted(chosen);

  // Engine 1.56.0 unlocks (decrypts) one or two saves at the copy and the rest when they're opened. Ask for the picked
  // one as soon as it's picked; the engine answers at once and works in the background, and the state shows it
  // queued, running, then a save like any other. Asked once per save (again only from "Try again" after a failure).
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const asked = useRef(new Set<string>());
  const unlock = async (f: string) => {
    asked.current.add(f);
    setUnlockError(await act('/api/decrypt-slot', { file: f, selectionId: state?.selectionId }));
  };
  useEffect(() => {
    if (chosen?.decrypt === 'waiting' && !asked.current.has(chosen.file)) void unlock(chosen.file);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen?.file, chosen?.decrypt]);
  // Saves this app edited in these copied saves: each can go back to how it was before.
  const edited = slots.filter((s) => s.modified || s.changes?.length);

  return (
    <Step
      wide
      eyebrow={`${slots.length} saves copied from your PS5`}
      title="Pick the save to edit"
      lead="Newest first. Pick your spare: only it is edited, the rest go back unchanged."
      onBack={onBack}
      footerNote={chosen ? `Editing ${slotTitle(chosen)} · ${missionName(chosen)}` : undefined}
      primary={
        <span className="flex items-center gap-2">
          <Button
            variant="secondary"
            disabled={!chosen || isAutosave(chosen) || !unlocked}
            title="Replace the save you picked with one that already has progress: story complete, halfway, or early with money"
            onClick={() => setPresets(true)}
          >
            <Sparkles className="size-4 text-primary" />
            Use a ready-made save
          </Button>
          <Button disabled={!file || (chosen ? isAutosave(chosen) : true) || !unlocked} onClick={onNext}>
            {chosen && !unlocked ? (
              <>
                <LoaderCircle className="size-4 animate-spin" />
                Unlocking {slotTitle(chosen)}…
              </>
            ) : (
              <>
                Edit {chosen ? slotTitle(chosen) : 'this save'}
                <ArrowRight className="size-4" />
              </>
            )}
          </Button>
        </span>
      }
    >
      <PresetDialog
        open={presets}
        target={chosen && !isAutosave(chosen) ? chosen : null}
        onClose={() => setPresets(false)}
        onApplied={(f) => {
          setPresets(false);
          onPreset(f);
        }}
      />
      <div className="flex flex-col gap-[clamp(10px,2vh,20px)]">
        <div className="flex items-start gap-3 rounded-2xl border border-sun/30 bg-sun-soft px-4 py-3">
          <Info className="mt-0.5 size-5 shrink-0 text-sun" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[14.5px] font-semibold">Edit from a fresh save</span>
            <span className="text-[13px] leading-relaxed text-muted-foreground">
              Always edit a save you haven’t changed with this app before. If you’ve already edited a save and sent it to your PS5, make a{' '}
              <strong className="font-medium text-foreground">new save in the game first</strong>, then copy again — editing the same save a second time can fail. Keep one untouched
              save as your safe starting point.
            </span>
          </span>
        </div>
        {chosen && !unlocked && (
          <UnlockNote slot={chosen} error={unlockError} onRetry={() => void unlock(chosen.file)} />
        )}
        {edited.map((s) => (
          <div key={s.file} className="glass flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-3">
            <RotateCcw className="size-5 shrink-0 text-select" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[14.5px] font-medium">{slotTitle(s)} {s.recovered ? 'holds a ready-made save' : 'has your edits'}</span>
              <span className="text-[13px] leading-relaxed text-muted-foreground">
                Game crashing, or something looks wrong? Put the original back: {slotTitle(s)} goes back to how it was before{s.recovered ? '' : ' you edited it'}.
              </span>
            </span>
            <Button variant="secondary" size="sm" onClick={() => onRestore(s.file)}>
              Put the original back
            </Button>
          </div>
        ))}
        <RadioGroup.Root value={file ?? ''} onValueChange={onFile} className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Save to edit">
          {ordered.map((s, i) => {
            const active = file === s.file;
            const auto = isAutosave(s);
            const items = slotItems(s);
            const bank = items.find((x) => x.kind === 'bank');
            const lucia = items.find((x) => x.kind === 'cash' && x.inv === 0);
            const jason = items.find((x) => x.kind === 'cash' && x.inv === 1);
            const locked = !isDecrypted(s);
            return (
              <motion.div key={s.file} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}>
                <RadioGroup.Item
                  value={s.file}
                  disabled={auto}
                  className={cn(
                    'glass flex h-full w-full flex-col gap-2.5 rounded-2xl px-4 py-[clamp(12px,2vh,18px)] text-left transition-all focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed',
                    active ? 'border-primary/70 bg-select-soft shadow-[0_0_0_1px_var(--glow),0_18px_40px_-18px_var(--glow)]' : 'card-3d hover:border-line-strong',
                    auto && 'opacity-55',
                  )}
                >
                  <div className="flex items-start gap-3">
                    <span className={cn('mt-1 grid size-5 shrink-0 place-items-center rounded-full border', active ? 'border-primary bg-primary' : 'border-line-strong')}>
                      <RadioGroup.Indicator className="size-2 rounded-full bg-primary-foreground" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-heading text-[17px] leading-tight font-semibold">{locked ? slotTitle(s) : missionName(s)}</span>
                        {locked && (
                          <Tag tone={s.decrypt === 'failed' ? 'warn' : undefined}>
                            {s.decrypt === 'running' ? 'Unlocking…' : s.decrypt === 'queued' ? 'Queued to unlock' : s.decrypt === 'failed' ? 'Couldn’t unlock' : (
                              <span className="flex items-center gap-1"><LockKeyhole className="size-3" />Unlocks when picked</span>
                            )}
                          </Tag>
                        )}
                        {spare?.file === s.file && <Tag tone="select">Newest · your spare?</Tag>}
                        {auto && <Tag>Never edited</Tag>}
                        {s.recovered && <Tag tone="sun">Ready-made save</Tag>}
                        {!auto && twinOf(s) && <Tag tone="ok">Same as {slotTitle(twinOf(s)!)}</Tag>}
                      </span>
                      <span className="text-[13px] text-muted-foreground">{locked ? 'Mission and money show once it’s unlocked' : slotTitle(s)}</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-8 text-[13px]">
                    <span className="flex items-center gap-1.5">
                      <Clock className="size-3.5 text-muted-foreground" />
                      {fullTime(s.savedAt)}
                      {s.savedAt && <span className="text-muted-foreground">· {ago(s.savedAt)}</span>}
                    </span>
                    {bank && (
                      <span className="tabular flex items-center gap-1.5">
                        <Wallet className="size-3.5 text-muted-foreground" />
                        Bank {money(bank.value)}
                      </span>
                    )}
                    {lucia && <span className="tabular text-muted-foreground">Lucia {money(lucia.value)}</span>}
                    {jason && <span className="tabular text-muted-foreground">Jason {money(jason.value)}</span>}
                  </div>
                </RadioGroup.Item>
              </motion.div>
            );
          })}
        </RadioGroup.Root>

        {(state?.skipped?.length ?? 0) > 0 && (
          <p className="text-[13px] text-muted-foreground">
            {state!.skipped!.length} save{state!.skipped!.length > 1 ? 's' : ''} couldn't be read ({state!.skipped!.map((s) => slotTitle({ file: s.file, subtitle: s.subtitle ?? "" })).join(', ')}). They go
            back unchanged.
          </p>
        )}

        <div className="glass flex items-start gap-3 rounded-2xl px-4 py-3 text-[13.5px] leading-snug text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" />
          <span>
            {chosen && twinOf(chosen) && (
              <>
                <strong className="font-medium text-foreground">{slotTitle(twinOf(chosen)!)}</strong> is an identical copy, so it stays your playable
                original.{' '}
              </>
            )}
            Goes back unchanged:{' '}
            {slots
              .filter((s) => s.file !== file)
              .map((s) => slotTitle(s))
              .join(', ') || 'none'}
            . A backup of every save is already on this PC.
          </span>
        </div>
      </div>
    </Step>
  );
}

/**
 * The picked save is still being unlocked (decrypted) by GarlicSaves: engine 1.56.0 does that per save, when it's
 * opened, instead of all 16 at the copy. Shows where it stands, and why it failed with a way to ask again.
 */
function UnlockNote({ slot, error, onRetry }: { slot: Slot; error: string | null; onRetry: () => void }) {
  const failed = slot.decrypt === 'failed' || !!error;
  const why = error ?? (slot.decryptError ? errorText(slot.decryptError.code, slot.decryptError.detail) : null);
  return (
    <div className={cn('flex flex-wrap items-start gap-3 rounded-2xl border px-4 py-3', failed ? 'border-warn/40 bg-warn-soft' : 'border-select/40 bg-select-soft')}>
      {failed ? <LockKeyhole className="mt-0.5 size-5 shrink-0 text-warn" /> : <LoaderCircle className="mt-0.5 size-5 shrink-0 animate-spin text-select" />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[14.5px] font-semibold">
          {failed ? `${slotTitle(slot)} couldn’t be unlocked` : slot.decrypt === 'running' ? `Unlocking ${slotTitle(slot)}…` : `${slotTitle(slot)} is next to unlock`}
        </span>
        <span className="text-[13px] leading-relaxed text-muted-foreground">
          {failed
            ? (why ?? 'GarlicSaves didn’t manage it this time.') + ' Nothing was changed.'
            : 'GarlicSaves unlocks each save when you pick it, so the copy is quicker. This usually takes under a minute; Edit opens as soon as it’s done.'}
        </span>
      </span>
      {failed && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCcw className="size-3.5" />
          Try again
        </Button>
      )}
    </div>
  );
}
