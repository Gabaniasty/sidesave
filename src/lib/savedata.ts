/** The engine's Save data browser (GET /api/savedata, docs/API.md): every section and value of a save. */
import { api } from './sg';

export type SdSection = { hash: string; name: string | null; bytes: number; readOnly: string | null; risky: boolean };
export type SdItem = {
  key: string | number;
  label: string | number;
  kind: 'object' | 'array' | 'int' | 'float' | 'bool' | 'text' | 'null' | string;
  raw?: string;
  count?: number;
  means?: { kind: string; text: string } | string | null;
  readOnly?: string;
  min?: number;
  max?: number;
};
export type SdNode = { section: string; path: (string | number)[]; total: number; offset: number; items: SdItem[]; readOnly: string | null; risky: boolean };

export const sdSections = (file: string) =>
  api<{ sections: SdSection[] }>('/api/savedata?file=' + encodeURIComponent(file)).then((r) => r.sections);

export const sdNode = (file: string, section: string, path: (string | number)[], offset = 0) =>
  api<SdNode>(
    '/api/savedata?file=' + encodeURIComponent(file) + '&section=' + section + '&path=' + encodeURIComponent(JSON.stringify(path)) + '&offset=' + offset,
  );

/** Where the save keeps your character's position (PlayerPed › Position), found in game-written saves. */
export const POSITION = { section: 'e528fe31', path: ['$0x7a47cb05', '$0xe528fe31', '$0x0c928991'] as (string | number)[] };

export type Position = { x: number; y: number; z: number; raw: { x: string; y: string; z: string } };

export async function readPosition(file: string): Promise<Position | null> {
  try {
    const n = await sdNode(file, POSITION.section, POSITION.path);
    const get = (k: string) => n.items.find((i) => i.key === '$' + k || i.key === k)?.raw;
    const [x, y, z] = ['x', 'y', 'z'].map(get);
    if (x == null || y == null || z == null) return null;
    return { x: Number(x), y: Number(y), z: Number(z), raw: { x, y, z } };
  } catch {
    return null;
  }
}
