/**
 * The bridge to the save engine: Save Garage's local service (GPL-3.0, by NotHGM),
 * documented in vendor/save-garage/docs/API.md. Every feature the engine has is
 * reached through these calls, so a newer engine brings its fixes with it.
 *
 * When the engine isn't running, demo mode answers the same calls from fake data
 * so the app can be tried and filmed without a PS5.
 */
import { fakeApi } from './fake';

export class SgError extends Error {
  code: string;
  detail?: string;
  constructor(code: string, detail?: string) {
    super(code);
    this.code = code;
    this.detail = detail;
  }
}

let demo = new URLSearchParams(location.search).has('demo');
export const isDemo = () => demo;
export function enterDemo() {
  demo = true;
}

export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  if (demo) return fakeApi(path, body) as Promise<T>;
  const post = body !== undefined;
  let r: Response;
  try {
    r = await fetch(path, post
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', signal: AbortSignal.timeout(90_000) }
      : { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new SgError('engine_offline');
  }
  let data: any = null;
  try {
    data = await r.json();
  } catch {
    /* empty body */
  }
  if (!r.ok) throw new SgError(data?.error ?? (r.status >= 500 || r.status === 404 ? 'engine_offline' : 'request_failed'), data?.detail);
  return data as T;
}

export const q = (file: string) => '?file=' + encodeURIComponent(file);

/**
 * Put a decrypted story save into one of the open download's saves (a ready-made save): POST /api/recover-slot with the
 * file as bytes. Starts a "recover" job; the engine keeps the save it replaces (Put the original back undoes it).
 */
export async function recoverSlot(target: string, source: string, selectionId: string, data: ArrayBuffer): Promise<void> {
  if (demo) {
    await fakeApi('/api/recover-slot', { file: target, source, selectionId, size: data.byteLength });
    return;
  }
  const qs = new URLSearchParams({ file: target, source, selectionId });
  let r: Response;
  try {
    r = await fetch('/api/recover-slot?' + qs.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: data,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new SgError('engine_offline');
  }
  if (!r.ok) {
    const e = await r.json().catch(() => null);
    throw new SgError(e?.error ?? 'request_failed', e?.detail);
  }
}

// ---------------------------------------------------------------- state

export type JobKind = 'pair' | 'download' | 'patch' | 'upload' | 'restore' | 'recover' | string;

export type Job = {
  id: number;
  kind: JobKind;
  status: 'running' | 'done' | 'error' | string;
  stage: string;
  needPower?: boolean;
  progress?: { files: number; total: number } | null;
  hint?: { code: string } | null;
  error?: { code: string; detail?: string } | null;
  /** The engine's own step-by-step log of the task (timings and reasons only, no keys or account IDs). */
  log?: unknown[];
  wait?: number | null;
  accounts?: { id: string; name: string; saves: number }[];
};

export type MoneyItem = {
  inv: number;
  idx: number;
  kind: 'bank' | 'savings' | 'cash' | 'stash' | 'pending' | 'other' | string;
  value: number;
  max?: number;
  /** Bank only: the most with extra $85,000 stacks (experimental, may not be spendable). */
  maxStacks?: number;
  experimental?: boolean;
  empty?: boolean;
};

export type Slot = {
  file: string;
  subtitle: string;
  items: MoneyItem[];
  size: number;
  sizeLimit: number | null;
  savedAt: string | null;
  modified: boolean;
  /** A file was put in this save on this computer (a ready-made save); Put the original back undoes it. */
  recovered?: boolean;
  changes: { kind?: string; label?: string; from: unknown; to: unknown }[];
};

export type Console = { host: string; name: string; hostId?: string; firmware?: string; sameSubnet?: boolean };

export type GarlicHealth = { state: 'ok' | 'slow' | 'busy' | 'limited'; kind?: 'keys' | 'job'; seconds?: number; minutes?: number } | null;

export type SgState = {
  /** How GarlicSaves has been answering the engine's own requests in the last 15 minutes. */
  garlicHealth?: GarlicHealth;
  console: Console | null;
  paired: boolean;
  network: { ok: boolean } | null;
  hasSession: boolean;
  readyToUpload: boolean;
  selectionId?: string;
  slots: Slot[];
  skipped?: { file: string; subtitle?: string; why: string }[];
  job: Job | null;
  fileCount?: number;
  version: string;
  garlic?: {
    signedIn: boolean;
    username?: string;
    refused?: boolean;
    signin: { status: string; code: string | null; link: string | null; expiresIn: number | null; error: string | null };
  };
  backupReady?: boolean | null;
};

export const AUTOSAVE = 'sdimg_sce_sdmemory';
export const isAutosave = (s: Pick<Slot, 'file'>) => s.file === AUTOSAVE;
export const slotTitle = (s: Pick<Slot, 'file' | 'subtitle'>) =>
  isAutosave(s) ? 'Autosave' : `Save ${s.file.match(/(\d+)$/) ? Number(s.file.match(/(\d+)$/)![1]) : '?'}`;
export const missionName = (s: Pick<Slot, 'subtitle' | 'file'>) => String(s.subtitle || '').replace(/^\(Autosave\)\s*/, '') || '—';

// ---------------------------------------------------------------- messages

const STAGE: Record<string, string> = {
  pair_waiting_console: 'Waiting for the PS5',
  pair_reading: 'Reading the pairing request',
  paired: 'Paired',
  connecting: 'Connecting to your PS5',
  key_retry: 'The key service was slow, trying again',
  key_rate_wait: 'GarlicSaves is busy, waiting a moment',
  need_power: 'Hold the PS5 power button for 1 second, until it beeps',
  reading_list: 'Reading the save list',
  choose_account: 'Choose the PS5 account',
  downloading: 'Copying your saves',
  decrypting: 'Unlocking your saves',
  ready: 'Your saves are ready',
  patching: 'Applying your changes',
  encrypting: 'Locking the save to your account',
  importing: 'Getting it ready to send',
  ready_to_upload: 'Ready to send',
  preparing: 'Preparing the transfer',
  waiting_console: 'Waiting for Data Transfer on your PS5',
  waiting_receipts: 'Waiting for the last files',
  console_connected: 'PS5 connected: tick User data only, then Start transfer and Yes',
  transferring: 'Sending to your PS5',
  uploaded: 'Your saves are back on the PS5',
  recover_check: 'Checking the save file',
  starting: 'Starting',
};
export const stageText = (s: string | undefined) => (s && STAGE[s]) || 'Working';

const ERR: Record<string, string> = {
  save_unproven_format:
    'One of your Completion picks asks for a collectible type that hasn’t been confirmed on a PS5, so nothing was written. Remove Completion › Collectibles under Changes (or update the app), then save again. Your other picks are kept.',
  unproven_format:
    'One of your Completion picks asks for a collectible type that hasn’t been confirmed on a PS5, so nothing was written. Remove Completion › Collectibles under Changes (or update the app), then save again. Your other picks are kept.',
  save_slot_in_use: 'That outfit slot already holds one of your own outfits, so it was left alone. Pick an outfit whose slot is free.',
  save_item_limit_reached: 'That’s more than this character’s inventory can hold. Pick fewer items.',
  engine_offline: 'The save engine isn’t running. Start it with start.bat and keep its window open.',
  not_signed_in: 'Sign in to GarlicSaves first.',
  invalid_recovery_file: 'That ready-made save doesn’t fit this save slot, so nothing was changed. Pick another of your saves (not the Autosave), or copy your saves from the PS5 again.',
  recovery_import_failed: 'The ready-made save didn’t check out once it was in your save, so nothing was changed. Try again; if it keeps happening, save a report from Help.',
  recovery_interrupted: 'Putting in the ready-made save was stopped before it finished. Nothing was changed. Try again.',
  incomplete_backup: 'The backup of your saves on this PC doesn’t match any more, so nothing was changed. Copy your saves from the PS5 again, then try again.',
  not_paired: 'Pair your PS5 first.',
  console_not_found: 'No PS5 answered at that address. Check the IP address and that the PS5 is on.',
  power_timeout: 'The PS5 power button wasn’t pressed in time. Try again and hold it for 1 second when asked.',
  key_timeout: 'GarlicSaves’ key service didn’t answer in time. Wait a minute and try again.',
  key_rate_limited: 'GarlicSaves is limiting requests right now. Wait a minute and try again.',
  garlic_rate_limited: 'GarlicSaves is limiting requests right now. Wait a minute and try again.',
  key_disabled: 'GarlicSaves refused the sign-in. Sign in again.',
  garlic_key_disabled: 'GarlicSaves refused the sign-in. Sign in again.',
  garlic_unavailable: 'GarlicSaves is down at the moment. Try again later.',
  garlic_unreachable: 'GarlicSaves didn’t answer the check before the copy. That’s almost always GarlicSaves being busy for a moment, not your internet. Wait a minute and try again; if it keeps happening, check that garlicsaves.com opens in your browser.',
  console_timeout: 'The PS5 stopped answering. Check it’s on and on the same network.',
  console_rejected: 'The PS5 refused the connection. Pair it again.',
  no_gta_save: 'No GTA VI save was found on the PS5. Save once in the game, then try again.',
  no_story_slot: 'No story save was found. Save once in story mode, then try again.',
  decrypt_bad: 'GarlicSaves sent back a damaged copy. Try the copy again.',
  upload_incomplete: 'Not every file reached the PS5. Start Data Transfer on the PS5 and send again.',
  save_autosave_too_big: 'That’s too much for the Autosave. Edit a manual save instead.',
  save_item_limit: 'That’s more than this character’s inventory can hold. Pick fewer items.',
  save_vehicle_limit: 'The garages are full: 40 vehicles at most.',
  save_no_free_spot: 'There’s no free garage spot. Give the save another garage, or remove a car in the game.',
  busy: 'Something is still running. Wait for it to finish.',
  selection_changed: 'The open saves changed. Copy them from the PS5 again.',
  internal: 'The engine hit an error it didn’t expect. Its window has the details.',
};
/** The engine's log lines as text (entries are {t, m} or plain strings). */
export const logText = (log?: unknown[]) => (log ?? []).map((e) => (typeof e === 'string' ? e : String((e as { m?: unknown })?.m ?? ''))).join(' | ');

/** True when the job's log shows GarlicSaves' key service kept the PS5 waiting (the engine notes each late key request). */
export const keyServiceSlow = (log?: unknown[]) => /key service|no answer after|derive failed|trying again/i.test(logText(log));

/**
 * How the PS5 closing the connection shows up in the engine's error detail. It's the same failure under several names:
 * a reset (ConnectionReset / WinError 10054 / "reset by peer" / "forcibly closed"), a timeout, or an EOF — the socket
 * closing before or partway through the handshake header, which the engine reports as "EOFError: connection closed
 * after 0/24 bytes" (0 of the 24 header bytes arrived). The engine's own notes (garlic.py) tie this EOF to the key
 * handshake not completing in time. Keep this one list so errorText and droppedEarly always agree on what counts.
 */
const CONNECTION_DROPPED = /ConnectionReset|ConnectionAbort|10054|10053|10058|TimeoutError|timed out|reset by peer|forcibly closed|broken pipe|EOFError|connection closed|closed after \d/i;

/** A copy that stopped after the power-button restart: the PS5 is left on its "Preparing to transfer" screen. */
export const ps5LeftWaiting = (job: Job | null | undefined) =>
  !!job && job.kind === 'download' && job.status === 'error' && ['need_power', 'reading_list', 'choose_account', 'downloading'].includes(job.stage) && job.error?.code !== 'power_timeout';

/** A copy, pair or send that broke off before anything was transferred: worth trying again by itself. */
export const droppedEarly = (job: Job | null | undefined) => {
  if (!job || job.status !== 'error') return false;
  const code = job.error?.code ?? '';
  const detail = job.error?.detail ?? '';
  const t = logText(job.log);
  const reachedPower = /stage: (need_power|reading_list|downloading|decrypting)/.test(t);
  return (
    !reachedPower &&
    (code === 'key_timeout' || code === 'console_timeout' || code === 'garlic_unreachable' || (code === 'download_failed' && CONNECTION_DROPPED.test(detail)))
  );
};

const CLOSE_GAME =
  'Close GTA VI completely first (PS button → highlight GTA VI → Options button → Close Game), then stay on the PS5 home screen with no game or app open.';

export const errorText = (code: string | undefined, detail?: string, log?: unknown[]) => {
  const known = code && (ERR[code] ?? ERR['save_' + code]);
  // The PS5 drops the connection when nothing answers its handshake in time: either GarlicSaves' key service was slow
  // (the engine logs each late key request), or the PS5 itself was busy, usually with a game still open.
  if ((code === 'download_failed' || code === 'pair_failed' || code === 'upload_failed') && CONNECTION_DROPPED.test(detail ?? ''))
    return keyServiceSlow(log)
      ? `The PS5 closed the connection because GarlicSaves’ key service was slow to answer. That’s on GarlicSaves’ side, not your setup. ${CLOSE_GAME} Then press Try again; if it happens again, wait 2–3 minutes before the next try.`
      : `The PS5 closed the connection before the copy started. This usually means a game (GTA VI) is still open or the PS5 was busy. ${CLOSE_GAME} Then press Try again.`;
  if (code === 'key_timeout') return 'GarlicSaves’ key service didn’t answer in time: the consoles GarlicSaves uses to work out transfer keys were busy. Nothing is wrong with your PS5, your network or this app. Wait 2–3 minutes, then try again.';
  if (code === 'console_timeout') return `The PS5 stopped answering. ${CLOSE_GAME} Check it’s on the same network as this computer, then try again.`;
  if (code === 'internal' || code === 'tool_failed') return `The engine hit an error it didn’t expect${detail ? `: ${detail}` : '.'}`;
  return known || (detail ? `Something went wrong (${code ?? 'error'}): ${detail}` : 'Something went wrong. Try again.');
};
