import { Check, Eraser, Plus, Replace, Shirt, Undo2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Thumb } from '../../components/Thumb';
import { Button, Tag } from '../../components/ui';
import { cn } from '../../lib/cn';
import type { Who } from '../../lib/draft';
import { whoName } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { q } from '../../lib/sg';
import { outfitArtFor, useOutfitArt, useThumbs, type OutfitArt, type Thumbs } from '../../lib/thumbs';
import { Chips, Explain, Loading, SearchBox, Section, Unavailable, Why, WhoSwitch, type TabProps } from './common';

type CatItem = { id: string; k: string; c?: string; cat?: string; s?: string; tg?: string[]; n?: string; t?: string };
type Catalog = { items: CatItem[]; itemMax: number; types?: Record<string, string> };
type Garment = { id: string; catalog?: boolean; owned?: boolean | null; n?: string | null };
type Outfit = {
  id: string;
  name: string | null;
  number: number;
  slot?: string;
  src?: string;
  state: 'add' | 'has' | 'slot_in_use' | null;
  garments?: Garment[];
};
type OutfitChar = {
  key: Who;
  name: string;
  problem: string | null;
  itemsProblem?: string | null;
  free?: number | null;
  outfits: Outfit[];
  outfitSlots?: { slot: string; empty: boolean; has: string | null }[] | null;
};
/** Shop cosmetics (hair/make-up/nail/grillz/tattoo) the engine can take out of one character to unstick the shops. */
type Removable = { items: string[]; count: number; byKind: Record<string, number>; unlisted: number };
type ItemsData = {
  characters: { key: Who; name: string; problem: string | null; items: number; have: string[] }[];
  outfits: { characters: OutfitChar[] } | null;
  /** Per character: what remove() can take out, or {problem} when the inventory can't be read. */
  removable?: Partial<Record<Who, Removable | { problem: string }>>;
  errors?: Record<string, string>;
};

const LOOKS = new Set(['clothing', 'piercing', 'nail_polish', 'makeup', 'toenail_polish', 'grillz', 'hair', 'tattoo', 'phone_case', 'phone_tint', 'phone_wallpaper', 'phone_ringtone']);

const KIND_NAME: Record<string, string> = {
  clothing: 'Clothing', piercing: 'Piercing', nail_polish: 'Nail polish', makeup: 'Makeup', toenail_polish: 'Toenail polish',
  grillz: 'Grillz', hair: 'Hairstyle', tattoo: 'Tattoo', phone_case: 'Phone case', phone_tint: 'Phone tint',
  phone_wallpaper: 'Phone wallpaper', phone_ringtone: 'Ringtone',
};

/** The catalogue's categories (`cat`), in the order the game's wardrobe goes, with readable names. */
const CATS: [string, string][] = [
  ['tops', 'Tops'], ['bottoms', 'Bottoms'], ['shoes', 'Shoes'], ['hats', 'Hats and masks'], ['glasses', 'Glasses'],
  ['jewellery', 'Jewellery and watches'], ['underwear', 'Underwear and swimwear'], ['bags', 'Bags and gloves'], ['other', 'Other clothing'],
  ['cosmetics', 'Makeup, nails and grillz'], ['piercings', 'Piercings'], ['hair', 'Hair'], ['tattoos', 'Tattoos'], ['phone', 'Phone cases and mods'],
];
const CAT_NAME = new Map(CATS);
const CAT_ORDER = new Map(CATS.map(([c], i) => [c, i]));
const catName = (c?: string) => (c && CAT_NAME.get(c)) || (c ? c.charAt(0).toUpperCase() + c.slice(1).replace(/_/g, ' ') : 'Other');

/** garment_s01_tshirtcrewneck_fr1_004_027: its type, then the style and colour numbers. */
const GARMENT = /^garment_s\d+_([a-z]+)_(?:fr|mr)\d+_(\d{3})_(\d{3})$/;
const PHONE = /^phone_mod_(ringtone|tint|wallpaper|case)_(.+)$/;
const PHONE_NAME: Record<string, string> = { ringtone: 'Ringtone', tint: 'Phone tint', wallpaper: 'Wallpaper', case: 'Phone case' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** name: the title; sub: the small print under it; label: the whole name in one line (for Changes and search). */
type Named = { name: string; sub: string; label: string; anon: boolean; sort: string };

/**
 * A readable name for a catalogue item, the way Save Garage's own page names them: the game's text when the catalogue
 * has it; else the garment's type in words with its style and colour numbers; else a cleaned-up internal name; else its
 * kind and category, with the id as the small print. Never throws: 1,872 of the catalogue's 4,873 items have no name.
 */
function nameItem(i: CatItem, types: Record<string, string>): Named {
  const n = typeof i.n === 'string' ? i.n : '';
  const g = GARMENT.exec(n);
  const style = g ? `style ${Number(g[2])}, colour ${Number(g[3])}` : '';
  if (i.t) return { name: i.t, sub: style ? cap(style) : '', label: i.t, anon: false, sort: `0${i.t}` };
  if (g) {
    const type = types[g[1]] ?? cap(g[1]);
    return { name: type, sub: cap(style), label: `${type} · ${style}`, anon: false, sort: `1${type}${g[2]}${g[3]}` };
  }
  const p = PHONE.exec(n);
  if (p) {
    const rest = /^([fm]_)?default$/.test(p[2]) ? 'standard' : /^\d+$/.test(p[2]) ? String(Number(p[2])) : p[2].replace(/_/g, ' ');
    const name = `${PHONE_NAME[p[1]]} ${rest}`;
    return { name, sub: '', label: name, anon: false, sort: `1${name}` };
  }
  if (/^[a-z]+(_[a-z0-9]+)+$/.test(n)) {
    const name = cap(n.replace(/^(garment|clothing|item|appearance)_(s\d+_)?/, '').replace(/_/g, ' '));
    return { name, sub: '', label: name, anon: false, sort: `2${name}` };
  }
  const kind = KIND_NAME[i.k] ?? 'Item';
  const cat = catName(i.cat);
  const name = cat.toLowerCase().includes(kind.toLowerCase().split(' ')[0]) ? kind : `${kind} · ${cat}`;
  return { name, sub: `ID ${i.id.toUpperCase()}`, label: `${name} (${i.id.toUpperCase()})`, anon: true, sort: `3${name}${i.id}` };
}

const TAG_WHY = {
  edited: 'Only seen in saves changed by other editors, never in one the game wrote itself. The game may remove it when the save loads.',
  edition: 'Comes with an edition or bonus pack.',
  story: 'A story item. Adding it before its mission may clash with that mission.',
};

/** Items shown per category when "All" is chosen, before "See all". */
const PER_GROUP = 9;
const PAGE = 150;

export function Wardrobe({ slot, draft, setDraft, safe }: TabProps) {
  const cat = useLoad<Catalog>('/api/items/catalog');
  const mine = useLoad<ItemsData>('/api/items' + q(slot.file));
  const [who, setWho] = useState<Who>('lucia');
  const [group, setGroup] = useState('All');
  const [find, setFind] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const thumbs = useThumbs();
  const art = useOutfitArt();

  const ch = mine.data?.characters.find((c) => c.key === who);
  const letter = who === 'lucia' ? 'L' : 'J';

  // Every item's readable name, worked out once per catalogue.
  const names = useMemo(() => {
    const m = new Map<string, Named>();
    const types = cat.data?.types ?? {};
    for (const i of cat.data?.items ?? []) m.set(i.id, nameItem(i, types));
    return m;
  }, [cat.data]);
  const nameOf = (i: CatItem) => names.get(i.id) ?? nameItem(i, {});

  const { offered, hidden } = useMemo(() => {
    if (!cat.data || !ch) return { offered: [] as CatItem[], hidden: 0 };
    const have = new Set(ch.have ?? []);
    let hidden = 0;
    const offered = cat.data.items.filter((i) => {
      if (!LOOKS.has(i.k) || !(i.c ?? 'LJ').includes(letter) || have.has(i.id)) return false;
      const tg = i.tg ?? [];
      if (safe && (tg.includes('edited') || tg.includes('story'))) {
        hidden++;
        return false;
      }
      return true;
    });
    offered.sort((a, b) => {
      const ca = CAT_ORDER.get(a.cat ?? '') ?? 99;
      const cb = CAT_ORDER.get(b.cat ?? '') ?? 99;
      return ca - cb || (names.get(a.id)?.sort ?? '').localeCompare(names.get(b.id)?.sort ?? '');
    });
    return { offered, hidden };
  }, [cat.data, ch, letter, safe, names]);

  if (cat.loading || mine.loading) return <Loading />;
  if (cat.error || mine.error || !cat.data || !mine.data) return <Unavailable why={cat.error || mine.error} />;

  const counts = new Map<string, number>();
  for (const i of offered) counts.set(i.cat ?? 'other', (counts.get(i.cat ?? 'other') ?? 0) + 1);
  const groups = [...counts.keys()];
  const needle = find.trim().toLowerCase();
  const matches = (i: CatItem) => {
    if (!needle) return true;
    const n = nameOf(i);
    return `${n.label} ${n.sub} ${i.n ?? ''} ${i.id} ${catName(i.cat)}`.toLowerCase().includes(needle);
  };
  const list = offered.filter((i) => (group === 'All' || (i.cat ?? 'other') === group) && matches(i));
  const key = (id: string) => `${who}:${id}`;
  const picked = Object.values(draft.items).filter((i) => i.owner === who && !i.gun).length;
  const room = cat.data.itemMax - (ch?.items ?? 0) - Object.values(draft.items).filter((i) => i.owner === who).length;
  const fullWhy = `${whoName(who)}’s inventory is full: the game allows ${cat.data.itemMax.toLocaleString('en-US')} items. Untick something you picked to make room.`;

  const toggle = (i: CatItem) =>
    setDraft((d) => {
      const items = { ...d.items };
      if (items[key(i.id)]) delete items[key(i.id)];
      else items[key(i.id)] = { owner: who, item: i.id, label: nameOf(i).label };
      return { ...d, items };
    });
  const addAll = () =>
    setDraft((d) => {
      const items = { ...d.items };
      for (const i of list.filter((x) => !items[key(x.id)]).slice(0, Math.max(0, room))) items[key(i.id)] = { owner: who, item: i.id, label: nameOf(i).label };
      return { ...d, items };
    });

  const pick = (g: string) => {
    setGroup(g);
    setLimit(PAGE);
  };

  const card = (i: CatItem) => {
    const on = !!draft.items[key(i.id)];
    const n = nameOf(i);
    const tg = i.tg ?? [];
    const flag = tg.includes('edited') ? TAG_WHY.edited : tg.includes('story') ? TAG_WHY.story : null;
    // Clothing has Save Garage's catalogue pictures; the other looks (make-up, tattoos, phone mods) don't.
    const pic = !!thumbs && i.k === 'clothing';
    return (
      <li key={i.id} className="flex">
        <Explain why={!on && room <= 0 ? fullWhy : undefined} className="w-full">
          <button
            type="button"
            aria-pressed={on}
            onClick={() => toggle(i)}
            disabled={!on && room <= 0}
            title={flag ?? undefined}
            className={cn(
              'flex min-h-14 w-full items-center gap-3 rounded-xl border py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              pic ? 'pr-4 pl-2.5' : 'px-4',
              on ? 'border-select bg-select-soft' : 'border-line bg-surface hover:border-line-strong',
            )}
          >
            {pic && (
              <span className="thumb-bg grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg">
                <Thumb src={thumbs!.url(who, i.id)} alt="" className="size-16" fallback={<Shirt className="size-5 text-white/60" strokeWidth={1.5} />} />
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={cn('truncate text-[14px]', n.anon && 'text-foreground/80')}>{n.name}</span>
              {(n.sub || flag) && (
                <span className="flex min-w-0 items-center gap-2 text-[11.5px] text-muted-foreground">
                  {n.sub && <span className={cn('truncate', n.anon && 'font-mono tracking-wide')}>{n.sub}</span>}
                  {tg.includes('edited') && <span className="shrink-0 text-warn">may drop</span>}
                  {tg.includes('story') && <span className="shrink-0 text-warn">story item</span>}
                </span>
              )}
            </span>
            {on ? <Check className="size-4 shrink-0 text-select" strokeWidth={2.5} /> : <Plus className="size-4 shrink-0 text-muted-foreground" />}
          </button>
        </Explain>
      </li>
    );
  };

  const has = (t: string) => list.some((i) => i.tg?.includes(t));
  const oc = mine.data.outfits?.characters.find((c) => c.key === who);
  const rem = mine.data.removable?.[who];
  const stuckRem = rem && 'items' in rem ? rem : null;

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <WhoSwitch
          who={who}
          onWho={(w) => {
            setWho(w);
            pick('All');
          }}
        />
        <span className="tabular text-[13px] text-muted-foreground">
          Inventory {((ch?.items ?? 0) + picked).toLocaleString('en-US')} of {cat.data.itemMax.toLocaleString('en-US')}
        </span>
      </div>

      {ch?.problem ? (
        <Unavailable why="This character’s inventory isn’t laid out the way the editor expects, so nothing is added to it. Play on a little, save in the game, then copy your saves again and it may read fine." />
      ) : (
        <>
          <ShopFix who={who} rem={stuckRem} draft={draft} setDraft={setDraft} />
          <Outfits who={who} oc={oc} error={mine.data.errors?.outfits} draft={draft} setDraft={setDraft} thumbs={thumbs} art={art} />

          <Section
            title="Clothes and looks"
            note={
              <>
                {offered.length.toLocaleString('en-US')} items {whoName(who)} doesn’t have yet.
                {safe && hidden > 0 && (
                  <>
                    {' '}
                    {hidden.toLocaleString('en-US')} more {hidden === 1 ? 'is' : 'are'} hidden because {hidden === 1 ? 'it was' : 'they were'} only seen in edited saves or are story items. Turn on Experimental
                    features at the top to see them.
                  </>
                )}
              </>
            }
            action={
              <SearchBox
                value={find}
                onChange={(v) => {
                  setFind(v);
                  setLimit(PAGE);
                }}
                placeholder="Search clothes, e.g. jeans"
              />
            }
          >
            <Chips
              label="Category"
              value={group}
              onChange={pick}
              options={[{ value: 'All', label: 'All', count: offered.length }, ...groups.map((g) => ({ value: g, label: catName(g), count: counts.get(g) }))]}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Explain why={room <= 0 ? fullWhy : !list.length ? 'Nothing here to add. Try another category or clear the search.' : undefined}>
                <Button variant="secondary" size="sm" onClick={addAll} disabled={!list.length || room <= 0}>
                  <Plus className="size-3.5" />
                  Add all {list.length.toLocaleString('en-US')} {group === 'All' ? (needle ? 'found' : '') : catName(group).toLowerCase()}
                </Button>
              </Explain>
              {has('edition') && (
                <Explain why={TAG_WHY.edition}>
                  <Tag>Includes edition items</Tag>
                </Explain>
              )}
              {has('edited') && (
                <Explain why={TAG_WHY.edited}>
                  <Tag tone="warn">Some may drop</Tag>
                </Explain>
              )}
              {has('story') && (
                <Explain why={TAG_WHY.story}>
                  <Tag tone="warn">Includes story items</Tag>
                </Explain>
              )}
            </div>
            {room > 0 && room < list.length && (
              <Why tone="warn">
                Room for {room.toLocaleString('en-US')} more: the game allows {cat.data.itemMax.toLocaleString('en-US')} items per character, so Add all takes the
                first {room.toLocaleString('en-US')}.
              </Why>
            )}

            {group === 'All' && !needle ? (
              <div className="flex flex-col gap-7">
                {groups.map((g) => {
                  const inG = list.filter((i) => (i.cat ?? 'other') === g);
                  return (
                    <div key={g} className="flex flex-col gap-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <h4 className="font-heading text-[15px] font-semibold">
                          {catName(g)} <span className="tabular ml-1 text-[13px] font-normal text-muted-foreground">{inG.length.toLocaleString('en-US')}</span>
                        </h4>
                        {inG.length > PER_GROUP && (
                          <button type="button" onClick={() => pick(g)} className="text-[13px] text-primary hover:underline">
                            See all {inG.length.toLocaleString('en-US')}
                          </button>
                        )}
                      </div>
                      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{inG.slice(0, PER_GROUP).map(card)}</ul>
                    </div>
                  );
                })}
              </div>
            ) : (
              <>
                <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{list.slice(0, limit).map(card)}</ul>
                {list.length > limit && (
                  <Button variant="ghost" size="sm" className="self-start" onClick={() => setLimit((l) => l + PAGE)}>
                    Show more ({(list.length - limit).toLocaleString('en-US')} left)
                  </Button>
                )}
              </>
            )}
            {list.length === 0 && (
              <p className="text-[13px] text-muted-foreground">{needle ? 'Nothing matches that search.' : `${whoName(who)} already has everything here.`}</p>
            )}
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Names are the game’s where it has one. Others are the garment type with its style and colour numbers, as the game files them. A few items only
              have an ID.{' '}
              {thumbs
                ? 'Pictures are Save Garage’s renders of each garment’s 3D model, so colours can look a little different in the game.'
                : 'Garment pictures load from Save Garage’s site when this computer is online.'}
            </p>
          </Section>
        </>
      )}
    </div>
  );
}

/**
 * Fix a stuck barber / make-up / tattoo shop. When a save holds extra shop cosmetics (hair, make-up, nails, grillz,
 * tattoos) — often after adding a lot of them — the in-game shops stop letting you change that look. The engine can
 * take those rows out (removeItems → items.remove), and only those: clothes, outfits, weapons and everything else are
 * left byte-for-byte. Tested on a PS5 by several players. Shows only when this character has such items.
 */
function ShopFix({
  who,
  rem,
  draft,
  setDraft,
}: {
  who: Who;
  rem: Removable | null;
  draft: TabProps['draft'];
  setDraft: TabProps['setDraft'];
}) {
  if (!rem || rem.count === 0) return null;
  const name = whoName(who);
  const staged = !!draft.removeCosmetics?.[who]?.items.length;
  const parts = Object.entries(rem.byKind).map(([k, n]) => `${n} ${(KIND_NAME[k] ?? k).toLowerCase()}`);
  const stage = (on: boolean) =>
    setDraft((d) => ({
      ...d,
      removeCosmetics: { ...d.removeCosmetics, [who]: on ? { items: rem.items, count: rem.count, byKind: rem.byKind } : undefined },
    }));
  return (
    <Section
      title="Hair, make-up and tattoo shops"
      note="If the barber, make-up or tattoo shop won’t let you change your look in the game, it’s usually because extra shop items are sitting in the save. Taking them out makes the shops work again — and your backup keeps every item."
    >
      <div className={cn('flex flex-col gap-3 rounded-xl border p-4', staged ? 'border-select/60 bg-select-soft' : 'border-warn/40 bg-warn-soft')}>
        <span className="text-[14px] leading-relaxed">
          <strong className="font-medium">{name}</strong> has <strong className="font-medium">{rem.count}</strong> shop {rem.count === 1 ? 'item' : 'items'} that can stop the
          shops working{parts.length ? ` (${parts.join(', ')})` : ''}.
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant={staged ? 'ghost' : 'secondary'} size="sm" onClick={() => stage(!staged)}>
            {staged ? <Undo2 className="size-3.5" /> : <Eraser className="size-3.5" />}
            {staged ? 'Keep them' : `Remove ${rem.count} ${rem.count === 1 ? 'item' : 'items'} so the shops work`}
          </Button>
          {staged && <Tag tone="select">Will remove on save</Tag>}
        </div>
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Only hair, make-up, nail, grillz and tattoo shop items are removed. Your clothes, outfits, weapons and everything else are left exactly as they are.
          Tested on a PS5.
        </p>
      </div>
    </Section>
  );
}

/**
 * Saved outfits: complete outfits copied into a character's outfit slots. Each outfit belongs in one slot. An empty
 * slot is simply filled. A slot already in use can be emptied first and then filled ("Replace"), or every used slot can
 * be emptied at once ("Clear all"), after which any outfit can be picked. The engine does this itself: the outfits edit
 * is {add: [ids], clear: [slots]}, and it empties the slots before writing the outfits. The outfits that were in those
 * slots are gone from the edited save; the backup still has them.
 */
function Outfits({
  who,
  oc,
  error,
  draft,
  setDraft,
  thumbs,
  art,
}: {
  who: Who;
  oc: OutfitChar | undefined;
  error?: string;
  draft: TabProps['draft'];
  setDraft: TabProps['setDraft'];
  thumbs: Thumbs | null;
  art: OutfitArt;
}) {
  const cur = draft.outfits[who];
  const picked = new Set(cur?.ids ?? []);
  const clears = new Set(cur?.clear ?? []);
  const title = (o: Outfit) => o.name ?? `Outfit ${o.number}`;
  const itemsBlocked = (o: Outfit) => !!oc?.itemsProblem && (o.garments ?? []).some((g) => g.catalog);
  const holderOf = (slot?: string) => {
    const h = slot ? oc?.outfitSlots?.find((s) => s.slot === slot)?.has : null;
    return h ? oc?.outfits.find((o) => o.id === h) : undefined;
  };
  // the outfit slots in use: the engine lists them; older engines only say so per outfit
  const occupied = [
    ...new Set(
      oc?.outfitSlots
        ? oc.outfitSlots.filter((s) => !s.empty).map((s) => s.slot)
        : (oc?.outfits ?? []).filter((o) => o.slot && (o.state === 'has' || o.state === 'slot_in_use')).map((o) => o.slot!),
    ),
  ];
  const allCleared = occupied.length > 0 && occupied.every((s) => clears.has(s));
  const name = whoName(who);

  const write = (ids: string[], clear: string[]) =>
    setDraft((d) => {
      const labels = ids.map((id) => oc?.outfits.find((x) => x.id === id)?.name ?? 'Outfit');
      return { ...d, outfits: { ...d.outfits, [who]: ids.length || clear.length ? { ids, labels, clear } : undefined } };
    });

  /** Pick or drop an outfit (one per slot). `replace` empties its slot first; dropping undoes that unless every slot is being cleared. */
  const set = (o: Outfit, on: boolean, replace = false) => {
    const sameSlot = (x: string) => !!o.slot && oc?.outfits.find((y) => y.id === x)?.slot === o.slot;
    let ids = [...picked].filter((x) => x !== o.id && !sameSlot(x));
    let clear = [...clears];
    if (on) {
      ids = [...ids, o.id];
      if (replace && o.slot && !clear.includes(o.slot)) clear = [...clear, o.slot];
    } else if (!allCleared) clear = clear.filter((s) => s !== o.slot);
    write(ids, clear);
  };

  /** Empty every used slot, or put them all back (and drop picks that then have nowhere to go). */
  const clearAll = () => {
    if (allCleared) {
      const keep = [...picked].filter((id) => oc?.outfits.find((o) => o.id === id)?.state === 'add');
      write(keep, []);
    } else write([...picked], [...new Set([...clears, ...occupied])]);
  };

  /** Empty one used slot, or undo that (and drop a pick for it that then has nowhere to go). */
  const toggleSlot = (slot: string) => {
    if (clears.has(slot)) {
      const keep = [...picked].filter((id) => {
        const o = oc?.outfits.find((x) => x.id === id);
        return o?.slot !== slot || o.state === 'add';
      });
      write(keep, [...clears].filter((s) => s !== slot));
    } else write([...picked], [...clears, slot]);
  };

  // The 11 outfit slots as the edited save will have them: what's there now, what's emptied, what's added.
  const slots = (oc?.outfitSlots ?? []).map((s, i) => {
    const holder = s.has ? oc?.outfits.find((o) => o.id === s.has) : undefined;
    const adding = oc?.outfits.find((o) => o.slot === s.slot && picked.has(o.id) && (o.state === 'add' || clears.has(s.slot)) && !itemsBlocked(o));
    return { ...s, n: i + 1, now: s.empty ? null : holder ? title(holder) : 'Your own outfit', cleared: !s.empty && clears.has(s.slot), adding };
  });
  const usedNow = slots.filter((s) => !s.empty).length;
  const usedAfter = slots.filter((s) => s.adding || (!s.empty && !s.cleared)).length;

  return (
    <Section
      title="Saved outfits"
      note="Complete outfits from two finished saves, each dropped into its own outfit slot and ready to wear from the wardrobe. Tested on a PS5."
      action={
        oc && !oc.problem && occupied.length > 0 ? (
          <Button variant={allCleared ? 'ghost' : 'secondary'} size="sm" onClick={clearAll}>
            {allCleared ? <Undo2 className="size-3.5" /> : <Eraser className="size-3.5" />}
            {allCleared ? `Keep ${name}’s outfits` : `Clear all ${name}’s saved outfits (${occupied.length})`}
          </Button>
        ) : undefined
      }
    >
      {!oc || oc.problem ? (
        <Unavailable
          why={
            error || oc?.problem
              ? 'This save keeps its saved outfits in a way the editor doesn’t recognise, so they’re left alone. Everything else here still works.'
              : null
          }
        />
      ) : (
        <>
          {slots.length > 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-line bg-tint/[0.02] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[14px] font-medium">
                  {name}’s outfit slots{' '}
                  <span className="tabular font-normal text-muted-foreground">
                    · {usedNow} of {slots.length} used
                    {usedAfter !== usedNow && <span className="text-primary"> → {usedAfter} after your changes</span>}
                  </span>
                </span>
              </div>
              <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {slots.map((s) => (
                  <li
                    key={s.slot}
                    className={cn(
                      'flex min-h-11 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12.5px]',
                      s.adding ? 'border-select/60 bg-select-soft' : s.cleared ? 'border-warn/40 bg-warn-soft' : s.empty ? 'border-dashed border-line' : 'border-line bg-surface',
                    )}
                  >
                    <span className="tabular w-4 shrink-0 text-[11px] text-muted-foreground">{s.n}</span>
                    <span className="flex min-w-0 flex-1 flex-col leading-tight">
                      {s.adding ? (
                        <>
                          <span className="truncate font-medium text-select">Adding: {title(s.adding)}</span>
                          {s.now && <span className="truncate text-[11px] text-muted-foreground line-through">{s.now}</span>}
                        </>
                      ) : s.cleared ? (
                        <>
                          <span className="truncate text-muted-foreground line-through">{s.now}</span>
                          <span className="text-[11px] text-warn">Emptied</span>
                        </>
                      ) : (
                        <span className={cn('truncate', s.empty && 'text-muted-foreground')}>{s.now ?? 'Empty'}</span>
                      )}
                    </span>
                    {!s.empty && (
                      <button
                        type="button"
                        onClick={() => toggleSlot(s.slot)}
                        aria-label={s.cleared ? `Keep ${s.now} in slot ${s.n}` : `Remove ${s.now} from slot ${s.n}`}
                        className="shrink-0 rounded-md px-1.5 py-0.5 text-[11.5px] text-muted-foreground hover:bg-tint/[0.07] hover:text-foreground"
                      >
                        {s.cleared ? 'Undo' : 'Remove'}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                Your car’s trunk and the wardrobe show these same {slots.length} saved outfits; empty slots show as blank there. The outfits below fill them.
              </p>
            </div>
          )}
          {clears.size > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Why tone="warn">
                {clears.size === 1 ? `1 of ${name}’s outfit slots is` : `${clears.size} of ${name}’s outfit slots are`} emptied in the edited save, removing
                the outfit{clears.size === 1 ? '' : 's'} saved there. The originals stay in your backup.
              </Why>
              <Explain why="Filling an empty slot is tested on a PS5. Emptying a used slot writes the game’s own empty record, but hasn’t been tried on a console yet.">
                <Tag tone="warn">Not tested on a PS5 yet</Tag>
              </Explain>
            </div>
          )}
          <ul className="grid grid-cols-1 items-start gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {oc.outfits.map((o) => {
              const on = picked.has(o.id);
              const blocked = itemsBlocked(o);
              const emptied = !!o.slot && clears.has(o.slot);
              const holder = holderOf(o.slot);
              const sn = slots.find((s) => s.slot === o.slot)?.n;
              const where = sn ? `Its slot (${sn})` : 'Its slot';
              const inUse = holder ? `${where} holds ${title(holder)}, copied in earlier.` : `${where} holds one of your own outfits.`;
              const look = {
                art: outfitArtFor(art, { id: o.id, who, slot: o.slot, slotNum: sn, name: o.name }),
                pics: thumbs ? (o.garments ?? []).map((g) => thumbs.url(who, g.id)).filter((u): u is string => !!u) : [],
              };

              if (blocked)
                return (
                  <OutfitCard key={o.id} look={look} name={title(o)} state="off" status="Can’t be added here">
                    <Why>Its clothes go into the wardrobe first, and this character’s inventory can’t be read in this save.</Why>
                  </OutfitCard>
                );

              if (o.state === 'add')
                return <OutfitCard key={o.id} look={look} name={title(o)} state={on ? 'on' : 'add'} status={on ? 'Added' : 'Empty slot, ready to add'} onClick={() => set(o, !on)} />;

              // its slot is being emptied: it can go in like any other
              if (emptied)
                return (
                  <OutfitCard
                    key={o.id} look={look}
                    name={title(o)}
                    state={on ? 'replace' : 'add'}
                    status={
                      on
                        ? o.state === 'has'
                          ? 'Kept (written again)'
                          : `Replaces ${holder ? title(holder) : 'your outfit'}`
                        : o.state === 'has'
                          ? 'Removed when its slot is emptied'
                          : 'Slot emptied, ready to add'
                    }
                    onClick={() => set(o, !on, true)}
                  />
                );

              if (o.state === 'has')
                return (
                  <OutfitCard key={o.id} look={look} name={title(o)} state="has" status="Already yours">
                    <Why>This save already has this exact outfit in its slot, so there’s nothing to add. Wear it from the wardrobe in the game.</Why>
                  </OutfitCard>
                );

              // slot_in_use (or an unknown state): offer the replace
              return (
                <OutfitCard key={o.id} look={look} name={title(o)} state="off" status="Slot in use">
                  <Why>{inUse} Replace it, or keep yours.</Why>
                  <Button variant="secondary" size="sm" className="self-start" onClick={() => set(o, true, true)}>
                    <Replace className="size-3.5" />
                    Replace my outfit in this slot
                  </Button>
                </OutfitCard>
              );
            })}
          </ul>
          {oc.outfits.some((o) => o.state === 'has' || o.state === 'slot_in_use') && (
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Every outfit belongs in one particular slot. “Already yours”: that slot already holds this outfit. “Slot in use”: it holds a different outfit,
              which you can keep, or replace (the one there is removed from the edited save; your backup keeps it).
            </p>
          )}
        </>
      )}
    </Section>
  );
}

/** Pieces of an outfit shown as pictures under its name, at most this many (then "+n"). */
const STRIP = 6;

function OutfitCard({
  name,
  status,
  state,
  look,
  onClick,
  children,
}: {
  name: string;
  status: string;
  state: 'add' | 'on' | 'has' | 'off' | 'replace';
  /** art: the player's own picture of the outfit; pics: its garments' catalogue pictures. */
  look?: { art: string | null; pics: string[] };
  onClick?: () => void;
  children?: ReactNode;
}) {
  const picked = state === 'on' || state === 'replace';
  const pics = look?.pics ?? [];
  const icon = (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full',
          state === 'on' ? 'bg-primary/20 text-primary' : state === 'replace' ? 'bg-warn-soft text-warn' : state === 'has' ? 'bg-ok-soft text-ok' : 'bg-tint/[0.06] text-muted-foreground',
      )}
    >
      {state === 'has' || state === 'on' ? <Check className="size-4" strokeWidth={2.5} /> : state === 'replace' ? <Replace className="size-4" /> : <Shirt className="size-4" strokeWidth={1.75} />}
    </span>
  );
  const head = (
    <>
      {look?.art ? (
        <span className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-tint/[0.05]">
          <Thumb src={look.art} alt="" className="size-16 object-cover" fallback={<span className="grid size-16 place-items-center">{icon}</span>} />
          {(state === 'has' || state === 'on' || state === 'replace') && <span className="absolute right-1 bottom-1 scale-75">{icon}</span>}
        </span>
      ) : (
        icon
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[14px] font-medium">{name}</span>
        <span className={cn('text-[12px]', state === 'replace' ? 'text-warn' : state === 'has' ? 'text-ok' : 'text-muted-foreground')}>{status}</span>
      </span>
      {onClick && (picked ? <Check className={cn('size-4', state === 'replace' ? 'text-warn' : 'text-select')} strokeWidth={2.5} /> : <Plus className="size-4 text-muted-foreground" />)}
    </>
  );
  return (
    <li className="flex">
      <div
        className={cn(
          'flex w-full flex-col gap-3 rounded-xl border p-3 transition-colors',
          state === 'on' ? 'border-select bg-select-soft' : state === 'replace' ? 'border-warn/50 bg-warn-soft' : 'border-line bg-surface',
          onClick && !picked && 'hover:border-line-strong',
        )}
      >
        {onClick ? (
          <button type="button" aria-pressed={picked} onClick={onClick} className="-m-3 flex flex-col gap-3 rounded-xl p-3 text-left focus-visible:outline-2 focus-visible:outline-ring">
            <span className="flex w-full items-center gap-3">{head}</span>
            {pics.length > 0 && <PieceStrip pics={pics} />}
          </button>
        ) : (
          <>
            <span className="flex w-full items-center gap-3">{head}</span>
            {pics.length > 0 && <PieceStrip pics={pics} />}
          </>
        )}
        {children}
      </div>
    </li>
  );
}

/** An outfit's pieces as small pictures (Save Garage's catalogue renders), the first few and a count of the rest. */
function PieceStrip({ pics }: { pics: string[] }) {
  const more = pics.length - STRIP;
  return (
    <span className="flex items-center gap-1" aria-hidden="true">
      {pics.slice(0, STRIP).map((u) => (
        <span key={u} className="thumb-bg grid size-11 shrink-0 place-items-center overflow-hidden rounded-md">
          <Thumb src={u} alt="" className="size-11" />
        </span>
      ))}
      {more > 0 && <span className="tabular grid h-11 shrink-0 place-items-center px-1.5 text-[12px] text-muted-foreground">+{more}</span>}
    </span>
  );
}
