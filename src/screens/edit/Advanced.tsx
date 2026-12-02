import { ChevronRight, Database, FolderOpen, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Spinner, Tag } from '../../components/ui';
import { cn } from '../../lib/cn';
import { rawKey, withRaw } from '../../lib/draft';
import { sdNode, sdSections, type SdItem, type SdNode, type SdSection } from '../../lib/savedata';
import { errorText } from '../../lib/sg';
import { Explain, Loading, SearchBox, Section, Unavailable, Why, type TabProps } from './common';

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
    return (
      <Section
        title="Everything in the save"
        note={`${sections.length} parts of the save, as the game stores them. Open one to see and change its values. ${
          safe
            ? `${sections.filter((s) => s.risky).length} risky parts are hidden while “Only PS5-tested edits” is on; turn it off at the top to see them.`
            : 'Risky parts are shown: change them only if you know what they do.'
        }`}
        action={<SearchBox value={find} onChange={setFind} placeholder="Search parts" />}
      >
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((s) => (
            <li key={s.hash}>
              <Explain why={s.readOnly ? `You can look inside, but nothing here can be changed: ${s.readOnly.replace(/\.$/, '')}. ${ELSEWHERE}` : undefined}>
              <button
                type="button"
                onClick={() => {
                  setSec(s);
                  setPath([]);
                  setNode(null);
                }}
                className="flex w-full items-center gap-3 rounded-xl border border-line bg-white/[0.03] px-4 py-3 text-left transition-colors hover:border-line-strong"
              >
                <Database className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[14px] font-medium">{s.name ?? `Unnamed part ${s.hash}`}</span>
                  <span className="truncate text-[12px] text-muted-foreground">{s.readOnly ? `Read-only: ${s.readOnly}` : `${(s.bytes / 1024).toFixed(1)} KB`}</span>
                </span>
                {s.risky && <Tag tone="warn">Risky</Tag>}
                {s.readOnly && <Lock className="size-3.5 text-muted-foreground" />}
              </button>
              </Explain>
            </li>
          ))}
        </ul>
      </Section>
    );
  }

  const crumbs = [sec.name ?? sec.hash, ...path.map(shortKey)];
  const items = (node?.items ?? []).filter((i) => !find || `${i.label} ${i.key} ${means(i.means) ?? ''}`.toLowerCase().includes(find.toLowerCase()));

  return (
    <Section
      title={sec.name ?? `Part ${sec.hash}`}
      note={
        sec.readOnly
          ? `Read-only: ${sec.readOnly.replace(/\.$/, '')}. You can look, but not change anything here. ${ELSEWHERE}`
          : 'Change a number or a switch; it shows up under Changes. The engine checks each value before writing. Values with a lock are kept as they are; hover one to see why.'
      }
      action={<SearchBox value={find} onChange={setFind} placeholder="Filter values" />}
    >
      <nav className="flex flex-wrap items-center gap-1 text-[13px]" aria-label="Where you are in the save">
        <button type="button" onClick={() => setSec(null)} className="rounded-md px-2 py-1 text-primary hover:bg-white/[0.06]">
          All parts
        </button>
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1">
            <ChevronRight className="size-3.5 text-muted-foreground" />
            <button
              type="button"
              onClick={() => setPath(path.slice(0, i))}
              disabled={i === crumbs.length - 1}
              className="rounded-md px-2 py-1 hover:bg-white/[0.06] disabled:text-foreground"
            >
              {String(c)}
            </button>
          </span>
        ))}
        {busy && <Spinner className="ml-2 size-4 text-muted-foreground" />}
      </nav>
      <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-white/[0.02]">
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
        {items.length === 0 && <li className="px-4 py-6 text-[14px] text-muted-foreground">Nothing here.</li>}
      </ul>
      {node && node.total > node.items.length && (
        <Why>
          Showing the first {node.items.length} of {node.total}: the engine sends a page at a time. Use Filter values above to find one.
        </Why>
      )}
    </Section>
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

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13.5px]">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{name}</span>
        {m && <span className="truncate text-[12px] text-muted-foreground">{m}</span>}
      </span>
      {container ? (
        <button type="button" onClick={onOpen} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-muted-foreground hover:bg-white/[0.07] hover:text-foreground">
          <FolderOpen className="size-4" />
          {item.count} {item.kind === 'array' ? 'entries' : 'values'}
          <ChevronRight className="size-3.5" />
        </button>
      ) : item.kind === 'bool' && editable ? (
        <button
          type="button"
          role="switch"
          aria-checked={(draftValue ?? item.raw === 'true') === true}
          onClick={() => onSet(!((draftValue ?? item.raw === 'true') === true))}
          className={cn(
            'relative h-6 w-10 rounded-full transition-colors',
            (draftValue ?? item.raw === 'true') === true ? 'bg-primary' : 'bg-line-strong',
          )}
        >
          <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-white transition-transform', (draftValue ?? item.raw === 'true') === true && 'translate-x-4')} />
        </button>
      ) : editable ? (
        <span className="flex items-center gap-2">
          <input
            inputMode="decimal"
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
              'tabular h-9 w-40 rounded-lg border bg-white/[0.03] px-2.5 text-right font-mono text-[13.5px] outline-none focus:border-ring',
              draftValue != null ? 'border-primary/60' : 'border-line',
            )}
          />
          {item.min != null && item.max != null && (
            <span className="tabular text-[11.5px] text-muted-foreground">
              {item.min}–{item.max}
            </span>
          )}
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
    </li>
  );
}
