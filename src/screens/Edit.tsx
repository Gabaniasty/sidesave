import * as Tabs from '@radix-ui/react-tabs';
import { ArrowRight, Award, Car, Crosshair, FlaskConical, LayoutDashboard, ListTodo, MapPin, Shirt, SlidersHorizontal, Trophy, User, Wallet, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Popover } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Step } from '../components/layout';
import { TabBoundary } from '../components/TabBoundary';
import { Button, Panel, Switch } from '../components/ui';
import { loadArt, type ArtMap } from '../lib/art';
import { cn } from '../lib/cn';
import { lines, type Draft } from '../lib/draft';
import { slotTitle, type Slot } from '../lib/sg';
import { Character } from './edit/Character';
import { Advanced } from './edit/Advanced';
import { Completion } from './edit/Completion';
import { Overview } from './edit/Overview';
import { Teleport } from './edit/Teleport';
import { Trophies } from './edit/Trophies';
import { Garage } from './edit/Garage';
import { Money } from './edit/Money';
import { Wardrobe } from './edit/Wardrobe';
import { Weapons } from './edit/Weapons';

type Props = {
  slot: Slot;
  draft: Draft;
  setDraft: (fn: (d: Draft) => Draft) => void;
  /** Only edits confirmed on a real PS5. The switch on screen is the opposite: Experimental features. */
  safe: boolean;
  setSafe: (v: boolean) => void;
  onBack: () => void;
  onNext: () => void;
};

const TABS = [
  { id: 'money', label: 'Money', icon: Wallet, C: Money },
  { id: 'garage', label: 'Garage', icon: Car, C: Garage },
  { id: 'wardrobe', label: 'Wardrobe', icon: Shirt, C: Wardrobe },
  { id: 'weapons', label: 'Weapons', icon: Crosshair, C: Weapons },
  { id: 'character', label: 'Character', icon: User, C: Character },
  { id: 'completion', label: 'Completion', icon: Trophy, C: Completion },
  { id: 'trophies', label: 'Trophies', icon: Award, C: Trophies },
  { id: 'teleport', label: 'Teleport', icon: MapPin, C: Teleport },
  { id: 'advanced', label: 'Advanced', icon: SlidersHorizontal, C: Advanced },
] as const;

const NAV = [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }, ...TABS];

export function Edit({ slot, draft, setDraft, safe, setSafe, onBack, onNext }: Props) {
  const [art, setArt] = useState<ArtMap | null>(null);
  const [tab, setTab] = useState<string>('overview');
  useEffect(() => {
    void loadArt().then(setArt);
  }, []);
  const all = lines(draft);
  const experimental = !safe;
  const overview = tab === 'overview';

  return (
    <Step
      wide
      compact
      title="Make changes"
      onBack={onBack}
      footerNote={`Editing ${slotTitle(slot)} only. Every other save goes back as it was.`}
      titleAside={<ExperimentalSwitch on={experimental} onChange={(v) => setSafe(!v)} />}
      primary={
        <Button disabled={all.length === 0} onClick={onNext}>
          Review and send
          {all.length > 0 && <span className="tabular -ml-0.5 opacity-60">({all.length})</span>}
          <ArrowRight className="size-4" />
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <AnimatePresence initial={false}>
          {experimental && (
            <motion.p
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25 }}
              className="-mt-2 overflow-hidden"
            >
              <span className="flex items-start gap-2.5 rounded-xl border border-warn/25 bg-warn-soft px-4 py-3 text-[13.5px] leading-relaxed text-warn">
                <FlaskConical className="mt-[3px] size-4 shrink-0" />
                Unlocks edits that work in the engine but haven't been tested on a PS5 yet. Your originals stay backed up.
              </span>
            </motion.p>
          )}
        </AnimatePresence>

        <Tabs.Root value={tab} onValueChange={setTab} className="-mt-2 flex min-w-0 flex-col gap-2">
          <div className="sticky top-0 z-20 -mx-6 flex items-center gap-2 bg-[linear-gradient(to_bottom,rgb(7_8_10/0.92)_60%,rgb(7_8_10/0))] px-6 pt-2 pb-4 sm:-mx-10 sm:px-10">
            <Tabs.List
              aria-label="What to change"
              className="glass flex min-w-0 flex-1 gap-0.5 overflow-x-auto rounded-2xl p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {NAV.map((t) => {
                const active = tab === t.id;
                const n = groupCount(all, t.id);
                return (
                  <Tabs.Trigger
                    key={t.id}
                    value={t.id}
                    title={t.label}
                    className={cn(
                      'relative flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[13px] whitespace-nowrap transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
                      active ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="edit-tab"
                        className="absolute inset-0 rounded-xl bg-white/[0.1] shadow-[inset_0_1px_0_rgb(255_255_255/0.07)] ring-1 ring-white/[0.08]"
                        transition={{ type: 'spring', stiffness: 440, damping: 36 }}
                      />
                    )}
                    <t.icon className={cn('relative size-4 shrink-0', active && 'text-primary', '@5xl:@max-6xl:hidden')} />
                    <span className={cn('relative', !active && 'hidden @5xl:inline')}>{t.label}</span>
                    {n > 0 && <span className="tabular relative grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">{n}</span>}
                  </Tabs.Trigger>
                );
              })}
            </Tabs.List>
            {!overview && <ChangesButton draft={draft} setDraft={setDraft} target={slotTitle(slot)} />}
          </div>

          <div className={cn('grid gap-6', !overview && '@6xl:grid-cols-[minmax(0,1fr)_280px]')}>
            {NAV.map((t) => (
              <Tabs.Content key={t.id} value={t.id} className="min-w-0 outline-none">
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
                  {t.id === 'overview' ? (
                    <TabBoundary name="Overview">
                      <Overview slot={slot} draft={draft} setDraft={setDraft} onOpen={setTab} onSend={onNext} />
                    </TabBoundary>
                  ) : (
                    <div className="glass rounded-2xl p-5 @4xl:p-6">
                      <TabBoundary name={t.label}>
                        {'C' in t && <t.C slot={slot} draft={draft} setDraft={setDraft} safe={safe} art={art} />}
                      </TabBoundary>
                    </div>
                  )}
                </motion.div>
              </Tabs.Content>
            ))}
            {!overview && (
              <aside className="hidden @6xl:sticky @6xl:top-14 @6xl:block @6xl:self-start">
                <Panel className="flex flex-col">
                  <Changes draft={draft} setDraft={setDraft} target={slotTitle(slot)} />
                </Panel>
              </aside>
            )}
          </div>
        </Tabs.Root>
      </div>
    </Step>
  );
}

/** How many picked changes belong to a tab, for the small count on it. */
const GROUP_OF: Record<string, string[]> = {
  money: ['Money'],
  garage: ['Garage'],
  wardrobe: ['Wardrobe'],
  weapons: ['Weapons', 'Ammo'],
  character: ['Character', 'World'],
  completion: ['Completion'],
};
const groupCount = (all: ReturnType<typeof lines>, tab: string) => (GROUP_OF[tab] ? all.filter((l) => GROUP_OF[tab].includes(l.group)).length : 0);

/** The safe-mode switch, the other way round: off (the default) shows only edits tested on a PS5. */
function ExperimentalSwitch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label
      htmlFor="experimental"
      className={cn(
        'flex cursor-pointer items-center gap-3 rounded-xl border py-2 pr-2.5 pl-3 transition-colors',
        on ? 'border-warn/35 bg-warn-soft' : 'border-line bg-white/[0.04] hover:border-line-strong',
      )}
    >
      <FlaskConical className={cn('size-4', on ? 'text-warn' : 'text-muted-foreground')} />
      <span className="flex flex-col leading-tight">
        <span className="text-[13px] font-medium">Experimental features</span>
        <span className="text-[11.5px] text-muted-foreground">{on ? 'On: untested edits are shown' : 'Off: only PS5-tested edits'}</span>
      </span>
      <Switch id="experimental" checked={on} onChange={onChange} />
    </label>
  );
}

function ChangesButton({ draft, setDraft, target }: { draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; target: string }) {
  const n = lines(draft).length;
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Changes (${n})`}
          title="Changes"
          className="glass flex h-11 shrink-0 items-center gap-2 rounded-2xl px-3 text-[13px] transition-colors hover:border-line-strong @6xl:hidden"
        >
          <ListTodo className="size-4 text-muted-foreground" />
          <span className={cn('tabular grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold', n ? 'bg-primary text-primary-foreground' : 'bg-white/[0.08] text-muted-foreground')}>
            {n}
          </span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 w-[320px] rounded-2xl border border-line bg-popover/95 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)] backdrop-blur-xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
        >
          <Changes draft={draft} setDraft={setDraft} target={target} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Changes({ draft, setDraft, target }: { draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; target: string }) {
  const all = lines(draft);
  const groups = Array.from(new Set(all.map((l) => l.group)));
  return (
    <>
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <span className="flex items-center gap-2 text-[14px] font-medium">
          Changes
          {all.length > 0 && <span className="tabular rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">{all.length}</span>}
        </span>
        <span className="text-[12.5px] text-muted-foreground">→ {target}</span>
      </div>
      {all.length === 0 ? (
        <p className="px-5 py-8 text-[13.5px] leading-relaxed text-muted-foreground">Nothing yet. Pick something and it shows up here.</p>
      ) : (
        <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto py-3">
          {groups.map((g) => (
            <div key={g} className="flex flex-col">
              <span className="px-5 pb-1 text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">{g}</span>
              <ul>
                {all
                  .filter((l) => l.group === g)
                  .map((l, i) => (
                    <li key={l.label + i} className="group flex items-center gap-3 px-5 py-1.5">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[12.5px] text-muted-foreground">{l.label}</span>
                        <span className="tabular truncate text-[13.5px]">{l.value}</span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${l.label}`}
                        onClick={() => setDraft(l.remove)}
                        className="grid size-7 place-items-center rounded-md text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100 hover:bg-subtle hover:text-ink focus-visible:opacity-100"
                      >
                        <X className="size-3.5" />
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
