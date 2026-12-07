/**
 * The eight steps of the flow and where each one stands, worked out from the engine's own state (GET /api/state)
 * and the save picked on this PC. Nothing here is assumed: a step is done only when the engine says so.
 */
import { Download, Gamepad2, Link2, ListChecks, LogIn, Pencil, Upload, Wifi, type LucideIcon } from 'lucide-react';
import { slotTitle, stageText, type SgState, type Slot } from './sg';

export type StepId = 'check' | 'connect' | 'signin' | 'pair' | 'copy' | 'choose' | 'edit' | 'send';

export type StepInfo = {
  id: StepId;
  label: string;
  icon: LucideIcon;
  /** The engine says this part is finished. */
  done: boolean;
  /** The engine is working on it right now (a job, or a sign-in waiting for approval). */
  busy: boolean;
  /** The engine's last job for this step stopped with an error. */
  failed: boolean;
  /** A short line from the engine's state: which PS5, how many saves, the job's stage. */
  detail: string;
  /** The step can be opened: every step before it is done. */
  open: boolean;
};

export const STEP_META: { id: StepId; label: string; icon: LucideIcon }[] = [
  { id: 'check', label: 'Check', icon: Wifi },
  { id: 'connect', label: 'Connect', icon: Gamepad2 },
  { id: 'signin', label: 'Sign in', icon: LogIn },
  { id: 'pair', label: 'Pair', icon: Link2 },
  { id: 'copy', label: 'Copy', icon: Download },
  { id: 'choose', label: 'Choose', icon: ListChecks },
  { id: 'edit', label: 'Edit', icon: Pencil },
  { id: 'send', label: 'Send', icon: Upload },
];

const JOB_OF: Partial<Record<StepId, string[]>> = { pair: ['pair'], copy: ['download'], edit: ['patch'], send: ['upload', 'restore'] };

export function stepInfo(state: SgState | null, slot: Slot | null, changes: number, offline: boolean, checked = true): StepInfo[] {
  const job = state?.job ?? null;
  const g = state?.garlic;
  const slots = state?.slots ?? [];
  const jobFor = (id: StepId) => (job && JOB_OF[id]?.includes(job.kind) ? job : null);
  const progress = (id: StepId) => {
    const j = jobFor(id);
    if (!j || j.status !== 'running') return null;
    const p = j.progress;
    return p && p.total ? `${stageText(j.stage)} · ${Math.min(p.files, p.total)}/${p.total}` : stageText(j.stage);
  };

  const done: Record<StepId, boolean> = {
    check: checked,
    connect: !!state?.console,
    signin: !!state && (!g || g.signedIn),
    pair: !!state?.paired,
    copy: !!state?.hasSession,
    choose: !!slot,
    edit: !!slot?.modified,
    send: job?.kind === 'upload' && job.status === 'done',
  };

  const detail: Record<StepId, string> = {
    check: checked ? 'Connection checked' : 'Test GarlicSaves, IPv6 and the firewall',
    connect: offline ? 'Engine not running' : state?.console ? `${state.console.name || 'PS5'} · ${state.console.host}` : 'No PS5 picked yet',
    signin: !state ? '—' : !g ? 'Not needed' : g.signedIn ? (g.username ? `Signed in as ${g.username}` : 'Signed in') : g.signin.status === 'waiting' ? 'Waiting for your code' : 'Not signed in',
    pair: progress('pair') ?? (state?.paired ? 'Paired with this PC' : 'Not paired yet'),
    copy: progress('copy') ?? (state?.hasSession ? `${slots.length} save${slots.length === 1 ? '' : 's'} copied` : 'Nothing copied yet'),
    choose: slot ? slotTitle(slot) : slots.length ? `${slots.length} to pick from` : 'Copy your saves first',
    edit: progress('edit') ?? (changes ? `${changes} change${changes === 1 ? '' : 's'} picked` : slot?.modified ? 'Changes saved' : 'No changes yet'),
    send: progress('send') ?? (done.send ? 'Back on your PS5' : state?.readyToUpload ? 'Ready to send' : 'Not sent yet'),
  };

  let reachable = !offline && !!state;
  return STEP_META.map((m) => {
    const j = jobFor(m.id);
    const busy = (j?.status === 'running') || (m.id === 'signin' && !!g && !g.signedIn && (g.signin.status === 'waiting' || g.signin.status === 'starting'));
    const info: StepInfo = { ...m, done: done[m.id], busy, failed: j?.status === 'error', detail: detail[m.id], open: reachable };
    reachable = reachable && done[m.id];
    return info;
  });
}
