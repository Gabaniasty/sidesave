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

/** Labels and names lowered, with spacing and punctuation dropped: "'73 Injection" and "73 injection" meet. */
const loose = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

type VehicleIndex = { byLabel: Map<string, Pic>; byLoose: Map<string, Pic> };
const indexes = new WeakMap<ArtMap, VehicleIndex>();
function vehicleIndex(art: ArtMap): VehicleIndex {
  let ix = indexes.get(art);
  if (!ix) {
    ix = { byLabel: new Map(), byLoose: new Map() };
    for (const p of Object.values(art.vehicles)) {
      const l = p[0].trim().toLowerCase();
      if (!ix.byLabel.has(l)) ix.byLabel.set(l, p);
      if (!ix.byLoose.has(loose(p[0]))) ix.byLoose.set(loose(p[0]), p);
    }
    indexes.set(art, ix);
  }
  return ix;
}

/**
 * A vehicle's picture from the engine's art, by every key it might be filed under: the model name, the 8-hex model
 * hash, the name without a damaged/broken-up suffix (bus2_dmg is the bus2), then the picture whose label is the
 * vehicle's name (ignoring case, spacing and punctuation). Null when the engine has no picture of it.
 * scripts/vehicle-pictures.py counts the catalogue's models this finds.
 */
export function vehiclePic(art: ArtMap | null, name?: string | null, model?: string | null, label?: string | null): string | null {
  if (!art) return null;
  const v = art.vehicles;
  const keys = [name, model, model?.toLowerCase(), name?.toLowerCase(), name?.replace(/_(dmg|frag|damaged|broken)$/i, '')];
  let p: Pic | undefined;
  for (const k of keys) if (k && (p = v[k])) break;
  if (!p && label) {
    const ix = vehicleIndex(art);
    p = ix.byLabel.get(label.trim().toLowerCase()) ?? (loose(label) ? ix.byLoose.get(loose(label)) : undefined);
  }
  return p ? `art/vehicles/${p[1]}` : null;
}

/** A vehicle's picture by the name the game shows (when no model id matches). */
export function vehiclePicByLabel(art: ArtMap | null, label?: string | null): string | null {
  return vehiclePic(art, null, null, label);
}

export function weaponPic(art: ArtMap | null, spec?: string, label?: string): string | null {
  if (!art) return null;
  let p = spec ? art.weapons[spec] : undefined;
  if (!p && label) p = Object.values(art.weapons).find((w) => w[0].toLowerCase() === label.toLowerCase());
  return p ? `art/weapons/${p[1]}` : null;
}

export type { ArtMap };
