// Types for Save Garage's own 3D modules, imported from the vendored engine (vite.config.ts aliases @sg-ui to
// vendor/save-garage/ui). Only what this app calls is typed; see the header of each file for the full API.

declare module '@sg-ui/viewer3d.js' {
  export type Src = { url: string; size: number; meshopt?: boolean };
  export type Quality = 'hd' | 'web' | 'simple';
  export class ModelError extends Error {
    code: string;
  }
  export function lowEnd(): boolean;
  export class Viewer {
    constructor(host: HTMLElement, opts?: { view?: [number, number, number]; quality?: Quality; spin?: boolean; lights?: 'studio' | 'room'; floor?: boolean });
    renderer: unknown;
    quality: Quality;
    slots: Map<string, unknown>;
    open(src: Src, opts?: { signal?: AbortSignal }): Promise<unknown>;
    loadBase(src: Src, opts?: { meshLayers?: Record<string, string>; signal?: AbortSignal }): Promise<unknown>;
    putSlot(slot: string, obj: unknown, opts?: { tint?: unknown; layer?: string; hides?: [string, string][]; defer?: boolean }): void;
    removeSlot(slot: string, draw?: boolean): void;
    setHidden(slot: string, hidden: boolean, draw?: boolean): void;
    setPose(pose: unknown, draw?: boolean): void;
    cull(draw?: boolean): void;
    highlight(slot: string | null, draw?: boolean): void;
    preset(name: string): void;
    setLights(mode: 'studio' | 'room', draw?: boolean): void;
    setSpin(on: boolean): void;
    rotate(dx: number, dy?: number): void;
    zoom(f: number): void;
    reset(): void;
    frame(): void;
    render(): void;
    resize(): void;
    dispose(): void;
  }
  export class Showroom extends Viewer {
    constructor(host: HTMLElement, opts?: { quality?: Quality; spin?: boolean });
    loadAssembly(
      asm: { files: unknown[]; hidden: string[]; paint: unknown },
      opts?: { onProgress?: (got: number, total: number) => void; signal?: AbortSignal; keepView?: boolean },
    ): Promise<unknown>;
    setSpin(on: boolean, byUser?: boolean): void;
    setPaint(rgb: string | null, draw?: boolean): void;
  }
}

declare module '@sg-ui/garage3d.js' {
  import type { Src } from '@sg-ui/viewer3d.js';
  export type Config = {
    pieces: string[];
    hidden: string[];
    paint: string | null;
    parts: string[];
    implied?: string[];
    slots: Record<string, string>;
    emergency?: boolean;
    exact?: boolean;
    hd?: Src | null;
  };
  export type Vehicle = {
    name: string;
    make: string;
    configs: Record<string, Config>;
    mods: Record<string, { slot: string; pieces: string[]; hides: string[] }>;
    decals: Record<string, unknown>;
    slotNames?: Record<string, string>;
    palettes?: string[][];
    tiers: { web: unknown; hd?: unknown };
    [k: string]: unknown;
  };
  export type Assembly = { files: { src: Src }[]; hidden: string[]; paint: string | null; tier: string; exact?: boolean; changed: boolean; missing: string[]; bytes: number };
  export const HEX: RegExp;
  export function readGarage(j: unknown, base: string): Record<string, Vehicle>;
  export function assemble(v: Vehicle, n: string, tier?: string, opts?: { mods?: Record<string, string>; clear?: string[] }): Assembly | null;
  export function closestConfig(v: Vehicle, words: string[]): string | null;
  export function modsFromWords(v: Vehicle, n: string, words: string[]): Record<string, string>;
  export function slotOptions(v: Vehicle, slot: string, n: string): string[];
  export function hasModel(v: Vehicle, part: string): boolean;
  export function fitted(v: Vehicle, n: string, mods?: Record<string, string>): Record<string, string>;
  export function swatches(v: Vehicle, n: string, max?: number): string[];
  export function slotLabel(v: Vehicle, slot: string): string;
}

// Save Garage's outfit share codes and files (ui/outfitshare.js, 1.52.0+): a classic script that sets
// window.SGOutfitShare; src/lib/outfitShare.ts types what this app calls.
declare module '@sg-ui/outfitshare.js';

/** Save Garage's Teleport map (ui/teleport-map.js): the ground grid the engine's teleport.py reads, and the map views. */
declare module '@sg-ui/teleport-map.js' {
  export type TpData = { meta: unknown; ground: unknown; world: unknown; base: string };
  export type TpGround =
    | { problem: 'teleport_water' | 'teleport_no_ground' | 'out_of_range' | 'bad_request' }
    | {
        problem?: undefined;
        x: number;
        y: number;
        level: 'street' | 'lowest' | 'upper';
        surface: number;
        z: number;
        street: number | null;
        low: number | null;
        high: number | null;
        deck: boolean;
        confidence: 'ground' | 'shore' | 'lower' | 'upper' | 'deck';
        same: boolean;
      };
  export type TpMap = {
    mode: 'game2d' | 'game3d' | 'dark' | '3d' | '2d';
    setMarker(m: { x: number; y: number; z: number; bad?: boolean } | null): void;
    setNow(m: { x: number; y: number; z: number } | null): void;
    setSpots(s: { id: string; x: number; y: number; z: number; kind?: string }[]): void;
    view(v: 'all' | 'top' | 'now'): void;
    zoom(f: number): void;
    centre(x: number, y: number): void;
    step(): number;
    where(): { x: number; y: number; span: number } | null;
    resize(): void;
    dispose(): void;
  };
  export function loadData(base?: string): Promise<TpData>;
  export function groundAt(G: unknown, x: number, y: number, level?: string): TpGround;
  export function areaOf(x: number, y: number): string;
  export function webglOK(): boolean;
  export const LIFT: number;
  export function createMap(
    host: HTMLElement,
    D: TpData,
    opts: {
      view?: 'dark' | 'game2d' | 'game3d' | 'detail';
      start?: { x: number; y: number; span: number } | null;
      describedBy?: string;
      assetsBase?: string;
      onPick?: (x: number, y: number) => void;
      onSpot?: (id: string) => void;
      onArrow?: (dx: number, dy: number, big: boolean) => void;
    },
  ): Promise<TpMap>;
}
