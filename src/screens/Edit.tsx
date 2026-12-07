import { ArrowLeft, ArrowRight, Award, Car, Crosshair, FlaskConical, LayoutDashboard, ListTodo, MapPin, Shirt, SlidersHorizontal, Trophy, User, Wallet, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Popover } from 'radix-ui';
import { useEffect, useState } from 'react';
import { TabBoundary } from '../components/TabBoundary';
import { Button, Switch } from '../components/ui';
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
  /** Only edits confirmed on a real PS5. The switch in the top bar is the opposite: Experimental features. */
  safe: boolean;
  /** The section on show, picked in the sidebar (App keeps it). */
  tab: string;
  setTab: (t: string) => void;
  onBack: () => void;
  onNext: () => void;
};

const TABS = [
  { id: 'money', label: 'Money', icon: Wallet, C: Money, desc: 'Bank balance and cash on hand' },
  { id: 'garage', label: 'Garage', icon: Car, C: Garage, desc: 'Vehicles parked in your garages' },
  { id: 'wardrobe', label: 'Wardrobe', icon: Shirt, C: Wardrobe, desc: 'Outfits and clothes for Lucia and Jason' },
  { id: 'weapons', label: 'Weapons', icon: Crosshair, C: Weapons, desc: 'Weapons and ammo' },
  { id: 'character', label: 'Character', icon: User, C: Character, desc: 'Skills, stats and the world' },
  { id: 'completion', label: 'Completion', icon: Trophy, C: Completion, desc: 'Story progress toward 100%' },
  { id: 'trophies', label: 'Trophies', icon: Award, C: Trophies, desc: 'Which trophies this save gets you' },
  { id: 'teleport', label: 'Teleport', icon: MapPin, C: Teleport, desc: 'Where you are when the save loads' },
  { id: 'advanced', label: 'Advanced', icon: SlidersHorizontal, C: Advanced, desc: 'Raw values, for when you know what they do' },
] as const;

/** The editor's sections, in the sidebar's order. */
export const EDIT_NAV = [{ id: 'overview', label: 'Overview', icon: LayoutDashboard, desc: 'Everything in this save at a glance' }, ...TABS];

export function Edit({ slot, draft, setDraft, safe, tab, setTab, onBack, onNext }: Props) {
  const [art, setArt] = useState<ArtMap | null>(null);
  useEffect(() => {
    void loadArt().then(setArt);
  }, []);
  const all = lines(draft);
  const page = EDIT_NAV.find((t) => t.id === tab) ?? EDIT_NAV[0];
  const T = TABS.find((t) => t.id === tab);

  return (
    <div className="@container flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={page.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="mx-auto flex w-full max-w-[1440px] flex-col gap-[clamp(14px,2.4vh,20px)] px-6 pt-[clamp(14px,2.6vh,24px)] pb-[clamp(12px,2vh,24px)] sm:px-8"
            >
              {!safe && (
                <p className="flex items-start gap-2.5 rounded-xl bg-warn-soft px-4 py-3 text-[13.5px] leading-relaxed text-warn">
                  <FlaskConical className="mt-[3px] size-4 shrink-0" />
                  Experimental is on: edits that work in the engine but haven't been tested on a PS5 are shown too. Your originals stay backed up.
                </p>
              )}
              <header className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-1">
                  <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.02em]">{page.label}</h1>
                  <p className="text-[14px] text-muted-foreground">{page.desc}</p>
                </div>
                <ChangesButton draft={draft} setDraft={setDraft} target={slotTitle(slot)} />
              </header>
              <TabBoundary name={page.label}>
                {T ? (
                  <T.C slot={slot} draft={draft} setDraft={setDraft} safe={safe} art={art} />
                ) : (
                  <Overview slot={slot} draft={draft} setDraft={setDraft} onOpen={setTab} onSend={onNext} />
                )}
              </TabBoundary>
            </motion.div>
          </AnimatePresence>
        </div>
        <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-line px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <Button variant="ghost" onClick={onBack} className="px-3">
              <ArrowLeft className="size-4" />
              Back
            </Button>
            <span className="hidden truncate text-[13px] text-muted-foreground md:inline">{slot.recovered && all.length === 0 ? `${slotTitle(slot)} holds a ready-made save. Change anything, or send it as it is.` : `Editing ${slotTitle(slot)} only. Every other save goes back as it was.`}</span>
          </div>
          <Button disabled={all.length === 0 && !slot.recovered} onClick={onNext}>
            Review and send
            {all.length > 0 && <span className="tabular -ml-0.5 opacity-70">({all.length})</span>}
            <ArrowRight className="size-4" />
          </Button>
        </footer>
      </div>
      <aside className="hidden w-[300px] shrink-0 flex-col border-l border-line @6xl:flex">
        <Changes draft={draft} setDraft={setDraft} target={slotTitle(slot)} />
      </aside>
    </div>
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
export const groupCount = (all: ReturnType<typeof lines>, tab: string) => (GROUP_OF[tab] ? all.filter((l) => GROUP_OF[tab].includes(l.group)).length : 0);

/** The safe-mode switch, the other way round: off (the default) shows only edits tested on a PS5. */
export function ExperimentalSwitch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label
      htmlFor="experimental"
      className={cn(
        'flex cursor-pointer items-center gap-3 rounded-xl border py-2 pr-2.5 pl-3 transition-colors',
        on ? 'border-warn/35 bg-warn-soft' : 'border-line bg-tint/[0.04] hover:border-line-strong',
      )}
    >
      <FlaskConical className={cn('size-4', on ? 'text-warn' : 'text-muted-foreground')} />
      <span className="flex flex-col leading-tight">
        <span className="text-[13px] font-medium whitespace-nowrap">Experimental<span className="hidden 2xl:inline"> features</span></span>
        <span className="hidden text-[11.5px] text-muted-foreground 2xl:inline">{on ? 'On: untested edits are shown' : 'Off: only PS5-tested edits'}</span>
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
          className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-surface px-3 text-[13px] transition-colors hover:bg-tint/[0.07] @6xl:hidden"
        >
          <ListTodo className="size-4 text-muted-foreground" />
          <span className={cn('tabular grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold', n ? 'bg-primary text-primary-foreground' : 'bg-tint/[0.08] text-muted-foreground')}>
            {n}
          </span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 w-[320px] rounded-2xl border border-line bg-popover/95 shadow-[0_24px_60px_-24px_rgb(0_0_0/0.5)] backdrop-blur-xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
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
        <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto py-3 @6xl:max-h-none @6xl:flex-1">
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
