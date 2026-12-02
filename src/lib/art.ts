/**
 * Game pictures for weapons and vehicles. They ship with the save engine (vendor/save-garage/ui/art,
 * copied to public/art by scripts/sync-art). They show GTA VI and are (c) Rockstar Games / Take-Two
 * Interactive, used as a fan-made tool; see public/art/CREDITS.md.
 */
type Pic = [label: string, file: string, w: number, h: number];
type ArtMap = { weapons: Record<string, Pic>; vehicles: Record<string, Pic> };

declare global {
  interface Window {
    SG_ART?: ArtMap;
  }
}

let loading: Promise<ArtMap> | null = null;

export function loadArt(): Promise<ArtMap> {
  if (window.SG_ART) return Promise.resolve(window.SG_ART);
  loading ??= new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'art/pictures.js';
    s.onload = () => resolve(window.SG_ART ?? { weapons: {}, vehicles: {} });
    s.onerror = () => resolve({ weapons: {}, vehicles: {} });
    document.head.appendChild(s);
  });
  return loading;
}

export function vehiclePic(art: ArtMap | null, name?: string, model?: string): string | null {
  if (!art) return null;
  const p = (name && art.vehicles[name]) || (model && art.vehicles[model]);
  return p ? `art/vehicles/${p[1]}` : null;
}

/** A vehicle's picture by the name the game shows (when no model id matches). */
export function vehiclePicByLabel(art: ArtMap | null, label?: string): string | null {
  if (!art || !label) return null;
  const want = label.trim().toLowerCase();
  const p = Object.values(art.vehicles).find((v) => v[0].trim().toLowerCase() === want);
  return p ? `art/vehicles/${p[1]}` : null;
}

export function weaponPic(art: ArtMap | null, spec?: string, label?: string): string | null {
  if (!art) return null;
  let p = spec ? art.weapons[spec] : undefined;
  if (!p && label) p = Object.values(art.weapons).find((w) => w[0].toLowerCase() === label.toLowerCase());
  return p ? `art/weapons/${p[1]}` : null;
}

export type { ArtMap };
