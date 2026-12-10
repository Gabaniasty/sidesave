import { Siren, Undo2 } from 'lucide-react';
import { Button } from '../../components/ui';
import { Chip } from '../../kit/Page';
import { cn } from '../../lib/cn';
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

  const sel = 'h-9 w-full max-w-[22rem] rounded-lg border border-line-strong bg-panel px-2.5 text-[13.5px] text-foreground outline-none focus:border-primary/60 focus:ring-4 focus:ring-select-soft';
  const note = 'text-[13px] leading-relaxed text-muted-foreground';
  const field = 'flex flex-col gap-1.5';
  const lab = 'text-[13.5px] font-medium text-foreground';
  if (!sirenOn && !v.specEdit) return null;
  return (
    <div className="flex flex-col gap-4">
      {sirenOn && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Siren className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="text-[14px] font-medium">Lights and siren</span>
            <ExperimentalTag label="Experimental, not tested on a PS5" />
            {st && (
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto"
                onClick={() => setDraft((d) => { const all = { ...d.garageSirens }; delete all[key]; return { ...d, garageSirens: all }; })}
              >
                <Undo2 className="size-3.5" /> Reset
              </Button>
            )}
          </div>
          <label className={field}>
            <span className={lab}>Light bar</span>
            <select value={barNow} onChange={(e) => put('bar', e.target.value || null, e.target.value ? `Light bar: ${barName(opts.find((o) => o.hash === e.target.value)?.name ?? '')}` : 'Light bar: none (bare roof)')} className={sel}>
              <option value="">None (bare roof)</option>
              {opts.map((o) => (
                <option key={o.hash} value={o.hash}>
                  {barName(o.name)}
                  {o.hash === now?.bar ? ' · now' : ''}
                </option>
              ))}
            </select>
            <span className={note}>Swaps the roof light bar for another one the game’s police cars use. On a car whose own police versions use another bar, the game may show it oddly.</span>
          </label>
          {showLivery && (
            <label className={field}>
              <span className={lab}>Livery</span>
              <select value={livNow} onChange={(e) => e.target.value && put('livery', e.target.value, `Livery: ${liveryName(liveries.find((o) => o.hash === e.target.value)!)}`)} className={sel}>
                {!liveries.some((o) => o.hash === livNow) && <option value="">{livNow ? 'As it is now' : 'None'}</option>}
                {liveries.map((o) => (
                  <option key={o.hash} value={o.hash}>
                    {liveryName(o)}
                  </option>
                ))}
              </select>
              <span className={note}>Puts the livery of another police department on the car: the ones the game’s own police cars of this model wear.</span>
            </label>
          )}
          {kit.lights.length > 1 && (
            <label className={field}>
              <span className={lab}>Light pattern</span>
              <select value={lightsNow} onChange={(e) => e.target.value && put('lights', e.target.value, `Light pattern: ${lightsName(kit.lights.find((o) => o.hash === e.target.value)!)}`)} className={sel}>
                {!kit.lights.some((o) => o.hash === lightsNow) && <option value="">{lightsNow ? 'As it is now' : 'None'}</option>}
                {kit.lights.map((o) => (
                  <option key={o.hash} value={o.hash}>
                    {lightsName(o)}
                  </option>
                ))}
              </select>
              <span className={note}>The flashing patterns of its lights, from the sets the game gives this model’s police cars. Blue only is the Highway Patrol’s.</span>
            </label>
          )}
          {kit.sound && !now?.sound && (
            <div className={field}>
              <label className="flex items-center gap-2.5 text-[13.5px] font-medium">
                <input type="checkbox" checked={!!st?.sound} onChange={(e) => put('sound', e.target.checked ? true : undefined, 'Siren sound part')} className="size-4 accent-[var(--color-primary)]" />
                Siren sound part
              </label>
              <span className={note}>This car’s parts have no siren sound part. Adds the one the game’s police cars of this model carry.</span>
            </div>
          )}
          <p className={note}>
            No siren sound in the game? In the game’s data the siren sound comes with the police spec: every police spec has it, no normal spec does.
            {v.specEdit ? ' The Police spec switch below puts this car on it.' : ''}
          </p>
        </div>
      )}
      {v.specEdit && (
        <div className={cn('flex flex-col gap-1.5', sirenOn && 'border-t border-line pt-4')}>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2.5 text-[14px] font-medium">
              <input type="checkbox" checked={specWant} disabled={specHeld} onChange={(e) => setSpec(e.target.checked)} className="size-4 accent-[var(--color-primary)]" />
              Police spec
            </label>
            {v.specTested ? <Chip tone="ok">Tested on a PS5 for this model</Chip> : <ExperimentalTag label="Experimental, not tested on a PS5" />}
          </div>
          <p className={note}>{SPEC_NOTE}</p>
          {specHeld && <p className={note}>Turn on Experimental at the top to put it on the police spec.</p>}
        </div>
      )}
    </div>
  );
}

/** Whether PoliceCar has anything to show for a car: its lights and siren (Experimental on), or the police spec switch. */
export function policeShown(v: PoliceCarInfo, data: SirenData | null | undefined, safe: boolean) {
  return !!v.key && ((!safe && !!v.sirenEdit && !!v.siren && (data?.options?.length ?? 0) > 0) || !!v.specEdit);
}
