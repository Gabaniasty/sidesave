/**
 * What the assistant panel says (0.5.0): a few short lines for the screen you're on, worked out from the engine's
 * state, and answers to the questions players ask most. Everything here is written in, nothing is guessed online.
 */
import type { SgState } from '../lib/sg';

export type GuideAction = 'saves' | 'help' | 'logs' | 'check' | 'copy' | 'send' | 'changelog';
export type GuideLine = { text: string; action?: { label: string; to: GuideAction } };

export function guideFor(screen: string, s: SgState | null, offline: boolean): GuideLine[] {
  const job = s?.job;
  const running = job?.status === 'running';
  if (offline) return [{ text: 'The save engine isn’t answering. It starts with the app, so give it a few seconds. If it stays off, the Help page shows why.', action: { label: 'Open Help', to: 'help' } }];
  switch (screen) {
    case 'offline':
      return [{ text: 'The save engine isn’t answering yet. It starts with the app; this screen moves on by itself when it does.', action: { label: 'Open Help', to: 'help' } }];
    case 'welcome':
      if (!s?.paired) return [{ text: 'Hi! A short setup first, you only do it once: check your connection, sign in to GarlicSaves and pair your PS5.' }, { text: 'Your real save is never touched. You edit a spare copy, and every original stays backed up on this PC.' }];
      if (s.hasSession) return [{ text: 'Your saves are copied and ready. Pick one, change what you like, then send it back.' }, { text: 'Everything you copy is kept on this PC, so nothing gets lost.', action: { label: 'My saves', to: 'saves' } }];
      return [{ text: 'You’re all set up. Make a spare save in the game, then copy your saves over.' }];
    case 'check':
      return [{ text: 'I’ll test GarlicSaves, IPv6 and your firewall. If something’s off, one click fixes it, and Windows asks you first.' }];
    case 'connect':
      return [{ text: 'Turn your PS5 on, on the same network as this PC. I’ll look for it.' }, { text: 'Not showing up? Wired or Wi-Fi doesn’t matter, but a guest network or VPN can hide it.' }];
    case 'signin':
      return [{ text: 'GarlicSaves is the free service that unlocks PS5 saves. Sign in once with the code; it stays signed in.' }];
    case 'pair':
      return [{ text: 'Pairing lets your PS5 trust this PC. You type one code on the PS5, once.' }];
    case 'copy':
      if (running) return [{ text: job?.stage === 'need_power' ? 'Now hold the PS5 power button for about a second, until it beeps. It restarts into transfer mode; that’s normal.' : 'Copying. Leave the PS5 alone and keep this window open. I’ll tell you when it’s done.' }];
      if (s?.hasSession && job?.kind === 'download' && job.status === 'done') return [{ text: 'All copied and backed up. Next, pick the spare save you made.' }];
      return [{ text: 'First save into an empty slot in the game: that spare is the one you’ll edit.' }, { text: 'Close the game completely before you copy, so the PS5 is on its home screen.' }];
    case 'choose':
      return [{ text: 'Pick the spare save you made. The others go back to your PS5 exactly as they were.' }];
    case 'edit':
      return [{ text: 'Pick your changes. Nothing is written until you press Review and send.' }, { text: 'Each section shows the common picks first. “More options” has the rest.' }];
    case 'send':
    case 'restore':
    case 'restoreAll':
      if (running && job?.kind === 'upload') return [{ text: 'On your PS5: Settings → System → System Software → Data Transfer, then pick Save Garage. Tick User data only.' }];
      return [{ text: 'I lock your save first. Only then do you delete the game’s save on your PS5, so if GarlicSaves goes down nothing is lost.' }, { text: 'Stopped halfway? Your saves are on this PC. My saves gets them back.', action: { label: 'My saves', to: 'saves' } }];
    case 'saves':
      return [{ text: 'Every copy keeps all your saves exactly as they came off the PS5, plus your edits. Pick what to send back.' }];
    case 'done':
      return [{ text: 'Done! Load the spare from the game’s menu (Load Game), not Continue.' }];
    default:
      return [];
  }
}

export type Faq = { q: string; keys: string[]; a: string; action?: { label: string; to: GuideAction } };

export const FAQ: Faq[] = [
  {
    q: 'Where are my saves?',
    keys: ['where', 'saves', 'lost', 'gone', 'folder', 'backup'],
    a: 'On this PC, in the SaveGarage folder: every copy, with your saves as they came off the PS5 and your edits. Nothing is ever deleted there.',
    action: { label: 'Open My saves', to: 'saves' },
  },
  {
    q: 'GarlicSaves is down, what now?',
    keys: ['garlic', 'down', 'offline', 'not working', 'stuck'],
    a: 'Your saves are safe on this PC. Wait until the light at the top says Online, then press Send again, or put your originals back. No need to copy again.',
    action: { label: 'My saves', to: 'saves' },
  },
  {
    q: 'PS5 says CE-112069-9',
    keys: ['ce-112069', 'ce', 'couldn', 'transfer error', '112069'],
    a: 'The PS5 only takes a transfer when the game has no saves on it. Delete the GTA VI saved data on the PS5 (the app tells you when it’s safe), then send again.',
  },
  {
    q: 'My PS5 isn’t found',
    keys: ['not found', 'find', 'connect', 'network', 'ps5'],
    a: 'Put the PS5 and this PC on the same network (no guest Wi-Fi, no VPN). The connection check finds the usual culprits and fixes them.',
    action: { label: 'Run the check', to: 'check' },
  },
  {
    q: 'How do I undo my changes?',
    keys: ['undo', 'original', 'restore', 'revert', 'back'],
    a: 'My saves → Put all my original saves back. It sends your saves exactly as they were before you edited.',
    action: { label: 'My saves', to: 'saves' },
  },
  {
    q: 'What’s new in this version?',
    keys: ['new', 'update', 'version', 'changelog'],
    a: 'Every update, in plain words, is in What’s new.',
    action: { label: 'What’s new', to: 'changelog' },
  },
];

/** The best answer for a typed question, or null. */
export function answer(q: string): Faq | null {
  const t = q.toLowerCase();
  let best: Faq | null = null;
  let score = 0;
  for (const f of FAQ) {
    const s = f.keys.reduce((n, k) => n + (t.includes(k) ? k.length : 0), 0);
    if (s > score) {
      score = s;
      best = f;
    }
  }
  return best;
}
