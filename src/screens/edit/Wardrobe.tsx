import { Check, Plus, Shirt } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, Tag } from '../../components/ui';
import { cn } from '../../lib/cn';
import type { Who } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { q } from '../../lib/sg';
import { Chips, Loading, SearchBox, Section, Unavailable, WhoSwitch, type TabProps } from './common';

type CatItem = { id: string; k: string; c?: string; cat?: string; tg?: string[]; n?: string; t?: string };
type Catalog = { items: CatItem[]; itemMax: number };
type Outfit = { id: string; name: string | null; number: number; state: 'add' | 'has' | 'slot_in_use' | null };
type ItemsData = {
  characters: { key: Who; name: string; problem: string | null; items: number; have: string[] }[];
  outfits: { characters: { key: Who; name: string; problem: string | null; outfits: Outfit[] }[] } | null;
  errors?: Record<string, string>;
};

const LOOKS = new Set(['clothing', 'piercing', 'nail_polish', 'makeup', 'toenail_polish', 'grillz', 'hair', 'tattoo', 'phone_case', 'phone_tint', 'phone_wallpaper', 'phone_ringtone']);

const KIND_NAME: Record<string, string> = {
  clothing: 'Clothing', piercing: 'Piercing', nail_polish: 'Nail polish', makeup: 'Makeup', toenail_polish: 'Toenail polish',
  grillz: 'Grillz', hair: 'Hairstyle', tattoo: 'Tattoo', phone_case: 'Phone case', phone_tint: 'Phone tint',
  phone_wallpaper: 'Phone wallpaper', phone_ringtone: 'Ringtone',
};

/**
 * The game's own text when it has one; else a readable form of the item's internal name
 * ("garment_s01_tshirtcrewneck_fr1_004_027" → "Tshirtcrewneck 004 027"); else its kind and id.
 * (1,872 of the catalogue's 4,873 items have no name at all, which used to crash this tab.)
 */
const nice = (i: CatItem) => {
  if (i.t) return i.t;
  if (i.n)
    return i.n
      .replace(/^(garment|clothing|item)_/, '')
      .replace(/_s\d+_|_fr\d+_/g, ' ')
      .replace(/_/g, ' ')
      .replace(/^\w/, (c) => c.toUpperCase());
  return `${KIND_NAME[i.k] ?? 'Item'} ${i.id}`;
};

const catName = (c: string) => (c ? c.charAt(0).toUpperCase() + c.slice(1).replace(/_/g, ' ') : 'Other');

export function Wardrobe({ slot, draft, setDraft, safe }: TabProps) {
  const cat = useLoad<Catalog>('/api/items/catalog');
  const mine = useLoad<ItemsData>('/api/items' + q(slot.file));
  const [who, setWho] = useState<Who>('lucia');
  const [group, setGroup] = useState('All');
  const [find, setFind] = useState('');

  const ch = mine.data?.characters.find((c) => c.key === who);
  const letter = who === 'lucia' ? 'L' : 'J';

  const offered = useMemo(() => {
    if (!cat.data || !ch) return [];
    const have = new Set(ch.have ?? []);
    return cat.data.items.filter((i) => {
      const tg = i.tg ?? [];
      return LOOKS.has(i.k) && (i.c ?? 'LJ').includes(letter) && !have.has(i.id) && (!safe || (!tg.includes('edited') && !tg.includes('story')));
    });
  }, [cat.data, ch, letter, safe]);

  if (cat.loading || mine.loading) return <Loading />;
  if (cat.error || mine.error || !cat.data || !mine.data) return <Unavailable why={cat.error || mine.error} />;

  const groups = ['All', ...Array.from(new Set(offered.map((i) => i.cat ?? 'other'))).sort()];
  const list = offered.filter((i) => (group === 'All' || (i.cat ?? 'other') === group) && (!find || nice(i).toLowerCase().includes(find.toLowerCase())));
  const key = (id: string) => `${who}:${id}`;
  const picked = Object.values(draft.items).filter((i) => i.owner === who).length;
  const room = cat.data.itemMax - (ch?.items ?? 0) - picked;

  const toggle = (i: CatItem) =>
    setDraft((d) => {
      const items = { ...d.items };
      if (items[key(i.id)]) delete items[key(i.id)];
      else items[key(i.id)] = { owner: who, item: i.id, label: nice(i) };
      return { ...d, items };
    });
  const addAll = () =>
    setDraft((d) => {
      const items = { ...d.items };
      for (const i of list.slice(0, Math.max(0, room))) items[key(i.id)] = { owner: who, item: i.id, label: nice(i) };
      return { ...d, items };
    });

  const oc = mine.data.outfits?.characters.find((c) => c.key === who);
  const pickedOutfits = new Set(draft.outfits[who]?.ids ?? []);
  const toggleOutfit = (o: Outfit) =>
    setDraft((d) => {
      const cur = d.outfits[who] ?? { ids: [], labels: [] };
      const has = cur.ids.includes(o.id);
      const ids = has ? cur.ids.filter((x) => x !== o.id) : [...cur.ids, o.id];
      const labels = ids.map((id) => oc?.outfits.find((x) => x.id === id)?.name ?? 'Outfit');
      return { ...d, outfits: { ...d.outfits, [who]: { ids, labels } } };
    });

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <WhoSwitch who={who} onWho={(w) => { setWho(w); setGroup('All'); }} />
        <span className="tabular text-[13px] text-muted-foreground">
          Inventory {(ch?.items ?? 0) + picked} of {cat.data.itemMax}
        </span>
      </div>

      {ch?.problem ? (
        <Unavailable why="This character's inventory isn't laid out the way the editor expects, so it's left alone." />
      ) : (
        <>
          <Section
            title="Saved outfits"
            note="Complete outfits dropped straight into the empty outfit slots, ready to wear from the wardrobe. Tested on a PS5."
          >
            {!oc || oc.problem ? (
              <Unavailable why={mine.data.errors?.outfits ? 'Saved outfits can’t be read in this save.' : null} />
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {oc.outfits.map((o) => {
                  const on = pickedOutfits.has(o.id);
                  const can = o.state === 'add';
                  return (
                    <li key={o.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        disabled={!can}
                        onClick={() => toggleOutfit(o)}
                        className={cn(
                          'flex h-16 w-full items-center gap-3 rounded-xl border px-4 text-left transition-colors disabled:cursor-not-allowed',
                          on ? 'border-select bg-select-soft' : 'border-line bg-surface hover:border-line-strong',
                          !can && 'opacity-55',
                        )}
                      >
                        <Shirt className={cn('size-5 shrink-0', on ? 'text-select' : 'text-muted-foreground')} strokeWidth={1.75} />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-[14px] font-medium">{o.name ?? `Outfit ${o.number}`}</span>
                          <span className="text-[12px] text-muted-foreground">{o.state === 'has' ? 'Already yours' : o.state === 'slot_in_use' ? 'Slot in use' : on ? 'Added' : 'Add'}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <Section
            title="Clothes and looks"
            note={
              safe
                ? `${offered.length} items this character doesn't have. Items only seen in edited saves, and story items, are hidden in safe mode.`
                : `${offered.length} items this character doesn't have, including ones the game may drop.`
            }
            action={<SearchBox value={find} onChange={setFind} placeholder="Search clothes" />}
          >
            <Chips label="Category" value={group} onChange={setGroup} options={groups.map((g) => ({ value: g, label: g === 'All' ? 'All' : catName(g) }))} />
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" size="sm" onClick={addAll} disabled={!list.length || room <= 0}>
                <Plus className="size-3.5" />
                Add all {list.length} {group === 'All' ? '' : catName(group).toLowerCase()}
              </Button>
              {room < list.length && <span className="text-[13px] text-warn">Room for {Math.max(0, room)} more in this inventory.</span>}
            </div>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {list.slice(0, 300).map((i) => {
                const on = !!draft.items[key(i.id)];
                return (
                  <li key={i.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(i)}
                      disabled={!on && room <= 0}
                      className={cn(
                        'flex h-14 w-full items-center gap-3 rounded-xl border px-4 text-left transition-colors disabled:opacity-50',
                        on ? 'border-select bg-select-soft' : 'border-line bg-surface hover:border-line-strong',
                      )}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[14px]">{nice(i)}</span>
                        <span className="flex items-center gap-2 text-[12px] text-muted-foreground">
                          {catName(i.cat ?? '')}
                          {i.tg?.includes('edition') && <Tag>Edition</Tag>}
                          {i.tg?.includes('edited') && <Tag tone="warn">May drop</Tag>}
                        </span>
                      </span>
                      {on ? <Check className="size-4 text-select" strokeWidth={2.5} /> : <Plus className="size-4 text-muted-foreground" />}
                    </button>
                  </li>
                );
              })}
            </ul>
            {list.length > 300 && <p className="text-[13px] text-muted-foreground">Showing 300 of {list.length}. Search or pick a category to narrow it, or use Add all.</p>}
          </Section>
        </>
      )}
    </div>
  );
}
