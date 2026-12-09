import { rawKey, type Draft } from './draft';
import { POSITION } from './savedata';

export type TeleportPick = NonNullable<Draft['teleportPick']>;

/** The map's choice, which takes the place of a place picked from the list (the raw position edits) and the other way round. */
export function withPick(d: Draft, p: TeleportPick | undefined): Draft {
  const world = { ...d.world };
  if (p) world.teleport = p.kind === 'spot' ? { spot: p.id! } : { marker: { x: p.x, y: p.y, level: p.level } };
  else delete world.teleport;
  const pos = new Set(['x', 'y', 'z'].map((a) => rawKey(POSITION.section, [...POSITION.path, '$' + a])));
  const raw = p ? Object.fromEntries(Object.entries(d.raw ?? {}).filter(([k]) => !pos.has(k))) : d.raw;
  return { ...d, world, raw, teleportPick: p };
}
