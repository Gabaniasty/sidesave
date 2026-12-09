/**
 * Outfit share codes (SG1-L-… / SG1-J-…) and outfit files (.sgoutfit.json), with Save Garage's own reader and writer
 * (vendor ui/outfitshare.js, the same format engine/outfitshare.py reads; vendor docs/outfit-share.md). A code or a
 * file is someone else's input: it is read strictly here and again by the engine (POST /api/outfit-editor/import), and
 * an imported outfit only ever goes into the Outfit editor's draft, through the same check as one built by hand.
 */
import '@sg-ui/outfitshare.js';
import type { Who } from './draft';

export type SharedOutfit = { character: Who; label: string; flag: number; kits: [string, string][]; name?: string; pieces?: Record<string, string> };
export type FitNote = { what: 'flag' | 'label'; from: number | string; to: number | string };
type ShareApi = {
  encode: (who: Who, kits: [string, string][], label: string, flag?: number) => string;
  decode: (text: string) => SharedOutfit;
  parseFile: (text: string) => SharedOutfit[];
  buildFile: (outfits: SharedOutfit[]) => string;
  fileName: (base: string) => string;
  fit: (o: SharedOutfit, labels: string[], slotFlag?: number) => [SharedOutfit, FitNote[]];
  MAX_FILE: number;
};

export const outfitShare = (): ShareApi | null => (globalThis as unknown as { SGOutfitShare?: ShareApi }).SGOutfitShare ?? null;

/** the error code a reader or writer threw (share_checksum, …) */
export const shareCode = (e: unknown) => ((e as { code?: string })?.code ?? 'share_bad_file') as string;

export const SHARE_ERR: Record<string, string> = {
  share_empty: 'Paste a code first, or open an outfit file.',
  share_too_long: 'That is too long to be an outfit code. Outfit codes are under 1,000 characters.',
  share_not_code: 'That isn’t an outfit code. Outfit codes start with SG1-L- (Lucia) or SG1-J- (Jason).',
  share_version: 'This code or file was made by a newer version of Save Garage. It can’t be read here yet.',
  share_checksum: 'This code doesn’t add up: a character is wrong or missing. Copy the whole code again and paste it.',
  share_bad_code: 'This code adds up, but what’s in it isn’t a valid outfit, so it wasn’t read.',
  share_bad_file: 'That file isn’t a valid Save Garage outfit file, so it wasn’t read.',
  share_too_big: 'That file is too big for an outfit file (more than 50 outfits, or over 256 KB).',
};

/** Save a text as a file in the downloads. */
export function download(text: string, name: string, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Copy a text; false when the clipboard isn't available. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      /* no clipboard */
    }
    ta.remove();
    return ok;
  }
}
