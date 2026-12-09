import { Siren, Undo2 } from 'lucide-react';
import type { Draft } from '../../lib/draft';
import { ExperimentalTag } from './common';

/** The game's police kits (GET /api/garage sirens; engine garage.py LIGHTS AND SIREN, garagepolicekit). */
export type SirenData = {
  options: { hash: string; name: string }[];
  departments: Record<string, string>;
  kits: Record<string, { sound: string | null; liveries: { hash: string; departments: string[] }[]; lights: { hash: string; colours: string; patterns: number; departments: string[] }[] }>;
};
type SirenNow = { bar: string | null; barName: string | null; livery: string | null; lights: string | null; sound: string | null };
export type PoliceCarInfo = {
  key: string | null;
  model: string | null;
  label: string;
  sirenEdit?: boolean;
  siren?: SirenNow | null;
  specEdit?: boolean;
  policeSpec?: boolean;
  specTested?: boolean;
};
export type SirenPick = NonNullable<Draft['garageSirens']>[string];

const COLOURS: Record<string, string> = { red_blue: 'Red and blue', blue: 'Blue only', amber: 'Amber' };
// cmn_siren_roofbar1_02_tinted_rb → "Light bar 2, tinted"
const barName = (n: string) => {
  const m = n.match(/roofbar\d+_0?(\d+)(_tinted)?/);
  return m ? `Light bar ${m[1]}${m[2] ? ', tinted' : ''}` : n;
};
const SPEC_NOTE =
  'The game treats it as a police vehicle: on a PS5 traffic made way for a Bison 1800 on its police spec when its siren was on. A police vehicle takes no fuel at a gas station and a mod shop won’t work on it, so switch it back before you customise it.';

/**
 * A parked police car's lights and siren (upstream gaSirenCtl, 1.52.0 to 1.54.0; engine `sirens`, experimental, not
 * tested on a PS5): the roof light bar, the livery of one of the game's police departments for this model, its light
 * pattern set, and the siren sound part where the record has none. Plus the police spec switch (upstream gaSpecCtl,
 * GitHub #155; engine `specs`): needs Experimental except on a model a PS5 has shown (the Bison 1800), and never to go back.
 */
export function PoliceCar({
  v,
  data,
  draft,
  setDraft,
  safe,
}: {
  v: PoliceCarInfo;
  data: SirenData | null | undefined;
  draft: Draft;
  setDraft: (f: (d: Draft) => Draft) => void;
  safe: boolean;
}) {
  const key = v.key;
  if (!key) return null;
  const opts = data?.options ?? [];
  const kit = (v.model && data?.kits?.[v.model]) || { sound: null, liveries: [], lights: [] };
  const dept = (ks: string[]) => ks.map((k) => data?.departments?.[k] ?? k).join(', ');
  const st = draft.garageSirens?.[key];
  const now = v.siren;
  const sirenOn = !safe && !!v.sirenEdit && !!now && opts.length > 0;

  const put = (field: 'bar' | 'livery' | 'lights' | 'sound', value: string | null | true | undefined, name: string) =>
    setDraft((d) => {
      const cur: SirenPick = d.garageSirens?.[key] ?? { key, label: v.label, names: {} };
      const next: SirenPick = { ...cur, names: { ...cur.names } };
      const same = field === 'bar' ? value === (now?.bar ?? null) : field === 'sound' ? value !== true : value === now?.[field];
      if (same) {
        delete next[field];
        delete next.names[field];
      } else {
        (next as Record<string, unknown>)[field] = value;
        next.names[field] = name;
      }
      const all = { ...d.garageSirens };
      if (Object.keys(next.names).length) all[key] = next;
      else delete all[key];
      return { ...d, garageSirens: all };
    });

  const barNow = st && 'bar' in st ? (st.bar ?? '') : (now?.bar ?? '');
  const livNow = st?.livery ?? now?.livery ?? '';
  const lightsNow = st?.lights ?? now?.lights ?? '';
  const liveries = kit.liveries;
  const showLivery = liveries.length > 1 || (liveries.length > 0 && !!now?.livery && !liveries.some((o) => o.hash === now.livery));
  const liveryName = (o: { hash: string; departments: string[] }) => (o.departments.length ? dept(o.departments) : `Its own police livery (${o.hash})`);
  const lightsName = (o: SirenData['kits'][string]['lights'][number]) => `${COLOURS[o.colours] ?? 'Red and blue'}${o.departments.length ? ` (${dept(o.departments)})` : ''}`;

  const specWant = typeof draft.garageSpecs?.[key]?.police === 'boolean' ? draft.garageSpecs[key].police : !!v.policeSpec;
  const specHeld = !specWant && !v.specTested && safe;
  const setSpec = (police: boolean) =>
    setDraft((d) => {
      const all = { ...d.garageSpecs };
      if (police === !!v.policeSpec) delete all[key];
      else all[key] = { key, label: v.label, police, exp: police && !v.specTested };
      return { ...d, garageSpecs: all };
    });

  const sel = 'min-w-0 flex-1 rounded-md border border-line bg-surface px-1.5 py-1 text-[12.5px] text-foreground';
  const note = 'text-[11.5px] leading-snug text-muted-foreground';
  const row = 'flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground';
  if (!sirenOn && !v.specEdit) return null;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-tint/[0.02] px-3 py-2.5">
      {sirenOn && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Siren className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="text-[13px] font-medium">Lights and siren</span>
            <ExperimentalTag label="Experimental, not tested on a PS5" />
            {st && (
              <button
                type="button"
                onClick={() => setDraft((d) => { const all = { ...d.garageSirens }; delete all[key]; return { ...d, garageSirens: all }; })}
                className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] text-muted-foreground hover:bg-tint/[0.06] hover:text-foreground"
              >
                <Undo2 className="size-3.5" /> Reset
              </button>
            )}
          </div>
          <label className={row}>
            Light bar
            <select value={barNow} onChange={(e) => put('bar', e.target.value || null, e.target.value ? `Light bar: ${barName(opts.find((o) => o.hash === e.target.value)?.name ?? '')}` : 'Light bar: none (bare roof)')} className={sel}>
              <option value="">None (bare roof)</option>
              {opts.map((o) => (
                <option key={o.hash} value={o.hash}>
                  {barName(o.name)}
                  {o.hash === now?.bar ? ' · now' : ''}
                </option>
              ))}
            </select>
          </label>
          <p className={note}>Swaps the roof light bar for another one the game’s police cars use. On a car whose own police versions use another bar, the game may show it oddly.</p>
          {showLivery && (
            <>
              <label className={row}>
                Livery
                <select value={livNow} onChange={(e) => e.target.value && put('livery', e.target.value, `Livery: ${liveryName(liveries.find((o) => o.hash === e.target.value)!)}`)} className={sel}>
                  {!liveries.some((o) => o.hash === livNow) && <option value="">{livNow ? 'As it is now' : 'None'}</option>}
                  {liveries.map((o) => (
                    <option key={o.hash} value={o.hash}>
                      {liveryName(o)}
                    </option>
                  ))}
                </select>
              </label>
              <p className={note}>Puts the livery of another police department on the car: the ones the game’s own police cars of this model wear.</p>
            </>
          )}
          {kit.lights.length > 1 && (
            <>
              <label className={row}>
                Light pattern
                <select value={lightsNow} onChange={(e) => e.target.value && put('lights', e.target.value, `Light pattern: ${lightsName(kit.lights.find((o) => o.hash === e.target.value)!)}`)} className={sel}>
                  {!kit.lights.some((o) => o.hash === lightsNow) && <option value="">{lightsNow ? 'As it is now' : 'None'}</option>}
                  {kit.lights.map((o) => (
                    <option key={o.hash} value={o.hash}>
                      {lightsName(o)}
                    </option>
                  ))}
                </select>
              </label>
              <p className={note}>The flashing patterns of its lights, from the sets the game gives this model’s police cars. Blue only is the Highway Patrol’s.</p>
            </>
          )}
          {kit.sound && !now?.sound && (
            <>
              <label className="flex items-center gap-2 text-[12.5px]">
                <input type="checkbox" checked={!!st?.sound} onChange={(e) => put('sound', e.target.checked ? true : undefined, 'Siren sound part')} className="size-4 accent-[var(--color-primary)]" />
                Siren sound part
              </label>
              <p className={note}>This car’s parts have no siren sound part. Adds the one the game’s police cars of this model carry.</p>
            </>
          )}
          <p className={note}>
            No siren sound in the game? In the game’s data the siren sound comes with the police spec: every police spec has it, no normal spec does.
            {v.specEdit ? ' The Police spec switch below puts this car on it.' : ''}
          </p>
        </>
      )}
      {v.specEdit && (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-[13px] font-medium">
              <input type="checkbox" checked={specWant} disabled={specHeld} onChange={(e) => setSpec(e.target.checked)} className="size-4 accent-[var(--color-primary)]" />
              Police spec
            </label>
            {v.specTested ? <span className="text-[11.5px] text-good">Tested on a PS5 for this model</span> : <ExperimentalTag label="Experimental, not tested on a PS5" />}
          </div>
          <p className={note}>{SPEC_NOTE}</p>
          {specHeld && <p className={note}>Turn on Experimental at the top to put it on the police spec.</p>}
        </div>
      )}
    </div>
  );
}
