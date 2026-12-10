import { Check, Shuffle, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/ui';
import { cn } from '../../lib/cn';
import { api } from '../../lib/sg';
import { ExperimentalTag } from './common';

type Donor = { model: string; label: string; parts: number; fits: number };
type Part = { slot: string; part: string; name: string | null; grade: 'fits' | 'mayNotShow' | 'unsupported'; why: string | null };
type Info = { note?: string; slots: { slot: string; label: string }[]; donors: Donor[] };

const GRADE: Record<Part['grade'], string> = {
  fits: 'Fits: this car has the slot and every mount the part sits on',
  mayNotShow: 'May not show: a mount it sits on is missing or unknown on this car',
  unsupported: 'This car has no such slot, so it can’t go on',
};
const NICE: Record<string, string> = { grill: 'Grille', bumper_f: 'Front bumper', bumper_r: 'Rear bumper', wing_l: 'Left wing', wing_r: 'Right wing' };
// the static lists, once per model and donor (GET /api/garage/partswap)
const cache = new Map<string, Promise<unknown>>();
const get = <T,>(u: string) => (cache.get(u) ?? cache.set(u, api<T>(u).catch((e) => { cache.delete(u); throw e; })).get(u)!) as Promise<T>;

/**
 * Parts from other cars (Save Garage 1.55.0, engine garage.py PARTS FROM OTHER CARS; experimental, not tested on a PS5):
 * pick another model, see its parts for the slots this car holds model parts in (bumpers, spoilers, hood, rims...), each
 * graded by whether this car has the slot and the mounts it sits on, and fit one per slot. It goes out as `partSwaps`,
 * written as a configuration's part is (the word alone); a slot picked here and in the Mod shop keeps the last pick.
 */
export function PartSwap({
  model,
  label,
  picked,
  onPick,
}: {
  model: string;
  label: string;
  picked: Record<string, string>;
  onPick: (slot: string, slotLabel: string, part: string | null, name: string) => void;
}) {
  const [info, setInfo] = useState<Info | null>(null);
  const [donor, setDonor] = useState('');
  const [parts, setParts] = useState<Part[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setInfo(null);
    setDonor('');
    setParts(null);
    get<Info>(`/api/garage/partswap?model=${model}`)
      .then((r) => live && setInfo(r))
      .catch((e) => live && setErr((e as Error)?.message ?? 'Couldn’t load the parts.'));
    return () => {
      live = false;
    };
  }, [model]);
  useEffect(() => {
    if (!donor) return setParts(null);
    let live = true;
    setParts(null);
    get<{ parts: Part[] }>(`/api/garage/partswap?model=${model}&donor=${donor}`)
      .then((r) => live && setParts(r.parts ?? []))
      .catch((e) => live && setErr((e as Error)?.message ?? 'Couldn’t load the parts.'));
    return () => {
      live = false;
    };
  }, [model, donor]);

  const donors = useMemo(() => (info?.donors ?? []).filter((d) => d.fits > 0).sort((a, b) => b.fits - a.fits || a.label.localeCompare(b.label)), [info]);
  const slotLabel = (sl: string) => info?.slots.find((s) => s.slot === sl)?.label ?? NICE[sl] ?? sl.charAt(0).toUpperCase() + sl.slice(1).replace(/_/g, ' ');
  const donorLabel = donors.find((d) => d.model === donor)?.label ?? '';
  const bySlot = useMemo(() => {
    const m = new Map<string, Part[]>();
    for (const p of parts ?? []) m.set(p.slot, [...(m.get(p.slot) ?? []), p]);
    return [...m.entries()];
  }, [parts]);
  const nPicked = Object.keys(picked).length;

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-4">
      <h5 className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
        <Shuffle className="size-4 text-muted-foreground" /> Parts from other cars
        <ExperimentalTag label="Experimental, not tested on a PS5" />
      </h5>
      <p className="text-[13px] leading-relaxed text-muted-foreground">
        Put a bumper, spoiler, hood, rims or another part of a different model on the {label}. Whether the game shows and keeps a part from another model isn’t
        known yet, so keep a backup of the save. The 3D view shows the car without them.
      </p>
      {err && <p className="text-[13px] text-warn">{err}</p>}
      {!info ? (
        !err && <p className="text-[13px] text-muted-foreground">Looking up the parts…</p>
      ) : !donors.length ? (
        <p className="text-[13px] text-muted-foreground">No other model has a part that fits this car.</p>
      ) : (
        <label className="flex flex-col gap-1.5 text-[13.5px] font-medium">
          Take parts from
          <select value={donor} onChange={(e) => setDonor(e.target.value)} className="h-9 max-w-[24rem] rounded-lg border border-line-strong bg-panel px-2.5 text-[13.5px] font-normal text-foreground outline-none focus:border-primary/60 focus:ring-4 focus:ring-select-soft">
            <option value="">Choose a car ({donors.length})</option>
            {donors.map((d) => (
              <option key={d.model} value={d.model}>
                {d.label} · {d.fits} of {d.parts} parts fit
              </option>
            ))}
          </select>
        </label>
      )}
      {donor && !parts && <p className="text-[13px] text-muted-foreground">Looking up its parts…</p>}
      {bySlot.map(([sl, ps]) => (
        <div key={sl} className="flex flex-col gap-1.5">
          <span className="text-[13.5px] font-medium">{slotLabel(sl)}</span>
          <ul className="flex flex-wrap gap-1.5">
            {ps.map((p, k) => {
              const on = picked[sl] === p.part;
              const name = p.name ?? `${donorLabel} part ${k + 1}`;
              return (
                <li key={p.part}>
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={p.grade === 'unsupported'}
                    title={GRADE[p.grade]}
                    onClick={() => onPick(sl, slotLabel(sl), on ? null : p.part, `${name} (from the ${donorLabel})`)}
                    className={cn(
                      'flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-45',
                      on ? 'border-transparent bg-select-soft font-medium text-select' : 'border-line hover:border-line-strong',
                      p.grade === 'mayNotShow' && !on && 'border-warn/50',
                    )}
                  >
                    {on && <Check className="size-3.5" strokeWidth={2.5} />}
                    {name}
                    {p.grade === 'mayNotShow' && <span className="text-warn">· may not show</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {nPicked > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] text-muted-foreground">Fitted from other cars</span>
          <ul className="flex flex-wrap gap-1.5">
            {Object.entries(picked).map(([sl, p]) => (
              <li key={sl} className="flex items-center gap-1 rounded-full bg-select-soft py-0.5 pr-0.5 pl-3 text-[13px] text-select">
                {slotLabel(sl)}
                <Button variant="ghost" size="sm" aria-label={`Take the part off ${slotLabel(sl)}`} onClick={() => onPick(sl, slotLabel(sl), null, p)}>
                  <X className="size-3" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
