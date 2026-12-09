import { AlertTriangle, Check, Copy, Download, FileUp, Loader2, Plus, Search, Send, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../../components/ui';
import { cn } from '../../lib/cn';
import type { Draft } from '../../lib/draft';
import { copyText, download } from '../../lib/outfitShare';
import { api } from '../../lib/sg';
import { ExperimentalTag, Section, Why } from './common';
import type { Spot } from './Standouts';

// engine vehicleshare.py's refusals, in plain words (upstream ui/app.js vsErr)
const VS_ERR: Record<string, string> = {
  share_empty: 'Paste a code first, or open a vehicle file.',
  share_too_long: 'That is too long to be a vehicle code.',
  share_not_code: 'That isn’t a vehicle code. Vehicle codes start with SGV1-.',
  share_outfit_code: 'That’s an outfit code. Import it in the Wardrobe’s Outfit editor.',
  share_version: 'This code or file was made by a newer version of Save Garage. It can’t be read here yet.',
  share_checksum: 'This code doesn’t add up: a character is wrong or missing. Copy the whole code again and paste it.',
  share_bad_code: 'This code adds up, but what’s in it isn’t a valid car, so it wasn’t read.',
  share_bad_file: 'That file isn’t a valid Save Garage vehicle file, so it wasn’t read.',
  share_too_big: 'That file is too big for a vehicle file.',
  share_base_changed: 'This code was made against car data this version doesn’t have, so it can’t be read safely.',
  share_unknown_model: 'This car’s model isn’t one the game has, so it can’t be added.',
  share_edition_missing: 'This car is an edition car this save doesn’t have.',
  share_edition_car: 'Edition cars can’t be shared or imported: each save gets its own from the game.',
  share_tracker: 'This car carries a tracker, which is never written.',
  share_wrong_part: 'A part on this car doesn’t fit its model, so it isn’t added.',
  share_foreign_row: 'Something under this car isn’t a car part, so it isn’t added.',
  model_held_back: 'This model is held back: it has crashed the game when added, so it isn’t added.',
  share_not_parked: 'Only a car parked in a garage spot can be shared.',
  share_no_record: 'This car has no record of its own yet. Drive it once in the game, park it in a garage, and save.',
  record_shared: 'Another car shares this car’s record, so it can’t be shared on its own.',
  share_unsupported: 'This kind of vehicle can’t be shared yet.',
  vehicle_active: 'This car is out in the world in the game, so it can’t be shared. Park it and save first.',
  stale_item: 'The save changed since it was read. Open it again.',
  spot_taken: 'That spot is taken now. Pick another.',
  no_free_spot: 'There’s no free garage spot. Pick a car to replace, or get more garage space.',
  vehicle_limit: 'The phone lists at most this many vehicles. Pick a car to replace instead.',
  item_limit: 'The inventory has no room for this car’s parts.',
  plate_too_long: 'That plate is too long: up to 3 letters or numbers each side.',
  plate_bad: 'A plate can only hold A to Z and 0 to 9.',
  verify_failed: 'The car didn’t read back exactly as written, so nothing was written.',
};
export const vsSay = (c: string) => VS_ERR[c] ?? `The engine refused it (${c}).`;

/**
 * Share on a parked car (Save Garage 1.55.0+, engine vehicleshare.py, POST /api/garage/share): a code to paste in a chat
 * or a .sgvehicle.json file. What makes the car that car goes in (model, configuration, parts, upgrades, plate, phone
 * app name); its identities, owner, place and the trunk's contents never do. Nothing is written.
 */
export function ShareCar({ file, carKey, label, can, why }: { file: string; carKey: string; label: string; can: boolean; why?: string | null }) {
  const [open, setOpen] = useState(false);
  const [r, setR] = useState<{ code?: string; text?: string; ext?: string; length?: number; err?: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const make = async () => {
    setOpen((o) => !o);
    setMsg(null);
    if (r) return;
    try {
      const x = await api<{ cars?: { code: string; length: number }[]; file?: string; fileExt?: string; refused?: string }>('/api/garage/share', { file, key: carKey });
      setR(x.refused || !x.cars?.length ? { err: x.refused ?? 'share_unsupported' } : { code: x.cars[0].code, text: x.file, ext: x.fileExt ?? '.sgvehicle.json', length: x.cars[0].length });
    } catch (e) {
      setR({ err: (e as { code?: string })?.code ?? 'share_unsupported' });
    }
  };
  if (!can)
    return (
      <span className="text-[11.5px] text-muted-foreground" title={why ? vsSay(why) : undefined}>
        Can’t be shared{why ? `: ${vsSay(why).replace(/\.$/, '')}` : ''}.
      </span>
    );
  return (
    <span className="relative self-start">
      <Button variant="ghost" size="sm" onClick={make} aria-expanded={open}>
        <Send className="size-3.5" /> Share
      </Button>
      {open && (
        <span role="group" aria-label={`Share ${label}`} className="absolute bottom-full left-0 z-20 mb-1 flex w-72 flex-col gap-1.5 rounded-xl border border-line bg-surface p-2 shadow-lg">
          {!r && (
            <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" /> Making the code…
            </span>
          )}
          {r?.err && <span className="text-[12px] text-warn">{vsSay(r.err)}</span>}
          {r?.code && (
            <>
              <code className="max-h-16 overflow-hidden rounded-md bg-tint/[0.05] px-1.5 py-1 font-mono text-[10.5px] break-all text-muted-foreground">{r.code}</code>
              <span className="flex gap-1">
                <Button variant="secondary" size="sm" onClick={async () => setMsg((await copyText(r.code!)) ? 'Code copied.' : 'Couldn’t copy the code. Use Download file instead.')}>
                  <Copy className="size-3.5" /> Copy code
                </Button>
                {r.text && (
                  <Button variant="ghost" size="sm" onClick={() => { download(r.text!, `${label.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'car'}${r.ext}`); setMsg('Vehicle file saved to your downloads.'); }}>
                    <Download className="size-3.5" /> Download file
                  </Button>
                )}
              </span>
              <span className="text-[11px] leading-snug text-muted-foreground">{r.length?.toLocaleString('en-US')} characters. Its plate and phone name go with it; its trunk’s contents don’t.</span>
            </>
          )}
          {msg && <span role="status" className="text-[11.5px] text-ok">{msg}</span>}
        </span>
      )}
    </span>
  );
}

type ImportCar = {
  car: unknown;
  code?: string;
  summary: { plate: string | null; placeholder?: boolean; appName?: string | null; words: number; rows: number; parts?: string[]; installed?: string[]; upgrades?: string[]; trunk?: number | null };
  check: { model: string; label: string; class?: string; tag?: string; variant?: string | null; edition?: unknown } | null;
  refused: string | null;
  detail?: string | null;
  trial?: { log?: { step: string; label?: string }[]; refused?: string; detail?: string | null } | null;
};
export type Replaceable = { key: string; label: string; where: string };

/**
 * Import a shared car (Save Garage 1.55.0+, experimental: two shared cars have loaded on one PS5). Paste a code or open a
 * .sgvehicle.json; the engine reads it and holds it against this save (POST /api/garage/import), the player picks a free
 * garage spot or a car to replace and optionally a plate, and the whole Garage edit is tried on the save first (the
 * import's `trial`: nothing is kept). Then it joins Changes as the Garage edit's `shared`, written the add path's way
 * with fresh identities and read back exactly.
 */
export function ImportSharedCar({
  file,
  spots,
  cars,
  draft,
  setDraft,
  safe,
  room,
  adds,
}: {
  file: string;
  spots: Spot[];
  cars: Replaceable[];
  draft: Draft;
  setDraft: (f: (d: Draft) => Draft) => void;
  safe: boolean;
  room: number;
  /** cars picked under Add vehicles: they take the first free spots */
  adds: number;
}) {
  const [text, setText] = useState('');
  const [src, setSrc] = useState<{ code?: string; text?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [list, setList] = useState<ImportCar[] | null>(null);
  const [pick, setPick] = useState(0);
  const [where, setWhere] = useState('');
  const [plate, setPlate] = useState('');
  const [trial, setTrial] = useState<{ busy: boolean; ok?: boolean; why?: string; label?: string } | null>(null);
  const n = useRef(0);
  const picks = draft.garageShared ?? [];

  const read = async (body: { code?: string; text?: string }) => {
    const me = ++n.current;
    setErr(null);
    setList(null);
    setTrial(null);
    setBusy(true);
    let r: { cars?: ImportCar[]; refused?: string };
    try {
      r = await api('/api/garage/import', { file, ...body });
    } catch (e) {
      r = { refused: (e as { code?: string })?.code ?? 'share_bad_file' };
    }
    if (me !== n.current) return;
    setBusy(false);
    if (r.refused || !r.cars?.length) return setErr(r.refused ?? 'share_bad_file');
    setSrc(body);
    setList(r.cars);
    setPick(0);
    setWhere(spots[0] ? `spot:${spots[0].id}` : '');
  };

  const c = list?.[pick] ?? null;
  const target = where.startsWith('spot:') ? { spot: where.slice(5) } : where.startsWith('car:') ? { replace: where.slice(4) } : null;
  const spotOf = spots.find((s) => s.id === target?.spot);
  const whereLabel = target?.spot ? (spotOf ? `${spotOf.label}, spot ${spotOf.index + 1}` : 'a garage spot') : `in place of ${cars.find((x) => x.key === target?.replace)?.label ?? 'a car'}`;

  const tryIt = async () => {
    if (!c || !target || !src) return;
    const me = ++n.current;
    setTrial({ busy: true });
    let r: { cars?: ImportCar[]; refused?: string };
    try {
      r = await api('/api/garage/import', { file, ...(src.code && list!.length === 1 ? { code: src.code } : { car: c.car }), target: { ...target, ...(plate ? { plate } : {}) } });
    } catch (e) {
      r = { refused: (e as { code?: string })?.code ?? 'request_failed' };
    }
    if (me !== n.current) return;
    const t = r.cars?.[0]?.trial;
    if (r.refused || !t) return setTrial({ busy: false, ok: false, why: r.refused ?? r.cars?.[0]?.refused ?? 'request_failed' });
    if (t.refused) return setTrial({ busy: false, ok: false, why: t.refused });
    setTrial({ busy: false, ok: true, label: t.log?.find((l) => l.step === 'shared')?.label });
  };

  const add = () => {
    if (!c || !target || !trial?.ok) return;
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const entry = {
      id,
      ...(c.code ? { code: c.code } : { car: c.car }),
      ...target,
      ...(plate ? { plate } : {}),
      label: c.check?.label ?? 'Shared car',
      where: whereLabel,
    };
    setDraft((d) => ({ ...d, garageShared: [...(d.garageShared ?? []), entry] }));
    setList(null);
    setTrial(null);
    setText('');
    setPlate('');
  };

  return (
    <Section
      title="Import a shared car"
      note="Paste a vehicle code someone shared (it starts with SGV1-), or open a vehicle file (.sgvehicle.json). It goes into a free garage spot or in place of one of your cars, with its parts, paint and upgrades."
      action={<ExperimentalTag label="Experimental" />}
    >
      {safe ? (
        <Why>Importing a shared car is experimental: two shared cars have loaded on one PS5. Turn on Experimental features at the top to use it.</Why>
      ) : (
        <>
          <textarea
            aria-label="Vehicle code"
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="SGV1-…"
            spellCheck={false}
            autoComplete="off"
            className="w-full rounded-lg border border-line bg-surface px-2.5 py-2 font-mono text-[12px] text-foreground"
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => read({ code: text })} disabled={busy || !text.trim()}>
              <Search className="size-3.5" /> Read the code
            </Button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-[12.5px] hover:border-line-strong">
              <FileUp className="size-3.5" /> Open vehicle file
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  if (f.size > 1024 * 1024) return setErr('share_too_big');
                  void read({ text: await f.text() });
                }}
              />
            </label>
          </div>
          {busy && <p className="text-[12.5px] text-muted-foreground" role="status">Reading…</p>}
          {err && (
            <p role="alert" className="flex items-start gap-2 rounded-lg bg-bad/10 px-3 py-2 text-[12.5px] text-bad">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {vsSay(err)}
            </p>
          )}

          {list && list.length > 1 && (
            <fieldset className="flex flex-col gap-1">
              <legend className="text-[12px] text-muted-foreground">Cars in this file</legend>
              {list.map((x, i) => (
                <label key={i} className="flex items-center gap-2 text-[12.5px]">
                  <input type="radio" name="vs-pick" checked={pick === i} onChange={() => { setPick(i); setTrial(null); }} />
                  {x.check?.label ?? 'Car'} {x.summary.plate && <span className="font-mono text-muted-foreground">· {x.summary.plate.trim()}</span>}
                </label>
              ))}
            </fieldset>
          )}

          {c && (
            <div className="flex flex-col gap-3 rounded-xl border border-line bg-tint/[0.02] p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h5 className="font-heading text-[15px] font-semibold">{c.check?.label ?? 'Unknown car'}</h5>
                <span className="text-[12px] text-muted-foreground">{[c.check?.class, c.check?.variant && 'standout or look'].filter(Boolean).join(' · ')}</span>
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted-foreground">
                <li>Plate: <span className="font-mono text-foreground">{c.summary.placeholder || !c.summary.plate ? 'picked by the game' : c.summary.plate.trim().replace(/\s+/g, ' ')}</span></li>
                {c.summary.appName && <li>Phone name: <span className="text-foreground">{c.summary.appName}</span></li>}
                <li>{c.summary.parts?.length ?? 0} mod slots fitted</li>
                {!!c.summary.installed?.length && <li>Installed: {c.summary.installed.join(', ')}</li>}
                {!!c.summary.upgrades?.length && <li>Upgrades: {c.summary.upgrades.join(', ')}</li>}
                {c.summary.trunk != null && <li>Trunk (empty)</li>}
              </ul>
              {c.refused ? (
                <p role="alert" className="flex items-start gap-2 rounded-lg bg-bad/10 px-3 py-2 text-[12.5px] text-bad">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {vsSay(c.refused)}
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                      Goes into
                      <select
                        value={where}
                        onChange={(e) => { setWhere(e.target.value); setTrial(null); }}
                        className="max-w-[22rem] rounded-md border border-line bg-surface px-2 py-1.5 text-[13px] text-foreground"
                      >
                        <option value="">Choose a spot or a car to replace</option>
                        {spots.length > 0 && (
                          <optgroup label={room > 0 ? 'A free garage spot' : 'A free spot (your picks already fill them)'}>
                            {spots.map((s) => (
                              <option key={s.id} value={`spot:${s.id}`} disabled={room <= 0}>
                                {s.label} · spot {s.index + 1}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {cars.length > 0 && (
                          <optgroup label="In place of a car (it’s removed)">
                            {cars.map((x) => (
                              <option key={x.key} value={`car:${x.key}`}>
                                {x.label} · {x.where}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                      Plate (optional)
                      <input
                        value={plate}
                        onChange={(e) => { setPlate(e.target.value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 7)); setTrial(null); }}
                        placeholder="ABC 123"
                        className="w-28 rounded-md border border-line bg-surface px-2 py-1.5 font-mono text-[13px] text-foreground uppercase"
                      />
                    </label>
                    <Button size="sm" variant="secondary" disabled={!target || trial?.busy} onClick={tryIt}>
                      {trial?.busy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Try it on this save
                    </Button>
                  </div>
                  {adds > 0 && target?.spot && (
                    <Why>
                      The cars picked under Add vehicles take the first free spots. If one of them lands in this spot, the engine refuses the whole save and writes
                      nothing: then pick a car to replace instead.
                    </Why>
                  )}
                  {trial && !trial.busy && (
                    <p role="status" className={cn('flex items-start gap-2 text-[12.5px]', trial.ok ? 'text-ok' : 'text-bad')}>
                      {trial.ok ? <Check className="mt-0.5 size-4 shrink-0" /> : <X className="mt-0.5 size-4 shrink-0" />}
                      {trial.ok ? `The engine tried it on this save: ${trial.label ?? 'it fits'}. Nothing is kept until you send the edits.` : vsSay(trial.why ?? '')}
                    </p>
                  )}
                  <Button size="sm" className="self-start" disabled={!trial?.ok} onClick={add}>
                    <Plus className="size-3.5" /> Add to changes
                  </Button>
                  <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                    Experimental: two shared cars have loaded on one PS5. It gets its own identities in this save, as any added car does, and the engine reads it back
                    exactly before keeping it. Keep a backup of the save.
                  </p>
                </>
              )}
            </div>
          )}

          {picks.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {picks.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 rounded-lg border border-primary/30 bg-select-soft px-3 py-2 text-[13px]">
                  <span>
                    {x.label} → {x.where}
                    {x.plate && <span className="ml-1 font-mono text-muted-foreground">· {x.plate}</span>}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => setDraft((d) => ({ ...d, garageShared: (d.garageShared ?? []).filter((y) => y.id !== x.id) }))}>
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Section>
  );
}
