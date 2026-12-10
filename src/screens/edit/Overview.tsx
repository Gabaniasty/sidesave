import { ArrowRight, Award, Car, ChevronRight, Crosshair, Dumbbell, MapPin, Shirt, SlidersHorizontal, Trophy, User, Wallet, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { Chip } from '../../kit/Page';
import { Shimmer } from '../../kit/Loader';
import { rise, stagger } from '../../kit/motion';
import { cn } from '../../lib/cn';
import { lines, money, WHO, type Draft, type WorldEdit } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { missionName, q, slotItems, type Slot } from '../../lib/sg';
import { levelsMaxed, withMaxLevels, withSkills, type CharWorld } from './Character';
import { Group, List, ListRow, QuickCard, QuickPicks } from './common';
import { maxMoney, moneyAccounts } from './Money';

/*
 * The Overview (0.5.0): a start page. One line of what this save holds now, a few one-click changes most players come
 * for, then every section with a line of what's in it. The quick changes write exactly what the Money and Character
 * tabs write (their own helpers); the ones that need a tab's own reading (100%, the garage) open that tab instead.
 * No number here is filled in: each is read from the engine, and one that can't be read shows a dash.
 */

type GarageData = { vehicles: unknown[]; freeSpots: number; properties: { kind: string; owned: boolean }[]; maxVehicles: number; problem: string | null };
type Comp = { checklist: { overall: unknown } | null };
type TrophyData = { summary: { total: number; settable: number; settableDone: number } };

const pct = (o: unknown): number | null => (typeof o === 'number' ? o : o && typeof o === 'object' ? ((o as any).percent ?? (o as any).value ?? null) : null);
const usd = (n: number) => money(Math.round(n));
const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** Which change groups (lib/draft lines) belong to each section, for the "picked" count on its row. */
const GROUPS: Record<string, string[]> = {
  money: ['Money'],
  garage: ['Garage'],
  wardrobe: ['Wardrobe'],
  weapons: ['Weapons', 'Ammo'],
  character: ['Character', 'World'],
  completion: ['Completion'],
  teleport: ['Teleport'],
  advanced: ['Advanced'],
};

type Props = { slot: Slot; draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; onOpen: (tab: string) => void; onSend: () => void };

export function Overview({ slot, draft, setDraft, onOpen, onSend }: Props) {
  const garage = useLoad<GarageData>('/api/garage' + q(slot.file));
  const comp = useLoad<Comp>('/api/completion' + q(slot.file));
  const troph = useLoad<TrophyData>('/api/trophies' + q(slot.file));
  const world = useLoad<CharWorld>('/api/world' + q(slot.file));

  const all = lines(draft);
  const picked = (tab: string) => all.filter((l) => GROUPS[tab]?.includes(l.group)).length;

  // ---- what the save holds now
  const accounts = slotItems(slot).filter((x) => ['bank', 'savings', 'cash', 'stash', 'pending'].includes(x.kind) && !x.empty);
  const total = accounts.reduce((s, x) => s + x.value, 0);
  const totalAfter = accounts.reduce((s, x) => s + (draft.money[`${x.inv}:${x.idx}`]?.newValue ?? x.value), 0);
  const overall = comp.data ? pct(comp.data.checklist?.overall) : null;
  const g = garage.data;
  const owned = g ? g.vehicles.length : null;

  // ---- quick change: max the money (the bank and cash only, the accounts tested on a PS5), as the Money tab's Max does
  const cash = maxMoney(
    moneyAccounts(slot, true).filter((x) => x.kind === 'bank' || x.kind === 'cash'),
    draft,
  );

  // ---- quick change: max both characters' levels and skills, as the Character tab's Max all and "every skill to 99" do
  const wd = world.data;
  const chars = wd
    ? WHO.map((who) => ({
        who,
        lv: !wd.levels?.problem ? wd.levels?.characters.find((c) => c.key === who)?.levels : undefined,
        pl: wd.player?.characters.find((c) => c.key === who && !c.attributesProblem),
      })).filter((c) => c.lv || c.pl)
    : [];
  // something to raise: a level below its top, or skills (which only ever go up)
  const charCan = chars.some((c) => c.pl || (c.lv && LEVEL_OPEN(c.lv)));
  const charOn = (w: WorldEdit) => charCan && chars.every((c) => (!c.lv || !LEVEL_OPEN(c.lv) || levelsMaxed(w, c.who, c.lv)) && (!c.pl || w[c.who]?.skills === 99));
  const toggleChars = () =>
    setDraft((d) => {
      const on = !charOn(d.world);
      let w = d.world;
      for (const c of chars) {
        if (c.lv) w = withMaxLevels(w, c.who, c.lv, on);
        if (c.pl) w = withSkills(w, c.who, on);
      }
      return { ...d, world: w };
    });
  const lvNow = chars.reduce((s, c) => s + Object.values(c.lv ?? {}).reduce((a, l) => a + (l ? l.value + 1 : 0), 0), 0);
  const lvTop = chars.reduce((s, c) => s + Object.values(c.lv ?? {}).reduce((a, l) => a + (l ? l.max + 1 : 0), 0), 0);

  const sections: { id: string; label: string; icon: LucideIcon; note: ReactNode }[] = [
    { id: 'money', label: 'Money', icon: Wallet, note: accounts.length ? `${usd(total)} across ${plural(accounts.length, 'account')}` : 'Bank balance and cash on hand' },
    {
      id: 'garage',
      label: 'Garage',
      icon: Car,
      note: g ? `${owned} of ${g.maxVehicles} vehicles · ${g.properties.filter((p) => p.owned).length} of ${plural(g.properties.length, 'property', 'properties')} owned` : 'Vehicles parked in your garages',
    },
    { id: 'wardrobe', label: 'Wardrobe', icon: Shirt, note: 'Outfits and clothes for Lucia and Jason' },
    { id: 'weapons', label: 'Weapons', icon: Crosshair, note: 'Weapons, attachments and ammo' },
    { id: 'character', label: 'Character', icon: User, note: 'Levels, skills, health, armour and the map' },
    { id: 'completion', label: 'Completion', icon: Trophy, note: overall != null ? `${fmtPct(overall)} of the 100% checklist done` : 'Story progress toward 100%' },
    {
      id: 'trophies',
      label: 'Trophies',
      icon: Award,
      note: troph.data ? `${troph.data.summary.settableDone} of ${plural(troph.data.summary.settable, 'trophy', 'trophies')} that can be set here are done` : 'Which trophies this save gets you',
    },
    { id: 'teleport', label: 'Teleport', icon: MapPin, note: 'Where you are when the save loads' },
    { id: 'advanced', label: 'Advanced', icon: SlidersHorizontal, note: 'Raw values, for when you know what they do' },
  ];

  return (
    <motion.div variants={stagger(0.06)} initial="initial" animate="enter" className="flex flex-col gap-10">
      {/* One line of what this save holds now. */}
      <motion.div variants={rise}>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-[var(--glass-shadow)] md:grid-cols-4">
          <Stat label="Mission">
            <span className="line-clamp-2 text-[19px] leading-snug" title={missionName(slot)}>
              {missionName(slot)}
            </span>
          </Stat>
          <Stat label="Money in total" after={totalAfter !== total ? `${usd(totalAfter)} after your changes` : undefined}>
            {accounts.length ? usd(total) : '—'}
          </Stat>
          <Stat label="Completion" loading={comp.loading}>
            {overall != null ? fmtPct(overall) : '—'}
          </Stat>
          <Stat label="Vehicles" loading={garage.loading} after={draft.garageAdd.length ? `+${plural(draft.garageAdd.length, 'car')} picked` : undefined}>
            {g ? (
              <>
                {owned} <span className="text-[16px] font-medium text-muted-foreground">of {g.maxVehicles}</span>
              </>
            ) : (
              '—'
            )}
          </Stat>
        </div>
      </motion.div>

      {/* The one-click changes most players come for. */}
      <motion.div variants={rise}>
        <Group title="Quick changes" note="One click each. They show up under Your changes, and you can take any of them back.">
          <QuickPicks>
            <QuickCard
              icon={Wallet}
              title="Max my money"
              note="The bank and both characters’ cash, each to the most it holds now."
              now={cash.targets.length ? usd(cash.now) : undefined}
              after={usd(cash.after)}
              on={cash.on}
              disabled={!cash.targets.length}
              why="The bank and cash are already full, or this save has no money the editor can change. Open Money for the rest."
              onToggle={() => setDraft(cash.toggle)}
            />
            {world.loading ? (
              <div className="flex items-start gap-4 rounded-2xl border border-line bg-panel p-5" role="status" aria-label="Reading the characters">
                <div className="skel size-11 rounded-xl" />
                <div className="flex flex-1 flex-col gap-2 pt-1">
                  <Shimmer className="h-4 w-2/3" />
                  <Shimmer className="h-3 w-1/2 opacity-70" />
                </div>
              </div>
            ) : chars.length ? (
              <QuickCard
                icon={Dumbbell}
                title="Max levels and skills"
                note="Lucia and Jason: strength, cardio and focus to the top, every skill to 99."
                now={lvTop ? `${lvNow} of ${lvTop} levels` : undefined}
                after={`${lvTop} of ${lvTop}`}
                on={charOn(draft.world)}
                disabled={!charCan}
                why="Both characters’ levels are already at the top."
                onToggle={toggleChars}
              />
            ) : (
              <OpenCard icon={Dumbbell} title="Levels and skills" note="This save’s levels couldn’t be read here. Open Character to see why." picked={picked('character')} onClick={() => onOpen('character')} />
            )}
            <OpenCard
              icon={Trophy}
              title="Go for 100% completion"
              note={overall != null ? `${fmtPct(overall)} done now. Completion has one button that picks everything a save editor can finish.` : 'Completion has one button that picks everything a save editor can finish.'}
              picked={picked('completion')}
              onClick={() => onOpen('completion')}
            />
            <OpenCard
              icon={Car}
              title="Fill my garage"
              note={g ? `${owned} of ${g.maxVehicles} vehicles, ${plural(g.freeSpots, 'free spot')}. Pick the cars you want in Garage.` : 'Pick the cars you want in Garage.'}
              picked={picked('garage')}
              onClick={() => onOpen('garage')}
            />
          </QuickPicks>
        </Group>
      </motion.div>

      {/* Every section, one line each. */}
      <motion.div variants={rise}>
        <Group title="Or go section by section">
          <List>
            {sections.map((s) => {
              const n = picked(s.id);
              return (
                <ListRow
                  key={s.id}
                  icon={s.icon}
                  title={s.label}
                  note={s.note}
                  picked={n > 0}
                  onClick={() => onOpen(s.id)}
                  right={
                    <>
                      {n > 0 && <Chip tone="select">{n} picked</Chip>}
                      <ChevronRight className="size-4 text-faint" />
                    </>
                  }
                />
              );
            })}
          </List>
        </Group>
      </motion.div>

      {all.length > 0 && (
        <motion.div variants={rise} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-subtle/70 px-5 py-4">
          <span className="text-[14px] text-muted-foreground">
            <span className="font-medium text-foreground">{plural(all.length, 'change')}</span> picked so far.
          </span>
          <button type="button" onClick={onSend} className="group flex items-center gap-1.5 text-[14px] font-medium text-select hover:underline">
            Review and send
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </button>
        </motion.div>
      )}
    </motion.div>
  );
}

const fmtPct = (n: number) => `${Math.round(n * 10) / 10}%`;

/** A character has a level that can still go up. */
const LEVEL_OPEN = (lv: Partial<Record<string, { value: number; max: number }>>) => Object.values(lv).some((l) => l && l.value < l.max);

/** One big plain number of the save's summary line, its name under it. */
function Stat({ label, after, loading, className, children }: { label: string; after?: string; loading?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-2 bg-panel px-5 py-5', className)}>
      <span className="text-[13px] text-muted-foreground">{label}</span>
      {loading ? (
        <Shimmer className="h-7 w-24" />
      ) : (
        <span className="tabular text-[26px] leading-tight font-semibold tracking-[-0.025em]">{children}</span>
      )}
      {after && <span className="tabular text-[13px] font-medium text-select">→ {after}</span>}
    </div>
  );
}

/** A quick change that needs its section: the same big card as a quick pick, but it opens the section. */
function OpenCard({ icon: Icon, title, note, picked, onClick }: { icon: LucideIcon; title: string; note: ReactNode; picked: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex w-full items-start gap-4 rounded-2xl border border-line bg-panel p-5 text-left shadow-[var(--glass-shadow)] transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--lift-2)]"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-subtle text-foreground">
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-2 text-[15px] font-semibold tracking-[-0.01em]">
          {title}
          {picked > 0 && <Chip tone="select">{picked} picked</Chip>}
        </span>
        <span className="text-[13px] leading-relaxed text-muted-foreground">{note}</span>
      </span>
      <span className="grid size-6 shrink-0 place-items-center rounded-full border border-line-strong text-muted-foreground transition-colors duration-300 group-hover:border-faint group-hover:text-foreground" aria-hidden="true">
        <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
      </span>
    </button>
  );
}
