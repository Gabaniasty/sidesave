import * as RadioGroup from '@radix-ui/react-radio-group';
import { ArrowRight, Clock, ShieldCheck, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { Step } from '../components/layout';
import { Button, Checkbox, Tag } from '../components/ui';
import { cn } from '../lib/cn';
import { money } from '../lib/draft';
import { useEngine } from '../lib/engine';
import { isAutosave, missionName, slotTitle, type Slot } from '../lib/sg';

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
}: {
  file: string | null;
  onFile: (f: string) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const { state } = useEngine();
  const slots = state?.slots ?? [];
  const spare = useMemo(() => likelySpare(slots), [slots]);
  const [sure, setSure] = useState(false);

  useEffect(() => {
    if (!file && spare) onFile(spare.file);
  }, [file, spare, onFile]);

  // Newest first; the autosave last, since it's never edited.
  const ordered = [...slots].sort((a, b) =>
    isAutosave(a) !== isAutosave(b) ? (isAutosave(a) ? 1 : -1) : (b.savedAt ?? '').localeCompare(a.savedAt ?? ''),
  );
  const chosen = slots.find((s) => s.file === file);

  return (
    <Step
      wide
      eyebrow={`${slots.length} saves copied from your PS5`}
      title="Pick the save to edit"
      lead="Every save from your PS5 is listed below, newest first, with its mission and when it was saved. Pick your spare. Only that one is edited; every other save goes back exactly as it came."
      onBack={onBack}
      footerNote={chosen ? `Editing ${slotTitle(chosen)} · ${missionName(chosen)}` : undefined}
      primary={
        <Button disabled={!file || !sure} onClick={onNext}>
          Edit {chosen ? slotTitle(chosen) : 'this save'}
          <ArrowRight className="size-4" />
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <RadioGroup.Root value={file ?? ''} onValueChange={onFile} className="grid gap-3 md:grid-cols-2" aria-label="Save to edit">
          {ordered.map((s, i) => {
            const active = file === s.file;
            const auto = isAutosave(s);
            const bank = s.items.find((x) => x.kind === 'bank');
            const lucia = s.items.find((x) => x.kind === 'cash' && x.inv === 0);
            const jason = s.items.find((x) => x.kind === 'cash' && x.inv === 1);
            return (
              <motion.div key={s.file} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}>
                <RadioGroup.Item
                  value={s.file}
                  disabled={auto}
                  className={cn(
                    'glass flex h-full w-full flex-col gap-4 rounded-2xl p-5 text-left transition-all focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed',
                    active ? 'border-primary/70 bg-select-soft shadow-[0_0_0_1px_rgb(255_122_77/0.5),0_18px_40px_-18px_rgb(255_122_77/0.6)]' : 'hover:border-line-strong',
                    auto && 'opacity-55',
                  )}
                >
                  <div className="flex items-start gap-4">
                    <span className={cn('mt-1 grid size-5 shrink-0 place-items-center rounded-full border', active ? 'border-primary bg-primary' : 'border-line-strong')}>
                      <RadioGroup.Indicator className="size-2 rounded-full bg-primary-foreground" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-heading text-[17px] leading-tight font-semibold">{missionName(s)}</span>
                        {spare?.file === s.file && <Tag tone="select">Newest · your spare?</Tag>}
                        {auto && <Tag>Never edited</Tag>}
                      </span>
                      <span className="text-[13px] text-muted-foreground">{slotTitle(s)}</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pl-9 text-[13px]">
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

        <div className="grid gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <label htmlFor="sure" className="glass flex cursor-pointer items-start gap-3 rounded-2xl p-4">
            <Checkbox id="sure" checked={sure} onChange={setSure} />
            <span className="text-[14.5px] leading-relaxed">
              {chosen ? (
                <>
                  <strong className="font-medium">{slotTitle(chosen)}</strong> ({missionName(chosen)}, saved {fullTime(chosen.savedAt)}) is my spare. My real
                  progress is in another save.
                </>
              ) : (
                'This is a spare save I made for editing. My real progress is in another save.'
              )}
            </span>
          </label>
          <div className="glass flex items-start gap-3 rounded-2xl p-4 text-[13.5px] leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" />
            <span>
              Goes back unchanged:{' '}
              {slots
                .filter((s) => s.file !== file)
                .map((s) => slotTitle(s))
                .join(', ') || 'none'}
              . A backup of every save is already on this PC.
            </span>
          </div>
        </div>
      </div>
    </Step>
  );
}
