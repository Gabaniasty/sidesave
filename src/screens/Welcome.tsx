import { ArrowRight, Check, Gamepad2, Lock, Wifi } from 'lucide-react';
import { Button, Panel } from '../components/ui';
import { cn } from '../lib/cn';

const PREVIEW = [
  { name: 'Autosave', note: 'Stays the same' },
  { name: 'Save 1', note: 'Stays the same' },
  { name: 'Save 2', note: 'Your spare copy, edited', copy: true },
];

function SlotPreview() {
  return (
    <Panel className="p-2">
      <div className="flex items-center justify-between px-4 pt-3 pb-2 text-[12px] font-medium tracking-[0.06em] text-muted uppercase">
        <span>Your saves on the PS5</span>
        <span>After</span>
      </div>
      <ul className="flex flex-col gap-1">
        {PREVIEW.map((s) => (
          <li
            key={s.name}
            className={cn(
              'flex h-14 items-center justify-between gap-4 rounded-xl px-4',
              s.copy ? 'border border-dashed border-select bg-select-soft' : 'bg-subtle/60',
            )}
          >
            <span className="flex items-center gap-3 text-[15px]">
              {s.copy ? <span className="size-2 rounded-full bg-select" /> : <Lock className="size-3.5 text-muted" />}
              {s.name}
            </span>
            <span className={cn('text-[13px]', s.copy ? 'font-medium text-select' : 'text-muted')}>{s.note}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const NEEDS = [
  { icon: Gamepad2, title: 'PS5 or PS5 Pro', body: 'With GTA VI and a story save.' },
  { icon: Wifi, title: 'Same home network', body: 'This computer and the PS5 on the same Wi-Fi or cable.' },
  { icon: Lock, title: 'GarlicSaves account', body: 'Free to make. It unlocks the save copy so it can be edited.' },
];

export function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="screen-in mx-auto flex w-full max-w-[1080px] flex-col gap-16 px-6 py-14 sm:px-12 lg:py-20">
        <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
          <div className="flex flex-col gap-6">
            <h1 className="max-w-[15ch] text-[44px] leading-[1.04] font-semibold tracking-[-0.035em] sm:text-[52px]">
              Edit a copy of your GTA VI save.
            </h1>
            <p className="max-w-[46ch] text-[17px] leading-relaxed text-muted">
              Money, cars, outfits, weapons, levels and 100% completion, all in one place. Only a spare copy is
              edited, so your real progress stays exactly as it is.
            </p>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-[14px]">
              {['No jailbreak', 'Nothing installed on your PS5', 'Story mode only'].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-4 text-ok" strokeWidth={2.5} />
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-5">
              <Button size="lg" onClick={onStart}>
                Start
                <ArrowRight className="size-4" />
              </Button>
              <span className="text-[14px] text-muted">About 10 minutes the first time</span>
            </div>
          </div>
          <SlotPreview />
        </div>

        <section aria-labelledby="needs" className="flex flex-col gap-5 border-t border-line pt-10">
          <h2 id="needs" className="text-[12px] font-medium tracking-[0.06em] text-muted uppercase">
            You'll need
          </h2>
          <ul className="grid gap-8 sm:grid-cols-3">
            {NEEDS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex flex-col gap-2">
                <Icon className="size-5 text-muted" strokeWidth={1.75} />
                <span className="pt-1 text-[15px] font-medium">{title}</span>
                <span className="text-[14px] leading-relaxed text-muted">{body}</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="text-[13px] leading-relaxed text-muted">
          Based on Save Garage by NotHGM (https://github.com/NotHGM/save-garage). This is a modified version, not the
          official Save Garage, and isn't made or supported by NotHGM. GTA Online is never touched. Not affiliated with
          Rockstar Games or Sony Interactive Entertainment.
        </p>
      </div>
    </div>
  );
}
