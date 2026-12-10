import { ArrowRight, Award, Car, Crosshair, FlaskConical, LayoutDashboard, ListTodo, MapPin, Shirt, SlidersHorizontal, Trophy, User, Wallet, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Popover } from 'radix-ui';
import { useEffect, useState } from 'react';
import { TabBoundary } from '../components/TabBoundary';
import { Button, Switch } from '../components/ui';
import { Callout, PageFooter } from '../kit/Page';
import { page } from '../kit/motion';
import { loadArt, type ArtMap } from '../lib/art';
import { cn } from '../lib/cn';
import { lines, money, type Draft, type Line } from '../lib/draft';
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
import { NowAfter } from './edit/common';

type Props = {
  slot: Slot;
  draft: Draft;
  setDraft: (fn: (d: Draft) => Draft) => void;
  /** Only edits confirmed on a real PS5. The switch in the top bar is the opposite: Experimental features. */
  safe: boolean;
  /** The section on show, picked in the editor's tab bar (App keeps it). */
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

/** The one plain sentence under each section's title. */
const LEAD: Record<string, string> = {
  overview: 'Start with a quick change, or open a section and pick things one by one.',
  money: 'Set how much is in the bank and in each character’s pocket.',
  garage: 'Add cars to your garages, take some out, or change the ones you have.',
  wardrobe: 'Copy outfits and clothes in for Lucia and Jason.',
  weapons: 'Give each character weapons, attachments and ammo.',
  character: 'Raise levels and skills, fill health and armour, and open up the map.',
  completion: 'Pick what counts toward 100%: the parts a save editor can finish safely.',
  trophies: 'See which trophies this save gets you, and pick the ones that can be set.',
  teleport: 'Choose where you are standing when the save loads.',
  advanced: 'Every raw value in the save, for when you know what it does.',
};

/** Sections with picture grids (cars, outfits, the map) get a wider column. */
const WIDE = new Set(['garage', 'wardrobe', 'teleport']);

/** The editor's sections, in the tab bar's order (the shell draws the bar: src/shell/EditorTabs.tsx). */
export const EDIT_NAV = [{ id: 'overview', label: 'Overview', icon: LayoutDashboard, desc: 'Everything in this save at a glance' }, ...TABS];

/**
 * The editor (0.5.0). The shell draws the section tabs above; this is the section's page in the middle, the changes
 * picked so far in a panel on the right (a popover on narrow windows), and one footer with the one thing to do next.
 */
export function Edit({ slot, draft, setDraft, safe, tab, setTab, onBack, onNext }: Props) {
  const [art, setArt] = useState<ArtMap | null>(null);
  useEffect(() => {
    void loadArt().then(setArt);
  }, []);
  const all = lines(draft);
  const sect = EDIT_NAV.find((t) => t.id === tab) ?? EDIT_NAV[0];
  const T = TABS.find((t) => t.id === tab);
  const target = slotTitle(slot);

  return (
    <div className="@container flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={sect.id}
              variants={page}
              initial="initial"
              animate="enter"
              exit="exit"
              className={cn('mx-auto flex w-full flex-col gap-8 px-6 pt-8 pb-12 sm:px-8', WIDE.has(sect.id) ? 'max-w-[1120px]' : 'max-w-[880px]')}
            >
              <header className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.025em]">{sect.label}</h1>
                  <p className="max-w-[60ch] text-[15px] leading-relaxed text-muted-foreground">{LEAD[sect.id] ?? sect.desc}</p>
                </div>
                <ChangesButton draft={draft} setDraft={setDraft} />
              </header>
              {!safe && (
                <Callout tone="warn" icon={FlaskConical} title="Experimental features are on">
                  Edits that work in the engine but haven’t been tested on a PS5 are shown too. Your originals stay backed up.
                </Callout>
              )}
              <TabBoundary name={sect.label}>
                {T ? <T.C slot={slot} draft={draft} setDraft={setDraft} safe={safe} art={art} /> : <Overview slot={slot} draft={draft} setDraft={setDraft} onOpen={setTab} onSend={onNext} />}
              </TabBoundary>
            </motion.div>
          </AnimatePresence>
        </div>
        <PageFooter
          onBack={onBack}
          note={slot.recovered && all.length === 0 ? `${target} holds a ready-made save. Change anything, or send it as it is.` : `Only ${target} changes. Every other save goes back as it was.`}
          primary={
            <Button disabled={all.length === 0 && !slot.recovered} onClick={onNext} className="group">
              Review and send
              {all.length > 0 && <span className="tabular -ml-0.5 opacity-70">({all.length})</span>}
              <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Button>
          }
        />
      </div>
      <aside className="hidden w-[310px] shrink-0 flex-col border-l border-line bg-panel @5xl:flex @7xl:w-[340px]" aria-label="Your changes">
        <Changes draft={draft} setDraft={setDraft} target={target} />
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
      title={on ? 'On: untested edits are shown' : 'Off: only edits tested on a PS5'}
      className={cn(
        'flex h-9 shrink-0 cursor-pointer items-center gap-2.5 rounded-full border pr-1.5 pl-3 transition-colors duration-300',
        on ? 'border-warn/30 bg-warn-soft' : 'border-line bg-panel hover:border-line-strong',
      )}
    >
      <FlaskConical className={cn('size-4', on ? 'text-warn' : 'text-muted-foreground')} strokeWidth={1.75} />
      <span className={cn('text-[13px] font-medium whitespace-nowrap', on ? 'text-warn' : 'text-foreground')}>
        Experimental<span className="hidden 2xl:inline"> features</span>
      </span>
      <Switch id="experimental" checked={on} onChange={onChange} />
    </label>
  );
}

/** On windows too narrow for the panel: the same list in a popover, from a small count button in the header. */
function ChangesButton({ draft, setDraft }: { draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void }) {
  const n = lines(draft).length;
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="secondary" size="sm" aria-label={`Your changes (${n})`} className="@5xl:hidden">
          <ListTodo className="size-4" strokeWidth={1.75} />
          Changes
          <Count n={n} />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 flex max-h-[70vh] w-[320px] flex-col overflow-hidden rounded-[20px] border border-line bg-panel shadow-[var(--lift-2)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
        >
          <Changes draft={draft} setDraft={setDraft} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const Count = ({ n }: { n: number }) => (
  <span className={cn('tabular grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold', n ? 'bg-primary text-primary-foreground' : 'bg-tint/[0.07] text-muted-foreground')}>{n}</span>
);

/** What a change replaces, where the draft keeps it (money, ammo, single save values); unknown for the rest. */
function nowOf(d: Draft, l: Line): string | undefined {
  if (l.group === 'Money') {
    const e = Object.values(d.money).find((x) => x.label === l.label && money(x.newValue) === l.value);
    return e ? money(e.value) : undefined;
  }
  if (l.group === 'Ammo') {
    const e = Object.values(d.ammo).find((x) => x.label === l.label && `${x.newValue}` === l.value);
    return e ? e.value.toLocaleString('en-US') : undefined;
  }
  const r = Object.values(d.raw ?? {}).find((x) => x.label === l.label && x.group === l.group);
  return r ? (r.value === 'true' ? 'On' : r.value === 'false' ? 'Off' : r.value) : undefined;
}

/** The editor's right panel, read like a receipt: every pick so far under its part, "now → after", each removable. */
function Changes({ draft, setDraft, target }: { draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; target?: string }) {
  const all = lines(draft);
  const groups = Array.from(new Set(all.map((l) => l.group)));
  return (
    <>
      <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line px-5">
        <span className="flex flex-col">
          <span className="text-[15px] font-semibold tracking-[-0.01em]">Your changes</span>
          <span className="text-[12.5px] text-muted-foreground">{all.length === 0 ? 'None yet' : `${all.length} change${all.length === 1 ? '' : 's'} picked`}</span>
        </span>
        <Count n={all.length} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <AnimatePresence initial={false} mode="popLayout">
          {all.length === 0 ? (
            <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <span className="grid size-11 place-items-center rounded-xl border border-line bg-subtle text-faint">
                <ListTodo className="size-5" strokeWidth={1.75} />
              </span>
              <span className="text-[14.5px] font-medium">Nothing picked yet</span>
              <span className="max-w-[26ch] text-[13px] leading-relaxed text-muted-foreground">Pick something in any section and it shows up here, with what it was and what it will be.</span>
            </motion.div>
          ) : (
            <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col py-2">
              {groups.map((g) => {
                const mine = all.filter((l) => l.group === g);
                return (
                  <section key={g} className="flex flex-col border-b border-line px-3 py-3 last:border-b-0">
                    <h3 className="flex items-center justify-between gap-2 px-2 pb-1.5 text-[13.5px] font-semibold tracking-[-0.005em]">
                      {g}
                      <span className="tabular text-[12.5px] font-normal text-muted-foreground">{mine.length}</span>
                    </h3>
                    <ul className="flex flex-col">
                      <AnimatePresence initial={false}>
                        {mine.map((l, i) => {
                          const now = nowOf(draft, l);
                          return (
                            <motion.li
                              key={l.label + i}
                              layout
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, x: 8, transition: { duration: 0.15 } }}
                              className="group flex items-start gap-2 rounded-lg px-2 py-2 transition-colors duration-200 hover:bg-tint/[0.035]"
                            >
                              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <span className="text-[13px] leading-snug text-muted-foreground">{l.label}</span>
                                {now != null ? (
                                  <NowAfter now={now} after={l.value} className="text-[13.5px]" />
                                ) : (
                                  <span className="tabular text-[13.5px] leading-snug font-semibold break-words text-select">{l.value}</span>
                                )}
                              </span>
                              <button
                                type="button"
                                aria-label={`Remove ${l.label}`}
                                title="Remove"
                                onClick={() => setDraft(l.remove)}
                                className="grid size-7 shrink-0 place-items-center rounded-md text-faint opacity-50 transition-[opacity,background-color,color] duration-200 group-hover:opacity-100 hover:bg-tint/[0.07] hover:text-foreground focus-visible:opacity-100"
                              >
                                <X className="size-3.5" />
                              </button>
                            </motion.li>
                          );
                        })}
                      </AnimatePresence>
                    </ul>
                  </section>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {all.length > 0 && (
        <div className="flex shrink-0 items-baseline justify-between gap-3 border-t border-line px-5 py-3.5 text-[13px]">
          <span className="font-semibold">
            Total: {all.length} change{all.length === 1 ? '' : 's'}
          </span>
          {target && (
            <span className="truncate text-muted-foreground">
              all go into <span className="font-medium text-foreground">{target}</span>
            </span>
          )}
        </div>
      )}
    </>
  );
}
