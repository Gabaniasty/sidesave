import { Banknote, Landmark, Layers, PiggyBank, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { rise } from '../../kit/motion';
import { cn } from '../../lib/cn';
import { money, type Draft } from '../../lib/draft';
import { slotItems, type MoneyItem, type Slot } from '../../lib/sg';
import { ExperimentalTag, Group, List, MoreOptions, NowAfter, QuickCard, QuickPicks, Unavailable, Why, type TabProps } from './common';

/** The accounts people change most: the bank and each character's cash. The rest sit under More options. */
const MAIN = new Set(['bank', 'cash']);
const KINDS = ['bank', 'savings', 'cash', 'stash', 'pending'];

const NAME = (x: MoneyItem) =>
  ({ bank: 'Bank (BuckMe checking)', savings: 'Family savings', stash: 'Safehouse bed stash', pending: 'Pending deposits' })[x.kind] ??
  (x.kind === 'cash' ? (x.inv === 0 ? 'Lucia’s cash' : 'Jason’s cash') : 'Money');

const NOTE = (x: MoneyItem) =>
  ({
    bank: 'Max is what your BuckMe card holds at this point in the story. A higher card tier raises it, up to $2,000,000.',
    savings: 'The shared account.',
    cash: 'The game caps cash on hand at $20,000 per character.',
    stash: 'Up to $200,000 in ten boxes. Not tested on a PS5 yet.',
    pending: 'Clears into the bank as room opens up. Not tested on a PS5 yet.',
  })[x.kind] ?? '';

function parse(s: string): number | undefined {
  const m = s.trim().toLowerCase().replace(/[$,\s]/g, '').match(/^(\d+(?:\.\d+)?)([km]?)$/);
  if (!m) return undefined;
  return Math.round(parseFloat(m[1]) * (m[2] === 'm' ? 1e6 : m[2] === 'k' ? 1e3 : 1));
}

const fmt = (n: number) => n.toLocaleString('en-US');

/* ─── The Money tab's draft writes, shared with the Overview's quick picks ─── */

/** The money accounts of a save the editor can change; with `safe`, only the ones tested on a PS5. */
export const moneyAccounts = (slot: Slot, safe: boolean) => slotItems(slot).filter((x) => KINDS.includes(x.kind) && (!safe || !x.experimental));

/** Set one account to `v` (undefined, or its current value, drops the change). The one place the Money tab writes. */
export function withMoney(d: Draft, x: MoneyItem, v: number | undefined): Draft {
  const key = `${x.inv}:${x.idx}`;
  const m = { ...d.money };
  if (v === undefined || v === x.value) delete m[key];
  else m[key] = { inv: x.inv, idx: x.idx, value: x.value, newValue: v, label: NAME(x), ...(x.kind === 'bank' && x.max != null && v > x.max ? { stacks: true } : {}) };
  return { ...d, money: m };
}

/**
 * "Max" for a set of accounts, as each account's own Max does: every one below its limit set to the most it holds (not
 * the experimental extra stacks). `on` when all of them are picked at their max; `toggle` picks or drops them all.
 */
export function maxMoney(items: MoneyItem[], draft: Draft) {
  const targets = items.filter((x) => x.max != null && x.value < x.max);
  const isOn = (d: Draft) => targets.length > 0 && targets.every((x) => d.money[`${x.inv}:${x.idx}`]?.newValue === x.max);
  const now = items.reduce((s, x) => s + x.value, 0);
  const after = items.reduce((s, x) => s + (x.max != null && x.value < x.max ? x.max : x.value), 0);
  return {
    targets,
    on: isOn(draft),
    now,
    after,
    toggle: (d: Draft) => {
      const off = isOn(d);
      return targets.reduce((acc, x) => withMoney(acc, x, off ? undefined : x.max), d);
    },
  };
}

/** Round amounts for the preset buttons: 1, 2 or 5 times a power of ten. */
const nice = (n: number) => {
  const p = 10 ** Math.floor(Math.log10(Math.max(1, n)));
  const m = n / p;
  return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
};

function presetsFor(x: MoneyItem): { label: string; v: number }[] {
  const out: { label: string; v: number }[] = [];
  const add = (label: string, v: number) => {
    if (v > 0 && v !== x.value && !out.some((p) => p.v === v)) out.push({ label, v });
  };
  if (x.max != null && x.max > 0) {
    const step = nice(x.max / 20);
    if (x.value + step < x.max) add(`+${money(step)}`, x.value + step);
    const half = nice(x.max / 2);
    if (half < x.max) add(money(half), half);
    add('Max', x.max);
  } else {
    add('+$10,000', x.value + 10_000);
    add('+$100,000', x.value + 100_000);
    add('$1,000,000', 1_000_000);
  }
  return out;
}

export function Money({ slot, draft, setDraft, safe }: TabProps) {
  const all = slotItems(slot).filter((x) => KINDS.includes(x.kind));
  const items = all.filter((x) => !safe || !x.experimental);
  const hidden = all.filter((x) => safe && x.experimental).map(NAME);
  if (!items.length)
    return (
      <Unavailable
        why={
          hidden.length
            ? `The only money here (${hidden.join(', ')}) isn’t tested on a PS5 yet, so it’s hidden. Turn on Experimental features at the top to change it.`
            : 'This save has no money accounts the editor can change. Earn or bank some money in the game, save, then copy your saves again.'
        }
      />
    );
  const row = (x: MoneyItem) => {
    const key = `${x.inv}:${x.idx}`;
    return (
      <AccountRow
        key={key}
        item={x}
        stacksMax={!safe && x.kind === 'bank' && (x.maxStacks ?? 0) > (x.max ?? 0) ? x.maxStacks : undefined}
        stacksHidden={safe && x.kind === 'bank' && (x.maxStacks ?? 0) > (x.max ?? 0)}
        edit={draft.money[key]?.newValue}
        onEdit={(v) => setDraft((d) => withMoney(d, x, v))}
      />
    );
  };
  const main = items.filter((x) => MAIN.has(x.kind));
  const rest = items.filter((x) => !MAIN.has(x.kind));
  // when a save has none of the usual accounts, what it has goes up front
  const front = main.length ? main : rest;
  const back = main.length ? rest : [];
  const pickedBack = back.filter((x) => draft.money[`${x.inv}:${x.idx}`]).length;

  const bank = maxMoney(
    items.filter((x) => x.kind === 'bank'),
    draft,
  );
  const cash = maxMoney(
    items.filter((x) => x.kind === 'cash'),
    draft,
  );
  const every = maxMoney(items, draft);
  const hasBank = items.some((x) => x.kind === 'bank' && x.max != null);
  const hasCash = items.some((x) => x.kind === 'cash' && x.max != null);
  // "Max every account" only adds something when an account other than the bank and cash can go up too
  const hasEvery = every.targets.some((x) => !MAIN.has(x.kind));
  const full = 'It’s already at the most it can hold.';

  return (
    <div className="flex flex-col gap-8">
      {(hasBank || hasCash || hasEvery) && (
        <motion.div variants={rise}>
          <QuickPicks>
            {hasBank && (
              <QuickCard
                icon={Landmark}
                title="Max the bank"
                note="As much as your BuckMe card holds right now."
                now={money(bank.now)}
                after={money(bank.after)}
                on={bank.on}
                disabled={!bank.targets.length}
                why={full}
                onToggle={() => setDraft(bank.toggle)}
              />
            )}
            {hasCash && (
              <QuickCard
                icon={Banknote}
                title="Max cash on hand"
                note={(() => {
                  const c = items.filter((x) => x.kind === 'cash' && x.max != null);
                  return c.length > 1 ? `${money(c[0].max)} each for Lucia and Jason, the game’s cap.` : `${money(c[0]?.max)}, the game’s cap.`;
                })()}
                now={money(cash.now)}
                after={money(cash.after)}
                on={cash.on}
                disabled={!cash.targets.length}
                why="Cash is already at the cap."
                onToggle={() => setDraft(cash.toggle)}
              />
            )}
            {hasEvery && (
              <QuickCard
                icon={Wallet}
                title="Max every account"
                note="The bank, cash and every other account shown here, each to its own limit."
                now={money(every.now)}
                after={money(every.after)}
                on={every.on}
                tag={every.targets.some((x) => x.experimental) ? <ExperimentalTag /> : undefined}
                onToggle={() => setDraft(every.toggle)}
              />
            )}
          </QuickPicks>
        </motion.div>
      )}

      <motion.div variants={rise}>
        <Group title="Your accounts" count={front.length} note="Pick an amount, or type your own. Shorthand works: 250k, 1.5m.">
          {hidden.length > 0 && (
            <Why>
              {hidden.join(' and ')} {hidden.length === 1 ? 'is' : 'are'} hidden because {hidden.length === 1 ? 'it isn’t' : 'they aren’t'} tested on a PS5 yet. Turn on Experimental features at the top to change {hidden.length === 1 ? 'it' : 'them'}.
            </Why>
          )}
          <List>{front.map(row)}</List>
        </Group>
      </motion.div>

      {back.length > 0 && (
        <motion.div variants={rise}>
          <MoreOptions id="money" count={back.length} picked={pickedBack}>
            <Group title="Other accounts" note="Family savings, the bed stash and money still on its way to the bank.">
              <List>{back.map(row)}</List>
            </Group>
          </MoreOptions>
        </motion.div>
      )}
    </div>
  );
}

const CHIP = 'h-8 rounded-full border px-3 text-[13px] whitespace-nowrap transition-colors duration-200';
const CHIP_ON = 'border-transparent bg-select-soft font-medium text-select';
const CHIP_OFF = 'border-line bg-panel text-muted-foreground hover:border-line-strong hover:text-foreground';

/** One account: what it holds now → after, then a few ready amounts and a small field for any other amount. */
function AccountRow({
  item,
  edit,
  onEdit,
  stacksMax,
  stacksHidden,
}: {
  item: MoneyItem;
  edit?: number;
  onEdit: (v: number | undefined) => void;
  stacksMax?: number;
  stacksHidden?: boolean;
}) {
  const presets = presetsFor(item);
  const isPreset = (v: number | undefined) => v != null && (presets.some((p) => p.v === v) || v === stacksMax);
  const [text, setText] = useState(edit != null && !isPreset(edit) ? fmt(edit) : '');
  const max = stacksMax ?? item.max ?? Infinity;
  const inStacks = stacksMax != null && edit != null && item.max != null && edit > item.max;
  const typed = parse(text);
  const over = typed != null && typed > max;

  // A pick made elsewhere (a quick pick, the changes panel) shows here too: the field holds only an amount of its own.
  useEffect(() => {
    const t = parse(text);
    const shown = t != null ? Math.min(t, max) : undefined;
    if (shown === edit || (edit == null && shown === item.value)) return;
    setText(edit == null || isPreset(edit) ? '' : fmt(edit));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit]);

  const pick = (v: number | undefined) => {
    setText('');
    onEdit(v);
  };
  const id = `m-${item.inv}-${item.idx}`;
  const Icon = item.kind === 'cash' ? Banknote : item.kind === 'bank' ? Landmark : PiggyBank;

  return (
    <div className={cn('flex flex-col gap-3.5 border-b border-line px-5 py-4 transition-colors duration-300 last:border-b-0', edit != null && 'bg-select-soft/50')}>
      <div className="flex items-start gap-4">
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl border transition-colors duration-300', edit != null ? 'border-transparent bg-select-soft text-select' : 'border-line bg-subtle text-muted-foreground')}>
          <Icon className="size-[18px]" strokeWidth={1.75} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={id} className="flex flex-wrap items-center gap-2 text-[15px] font-medium tracking-[-0.005em]">
            {NAME(item)}
            {item.experimental && <ExperimentalTag />}
          </label>
          <span className="text-[13px] leading-relaxed text-muted-foreground">
            {item.max != null && `Holds up to ${money(item.max)}. `}
            {NOTE(item)}
          </span>
        </div>
        <NowAfter now={money(item.value)} after={edit != null ? money(edit) : undefined} className="shrink-0 justify-end pt-0.5 text-right text-[15px]" />
      </div>

      <div className="flex flex-col gap-2.5 sm:pl-14">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Amount for ${NAME(item)}`}>
          <button type="button" aria-pressed={edit == null} onClick={() => pick(undefined)} className={cn(CHIP, edit == null ? CHIP_ON : CHIP_OFF)}>
            Keep as is
          </button>
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              aria-pressed={edit === p.v}
              title={p.label === 'Max' ? `Set to the most it can hold: ${money(p.v)}` : `Set to ${money(p.v)}`}
              onClick={() => pick(p.v)}
              className={cn(CHIP, 'tabular', edit === p.v ? CHIP_ON : CHIP_OFF)}
            >
              {p.label}
            </button>
          ))}
          {stacksMax != null && (
            <button
              type="button"
              aria-pressed={edit === stacksMax}
              onClick={() => pick(stacksMax)}
              className={cn(CHIP, 'tabular inline-flex items-center gap-1.5 border-warn/30 bg-warn-soft font-medium text-warn hover:opacity-80', edit === stacksMax && 'ring-4 ring-warn-soft')}
            >
              <Layers className="size-3.5" strokeWidth={2} aria-hidden="true" />
              With stacks · {money(stacksMax)}
            </button>
          )}
          <span
            className={cn(
              'flex h-8 w-[168px] items-center rounded-full border bg-panel pr-1 pl-3 transition-[border-color,box-shadow] focus-within:ring-4',
              over ? 'border-warn focus-within:ring-warn-soft' : text && edit != null ? 'border-primary/50 focus-within:ring-select-soft' : 'border-line-strong focus-within:border-primary/60 focus-within:ring-select-soft',
            )}
          >
            <span className="text-[13px] text-muted-foreground">$</span>
            <input
              id={id}
              inputMode="numeric"
              placeholder="Custom amount"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                const v = parse(e.target.value);
                onEdit(v != null ? Math.min(v, max) : v);
              }}
              onBlur={() => edit != null && !isPreset(edit) && text && setText(fmt(edit))}
              className="tabular h-full min-w-0 flex-1 bg-transparent pl-1 text-[13.5px] outline-none placeholder:text-faint"
            />
          </span>
        </div>
        {over && (
          <Why tone="warn">
            Capped at {money(max)}, the most this can hold, so that’s what gets saved.{' '}
            {item.kind === 'bank'
              ? stacksHidden
                ? 'To go higher, turn on Experimental features for extra stacks, or raise your BuckMe card tier in the game.'
                : stacksMax == null
                  ? 'A higher BuckMe card tier in the game raises the limit.'
                  : 'That is all the save has room for: every $85,000 stack needs a free inventory row, and the game counts money only up to $999,999,999.'
              : item.kind === 'cash'
                ? 'Put the rest in the bank or savings instead.'
                : ''}
          </Why>
        )}
        {inStacks && (
          <span className="text-[13px] leading-relaxed text-warn">
            <ExperimentalTag className="mr-2 align-[-3px]" />
            Everything above {money(item.max)} goes into extra $85,000 stacks.{' '}
            {edit != null && edit <= item.max! + 100 * 85_000
              ? 'A PS5 has spent a BuckMe balance of $10.5M made this way.'
              : 'Past about $10.5M is untested: a $273M bank once made the game nearly freeze whenever it paid. If buying lags, set it lower.'}
          </span>
        )}
      </div>
    </div>
  );
}
