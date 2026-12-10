import { Check, ChevronDown, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../../components/ui';
import { Chip } from '../../kit/Page';
import { cn } from '../../lib/cn';
import { whoName, type Draft, type Who } from '../../lib/draft';
import { ExperimentalTag, Group, List, Why } from './common';

type CatItem = { id: string; k: string; c?: string; s?: string; tg?: string[]; n?: string; t?: string; g?: string[]; b?: number };
export type GunCatalog = { items: CatItem[] };
export type GunInv = { characters: { key: Who; problem: string | null; guns?: Record<string, { base: boolean; kits: string[]; parts: string[] }> }[] };

const GEAR = new Set(['weapon_kit', 'attachment', 'camo', 'finish']);
const KIND: Record<string, string> = { weapon_kit: 'Kit', attachment: 'Attachment', camo: 'Camo', finish: 'Finish' };
const WORD: Record<string, string> = {
  hguard: 'handguard', mag: 'magazine', supp: 'suppressor', comp: 'compensator', ext: 'extended', grip: 'grip', sight: 'sight', stock: 'stock',
  barrel: 'barrel', muzzle: 'muzzle', scope: 'scope', clip: 'clip', light: 'flashlight', laser: 'laser', rail: 'rail', dot: 'dot',
};

/** weaponmod_autorifle_carbine_hguard_rail_03 → "Handguard rail 3"; the game's own text first when the catalogue has it. */
function partName(i: CatItem): string | null {
  if (i.t) return i.t;
  const n = i.n ?? '';
  const m = n.match(/^(?:weaponmod|weaponkit|weaponcamo|weaponfinish|weaponpart)_[a-z0-9]+_[a-z0-9]+_(.+)$/);
  if (!m) return null;
  const words = m[1].split('_').map((w) => (/^\d+$/.test(w) ? String(Number(w)) : (WORD[w] ?? w)));
  const s = words.join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Attachments, camos, finishes and edition kits for the guns a character owns, from the engine's item catalogue
 * (GET /api/items/catalog, `g`: the guns a piece fits). A part goes under the gun's standard kit, so a gun without one
 * is offered only kits. With Experimental off, only pieces seen in game-written saves are offered.
 */
export function GunParts({
  who,
  catalog,
  inv,
  gunName,
  draft,
  setDraft,
  safe,
}: {
  who: Who;
  catalog: GunCatalog;
  inv: GunInv;
  gunName: (id: string) => string;
  draft: Draft;
  setDraft: (fn: (d: Draft) => Draft) => void;
  safe: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const ch = inv.characters.find((c) => c.key === who);
  const letter = who === 'lucia' ? 'L' : 'J';

  // The catalogue's gear by the gun it fits, named once per catalogue.
  const index = useMemo(() => {
    const m = new Map<string, { i: CatItem; name: string }[]>();
    for (const i of catalog.items) {
      if (!GEAR.has(i.k) || !i.g?.length) continue;
      const name = partName(i);
      if (!name) continue;
      for (const gun of i.g) {
        if (!m.has(gun)) m.set(gun, []);
        m.get(gun)!.push({ i, name });
      }
    }
    return m;
  }, [catalog]);

  const byGun = useMemo(() => {
    const out: { gun: string; items: { i: CatItem; name: string }[] }[] = [];
    if (!ch?.guns) return { out, hidden: 0 };
    let hidden = 0;
    for (const [gun, info] of Object.entries(ch.guns)) {
      const have = new Set([...info.kits, ...info.parts]);
      const items: { i: CatItem; name: string }[] = [];
      for (const { i, name } of index.get(gun) ?? []) {
        if (have.has(i.id) || !(i.c ?? 'LJ').includes(letter)) continue;
        if (i.k !== 'weapon_kit' && !info.base) continue; // parts need the gun's standard kit (no_base_kit)
        if (i.b) continue; // the gun's own standard kit: the gun already has its kit, or the engine adds it with the gun
        if (safe && !(i.tg ?? []).includes('game')) {
          hidden++;
          continue;
        }
        items.push({ i, name });
      }
      if (items.length) out.push({ gun, items: items.sort((a, b) => a.i.k.localeCompare(b.i.k) || a.name.localeCompare(b.name)) });
    }
    return { out, hidden };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ch, index, letter, safe]);
  const sorted = [...byGun.out].sort((a, b) => gunName(a.gun).localeCompare(gunName(b.gun)));

  const key = (gun: string, id: string) => `${who}:${id}:${gun}`;
  const set = (gun: string, list: { i: CatItem; name: string }[], on: boolean) =>
    setDraft((d) => {
      const items = { ...d.items };
      for (const { i, name } of list) {
        const k = key(gun, i.id);
        if (on) items[k] = { owner: who, item: i.id, gun, label: `${name} (${gunName(gun)})` };
        else delete items[k];
      }
      return { ...d, items };
    });

  if (!ch || ch.problem) return null;
  const all = byGun.out.flatMap((g) => g.items.map((x) => ({ gun: g.gun, ...x })));
  const allOn = all.length > 0 && all.every((x) => draft.items[key(x.gun, x.i.id)]);

  return (
    <Group
      title="Attachments, camos and kits"
      note={`For the guns ${whoName(who)} owns, added the way the game adds one you buy. A kit goes in the weapon locker; a part goes with the gun but isn't fitted, so the part on it now stays. Pieces only ever seen in edited saves may be removed by the game. Experimental: not tested on a PS5 yet.`}
      action={
        <span className="flex items-center gap-2">
          <ExperimentalTag />
          {all.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              setDraft((d) => {
                const items = { ...d.items };
                for (const x of all) {
                  const k = key(x.gun, x.i.id);
                  if (allOn) delete items[k];
                  else items[k] = { owner: who, item: x.i.id, gun: x.gun, label: `${x.name} (${gunName(x.gun)})` };
                }
                return { ...d, items };
              })
            }
          >
            {allOn ? 'Remove all' : `Add all ${all.length}`}
          </Button>
          )}
        </span>
      }
    >
      {byGun.out.length === 0 ? (
        <Why>
          {safe && byGun.hidden
            ? `Turn on Experimental features at the top for ${byGun.hidden} more pieces seen only in edited saves.`
            : `Nothing more to add for ${whoName(who)}'s guns.`}
        </Why>
      ) : (
        <List>
          {sorted.map(({ gun, items }) => {
            const picked = items.filter((x) => draft.items[key(gun, x.i.id)]).length;
            const isOpen = open === gun;
            return (
              <div key={gun} className={cn('flex flex-col border-b border-line transition-colors duration-300 last:border-b-0', picked > 0 && 'bg-select-soft/40')}>
                <button type="button" onClick={() => setOpen(isOpen ? null : gun)} aria-expanded={isOpen} className="flex h-14 items-center gap-3 px-5 text-left text-[15px] transition-colors duration-200 hover:bg-tint/[0.025]">
                  <span className="min-w-0 flex-1 truncate font-medium">{gunName(gun)}</span>
                  {picked ? <Chip tone="select">{picked} of {items.length} picked</Chip> : <span className="text-[13.5px] text-muted-foreground">{items.length} to add</span>}
                  <ChevronDown className={cn('size-4 text-muted-foreground transition-transform duration-300', isOpen && 'rotate-180')} />
                </button>
                {isOpen && (
                  <div className="flex flex-col gap-3 px-5 pb-5">
                    <div className="flex flex-wrap gap-1.5">
                      {items.map(({ i, name }) => {
                        const on = !!draft.items[key(gun, i.id)];
                        return (
                          <button
                            key={i.id}
                            type="button"
                            aria-pressed={on}
                            onClick={() => set(gun, [{ i, name }], !on)}
                            className={cn(
                              'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] transition-colors',
                              on ? 'border-transparent bg-select-soft font-medium text-select' : 'border-line bg-panel hover:border-line-strong',
                            )}
                          >
                            {on ? <Check className="size-3.5 text-select" strokeWidth={2.5} /> : <Plus className="size-3.5 text-muted-foreground" />}
                            {name}
                            <span className="text-[12.5px] font-normal text-muted-foreground">{KIND[i.k]}</span>
                          </button>
                        );
                      })}
                    </div>
                    <Button variant="ghost" size="sm" className="self-start" onClick={() => set(gun, items, picked < items.length)}>
                      {picked < items.length ? `Add all ${items.length} for this gun` : 'Remove all for this gun'}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </List>
      )}
    </Group>
  );
}
