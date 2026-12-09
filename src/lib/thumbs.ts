/**
 * Garment pictures for the Wardrobe: Save Garage's own catalogue thumbnails, rendered offline from its 3D models and
 * hosted with them (vendor/save-garage/docs/API.md, GET /api/models3d):
 *   <base>thumbs/manifest.json  {"format": "save-garage-thumbs/1", "size": 256, "items": {"lucia": [item ids], ...}}
 *   <base>thumbs/<character>/<item id>.webp
 * <base> is the engine's assets.base (https://savegarage.dev/assets3d/ unless the engine's config names another, or ""
 * with 3D turned off). The engine's page Content-Security-Policy allows pictures and fetches from that origin and no
 * other, so this never asks anywhere else. Only item ids go out (in the picture URLs), nothing about the player or
 * their save. Offline, or with 3D off, there are simply no pictures: every caller has a fallback.
 */
import { useEffect, useState } from 'react';
import { api } from './sg';
import type { Who } from './draft';

export const DEFAULT_ASSETS = 'https://savegarage.dev/assets3d/';

export type Thumbs = {
  /** The picture of one garment for one character, or null when there is none. */
  url: (who: Who, id: string) => string | null;
  /** The pictures' size in pixels (square). */
  size: number;
};

const HEX8 = /^[0-9a-f]{8}$/;
/** An https address, or the engine's own testing form (a local server on 127.0.0.1 or localhost). */
export const ASSETS = /^(https:\/\/[^/\s]+\/|http:\/\/(127\.0\.0\.1|localhost):\d{1,5}\/)[^\s]*$/;

let pending: Promise<Thumbs | null> | null = null;
let failedAt = 0;
/** After a failed load (offline, the site down), how long before a screen that opens asks again. */
const RETRY_MS = 60_000;

export async function assetsBase(): Promise<string | null> {
  try {
    const m = await api<{ assets?: { base?: unknown } }>('/api/models3d');
    const b = m?.assets?.base;
    if (typeof b === 'string') return b; // "" when the engine has 3D (and its pictures) turned off
  } catch {
    /* an engine without /api/models3d: Save Garage's default host */
  }
  return DEFAULT_ASSETS;
}

async function load(): Promise<Thumbs | null> {
  let base = await assetsBase();
  if (!base) return null;
  if (!base.endsWith('/')) base += '/';
  if (!ASSETS.test(base)) return null;
  const r = await fetch(base + 'thumbs/manifest.json', { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error('thumbs manifest: HTTP ' + r.status);
  const m = (await r.json()) as { format?: unknown; size?: unknown; items?: unknown };
  if (m?.format !== 'save-garage-thumbs/1' || !m.items || typeof m.items !== 'object') return null;
  const sets = new Map<string, Set<string>>();
  for (const [who, ids] of Object.entries(m.items as Record<string, unknown>)) {
    if (!/^[a-z]+$/.test(who) || !Array.isArray(ids)) continue;
    sets.set(who, new Set(ids.filter((x): x is string => typeof x === 'string' && HEX8.test(x))));
  }
  const size = typeof m.size === 'number' && m.size > 0 ? m.size : 256;
  return {
    size,
    url: (who, id) => {
      const k = String(id).toLowerCase();
      return sets.get(who)?.has(k) ? `${base}thumbs/${who}/${k}.webp` : null;
    },
  };
}

/** The thumbnails, loaded once per run (null while loading, offline, or with 3D off). */
export function loadThumbs(): Promise<Thumbs | null> {
  if (!pending && Date.now() - failedAt > RETRY_MS) {
    pending = load().catch(() => {
      failedAt = Date.now();
      pending = null;
      return null;
    });
  }
  return pending ?? Promise.resolve(null);
}

export function useThumbs(): Thumbs | null {
  const [t, setT] = useState<Thumbs | null>(null);
  useEffect(() => {
    let live = true;
    void loadThumbs().then((x) => live && setT(x));
    return () => {
      live = false;
    };
  }, []);
  return t;
}

/** Outfit pictures the player put in Save Garage's data folder (GET /api/outfit-art), by the stems upstream uses. */
export type OutfitArt = Record<string, string>;

let artPending: Promise<OutfitArt> | null = null;
export function useOutfitArt(): OutfitArt {
  const [a, setA] = useState<OutfitArt>({});
  useEffect(() => {
    let live = true;
    artPending ??= api<{ items?: unknown }>('/api/outfit-art')
      .then((r) => {
        const out: OutfitArt = {};
        if (r?.items && typeof r.items === 'object')
          for (const [k, v] of Object.entries(r.items as Record<string, unknown>))
            // the engine's own addresses only: its data folder (/api/outfit-art/...) or its page's art folder
            if (typeof v === 'string' && /^(\/api\/outfit-art\/|art\/outfits\/)[\w .-]+$/.test(v)) out[k.toLowerCase()] = v;
        return out;
      })
      .catch(() => ({}));
    void artPending.then((x) => live && setA(x));
    return () => {
      live = false;
    };
  }, []);
  return a;
}

const slug = (s: string | null | undefined) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** An outfit's picture, looked up the way Save Garage's page does (outfit id, character + slot, slot number, name). */
export function outfitArtFor(art: OutfitArt, o: { id?: string; who: Who; slot?: string; slotNum?: number; name?: string | null }): string | null {
  const keys = [
    o.id?.toLowerCase(),
    o.slot && `${o.who}-${o.slot.toLowerCase()}`,
    o.slot && `${o.who[0]}-${o.slot.toLowerCase()}`,
    o.slotNum && `${o.who}-slot-${o.slotNum}`,
    slug(o.name) && `${o.who}-${slug(o.name)}`,
  ];
  for (const k of keys) if (k && art[k]) return art[k];
  return null;
}
