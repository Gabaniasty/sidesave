import { Check, Crosshair, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui';
import { weaponPic } from '../../lib/art';
import { cn } from '../../lib/cn';
import { whoName, WHO, type Who } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { q } from '../../lib/sg';
import { Loading, PickRow, Section, Unavailable, WhoSwitch, Why, type TabProps } from './common';

type Gun = { id: string; name: string; label: string; kind: string };
type SlotDetail = {
  guns: { characters: { key: Who; name: string; problem: string | null; offered: Gun[]; owned: Gun[] }[] } | null;
  consumables: { characters: { key: Who; problem: string | null; consumables: { id: string; label: string; value: number; max: number; state: string }[] }[] } | null;
  ammo: { inv: number; idx: number; label: string; value: number; full: number | null; max: number }[];
};

export function Weapons({ slot, draft, setDraft, art }: TabProps) {
  const { data, error, loading } = useLoad<SlotDetail>('/api/slot' + q(slot.file));
  const inv = useLoad<{ variantStates?: { count: number; owned?: number; problem: string | null } | null }>('/api/items' + q(slot.file));
  const [who, setWho] = useState<Who>('lucia');
  if (loading) return <Loading />;
  if (error || !data) return <Unavailable why={error} />;

  const g = data.guns?.characters.find((c) => c.key === who);
  const picked = new Set(draft.guns[who]?.ids ?? []);
  const setGuns = (ids: string[]) =>
    setDraft((d) => ({ ...d, guns: { ...d.guns, [who]: { ids, labels: ids.map((id) => g?.offered.find((x) => x.id === id)?.label ?? id) } } }));

  const ammoLow = (data.ammo ?? []).filter((a) => a.value < (a.full ?? a.max));
  const ammoOn = ammoLow.length > 0 && ammoLow.every((a) => draft.ammo[`${a.inv}:${a.idx}`]);

  return (
    <div className="flex flex-col gap-10">
      <Section title="Ammo and consumables">
        <div className="flex flex-col">
          <PickRow
            title="Refill all ammo"
            note={ammoLow.length ? `${ammoLow.length} ammo types below a full load, for both characters.` : undefined}
            on={ammoOn}
            disabled={!ammoLow.length}
            why={
              data.ammo?.length
                ? 'Every ammo type both characters carry is already full. Nothing to refill.'
                : 'Neither character carries any ammo in this save. Buy some in the game, save, then copy your saves again.'
            }
            onToggle={() =>
              setDraft((d) => {
                const ammo = { ...d.ammo };
                for (const a of ammoLow) {
                  const k = `${a.inv}:${a.idx}`;
                  if (ammoOn) delete ammo[k];
                  else ammo[k] = { inv: a.inv, idx: a.idx, value: a.value, newValue: a.full ?? a.max, label: `${a.label} (${a.inv === 0 ? 'Lucia' : 'Jason'})` };
                }
                return { ...d, ammo };
              })
            }
          />
          {!!inv.data?.variantStates?.count && !inv.data.variantStates.problem && (
            <PickRow
              title="Make weapon variants equippable"
              note={`${inv.data.variantStates.count} weapon variant${inv.data.variantStates.count === 1 ? '' : 's'} the characters own won’t show in the weapon locker yet. This sets them to owned, the way the game does for a variant you buy. Tested on a PS5.`}
              on={!!draft.fixVariants}
              onToggle={() => setDraft((d) => ({ ...d, fixVariants: d.fixVariants ? undefined : true }))}
            />
          )}
          {WHO.map((w) => {
            const c = data.consumables?.characters.find((x) => x.key === w);
            const room = c?.consumables.filter((x) => x.state === 'add' || x.state === 'raise') ?? [];
            return (
              <PickRow
                key={w}
                title={`Fill ${whoName(w)}'s pockets`}
                note={!c?.problem && room.length ? room.map((x) => `${x.label} ${x.value} → ${x.max}`).join(' · ') : undefined}
                on={!!draft.consumables[w]}
                disabled={!c || !!c.problem || !room.length}
                why={
                  !c || c.problem
                    ? `${whoName(w)}’s pockets aren’t laid out the way the editor expects in this save, so they’re left alone. Saving again in the game later may fix it.`
                    : `${whoName(w)} already carries the most of each: Adrenaline, Zombix, cigarettes and cigars. Use some in the game and they can be filled again.`
                }
                onToggle={() => setDraft((d) => ({ ...d, consumables: { ...d.consumables, [w]: !d.consumables[w] } }))}
              />
            );
          })}
        </div>
      </Section>

      <Section
        title="Guns"
        note="Added the way the game adds a gun you buy, with its standard parts. Guns come without ammo: refill it here next time, or buy some."
        action={<WhoSwitch who={who} onWho={setWho} />}
      >
        {!g || g.problem ? (
          <Unavailable
            why={
              g?.problem
                ? `${whoName(who)}’s inventory isn’t laid out the way the editor expects, so no guns are added to it. Play on a little, save in the game, then copy your saves again.`
                : 'Guns can’t be read in this save. The rest of the editor still works.'
            }
          />
        ) : g.offered.length === 0 ? (
          <Why>{whoName(who)} already has every gun the editor can add. Nothing to do here.</Why>
        ) : (
          <>
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              onClick={() => setGuns(picked.size === g.offered.length ? [] : g.offered.map((x) => x.id))}
            >
              {picked.size === g.offered.length ? 'Remove all' : `Add all ${g.offered.length}`}
            </Button>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {g.offered.map((gun) => {
                const on = picked.has(gun.id);
                const pic = weaponPic(art, gun.name, gun.label);
                return (
                  <li key={gun.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setGuns(on ? [...picked].filter((x) => x !== gun.id) : [...picked, gun.id])}
                      className={cn(
                        'flex w-full flex-col gap-2 rounded-xl border p-3 text-left transition-colors',
                        on ? 'border-select bg-select-soft' : 'border-line bg-surface hover:border-line-strong',
                      )}
                    >
                      <span className="grid h-16 place-items-center">
                        {pic ? <img src={pic} alt="" className="max-h-16 w-auto dark:invert-0" loading="lazy" /> : <Crosshair className="size-6 text-muted-foreground" strokeWidth={1.5} />}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-[14px] font-medium">{gun.label || 'Unnamed weapon'}</span>
                          <span className="truncate text-[12px] text-muted-foreground">{gun.kind}</span>
                        </span>
                        {on ? <Check className="size-4 shrink-0 text-select" strokeWidth={2.5} /> : <Plus className="size-4 shrink-0 text-muted-foreground" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {g.owned.length > 0 && <p className="text-[13px] text-muted-foreground">{whoName(who)} already carries {g.owned.length}.</p>}
          </>
        )}
      </Section>
    </div>
  );
}
