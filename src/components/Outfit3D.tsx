import type { Viewer } from '@sg-ui/viewer3d.js';
import { Loader2, Minus, Pause, Play, Plus, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '../lib/cn';
import type { Who } from '../lib/draft';
import { getQuality, hasWebGL, MODEL_ERR, setQuality, tierOf, use3D, viewerModule, type Manifest3D, type Quality3D } from '../lib/models3d';

/** The body shapes the assets carry, as upstream offers them. */
const POSES: [string, string][] = [
  ['named_thin', 'Thin'],
  ['named_regular', 'Average'],
  ['named_midmuscle', 'Toned'],
  ['named_muscle', 'Muscular'],
  ['named_heavy', 'Heavy'],
];
const CAMS: [string, string][] = [
  ['reset', 'Whole'],
  ['face', 'Face'],
  ['torso', 'Torso'],
  ['legs', 'Legs'],
  ['feet', 'Feet'],
  ['back', 'Back'],
];
const poseCache = new Map<string, unknown>();

/**
 * Lucia or Jason in 3D wearing a set of garments (Save Garage's assets, drawn by its own viewer3d.js), as upstream's
 * Wardrobe 3D view does it (ui/app.js w3dApply): the character's skinned base body, each worn garment bound to its
 * bones, the triangles other pieces cover hidden (layer masks), and the base hair unless a strand hairstyle is worn.
 * `look`: the game's own outfit id, shown whole instead on High when the assets have it. Pieces with no model are
 * counted and reported through onMissing. With no WebGL, no assets or offline it says so and draws nothing.
 */
export function Outfit3D({
  who,
  ids,
  look,
  title,
  lit,
  className,
  onMissing,
}: {
  who: Who;
  ids: string[];
  look?: string | null;
  title?: string;
  /** a garment to make stand out */
  lit?: string | null;
  className?: string;
  onMissing?: (ids: string[]) => void;
}) {
  const m3 = use3D();
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const shown = useRef<{ base: string; framed: boolean; broken: Set<string> }>({ base: '', framed: false, broken: new Set() });
  const [quality, setQ] = useState<Quality3D>(getQuality);
  const [pose, setPose] = useState('');
  const [lights, setLights] = useState<'studio' | 'room'>('studio');
  const [spin, setSpin] = useState(false);
  const [busy, setBusy] = useState<{ done: number; of: number } | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const [missing, setMissing] = useState(0);
  const webgl = hasWebGL();

  const m = m3.state === 'ready' ? m3.m : null;
  const C = m?.chars[who];
  const L = look && quality === 'hd' ? m?.looks[who]?.[look] : null;
  const key = ids.join(',');

  // the viewer: made once per quality, disposed of when the view goes
  useEffect(() => {
    if (!C || !webgl || !host.current) return;
    let live = true;
    void viewerModule()
      .then((mod) => {
        if (!live || !host.current) return;
        try {
          viewer.current = new mod.Viewer(host.current, { view: [0.42, 0.1, 1], quality, lights });
        } catch {
          setErr(MODEL_ERR.webgl);
          return;
        }
        shown.current = { base: '', framed: false, broken: new Set() };
        setTick((t) => t + 1);
      })
      .catch(() => setErr('The 3D viewer didn’t load.'));
    const el = host.current;
    const lost = () => setErr('The graphics memory ran out, so the 3D view stopped. Pick Normal quality, then show it again.');
    el.addEventListener('sg-3d-lost', lost);
    const ro = new ResizeObserver(() => viewer.current?.resize());
    ro.observe(el);
    return () => {
      live = false;
      ro.disconnect();
      el.removeEventListener('sg-3d-lost', lost);
      viewer.current?.dispose();
      viewer.current = null;
    };
    // lights are applied live below; the viewer is made again only for another quality or character data
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [C, webgl, quality]);

  // what is worn: the base (or the game's whole look), then the pieces, kept in step with every change
  useEffect(() => {
    const v = viewer.current;
    if (!v || !C || !m) return;
    const ctl = new AbortController();
    void (async () => {
      try {
        setErr('');
        const base = L ? `look:${look}` : who;
        if (shown.current.base !== base) {
          setBusy({ done: 0, of: 1 });
          await v.loadBase(tierOf(L ? L.src : C.base, quality), { meshLayers: L ? {} : C.layers, signal: ctl.signal });
          shown.current = { base, framed: false, broken: new Set() };
          if (pose) await applyPose(v, C.poses[pose], false);
        }
        const want = new Map<string, Manifest3D['items']['lucia'][string] | { src: NonNullable<typeof C.hair>; layer?: string; hides?: []; tint?: null }>();
        if (!L) for (const id of ids) { const g = m.items[who][id]; if (g && !shown.current.broken.has(id)) want.set(id, g); }
        const hair = L ? L.hair : C.hair;
        if (hair && ![...want.values()].some((g) => 'hair' in g && g.hair && g.slot === 'hair')) want.set('base-hair', { src: hair });
        for (const k of [...v.slots.keys()]) if (!want.has(k)) v.removeSlot(k, false);
        const todo = [...want].filter(([k]) => !v.slots.has(k));
        let done = 0;
        setBusy(todo.length ? { done, of: todo.length } : null);
        const got = await Promise.all(
          todo.map(async ([k, g]) => {
            try {
              const obj = await v.open(tierOf(g.src, quality), { signal: ctl.signal });
              setBusy({ done: ++done, of: todo.length });
              return [k, g, obj] as const;
            } catch (e) {
              if ((e as Error)?.name === 'AbortError') throw e;
              shown.current.broken.add(k);
              setBusy({ done: ++done, of: todo.length });
              return null;
            }
          }),
        );
        if (ctl.signal.aborted || !v.renderer) return;
        for (const x of got) if (x) v.putSlot(x[0], x[2], { layer: x[1].layer ?? '', hides: (x[1].hides ?? []) as [string, string][], tint: x[1].tint ?? null, defer: true });
        v.cull(false);
        v.highlight(lit && v.slots.has(lit) ? lit : null, false);
        if (!shown.current.framed) {
          v.frame();
          shown.current.framed = true;
        } else v.render();
        setBusy(null);
        const miss = L ? [] : ids.filter((id) => !m.items[who][id] || shown.current.broken.has(id));
        setMissing(miss.length);
        onMissing?.(miss);
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
        setBusy(null);
        setErr(MODEL_ERR[(e as { code?: string })?.code ?? ''] ?? MODEL_ERR.offline);
      }
    })();
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, who, key, L, quality]);

  useEffect(() => {
    const v = viewer.current;
    if (v?.renderer) v.highlight(lit && v.slots.has(lit) ? lit : null);
  }, [lit]);

  async function applyPose(v: Viewer, url: string | undefined, draw = true) {
    let p: unknown = null;
    if (url) {
      if (!poseCache.has(url)) {
        const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', signal: AbortSignal.timeout(15_000) });
        if (!r.ok) throw Object.assign(new Error('pose'), { code: 'offline' });
        poseCache.set(url, await r.json());
      }
      p = poseCache.get(url);
    }
    v.setPose(p, draw);
  }

  if (!webgl) return <Note className={className}>{MODEL_ERR.webgl} The pictures and the list still show what’s worn.</Note>;
  if (m3.state === 'off') return <Note className={className}>3D models are turned off in the engine.</Note>;
  if (m3.state === 'failed') return <Note className={className}>{m3.why}</Note>;
  if (m && !C) return <Note className={className}>Save Garage’s 3D assets have no model of {who === 'lucia' ? 'Lucia' : 'Jason'} yet.</Note>;

  const poses = C ? POSES.filter(([k]) => C.poses[k]) : [];
  const v = () => viewer.current;
  const btn = 'grid size-8 place-items-center rounded-lg bg-black/40 text-white/85 backdrop-blur hover:bg-black/60 hover:text-white disabled:opacity-40';
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl border border-line bg-[radial-gradient(120%_90%_at_50%_20%,#3a3550_0%,#1b1828_70%)]">
        <div
          ref={host}
          className="absolute inset-0 [&>canvas]:!size-full"
          tabIndex={0}
          role="img"
          aria-label={`3D model: ${who === 'lucia' ? 'Lucia' : 'Jason'}${title ? `, ${title}` : ''}. Drag to turn, scroll to zoom.`}
          onKeyDown={(e) => {
            const k = ({ ArrowLeft: ['turn', -1], ArrowRight: ['turn', 1], '+': ['zoom', -1], '=': ['zoom', -1], '-': ['zoom', 1], '0': ['reset', 0] } as Record<string, [string, number]>)[e.key];
            if (!k || !v()?.renderer) return;
            e.preventDefault();
            if (k[0] === 'turn') v()!.rotate(0.3 * k[1]);
            else if (k[0] === 'zoom') v()!.zoom(k[1] < 0 ? 0.85 : 1 / 0.85);
            else v()!.reset();
          }}
        />
        {(m3.state === 'loading' || busy) && (
          <span className="pointer-events-none absolute inset-x-0 top-3 mx-auto flex w-fit items-center gap-2 rounded-full bg-black/55 px-3 py-1 text-[12px] text-white/90">
            <Loader2 className="size-3.5 animate-spin" />
            {m3.state === 'loading' ? 'Loading the 3D models list…' : busy!.of > 1 ? `Loading ${busy!.done} of ${busy!.of} pieces…` : 'Loading the 3D model…'}
          </span>
        )}
        {err && <span className="absolute inset-x-3 bottom-14 rounded-lg bg-black/70 px-3 py-2 text-[12px] leading-snug text-white">{err}</span>}
        <div className="absolute right-2 bottom-2 left-2 flex flex-wrap items-center justify-center gap-1" role="group" aria-label="3D view controls">
          <button type="button" className={btn} aria-label="Turn left" title="Turn left" onClick={() => v()?.rotate(-0.3)}><RotateCcw className="size-4" /></button>
          <button type="button" className={btn} aria-label="Turn right" title="Turn right" onClick={() => v()?.rotate(0.3)}><RotateCw className="size-4" /></button>
          <button type="button" className={btn} aria-label="Zoom in" title="Zoom in" onClick={() => v()?.zoom(0.85)}><Plus className="size-4" /></button>
          <button type="button" className={btn} aria-label="Zoom out" title="Zoom out" onClick={() => v()?.zoom(1 / 0.85)}><Minus className="size-4" /></button>
          <button type="button" className={btn} aria-label="Reset view" title="Reset view" onClick={() => v()?.reset()}><Undo2 className="size-4" /></button>
          <button
            type="button"
            className={btn}
            aria-pressed={spin}
            aria-label={spin ? 'Stop turning' : 'Turn by itself'}
            title={spin ? 'Stop turning' : 'Turn by itself'}
            onClick={() => {
              v()?.setSpin(!spin);
              setSpin(!spin);
            }}
          >
            {spin ? <Pause className="size-4" /> : <Play className="size-4" />}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {CAMS.map(([k, l]) => (
          <button key={k} type="button" onClick={() => v()?.preset(k)} className="rounded-md border border-line px-2 py-0.5 text-[11.5px] text-muted-foreground hover:border-line-strong hover:text-foreground">
            {l}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[12px] text-muted-foreground">
        {m?.hd && (
          <label className="flex items-center gap-1.5">
            Detail
            <select
              value={quality}
              onChange={(e) => {
                const q = e.target.value === 'hd' ? 'hd' : 'web';
                setQuality(q);
                setQ(q);
              }}
              className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-foreground"
            >
              <option value="web">Normal</option>
              <option value="hd">High (bigger download)</option>
            </select>
          </label>
        )}
        {poses.length > 0 && (
          <label className="flex items-center gap-1.5">
            Body
            <select
              value={pose}
              onChange={(e) => {
                const p = e.target.value;
                setPose(p);
                const vv = v();
                if (vv && C) applyPose(vv, C.poses[p]).catch(() => setErr(MODEL_ERR.offline));
              }}
              className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-foreground"
            >
              <option value="">Story default</option>
              {poses.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex items-center gap-1.5">
          Light
          <select
            value={lights}
            onChange={(e) => {
              const l = e.target.value === 'room' ? 'room' : 'studio';
              setLights(l);
              v()?.setLights(l);
            }}
            className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-foreground"
          >
            <option value="studio">Studio lights</option>
            <option value="room">Soft room light</option>
          </select>
        </label>
      </div>
      {missing > 0 && !busy && (
        <p className="text-[11.5px] text-muted-foreground">
          {missing === 1 ? '1 piece has' : `${missing} pieces have`} no 3D model in Save Garage’s assets yet, so {missing === 1 ? 'it isn’t' : 'they aren’t'} shown. It’s still
          written into the outfit.
        </p>
      )}
      {L && <p className="text-[11.5px] text-muted-foreground">The game’s own look for this outfit, in high detail.</p>}
      {pose && <p className="text-[11.5px] text-muted-foreground">Body shapes are approximate: some clothes don’t follow them exactly.</p>}
    </div>
  );
}

function Note({ className, children }: { className?: string; children: React.ReactNode }) {
  return <p className={cn('rounded-xl border border-dashed border-line px-4 py-6 text-center text-[12.5px] leading-relaxed text-muted-foreground', className)}>{children}</p>;
}
