import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn';
import { MAP_IMAGE, MAP_SIZE, toMap } from '../../lib/presets';

type P = { x: number; y: number };
export type MapPin = P & { id: string; name: string; tone: 'bank' | 'store' | 'house' | 'mine' };

const TONE: Record<MapPin['tone'], string> = {
  bank: 'bg-[#f5c542]',
  store: 'bg-white',
  house: 'bg-[#7ee0a8]',
  mine: 'bg-[#ff7ab6]',
};
const MAX_ZOOM = 6;

/**
 * Rockstar's official Leonida map with every place you can teleport to as a dot, exactly where it is in the game
 * (lib/presets.ts, toMap). Scroll or use the buttons to zoom, drag to move around. The green ring is where the save
 * puts you now; the violet pin is where you'll appear after your change.
 */
export function LeonidaMap({ pins, here, target, onPick }: { pins: MapPin[]; here: P; target: (P & { name: string }) | null; onPick: (id: string) => void }) {
  const [view, setView] = useState({ z: 1, x: 0, y: 0 }); // zoom, and the pan in % of the box
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);

  const clamp = (v: { z: number; x: number; y: number }) => {
    const z = Math.min(MAX_ZOOM, Math.max(1, v.z));
    const lim = (100 * (z - 1)) / z; // how far the zoomed map can move before an edge shows
    return { z, x: Math.min(0, Math.max(-lim, v.x)), y: Math.min(0, Math.max(-lim, v.y)) };
  };
  // Zoom by k around a point of the box given in % (cx, cy), keeping that point still.
  const zoomAt = (k: number, cx = 50, cy = 50) =>
    setView((v) => {
      const z = Math.min(MAX_ZOOM, Math.max(1, v.z * k));
      return clamp({ z, x: cx / z - (cx / v.z - v.x), y: cy / z - (cy / v.z - v.y) });
    });

  const pct = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  };

  // The wheel zooms the map, not the page (React's wheel handler can't stop the page from scrolling).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = pct(e);
      zoomAt(e.deltaY < 0 ? 1.25 : 0.8, p.x, p.y);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const h = toMap(here);
  const t = target ? toMap(target) : null;
  const keep = `scale(${1 / view.z})`; // dots keep their size when zoomed

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div
        ref={box}
        className={cn('relative mx-auto w-full touch-none overflow-hidden rounded-2xl border border-line bg-[#2fb7d4] shadow-[var(--glass-shadow)] select-none', view.z > 1 && 'cursor-grab')}
        style={{ aspectRatio: `${MAP_SIZE.w} / ${MAP_SIZE.h}`, maxWidth: `calc(74vh * ${MAP_SIZE.w / MAP_SIZE.h})` }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          drag.current = { ...pct(e), vx: view.x, vy: view.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const p = pct(e);
          setView((v) => clamp({ z: v.z, x: d.vx + (p.x - d.x) / v.z, y: d.vy + (p.y - d.y) / v.z }));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <div className="absolute inset-0 origin-top-left" style={{ transform: `scale(${view.z}) translate(${view.x}%, ${view.y}%)` }}>
          <img src={MAP_IMAGE} alt="Map of Leonida" draggable={false} className="absolute inset-0 size-full" />
          {pins.map((p) => {
            const m = toMap(p);
            return (
              <button
                key={p.id}
                type="button"
                aria-label={`Teleport to ${p.name}`}
                onClick={() => onPick(p.id)}
                className="group absolute -translate-x-1/2 -translate-y-1/2 p-1 hover:z-30"
                style={{ left: `${m.x}%`, top: `${m.y}%` }}
              >
                <span className="block" style={{ transform: keep }}>
                  <span className={cn('block size-2.5 rounded-full ring-[1.5px] ring-black/70 transition-transform group-hover:scale-150', TONE[p.tone])} />
                  <span className="pointer-events-none absolute bottom-full left-1/2 mb-1.5 hidden -translate-x-1/2 rounded-md bg-black/85 px-2 py-0.5 text-[12px] whitespace-nowrap text-white group-hover:block">
                    {p.name}
                  </span>
                </span>
              </button>
            );
          })}
          <span aria-label="Where this save puts you" className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${h.x}%`, top: `${h.y}%` }}>
            <span className="block size-4 rounded-full border-[2.5px] border-ok bg-ok/25 shadow-[0_0_0_3px_rgb(0_0_0/0.35)]" style={{ transform: keep }} />
          </span>
          {t && target && (
            <span className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full" style={{ left: `${t.x}%`, top: `${t.y}%` }}>
              <span className="flex flex-col items-center" style={{ transform: keep, transformOrigin: '50% 100%' }}>
                <span className="mb-1 rounded-md bg-primary px-2 py-0.5 text-[12px] font-medium whitespace-nowrap text-primary-foreground shadow-[var(--lift-2)]">{target.name}</span>
                <span className="-mb-[7px] size-3.5 rounded-full bg-primary ring-[3px] ring-white" />
              </span>
            </span>
          )}
        </div>
        <div className="absolute top-2.5 right-2.5 flex flex-col overflow-hidden rounded-xl border border-line bg-panel/95 text-foreground shadow-[var(--lift-2)] backdrop-blur">
          <button type="button" aria-label="Zoom in" onClick={() => zoomAt(1.5)} className="grid size-8 place-items-center text-muted-foreground transition-colors hover:bg-tint/[0.05] hover:text-foreground">
            <Plus className="size-4" />
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.5)} className="grid size-8 place-items-center border-t border-line text-muted-foreground transition-colors hover:bg-tint/[0.05] hover:text-foreground">
            <Minus className="size-4" />
          </button>
          {view.z > 1 && (
            <button type="button" aria-label="Show all of Leonida" onClick={() => setView({ z: 1, x: 0, y: 0 })} className="grid size-8 place-items-center border-t border-line text-muted-foreground transition-colors hover:bg-tint/[0.05] hover:text-foreground">
              <RotateCcw className="size-3.5" />
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-muted-foreground">
        <Key className="border-[2.5px] border-ok bg-ok/25" label="You now" />
        <Key className="bg-primary ring-2 ring-white" label="Your pick" />
        <Key className="bg-[#f5c542] ring-1 ring-black/60" label="Bank" />
        <Key className="bg-white ring-1 ring-black/60" label="Store" />
        <Key className="bg-[#7ee0a8] ring-1 ring-black/60" label="House" />
        <Key className="bg-[#ff7ab6] ring-1 ring-black/60" label="Your spots" />
        <span className="ml-auto">Scroll to zoom, drag to move</span>
      </div>
    </div>
  );
}

function Key({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn('size-2.5 rounded-full', className)} />
      {label}
    </span>
  );
}
