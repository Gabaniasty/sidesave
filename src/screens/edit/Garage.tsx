import { Car, Check, Plus, Warehouse } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Tag } from '../../components/ui';
import { vehiclePic, vehiclePicByLabel } from '../../lib/art';
import { cn } from '../../lib/cn';
import { useLoad } from '../../lib/engine';
import { q } from '../../lib/sg';
import { Chips, Loading, SearchBox, Section, Unavailable, type TabProps } from './common';

type Model = { model: string; name: string; label: string; class: string; tag: string; seen?: boolean; edition?: boolean; owned?: boolean; donor?: unknown };
type Vehicle = { model: string | null; label: string; where: string; key: string | null; plate: string | null; plateEdit: boolean };
type Property = { id: string; kind: string; label: string; name: string; owned: boolean; experimental: boolean };
type GarageData = {
  vehicles: Vehicle[];
  freeSpots: number;
  properties: Property[];
  catalogue: Model[];
  maxVehicles: number;
  problem: string | null;
};

const spotsOf = (p: Property | undefined) => Number(p?.name?.match(/garage_0?(\d+)/)?.[1] ?? 0);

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
    return data.catalogue.filter((m) => !m.edition && (!safe || m.tag === 'garage_seen'));
  }, [data, safe]);
  const classes = useMemo(() => ['All', ...Array.from(new Set(models.map((m) => m.class))).sort()], [models]);

  // A parked car's picture: its model in the catalogue (by id or name), else the picture with the same name.
  const picFor = useMemo(() => {
    const byModel = new Map<string, Model>();
    for (const m of data?.catalogue ?? []) {
      byModel.set(m.model, m);
      if (m.name) byModel.set(m.name, m);
    }
    const byLabel = new Map((data?.catalogue ?? []).map((m) => [m.label.toLowerCase(), m]));
    return (v: Vehicle) => {
      const m = (v.model && byModel.get(v.model)) || byLabel.get(v.label.toLowerCase());
      return (m && vehiclePic(art, m.name, m.model)) || vehiclePic(art, v.model ?? undefined, v.model ?? undefined) || vehiclePicByLabel(art, v.label);
    };
  }, [data, art]);

  if (loading) return <Loading />;
  if (error || !data) return <Unavailable why={error} />;
  if (data.problem) return <Unavailable why="This save's garages aren't laid out the way the editor expects, so they're left alone." />;

  const added = new Set(draft.garageAdd.map((a) => a.model));
  const extraSpots = draft.garageGive.reduce((n, g) => n + spotsOf(data.properties.find((p) => p.id === g.id)), 0);
  const free = data.freeSpots + extraSpots - draft.garageAdd.length;
  const vehicleRoom = data.maxVehicles - data.vehicles.length - draft.garageAdd.length;
  const canAdd = free > 0 && vehicleRoom > 0;
  const shown = models.filter((m) => (cls === 'All' || m.class === cls) && (!find || m.label.toLowerCase().includes(find.toLowerCase())));

  const toggle = (m: Model) =>
    setDraft((d) =>
      added.has(m.model) ? { ...d, garageAdd: d.garageAdd.filter((a) => a.model !== m.model) } : { ...d, garageAdd: [...d.garageAdd, { model: m.model, label: m.label }] },
    );

  const buyable = data.properties.filter((p) => !p.owned && (p.kind === 'garage' || p.kind === 'edition') && !p.experimental);

  return (
    <div className="flex flex-col gap-10">
      <Section
        title="Your vehicles"
        note={`${data.vehicles.length} of ${data.maxVehicles} vehicles (the most the phone lists). ${Math.max(0, free)} free garage spot${free === 1 ? '' : 's'} for new cars.`}
      >
        {data.vehicles.length === 0 ? (
          <p className="text-[14px] text-muted-foreground">No vehicles yet.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.vehicles.map((v, i) => (
              <li key={(v.key ?? v.model ?? v.label) + i} className="flex flex-col gap-3 rounded-2xl border border-line bg-white/[0.03] p-3">
                <Pic src={picFor(v)} />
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
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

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
                      on ? 'border-primary/60 bg-select-soft' : 'border-line bg-white/[0.03] hover:border-line-strong',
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
          safe
            ? `${models.length} vehicles the game is known to park in a garage. Turn off "Only PS5-tested edits" to see all ${data.catalogue.filter((m) => !m.edition).length}, including aircraft and boats that may not appear.`
            : `All ${models.length} vehicles. Ones marked "May not spawn" have never been seen in a game-written garage.`
        }
        action={<SearchBox value={find} onChange={setFind} placeholder="Search vehicles" />}
      >
        <Chips label="Class" value={cls} onChange={setCls} options={classes.map((c) => ({ value: c, label: c }))} />
        {!canAdd && (
          <p className="rounded-xl bg-warn-soft px-4 py-3 text-[14px] text-warn">
            {vehicleRoom <= 0 ? 'The phone lists 40 vehicles at most.' : 'No free garage spots left. Add a garage above.'}
          </p>
        )}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {shown.map((m) => {
            const on = added.has(m.model);
            return (
              <li key={m.model}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={!on && !canAdd}
                  onClick={() => toggle(m)}
                  className={cn(
                    'group flex w-full flex-col gap-2 rounded-2xl border p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50',
                    on ? 'border-primary/60 bg-select-soft' : 'border-line bg-white/[0.03] hover:border-line-strong',
                  )}
                >
                  <div className="relative">
                    <Pic src={vehiclePic(art, m.name, m.model) ?? vehiclePicByLabel(art, m.label)} />
                    <span
                      className={cn(
                        'absolute top-2 right-2 grid size-7 place-items-center rounded-full',
                        on ? 'bg-primary text-primary-foreground' : 'bg-black/60 text-foreground/80 group-hover:text-foreground',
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
                      {m.tag !== 'garage_seen' && <Tag tone="warn">May not spawn</Tag>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {shown.length === 0 && <p className="text-[13px] text-muted-foreground">No vehicle matches that search.</p>}
      </Section>
    </div>
  );
}

function Pic({ src }: { src: string | null }) {
  return (
    <div className="grid aspect-[16/9] w-full place-items-center overflow-hidden rounded-xl bg-[radial-gradient(ellipse_at_center,rgb(255_255_255/0.08),transparent_70%)]">
      {src ? (
        <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-contain p-1" />
      ) : (
        <Car className="size-7 text-muted-foreground" strokeWidth={1.5} />
      )}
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
