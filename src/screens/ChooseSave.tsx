import * as RadioGroup from '@radix-ui/react-radio-group';
import { ArrowRight, Lock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Step } from '../components/layout';
import { Button, Checkbox, Tag } from '../components/ui';
import { cn } from '../lib/cn';
import { money } from '../lib/draft';
import { useEngine } from '../lib/engine';
import { isAutosave, missionName, slotTitle, type Slot } from '../lib/sg';

const when = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : 'time unknown';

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

  const others = slots.filter((s) => s.file !== file);

  return (
    <Step
      title="Which save is your spare?"
      lead="Pick the spare you just made. Only that one is edited. Every other save goes back to your PS5 exactly as it came."
      onBack={onBack}
      primary={
        <Button disabled={!file || !sure} onClick={onNext}>
          Start editing
          <ArrowRight className="size-4" />
        </Button>
      }
      aside={
        <div className="flex flex-col gap-3">
          <RadioGroup.Root value={file ?? ''} onValueChange={onFile} className="flex flex-col gap-2" aria-label="Save to edit">
            {slots.map((s) => {
              const active = file === s.file;
              const auto = isAutosave(s);
              const bank = s.items.find((x) => x.kind === 'bank');
              return (
                <RadioGroup.Item
                  key={s.file}
                  value={s.file}
                  disabled={auto}
                  className={cn(
                    'flex items-center gap-4 rounded-xl border px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-select disabled:cursor-not-allowed',
                    active ? 'border-select bg-select-soft' : 'border-line bg-surface hover:border-line-strong',
                    auto && 'opacity-60 hover:border-line',
                  )}
                >
                  <span className={cn('grid size-5 shrink-0 place-items-center rounded-full border', active ? 'border-select bg-select' : 'border-line-strong')}>
                    <RadioGroup.Indicator className="size-2 rounded-full bg-surface" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 text-[15px] font-medium">
                      {slotTitle(s)}
                      {spare?.file === s.file && <Tag tone="select">Newest · likely your spare</Tag>}
                      {auto && <span className="text-[13px] font-normal text-muted-foreground">never edited</span>}
                    </span>
                    <span className="truncate text-[13px] text-muted-foreground">
                      {missionName(s)} · saved {when(s.savedAt)}
                    </span>
                  </span>
                  {bank && <span className="tabular hidden font-mono text-[13px] text-muted-foreground sm:inline">{money(bank.value)}</span>}
                </RadioGroup.Item>
              );
            })}
          </RadioGroup.Root>
          {(state?.skipped?.length ?? 0) > 0 && (
            <p className="text-[13px] text-muted-foreground">
              {state!.skipped!.length} save{state!.skipped!.length > 1 ? 's' : ''} couldn't be read. They go back unchanged.
            </p>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <label htmlFor="sure" className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-4">
          <Checkbox id="sure" checked={sure} onChange={setSure} />
          <span className="text-[15px] leading-relaxed">
            This is a spare save I made for editing. My real progress is in another save.
          </span>
        </label>
        <div className="flex flex-col gap-3">
          <span className="text-[13px] text-muted-foreground">Goes back unchanged</span>
          <ul className="flex flex-wrap gap-2">
            {others.map((s) => (
              <li key={s.file} className="flex h-8 items-center gap-2 rounded-lg bg-subtle px-3 text-[14px]">
                <Lock className="size-3.5 text-muted-foreground" />
                {slotTitle(s)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Step>
  );
}
