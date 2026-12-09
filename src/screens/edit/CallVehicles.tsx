import { Check, Plane, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../../components/ui';
import { vehiclePic, type ArtMap } from '../../lib/art';
import { cn } from '../../lib/cn';
import type { Draft } from '../../lib/draft';
import { Chips, ExperimentalTag, Explain, Section, Why } from './common';
import type { Spot, Standout } from './Standouts';

type Model = { model: string; name: string; label: string; class: string; callable?: boolean; slotCar?: boolean; armed?: { config: number; weapons: string[] } | null; crashWarn?: boolean };
type Card = { key: string; model: string; title: string; base: string; cls: string; standout?: string; armed: boolean; pic: string | null };

// upstream ui/app.js GA_CALL_NOTE / GA_CALL_TESTED / GA_CALL_STANDOUT, in this app's words
const HOW = 'In ScooterBrothers, look for the road car’s name (for example Banshee), not the aircraft’s. Call it outside in a wide open area, away from buildings. Don’t open the garage door where it’s parked: it can explode.';
const TESTED = 'Tested on a PS5: a P-996 LAZER called this way arrived and flew. The tester reported the helicopters, military vehicles and tanks working too. Called aircraft carry a tracker that keeps them below about 30,000 feet: Remove tracker on the car under Your vehicles takes it out (not tested on a PS5 yet). Their weapons don’t fire yet.';
const STANDOUT = 'The aircraft standouts are called the same way, with their own parts and without a tracker. Not tested on a PS5 yet.';

type Filter = 'All' | 'Aircraft' | 'Military' | 'Standouts';

/**
 * Aircraft and military vehicles called with ScooterBrothers (Save Garage 1.53.0+, engine garage.py; experimental). A
 * story save has no hangar, so the vehicle's row is parked in a garage spot under a road car's model (slotModel): the
 * phone's ScooterBrothers app lists and delivers it under that car's name, and the game spawns the aircraft from its own
 * record. Also the game's aircraft standouts (1.55.0), which go in only this way, and the armed builds of the Buzzard,
 * Valkyrie, Sea Sparrow, APC and '92 Patriot (1.54.0, not tested on a PS5). Each pick names its spot.
 */
export function CallVehicles({
  catalogue,
  standouts,
  slotDefault,
  crashWarn,
  spots,
  room,
  draft,
  setDraft,
  safe,
  art,
}: {
  catalogue: Model[];
  standouts: Standout[];
  slotDefault: string | null;
  crashWarn: string | null;
  spots: Spot[];
  room: number;
  draft: Draft;
  setDraft: (f: (d: Draft) => Draft) => void;
  safe: boolean;
  art: ArtMap | null;
}) {
  const [filter, setFilter] = useState<Filter>('All');
  const byModel = useMemo(() => new Map(catalogue.map((m) => [m.model, m])), [catalogue]);
  const slotCars = useMemo(() => catalogue.filter((m) => m.slotCar).sort((a, b) => a.label.localeCompare(b.label)), [catalogue]);
  const cards: Card[] = useMemo(() => {
    const pic = (m: Model | undefined, model: string, label: string) => (m ? vehiclePic(art, m.name, m.model, m.label) : vehiclePic(art, model, model, label));
    const plain = catalogue
      .filter((m) => m.callable)
      .map((m) => ({ key: m.model, model: m.model, title: m.label, base: m.label, cls: m.class, armed: !!m.armed, pic: pic(m, m.model, m.label) }));
    const sos = standouts.map((s) => {
      const m = byModel.get(s.model);
      return { key: `${s.model}:${s.preset}`, model: s.model, title: s.name, base: m?.label ?? s.model, cls: 'Standouts', standout: s.preset, armed: false, pic: pic(m, s.model, s.name) };
    });
    return [...plain.sort((a, b) => a.cls.localeCompare(b.cls) || a.title.localeCompare(b.title)), ...sos.sort((a, b) => a.title.localeCompare(b.title))];
  }, [catalogue, standouts, byModel, art]);

  const picks = draft.garageCalls ?? [];
  const slotName = (h: string) => byModel.get(h)?.label ?? `0x${h.toUpperCase()}`;
  const def = slotDefault && byModel.get(slotDefault)?.slotCar ? slotDefault : (slotCars[0]?.model ?? null);
  const spot = spots[0];
  const full = room <= 0 ? 'Your picks already fill every free garage spot, or reach the vehicles the phone lists. Remove a pick first.' : !spot ? 'No free spot inside a standard garage you own. Remove a car in the game, save, and copy your saves again.' : null;
  const shown = cards.filter((c) => filter === 'All' || c.cls === filter);
  const counts = (f: Filter) => cards.filter((c) => f === 'All' || c.cls === f).length;

  const add = (c: Card) => {
    if (!spot || !def || room <= 0) return;
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    setDraft((d) => ({
      ...d,
      garageCalls: [
        ...(d.garageCalls ?? []),
        { id, model: c.model, label: c.title, slotModel: def, slotLabel: slotName(def), spot: spot.id, spotLabel: `${spot.label}, spot ${spot.index + 1}`, ...(c.standout ? { standout: c.standout } : {}) },
      ],
    }));
  };
  const change = (id: string, f: (x: NonNullable<Draft['garageCalls']>[number]) => NonNullable<Draft['garageCalls']>[number]) =>
    setDraft((d) => ({ ...d, garageCalls: (d.garageCalls ?? []).map((x) => (x.id === id ? f(x) : x)) }));

  return (
    <Section
      title="Aircraft and military vehicles"
      note="Planes, helicopters, tanks and the game’s aircraft standouts, parked in a garage spot under a road car’s name and called with the ScooterBrothers app on the phone."
      action={<ExperimentalTag label="Experimental" />}
    >
      {safe ? (
        <Why>This is experimental. Turn on Experimental features at the top to call aircraft and military vehicles.</Why>
      ) : (
        <>
          <div className="flex flex-col gap-1.5 rounded-xl bg-warn-soft px-4 py-3 text-[12.5px] leading-relaxed text-warn">
            <p>{HOW}</p>
            <p className="text-foreground/80">{TESTED}</p>
            {crashWarn && <p>{crashWarn}</p>}
          </div>
          <Chips
            label="Kind"
            value={filter}
            onChange={(v) => setFilter(v as Filter)}
            options={(['All', 'Aircraft', 'Military', 'Standouts'] as Filter[]).map((f) => ({ value: f, label: f === 'Standouts' ? 'Aircraft standouts' : f, count: counts(f) }))}
          />
          {filter === 'Standouts' && <p className="text-[12.5px] text-muted-foreground">{STANDOUT}</p>}
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((c) => {
              const n = picks.filter((p) => p.model === c.model && (p.standout ?? '') === (c.standout ?? '')).length;
              return (
                <li key={c.key} className={cn('flex items-center gap-3 rounded-xl border p-2', n ? 'border-select bg-select-soft' : 'border-line bg-surface')}>
                  <span className="thumb-bg grid h-14 w-20 shrink-0 place-items-center overflow-hidden rounded-lg">
                    {c.pic ? <img src={c.pic} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Plane className="size-5 text-white/60" strokeWidth={1.5} />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[13.5px] font-medium" title={c.title}>{c.title}</span>
                    <span className="truncate text-[11.5px] text-muted-foreground">
                      {c.standout ? `Standout · ${c.base}` : c.cls}
                      {c.armed ? ' · armed build available' : ''}
                      {n ? ` · ${n} picked` : ''}
                    </span>
                  </span>
                  <Explain why={full ?? undefined}>
                    <Button variant="secondary" size="sm" disabled={!!full || !def} onClick={() => add(c)} aria-label={`Add ${c.title}`}>
                      <Plus className="size-3.5" /> Add
                    </Button>
                  </Explain>
                </li>
              );
            })}
          </ul>

          {picks.length > 0 && (
            <div className="flex flex-col gap-2">
              <h4 className="text-[13.5px] font-semibold">Picked</h4>
              <ul className="flex flex-col gap-2">
                {picks.map((p) => {
                  const m = byModel.get(p.model);
                  return (
                    <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-primary/30 bg-select-soft px-3 py-2 text-[13px]">
                      <span className="flex min-w-0 flex-col">
                        <span className="font-medium">{p.label}</span>
                        <span className="text-[11.5px] text-muted-foreground">Into {p.spotLabel}</span>
                      </span>
                      <label className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                        Road car’s slot
                        <select
                          value={p.slotModel}
                          onChange={(e) => change(p.id, (x) => ({ ...x, slotModel: e.target.value, slotLabel: slotName(e.target.value) }))}
                          className="max-w-[12rem] rounded-md border border-line bg-surface px-1.5 py-1 text-[12.5px] text-foreground"
                        >
                          {slotCars.map((sc) => (
                            <option key={sc.model} value={sc.model}>
                              {sc.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      {!p.standout && m?.armed && (
                        <label className="flex items-center gap-1.5 text-[12px]" title="The game’s configuration of this model with the most weapon mounts. Not tested on a PS5.">
                          <input type="checkbox" checked={!!p.armed} onChange={(e) => change(p.id, (x) => ({ ...x, armed: e.target.checked || undefined }))} className="size-4 accent-[var(--color-primary)]" />
                          Armed build <span className="text-muted-foreground">(not tested on a PS5)</span>
                        </label>
                      )}
                      <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setDraft((d) => ({ ...d, garageCalls: (d.garageCalls ?? []).filter((x) => x.id !== p.id) }))}>
                        <X className="size-3.5" /> Remove
                      </Button>
                    </li>
                  );
                })}
              </ul>
              <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                <Check className="size-3.5" /> In ScooterBrothers each one shows under its road car’s name.
              </p>
            </div>
          )}
        </>
      )}
    </Section>
  );
}
