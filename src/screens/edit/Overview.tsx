import { ArrowUpRight, Award, Car, ListChecks, ListTodo, Shirt, User, Wallet, X, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTip, XAxis, YAxis } from 'recharts';
import { CountUp, Meter, Ring } from '../../components/stats';
import { cn } from '../../lib/cn';
import { lines, money, whoName, WHO, type Draft, type Who } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { q, slotItems, type MoneyItem, type Slot } from '../../lib/sg';

/*
 * The Overview: what this save holds right now, read from the engine with the same calls the tabs use. Each card reads
 * on its own, so one part that can't be read says why and the others still show. No number here is filled in.
 */

type Lv = { value: number; max: number };
type World = {
  health?: number;
  healthMax?: number;
  levels: { problem: string | null; characters: { key: Who; levels: Partial<Record<'muscle' | 'cardio' | 'focus', Lv>> }[] } | null;
  fog: { mapTotal: number; missing: number | unknown[]; problem: string | null } | null;
  errors?: Record<string, string>;
};
type GarageData = { vehicles: unknown[]; freeSpots: number; properties: { kind: string; owned: boolean }[]; maxVehicles: number; problem: string | null };
type Comp = { checklist: { lines: { key: string; label: string; value: number; of: number; percent: number; done: boolean }[]; overall: unknown } | null; errors?: Record<string, string> };
type TrophyData = {
  trophies: { state: string | null; settable: boolean }[];
  summary: { total: number; settable: number; settableDone: number };
  awards: { done: number; of: number; problem?: string | null } | null;
};
type ItemsData = {
  outfits: { characters: { key: Who; name: string; problem: string | null; free?: number | null; inUse?: number | null; outfitSlots?: { slot: string; empty: boolean }[] | null }[] } | null;
  errors?: Record<string, string>;
};

const pct = (o: unknown): number | null => (typeof o === 'number' ? o : o && typeof o === 'object' ? ((o as any).percent ?? (o as any).value ?? null) : null);
const usd = (n: number) => money(Math.round(n));
const MONEY_NAME: Record<string, string> = { bank: 'Bank', savings: 'Family savings', stash: 'Bed stash', pending: 'Pending deposits' };
const moneyName = (x: MoneyItem) => MONEY_NAME[x.kind] ?? (x.kind === 'cash' ? `${x.inv === 0 ? 'Lucia' : 'Jason'} · cash` : 'Money');

type Props = { slot: Slot; draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; onOpen: (tab: string) => void; onSend: () => void };

export function Overview({ slot, draft, setDraft, onOpen, onSend }: Props) {
  const garage = useLoad<GarageData>('/api/garage' + q(slot.file));
  const comp = useLoad<Comp>('/api/completion' + q(slot.file));
  const troph = useLoad<TrophyData>('/api/trophies' + q(slot.file));
  const items = useLoad<ItemsData>('/api/items' + q(slot.file));
  const world = useLoad<World>('/api/world' + q(slot.file));

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @[56rem]:grid-cols-12">
        <Card i={0} title="Completion" icon={ListChecks} span="@[56rem]:col-span-5" onOpen={() => onOpen('completion')}>
          <CompletionBody {...comp} />
        </Card>
        <Card i={1} title="Money" icon={Wallet} span="@[56rem]:col-span-7" onOpen={() => onOpen('money')}>
          <MoneyBody slot={slot} draft={draft} />
        </Card>
        <Card i={2} title="Garage" icon={Car} span="@[56rem]:col-span-4" onOpen={() => onOpen('garage')}>
          <GarageBody {...garage} adding={draft.garageAdd.length} buying={draft.garageGive.length} />
        </Card>
        <Card i={3} title="Trophies" icon={Award} span="@[56rem]:col-span-4" onOpen={() => onOpen('trophies')}>
          <TrophyBody {...troph} />
        </Card>
        <Card i={4} title="Saved outfits" icon={Shirt} span="@[56rem]:col-span-4" onOpen={() => onOpen('wardrobe')}>
          <OutfitBody {...items} draft={draft} />
        </Card>
        <Card i={5} title="Character" icon={User} span="@xl:col-span-2 @[56rem]:col-span-7" onOpen={() => onOpen('character')}>
          <CharacterBody {...world} />
        </Card>
        <Card i={6} title="Pending changes" icon={ListTodo} span="@xl:col-span-2 @[56rem]:col-span-5">
          <Pending draft={draft} setDraft={setDraft} onSend={onSend} />
        </Card>
      </div>
    </div>
  );
}

function Card({ title, icon: Icon, span, onOpen, children, i }: { title: string; icon: LucideIcon; span?: string; onOpen?: () => void; children: ReactNode; i: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.04 * i, ease: [0.2, 0.7, 0.2, 1] }}
      className={cn('glass @container flex min-w-0 flex-col gap-4 rounded-2xl p-5', span)}
      aria-label={title}
    >
      <header className="flex items-center gap-2">
        <Icon className="size-3.5 text-muted-foreground" strokeWidth={2} />
        <h2 className="font-sans text-[11.5px] font-medium tracking-[0.12em] text-muted-foreground uppercase">{title}</h2>
        {onOpen && (
          <button
            type="button"
            onClick={onOpen}
            className="-mr-1.5 ml-auto flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] text-muted-foreground transition-colors hover:bg-tint/[0.06] hover:text-foreground"
          >
            Open
            <ArrowUpRight className="size-3.5" />
          </button>
        )}
      </header>
      {children}
    </motion.section>
  );
}

function CardSkeleton({ ring }: { ring?: boolean }) {
  return (
    <div className="flex items-center gap-5" role="status" aria-label="Reading the save">
      {ring && <div className="skel size-[104px] shrink-0 rounded-full" />}
      <div className="flex flex-1 flex-col gap-3">
        <div className="skel h-6 w-2/3" />
        <div className="skel h-3 w-full opacity-70" />
        <div className="skel h-3 w-4/5 opacity-60" />
      </div>
    </div>
  );
}

function Couldnt({ why }: { why?: string | null }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-dashed border-line-strong px-4 py-3.5">
      <span className="text-[13.5px] font-medium">Couldn’t read this</span>
      <span className="text-[12.5px] leading-relaxed text-muted-foreground">{why || 'The engine didn’t say why.'}</span>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2.5 text-[13px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular text-right">{children}</span>
    </div>
  );
}

type Loaded<T> = { data: T | null; error: string | null; loading: boolean };

// ---------------------------------------------------------------- Completion

function CompletionBody({ data, error, loading }: Loaded<Comp>) {
  if (loading) return <CardSkeleton ring />;
  const c = data?.checklist;
  if (error || !c) return <Couldnt why={error ?? data?.errors?.checklist} />;
  const overall = pct(c.overall);
  const done = c.lines.filter((l) => l.done).length;
  const byLeft = [...c.lines].sort((a, b) => (a.done === b.done ? b.percent - a.percent : a.done ? 1 : -1));
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-5">
        {overall != null ? (
          <Ring value={overall} of={100} size={108}>
            <span className="flex flex-col leading-none">
              <span className="font-heading text-[24px] font-semibold tracking-[-0.02em]">
                <CountUp value={overall} format={(n) => `${Math.round(n * 10) / 10}`} />
                <span className="text-[14px] text-muted-foreground">%</span>
              </span>
            </span>
          </Ring>
        ) : (
          <span className="text-[13px] text-muted-foreground">No overall figure in this save.</span>
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <span className="font-heading text-[22px] leading-tight font-semibold tracking-[-0.02em]">
            <CountUp value={done} /> <span className="text-muted-foreground">of {c.lines.length}</span>
          </span>
          <span className="text-[13px] text-muted-foreground">checklist parts complete</span>
        </div>
      </div>
      <ul className="flex max-h-[188px] flex-col gap-2.5 overflow-y-auto pr-1">
        {byLeft.map((l) => (
          <li key={l.key} className="flex flex-col gap-1">
            <span className="flex items-baseline justify-between gap-3 text-[12.5px]">
              <span className={cn('truncate', l.done ? 'text-muted-foreground' : 'text-foreground/90')}>{l.label}</span>
              <span className="tabular shrink-0 font-mono text-[11.5px] text-muted-foreground">
                {l.value}/{l.of}
              </span>
            </span>
            <Meter value={l.value} of={l.of} tone={l.done ? 'ok' : 'primary'} className="h-1" />
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- Money

function MoneyBody({ slot, draft }: { slot: Slot; draft: Draft }) {
  const items = slotItems(slot).filter((x) => ['bank', 'savings', 'cash', 'stash', 'pending'].includes(x.kind) && !x.empty);
  if (!items.length) return <Couldnt why="This save has no money accounts the engine can read." />;
  const after = (x: MoneyItem) => draft.money[`${x.inv}:${x.idx}`]?.newValue;
  const total = items.reduce((s, x) => s + x.value, 0);
  const totalAfter = items.reduce((s, x) => s + (after(x) ?? x.value), 0);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-heading text-[34px] leading-none font-semibold tracking-[-0.03em]">
          <CountUp value={total} format={usd} />
        </span>
        <span className="text-[13px] text-muted-foreground">across {items.length} accounts</span>
        {totalAfter !== total && (
          <span className="tabular rounded-full bg-select-soft px-2 py-0.5 text-[12.5px] text-select">→ {usd(totalAfter)} after your changes</span>
        )}
      </div>
      <ul className="grid gap-x-8 gap-y-4 @md:grid-cols-2">
        {items.map((x) => {
          const next = after(x);
          return (
            <li key={`${x.inv}:${x.idx}`} className="flex flex-col gap-1.5">
              <span className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="text-muted-foreground">{moneyName(x)}</span>
                <span className="tabular">
                  {next != null && next !== x.value ? (
                    <>
                      <span className="text-muted-foreground line-through decoration-tint/30">{usd(x.value)}</span> <span className="text-select">{usd(next)}</span>
                    </>
                  ) : (
                    <CountUp value={x.value} format={usd} />
                  )}
                </span>
              </span>
              {x.max ? <Meter value={x.value} of={x.max} next={next} /> : <div className="h-1.5 rounded-full bg-tint/[0.04]" />}
              <span className="tabular text-[11.5px] text-muted-foreground">{x.max ? `${Math.round((x.value / x.max) * 100)}% of ${usd(x.max)}` : 'No limit read'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- Garage

function GarageBody({ data, error, loading, adding, buying }: Loaded<GarageData> & { adding: number; buying: number }) {
  if (loading) return <CardSkeleton ring />;
  if (error || !data) return <Couldnt why={error} />;
  const owned = data.vehicles.length;
  const props = data.properties.filter((p) => p.owned).length;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <Ring value={owned} of={data.maxVehicles} size={92} thickness={8}>
          <span className="font-heading text-[20px] leading-none font-semibold">
            <CountUp value={owned} />
          </span>
        </Ring>
        <div className="flex flex-col gap-0.5">
          <span className="text-[15px] font-medium">
            {owned} of {data.maxVehicles} vehicles
          </span>
          <span className="text-[12.5px] text-muted-foreground">the most a story save holds</span>
        </div>
      </div>
      <div className="flex flex-col gap-2.5">
        <Fact label="Properties owned">
          {props} of {data.properties.length}
        </Fact>
        <Fact label="Free garage spots">{data.freeSpots}</Fact>
        {(adding > 0 || buying > 0) && (
          <Fact label="Picked">
            <span className="text-select">
              {[adding && `+${adding} vehicle${adding === 1 ? '' : 's'}`, buying && `+${buying} propert${buying === 1 ? 'y' : 'ies'}`].filter(Boolean).join(', ')}
            </span>
          </Fact>
        )}
        {data.problem && <p className="text-[12px] leading-relaxed text-warn">{data.problem}</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Trophies

function TrophyBody({ data, error, loading }: Loaded<TrophyData>) {
  if (loading) return <CardSkeleton ring />;
  if (error || !data) return <Couldnt why={error} />;
  const s = data.summary;
  const done = data.trophies.filter((t) => t.state === 'done').length;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <Ring value={s.settableDone} of={s.settable} size={92} thickness={8} tone="ok">
          <span className="font-heading text-[20px] leading-none font-semibold">
            <CountUp value={s.settableDone} />
          </span>
        </Ring>
        <div className="flex flex-col gap-0.5">
          <span className="text-[15px] font-medium">
            {s.settableDone} of {s.settable} settable
          </span>
          <span className="text-[12.5px] text-muted-foreground">done in this save</span>
        </div>
      </div>
      <div className="flex flex-col gap-2.5">
        <Fact label="Save progress complete">
          {done} of {s.total}
        </Fact>
        <Fact label="Can be set here">{s.settable}</Fact>
        {data.awards && !data.awards.problem && (
          <Fact label="Profile awards">
            {data.awards.done} of {data.awards.of}
          </Fact>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Saved outfits

function OutfitBody({ data, error, loading, draft }: Loaded<ItemsData> & { draft: Draft }) {
  if (loading) return <CardSkeleton />;
  if (error || !data) return <Couldnt why={error} />;
  if (!data.outfits) return <Couldnt why={data.errors?.outfits} />;
  return (
    <div className="flex flex-col gap-4">
      {WHO.map((w) => {
        const c = data.outfits!.characters.find((x) => x.key === w);
        if (!c) return null;
        const slots = c.outfitSlots ?? null;
        const total = slots ? slots.length : c.free != null && c.inUse != null ? c.free + c.inUse : null;
        const used = slots ? slots.filter((s) => !s.empty).length : (c.inUse ?? null);
        const picked = draft.outfits[w]?.ids.length ?? 0;
        return (
          <div key={w} className="flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <img src={`art/${w}-avatar-256.webp`} alt="" className="size-7 rounded-full object-cover" />
              <span className="text-[13.5px] font-medium">{whoName(w)}</span>
              <span className="tabular ml-auto text-[13px]">
                {c.problem || used == null || total == null ? (
                  <span className="text-muted-foreground">Unreadable</span>
                ) : (
                  <>
                    <CountUp value={used} /> <span className="text-muted-foreground">of {total} used</span>
                  </>
                )}
              </span>
            </div>
            {slots && !c.problem ? (
              <div className="flex gap-[3px]" aria-label={`${used} of ${total} outfit slots used`}>
                {slots.map((s, i) => (
                  <motion.span
                    key={s.slot}
                    initial={{ opacity: 0, scaleY: 0.3 }}
                    animate={{ opacity: 1, scaleY: 1 }}
                    transition={{ delay: 0.15 + i * 0.03 }}
                    className={cn('h-5 flex-1 rounded-[4px]', s.empty ? 'bg-tint/[0.06]' : 'bg-primary/85')}
                  />
                ))}
              </div>
            ) : used != null && total != null && !c.problem ? (
              <Meter value={used} of={total} />
            ) : (
              <p className="text-[12px] text-muted-foreground">This save keeps {whoName(w)}’s outfits in a way the editor doesn’t recognise.</p>
            )}
            {picked > 0 && <span className="text-[12px] text-select">+{picked} picked</span>}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- Character

const LEVEL_KEYS = [
  ['muscle', 'Strength'],
  ['cardio', 'Cardio'],
  ['focus', 'Focus'],
] as const;

function CharacterBody({ data, error, loading }: Loaded<World>) {
  if (loading) return <CardSkeleton />;
  if (error || !data) return <Couldnt why={error} />;
  const lv = data.levels && !data.levels.problem ? data.levels.characters : null;
  const rows = lv
    ? LEVEL_KEYS.map(([k, label]) => {
        const row: Record<string, string | number | null> = { label };
        for (const c of lv) row[c.key] = c.levels[k] ? c.levels[k]!.value + 1 : null;
        row.max = Math.max(...lv.map((c) => (c.levels[k] ? c.levels[k]!.max + 1 : 0)));
        return row;
      })
    : null;
  const top = rows ? Math.max(...rows.map((r) => Number(r.max) || 0)) : 0;
  const fog = data.fog && !data.fog.problem ? data.fog : null;
  const missing = fog ? (typeof fog.missing === 'number' ? fog.missing : Array.isArray(fog.missing) ? fog.missing.length : null) : null;
  const uncovered = fog && missing != null ? fog.mapTotal - missing : null;

  return (
    <div className="grid gap-5 @lg:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-medium">Levels</span>
          <span className="flex items-center gap-3 text-[11.5px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-primary" />
              Lucia
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[rgb(243_241_236/0.75)]" />
              Jason
            </span>
          </span>
        </div>
        {rows ? (
          <div className="h-[150px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} barGap={4} barCategoryGap="28%" margin={{ top: 6, right: 4, bottom: 0, left: -28 }}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 11.5 }} />
                <YAxis domain={[0, top]} allowDecimals={false} ticks={Array.from({ length: top + 1 }, (_, i) => i)} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} />
                <ChartTip
                  cursor={{ fill: 'var(--subtle)' }}
                  contentStyle={{ background: 'var(--popover)', border: '1px solid var(--line)', borderRadius: 10, fontSize: 12 }}
                  labelStyle={{ color: 'var(--foreground)' }}
                  formatter={(v, name, item) => [`Level ${v} of ${(item?.payload as Record<string, number>)?.max ?? '?'}`, whoName(name as Who)]}
                />
                <Bar dataKey="lucia" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="jason" fill="rgb(243 241 236 / 0.75)" radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <Couldnt why={data.levels?.problem ?? data.errors?.levels ?? 'This save doesn’t keep the levels in a way the editor can read.'} />
        )}
      </div>
      <div className="flex flex-row gap-5 @lg:flex-col @lg:border-l @lg:border-line @lg:pl-5">
        {uncovered != null && fog ? (
          <div className="flex items-center gap-3">
            <Ring value={uncovered} of={fog.mapTotal} size={64} thickness={6} tone="ink">
              <span className="tabular text-[11.5px] font-medium">{Math.round((uncovered / fog.mapTotal) * 100)}%</span>
            </Ring>
            <span className="flex flex-col leading-tight">
              <span className="text-[13px]">Map uncovered</span>
              <span className="tabular text-[11.5px] text-muted-foreground">
                {uncovered} of {fog.mapTotal} areas
              </span>
            </span>
          </div>
        ) : (
          <span className="text-[12px] text-muted-foreground">Map: {data.fog?.problem ?? data.errors?.fog ?? 'not readable'}</span>
        )}
        {data.health != null && data.healthMax ? (
          <div className="flex items-center gap-3">
            <Ring value={data.health} of={data.healthMax} size={64} thickness={6} tone="ok">
              <span className="tabular text-[11.5px] font-medium">{Math.round(data.health)}</span>
            </Ring>
            <span className="flex flex-col leading-tight">
              <span className="text-[13px]">Health</span>
              <span className="tabular text-[11.5px] text-muted-foreground">of {data.healthMax}</span>
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Pending changes

function Pending({ draft, setDraft, onSend }: { draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; onSend: () => void }) {
  const all = lines(draft);
  if (!all.length)
    return (
      <div className="flex flex-1 flex-col justify-center gap-1.5 rounded-xl border border-dashed border-line-strong px-4 py-6 text-center">
        <span className="text-[14px] font-medium">Nothing picked yet</span>
        <span className="text-[12.5px] text-muted-foreground">Open a card above or pick a tab. Your picks show up here and stay if the app closes.</span>
      </div>
    );
  const groups = Array.from(new Set(all.map((l) => l.group))).map((g) => ({ g, n: all.filter((l) => l.group === g).length }));
  const SHADES = ['var(--primary)', 'color-mix(in srgb, var(--primary) 70%, transparent)', 'color-mix(in srgb, var(--primary) 45%, transparent)', 'color-mix(in srgb, var(--foreground) 55%, transparent)', 'color-mix(in srgb, var(--foreground) 35%, transparent)', 'color-mix(in srgb, var(--foreground) 20%, transparent)'];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline gap-2">
        <span className="font-heading text-[30px] leading-none font-semibold tracking-[-0.03em]">
          <CountUp value={all.length} />
        </span>
        <span className="text-[13px] text-muted-foreground">change{all.length === 1 ? '' : 's'} in {groups.length} part{groups.length === 1 ? '' : 's'}</span>
        <button
          type="button"
          onClick={onSend}
          className="ml-auto flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[12.5px] font-medium text-primary-foreground hover:bg-primary/90"
        >
          Review and send
          <ArrowUpRight className="size-3.5" />
        </button>
      </div>
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
        {groups.map(({ g, n }, i) => (
          <motion.span key={g} className="h-full" style={{ background: SHADES[i % SHADES.length] }} initial={{ flexGrow: 0 }} animate={{ flexGrow: n }} transition={{ duration: 0.6 }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-muted-foreground">
        {groups.map(({ g, n }, i) => (
          <span key={g} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: SHADES[i % SHADES.length] }} />
            {g} <span className="tabular text-foreground/80">{n}</span>
          </span>
        ))}
      </div>
      <ul className="flex max-h-[168px] flex-col overflow-y-auto border-t border-line pt-1">
        {all.map((l, i) => (
          <li key={l.group + l.label + i} className="group flex items-center gap-3 py-1.5">
            <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3 text-[13px]">
              <span className="truncate text-muted-foreground">{l.label}</span>
              <span className="tabular max-w-[50%] truncate">{l.value}</span>
            </span>
            <button
              type="button"
              aria-label={`Remove ${l.label}`}
              onClick={() => setDraft(l.remove)}
              className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground opacity-50 transition-opacity group-hover:opacity-100 hover:bg-tint/[0.08] hover:text-foreground focus-visible:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
