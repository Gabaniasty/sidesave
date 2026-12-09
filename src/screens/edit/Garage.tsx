import {
  Accessibility, Ambulance, Bike, Bus, Car, CarFront, Check, Construction, Container, Lock, Plane, Plus, Sailboat, Shield, TrainFront, Tractor, Truck,
  Shuffle, Warehouse, type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/ui';
import { vehiclePic } from '../../lib/art';
import { cn } from '../../lib/cn';
import { pickedSpots } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { q } from '../../lib/sg';
import { ModShop, type ModCar, type ModsCatalogue } from './ModShop';
import { Standouts, type Spot, type Standout } from './Standouts';
import { ImportSharedCar, ShareCar } from './VehicleShare';
import { PoliceCar, type PoliceCarInfo, type SirenData } from './PoliceCar';
import { CallVehicles } from './CallVehicles';
import { Chips, ExperimentalTag, Explain, Loading, PickRow, SearchBox, Section, Unavailable, type TabProps } from './common';

type Model = { model: string; name: string; label: string; class: string; tag: string; callable?: boolean; slotCar?: boolean; armed?: { config: number; weapons: string[] } | null; crashWarn?: boolean; seen?: boolean | string; edition?: boolean | string | null; owned?: boolean; donor?: unknown; reason?: string; special?: boolean; policeLook?: boolean };
type Vehicle = ModCar & {
  model: string | null; label: string; where: string; key: string | null; plate: string | null; plateEdit: boolean; plateWhy?: string | null;
  trackerKind?: 'advanced' | 'integrated' | null; trackerEdit?: boolean; trackerWhy?: string | null; trackerExp?: boolean;
  shareable?: boolean; shareWhy?: string | null;
  sirenEdit?: PoliceCarInfo['sirenEdit']; siren?: PoliceCarInfo['siren']; specEdit?: boolean; policeSpec?: boolean; specTested?: boolean;
  guid?: string; tracked?: boolean; storage?: string | null; tagged?: boolean; untagEdit?: boolean; upgradeEdit?: boolean; upgrades?: { installed: string[]; canAdd: string[]; blocked: string[] } | null;
};
type Property = { id: string; kind: string; label: string; name: string; owned: boolean; experimental: boolean };
type GarageData = {
  vehicles: Vehicle[];
  freeSpots: number;
  properties: Property[];
  catalogue: Model[];
  maxVehicles: number;
  problem: string | null;
  untag?: { count: number } | null;
  mods?: ModsCatalogue;
  /** the game's police light bars, liveries and light sets (LIGHTS AND SIREN) */
  sirens?: SirenData | null;
  /** Standout vehicles and the save's garage spots (1.51.0+) */
  standouts?: Standout[];
  spots?: Spot[];
  /** the road car a call parks in by default (the Banshee), and the engine's crash warning for calls */
  slotDefault?: string | null;
  crashWarnText?: string | null;
  /** Randy's mission that unlocks tracker removal at mod shops: whether it can be unlocked here (engine read()). */
  tracker?: { state: 'available' | 'unlocked' | 'done' | 'too_early' | 'layout'; experimental?: boolean; tested?: boolean } | null;
};

const TRACKER_WHY: Record<string, string> = {
  impound: 'It’s in the impound lot. Get it back in the game, park it in a garage spot, save, then open the save here again.',
  not_parked: 'It isn’t parked in a garage spot. Park it in one in the game, save, then open the save here again.',
  parking: 'It’s in a safehouse’s parking. Taking its tracker out there is experimental: turn on Experimental features at the top.',
  no_record: 'It has no record yet. Drive it once in the game, park it in a garage, and save.',
  shared: 'Another car shares its record, so it’s left alone.',
  layout: 'Its record doesn’t look the way the editor expects, so it’s left alone.',
};

/** Classes that can't leave a car garage: no story-mode hangar or dock, and trains and trailers aren't driven on their own. */
const NEVER = new Set(['Aircraft', 'Watercraft', 'Trains', 'Trailers']);
/** Special vehicles a PS5 has shown spawning from a garage (Rhino, Brigade, '20 Marshall). */
const PS5_TESTED = new Set(['0x2ea68690', '0x5a9ec131', '0x49863e9c']);
const TESTED = 'Tested on PS5';
/** True when the engine takes this model only with experimental: true (see garage.py model_not_garageable). */
export const isUnseen = (m: { tag: string; special?: boolean; edition?: unknown }) => !m.edition && m.tag !== 'garage_seen' && !m.special;

const buyable0 = (d: GarageData) => d.properties.filter((p) => !p.owned && (p.kind === 'garage' || p.kind === 'edition') && !p.experimental);
const spotsOf = (p: Property | undefined) => Number(p?.name?.match(/garage_0?(\d+)/)?.[1] ?? 0);

/** Why a car's plate can't be changed, and what the player can do (plateWhy from GET /api/garage). */
const PLATE_WHY: Record<string, string> = {
  not_parked: 'Only a car parked in a garage spot has a plate the editor can change. Park it in one of your garages, save in the game, then copy your saves again.',
  street_record: 'The save keeps this one as a street car, not a garage car. Park it in one of your garages, save in the game, then copy your saves again.',
  no_record: 'This car has no record of its own in the save, so there is no plate to change. Park it in a garage in the game and copy your saves again.',
  shared: 'Its plate is shared with another car in the save, so changing it would change both. It is left alone.',
  layout: 'Its record isn’t laid out the way the editor expects, so its plate is left alone to keep the save safe.',
  no_plate: 'The save holds no plate for this car, so there is nothing to change.',
};

/** Why a vehicle is marked "May not spawn", in plain words, from its class. */
function spawnWhy(m: Model) {
  const c = m.class;
  const why =
    c === 'Aircraft' || c === 'Watercraft'
      ? 'Story saves have no hangar or dock, and planes and boats have never been seen in a garage.'
      : c === 'Trains' || c === 'Trailers'
        ? 'It isn’t a vehicle you drive on its own (a train, trailer or prop).'
        : c === 'Military' || c === 'Emergency' || c === 'Other land vehicles'
          ? 'Police, emergency and military vehicles have never been seen in a player’s garage, and the editor has no real record to copy for them, so none is confirmed on a PS5. It may arrive without tyres or a plate.'
          : 'This kind of vehicle has never been seen parked in a garage in a real save.';
  return why + ' It may not show up in the game. If it doesn’t, nothing else is affected.';
}

const WHERE: Record<string, string> = {
  garage: 'Parked in a garage',
  exclusive: 'Edition car (its own garage)',
  storage: 'Personal car, parked outside',
  impound: 'In the impound lot',
};

export function Garage({ slot, draft, setDraft, safe, art }: TabProps) {
  const { data, error, loading } = useLoad<GarageData>('/api/garage' + q(slot.file));
  const [cls, setCls] = useState('All');
  const [find, setFind] = useState('');

  const models = useMemo(() => {
    if (!data) return [];
    // Only cars the game itself parks in garages, plus the three special vehicles a PS5 has shown working. Police,
    // emergency and military models no game-written garage has held can crash the game, so they're never offered.
    return data.catalogue.filter((m) => !m.edition && !NEVER.has(m.class) && (m.tag === 'garage_seen' || (!!m.special && PS5_TESTED.has(m.model))));
  }, [data]);
  const classes = useMemo(
    () => ['All', ...(models.some((m) => m.special && PS5_TESTED.has(m.model)) ? [TESTED] : []), ...Array.from(new Set(models.map((m) => m.class))).sort()],
    [models],
  );

  // A parked car's model in the catalogue (by id or name, else by the name the game shows), for its picture and class.
  const modelOf = useMemo(() => {
    const byModel = new Map<string, Model>();
    for (const m of data?.catalogue ?? []) {
      byModel.set(m.model, m);
      if (m.name) byModel.set(m.name, m);
    }
    const byLabel = new Map((data?.catalogue ?? []).map((m) => [m.label.toLowerCase(), m]));
    return (v: Vehicle) => (v.model && byModel.get(v.model)) || byLabel.get(v.label.toLowerCase()) || null;
  }, [data]);
  // Picks from before the unseen flag existed: fill it in from the catalogue, so only the right ones count as experimental.
  useEffect(() => {
    if (!data || !draft.garageAdd.some((a) => a.unseen === undefined)) return;
    const by = new Map(data.catalogue.map((m) => [m.model, m]));
    setDraft((d) => ({ ...d, garageAdd: d.garageAdd.map((a) => (a.unseen !== undefined || !by.has(a.model) ? a : { ...a, unseen: isUnseen(by.get(a.model)!) })) }));
  }, [data, draft.garageAdd, setDraft]);
  // Picks made before these vehicles were taken out (or with the police look) are dropped, so they're never sent again.
  useEffect(() => {
    if (!data) return;
    const ok = new Set(models.map((m) => m.model));
    if (!draft.garageAdd.some((a) => !ok.has(a.model) || a.police)) return;
    setDraft((d) => ({ ...d, garageAdd: d.garageAdd.filter((a) => ok.has(a.model)).map(({ police: _p, ...a }) => a) }));
  }, [data, models, draft.garageAdd, setDraft]);
  const picOf = (v: Vehicle, m: Model | null) => (m && vehiclePic(art, m.name, m.model, m.label)) || vehiclePic(art, v.model, v.model, v.label);

  if (loading) return <Loading variant="grid" />;
  if (error || !data) return <Unavailable why={error} />;
  if (data.problem) return <Unavailable why="This save's garages aren't laid out the way the editor expects, so they're left alone." />;

  const added = new Set(draft.garageAdd.map((a) => a.model));
  const extraSpots = draft.garageGive.reduce((n, g) => n + spotsOf(data.properties.find((p) => p.id === g.id)), 0);
  const standoutPicks = draft.garageStandouts?.length ?? 0;
  // shared cars into a spot take one; those in place of a car don't
  const sharedPicks = (draft.garageShared ?? []).filter((x) => !x.replace).length + (draft.garageCalls?.length ?? 0);
  const free = data.freeSpots + extraSpots - draft.garageAdd.length - standoutPicks - sharedPicks;
  const vehicleRoom = data.maxVehicles - data.vehicles.length - draft.garageAdd.length - standoutPicks - sharedPicks;
  // a shared car's spot: a free indoor spot of a standard garage the save owns, not one a standout or shared pick has,
  // the last first (cars added without a spot take the first free ones)
  const ownedGarages = new Set(data.properties.filter((p) => p.owned && p.kind === 'garage').map((p) => p.id));
  const usedSpots = pickedSpots(draft);
  const shareSpots = (data.spots ?? []).filter((x) => x.free && !x.ambient && ownedGarages.has(x.property) && !usedSpots.has(x.id)).reverse();
  const replaced = new Set([...(draft.garageShared ?? []).flatMap((x) => (x.replace ? [x.replace] : [])), ...(draft.garageRemove ?? []).map((r) => r.id)]);
  const replaceable = data.vehicles
    .filter((v) => v.key && v.where === 'garage' && !replaced.has(v.key) && !replaced.has(`guid:${v.guid}`))
    .map((v) => ({ key: v.key!, label: v.label, where: (data.spots ?? []).find((x) => x.id === (v as { spotId?: string }).spotId)?.label ?? 'parked in a garage' }));
  const canAdd = free > 0 && vehicleRoom > 0;
  const shown = models.filter((m) => (cls === 'All' || m.class === cls || (cls === TESTED && !!m.special && PS5_TESTED.has(m.model))) && (!find || m.label.toLowerCase().includes(find.toLowerCase())));

  const toggle = (m: Model) =>
    setDraft((d) =>
      added.has(m.model) ? { ...d, garageAdd: d.garageAdd.filter((a) => a.model !== m.model) } : { ...d, garageAdd: [...d.garageAdd, { model: m.model, label: m.label, unseen: isUnseen(m) }] },
    );

  const buyable = buyable0(data);
  // Cars that can be taken out: not a character's personal car the game is tracking (the engine refuses vehicle_active).
  const removable = data.vehicles.filter((v) => v.guid && !(v.tracked && v.storage === 'personal'));
  const removing = new Set((draft.garageRemove ?? []).map((r) => r.id));
  const allRemoving = removable.length > 0 && removable.every((v) => removing.has(`guid:${v.guid}`));
  // Random cars: models the game parks in garages that the save doesn't have and that aren't picked, up to the room left.
  const fillRandom = () => {
    const pool = models.filter((m) => m.tag === 'garage_seen' && !m.owned && !added.has(m.model));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const take = pool.slice(0, Math.max(0, Math.min(free, vehicleRoom)));
    setDraft((d) => ({ ...d, garageAdd: [...d.garageAdd, ...take.map((m) => ({ model: m.model, label: m.label, unseen: isUnseen(m) }))] }));
  };
  const fullWhy =
    vehicleRoom <= 0
      ? `You have ${data.maxVehicles} vehicles, the most the phone can list. To add another, untick one you picked, or sell a car in the game, save, and copy your saves again.`
      : buyable.length
        ? 'Every garage spot is taken. Pick a garage under “Get more garage space” above for more spots, or untick a car you picked.'
        : 'Every garage spot is taken and there are no more garages to add. Sell a car in the game, save, and copy your saves again.';

  return (
    <div className="flex flex-col gap-10">
      <Section
        title="Your vehicles"
        note={`${data.vehicles.length} of ${data.maxVehicles} vehicles (the most the phone lists). ${Math.max(0, free)} free garage spot${free === 1 ? '' : 's'} for new cars.`}
        action={
          removable.length > 1 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  garageRemove: allRemoving
                    ? (d.garageRemove ?? []).filter((r) => !removable.some((v) => r.id === `guid:${v.guid}`))
                    : [...(d.garageRemove ?? []).filter((r) => !removable.some((v) => r.id === `guid:${v.guid}`)), ...removable.map((v) => ({ id: `guid:${v.guid}`, label: v.label }))],
                }))
              }
            >
              {allRemoving ? 'Keep them all' : `Remove all ${removable.length}`}
            </Button>
          ) : undefined
        }
      >
        {data.vehicles.length === 0 ? (
          <p className="text-[14px] text-muted-foreground">No vehicles yet.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.vehicles.map((v, i) => {
              const m = modelOf(v);
              return (
              <li key={(v.key ?? v.model ?? v.label) + i} className="flex flex-col gap-3 rounded-2xl border border-line bg-tint/[0.03] p-3">
                <VehicleArt src={picOf(v, m)} label={v.label} cls={m?.class} />
                <div className="flex flex-col gap-2 px-1 pb-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-heading text-[15.5px] font-semibold">{v.label}</span>
                  </span>
                  <span className="text-[12.5px] text-muted-foreground">{WHERE[v.where] ?? v.where}</span>
                  {v.plateEdit && v.key && (
                    <Plate
                      plate={draft.plates[v.key]?.to ?? v.plate ?? ''}
                      original={v.plate ?? ''}
                      onChange={(to) =>
                        setDraft((d) => {
                          const plates = { ...d.plates };
                          const norm = (s: string) => s.trim().replace(/\s+/g, ' ');
                          if (!to || norm(to) === norm(v.plate ?? '')) delete plates[v.key!];
                          else plates[v.key!] = { key: v.key!, from: v.plate ?? '', to, label: v.label };
                          return { ...d, plates };
                        })
                      }
                    />
                  )}
                  {!v.plateEdit && v.plateWhy && PLATE_WHY[v.plateWhy] && (
                    <Explain why={PLATE_WHY[v.plateWhy]} className="self-start">
                      <span className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground">
                        <Lock className="size-3.5" strokeWidth={2} aria-hidden="true" />
                        {v.plate ? `Plate ${v.plate.replace(/\s+/g, ' ')} can’t be changed here` : 'Plate can’t be changed here'}
                      </span>
                    </Explain>
                  )}
                  {!safe && v.upgradeEdit && !!v.upgrades?.canAdd.length && v.key && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[12px] text-muted-foreground">Upgrades:</span>
                      {v.upgrades.canAdd.map((u) => {
                        const k = v.key!;
                        const on = !!draft.garageUpgrades?.[k]?.add.includes(u);
                        return (
                          <button
                            key={u}
                            type="button"
                            aria-pressed={on}
                            onClick={() =>
                              setDraft((d) => {
                                const cur = d.garageUpgrades?.[k]?.add ?? [];
                                const add = on ? cur.filter((x) => x !== u) : [...cur, u];
                                return { ...d, garageUpgrades: { ...d.garageUpgrades, [k]: { key: k, label: v.label, add } } };
                              })
                            }
                            className={cn('h-7 rounded-lg px-2.5 text-[12px] capitalize', on ? 'bg-primary text-primary-foreground' : 'bg-tint/[0.06] text-muted-foreground hover:text-foreground')}
                          >
                            {u}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {v.trackerKind && v.key && (
                    <TrackerRow
                      kind={v.trackerKind}
                      can={!!v.trackerEdit && (!v.trackerExp || !safe)}
                      why={!v.trackerEdit ? (TRACKER_WHY[v.trackerWhy ?? ''] ?? 'Its tracker can’t be taken out here.') : v.trackerExp && safe ? TRACKER_WHY.parking : undefined}
                      exp={!!v.trackerExp}
                      on={!!draft.garageUntrack?.some((u) => u.key === v.key)}
                      onToggle={() =>
                        setDraft((d) => {
                          const cur = d.garageUntrack ?? [];
                          const has = cur.some((u) => u.key === v.key);
                          return { ...d, garageUntrack: has ? cur.filter((u) => u.key !== v.key) : [...cur, { key: v.key!, label: v.label, ...(v.trackerExp ? { exp: true } : {}) }] };
                        })
                      }
                    />
                  )}
                  {v.key && (v.sirenEdit || v.specEdit) && <PoliceCar v={v} data={data.sirens} draft={draft} setDraft={setDraft} safe={safe} />}
                  {v.key && v.where === 'garage' && <ShareCar file={slot.file} carKey={v.key} label={v.label} can={v.shareable !== false} why={v.shareWhy} />}
                  {v.guid && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => {
                          const id = `guid:${v.guid}`;
                          const cur = d.garageRemove ?? [];
                          return { ...d, garageRemove: cur.some((r) => r.id === id) ? cur.filter((r) => r.id !== id) : [...cur, { id, label: v.label }] };
                        })
                      }
                      className={cn(
                        'self-start rounded-lg px-2.5 py-1 text-[12px] transition-colors',
                        draft.garageRemove?.some((r) => r.id === `guid:${v.guid}`) ? 'bg-bad/15 text-bad' : 'text-muted-foreground hover:bg-tint/[0.06] hover:text-foreground',
                      )}
                    >
                      {draft.garageRemove?.some((r) => r.id === `guid:${v.guid}`) ? 'Will be removed · undo' : 'Remove this car'}
                    </button>
                  )}
                </div>
              </li>
              );
            })}
          </ul>
        )}
        {data.tracker?.state === 'available' && (
          <PickRow
            title="Unlock tracker removal at mod shops"
            note="Writes what Randy’s optional mission “¡Dale Mamba!” writes when it unlocks removing advanced trackers, so a mod shop will take a car with one before you’ve played it. Experimental, tested on a PS5 on a Chapter 3 save. Whether Randy still offers the mission afterwards isn’t known."
            on={!!draft.garageTracker}
            disabled={safe}
            why="Turn on Experimental features at the top to use this."
            onToggle={() => setDraft((d) => ({ ...d, garageTracker: d.garageTracker ? undefined : true }))}
          />
        )}
        {!!data.untag?.count && (
          <PickRow
            title={`Clear the red tag on ${data.untag.count} added car${data.untag.count === 1 ? '' : 's'}`}
            note="Cars an editor added can show a red tag that stops them being customised. This clears that one flag, the likeliest cause. Experimental: not tested on a PS5 yet."
            on={!!draft.garageUntag}
            disabled={safe}
            why="Turn on Experimental features at the top to use this."
            onToggle={() => setDraft((d) => ({ ...d, garageUntag: d.garageUntag ? undefined : true }))}
          />
        )}
      </Section>

      <ModShop
        cars={data.vehicles}
        catalogue={data.mods}
        draft={draft}
        setDraft={setDraft}
        safe={safe}
        thumb={(c) => <VehicleArt src={picOf(c as Vehicle, modelOf(c as Vehicle))} label={c.label} cls={modelOf(c as Vehicle)?.class} />}
        whereText={(c) => {
          const p = c.property ? data.properties.find((x) => x.id === c.property) : null;
          return p ? `${p.label}${c.spot != null ? ` · Spot ${c.spot + 1}` : ''}` : (WHERE[c.where] ?? c.where);
        }}
      />

      {buyable.length > 0 && (
        <Section
          title="Get more garage space"
          note={`New cars need an empty garage spot, and you have ${Math.max(0, free)}. Each garage below is added to your save as if you'd bought it, for $0, with its spots ready for the cars you pick further down. Your money isn't touched.`}
        >
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {buyable.map((p) => {
              const on = draft.garageGive.some((g) => g.id === p.id);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        garageGive: on ? d.garageGive.filter((g) => g.id !== p.id) : [...d.garageGive, { id: p.id, label: p.label }],
                      }))
                    }
                    className={cn(
                      'flex h-14 w-full items-center gap-3 rounded-xl border px-4 text-left text-[14px] transition-colors',
                      on ? 'border-primary/60 bg-select-soft' : 'border-line bg-tint/[0.03] hover:border-line-strong',
                    )}
                  >
                    <Warehouse className={cn('size-5 shrink-0', on ? 'text-primary' : 'text-muted-foreground')} strokeWidth={1.75} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{p.label}</span>
                      {spotsOf(p) > 0 && <span className="text-[12px] text-muted-foreground">+{spotsOf(p)} spots</span>}
                    </span>
                    {on ? <Check className="size-4 text-primary" strokeWidth={2.5} /> : <Plus className="size-4 text-muted-foreground" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <Section
        title="Add vehicles"
        note={
          `${models.length} vehicles the game parks in a garage itself, plus the Rhino, Brigade and '20 Marshall, which a PS5 has shown working. Police, emergency and military vehicles aren't offered: no game-written garage holds one, and they can crash the game. Planes, boats, trains and trailers can't leave a car garage.`
        }
        action={<SearchBox value={find} onChange={setFind} placeholder="Search vehicles" />}
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="sm" disabled={!canAdd} onClick={fillRandom}>
            <Shuffle className="size-4" />
            Fill {Math.max(0, Math.min(free, vehicleRoom))} free spot{Math.min(free, vehicleRoom) === 1 ? '' : 's'} with random cars
          </Button>
          <span className="text-[13px] text-muted-foreground">Only cars the game parks in garages, and none you have.</span>
        </div>
        <Chips label="Class" value={cls} onChange={setCls} options={classes.map((c) => ({ value: c, label: c }))} />
        {!canAdd && <p className="rounded-xl bg-warn-soft px-4 py-3 text-[14px] leading-relaxed text-warn">{fullWhy}</p>}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {shown.map((m) => {
            const on = added.has(m.model);
            return (
              <li key={m.model} className="flex flex-col">
                <Explain why={!on && !canAdd ? fullWhy : undefined}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={!on && !canAdd}
                  onClick={() => toggle(m)}
                  className={cn(
                    'group flex w-full flex-col gap-2 rounded-2xl border p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50',
                    on ? 'border-primary/60 bg-select-soft' : 'card-3d border-line bg-tint/[0.03] hover:border-line-strong',
                  )}
                >
                  <div className="relative">
                    <VehicleArt src={vehiclePic(art, m.name, m.model, m.label)} label={m.label} cls={m.class} />
                    <span
                      className={cn(
                        'absolute top-2 right-2 grid size-7 place-items-center rounded-full',
                        on ? 'bg-primary text-primary-foreground' : 'bg-background/75 text-foreground/80 group-hover:text-foreground',
                      )}
                    >
                      {on ? <Check className="size-4" strokeWidth={2.5} /> : <Plus className="size-4" />}
                    </span>
                  </div>
                  <span className="flex flex-col gap-0.5 px-1 pb-1">
                    <span className="truncate text-[14px] font-medium">{m.label}</span>
                    <span className="flex items-center gap-2 text-[12px] text-muted-foreground">
                      {m.class}
                      {m.owned && ' · you have one'}
                    </span>
                  </span>
                </button>
                </Explain>
                {m.special ? (
                  <Explain
                    why={
                      PS5_TESTED.has(m.model)
                        ? 'A special vehicle with a real garage record behind it. A PS5 has shown it parked and delivered after this edit.'
                        : 'A special vehicle with a real garage record behind it, the same way the tested Rhino is added. Not seen on a PS5 yet.'
                    }
                    className="mt-1.5 self-start"
                  >
                    <ExperimentalTag label={PS5_TESTED.has(m.model) ? 'Special, tested on PS5' : 'Special, untested'} />
                  </Explain>
                ) : (
                  m.tag !== 'garage_seen' && (
                    <Explain why={spawnWhy(m)} className="mt-1.5 self-start">
                      <ExperimentalTag label="May not spawn" />
                    </Explain>
                  )
                )}
              </li>
            );
          })}
        </ul>
        {shown.length === 0 && <p className="text-[13px] text-muted-foreground">No vehicle matches that search.</p>}
      </Section>

      {!!data.standouts?.length && (
        <Standouts
          list={data.standouts}
          spots={data.spots ?? []}
          properties={data.properties}
          catalogue={data.catalogue}
          draft={draft}
          setDraft={setDraft}
          safe={safe}
          art={art}
          room={Math.min(vehicleRoom, free)}
        />
      )}

      <CallVehicles
        catalogue={data.catalogue}
        standouts={(data.standouts ?? []).filter((x) => x.called)}
        slotDefault={data.slotDefault ?? null}
        crashWarn={data.crashWarnText ?? null}
        spots={shareSpots}
        room={Math.min(vehicleRoom, free)}
        draft={draft}
        setDraft={setDraft}
        safe={safe}
        art={art}
      />

      <ImportSharedCar file={slot.file} spots={shareSpots} cars={replaceable} draft={draft} setDraft={setDraft} safe={safe} room={Math.min(vehicleRoom, free)} adds={draft.garageAdd.length} />
    </div>
  );
}

/** A parked car's tracker, and the button that takes it out (engine garage.py TRACKERS, tested on a PS5). */
function TrackerRow({ kind, can, why, exp, on, onToggle }: { kind: 'advanced' | 'integrated'; can: boolean; why?: string; exp: boolean; on: boolean; onToggle: () => void }) {
  const name = kind === 'advanced' ? 'Advanced tracker' : 'Standard tracker';
  if (!can)
    return (
      <Explain why={why} className="self-start">
        <span className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground">
          <Lock className="size-3.5" strokeWidth={2} aria-hidden="true" />
          {name}: can’t be taken out here
        </span>
      </Explain>
    );
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-pressed={on}
        onClick={onToggle}
        title="A mod shop can refuse a car with a tracker. Taking it out let mod shops take the car on a PS5."
        className={cn('rounded-lg px-2.5 py-1 text-[12px] transition-colors', on ? 'bg-primary/15 text-primary' : 'bg-tint/[0.06] text-muted-foreground hover:text-foreground')}
      >
        {on ? `${name} will be taken out · undo` : `Remove ${name.toLowerCase()}`}
      </button>
      {exp && <ExperimentalTag label="Safehouse parking: not tested" />}
    </span>
  );
}

/** A lucide icon for each of the engine's vehicle classes, for vehicles the engine has no picture of. */
const CLASS_ICON: [RegExp, LucideIcon][] = [
  [/aircraft|heli|plane/i, Plane],
  [/water|boat/i, Sailboat],
  [/bike|motor/i, Bike],
  [/train/i, TrainFront],
  [/trailer/i, Container],
  [/industrial/i, Construction],
  [/utility|agri|tractor/i, Tractor],
  [/military|police/i, Shield],
  [/emergency/i, Ambulance],
  [/transport|bus/i, Bus],
  [/truck|van|pickup/i, Truck],
  [/unclassified/i, Accessibility],
  [/suv|off-road|land/i, CarFront],
];
const iconFor = (cls?: string) => CLASS_ICON.find(([re]) => cls && re.test(cls))?.[1] ?? Car;

/**
 * A vehicle's picture from the engine's art. For the few it has none of, a designed card in its place: the class icon
 * over a soft coral wash, with the vehicle's class, so the grid stays even and nothing looks missing.
 */
function VehicleArt({ src, label, cls }: { src: string | null; label: string; cls?: string }) {
  if (src)
    return (
      <div className="grid aspect-[16/9] w-full place-items-center overflow-hidden rounded-xl bg-[radial-gradient(ellipse_at_center,rgb(255_255_255/0.08),transparent_70%)]">
        <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-contain p-1" />
      </div>
    );
  const Icon = iconFor(cls);
  return (
    <div
      role="img"
      aria-label={cls ? `${label}, ${cls}` : label}
      className="relative grid aspect-[16/9] w-full place-items-center overflow-hidden rounded-xl bg-[radial-gradient(120%_90%_at_15%_0%,var(--glow),transparent_60%),linear-gradient(160deg,rgb(255_255_255/0.06),rgb(255_255_255/0.015))] ring-1 ring-tint/[0.06] ring-inset"
    >
      <Icon aria-hidden="true" className="absolute -right-3 -bottom-4 size-24 text-tint/[0.04]" strokeWidth={1.25} />
      <span className="flex min-w-0 flex-col items-center gap-1.5 px-3 text-center">
        <span className="grid size-10 place-items-center rounded-full bg-tint/[0.07] ring-1 ring-tint/10">
          <Icon aria-hidden="true" className="size-5 text-primary/90" strokeWidth={1.6} />
        </span>
        <span className="line-clamp-1 font-heading text-[13.5px] font-semibold text-foreground/85">{label}</span>
        {cls && <span className="text-[10.5px] font-medium tracking-[0.14em] text-muted-foreground uppercase">{cls}</span>}
      </span>
    </div>
  );
}

/**
 * A Leonida number plate, editable. The game draws 8 positions: up to 3 letters or numbers, the state emblem,
 * up to 3 more (the engine checks the same rules and refuses anything else).
 */
function Plate({ plate, original, onChange }: { plate: string; original: string; onChange: (v: string) => void }) {
  const [a0, b0] = plate.trim().split(/\s+/);
  const [a, setA] = useState(a0 ?? '');
  const [b, setB] = useState(b0 ?? '');
  const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
  const commit = (x: string, y: string) => onChange(x ? (y ? `${x} ${y}` : x) : '');
  const changed = `${a} ${b}`.trim() !== original.trim().replace(/\s+/g, ' ');
  const input = 'w-[3.4ch] bg-transparent text-center font-mono text-[20px] font-bold tracking-[0.08em] text-[#14315e] uppercase outline-none placeholder:text-[#14315e]/30';
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between text-[12px] text-muted-foreground">
        Number plate
        {changed && <span className="text-primary">changed</span>}
      </span>
      <div
        className="relative flex h-[58px] w-[190px] flex-col items-center justify-end rounded-lg border-2 border-[#c9c2b3] bg-gradient-to-b from-[#fbf8f1] to-[#ebe4d5] pb-1 shadow-[inset_0_1px_0_white,0_6px_14px_-6px_rgb(0_0_0/0.6)] focus-within:ring-2 focus-within:ring-primary"
        aria-label="Number plate"
      >
        <span className="absolute top-1 text-[9px] font-bold tracking-[0.32em] text-[#c2410c]">LEONIDA</span>
        <span className="flex items-center gap-2">
          <input aria-label="Plate, left half (up to 3)" value={a} placeholder="ABC" maxLength={3} onChange={(e) => { const v = clean(e.target.value); setA(v); commit(v, b); }} className={input} />
          <span className="grid size-[18px] place-items-center rounded-full bg-gradient-to-br from-[#f59e0b] to-[#ea580c] shadow-sm" aria-hidden="true">
            <span className="size-2 rounded-full bg-[#fef3c7]" />
          </span>
          <input aria-label="Plate, right half (up to 3)" value={b} placeholder="123" maxLength={3} onChange={(e) => { const v = clean(e.target.value); setB(v); commit(a, v); }} className={input} />
        </span>
      </div>
      <span className="text-[11.5px] text-muted-foreground">Up to 3 letters or numbers each side.</span>
    </div>
  );
}
