import { Car, Check, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Tag } from '../../components/ui';
import { vehiclePic } from '../../lib/art';
import { cn } from '../../lib/cn';
import { useLoad } from '../../lib/engine';
import { q } from '../../lib/sg';
import { Chips, Loading, SearchBox, Section, Unavailable, type TabProps } from './common';

type Model = { model: string; name: string; label: string; class: string; tag: string; seen?: boolean; edition?: boolean; owned?: boolean; donor?: unknown };
type Vehicle = { model: string; label: string; where: string; key: string | null; plate: string | null; plateEdit: boolean };
type Property = { id: string; kind: string; label: string; name: string; owned: boolean; experimental: boolean };
type GarageData = {
  vehicles: Vehicle[];
  freeSpots: number;
  properties: Property[];
  catalogue: Model[];
  maxVehicles: number;
  problem: string | null;
};

const spotsOf = (p: Property) => Number(p.name?.match(/garage_0?(\d+)/)?.[1] ?? 0);

export function Garage({ slot, draft, setDraft, safe, art }: TabProps) {
  const { data, error, loading } = useLoad<GarageData>('/api/garage' + q(slot.file));
  const [cls, setCls] = useState('All');
  const [find, setFind] = useState('');

  const models = useMemo(() => {
    if (!data) return [];
    return data.catalogue.filter((m) => !m.edition && (!safe || m.tag === 'garage_seen'));
  }, [data, safe]);
  const classes = useMemo(() => ['All', ...Array.from(new Set(models.map((m) => m.class))).sort()], [models]);

  if (loading) return <Loading />;
  if (error || !data) return <Unavailable why={error} />;
  if (data.problem) return <Unavailable why="This save's garages aren't laid out the way the editor expects, so they're left alone." />;

  const added = new Set(draft.garageAdd.map((a) => a.model));
  const extraSpots = draft.garageGive.reduce((n, g) => n + spotsOf(data.properties.find((p) => p.id === g.id)!), 0);
  const free = data.freeSpots + extraSpots - draft.garageAdd.length;
  const vehicleRoom = data.maxVehicles - data.vehicles.length - draft.garageAdd.length;
  const canAdd = free > 0 && vehicleRoom > 0;
  const shown = models
    .filter((m) => (cls === 'All' || m.class === cls) && (!find || m.label.toLowerCase().includes(find.toLowerCase())))
    .slice(0, 240);

  const toggle = (m: Model) =>
    setDraft((d) =>
      added.has(m.model) ? { ...d, garageAdd: d.garageAdd.filter((a) => a.model !== m.model) } : { ...d, garageAdd: [...d.garageAdd, { model: m.model, label: m.label }] },
    );

  const buyable = data.properties.filter((p) => !p.owned && (p.kind === 'garage' || p.kind === 'edition') && !p.experimental);

  return (
    <div className="flex flex-col gap-10">
      <Section
        title="Your garages"
        note={`${data.vehicles.length} of ${data.maxVehicles} vehicles. ${free} free spot${free === 1 ? '' : 's'} left for new cars.`}
      >
        {data.vehicles.length === 0 ? (
          <p className="text-[14px] text-muted-foreground">No vehicles parked yet.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {data.vehicles.map((v, i) => (
              <li key={(v.key ?? v.model) + i} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-2">
                <Pic src={vehiclePic(art, v.model, v.model)} />
                <div className="flex flex-col gap-1 px-1 pb-1">
                  <span className="truncate text-[14px] font-medium">{v.label}</span>
                  {v.plateEdit && v.key ? (
                    <PlateInput
                      plate={draft.plates[v.key]?.to ?? v.plate ?? ''}
                      onChange={(to) =>
                        setDraft((d) => {
                          const plates = { ...d.plates };
                          if (!to || to.replace(/\s+/g, ' ') === (v.plate ?? '').replace(/\s+/g, ' ')) delete plates[v.key!];
                          else plates[v.key!] = { key: v.key!, from: v.plate ?? '', to, label: v.label };
                          return { ...d, plates };
                        })
                      }
                    />
                  ) : (
                    <span className="text-[12px] text-muted-foreground">{v.where === 'garage' ? 'In garage' : v.where}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {buyable.length > 0 && (
        <Section title="More garages" note="Get a garage for free. Its spots become available for new cars right away.">
          <ul className="flex flex-wrap gap-2">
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
                      'flex h-10 items-center gap-2 rounded-[10px] border px-3 text-[14px] transition-colors',
                      on ? 'border-select bg-select-soft text-select' : 'border-line bg-surface hover:border-line-strong',
                    )}
                  >
                    {on ? <Check className="size-4" strokeWidth={2.5} /> : <Plus className="size-4 text-muted-foreground" />}
                    {p.label}
                    {spotsOf(p) > 0 && <span className="text-[12px] text-muted-foreground">{spotsOf(p)} spots</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <Section
        title="Add cars"
        note={safe ? 'Showing the kinds of vehicles the game is known to park. Turn off safe mode to see all 334, including ones that may not spawn.' : 'Every vehicle. Aircraft, boats and some others may never appear in a garage.'}
        action={<SearchBox value={find} onChange={setFind} placeholder="Search cars" />}
      >
        <Chips label="Class" value={cls} onChange={setCls} options={classes.map((c) => ({ value: c, label: c }))} />
        {!canAdd && (
          <p className="rounded-xl bg-warn-soft px-4 py-3 text-[14px] text-warn">
            {vehicleRoom <= 0 ? 'The phone lists 40 vehicles at most.' : 'No free garage spots left. Get another garage above.'}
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
                    'group flex w-full flex-col gap-2 rounded-xl border p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-select disabled:cursor-not-allowed disabled:opacity-50',
                    on ? 'border-select bg-select-soft' : 'border-line bg-surface hover:border-line-strong',
                  )}
                >
                  <div className="relative">
                    <Pic src={vehiclePic(art, m.name, m.model)} />
                    <span
                      className={cn(
                        'absolute top-2 right-2 grid size-7 place-items-center rounded-full',
                        on ? 'bg-select text-surface' : 'bg-surface/90 text-muted-foreground group-hover:text-ink',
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
        {models.length > shown.length && <p className="text-[13px] text-muted-foreground">Search to find more.</p>}
      </Section>
    </div>
  );
}

function Pic({ src }: { src: string | null }) {
  return (
    <div className="grid aspect-[16/9] w-full place-items-center overflow-hidden rounded-lg bg-subtle">
      {src ? <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : <Car className="size-6 text-muted-foreground" strokeWidth={1.5} />}
    </div>
  );
}

/** Leonida plates: up to 3 characters, the state emblem, up to 3 more. */
function PlateInput({ plate, onChange }: { plate: string; onChange: (v: string) => void }) {
  const [a0, b0] = plate.trim().split(/\s+/);
  const [a, setA] = useState(a0 ?? '');
  const [b, setB] = useState(b0 ?? '');
  const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
  const commit = (x: string, y: string) => onChange(x ? (y ? `${x} ${y}` : x) : '');
  return (
    <span className="flex items-center gap-1.5" aria-label="Number plate">
      <input value={a} aria-label="Plate, left half" onChange={(e) => { const v = clean(e.target.value); setA(v); commit(v, b); }} className="h-7 w-14 rounded-md border border-line bg-bg text-center font-mono text-[13px] uppercase outline-none focus:border-select" />
      <span className="size-1.5 rounded-full bg-line-strong" aria-hidden="true" />
      <input value={b} aria-label="Plate, right half" onChange={(e) => { const v = clean(e.target.value); setB(v); commit(a, v); }} className="h-7 w-14 rounded-md border border-line bg-bg text-center font-mono text-[13px] uppercase outline-none focus:border-select" />
    </span>
  );
}
