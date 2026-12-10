import {
  Accessibility, Ambulance, Bike, Bus, Car, CarFront, Check, Construction, Container, Gauge, Lock, Plane, Plus, Sailboat, Shield, TrainFront, Tractor, Truck,
  Shuffle, Warehouse, type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui';
import { Callout, Chip } from '../../kit/Page';
import { pop, rise, stagger } from '../../kit/motion';
import { vehiclePic } from '../../lib/art';
import { cn } from '../../lib/cn';
import { lines, pickedSpots } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { q } from '../../lib/sg';
import { ModShop, type ModCar, type ModsCatalogue } from './ModShop';
import { Standouts, type Spot, type Standout } from './Standouts';
import { ImportSharedCar, ShareCar, vsSay } from './VehicleShare';
import { PoliceCar, policeShown, type PoliceCarInfo, type SirenData } from './PoliceCar';
import { CallVehicles } from './CallVehicles';
import { Chips, ExperimentalTag, Explain, Group, List, ListRow, Loading, MoreOptions, NowAfter, PickRow, QuickCard, QuickPicks, SearchBox, Unavailable, Why, type TabProps } from './common';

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
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** Which cars "Fill my garage" added, per save, for this session: turning the pick off takes out only those. */
const FILLED = new Map<string, string[]>();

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
    return (v: { model: string | null; label: string }) => (v.model && byModel.get(v.model)) || byLabel.get(v.label.toLowerCase()) || null;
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
  const picOf = (v: { model: string | null; label: string }, m: Model | null) => (m && vehiclePic(art, m.name, m.model, m.label)) || vehiclePic(art, v.model, v.model, v.label);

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
  const room = Math.max(0, Math.min(free, vehicleRoom));

  // "Fill my garage": models the game parks in garages that the save doesn't have and that aren't picked, up to the room
  // left, at random. Turning it off takes out the ones it added.
  const pool = models.filter((m) => m.tag === 'garage_seen' && !m.owned && !added.has(m.model));
  const filledAll = FILLED.get(slot.file) ?? [];
  const filled = filledAll.filter((x) => added.has(x));
  const fillOn = filled.length > 0 && filled.length === filledAll.length;
  const fillRandom = () => {
    const pick = [...pool];
    for (let i = pick.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pick[i], pick[j]] = [pick[j], pick[i]];
    }
    const take = pick.slice(0, Math.max(0, Math.min(free, vehicleRoom)));
    FILLED.set(slot.file, [...filled, ...take.map((m) => m.model)]);
    setDraft((d) => ({ ...d, garageAdd: [...d.garageAdd, ...take.map((m) => ({ model: m.model, label: m.label, unseen: isUnseen(m) }))] }));
  };
  const unfill = () => {
    const out = new Set(filledAll);
    FILLED.delete(slot.file);
    setDraft((d) => ({ ...d, garageAdd: d.garageAdd.filter((a) => !out.has(a.model)) }));
  };
  const fullWhy =
    vehicleRoom <= 0
      ? `You have ${data.maxVehicles} vehicles, the most the phone can list. To add another, untick one you picked, or sell a car in the game, save, and copy your saves again.`
      : buyable.length
        ? 'Every garage spot is taken. Pick “More garage space” above for more spots, or untick a car you picked.'
        : 'Every garage spot is taken and there are no more garages to add. Sell a car in the game, save, and copy your saves again.';
  const vehiclesNow = data.vehicles.length + draft.garageAdd.length + standoutPicks + sharedPicks;

  // "More garage space": every garage the save can still get, for $0.
  const giveIds = new Set(draft.garageGive.map((g) => g.id));
  const giveOn = buyable.length > 0 && buyable.every((p) => giveIds.has(p.id));
  const garagesOwned = data.properties.filter((p) => p.owned && (p.kind === 'garage' || p.kind === 'edition')).length;
  const buyableSpots = buyable.reduce((n, p) => n + spotsOf(p), 0);
  const toggleGive = (p: Property) =>
    setDraft((d) => ({ ...d, garageGive: d.garageGive.some((g) => g.id === p.id) ? d.garageGive.filter((g) => g.id !== p.id) : [...d.garageGive, { id: p.id, label: p.label }] }));

  // "Every upgrade on every car": the upgrades each parked car can still take (experimental, the same picks as per car).
  const upCars = data.vehicles.filter((v) => v.key && v.upgradeEdit && !!v.upgrades?.canAdd.length);
  const upOn = !safe && upCars.length > 0 && upCars.every((v) => v.upgrades!.canAdd.every((u) => draft.garageUpgrades?.[v.key!]?.add.includes(u)));
  const upFitted = upCars.reduce((n, v) => n + (v.upgrades?.installed.length ?? 0), 0);
  const upMore = upCars.reduce((n, v) => n + (v.upgrades?.canAdd.length ?? 0), 0);
  const toggleUpAll = () =>
    setDraft((d) => {
      const all = { ...d.garageUpgrades };
      for (const v of upCars) all[v.key!] = { key: v.key!, label: v.label, add: upOn ? [] : [...v.upgrades!.canAdd] };
      return { ...d, garageUpgrades: all };
    });

  const isRemoving = (v: Vehicle) => !!draft.garageRemove?.some((r) => r.id === `guid:${v.guid}`);
  const toggleRemove = (v: Vehicle) =>
    setDraft((d) => {
      const id = `guid:${v.guid}`;
      const cur = d.garageRemove ?? [];
      return { ...d, garageRemove: cur.some((r) => r.id === id) ? cur.filter((r) => r.id !== id) : [...cur, { id, label: v.label }] };
    });

  // what sits under More options, per car
  const plateCars = data.vehicles.filter((v) => (v.plateEdit && v.key) || (!v.plateEdit && v.plateWhy && PLATE_WHY[v.plateWhy]));
  const trackerCars = data.vehicles.filter((v) => v.trackerKind && v.key);
  const upgradeCars = safe ? [] : upCars;
  const policeCars = data.vehicles.filter((v) => v.key && policeShown(v, data.sirens, safe));
  const shareCars = data.vehicles.filter((v) => v.key && v.where === 'garage');
  const fixes = data.tracker?.state === 'available' || !!data.untag?.count;
  const moreCount = [plateCars.length > 0, trackerCars.length > 0, upgradeCars.length > 0, policeCars.length > 0, shareCars.length > 0, fixes, buyable.length > 0, true, !!data.standouts?.length, true, true].filter(Boolean).length;
  const garageLines = lines(draft).filter((l) => l.group === 'Garage').length;
  const morePicked = Math.max(0, garageLines - draft.garageAdd.length - (draft.garageRemove?.length ?? 0) - draft.garageGive.length - (draft.garageUpgrades ? Object.values(draft.garageUpgrades).filter((u) => u.add.length).length : 0));
  const thumbOf = (v: { model: string | null; label: string }) => {
    const m = modelOf(v);
    return <Thumb src={picOf(v, m)} cls={m?.class} />;
  };

  return (
    <motion.div variants={stagger(0.06)} initial="initial" animate="enter" className="flex w-full max-w-[880px] flex-col gap-10">
      {/* 1. The picks most players come for */}
      <motion.div variants={rise}>
        <QuickPicks className="sm:[&>*:last-child:nth-child(odd)]:col-span-2">
          <QuickCard
            icon={Shuffle}
            title="Fill my garage"
            now={plural(fillOn ? vehiclesNow - filled.length : vehiclesNow, 'vehicle')}
            after={plural(vehiclesNow, 'vehicle')}
            note={
              fillOn
                ? `${plural(filled.length, 'car')} picked at random, listed under Your garage. Press again to take them out.`
                : room > 0 && pool.length
                  ? `Adds ${plural(Math.min(room, pool.length), 'car')} the game parks in garages itself, picked at random. None you already have.`
                  : undefined
            }
            on={fillOn}
            onToggle={() => (fillOn ? unfill() : fillRandom())}
            disabled={!fillOn && (!canAdd || !pool.length)}
            why={!canAdd ? fullWhy : 'Every car the game parks in garages is already yours or picked.'}
          />
          {buyable.length > 0 && (
            <QuickCard
              icon={Warehouse}
              title="More garage space"
              now={plural(garagesOwned, 'garage')}
              after={plural(garagesOwned + buyable.length, 'garage')}
              note={`Adds ${plural(buyable.length, 'garage')} as if you’d bought ${buyable.length === 1 ? 'it' : 'them'}, for $0${buyableSpots ? `, with ${plural(buyableSpots, 'more spot')} for cars` : ''}. Your money isn’t touched.`}
              on={giveOn}
              onToggle={() =>
                setDraft((d) => ({
                  ...d,
                  garageGive: giveOn ? d.garageGive.filter((g) => !buyable.some((p) => p.id === g.id)) : [...d.garageGive, ...buyable.filter((p) => !d.garageGive.some((g) => g.id === p.id)).map((p) => ({ id: p.id, label: p.label }))],
                }))
              }
            />
          )}
          {upCars.length > 0 && (
            <QuickCard
              icon={Gauge}
              title="Every upgrade on every car"
              tag={<ExperimentalTag />}
              now={plural(upFitted, 'upgrade') + ' fitted'}
              after={plural(upFitted + upMore, 'upgrade') + ' fitted'}
              note={`Fits the ${plural(upMore, 'upgrade')} your ${plural(upCars.length, 'parked car')} can still take. Not tested on a PS5 yet.`}
              on={upOn}
              onToggle={toggleUpAll}
              disabled={safe}
              why="Turn on Experimental features at the top to use this."
            />
          )}
        </QuickPicks>
      </motion.div>

      {/* 2. Your garage */}
      <motion.div variants={rise}>
        <Group
          title="Your garage"
          count={`${data.vehicles.length} of ${data.maxVehicles}`}
          note={`${plural(Math.max(0, free), 'free garage spot')} for new cars. The phone lists up to ${data.maxVehicles} vehicles.`}
          action={
            removable.length > 1 ? (
              <Button
                variant="ghost"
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
          {data.vehicles.length === 0 && draft.garageAdd.length === 0 ? (
            <p className="text-[13.5px] text-muted-foreground">No vehicles yet. Add some below.</p>
          ) : (
            <List>
              {draft.garageAdd.map((a) => {
                const m = modelOf({ model: a.model, label: a.label });
                return (
                  <ListRow
                    key={`add-${a.model}`}
                    picked
                    picture={picOf({ model: a.model, label: a.label }, m)}
                    icon={iconFor(m?.class)}
                    title={a.label}
                    tag={<Chip tone="select">Will be added</Chip>}
                    note={m?.class}
                    right={
                      <Button variant="secondary" size="sm" onClick={() => setDraft((d) => ({ ...d, garageAdd: d.garageAdd.filter((x) => x.model !== a.model) }))}>
                        Undo
                      </Button>
                    }
                  />
                );
              })}
              {data.vehicles.map((v, i) => {
                const m = modelOf(v);
                const gone = isRemoving(v);
                return (
                  <ListRow
                    key={(v.key ?? v.model ?? v.label) + i}
                    picture={picOf(v, m)}
                    icon={iconFor(m?.class)}
                    title={<span className={cn(gone && 'text-muted-foreground line-through')}>{v.label}</span>}
                    tag={gone ? <Chip tone="bad">Will be removed</Chip> : undefined}
                    note={[m?.class, WHERE[v.where] ?? v.where].filter(Boolean).join(' · ')}
                    right={
                      v.guid ? (
                        <Button variant={gone ? 'secondary' : 'ghost'} size="sm" onClick={() => toggleRemove(v)}>
                          {gone ? 'Undo' : 'Remove'}
                        </Button>
                      ) : undefined
                    }
                  />
                );
              })}
            </List>
          )}
        </Group>
      </motion.div>

      {/* 3. Add a car */}
      <motion.div variants={rise}>
        <Group
          title="Add a car"
          count={room > 0 ? `${room} can go in` : 'Full'}
          note={`${plural(models.length, 'vehicle')} the game parks in garages itself.`}
          action={<SearchBox value={find} onChange={setFind} placeholder="Search vehicles" />}
        >
          <Chips label="Class" value={cls} onChange={setCls} options={classes.map((c) => ({ value: c, label: c }))} />
          {!canAdd && (
            <Callout tone="warn" icon={Warehouse}>
              {fullWhy}
            </Callout>
          )}
          <ul className="mt-1 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {shown.map((m) => (
              <AddCard key={m.model} m={m} on={added.has(m.model)} canAdd={canAdd} fullWhy={fullWhy} pic={vehiclePic(art, m.name, m.model, m.label)} onToggle={() => toggle(m)} />
            ))}
          </ul>
          {shown.length === 0 && <p className="text-[13.5px] text-muted-foreground">No vehicle matches that search.</p>}
          <Why>
            Plus the Rhino, Brigade and ’20 Marshall, which a PS5 has shown working. Police, emergency and military vehicles aren’t offered: no game-written garage holds one, and they can crash the
            game. Planes, boats, trains and trailers can’t leave a car garage.
          </Why>
        </Group>
      </motion.div>

      {/* 4. Everything else */}
      <motion.div variants={rise}>
        <MoreOptions id="garage" count={moreCount} picked={morePicked}>
          <div className="flex flex-col gap-10">
            {plateCars.length > 0 && (
              <Group title="Number plates" note="A new Leonida plate for a car parked in a garage spot.">
                <List>
                  {plateCars.map((v, i) => {
                    const to = v.key ? draft.plates[v.key]?.to : undefined;
                    if (v.plateEdit && v.key)
                      return (
                        <CarRow key={(v.key ?? v.label) + i} thumb={thumbOf(v)} title={v.label} picked={!!to}>
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <NowAfter now={v.plate ? v.plate.replace(/\s+/g, ' ') : 'No plate'} after={to} />
                            <Plate
                              plate={to ?? v.plate ?? ''}
                              original={v.plate ?? ''}
                              onChange={(next) =>
                                setDraft((d) => {
                                  const plates = { ...d.plates };
                                  const norm = (s: string) => s.trim().replace(/\s+/g, ' ');
                                  if (!next || norm(next) === norm(v.plate ?? '')) delete plates[v.key!];
                                  else plates[v.key!] = { key: v.key!, from: v.plate ?? '', to: next, label: v.label };
                                  return { ...d, plates };
                                })
                              }
                            />
                          </div>
                        </CarRow>
                      );
                    return (
                      <CarRow key={(v.key ?? v.label) + i} thumb={thumbOf(v)} title={v.label} right={<Locked>{v.plate ? v.plate.replace(/\s+/g, ' ') : 'No plate'}</Locked>}>
                        <p className="text-[13px] leading-relaxed text-muted-foreground">{PLATE_WHY[v.plateWhy!]}</p>
                      </CarRow>
                    );
                  })}
                </List>
              </Group>
            )}

            {trackerCars.length > 0 && (
              <Group title="Trackers" note="A mod shop can refuse a car with a tracker. Taking it out let mod shops take the car on a PS5.">
                <List>
                  {trackerCars.map((v, i) => {
                    const can = !!v.trackerEdit && (!v.trackerExp || !safe);
                    const why = !v.trackerEdit ? (TRACKER_WHY[v.trackerWhy ?? ''] ?? 'Its tracker can’t be taken out here.') : v.trackerExp && safe ? TRACKER_WHY.parking : undefined;
                    const on = !!draft.garageUntrack?.some((u) => u.key === v.key);
                    const name = v.trackerKind === 'advanced' ? 'Advanced tracker' : 'Standard tracker';
                    return (
                      <CarRow
                        key={(v.key ?? v.label) + i}
                        thumb={thumbOf(v)}
                        title={v.label}
                        tag={can && v.trackerExp ? <ExperimentalTag label="Safehouse parking: not tested" /> : undefined}
                        picked={on}
                        right={
                          can ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              aria-pressed={on}
                              onClick={() =>
                                setDraft((d) => {
                                  const cur = d.garageUntrack ?? [];
                                  const has = cur.some((u) => u.key === v.key);
                                  return { ...d, garageUntrack: has ? cur.filter((u) => u.key !== v.key) : [...cur, { key: v.key!, label: v.label, ...(v.trackerExp ? { exp: true } : {}) }] };
                                })
                              }
                            >
                              {on ? 'Undo' : 'Take it out'}
                            </Button>
                          ) : (
                            <Locked>Stays</Locked>
                          )
                        }
                      >
                        <NowAfter now={name} after={on ? 'No tracker' : undefined} />
                        {!can && why && <p className="text-[13px] leading-relaxed text-muted-foreground">{why}</p>}
                      </CarRow>
                    );
                  })}
                </List>
              </Group>
            )}

            {fixes && (
              <Group title="Garage fixes" note="For when the game won’t let a mod shop work on a car.">
                <List className="px-5 py-2">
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
                      title={`Clear the red tag on ${plural(data.untag.count, 'added car')}`}
                      note="Cars an editor added can show a red tag that stops them being customised. This clears that one flag, the likeliest cause. Experimental: not tested on a PS5 yet."
                      on={!!draft.garageUntag}
                      disabled={safe}
                      why="Turn on Experimental features at the top to use this."
                      onToggle={() => setDraft((d) => ({ ...d, garageUntag: d.garageUntag ? undefined : true }))}
                    />
                  )}
                </List>
              </Group>
            )}

            {upgradeCars.length > 0 && (
              <Group title="Upgrades, car by car" action={<ExperimentalTag />} note="Pick the upgrades to fit on each parked car. Not tested on a PS5 yet.">
                <List>
                  {upgradeCars.map((v, i) => {
                    const k = v.key!;
                    const picked = draft.garageUpgrades?.[k]?.add ?? [];
                    return (
                      <CarRow key={k + i} thumb={thumbOf(v)} title={v.label} picked={picked.length > 0}>
                        <div className="flex flex-wrap gap-1.5">
                          {v.upgrades!.canAdd.map((u) => {
                            const on = picked.includes(u);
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
                                className={cn(
                                  'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] capitalize transition-colors duration-200',
                                  on ? 'border-transparent bg-select-soft font-medium text-select' : 'border-line text-muted-foreground hover:border-line-strong hover:text-foreground',
                                )}
                              >
                                {on ? <Check className="size-3.5" strokeWidth={2.5} /> : <Plus className="size-3.5" />}
                                {u}
                              </button>
                            );
                          })}
                        </div>
                      </CarRow>
                    );
                  })}
                </List>
              </Group>
            )}

            {policeCars.length > 0 && (
              <Group title="Police lights and siren" note="For police cars parked in a garage: the roof light bar, the livery, the light pattern and the police spec.">
                <List>
                  {policeCars.map((v, i) => (
                    <CarRow key={(v.key ?? v.label) + i} thumb={thumbOf(v)} title={v.label} picked={!!(v.key && (draft.garageSirens?.[v.key] || draft.garageSpecs?.[v.key]))}>
                      <PoliceCar v={v} data={data.sirens} draft={draft} setDraft={setDraft} safe={safe} />
                    </CarRow>
                  ))}
                </List>
              </Group>
            )}

            {shareCars.length > 0 && (
              <Group title="Share a car" note="A code to paste in a chat, or a vehicle file, so a friend can import the car. Nothing in your save changes.">
                <List>
                  {shareCars.map((v, i) => (
                    <CarRow
                      key={(v.key ?? v.label) + i}
                      thumb={thumbOf(v)}
                      title={v.label}
                      right={v.shareable !== false ? <ShareCar file={slot.file} carKey={v.key!} label={v.label} can why={v.shareWhy} /> : <Locked>Can’t be shared</Locked>}
                    >
                      {v.shareable === false && v.shareWhy && <p className="text-[13px] leading-relaxed text-muted-foreground">{vsSay(v.shareWhy)}</p>}
                    </CarRow>
                  ))}
                </List>
              </Group>
            )}

            {buyable.length > 0 && (
              <Group title="Get more garage space" note={`New cars need an empty garage spot, and you have ${Math.max(0, free)}. Each garage is added as if you’d bought it, for $0. Your money isn’t touched.`}>
                <List>
                  {buyable.map((p) => {
                    const on = giveIds.has(p.id);
                    return (
                      <ListRow
                        key={p.id}
                        icon={Warehouse}
                        picked={on}
                        title={p.label}
                        note={spotsOf(p) > 0 ? `${plural(spotsOf(p), 'spot')} for cars` : undefined}
                        right={<AddButton on={on} onClick={() => toggleGive(p)} label={p.label} />}
                      />
                    );
                  })}
                </List>
              </Group>
            )}

            <ModShop
              cars={data.vehicles}
              catalogue={data.mods}
              draft={draft}
              setDraft={setDraft}
              safe={safe}
              thumb={(c) => thumbOf(c as Vehicle)}
              whereText={(c) => {
                const p = c.property ? data.properties.find((x) => x.id === c.property) : null;
                return p ? `${p.label}${c.spot != null ? ` · Spot ${c.spot + 1}` : ''}` : (WHERE[c.where] ?? c.where);
              }}
            />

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
        </MoreOptions>
      </motion.div>
    </motion.div>
  );
}

/** One car of the "Add a car" grid: a large picture, its name and class, and Add, which turns into Added ✓. */
function AddCard({ m, on, canAdd, fullWhy, pic, onToggle }: { m: Model; on: boolean; canAdd: boolean; fullWhy: string; pic: string | null; onToggle: () => void }) {
  const special = m.special
    ? {
        label: PS5_TESTED.has(m.model) ? 'Special, tested on PS5' : 'Special, untested',
        why: PS5_TESTED.has(m.model)
          ? 'A special vehicle with a real garage record behind it. A PS5 has shown it parked and delivered after this edit.'
          : 'A special vehicle with a real garage record behind it, the same way the tested Rhino is added. Not seen on a PS5 yet.',
      }
    : m.tag !== 'garage_seen'
      ? { label: 'May not spawn', why: spawnWhy(m) }
      : null;
  return (
    <li
      className={cn(
        'flex flex-col gap-3 rounded-2xl border bg-panel p-3 transition-[border-color,box-shadow] duration-300',
        on ? 'border-primary ring-4 ring-select-soft' : 'border-line shadow-[var(--glass-shadow)] hover:border-line-strong',
      )}
    >
      <VehicleArt src={pic} label={m.label} cls={m.class} />
      <div className="flex min-w-0 flex-col gap-0.5 px-1">
        <span className="truncate text-[15px] font-medium tracking-[-0.005em]" title={m.label}>
          {m.label}
        </span>
        <span className="truncate text-[13px] text-muted-foreground">
          {m.class}
          {m.owned && ' · you have one'}
        </span>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 px-1 pb-0.5">
        <Explain why={!on && !canAdd ? fullWhy : undefined}>
          <AddButton on={on} disabled={!on && !canAdd} onClick={onToggle} label={m.label} />
        </Explain>
        {special && (
          <Explain why={special.why}>
            <ExperimentalTag label={special.label} />
          </Explain>
        )}
      </div>
    </li>
  );
}

/** Add, or Added ✓ once picked (press again to undo). */
function AddButton({ on, disabled, onClick, label }: { on: boolean; disabled?: boolean; onClick: () => void; label: string }) {
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-pressed={on}
      aria-label={on ? `Added: ${label}. Press to undo` : `Add ${label}`}
      disabled={disabled}
      onClick={onClick}
      className={cn('min-w-[92px]', on && 'border-transparent bg-select-soft text-select shadow-none hover:bg-select-soft/70')}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={on ? 'on' : 'off'} variants={pop} initial="initial" animate="enter" exit="exit" className="inline-flex items-center gap-1.5">
          {on ? <Check className="size-4" strokeWidth={2.5} /> : <Plus className="size-4" />}
          {on ? 'Added' : 'Add'}
        </motion.span>
      </AnimatePresence>
    </Button>
  );
}

/** One car in a More options list: a small picture, its name, what can be changed under it, an action at the right. */
function CarRow({ thumb, title, tag, right, picked, children }: { thumb: ReactNode; title: ReactNode; tag?: ReactNode; right?: ReactNode; picked?: boolean; children?: ReactNode }) {
  return (
    <div className={cn('flex items-start gap-4 border-b border-line px-5 py-4 transition-colors duration-300 last:border-b-0', picked && 'bg-select-soft/50')}>
      {thumb}
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
        <span className="flex flex-wrap items-center gap-2 text-[15px] font-medium tracking-[-0.005em]">
          {title}
          {tag}
        </span>
        {children}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </div>
  );
}

/** Something that can't be changed here: a lock and a word. */
function Locked({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
      <Lock className="size-3.5" strokeWidth={2} aria-hidden="true" />
      {children}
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

/** A small picture of a car for lists: the engine's art, else its class icon. */
function Thumb({ src, cls }: { src: string | null; cls?: string }) {
  const Icon = iconFor(cls);
  return (
    <span className="grid h-11 w-[72px] shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-subtle">
      {src ? <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-contain p-0.5" /> : <Icon className="size-[18px] text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />}
    </span>
  );
}

/**
 * A vehicle's picture from the engine's art. For the few it has none of, a quiet card in its place: the class icon in a
 * well with the class under it, so the grid stays even and nothing looks missing.
 */
function VehicleArt({ src, label, cls }: { src: string | null; label: string; cls?: string }) {
  if (src)
    return (
      <div className="grid aspect-[16/9] w-full place-items-center overflow-hidden rounded-xl bg-subtle">
        <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-contain p-1.5" />
      </div>
    );
  const Icon = iconFor(cls);
  return (
    <div role="img" aria-label={cls ? `${label}, ${cls}` : label} className="grid aspect-[16/9] w-full place-items-center overflow-hidden rounded-xl bg-subtle">
      <span className="flex min-w-0 flex-col items-center gap-2 px-3 text-center">
        <span className="grid size-10 place-items-center rounded-xl border border-line bg-panel text-muted-foreground">
          <Icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
        </span>
        {cls && <span className="line-clamp-1 text-[12.5px] text-faint">{cls}</span>}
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
    <div className="flex flex-col items-start gap-1.5">
      <div
        className={cn(
          'relative flex h-[58px] w-[190px] flex-col items-center justify-end rounded-lg border-2 bg-gradient-to-b from-[#fbf8f1] to-[#ebe4d5] pb-1 shadow-[var(--lift-1)] transition-[border-color] focus-within:ring-4 focus-within:ring-select-soft',
          changed ? 'border-primary/60' : 'border-[#c9c2b3]',
        )}
        aria-label="Number plate"
      >
        <span className="absolute top-1 text-[9px] font-bold tracking-[0.32em] text-[#c2410c]" aria-hidden="true">
          LEONIDA
        </span>
        <span className="flex items-center gap-2">
          <input aria-label="Plate, left half (up to 3)" value={a} placeholder="ABC" maxLength={3} onChange={(e) => { const v = clean(e.target.value); setA(v); commit(v, b); }} className={input} />
          <span className="grid size-[18px] place-items-center rounded-full bg-gradient-to-br from-[#f59e0b] to-[#ea580c] shadow-sm" aria-hidden="true">
            <span className="size-2 rounded-full bg-[#fef3c7]" />
          </span>
          <input aria-label="Plate, right half (up to 3)" value={b} placeholder="123" maxLength={3} onChange={(e) => { const v = clean(e.target.value); setB(v); commit(a, v); }} className={input} />
        </span>
      </div>
      <span className="text-[12px] text-muted-foreground">Up to 3 letters or numbers each side.</span>
    </div>
  );
}
