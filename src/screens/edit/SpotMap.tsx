import { Crosshair, ImagePlus, MapPin, MapPinned, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/ui';
import { cn } from '../../lib/cn';
import type { Spot } from '../../lib/spots';

type P = { x: number; y: number };
/** Two spots and where each sits on the player's map image, in image pixels: enough for scale and offset (north up). */
type Fit = { a: P; b: P; pa: P; pb: P };

/**
 * The player's spots on a map. With no image: the spots drawn to scale on a plain grid, fitted to their spread.
 * With a map image the player loads from their own computer (kept in this computer's IndexedDB, never shipped with
 * the app), lined up once by clicking two known spots on it, the dots sit on that map.
 */
export function SpotMap({ spots, here, target, onPick }: { spots: Spot[]; here: P; target: P | null; onPick: (s: Spot) => void }) {
  const [img, setImg] = useState<string | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [fit, setFit] = useState<Fit | null>(() => readFit());
  const [lining, setLining] = useState<null | { step: 0 | 1; a?: P; pa?: P }>(null);
    const box = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let url: string | null = null;
    void getMap().then((b) => {
      if (!b) return;
      url = URL.createObjectURL(b);
      setImg(url);
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  // The two spots used to line the map up: the two farthest apart, so the fit is as exact as it gets.
  const pair = useMemo(() => {
    let best: [Spot, Spot] | null = null;
    let d = 0;
    for (let i = 0; i < spots.length; i++)
      for (let j = i + 1; j < spots.length; j++) {
        const k = Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y);
        if (k > d) {
          d = k;
          best = [spots[i], spots[j]];
        }
      }
    return best;
  }, [spots]);

  const onFile = async (f: File | undefined) => {
    if (!f || !f.type.startsWith('image/')) return;
    await putMap(f);
    if (img) URL.revokeObjectURL(img);
    setImg(URL.createObjectURL(f));
    setFit(null);
    writeFit(null);
    if (pair) setLining({ step: 0 });
  };
  const removeMap = async () => {
    await putMap(null);
    if (img) URL.revokeObjectURL(img);
    setImg(null);
    setFit(null);
    writeFit(null);
    setLining(null);
  };

  // World (metres, north up) to the drawing's own units: image pixels with a lined-up map, else a fitted square.
  const toView = useMemo(() => {
    if (img && fit && size) {
      const s = Math.hypot(fit.pb.x - fit.pa.x, fit.pb.y - fit.pa.y) / Math.max(1e-6, Math.hypot(fit.b.x - fit.a.x, fit.b.y - fit.a.y));
      return { w: size.w, h: size.h, f: (p: P) => ({ x: fit.pa.x + s * (p.x - fit.a.x), y: fit.pa.y - s * (p.y - fit.a.y) }) };
    }
    const all = [...spots, here];
    const xs = all.map((p) => p.x);
    const ys = all.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const span = Math.max(x1 - x0, y1 - y0, 200) * 1.15;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    return { w: 1000, h: 1000, f: (p: P) => ({ x: 500 + ((p.x - cx) / span) * 1000, y: 500 - ((p.y - cy) / span) * 1000 }) };
  }, [img, fit, size, spots, here]);

  const clickMap = (e: React.MouseEvent) => {
    if (!lining || !pair || !size || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const p = { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h };
    if (lining.step === 0) setLining({ step: 1, a: pair[0], pa: p });
    else {
      const f: Fit = { a: { x: pair[0].x, y: pair[0].y }, pa: lining.pa!, b: { x: pair[1].x, y: pair[1].y }, pb: p };
      setFit(f);
      writeFit(f);
      setLining(null);
    }
  };

  const showImg = !!img;
  const ready = !showImg || (!!fit && !lining);
  /** A world point as a percentage of the map box. */
  const pct = (p: P) => {
    const v = toView.f(p);
    return { x: (v.x / toView.w) * 100, y: (v.y / toView.h) * 100 };
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div
        ref={box}
        onClick={clickMap}
        className={cn(
          'relative w-full overflow-hidden rounded-2xl border border-line bg-[radial-gradient(ellipse_at_center,rgb(255_255_255/0.05),transparent_70%)]',
          lining && 'cursor-crosshair',
        )}
        style={{ aspectRatio: showImg && size ? `${size.w} / ${size.h}` : '1 / 1' }}
      >
        {showImg && (
          <img
            src={img!}
            alt="Your Leonida map"
            className="absolute inset-0 size-full object-fill select-none"
            draggable={false}
            onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          />
        )}
        {(!showImg || size) && ready && (
          <div className="absolute inset-0">
            {spots.map((s) => {
              const p = pct(s);
              const on = !!target && Math.abs(target.x - s.x) < 0.01 && Math.abs(target.y - s.y) < 0.01;
              return (
                <button
                  key={s.id}
                  type="button"
                  title={s.name}
                  aria-label={`Teleport to ${s.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPick(s);
                  }}
                  className="group absolute -translate-x-1/2 -translate-y-full"
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                >
                  <MapPin
                    className={cn('size-6 drop-shadow-[0_2px_3px_rgb(0_0_0/0.8)] transition-transform group-hover:scale-125', on ? 'fill-primary text-white' : s.fav ? 'fill-[#fbd26b] text-black/70' : 'fill-white text-black/70')}
                    strokeWidth={1.75}
                  />
                  <span className="pointer-events-none absolute top-full left-1/2 mt-0.5 hidden -translate-x-1/2 rounded-md bg-black/85 px-2 py-0.5 text-[12px] whitespace-nowrap text-white group-hover:block">
                    {s.name}
                  </span>
                </button>
              );
            })}
            <span
              className="pointer-events-none absolute grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-ok bg-ok/30 shadow-[0_0_0_4px_rgb(0_0_0/0.35)]"
              style={{ left: `${pct(here).x}%`, top: `${pct(here).y}%` }}
              aria-label="Where this save puts you"
            />
          </div>
        )}
        {lining?.pa && size && (
          <span
            className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-white"
            style={{ left: `${(lining.pa.x / size.w) * 100}%`, top: `${(lining.pa.y / size.h) * 100}%` }}
          />
        )}
        {lining && pair && (
          <div className="pointer-events-none absolute inset-x-3 top-3 rounded-xl bg-black/75 px-4 py-3 text-[13.5px] leading-relaxed backdrop-blur">
            <span className="flex items-center gap-2 font-medium">
              <Crosshair className="size-4 text-primary" />
              Line up the map ({lining.step + 1} of 2)
            </span>
            Click exactly where <strong className="font-medium">{pair[lining.step].name}</strong> is on the map.
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full border-2 border-ok" /> Where this save puts you
        </span>
        <span className="flex items-center gap-1.5">
          <MapPin className="size-3.5 fill-[#fbd26b] text-black/70" /> Favourite
        </span>
        <span className="ml-auto flex gap-2">
          <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
          {showImg ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => pair && setLining({ step: 0 })} disabled={!pair}>
                <RotateCcw className="size-3.5" /> Line up again
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void removeMap()}>
                <X className="size-3.5" /> Remove map
              </Button>
            </>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => file.current?.click()}>
              <ImagePlus className="size-3.5" /> Use your own map image
            </Button>
          )}
        </span>
      </div>
      {!showImg && (
        <p className="flex gap-2 text-[12.5px] leading-relaxed text-muted-foreground">
          <MapPinned className="mt-0.5 size-4 shrink-0" />
          Have a picture of the Leonida map (a screenshot of the pause map works)? Load it here and click where two of your spots are; the dots then sit on
          it. It stays on this computer.
        </p>
      )}
    </div>
  );
}

const FIT_KEY = 'sidesave-map-fit';
function readFit(): Fit | null {
  try {
    return JSON.parse(localStorage.getItem(FIT_KEY) ?? 'null');
  } catch {
    return null;
  }
}
function writeFit(f: Fit | null) {
  try {
    if (f) localStorage.setItem(FIT_KEY, JSON.stringify(f));
    else localStorage.removeItem(FIT_KEY);
  } catch {}
}

/** The map image, in IndexedDB (too big for localStorage). */
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open('sidesave', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function getMap(): Promise<Blob | null> {
  try {
    const d = await db();
    return await new Promise((res) => {
      const q = d.transaction('files').objectStore('files').get('map');
      q.onsuccess = () => res((q.result as Blob) ?? null);
      q.onerror = () => res(null);
    });
  } catch {
    return null;
  }
}
async function putMap(b: Blob | null) {
  try {
    const d = await db();
    await new Promise<void>((res) => {
      const t = d.transaction('files', 'readwrite');
      if (b) t.objectStore('files').put(b, 'map');
      else t.objectStore('files').delete('map');
      t.oncomplete = () => res();
      t.onerror = () => res();
    });
  } catch {}
}
