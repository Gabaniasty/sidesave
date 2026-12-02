/**
 * The player's own teleport spots. Every position read from a save is a real place in the game, on solid ground, so
 * each one is kept here (on this computer only) and grows into a personal Leonida atlas as they play and copy their
 * saves again. A spot can be renamed or deleted; positions within 3 metres count as the same spot.
 */
export type Spot = { id: string; name: string; x: number; y: number; z: number; added: string; fav?: boolean };

const KEY = 'sidesave-spots';
const NEAR = 3;

export function loadSpots(): Spot[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((s) => s && Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.z)) : [];
  } catch {
    return [];
  }
}

export function saveSpots(spots: Spot[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(spots));
  } catch {}
}

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < NEAR;

/** Adds the positions not in the list yet (named after where they came from); returns the same list when none is new. */
export function mergeSpots(spots: Spot[], found: { name: string; x: number; y: number; z: number }[]): Spot[] {
  const out = [...spots];
  for (const f of found) {
    if (out.some((s) => near(s, f))) continue;
    out.push({ id: `${Date.now().toString(36)}-${out.length}`, name: f.name, x: f.x, y: f.y, z: f.z, added: new Date().toISOString().slice(0, 10) });
  }
  return out.length === spots.length ? spots : out;
}
