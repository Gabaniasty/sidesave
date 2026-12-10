import * as RadioGroup from '@radix-ui/react-radio-group';
import { ArrowRight, Check, ChevronDown, ChevronRight, Clock, Info, LockKeyhole, MoreHorizontal, RotateCcw, ShieldCheck, Sparkles, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DropdownMenu } from 'radix-ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PresetDialog } from '../components/PresetDialog';
import { Button } from '../components/ui';
import { Ring, Shimmer } from '../kit/Loader';
import { Callout, Chip, Page, PageFooter } from '../kit/Page';
import { pop, rise, stagger } from '../kit/motion';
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

/**
 * Choose (0.5.0): a picker grid. Every copied save is a card (slot, mission, when it was saved, money, a chip or two:
 * your likely spare, edited, ready-made, the same as another); the picked one wears the active ring and the footer's one
 * button edits it. Rare things sit out of the way: ready-made saves and "put the original back" in More, and what goes
 * back unchanged (plus any save that couldn't be read) in a disclosure under the grid.
 */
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
  const canPreset = !!chosen && !isAutosave(chosen) && unlocked;
  const skipped = state?.skipped ?? [];
  const twin = chosen ? twinOf(chosen) : undefined;

  return (
    <Page
      eyebrow={state ? `${slots.length} saves copied from your PS5` : undefined}
      title="Pick the save to edit"
      subtitle="Pick your spare: only it is edited. The rest go back to your PS5 unchanged."
      width="xl"
      actions={
        <MoreMenu
          dot={edited.length > 0}
          items={[
            {
              key: 'preset',
              icon: Sparkles,
              title: 'Use a ready-made save',
              desc: chosen && !isAutosave(chosen) ? `Story complete, halfway, or early with money, into ${slotTitle(chosen)}` : 'Pick a save first',
              disabled: !canPreset,
              onSelect: () => setPresets(true),
            },
            ...edited.map((s) => ({
              key: `restore:${s.file}`,
              icon: RotateCcw,
              title: `Put the original back: ${slotTitle(s)}`,
              desc: s.recovered ? 'It holds a ready-made save. Back to how it was before.' : 'It has your edits. Back to how it was before you edited it.',
              onSelect: () => onRestore(s.file),
            })),
          ]}
        />
      }
      footer={
        <PageFooter
          onBack={onBack}
          note={chosen ? `Editing ${slotTitle(chosen)} · ${missionName(chosen)}` : undefined}
          primary={
            <Button disabled={!file || (chosen ? isAutosave(chosen) : true) || !unlocked} onClick={onNext}>
              {chosen && !unlocked ? (
                <>
                  <Ring className="size-4 text-current" />
                  Unlocking {slotTitle(chosen)}…
                </>
              ) : (
                <>
                  Edit {chosen ? slotTitle(chosen) : 'this save'}
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          }
        />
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

      <Callout tone="neutral" icon={Info} title="Edit from a fresh save">
        Always edit a save you haven’t changed with this app before. If you already edited one and sent it to your PS5, make a new save in the game first and copy again: editing
        the same save twice can fail.
      </Callout>

      <AnimatePresence initial={false}>
        {chosen && !unlocked && (
          <motion.div key={`unlock:${chosen.file}`} variants={pop} initial="initial" animate="enter" exit="exit">
            <UnlockNote slot={chosen} error={unlockError} onRetry={() => void unlock(chosen.file)} />
          </motion.div>
        )}
      </AnimatePresence>

      {!state ? (
        <motion.div variants={rise} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col gap-3 rounded-2xl border border-line bg-panel p-5">
              <Shimmer className="h-3 w-1/4" />
              <Shimmer className="h-5 w-3/4" />
              <Shimmer className="h-3 w-1/2" />
            </div>
          ))}
        </motion.div>
      ) : (
        <RadioGroup.Root value={file ?? ''} onValueChange={onFile} aria-label="Save to edit" asChild>
          <motion.div variants={stagger(0.035)} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {ordered.map((s) => (
              <SaveCard
                key={s.file}
                slot={s}
                active={file === s.file}
                spare={spare?.file === s.file}
                twin={!isAutosave(s) ? twinOf(s) : undefined}
              />
            ))}
          </motion.div>
        </RadioGroup.Root>
      )}

      {edited.length > 0 && (
        <motion.p variants={rise} className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <RotateCcw className="size-3.5 shrink-0" />
          Game crashing after an edit, or something looks wrong? Put the original back from More, at the top.
        </motion.p>
      )}

      <motion.details variants={rise} className="group rounded-2xl border border-line bg-subtle/60">
        <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-3 text-[13.5px] text-muted-foreground select-none hover:text-foreground">
          <ShieldCheck className="size-4 shrink-0 text-ok" />
          <span className="flex-1">Only the save you pick is edited. A backup of every save is already on this PC.</span>
          {skipped.length > 0 && <Chip tone="warn">{skipped.length} couldn’t be read</Chip>}
          <ChevronDown className="size-4 shrink-0 transition-transform duration-200 group-open:rotate-180" />
        </summary>
        <div className="flex flex-col gap-2 border-t border-line px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
          {twin && (
            <p>
              <strong className="font-medium text-foreground">{slotTitle(twin)}</strong> is an identical copy of the save you picked, so it stays your playable original.
            </p>
          )}
          <p>
            Goes back unchanged:{' '}
            {slots
              .filter((s) => s.file !== file)
              .map((s) => slotTitle(s))
              .join(', ') || 'none'}
            .
          </p>
          {skipped.length > 0 && (
            <p>
              {skipped.length} save{skipped.length > 1 ? 's' : ''} couldn't be read ({skipped.map((s) => slotTitle({ file: s.file, subtitle: s.subtitle ?? '' })).join(', ')}). They go back
              unchanged.
            </p>
          )}
        </div>
      </motion.details>
    </Page>
  );
}

/** One save in the grid: a radio card. Slot and chips at the top, the mission big, then when and how much money. */
function SaveCard({ slot: s, active, spare, twin }: { slot: Slot; active: boolean; spare: boolean; twin?: Slot }) {
  const auto = isAutosave(s);
  const items = slotItems(s);
  const bank = items.find((x) => x.kind === 'bank');
  const lucia = items.find((x) => x.kind === 'cash' && x.inv === 0);
  const jason = items.find((x) => x.kind === 'cash' && x.inv === 1);
  const locked = !isDecrypted(s);
  const edited = !!(s.modified || s.changes?.length);
  return (
    <motion.div variants={rise} className="h-full">
      <RadioGroup.Item
        value={s.file}
        disabled={auto}
        className={cn(
          'group flex h-full w-full flex-col gap-4 rounded-2xl border bg-panel p-5 text-left shadow-[var(--glass-shadow)] outline-none',
          'transition-[box-shadow,border-color,transform] duration-300 focus-visible:ring-[3px] focus-visible:ring-ring/45 disabled:cursor-not-allowed',
          active ? 'border-primary ring-4 ring-select-soft' : 'border-line enabled:hover:-translate-y-0.5 enabled:hover:border-line-strong enabled:hover:shadow-[var(--lift-2)]',
          auto && 'opacity-55',
        )}
      >
        <span className="flex items-start justify-between gap-3">
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="eyebrow mr-1 text-muted-foreground">{slotTitle(s)}</span>
            {spare && <Chip tone="select">Recommended</Chip>}
            {auto && <Chip tone="neutral">Autosave · never edited</Chip>}
            {s.recovered ? <Chip tone="neutral" icon={Sparkles}>Ready-made</Chip> : edited && <Chip tone="neutral">Edited</Chip>}
            {twin && <Chip tone="ok">Same as {slotTitle(twin)}</Chip>}
          </span>
          <span
            className={cn(
              'grid size-5 shrink-0 place-items-center rounded-full border transition-colors duration-200',
              active ? 'border-primary bg-primary text-white' : 'border-line-strong group-enabled:group-hover:border-muted-foreground',
            )}
          >
            <RadioGroup.Indicator asChild>
              <Check className="size-3" strokeWidth={3} />
            </RadioGroup.Indicator>
          </span>
        </span>

        <span className="flex min-w-0 flex-col gap-1">
          <span className={cn('text-[17px] leading-snug font-semibold tracking-[-0.015em]', locked && 'text-muted-foreground')}>
            {locked ? 'Locked for now' : missionName(s)}
          </span>
          {locked ? (
            <span className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
              {s.decrypt === 'running' ? (
                <>
                  <Ring className="size-3.5" />
                  Unlocking…
                </>
              ) : s.decrypt === 'queued' ? (
                <>
                  <Ring className="size-3.5" />
                  Queued to unlock
                </>
              ) : s.decrypt === 'failed' ? (
                <Chip tone="warn" icon={LockKeyhole}>
                  Couldn’t unlock
                </Chip>
              ) : (
                <>
                  <LockKeyhole className="size-3.5" />
                  Unlocks when picked. Mission and money show then.
                </>
              )}
            </span>
          ) : null}
        </span>

        <span className="mt-auto flex flex-col gap-1.5 border-t border-line pt-3 text-[12.5px]">
          <span className="flex items-center gap-1.5">
            <Clock className="size-3.5 text-faint" />
            {fullTime(s.savedAt)}
            {s.savedAt && <span className="text-muted-foreground">· {ago(s.savedAt)}</span>}
          </span>
          {(bank || lucia || jason) && (
            <span className="tabular flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
              {bank && (
                <span>
                  Bank <span className="text-foreground">{money(bank.value)}</span>
                </span>
              )}
              {lucia && <span>Lucia {money(lucia.value)}</span>}
              {jason && <span>Jason {money(jason.value)}</span>}
            </span>
          )}
        </span>
      </RadioGroup.Item>
    </motion.div>
  );
}

type MoreItem = { key: string; icon: LucideIcon; title: string; desc: string; disabled?: boolean; onSelect: () => void };

/** The rare things, out of the way: ready-made saves, and putting an edited save's original back. */
function MoreMenu({ items, dot }: { items: MoreItem[]; dot?: boolean }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button variant="secondary" size="sm" className="data-[state=open]:bg-subtle">
          <MoreHorizontal className="size-4" />
          More
          {dot && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-panel bg-primary" aria-label="Has edited saves" />}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-[80] w-[340px] rounded-[20px] border border-line bg-panel p-2 shadow-[var(--lift-2)] outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1"
        >
          {items.map((it, i) => (
            <div key={it.key}>
              {i === 1 && <DropdownMenu.Separator className="mx-2 my-1.5 h-px bg-line" />}
              <DropdownMenu.Item
                disabled={it.disabled}
                onSelect={it.onSelect}
                className="flex cursor-pointer items-center gap-3 rounded-xl p-2.5 outline-none transition-colors duration-300 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45 data-[highlighted]:bg-tint/[0.045]"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line bg-subtle text-foreground">
                  <it.icon className="size-[17px]" strokeWidth={1.75} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[13.5px] font-medium">{it.title}</span>
                  <span className="text-[12px] leading-snug text-muted-foreground">{it.desc}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-faint" />
              </DropdownMenu.Item>
            </div>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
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
    <div className={cn('flex flex-wrap items-start gap-3 rounded-xl border px-4 py-3', failed ? 'border-warn/25 bg-warn-soft' : 'border-primary/20 bg-select-soft')}>
      {failed ? <LockKeyhole className="mt-0.5 size-4 shrink-0 text-warn" /> : <Ring className="mt-0.5 size-4 shrink-0" />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-[13.5px] leading-relaxed">
        <span className="font-medium">
          {failed ? `${slotTitle(slot)} couldn’t be unlocked` : slot.decrypt === 'running' ? `Unlocking ${slotTitle(slot)}…` : `${slotTitle(slot)} is next to unlock`}
        </span>
        <span className="text-muted-foreground">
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
