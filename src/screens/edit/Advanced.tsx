import { ChevronRight, Database, FolderOpen, Lock, TriangleAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { Fragment, useEffect, useState } from 'react';
import { Chip } from '../../kit/Page';
import { Ring } from '../../kit/Loader';
import { rise } from '../../kit/motion';
import { cn } from '../../lib/cn';
import { rawKey, withRaw, type Draft } from '../../lib/draft';
import { sdNode, sdSections, type SdItem, type SdNode, type SdSection } from '../../lib/savedata';
import { errorText } from '../../lib/sg';
import { ExperimentalTag, Explain, Group, List, ListRow, Loading, MoreOptions, NowAfter, SearchBox, Unavailable, Why, type TabProps } from './common';

/** What to do about a part or value the engine keeps read-only. */
const ELSEWHERE = 'The other tabs (Money, Garage, Wardrobe, Weapons, Character) change what can be changed safely.';
const lockWhy = (reason: string) => `Can’t be changed here: ${reason.replace(/\.$/, '')}. ${ELSEWHERE}`;

const means = (m: SdItem['means']) => (!m ? null : typeof m === 'string' ? m : m.text);
const shortKey = (k: string | number) => (typeof k === 'number' ? `#${k}` : k.replace(/^\$/, ''));

/**
 * Every value in the save, through the engine's Save data browser. Numbers and switches can be changed; the engine
 * checks each against its rules (read-only fields, allowed ranges) and refuses anything else. Parts that other tabs
 * keep in step (money, garage, wardrobe…) are read-only here. Risky parts show only with safe mode off.
 */
export function Advanced({ slot, draft, setDraft, safe }: TabProps) {
  const [sections, setSections] = useState<SdSection[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sec, setSec] = useState<SdSection | null>(null);
  const [path, setPath] = useState<(string | number)[]>([]);
  const [node, setNode] = useState<SdNode | null>(null);
  const [busy, setBusy] = useState(false);
  const [find, setFind] = useState('');

  useEffect(() => {
    sdSections(slot.file)
      .then(setSections)
      .catch((e) => setErr(errorText(e?.code, e?.detail)));
  }, [slot.file]);

  useEffect(() => {
    if (!sec) return;
    setBusy(true);
    sdNode(slot.file, sec.hash, path)
      .then(setNode)
      .catch((e) => setErr(errorText(e?.code, e?.detail)))
      .finally(() => setBusy(false));
  }, [slot.file, sec, path]);

  if (err) return <Unavailable why={err} />;
  if (!sections) return <Loading />;

  if (!sec) {
    const list = sections
      .filter((s) => !safe || !s.risky)
      .filter((s) => !find || (s.name ?? s.hash).toLowerCase().includes(find.toLowerCase()))
      .sort((a, b) => (a.name ?? '~' + a.hash).localeCompare(b.name ?? '~' + b.hash));
    // Up front: the parts that can be changed and aren't risky. Read-only and risky parts wait under More options.
    const main = list.filter((s) => !s.readOnly && !s.risky);
    const risky = list.filter((s) => !s.readOnly && s.risky);
    const readOnly = list.filter((s) => s.readOnly);
    const hidden = new Set([...risky, ...readOnly].map((s) => s.hash));
    const hiddenPicks = Object.values(draft.raw ?? {}).filter((r) => hidden.has(r.section)).length;
    const open = (s: SdSection) => {
      setSec(s);
      setPath([]);
      setNode(null);
    };
    return (
      <div className="flex flex-col gap-8">
        <motion.div variants={rise}>
          <Group
            title="Parts you can change"
            count={main.length}
            note={`${sections.length} parts of the save, as the game stores them. Open one to see and change its values. ${
              safe
                ? `${sections.filter((s) => s.risky).length} risky parts are hidden. Turn on Experimental features at the top to see them.`
                : 'Risky parts are under More options: change them only if you know what they do.'
            }`}
            action={<SearchBox value={find} onChange={setFind} placeholder="Search parts" />}
          >
            {main.length > 0 ? (
              <PartList parts={main} draft={draft} onOpen={open} />
            ) : (
              <p className="text-[13.5px] text-muted-foreground">{find ? 'No part here matches that search.' : 'Nothing here.'}</p>
            )}
          </Group>
        </motion.div>
        {(risky.length > 0 || readOnly.length > 0) && (
          <motion.div variants={rise}>
            <MoreOptions id="advanced" count={(risky.length ? 1 : 0) + (readOnly.length ? 1 : 0)} picked={hiddenPicks}>
              <div className="flex flex-col gap-8">
                {risky.length > 0 && (
                  <Group
                    title={
                      <>
                        <TriangleAlert className="size-4 text-warn" strokeWidth={1.75} aria-hidden="true" />
                        Risky parts
                      </>
                    }
                    count={risky.length}
                    note="Parts that can break a save if a value is wrong. Change them only if you know what they do."
                    action={<ExperimentalTag label="Risky" />}
                  >
                    <PartList parts={risky} draft={draft} onOpen={open} />
                  </Group>
                )}
                {readOnly.length > 0 && (
                  <Group
                    title={
                      <>
                        <Lock className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                        Read-only parts
                      </>
                    }
                    count={readOnly.length}
                    note={`You can look inside these, but nothing in them can be changed here. ${ELSEWHERE}`}
                  >
                    <PartList parts={readOnly} draft={draft} onOpen={open} />
                  </Group>
                )}
              </div>
            </MoreOptions>
          </motion.div>
        )}
      </div>
    );
  }

  const crumbs = [sec.name ?? sec.hash, ...path.map(shortKey)];
  const items = (node?.items ?? []).filter((i) => !find || `${i.label} ${i.key} ${means(i.means) ?? ''}`.toLowerCase().includes(find.toLowerCase()));

  return (
    <motion.div variants={rise}>
      <Group
        title={sec.name ?? `Part ${sec.hash}`}
        note={
          sec.readOnly
            ? `Read-only: ${sec.readOnly.replace(/\.$/, '')}. You can look, but not change anything here. ${ELSEWHERE}`
            : 'Change a number or a switch; it shows up under Your changes. The engine checks each value before writing. Values with a lock are kept as they are; hover one to see why.'
        }
        action={<SearchBox value={find} onChange={setFind} placeholder="Filter values" />}
      >
        <nav className="flex flex-wrap items-center gap-1 text-[13.5px]" aria-label="Where you are in the save">
          <button type="button" onClick={() => setSec(null)} className="rounded-full px-2.5 py-1 font-medium text-select hover:bg-select-soft">
            All parts
          </button>
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1">
              <ChevronRight className="size-3.5 text-faint" />
              <button
                type="button"
                onClick={() => setPath(path.slice(0, i))}
                disabled={i === crumbs.length - 1}
                className="rounded-full px-2.5 py-1 text-muted-foreground hover:bg-tint/[0.06] hover:text-foreground disabled:font-medium disabled:text-foreground"
              >
                {String(c)}
              </button>
            </span>
          ))}
          {busy && <Ring className="ml-2 size-4" />}
        </nav>
        <List>
          {items.map((i) => (
            <Row
              key={String(i.key)}
              item={i}
              locked={!!sec.readOnly}
              draftValue={draft.raw?.[rawKey(sec.hash, [...path, i.key])]?.newValue}
              onOpen={() => setPath([...path, i.key])}
              onSet={(v) =>
                setDraft((d) =>
                  withRaw(d, [
                    {
                      section: sec.hash,
                      path: [...path, i.key],
                      value: i.raw ?? '',
                      newValue: v,
                      label: `${sec.name ?? sec.hash} › ${String(i.label)}`,
                      group: 'Advanced',
                    },
                  ]),
                )
              }
            />
          ))}
          {items.length === 0 && <div className="px-5 py-6 text-[14px] text-muted-foreground">{busy ? 'Reading…' : 'Nothing here.'}</div>}
        </List>
        {node && node.total > node.items.length && (
          <Why>
            Showing the first {node.items.length} of {node.total}: the engine sends a page at a time. Use Filter values above to find one.
          </Why>
        )}
      </Group>
    </motion.div>
  );
}

/** The save's parts as one list: open one to see its values. */
function PartList({ parts, draft, onOpen }: { parts: SdSection[]; draft: Draft; onOpen: (s: SdSection) => void }) {
  const picks = (s: SdSection) => Object.values(draft.raw ?? {}).filter((r) => r.section === s.hash).length;
  return (
    <List>
      {parts.map((s) => {
        const n = picks(s);
        const row = (
          <ListRow
            icon={s.readOnly ? Lock : Database}
            title={s.name ?? `Unnamed part ${s.hash}`}
            note={s.readOnly ? `Read-only: ${s.readOnly}` : `${(s.bytes / 1024).toFixed(1)} KB`}
            tag={s.risky ? <ExperimentalTag label="Risky" /> : undefined}
            picked={n > 0}
            onClick={() => onOpen(s)}
            right={
              <>
                {n > 0 && <Chip tone="select">{n} picked</Chip>}
                <ChevronRight className="size-4 text-faint" />
              </>
            }
          />
        );
        return s.readOnly ? (
          <Explain key={s.hash} className="rounded-none border-b border-line last:border-b-0" why={`You can look inside, but nothing here can be changed: ${s.readOnly.replace(/\.$/, '')}. ${ELSEWHERE}`}>
            {row}
          </Explain>
        ) : (
          <Fragment key={s.hash}>{row}</Fragment>
        );
      })}
    </List>
  );
}

function Row({
  item,
  locked,
  draftValue,
  onOpen,
  onSet,
}: {
  item: SdItem;
  locked: boolean;
  draftValue?: number | boolean;
  onOpen: () => void;
  onSet: (v: number | boolean) => void;
}) {
  const container = item.kind === 'object' || item.kind === 'array';
  const editable = !locked && !item.readOnly && (item.kind === 'int' || item.kind === 'float' || item.kind === 'bool');
  const [text, setText] = useState(draftValue != null ? String(draftValue) : '');
  const name = String(item.label) === String(item.key) ? shortKey(item.key) : String(item.label);
  const m = means(item.means);
  // a change taken back in Your changes empties the field again
  useEffect(() => {
    if (draftValue == null) setText('');
  }, [draftValue]);

  const boolOn = (draftValue ?? item.raw === 'true') === true;
  const changed = draftValue != null;

  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3.5 transition-colors duration-300 last:border-b-0', changed && 'bg-select-soft/50')}>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[14.5px] font-medium">{name}</span>
        {m && <span className="truncate text-[13px] text-muted-foreground">{m}</span>}
        {changed && <NowAfter now={item.raw ?? '—'} after={typeof draftValue === 'boolean' ? (draftValue ? 'On' : 'Off') : String(draftValue)} className="text-[13px]" />}
      </span>
      {container ? (
        <button type="button" onClick={onOpen} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13.5px] text-muted-foreground transition-colors hover:bg-tint/[0.05] hover:text-foreground">
          <FolderOpen className="size-4" strokeWidth={1.75} />
          {item.count} {item.kind === 'array' ? 'entries' : 'values'}
          <ChevronRight className="size-3.5" />
        </button>
      ) : item.kind === 'bool' && editable ? (
        <button
          type="button"
          role="switch"
          aria-checked={boolOn}
          aria-label={name}
          onClick={() => onSet(!boolOn)}
          className={cn('relative h-6 w-10 rounded-full transition-colors', boolOn ? 'bg-primary' : 'bg-line-strong')}
        >
          <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(16_24_40/0.2)] transition-transform duration-200', boolOn && 'translate-x-4')} />
        </button>
      ) : editable ? (
        <span className="flex items-center gap-2.5">
          {item.min != null && item.max != null && (
            <span className="tabular text-[12.5px] text-muted-foreground">
              {item.min} to {item.max}
            </span>
          )}
          <input
            inputMode="decimal"
            aria-label={name}
            value={text}
            placeholder={item.raw}
            onChange={(e) => setText(e.target.value.replace(/[^0-9.\-]/g, ''))}
            onBlur={() => {
              if (text.trim() === '') return;
              let v = Number(text);
              if (!Number.isFinite(v)) return;
              if (item.kind === 'int') v = Math.round(v);
              if (item.min != null) v = Math.max(item.min, v);
              if (item.max != null) v = Math.min(item.max, v);
              setText(String(v));
              onSet(v);
            }}
            className={cn(
              'tabular h-9 w-40 rounded-full border bg-panel px-3.5 text-right text-[14px] outline-none transition-[border-color,box-shadow] focus:border-primary/60 focus:ring-4 focus:ring-select-soft',
              changed ? 'border-primary/60' : 'border-line-strong',
            )}
          />
        </span>
      ) : (
        <Explain
          why={
            item.readOnly
              ? lockWhy(item.readOnly)
              : locked
                ? undefined
                : item.kind === 'text'
                  ? 'Text values can’t be edited here, only numbers and switches.'
                  : undefined
          }
          className="max-w-[50%]"
        >
          <span className="flex items-center gap-2 truncate font-mono text-[13px] text-muted-foreground">
            {item.readOnly && <Lock className="size-3.5 shrink-0" />}
            <span className="truncate">{item.raw ?? item.kind}</span>
          </span>
        </Explain>
      )}
    </div>
  );
}
