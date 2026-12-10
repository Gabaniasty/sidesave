import { Crosshair, Expand, MapPinned, Minus, Plus, ScanEye } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { TpData, TpGround, TpMap } from '@sg-ui/teleport-map.js';
import { Tag } from '../../components/ui';
import { Ring } from '../../kit/Loader';
import { cn } from '../../lib/cn';
import type { Draft } from '../../lib/draft';
import { withPick } from '../../lib/teleport';
import { ExperimentalTag, Group, Why } from './common';
import './teleportMap.css';

/** GET /api/world's teleport (engine teleport.py read()). */
export type TeleportRead = {
  problem: string | null;
  character?: 'lucia' | 'jason';
  position?: { x: number; y: number; z: number } | null;
  lift: number;
  belowM: number;
  spots: { id: string; area: string; label: string; kind: 'save' | 'ground'; x: number; y: number; z: number; high: boolean }[];
};
type Level = 'street' | 'lowest' | 'upper';
type View = 'dark' | 'game2d' | 'game3d' | 'detail';

const VIEWS: [View, string][] = [
  ['dark', 'Dark map'],
  ['game2d', 'Game map (2D)'],
  ['game3d', 'Game map (3D)'],
  ['detail', 'Detailed 3D'],
];
const LEVELS: [Level, string][] = [
  ['street', 'Street level'],
  ['lowest', 'Lowest level'],
  ['upper', 'Upper floor or roof'],
];
const CONF: Record<string, [string, 'ok' | 'warn' | 'bad']> = {
  ground: ['At street level', 'ok'],
  shore: ['At the water’s edge', 'warn'],
  lower: ['Lowest level', 'warn'],
  upper: ['Upper floor or roof', 'warn'],
  deck: ['Probably a road deck: the game may move you off it', 'bad'],
};
const PROBLEM: Record<string, string> = {
  teleport_water: 'That’s water. Pick a place on land, or a pier or bridge with Upper floor or roof.',
  teleport_no_ground: 'There’s no walkable ground there. Pick another place.',
  out_of_range: 'That’s off the map. Pick a place in Leonida.',
};
const VIEW_KEY = 'gta6unlocks-teleport-view';
const r1 = (v: number) => Math.round(v * 10) / 10;
const f1 = (v: number) => r1(v).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Save Garage's map module and its data, once per run (about 4 MB, from map/ of this app)
let loaded: Promise<{ m: typeof import('@sg-ui/teleport-map.js'); d: TpData }> | null = null;
const load = () =>
  (loaded ??= import('@sg-ui/teleport-map.js').then(async (m) => ({ m, d: await m.loadData('map/') })).catch((e) => {
    loaded = null;
    throw e;
  }));
let lastWhere: { x: number; y: number; span: number } | null = null;
// whether 3D maps can be shown: asked once, as upstream does (S.tpGL). webglOK() makes a WebGL context each time it's
// asked, and a browser drops its oldest context past about 16, which would be the map's own.
let canGL: boolean | null = null;

/**
 * Teleport's map (Save Garage 1.50.0 to 1.56.0, ui/teleport-map.js and teleport-gamemap.js; engine teleport.py,
 * experimental): place a marker anywhere in Leonida, on the game map (flat or tilted in 3D), a dark map or the detailed
 * 3D map. Its height comes from the game's 8 m ground grid exactly as the engine works it out (groundAt is the engine's
 * teleport.ground()), at street level, the lowest level or an upper floor; water and places with no walkable ground
 * are refused. The choice goes out as world.teleport {marker} or {spot}, which writes both copies of the load-in
 * position: the player's and the spawn script's.
 */
export function TeleportMap({ tp, draft, setDraft }: { tp: TeleportRead; draft: Draft; setDraft: (f: (d: Draft) => Draft) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<TpMap | null>(null);
  const [mod, setMod] = useState<{ m: typeof import('@sg-ui/teleport-map.js'); d: TpData } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<View>(() => {
    const v = localStorage.getItem(VIEW_KEY) as View | null;
    return VIEWS.some(([k]) => k === v) ? v! : 'dark';
  });
  const [mode, setMode] = useState<string>('');
  const [level, setLevel] = useState<Level>(() => draft.teleportPick?.level ?? 'street');
  const [marker, setMarker] = useState<{ x: number; y: number } | null>(() => (draft.teleportPick?.kind === 'marker' ? { x: draft.teleportPick.x, y: draft.teleportPick.y } : null));
  const gl = mod ? (canGL ??= mod.m.webglOK()) : true;
  const pick = draft.teleportPick;

  useEffect(() => {
    let live = true;
    load()
      .then((x) => live && setMod(x))
      .catch(() => live && setErr('The map’s data didn’t load, so the map can’t be shown. The places in the list below still work.'));
    return () => {
      live = false;
    };
  }, []);

  const res: TpGround | null = mod && marker ? mod.m.groundAt(mod.d.ground, marker.x, marker.y, level) : null;
  const ok = res && !res.problem ? res : null;

  // a marker placed (map or keyboard): its height from the grid, and the choice when there is ground there
  const place = (x: number, y: number, lv = level) => {
    if (!mod) return;
    const m = { x: r1(x), y: r1(y) };
    setMarker(m);
    const g = mod.m.groundAt(mod.d.ground, m.x, m.y, lv);
    setDraft((d) => withPick(d, g.problem ? undefined : { kind: 'marker', x: m.x, y: m.y, z: g.z, level: lv, label: `${mod.m.areaOf(m.x, m.y)}, marker on the map` }));
  };
  const placeRef = useRef(place);
  placeRef.current = place;
  const spotRef = useRef<(id: string) => void>(() => {});
  spotRef.current = (id: string) => {
    const s = tp.spots.find((x) => x.id === id);
    if (!s) return;
    setMarker(null);
    setDraft((d) => withPick(d, { kind: 'spot', id: s.id, x: s.x, y: s.y, z: s.z, level: 'street', label: `${s.area}, ${s.label}` }));
    map.current?.centre(s.x, s.y);
  };

  // the map: made for the view picked, again when it changes (opening on the place the last one showed)
  useEffect(() => {
    if (!mod || !host.current) return;
    let live = true;
    let made: TpMap | null = null;
    const el = host.current;
    setMode('');
    void mod.m
      .createMap(el, mod.d, {
        view: gl || view === 'dark' || view === 'game2d' ? view : 'dark',
        start: lastWhere,
        describedBy: 'tpm-help',
        onPick: (x, y) => placeRef.current(x, y),
        onSpot: (id) => spotRef.current(id),
        onArrow: (dx, dy, big) => {
          const from = marker ?? tp.position;
          if (!from || !made) return;
          const k = made.step() * (big ? 5 : 1);
          placeRef.current(from.x + dx * k, from.y + dy * k);
        },
      })
      .then((m) => {
        if (!live) return m.dispose();
        made = m;
        map.current = m;
        setMode(m.mode);
      })
      .catch(() => live && setErr('This map view couldn’t be shown. Try another view.'));
    return () => {
      live = false;
      if (made) {
        lastWhere = made.where();
        made.dispose();
      }
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mod, view]);

  // the marks: the marker, where the save loads in now, the named spots
  useEffect(() => {
    const m = map.current;
    if (!m || !mod) return;
    m.setNow(tp.position ?? null);
    m.setSpots(tp.spots.map((s) => ({ id: s.id, x: s.x, y: s.y, z: s.z - (s.kind === 'ground' ? tp.lift : 0), kind: s.kind })));
    const at = pick?.kind === 'spot' ? pick : marker;
    m.setMarker(at ? { x: at.x, y: at.y, z: ok ? ok.z - tp.lift : pick?.kind === 'spot' ? pick.z - tp.lift : 0, bad: !!res?.problem && pick?.kind !== 'spot' } : null);
  }, [mode, mod, tp, marker, ok, res, pick]);

  // a pick made somewhere else (the places list) takes the marker off
  useEffect(() => {
    if (pick?.kind !== 'marker') setMarker(null);
  }, [pick?.kind]);

  const setLv = (lv: Level) => {
    setLevel(lv);
    if (marker) place(marker.x, marker.y, lv);
  };
  const conf = ok ? CONF[ok.confidence] : null;
  const help =
    mode === 'game2d' || mode === 'dark' || mode === '2d'
      ? 'Click or tap the map to place the marker. Drag to move the map, and use the mouse wheel or pinch to zoom. With the keyboard: the arrow keys move the marker (with Shift, further), plus and minus zoom, and 0 shows the whole map.'
      : 'Click or tap the map to place the marker. Drag to move the map, drag with the right mouse button or two fingers to turn it, and use the mouse wheel or pinch to zoom. With the keyboard: the arrow keys move the marker (with Shift, further), plus and minus zoom, T looks straight down and 0 shows the whole map.';

  return (
    <Group
      title={
        <>
          <MapPinned className="size-[18px] text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
          Place a marker on the map
        </>
      }
      note="Anywhere in Leonida: the save loads you in there, on the ground the game’s own height map has at that spot."
      action={<ExperimentalTag label="Experimental, not fully working in the game yet" />}
    >
      <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Map view">
          {VIEWS.map(([k, n]) => {
            const off = !gl && (k === 'game3d' || k === 'detail');
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={view === k}
                disabled={off}
                title={off ? 'This computer can’t show 3D maps' : undefined}
                onClick={() => {
                  setView(k);
                  localStorage.setItem(VIEW_KEY, k);
                }}
                className={cn(
                  'h-8 rounded-full border px-3 text-[13px] transition-colors duration-200 disabled:opacity-40',
                  view === k ? 'border-transparent bg-select-soft font-medium text-select' : 'border-line text-muted-foreground hover:border-line-strong hover:text-foreground',
                )}
              >
                {n}
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex overflow-hidden rounded-full border border-line-strong bg-panel shadow-[var(--lift-1)]">
          <MapTool label="Zoom in" onClick={() => map.current?.zoom(1.5)}>
            <Plus />
          </MapTool>
          <MapTool label="Zoom out" onClick={() => map.current?.zoom(1 / 1.5)}>
            <Minus />
          </MapTool>
          <MapTool label="Show the whole map" onClick={() => map.current?.view('all')}>
            <Expand />
          </MapTool>
          {(mode === 'game3d' || mode === '3d') && (
            <MapTool label="Look straight down" onClick={() => map.current?.view('top')}>
              <ScanEye />
            </MapTool>
          )}
          {tp.position && (
            <MapTool label="Go to where the save loads in now" onClick={() => map.current?.view('now')}>
              <Crosshair />
            </MapTool>
          )}
        </div>
      </div>
      <div className="relative h-[min(68vh,44rem)] min-h-72 w-full overflow-hidden rounded-2xl border border-line bg-[#0a1322]">
        <div ref={host} className="absolute inset-0" />
        {!mode && !err && (
          <div className="absolute inset-0 grid place-items-center text-[13px] text-white/70">
            <span className="flex items-center gap-2">
              <Ring className="size-4 text-white/80" /> Loading the map…
            </span>
          </div>
        )}
        {err && <p className="absolute inset-x-3 bottom-3 rounded-xl bg-bad-soft px-3 py-2 text-[13px] text-bad">{err}</p>}
      </div>
      <p id="tpm-help" className="text-[13px] leading-relaxed text-muted-foreground">
        {help}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[14px] text-muted-foreground">
          Height
          <select value={level} onChange={(e) => setLv(e.target.value as Level)} className="h-9 rounded-full border border-line-strong bg-panel px-3.5 text-[13.5px] text-foreground outline-none focus:border-primary/60">
            {LEVELS.map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <span aria-live="polite" className="flex flex-wrap items-center gap-2 text-[14px]">
          {pick?.kind === 'spot' ? (
            <>
              <Tag tone="select">Named spot</Tag> {pick.label}, {f1(pick.z)} m high
            </>
          ) : marker && res?.problem ? (
            <span className="text-bad">{PROBLEM[res.problem] ?? 'Nothing can be placed there.'}</span>
          ) : ok && marker ? (
            <>
              {conf && <Tag tone={conf[1]}>{conf[0]}</Tag>}
              <span className="tabular">
                X {f1(marker.x)}, Y {f1(marker.y)}, {f1(ok.z)} m high
              </span>
              {level !== 'street' && ok.same && <span className="text-muted-foreground">No other level here, so street level.</span>}
            </>
          ) : (
            <span className="text-muted-foreground">No marker yet.</span>
          )}
        </span>
      </div>
      <Why>
        The height is the walkable surface the game’s height map has in that 8 m square, plus 1.5 m so you land on your feet. Inside a building or on a mission-only
        area the game may move you. Both copies of the position the save keeps are written, the player’s and the one the game loads you in at.
      </Why>
      </div>
    </Group>
  );
}

function MapTool({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-8 place-items-center border-l border-line text-muted-foreground transition-colors first:border-l-0 hover:bg-tint/[0.05] hover:text-foreground [&_svg]:size-4"
    >
      {children}
    </button>
  );
}
