import type { Vehicle } from '@sg-ui/garage3d.js';
import type { Showroom } from '@sg-ui/viewer3d.js';
import { Loader2, Minus, Pause, Play, Plus, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '../lib/cn';
import { getQuality, hasWebGL, MODEL_ERR, setQuality, use3D, viewerModule, type Quality3D } from '../lib/models3d';

type G3 = typeof import('@sg-ui/garage3d.js');
let g3: G3 | null = null;
const g3Module = async () => (g3 ??= await import('@sg-ui/garage3d.js'));
const MB = (n: number) => (n / 1e6).toFixed(n < 1e7 ? 1 : 0);

/** The configuration a car is first shown in: the one closest to its record's part words, else the first civilian one. */
export function firstConfig(gv: Vehicle, words?: string[] | null): string | null {
  const keys = Object.keys(gv.configs);
  if (words?.length && g3) return g3.closestConfig(gv, words);
  return keys.find((k) => !gv.configs[k].emergency) ?? keys[0] ?? null;
}

/**
 * A car in 3D with its mods (Save Garage's assets, drawn by its own viewer3d.js Showroom, assembled by garage3d.js the
 * way upstream's Garage 3D editor does it, ui/app.js geLoad): the configuration's body and parts, each picked part in
 * place of the configuration's own, its livery's stickers. `mods`: {slot hash: part hex}. A part with no 3D model is
 * left off and counted (onMissing). `cfg` / `onCfg`: the game configuration shown (the Look select). With no WebGL, no
 * assets or offline it says so and draws nothing.
 */
export function Car3D({
  model,
  label,
  words,
  mods,
  cfg,
  onCfg,
  onMissing,
  className,
}: {
  model: string | null;
  label: string;
  /** the car's record part words (read()'s mods.words), for the configuration it is first shown in */
  words?: string[] | null;
  mods: Record<string, string>;
  /** the configuration picked in Look, or null for the one closest to the record */
  cfg: string | null;
  onCfg: (c: string) => void;
  onMissing?: (parts: string[]) => void;
  className?: string;
}) {
  const m3 = use3D();
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Showroom | null>(null);
  const shown = useRef('');
  const [quality, setQ] = useState<Quality3D>(getQuality);
  const [ready, setReady] = useState(!!g3);
  const [tick, setTick] = useState(0);
  const [spin, setSpin] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [paint, setPaint] = useState<string | null>(null);
  const webgl = hasWebGL();

  const m = m3.state === 'ready' ? m3.m : null;
  const gv = model && m ? (m.vehicles[model] ?? null) : null;
  const n = !gv || !ready ? null : cfg && gv.configs[cfg] ? cfg : firstConfig(gv, words);
  const modsKey = JSON.stringify(mods);

  useEffect(() => {
    if (!ready) void g3Module().then(() => setReady(true));
  }, [ready]);
  useEffect(() => setPaint(null), [model, n]);

  // the Showroom: made once per quality, disposed of when the view goes
  useEffect(() => {
    if (!gv || !webgl || !host.current) return;
    let live = true;
    void viewerModule()
      .then((mod) => {
        if (!live || !host.current) return;
        try {
          viewer.current = new mod.Showroom(host.current, { quality });
        } catch {
          setErr(MODEL_ERR.webgl);
          return;
        }
        shown.current = '';
        setSpin(!!(viewer.current as unknown as { spin?: boolean }).spin);
        setTick((t) => t + 1);
      })
      .catch(() => setErr('The 3D viewer didn’t load.'));
    const el = host.current;
    const lost = () => setErr('The graphics memory ran out, so the 3D view stopped. Pick Normal quality, then show it again.');
    const spun = (e: Event) => setSpin(!!(e as CustomEvent).detail);
    el.addEventListener('sg-3d-lost', lost);
    el.addEventListener('sg-spin', spun);
    const ro = new ResizeObserver(() => viewer.current?.resize());
    ro.observe(el);
    return () => {
      live = false;
      ro.disconnect();
      el.removeEventListener('sg-3d-lost', lost);
      el.removeEventListener('sg-spin', spun);
      viewer.current?.dispose();
      viewer.current = null;
    };
    // a new viewer only for another quality, or once a car with a model is picked
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!gv, webgl, quality]);

  // the car with its mods, loaded again whenever the car, the look or a part changes (the camera stays on the same car)
  useEffect(() => {
    const v = viewer.current;
    if (!v || !gv || !n || !g3) return;
    const asm = g3.assemble(gv, n, quality, { mods });
    if (!asm) return;
    onMissing?.(asm.missing);
    const ctl = new AbortController();
    const same = shown.current.startsWith(`${model}|`);
    void (async () => {
      try {
        setErr('');
        setBusy('Loading the 3D model…');
        await v.loadAssembly(asm, {
          signal: ctl.signal,
          keepView: same,
          onProgress: (got, total) => setBusy(total ? `Loading the 3D model: ${MB(got)} of ${MB(total)} MB` : `Loading the 3D model: ${MB(got)} MB`),
        });
        if (ctl.signal.aborted) return;
        if (paint) v.setPaint(paint);
        shown.current = `${model}|${n}|${modsKey}`;
        setBusy(null);
      } catch (e) {
        if (ctl.signal.aborted || (e as Error)?.name === 'AbortError') return;
        setBusy(null);
        setErr(MODEL_ERR[(e as { code?: string })?.code ?? ''] ?? MODEL_ERR.offline);
      }
    })();
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, model, n, modsKey, ready]);

  const host3d = (() => {
    try {
      return m ? new URL(m.base).host : 'savegarage.dev';
    } catch {
      return 'savegarage.dev';
    }
  })();
  const frame = (body: React.ReactNode) => (
    <div className={cn('flex flex-col gap-2', className)}>
      <p className="grid aspect-[16/10] w-full place-items-center rounded-2xl border border-dashed border-line px-6 text-center text-[13px] leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
  if (!webgl) return frame(`${MODEL_ERR.webgl} You can still pick parts below.`);
  if (m3.state === 'off') return frame('3D models are turned off in the engine. You can still pick parts below.');
  if (m3.state === 'failed') return frame(m3.why);
  if (m3.state === 'loading' || !ready) return frame(<span className="inline-flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Loading the 3D models list…</span>);
  if (!gv) return frame(`Save Garage’s 3D assets have no model of the ${label} yet. You can still pick parts below.`);

  const v = () => viewer.current;
  const cfgs = Object.keys(gv.configs);
  const sw = n ? g3!.swatches(gv, n, 16) : [];
  const btn = 'grid size-9 place-items-center rounded-lg bg-black/45 text-white/85 backdrop-blur hover:bg-black/65 hover:text-white';
  const sel = 'rounded-md border border-line bg-surface px-1.5 py-1 text-[12.5px] text-foreground disabled:opacity-50';
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-line bg-[radial-gradient(120%_90%_at_50%_15%,#3b3f4d_0%,#16181f_72%)]">
        <div
          ref={host}
          className="absolute inset-0 [&>canvas]:!size-full"
          tabIndex={0}
          role="img"
          aria-label={`3D model: ${label}. Drag to turn, scroll to zoom, arrow keys turn, plus and minus zoom.`}
          onKeyDown={(e) => {
            const k = ({ ArrowLeft: ['turn', -1], ArrowRight: ['turn', 1], '+': ['zoom', -1], '=': ['zoom', -1], '-': ['zoom', 1], '0': ['reset', 0] } as Record<string, [string, number]>)[e.key];
            if (!k || !v()?.renderer) return;
            e.preventDefault();
            if (k[0] === 'turn') v()!.rotate(0.3 * k[1]);
            else if (k[0] === 'zoom') v()!.zoom(k[1] < 0 ? 0.85 : 1 / 0.85);
            else v()!.reset();
          }}
        />
        {busy && (
          <span className="pointer-events-none absolute inset-x-0 top-3 mx-auto flex w-fit items-center gap-2 rounded-full bg-black/55 px-3 py-1 text-[12px] text-white/90" role="status">
            <Loader2 className="size-3.5 animate-spin" />
            {busy}
          </span>
        )}
        {err && <span className="absolute inset-x-3 bottom-16 rounded-lg bg-black/70 px-3 py-2 text-[12px] leading-snug text-white" role="alert">{err}</span>}
        <div className="absolute right-2 bottom-2 left-2 flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="3D view controls">
          <button type="button" className={btn} aria-label="Turn left" title="Turn left" onClick={() => v()?.rotate(-0.3)}><RotateCcw className="size-4" /></button>
          <button type="button" className={btn} aria-label="Zoom in" title="Zoom in" onClick={() => v()?.zoom(0.85)}><Plus className="size-4" /></button>
          <button type="button" className={btn} aria-label="Reset view" title="Reset view" onClick={() => v()?.reset()}><Undo2 className="size-4" /></button>
          <button type="button" className={btn} aria-label="Zoom out" title="Zoom out" onClick={() => v()?.zoom(1 / 0.85)}><Minus className="size-4" /></button>
          <button type="button" className={btn} aria-label="Turn right" title="Turn right" onClick={() => v()?.rotate(0.3)}><RotateCw className="size-4" /></button>
          <button
            type="button"
            className={btn}
            aria-pressed={spin}
            aria-label={spin ? 'Stop the turntable' : 'Turntable'}
            title={spin ? 'Stop the turntable' : 'Turntable'}
            onClick={() => {
              v()?.setSpin(!spin);
              setSpin(!spin);
            }}
          >
            {spin ? <Pause className="size-4" /> : <Play className="size-4" />}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-muted-foreground">
        <label className="flex items-center gap-1.5">
          3D quality
          <select
            className={sel}
            value={quality}
            onChange={(e) => {
              const q = e.target.value === 'hd' ? 'hd' : 'web';
              setQuality(q);
              setQ(q);
            }}
          >
            <option value="web">Normal</option>
            <option value="hd" disabled={!gv.tiers.hd}>High{gv.tiers.hd ? ' (bigger download)' : ' (not for this car)'}</option>
          </select>
        </label>
        {cfgs.length > 1 && (
          <label className="flex items-center gap-1.5">
            Look
            <select className={sel} value={n ?? ''} disabled={!!busy} onChange={(e) => onCfg(e.target.value)}>
              {cfgs.map((c) => (
                <option key={c} value={c}>
                  Game configuration {c}
                  {gv.configs[c].emergency ? ' · Police or emergency' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {sw.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Paint, shown only">
          <span className="mr-1 text-[12px] text-muted-foreground">Paint (shown only, not written)</span>
          {sw.map((c, i) => {
            const on = (paint ?? sw[0]) === c;
            return (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={i === 0 ? 'This look’s own paint' : `Paint ${c}`}
                title={i === 0 ? 'This look’s own paint' : c}
                onClick={() => {
                  setPaint(c);
                  v()?.setPaint(c);
                }}
                className={cn('size-6 rounded-full border-2 transition-transform hover:scale-110', on ? 'border-primary' : 'border-white/20')}
                style={{ background: c }}
              />
            );
          })}
        </div>
      )}
      <p className="text-[11.5px] text-muted-foreground">Model from Save Garage 3D assets ({host3d}).</p>
    </div>
  );
}
