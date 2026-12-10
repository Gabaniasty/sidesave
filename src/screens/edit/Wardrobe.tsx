import { Check, Eraser, Plus, Scissors, Shirt, Smartphone, Sparkles, Undo2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { Thumb } from '../../components/Thumb';
import { Button, Tag } from '../../components/ui';
import { Callout, Chip } from '../../kit/Page';
import { rise, stagger } from '../../kit/motion';
import { cn } from '../../lib/cn';
import type { Who } from '../../lib/draft';
import { whoName } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { q } from '../../lib/sg';
import { useOutfitArt, useThumbs } from '../../lib/thumbs';
import { AddButton, SavedOutfits, type OChar } from './SavedOutfits';
import { OutfitEditor, type Garment } from './OutfitEditor';
import { Chips, Explain, Group, List, Loading, MoreOptions, NowAfter, QuickCard, QuickPicks, SearchBox, Unavailable, Why, WhoSwitch, type TabProps } from './common';

type CatItem = { id: string; k: string; c?: string; cat?: string; s?: string; tg?: string[]; n?: string; t?: string };
/** Garment families (engine garmentfamilies.py, 1.53.0+): one garment model and style with its colours as variants.
 *  vars: item id -> [family index, colour word, where the word came from ('g' the game, 't' its colour word, 'd' worked
 *  out), '#rrggbb' swatch, its source, the colour it looks]. */
type Families = { keys: string[]; fams: [string, string | null, string[]][]; vars: Record<string, [number, string | null, string | null, string | null, string | null, string | null]> };
type Catalog = { items: CatItem[]; itemMax: number; types?: Record<string, string>; families?: Families };
type Variant = { fam: number; colour: string; estimated: boolean; rgb: string | null };
/** Shop cosmetics (hair/make-up/nail/grillz/tattoo) the engine can take out of one character to unstick the shops. */
type Removable = { items: string[]; count: number; byKind: Record<string, number>; unlisted: number };
type ItemsData = {
  characters: { key: Who; name: string; problem: string | null; items: number; have: string[] }[];
  outfits: { characters: OChar[]; limit?: number } | null;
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

/** Rows shown per category when "All" is chosen, before "See all"; and per page otherwise. */
const PER_GROUP = 5;
const PAGE = 60;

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
  // the garments as the Outfit editor names them
  const garments = useMemo(() => {
    const m = new Map<string, Garment>();
    for (const i of cat.data?.items ?? []) if (i.k === 'clothing') m.set(i.id, { id: i.id, name: names.get(i.id)?.label ?? i.id, cat: i.cat, s: i.s });
    return m;
  }, [cat.data, names]);

  // each catalogue garment's family and colour (display only: a colour picked stages that variant's own item, as before)
  const fams = useMemo(() => {
    const F = cat.data?.families;
    const byId = new Map<string, Variant>();
    const members = new Map<number, string[]>();
    if (!F?.vars) return { byId, members, name: (_: number) => '' };
    const inCat = new Set((cat.data?.items ?? []).filter((i) => i.k === 'clothing').map((i) => i.id));
    for (const [id, v] of Object.entries(F.vars)) {
      if (!inCat.has(id)) continue;
      byId.set(id, { fam: v[0], colour: v[1] ?? '', estimated: v[2] === 'd', rgb: v[3] && /^#[0-9a-f]{6}$/i.test(v[3]) ? v[3] : null });
      const m = members.get(v[0]) ?? [];
      m.push(id);
      members.set(v[0], m);
    }
    return { byId, members, name: (f: number) => F.fams[f]?.[1] ?? '' };
  }, [cat.data]);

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

  if (cat.loading || mine.loading) return <Loading variant="grid" />;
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
  // a family matches when any of its colours does (its colour words count too)
  const matchesFam = (i: CatItem) => matches(i) || (!!needle && (fams.byId.get(i.id)?.colour ?? '').toLowerCase().includes(needle));
  const list = offered.filter((i) => (group === 'All' || (i.cat ?? 'other') === group) && matchesFam(i));
  // what the list shows: one row per garment family (its offered colours together), else one per item
  type Unit = { key: string; items: CatItem[]; fam: number | null };
  const unitsOf = (items: CatItem[]): Unit[] => {
    const out: Unit[] = [];
    const at = new Map<number, Unit>();
    for (const i of items) {
      const v = i.k === 'clothing' ? fams.byId.get(i.id) : undefined;
      if (!v || (fams.members.get(v.fam)?.length ?? 0) < 2) {
        out.push({ key: i.id, items: [i], fam: null });
        continue;
      }
      const u = at.get(v.fam);
      if (u) u.items.push(i);
      else {
        const nu = { key: `f${v.fam}`, items: [i], fam: v.fam };
        at.set(v.fam, nu);
        out.push(nu);
      }
    }
    return out;
  };
  const key = (id: string) => `${who}:${id}`;
  const picked = Object.values(draft.items).filter((i) => i.owner === who && !i.gun).length;
  const room = cat.data.itemMax - (ch?.items ?? 0) - Object.values(draft.items).filter((i) => i.owner === who).length;
  const max = cat.data.itemMax.toLocaleString('en-US');
  const fullWhy = `${whoName(who)}’s inventory is full: the game allows ${max} items. Untick something you picked to make room.`;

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

  // The quick pick "Unlock all clothes": Add all over everything this character doesn't have yet (not just the category
  // on show), as far as the inventory has room. Taking it back unpicks those items again.
  const offeredOn = offered.filter((i) => !!draft.items[key(i.id)]).length;
  const everyOn = offeredOn > 0 && (offeredOn === offered.length || room <= 0);
  const addEvery = () =>
    setDraft((d) => {
      const items = { ...d.items };
      for (const i of offered.filter((x) => !items[key(x.id)]).slice(0, Math.max(0, room))) items[key(i.id)] = { owner: who, item: i.id, label: nameOf(i).label };
      return { ...d, items };
    });
  const dropEvery = () =>
    setDraft((d) => {
      const items = { ...d.items };
      for (const i of offered) delete items[key(i.id)];
      return { ...d, items };
    });

  const pick = (g: string) => {
    setGroup(g);
    setLimit(PAGE);
  };

  const row = (i: CatItem) => {
    const on = !!draft.items[key(i.id)];
    const n = nameOf(i);
    const tg = i.tg ?? [];
    const flag = tg.includes('edited') ? TAG_WHY.edited : tg.includes('story') ? TAG_WHY.story : null;
    // Clothing has Save Garage's catalogue pictures; the other looks (make-up, tattoos, phone mods) don't.
    const pic = !!thumbs && i.k === 'clothing';
    const Icon = i.k === 'clothing' ? Shirt : i.k.startsWith('phone') ? Smartphone : Sparkles;
    return (
      <div key={i.id} title={flag ?? undefined} className={cn('flex items-center gap-4 border-b border-line px-5 py-3 transition-colors duration-300 last:border-b-0', on && 'bg-select-soft/50')}>
        {pic ? (
          <span className="thumb-bg grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl">
            <Thumb src={thumbs!.url(who, i.id)} alt="" className="size-14" fallback={<Shirt className="size-5 text-white/60" strokeWidth={1.5} />} />
          </span>
        ) : (
          <span className={cn('grid size-14 shrink-0 place-items-center rounded-xl border', on ? 'border-transparent bg-select-soft text-select' : 'border-line bg-subtle text-muted-foreground')}>
            <Icon className="size-5" strokeWidth={1.75} />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cn('truncate text-[15px] font-medium tracking-[-0.005em]', n.anon && 'text-foreground/80')}>{n.name}</span>
          {(n.sub || flag) && (
            <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 text-[13px] text-muted-foreground">
              {n.sub && <span className="truncate">{n.sub}</span>}
              {tg.includes('edited') && <span className="text-warn">May drop</span>}
              {tg.includes('story') && <span className="text-warn">Story item</span>}
            </span>
          )}
        </span>
        <Explain why={!on && room <= 0 ? fullWhy : undefined} className="shrink-0 rounded-full">
          <AddButton on={on} onClick={() => toggle(i)} disabled={!on && room <= 0} label={on ? `Don’t add ${n.label}` : `Add ${n.label}`} />
        </Explain>
      </div>
    );
  };

  const units = unitsOf(list);
  const unit = (u: Unit) =>
    u.fam == null ? (
      row(u.items[0])
    ) : (
      <FamilyRow
        key={u.key}
        who={who}
        name={familyName(u)}
        offered={u.items}
        all={fams.members.get(u.fam) ?? []}
        have={new Set(ch?.have ?? [])}
        variant={(id) => fams.byId.get(id)}
        picked={(id) => !!draft.items[key(id)]}
        onToggle={toggle}
        full={room <= 0}
        fullWhy={fullWhy}
        thumbs={thumbs}
      />
    );
  // a family's name: the game's name of the style, else its first colour's name without the colour in brackets
  const familyName = (u: Unit) => (u.fam != null && fams.name(u.fam)) || nameOf(u.items[0]).name.replace(/\s*\([^()]*\)\s*$/, '');
  const has = (t: string) => list.some((i) => i.tg?.includes(t));
  const oc = mine.data.outfits?.characters.find((c) => c.key === who);
  const rem = mine.data.removable?.[who];
  const stuckRem = rem && 'items' in rem ? rem : null;
  const have = ch?.items ?? 0;

  const editorSlots = Object.keys(draft.outfitEditor?.[who]?.slots ?? {}).length;
  const morePicked = (draft.outfits[who]?.clear?.length ?? 0) + editorSlots + (draft.removeCosmetics?.[who]?.items.length ? 1 : 0);
  const moreCount = 2 + (stuckRem && stuckRem.count > 0 ? 1 : 0);
  const outfitProps = { who, oc, limit: mine.data.outfits?.limit ?? 10, error: mine.data.errors?.outfits, draft, setDraft, thumbs, art, safe };

  return (
    <motion.div variants={stagger(0.06)} initial="initial" animate="enter" className="flex flex-col gap-8">
      <motion.div variants={rise} className="flex flex-wrap items-center justify-between gap-4">
        <WhoSwitch
          who={who}
          onWho={(w) => {
            setWho(w);
            pick('All');
          }}
        />
        <span className="flex flex-wrap items-baseline gap-x-1.5 text-[13.5px] text-muted-foreground">
          {whoName(who)}’s wardrobe:
          <NowAfter now={`${have.toLocaleString('en-US')} items`} after={picked ? `${(have + picked).toLocaleString('en-US')} items` : undefined} />
          <span>of {max} allowed</span>
        </span>
      </motion.div>

      {ch?.problem ? (
        <Unavailable why="This character’s inventory isn’t laid out the way the editor expects, so nothing is added to it. Play on a little, save in the game, then copy your saves again and it may read fine." />
      ) : (
        <>
          <motion.div variants={rise}>
            <QuickPicks>
              <QuickCard
                icon={Shirt}
                title={everyOn ? 'All clothes unlocked' : 'Unlock all clothes'}
                now={`${have.toLocaleString('en-US')} items`}
                after={`${(have + picked).toLocaleString('en-US')} items`}
                note={
                  everyOn
                    ? `${offeredOn.toLocaleString('en-US')} clothes, hairstyles, tattoos and looks added for ${whoName(who)}.`
                    : `Adds the ${offered.length.toLocaleString('en-US')} clothes, hairstyles, tattoos and looks ${whoName(who)} doesn’t have yet.${
                        room > 0 && room < offered.length ? ` Room for ${room.toLocaleString('en-US')} of them: the game allows ${max} items.` : ''
                      }`
                }
                on={everyOn}
                onToggle={everyOn ? dropEvery : addEvery}
                disabled={!everyOn && (offered.length === 0 || room <= 0)}
                why={offered.length === 0 ? `${whoName(who)} already has everything here.` : fullWhy}
              />
              <SavedOutfits part="quick" {...outfitProps} />
            </QuickPicks>
          </motion.div>

          <motion.div variants={rise}>
            <SavedOutfits {...outfitProps} />
          </motion.div>

          <motion.div variants={rise} className="w-full max-w-[880px]">
            <Group
              title="Clothes and looks"
              count={offered.length.toLocaleString('en-US')}
              note={
                <>
                  Everything {whoName(who)} doesn’t have yet.
                  {safe && hidden > 0 && (
                    <>
                      {' '}
                      {hidden.toLocaleString('en-US')} more {hidden === 1 ? 'is' : 'are'} hidden because {hidden === 1 ? 'it was' : 'they were'} only seen in edited saves or
                      are story items. Turn on Experimental features at the top to see them.
                    </>
                  )}
                </>
              }
            >
              <div className="flex flex-col gap-5">
                <SearchBox
                  value={find}
                  onChange={(v) => {
                    setFind(v);
                    setLimit(PAGE);
                  }}
                  placeholder="Search clothes, e.g. jeans"
                />
                <Chips
                  label="Category"
                  value={group}
                  onChange={pick}
                  options={[{ value: 'All', label: 'All', count: offered.length }, ...groups.map((g) => ({ value: g, label: catName(g), count: counts.get(g) }))]}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <Explain why={room <= 0 ? fullWhy : !list.length ? 'Nothing here to add. Try another category or clear the search.' : undefined} className="rounded-full">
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
                    Room for {room.toLocaleString('en-US')} more: the game allows {max} items per character, so Add all takes the first {room.toLocaleString('en-US')}.
                  </Why>
                )}

                {group === 'All' && !needle ? (
                  <div className="flex flex-col gap-7">
                    {groups.map((g) => {
                      const inG = unitsOf(list.filter((i) => (i.cat ?? 'other') === g));
                      return (
                        <div key={g} className="flex flex-col gap-3">
                          <div className="flex items-baseline justify-between gap-3">
                            <h4 className="text-[15px] font-semibold tracking-[-0.01em]">
                              {catName(g)} <span className="tabular ml-1 text-[13px] font-normal text-muted-foreground">{inG.length.toLocaleString('en-US')}</span>
                            </h4>
                            {inG.length > PER_GROUP && (
                              <button type="button" onClick={() => pick(g)} className="text-[13.5px] font-medium text-select hover:underline">
                                See all {inG.length.toLocaleString('en-US')}
                              </button>
                            )}
                          </div>
                          <List>{inG.slice(0, PER_GROUP).map(unit)}</List>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  units.length > 0 && (
                    <>
                      <List>{units.slice(0, limit).map(unit)}</List>
                      {units.length > limit && (
                        <Button variant="secondary" size="sm" className="self-center" onClick={() => setLimit((l) => l + PAGE)}>
                          Show more ({(units.length - limit).toLocaleString('en-US')} left)
                        </Button>
                      )}
                    </>
                  )
                )}
                {list.length === 0 && <p className="text-[14px] text-muted-foreground">{needle ? 'Nothing matches that search.' : `${whoName(who)} already has everything here.`}</p>}
                <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                  Names are the game’s where it has one. Others are the garment type with its style and colour numbers, as the game files them. A few items only have an
                  ID.{' '}
                  {thumbs
                    ? 'Pictures are Save Garage’s renders of each garment’s 3D model, so colours can look a little different in the game.'
                    : 'Garment pictures load from Save Garage’s site when this computer is online.'}
                </p>
              </div>
            </Group>
          </motion.div>

          <motion.div variants={rise}>
            <MoreOptions id="wardrobe" count={moreCount} picked={morePicked}>
              <div className="flex max-w-[880px] flex-col gap-8">
                <SavedOutfits part="slots" {...outfitProps} />
                <ShopFix who={who} rem={stuckRem} draft={draft} setDraft={setDraft} />
              </div>
              {safe ? (
                <div className="max-w-[880px]">
                  <Callout tone="neutral" icon={Scissors} title="Outfit editor">
                    Make or change a saved outfit piece by piece, see it in 3D, and share it with a code. It’s experimental, so it shows once you turn on Experimental at the
                    top.
                  </Callout>
                </div>
              ) : (
                <OutfitEditor who={who} file={slot.file} draft={draft} setDraft={setDraft} thumbs={thumbs} garments={garments} />
              )}
            </MoreOptions>
          </motion.div>
        </>
      )}
    </motion.div>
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
    <Group
      title="Hair, make-up and tattoo shops"
      note="If the barber, make-up or tattoo shop won’t let you change your look in the game, it’s usually because extra shop items are sitting in the save. Taking them out makes the shops work again, and your backup keeps every item."
    >
      <List>
        <div className={cn('flex flex-wrap items-center gap-4 px-5 py-4 transition-colors duration-300', staged && 'bg-select-soft/50')}>
          <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl border', staged ? 'border-transparent bg-select-soft text-select' : 'border-transparent bg-warn-soft text-warn')}>
            <Sparkles className="size-[18px]" strokeWidth={1.75} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[15px] leading-snug font-medium">
              {name} has {rem.count} shop {rem.count === 1 ? 'item' : 'items'} that can stop the shops working
            </span>
            <span className="text-[13px] leading-relaxed text-muted-foreground">
              {parts.length ? `${cap(parts.join(', '))}. ` : ''}
              {staged
                ? 'They’re taken out when you send the save.'
                : 'Only hair, make-up, nail, grillz and tattoo shop items are removed. Your clothes, outfits, weapons and everything else stay as they are. Tested on a PS5.'}
            </span>
          </span>
          <Button variant={staged ? 'ghost' : 'secondary'} size="sm" onClick={() => stage(!staged)}>
            {staged ? <Undo2 className="size-3.5" /> : <Eraser className="size-3.5" />}
            {staged ? 'Keep them' : `Remove ${rem.count} ${rem.count === 1 ? 'item' : 'items'}`}
          </Button>
        </div>
      </List>
    </Group>
  );
}

/**
 * One garment with its colours as round swatches (Save Garage 1.53.0+'s clothes picker, garment families). The picture
 * and the colour's name follow the swatch pointed at or focused. Colours already in the wardrobe are ticked and can't be
 * picked; a colour picked stages that variant's own item, the same edit a single row makes.
 */
function FamilyRow({
  who,
  name,
  offered,
  all,
  have,
  variant,
  picked,
  onToggle,
  full,
  fullWhy,
  thumbs,
}: {
  who: Who;
  name: string;
  offered: CatItem[];
  all: string[];
  have: Set<string>;
  variant: (id: string) => Variant | undefined;
  picked: (id: string) => boolean;
  onToggle: (i: CatItem) => void;
  full: boolean;
  fullWhy: string;
  thumbs: ReturnType<typeof useThumbs>;
}) {
  const byId = new Map(offered.map((i) => [i.id, i]));
  // this character's colours of it: the offered ones, then the owned ones
  const shown = all.filter((id) => byId.has(id) || have.has(id));
  const first = offered.find((i) => picked(i.id))?.id ?? shown.find((id) => byId.has(id)) ?? offered[0].id;
  const [cur, setCur] = useState(first);
  const v = variant(cur);
  const colourName = (id: string) => {
    const x = variant(id);
    const c = x?.colour ? x.colour.charAt(0).toUpperCase() + x.colour.slice(1) : 'Colour';
    return x?.estimated ? `${c} (estimated)` : c;
  };
  const nPicked = offered.filter((i) => picked(i.id)).length;
  return (
    <div className={cn('flex items-start gap-4 border-b border-line px-5 py-3.5 transition-colors duration-300 last:border-b-0', nPicked > 0 && 'bg-select-soft/50')}>
      <span className="thumb-bg grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl">
        {thumbs ? <Thumb src={thumbs.url(who, cur)} alt="" className="size-14" fallback={<Shirt className="size-5 text-white/60" strokeWidth={1.5} />} /> : <Shirt className="size-5 text-white/60" strokeWidth={1.5} />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-[15px] font-medium tracking-[-0.005em]" title={name}>
            {name}
          </span>
          <span className="text-[13px] text-muted-foreground">
            {colourName(cur)}
            {have.has(cur) ? ', in the wardrobe' : picked(cur) ? ', added' : ''} · {offered.length} colour{offered.length === 1 ? '' : 's'} to add
            {shown.length > offered.length ? `, ${shown.length - offered.length} owned` : ''}
          </span>
        </span>
        <div role="group" aria-label={`${name}: colours`} className="flex flex-wrap gap-2">
          {shown.map((id) => {
            const own = have.has(id);
            const it = byId.get(id);
            const on = picked(id);
            const sw = variant(id);
            const dis = own || !it || (!on && full);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={own || on}
                aria-label={`${colourName(id)}${own ? ', in the wardrobe' : ''}`}
                title={own ? `${colourName(id)}: in the wardrobe already` : !on && full ? fullWhy : colourName(id)}
                disabled={dis}
                onPointerEnter={() => setCur(id)}
                onFocus={() => setCur(id)}
                onClick={() => it && onToggle(it)}
                className={cn(
                  'relative grid size-8 place-items-center rounded-full ring-1 ring-black/10 ring-inset transition-transform duration-200 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed',
                  on && 'ring-2 ring-primary ring-offset-2 ring-offset-panel',
                  own && 'opacity-60',
                  cur === id && 'scale-110',
                )}
                style={{ background: sw?.rgb ?? 'var(--color-line)' }}
              >
                {(on || own) && <Check className="size-4 text-white drop-shadow-[0_0_2px_rgb(0_0_0/0.9)]" strokeWidth={3} />}
              </button>
            );
          })}
        </div>
        {v && !v.rgb && <span className="text-[12.5px] text-muted-foreground">No swatch for this colour yet: see the picture.</span>}
      </div>
      {nPicked > 0 && (
        <Chip tone="select" icon={Check} className="mt-1 h-7 px-2.5 text-[13px]">
          {nPicked} added
        </Chip>
      )}
    </div>
  );
}
