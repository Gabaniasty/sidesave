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
  /**
   * The download's question when the PS5 has more than one GTA VI save folder. Engine 1.56.0: one entry per account
   * and title ID (two store regions of GTA VI on one account count twice), answered with {owner, title}. Older engines
   * sent {id, name, saves} per account.
   */
  accounts?: { id: string; name: string; title?: string; region?: string | null; savedAt?: string | null; saves?: number }[];
  /** How many saves the send-back encrypts as it starts (engine 1.56.0: edits are encrypted once, at send time). */
  encrypts?: number;
  /** Seconds the current stage has waited (engine 1.56.0: the power prompt). */
  stageElapsed?: number;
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
  /** Absent on a save that isn't decrypted yet (engine 1.56.0, decrypt on demand). */
  subtitle?: string;
  /** Absent on a save that isn't decrypted yet: use slotItems(). */
  items?: MoneyItem[];
  /**
   * Engine 1.56.0 decrypts one or two saves at a download and the others when they are opened (POST /api/decrypt-slot).
   * Only on a save not decrypted yet: waiting (not asked for), queued, running, failed (decryptError says why).
   * A save that isn't decrypted is refused (bad_slot) by everything that reads or edits a save.
   */
  decrypt?: 'waiting' | 'queued' | 'running' | 'failed';
  decryptError?: { code: string; detail?: string; until?: number } | null;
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
  /** Story saves left out: damaged, decrypt, layout, or empty (a slot the game hasn't saved in yet, engine 1.53.0). */
  skipped?: { file: string; subtitle?: string; why: string }[];
  job: Job | null;
  fileCount?: number;
  version: string;
  garlic?: {
    signedIn: boolean;
    username?: string;
    refused?: boolean;
    signin: {
      status: string;
      code: string | null;
      link: string | null;
      expiresIn: number | null;
      error: string | null;
      /** Engine 1.56.0: what curl did when the sign-in got no answer, scrubbed of addresses and tokens (Show details). */
      detail?: string | null;
    };
  };
  backupReady?: boolean | null;
  /** Which copy (download) is open: its folder name (YYYYMMDD-HHMMSS), and whether it was sent back already. */
  snapshot?: { date: string; sent: boolean; older: boolean; recovery?: string };
  /**
   * Engine 1.56.0: whether transfer keys can come right now. The send-back is refused with key_service_busy while not
   * ready, so the app checks it before telling the player to delete the save on the PS5. seconds: what's left of a
   * pause or rate limit.
   */
  keyService?: { ready: boolean; why?: 'paused' | 'limited' | 'busy' | 'unreachable' | 'worker' | string | null; seconds?: number | null } | null;
  /** Engine 1.56.0: the open download's GTA VI copy (title ID and store region). */
  titleCopy?: { title: string; region: string | null; several: boolean } | null;
};

export const AUTOSAVE = 'sdimg_sce_sdmemory';
export const isAutosave = (s: Pick<Slot, 'file'>) => s.file === AUTOSAVE;
/** A save the engine has decrypted, so it can be read and edited (every save before engine 1.56.0). */
export const isDecrypted = (s: Pick<Slot, 'decrypt'>) => !s.decrypt;
/** A save's money accounts; none until it is decrypted. */
export const slotItems = (s: Pick<Slot, 'items'>): MoneyItem[] => s.items ?? [];
export const slotTitle = (s: { file: string; subtitle?: string }) =>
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
  repacking: 'Re-packing the save',
  resigning: 'Signing the saves for that account',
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
  decrypt_bad_backup: 'GarlicSaves and the backup service both sent back a damaged copy. Wait a few minutes, then copy your saves again.',
  decrypt_failed: 'Your saves couldn’t be unlocked this time. Nothing on the PS5 changed. Wait a few minutes, then copy your saves again.',
  story_slots_empty: 'Every story save on the PS5 is empty: the game hasn’t saved anything yet. Play until the game saves (or save once in story mode), then copy again.',
  enc_save_empty: 'That save is empty: the game hasn’t saved anything in it yet. Pick another save.',
  bad_slot: 'That save isn’t unlocked yet, or isn’t in the saves copied from your PS5. Pick it again, or copy your saves again.',
  key_service_busy:
    'GarlicSaves can’t hand out transfer keys right now, so nothing was sent and nothing on your PS5 needs to change yet. Your edits are safe on this computer. Wait until the countdown ends, then press Send again.',
  backup_clock: 'This computer’s date and time look wrong, so the backup service refused the request. Set the clock to update automatically (Windows Settings › Time & language), then try again.',
  power_closed: 'The PS5 went into rest mode or turned off at the power step. Restart it fully (Power › Restart PS5, not rest mode), then copy again.',
  upload_stalled:
    'The PS5 stopped taking the save part way and nothing moved for a long time. Your edits are safe on this computer. Restart the PS5, open Data Transfer again and send again; if it stalls again, try the IPv6 tips on this screen.',
  upload_incomplete: 'Not every file reached the PS5. Start Data Transfer on the PS5 and send again.',
  save_autosave_too_big: 'That’s too much for the Autosave. Edit a manual save instead.',
  save_item_limit: 'That’s more than this character’s inventory can hold. Pick fewer items.',
  save_vehicle_limit: 'The garages are full: 40 vehicles at most.',
  no_change: 'Everything you picked is in the save already, so there was nothing to write.',
  save_towers_not_now: 'The cell towers can only be added while The Cartel Heist is under way, after Hidden Charges and before its finale, so nothing was written. Remove Heist prep under Changes.',
  save_intel_not_now: 'Monty’s intel can only be added while The Cartel Heist is under way, after The Missing Link and before its finale, so nothing was written. Remove Heist prep under Changes.',
  save_fix_not_applicable: 'This save isn’t stuck the way that story fix repairs, so nothing was written. Remove the story fix under Changes.',
  save_not_reofferable: 'That missed event can’t be brought back from the save, so nothing was written. Remove it under Changes.',
  save_bad_spot: 'A standout goes only inside a standard garage you already own, and that spot isn’t one, so nothing was written. Pick another spot under Standout vehicles.',
  save_unknown_standout: 'That standout vehicle isn’t in the engine’s catalogue, so nothing was written. Remove it under Changes.',
  save_invalid_standout: 'That standout vehicle’s recipe failed its checks, so nothing was written. Remove it under Changes.',
  save_spot_taken: 'Another car is in the spot picked for a new car, so nothing was written. Copy your saves again and pick a free spot.',
  // the Outfit editor (outfiteditor.py) and the Garage's 3D editor (garage.py MODS), 1.56.0: nothing is written when refused
  save_unknown_state: 'An outfit made in the Outfit editor has a piece worn in a way the game hasn’t used for it, so nothing was written. Open Wardrobe › Outfit editor, then pick another way of wearing it or tick Allow it.',
  save_unknown_label: 'An outfit made in the Outfit editor has a name no game outfit uses, so nothing was written. Pick another name in Wardrobe › Outfit editor, or tick Allow it.',
  save_slot_clash: 'An outfit made in the Outfit editor has two pieces for the same part of the body, which hides it in the game, so nothing was written. Take one of them off in Wardrobe › Outfit editor.',
  save_slot_worn: 'The Outfit editor changed the outfit being worn, which the game keeps as it is, so nothing was written. Edit another slot.',
  save_outfit_slot_twice: 'The same outfit slot is changed in the Outfit editor and under Saved outfits, so nothing was written. Undo one of the two.',
  save_too_many_kits: 'An outfit made in the Outfit editor has more than 60 pieces, so nothing was written. Take some off.',
  save_hides_outfit: 'An outfit made in the Outfit editor has a piece that made the game hide a whole outfit on a PS5, so nothing was written. Take it off.',
  save_unverified_garment: 'An outfit made in the Outfit editor has a piece the game may not show for this character, so nothing was written. Take it off in Wardrobe › Outfit editor.',
  save_unowned_garment: 'An outfit made in the Outfit editor mixes a costume piece with the character’s own clothes, which the game has hidden before, so nothing was written. Take it off.',
  save_garment_dropped: 'An outfit made in the Outfit editor has a piece the game dropped on a PS5, so nothing was written. Take it off.',
  save_experimental_only: 'Some of your edits are experimental, so nothing was written. Turn on Experimental features at the top, or remove those edits under Changes.',
  save_mod_slot_locked: 'One of the mods picked in the Garage’s 3D editor is in a slot the game keeps locked on that car, so nothing was written. Undo it there.',
  save_mod_no_stock: 'One car’s slot can’t go back to stock: every look of that model fills it. Pick a part for it in the Garage’s 3D editor.',
  save_mod_no_record: 'One car picked in the Garage’s 3D editor has no record to write its mods into, so nothing was written. Undo its changes there.',
  save_mod_unknown_part: 'One part picked in the Garage’s 3D editor isn’t one the engine knows for that car, so nothing was written. Undo it there.',
  save_mod_wrong_slot: 'One part picked in the Garage’s 3D editor doesn’t go in that slot, so nothing was written. Undo it there.',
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
  // Engine 1.56.0 names the PS5's own refusal of the power request (SCE_DATA_TRANSFER_ERROR_PROTOCOL_*).
  if (code === 'console_rejected' && /0x12|AUTH_TIMEOUT/.test(detail ?? ''))
    return 'The PS5 didn’t count the power button press in time. Try again and press the power button on the console itself (not the PS button) as soon as you’re asked. If it keeps happening, restart the PS5 from its Power menu first.';
  if (code === 'console_rejected' && /0x11|AUTH_NO_ACCOUNT/.test(detail ?? ''))
    return 'The PS5 has no signed-in account to transfer for. Sign in to your PSN account on the PS5, then try again.';
  if (code === 'console_rejected' && /0x17|MISMATCH_HARDWARE/.test(detail ?? ''))
    return 'The PS5 says this pairing is for different hardware. Forget the pairing and pair this PS5 again.';
  if (code === 'internal' || code === 'tool_failed') return `The engine hit an error it didn’t expect${detail ? `: ${detail}` : '.'}`;
  return known || (detail ? `Something went wrong (${code ?? 'error'}): ${detail}` : 'Something went wrong. Try again.');
};
