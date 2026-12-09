/**
 * Save Garage's 3D assets for the Wardrobe's outfit view and the Garage's car view (vendor/save-garage/docs/API.md,
 * GET /api/models3d; ported from ui/app.js m3dManifest). The engine names the assets address (assets.base, by default
 * https://savegarage.dev/assets3d/, "" with 3D off). Its <base>manifest.json is the web3d export
 * ("save-garage-web3d/1"): per character a skinned base body, hair, body-shape poses and mesh layers; garments per
 * character and item id with their layer, the layer masks they cover and a web and a high-detail file; the game's whole
 * looks (high detail only); and vehicles, read by Save Garage's own garage3d.js readGarage.
 *
 * Every file address is checked to be under the assets base before it is used (upstream's rule; the page's CSP allows
 * that one origin besides the engine). The models are fetched and parsed by Save Garage's viewer3d.js, which checks
 * each file before parsing it. The manifest is about 24 MB, so it loads only when a 3D view first opens.
 */
import type { Src } from '@sg-ui/viewer3d.js';
import type { Vehicle } from '@sg-ui/garage3d.js';
import { useEffect, useState } from 'react';
import type { Who } from './draft';
import { ASSETS, assetsBase } from './thumbs';

export type Tiered = { web: Src; hd: Src | null };
export type Char3D = { base: Tiered; hair: Tiered | null; layers: Record<string, string>; poses: Record<string, string> };
export type Item3D = {
  src: Tiered;
  slot: string;
  layer: string;
  hides: [string, string][];
  rgb: [number, number, number] | string | null;
  tint: [number, number, number] | string | null;
  hair: boolean;
};
export type Look3D = { src: Tiered; hair: Tiered | null };
export type Manifest3D = {
  base: string;
  chars: Partial<Record<Who, Char3D>>;
  items: Record<Who, Record<string, Item3D>>;
  looks: Record<Who, Record<string, Look3D>>;
  vehicles: Record<string, Vehicle>;
  hd: boolean;
};

/** The 3D quality: Normal (the web tier, the default) or High (the hd files, picked by the player only). */
export type Quality3D = 'web' | 'hd';
const Q_KEY = 'sidesave-3d-quality';
export const getQuality = (): Quality3D => (localStorage.getItem(Q_KEY) === 'hd' ? 'hd' : 'web');
export const setQuality = (q: Quality3D) => localStorage.setItem(Q_KEY, q);
export const tierOf = (t: Tiered, q: Quality3D): Src => (q === 'hd' && t.hd) || t.web;

const FILE = /^(?!.*\.\.)[A-Za-z0-9_-][A-Za-z0-9_./@-]{0,200}\.glb$/;
const hex = (v: unknown, n: number): v is string => typeof v === 'string' && new RegExp(`^[0-9a-f]{${n}}$`).test(v);

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function read(j: Raw, base: string, readGarage: (j: unknown, b: string) => Record<string, Vehicle>): Manifest3D {
  const src = (x: Raw | null | undefined): Src | null => {
    if (!x || typeof x.file !== 'string' || !FILE.test(x.file)) return null;
    const url = new URL(x.file, base).href;
    const n = Number(x.size ?? x.bytes);
    return url.startsWith(base) ? { url, size: Number.isFinite(n) && n > 0 ? n : 0, meshopt: true } : null;
  };
  const tiers = (x: Raw | null | undefined): Tiered | null => {
    if (!x || typeof x !== 'object') return null;
    const web = src(x.tiers?.web) || src(x);
    const hd = src(x.tiers?.hd) || src(x.hd) || src(x.file_hd ? { file: x.file_hd, bytes: x.bytes_hd } : null);
    return web || hd ? { web: (web || hd)!, hd: hd || null } : null;
  };
  const rgb = (t: unknown): Item3D['rgb'] =>
    typeof t === 'string' && /^#[0-9a-fA-F]{6}$/.test(t)
      ? t
      : Array.isArray(t) && t.length === 3 && t.every((n) => Number.isInteger(n) && n >= 0 && n < 256)
        ? (t as [number, number, number])
        : null;
  const hides = (h: unknown): [string, string][] =>
    (Array.isArray(h) ? h : [])
      .filter((x) => Array.isArray(x) && hex(x[0], 8) && typeof x[1] === 'string' && /^[0-9a-f]{1,64}$/.test(x[1]))
      .slice(0, 64)
      .map((x) => [x[0], x[1]]);

  const out: Manifest3D = { base, chars: {}, items: { lucia: {}, jason: {} }, looks: { lucia: {}, jason: {} }, vehicles: {}, hd: false };
  for (const w of ['lucia', 'jason'] as Who[]) {
    const c = j.characters?.[w];
    const b = tiers(c?.base);
    if (!b) continue;
    const layers: Record<string, string> = {};
    const poses: Record<string, string> = {};
    for (const [g, l] of Object.entries(c.base.mesh_layers || {}).slice(0, 64)) if (hex(g, 16) && hex(l, 8)) layers[g] = l;
    for (const [k, x] of Object.entries((c.poses || {}) as Raw).slice(0, 200)) {
      const f = /^[a-z0-9_+.-]{1,80}$/.test(k) && typeof x?.file === 'string' && /\.json$/.test(x.file) && !x.file.includes('..') ? new URL(x.file, base).href : '';
      if (f.startsWith(base)) poses[k] = f;
    }
    out.chars[w] = { base: b, hair: tiers(c.hair), layers, poses };
  }
  const G: Raw[] = Array.isArray(j.garments) ? j.garments : [];
  for (const [k, list] of Object.entries((j.garments_by_item || {}) as Record<string, unknown>)) {
    const [w, id] = k.split(':') as [Who, string];
    if (!out.items[w] || !hex(id, 8) || !Array.isArray(list)) continue;
    // a hair kit the export has twice (a short stub and the whole style): the biggest file
    const e = list
      .map((i) => G[i as number])
      .filter((g) => g && g.character === w && g.item_id === id && tiers(g))
      .sort((a, b) => (a.slot === 'hair' && b.slot === 'hair' ? (Number(b.bytes) || 0) - (Number(a.bytes) || 0) : 0))[0];
    if (!e) continue;
    out.items[w][id] = {
      src: tiers(e)!,
      slot: typeof e.slot === 'string' ? e.slot.slice(0, 40) : '',
      layer: hex(e.layer, 8) ? e.layer : '',
      hides: hides(e.hides),
      rgb: rgb(e.preset_rgb),
      tint: e.colours_baked === false ? rgb(e.preset_rgb) : null,
      hair: e.strand_hair === true,
    };
  }
  for (const w of ['lucia', 'jason'] as Who[])
    for (const x of (Array.isArray(j.looks?.[w]) ? j.looks[w] : []).slice(0, 2000)) {
      const t = tiers(x);
      const hair = src(x?.hd?.hair) || src(x?.hair);
      if (t && hex(x.outfit_id, 8)) out.looks[w][x.outfit_id] ??= { src: t, hair: hair ? { web: hair, hd: hair } : null };
    }
  try {
    out.vehicles = readGarage(j, base);
  } catch {
    /* no cars then */
  }
  out.hd = Object.values(out.chars).some((c) => c?.base.hd) || Object.values(out.items).some((m) => Object.values(m).some((g) => g.src.hd));
  return out;
}

export type Load3D = { state: 'loading' } | { state: 'off' } | { state: 'failed'; why: string } | { state: 'ready'; m: Manifest3D };

let pending: Promise<Load3D> | null = null;

async function load(): Promise<Load3D> {
  let base = await assetsBase();
  if (!base) return { state: 'off' };
  if (!base.endsWith('/')) base += '/';
  if (!ASSETS.test(base)) return { state: 'off' };
  let j: Raw;
  try {
    const r = await fetch(base + 'manifest.json', { credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', signal: AbortSignal.timeout(90_000) });
    if (!r.ok) return { state: 'failed', why: `savegarage.dev answered with an error (HTTP ${r.status}), so the 3D models list didn’t load.` };
    j = await r.json();
  } catch {
    return {
      state: 'failed',
      why:
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'This computer seems to be offline, so the 3D models list from savegarage.dev didn’t load.'
          : 'The 3D models list from savegarage.dev didn’t load. A firewall, antivirus web protection or a network filter may be blocking the site.',
    };
  }
  if (!String(j?.format || '').startsWith('save-garage-web3d/')) return { state: 'failed', why: 'What came back from savegarage.dev isn’t the 3D models list.' };
  const g3 = await import('@sg-ui/garage3d.js');
  return { state: 'ready', m: read(j, base, g3.readGarage) };
}

/** The 3D manifest, loaded once per run; after a failure the next caller tries again. */
export function load3D(): Promise<Load3D> {
  pending ??= load().then((r) => {
    if (r.state === 'failed') pending = null;
    return r;
  });
  return pending;
}

/** The manifest for a component, loaded on first use (enabled false: not yet). */
export function use3D(enabled = true): Load3D {
  const [s, setS] = useState<Load3D>({ state: 'loading' });
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void load3D().then((r) => live && setS(r));
    return () => {
      live = false;
    };
  }, [enabled]);
  return s;
}

/** Whether this browser can draw WebGL at all (checked once). */
let webgl: boolean | null = null;
export function hasWebGL(): boolean {
  if (webgl === null) {
    try {
      const c = document.createElement('canvas');
      webgl = !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

/** Save Garage's viewer module, loaded once on first use (three.js and the meshopt decoder come with it). */
export const viewerModule = () => import('@sg-ui/viewer3d.js');

/** The message for a model that failed to load (viewer3d.js ModelError codes). */
export const MODEL_ERR: Record<string, string> = {
  offline: 'The 3D model didn’t download. Check the connection and try again.',
  none: 'This 3D model isn’t in Save Garage’s assets.',
  bad: 'This 3D model file couldn’t be read.',
  large: 'This 3D model is too big to show.',
  off: '3D models are turned off in the engine.',
  webgl: 'This computer’s graphics can’t show 3D here (WebGL is off or unavailable).',
};
