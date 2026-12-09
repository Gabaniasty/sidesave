import { Check, Crosshair, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui';
import { weaponPic } from '../../lib/art';
import { cn } from '../../lib/cn';
import { whoName, WHO, type Who } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { q } from '../../lib/sg';
import { ExperimentalTag, Loading, PickRow, Section, Unavailable, WhoSwitch, Why, type TabProps } from './common';
import { GunParts, type GunCatalog, type GunInv } from './GunParts';

type Gun = { id: string; name: string; label: string; kind: string; fromName?: string };
/** A standout weapon (engine guns.py STANDOUT WEAPONS): a reward or ex-con finish of a gun, written as picking it up does. */
type StandoutGun = { id: string; label: string; gun: string; gunLabel: string; name: string; state: 'ready' | 'needs_gun' | 'layout'; ps5Tested?: boolean; story?: boolean; needs: Who[] };
type SlotDetail = {
  guns: {
    characters: { key: Who; name: string; problem: string | null; offered: Gun[]; owned: Gun[]; experimental?: Gun[]; copyable?: Gun[] }[];
    standout?: { active: Who | null; problem: string | null; owned: number; weapons: StandoutGun[] } | null;
  } | null;
  missingAmmo?: { characters: { key: Who; problem: string | null; missing: { id: string; label: string; full: number }[] }[] } | null;
  consumables: { characters: { key: Who; problem: string | null; consumables: { id: string; label: string; value: number; max: number; state: string }[] }[] } | null;
  ammo: { inv: number; idx: number; label: string; value: number; full: number | null; max: number }[];
};

export function Weapons({ slot, draft, setDraft, art, safe }: TabProps) {
  const { data, error, loading } = useLoad<SlotDetail>('/api/slot' + q(slot.file));
  const inv = useLoad<GunInv & { variantStates?: { count: number; owned?: number; problem: string | null } | null }>('/api/items' + q(slot.file));
  const catalog = useLoad<GunCatalog>('/api/items/catalog');
  const [who, setWho] = useState<Who>('lucia');
  if (loading) return <Loading />;
  if (error || !data) return <Unavailable why={error} />;

  const g = data.guns?.characters.find((c) => c.key === who);
  const picked = new Set(draft.guns[who]?.ids ?? []);
  // Experimental recipes and guns copied from the other character, offered with the Experimental switch on and never
  // twice: a gun the verified list has is left out of the other two, and a copy only when no recipe adds it.
  const verified = new Set(g?.offered.map((x) => x.id));
  const expGuns = safe ? [] : (g?.experimental ?? []).filter((x) => !verified.has(x.id));
  const expIds = new Set(expGuns.map((x) => x.id));
  const copyGuns = safe ? [] : (g?.copyable ?? []).filter((x) => !verified.has(x.id) && !expIds.has(x.id));
  const all = [...(g?.offered ?? []), ...expGuns, ...copyGuns];
  const setGuns = (ids: string[]) =>
    setDraft((d) => ({
      ...d,
      guns: {
        ...d.guns,
        [who]: {
          ids,
          labels: ids.map((id) => all.find((x) => x.id === id)?.label ?? id),
          exp: ids.filter((id) => expIds.has(id)),
          copy: ids.filter((id) => copyGuns.some((x) => x.id === id)),
        },
      },
    }));
  const plainIds = (g?.offered ?? []).map((x) => x.id);
  // A gun's name: the slot's lists first, then the catalogue's text.
  const gunName = (id: string) =>
    [...(g?.owned ?? []), ...all].find((x) => x.id === id)?.label ||
    catalog.data?.items.find((i) => i.id === id)?.t ||
    'Gun';
  const allPlain = plainIds.length > 0 && plainIds.every((id) => picked.has(id));

  // Only ammo types with a known full load: one without (rockets, spears, grenades, sticky bombs) would get 9,999, far past
  // anything the game holds, so it's left alone.
  const ammoLow = (data.ammo ?? []).filter((a) => a.full != null && a.value < a.full);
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
                  else ammo[k] = { inv: a.inv, idx: a.idx, value: a.value, newValue: a.full!, label: `${a.label} (${a.inv === 0 ? 'Lucia' : 'Jason'})` };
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
          {WHO.map((w) => {
            const c = data.missingAmmo?.characters.find((x) => x.key === w);
            if (!c || c.problem || !c.missing.length) return null;
            return (
              <PickRow
                key={`m-${w}`}
                title={`Give ${whoName(w)} the ammo types ${w === 'lucia' ? 'she' : 'he'} doesn’t carry`}
                note={`${c.missing.map((x) => x.label.replace(/ ammo$/i, '')).join(', ')}, each at a full load. Experimental: not tested on a PS5 yet.`}
                on={!!draft.missingAmmo?.[w]}
                disabled={safe}
                why="Turn on Experimental features at the top to use this."
                onToggle={() => setDraft((d) => ({ ...d, missingAmmo: { ...d.missingAmmo, [w]: !d.missingAmmo?.[w] } }))}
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
        ) : all.length === 0 ? (
          <Why>{whoName(who)} already has every gun the editor can add. Nothing to do here.</Why>
        ) : (
          <>
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              onClick={() => setGuns(allPlain ? [...picked].filter((id) => !plainIds.includes(id)) : [...new Set([...picked, ...plainIds])])}
              disabled={!plainIds.length}
            >
              {allPlain ? 'Remove all' : `Add all ${plainIds.length}`}
            </Button>
            <GunGrid guns={g.offered} picked={picked} art={art} onToggle={(id) => setGuns(picked.has(id) ? [...picked].filter((x) => x !== id) : [...picked, id])} />
            {expGuns.length > 0 && (
              <>
                <h3 className="mt-4 text-[15px] font-medium">More guns (experimental)</h3>
                <Why>Added with the parts the game gave them in other players’ saves. Not tested on a PS5 yet.</Why>
                <GunGrid guns={expGuns} picked={picked} art={art} onToggle={(id) => setGuns(picked.has(id) ? [...picked].filter((x) => x !== id) : [...picked, id])} />
              </>
            )}
            {copyGuns.length > 0 && (
              <>
                <h3 className="mt-4 text-[15px] font-medium">Copy from {whoName(who === 'lucia' ? 'jason' : 'lucia')} (experimental)</h3>
                <Why>
                  Guns {whoName(who === 'lucia' ? 'jason' : 'lucia')} carries, copied with their attachments. {whoName(who === 'lucia' ? 'jason' : 'lucia')} keeps them too. Not tested on a PS5 yet.
                </Why>
                <GunGrid guns={copyGuns} picked={picked} art={art} onToggle={(id) => setGuns(picked.has(id) ? [...picked].filter((x) => x !== id) : [...picked, id])} />
              </>
            )}
            {safe && ((g.experimental?.length ?? 0) > 0 || (g.copyable?.length ?? 0) > 0) && (
              <Why>Turn on Experimental features at the top for more guns, and to copy guns from the other character.</Why>
            )}
            {g.owned.length > 0 && <p className="text-[13px] text-muted-foreground">{whoName(who)} already carries {g.owned.length}.</p>}
          </>
        )}
      </Section>

      {data.guns?.standout && <StandoutWeapons so={data.guns.standout} draft={draft} setDraft={setDraft} safe={safe} art={art} />}

      {inv.data && catalog.data && !safe && (
        <GunParts
          who={who}
          catalog={catalog.data}
          inv={inv.data}
          gunName={gunName}
          draft={draft}
          setDraft={setDraft}
          safe={safe}
        />
      )}
      {safe && <Why>Turn on Experimental features at the top to add attachments, camos and kits to the guns you own.</Why>}
    </div>
  );
}

function GunGrid({ guns, picked, art, onToggle }: { guns: Gun[]; picked: Set<string>; art: TabProps['art']; onToggle: (id: string) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
      {guns.map((gun) => {
        const on = picked.has(gun.id);
        const pic = weaponPic(art, gun.name, gun.label);
        return (
          <li key={gun.id}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(gun.id)}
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
  );
}

/**
 * Standout weapons (Save Garage 1.53.1+, engine guns.py STANDOUT WEAPONS; vyriith, #156; 1.56.0 adds Gil's Kalinga .50):
 * the reward and ex-con finishes of the game's award catalogue, each written the way picking it up in the world writes
 * it: the kit under its gun for each character that lacks it (equipped on the character the save was made as) and its
 * award id. The guns edit's `standout`. Experimental.
 */
function StandoutWeapons({ so, draft, setDraft, safe, art }: { so: NonNullable<NonNullable<SlotDetail['guns']>['standout']>; draft: TabProps['draft']; setDraft: TabProps['setDraft']; safe: boolean; art: TabProps['art'] }) {
  const ready = so.weapons.filter((w) => w.state === 'ready');
  const needs = so.weapons.filter((w) => w.state === 'needs_gun');
  const odd = so.weapons.filter((w) => w.state === 'layout');
  const picked = new Set((draft.standoutWeapons?.ids ?? []).filter((id) => ready.some((w) => w.id === id)));
  const set = (ids: string[]) =>
    setDraft((d) => ({ ...d, standoutWeapons: ids.length ? { ids, labels: Object.fromEntries(ids.map((id) => [id, so.weapons.find((w) => w.id === id)?.label ?? id])) } : undefined }));
  const other = so.active === 'lucia' ? 'jason' : 'lucia';
  return (
    <Section
      title="Standout weapons"
      note={
        so.problem
          ? undefined
          : `${ready.length === 1 ? '1 standout weapon can be added' : `${ready.length} standout weapons can be added`}${so.owned ? `. ${so.owned} already found` : ''}. Each one is written the way picking it up in the world writes it, for both characters.`
      }
      action={<ExperimentalTag />}
    >
      {so.problem ? (
        <Unavailable
          why={
            so.problem === 'standout_character'
              ? 'This save doesn’t say which character it was made as, so standout weapons can’t be added to it. Try a save the game wrote itself.'
              : 'This save’s guns aren’t laid out the way the editor expects, so no standout weapons are added.'
          }
        />
      ) : safe ? (
        <Why>Standout weapons are experimental. Turn on Experimental features at the top to add them.</Why>
      ) : (
        <>
          <Why>
            Each finish goes under its gun, equipped for {so.active ? whoName(so.active) : 'the character the save was made as'} and in the locker for {so.active ? whoName(other) : 'the other one'}. The ones tagged Tested on a PS5 have shown up there this way; the rest aren’t tested on a PS5 yet. Keep a backup of the save.
          </Why>
          {ready.length > 0 ? (
            <>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" disabled={picked.size === ready.length} onClick={() => set(ready.map((w) => w.id))}>
                  Pick all {ready.length}
                </Button>
                <Button variant="ghost" size="sm" disabled={!picked.size} onClick={() => set([])}>
                  Clear
                </Button>
                <span className="self-center text-[13px] text-muted-foreground">{picked.size ? `${picked.size} picked` : 'None picked yet.'}</span>
              </div>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {ready.map((w) => {
                  const on = picked.has(w.id);
                  const pic = weaponPic(art, w.name, w.gunLabel);
                  return (
                    <li key={w.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => set(on ? [...picked].filter((x) => x !== w.id) : [...picked, w.id])}
                        className={cn('flex w-full flex-col gap-2 rounded-xl border p-3 text-left transition-colors', on ? 'border-select bg-select-soft' : 'border-line bg-surface hover:border-line-strong')}
                      >
                        <span className="grid h-16 place-items-center">
                          {pic ? <img src={pic} alt="" className="max-h-16 w-auto" loading="lazy" /> : <Crosshair className="size-6 text-muted-foreground" strokeWidth={1.5} />}
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-[14px] font-medium">{w.label}</span>
                            <span className="truncate text-[12px] text-muted-foreground">{w.gunLabel}</span>
                          </span>
                          {on ? <Check className="size-4 shrink-0 text-select" strokeWidth={2.5} /> : <Plus className="size-4 shrink-0 text-muted-foreground" />}
                        </span>
                        {(w.ps5Tested || w.story) && (
                          <span className="flex flex-wrap gap-1">
                            {w.ps5Tested && <ExperimentalTag label="Tested on a PS5" />}
                            {w.story && <ExperimentalTag label="Story weapon" />}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <Why>{so.owned ? 'Lucia and Jason already have every standout weapon that can be added here.' : 'No standout weapons can be added to this save.'}</Why>
          )}
          {needs.length > 0 && (
            <Why>
              These need their gun first, for {needs.some((w) => w.needs.length > 1) ? 'Lucia, Jason or both' : 'one of them'}: {needs.map((w) => `${w.label} (the ${w.gunLabel}${w.needs.length ? `, for ${w.needs.map(whoName).join(' and ')}` : ''})`).join(', ')}. Add the gun above, save, then open the save here again.
            </Why>
          )}
          {odd.length > 0 && <Why>These can’t be added, because the gun they go under isn’t laid out the way the game writes it: {odd.map((w) => w.label).join(', ')}.</Why>}
        </>
      )}
    </Section>
  );
}
