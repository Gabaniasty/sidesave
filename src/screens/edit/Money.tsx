import { X } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../../lib/cn';
import { money } from '../../lib/draft';
import { slotItems, type MoneyItem } from '../../lib/sg';
import { ExperimentalTag, Section, Unavailable, Why, type TabProps } from './common';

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

export function Money({ slot, draft, setDraft, safe }: TabProps) {
  const all = slotItems(slot).filter((x) => ['bank', 'savings', 'cash', 'stash', 'pending'].includes(x.kind));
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
  return (
    <Section title="Accounts" note="Type an amount, or use Max. Shorthand works: 250k, 1.5m.">
      {hidden.length > 0 && (
        <Why>
          {hidden.join(' and ')} {hidden.length === 1 ? 'is' : 'are'} hidden because {hidden.length === 1 ? 'it isn’t' : 'they aren’t'} tested on a PS5 yet. Turn on Experimental features at the top to change {hidden.length === 1 ? 'it' : 'them'}.
        </Why>
      )}
      <div className="flex flex-col">
        {items.map((x) => {
          const key = `${x.inv}:${x.idx}`;
          return (
            <Row
              key={key}
              item={x}
              stacksMax={!safe && x.kind === 'bank' && (x.maxStacks ?? 0) > (x.max ?? 0) ? x.maxStacks : undefined}
              stacksHidden={safe && x.kind === 'bank' && (x.maxStacks ?? 0) > (x.max ?? 0)}
              edit={draft.money[key]?.newValue}
              onEdit={(v) =>
                setDraft((d) => {
                  const m = { ...d.money };
                  if (v === undefined || v === x.value) delete m[key];
                  else m[key] = { inv: x.inv, idx: x.idx, value: x.value, newValue: v, label: NAME(x), ...(x.kind === 'bank' && x.max != null && v > x.max ? { stacks: true } : {}) };
                  return { ...d, money: m };
                })
              }
            />
          );
        })}
      </div>
    </Section>
  );
}

function Row({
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
  const [text, setText] = useState(edit != null ? edit.toLocaleString('en-US') : '');
  const max = stacksMax ?? item.max ?? Infinity;
  const inStacks = stacksMax != null && edit != null && item.max != null && edit > item.max;
  const typed = parse(text);
  const over = typed != null && typed > max;
  const set = (v: number | undefined) => {
    setText(v != null ? v.toLocaleString('en-US') : '');
    onEdit(v);
  };
  return (
    <div className="grid gap-x-8 gap-y-3 border-b border-line py-4 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col gap-1">
        <label htmlFor={`m-${item.inv}-${item.idx}`} className="flex items-center gap-2 text-[15px] font-medium">
          {NAME(item)}
          {item.experimental && <ExperimentalTag />}
        </label>
        <span className="tabular text-[13px] text-muted-foreground">
          Now {money(item.value)}
          {item.max != null && ` · max ${money(item.max)}`}
        </span>
        <span className="text-[13px] leading-relaxed text-muted-foreground">{NOTE(item)}</span>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
        <div className={cn('flex h-11 min-w-0 flex-1 items-center rounded-[10px] border bg-surface px-3 focus-within:border-select', over ? 'border-warn' : 'border-line')}>
          <span className="text-muted-foreground">$</span>
          <input
            id={`m-${item.inv}-${item.idx}`}
            inputMode="numeric"
            placeholder={item.value.toLocaleString('en-US')}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              { const v = parse(e.target.value); onEdit(v != null ? Math.min(v, max) : v); }
            }}
            onBlur={() => edit != null && setText(edit.toLocaleString('en-US'))}
            className="tabular h-full min-w-0 flex-1 bg-transparent pl-1.5 font-mono text-[15px] outline-none"
          />
          {edit != null && (
            <button type="button" aria-label="Clear" onClick={() => set(undefined)} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-subtle hover:text-ink">
              <X className="size-3.5" />
            </button>
          )}
        </div>
          {item.max != null && (
            <button
              type="button"
              onClick={() => set(item.max)}
              title={`Set to the most it can hold: ${money(item.max)}`}
              className="h-11 shrink-0 rounded-[10px] border border-line px-3 text-[12.5px] whitespace-nowrap text-muted-foreground transition-colors hover:border-line-strong hover:text-ink"
            >
              Max
            </button>
          )}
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
        {stacksMax != null && (
        <span className="flex flex-wrap gap-2">
          {stacksMax != null && (
            <button
              type="button"
              onClick={() => set(stacksMax)}
              className="h-8 rounded-lg border border-warn/40 px-3 text-[12px] text-warn transition-colors hover:bg-warn-soft"
            >
              With stacks · {money(stacksMax)}
            </button>
          )}
        </span>
        )}
      </div>
    </div>
  );
}
