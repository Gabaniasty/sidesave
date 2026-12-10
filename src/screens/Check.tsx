import { AlertTriangle, ArrowRight, Check as CheckIcon, ChevronDown, Cloud, Info, Network, ShieldCheck, Activity, Wifi, Wrench, X, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId, useState, type ReactNode } from 'react';
import { useNetCheck } from '../components/HelpCenter';
import { Bar, Button, IconWell } from '../components/ui';
import { Ring } from '../kit/Loader';
import { Callout, Chip, Page, PageFooter } from '../kit/Page';
import { ease, fade, pop, rise } from '../kit/motion';
import { cn } from '../lib/cn';
import type { NetVerdict } from '../lib/shell';

export const CHECK_KEY = 'gta6u-netcheck-ok';

type Status = NetVerdict['status'];
const TONE: Record<Status, 'ok' | 'warn' | 'bad' | 'neutral'> = { fine: 'ok', fixed: 'ok', warn: 'warn', bad: 'bad', info: 'neutral' };
const WORD: Record<Status, string> = { fine: 'OK', fixed: 'Fixed for you', warn: 'Needs a fix', bad: 'Blocked', info: 'Check by hand' };
const ICON: Record<string, LucideIcon> = { garlic: Cloud, ipv6: Network, profile: Wifi, firewall: ShieldCheck };

/** What the list shows while the very first check runs: the usual tests, each with a ring. */
const PENDING: { id: string; title: string }[] = [
  { id: 'garlic', title: 'This PC reaches GarlicSaves' },
  { id: 'ipv6', title: 'IPv6' },
  { id: 'profile', title: 'Your network is Private' },
  { id: 'firewall', title: 'Windows Firewall lets your PS5 in' },
];

/**
 * Setup step 1: the connection check, laid out as a diagnostic. A summary that settles from "Checking…" to "All clear"
 * or "N things to fix", then one card with a row per test (a ring while it runs, a chip when done, its why behind a
 * disclosure). It tests GarlicSaves from this PC (with the engine's own fallbacks), IPv6, the network profile and Windows
 * Firewall for the PS5's connection back, and fixes the system side with one Windows permission prompt, only when the
 * player presses Fix it.
 */
export function Check({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const net = useNetCheck(true);
  const { check, running, fixing, fixNote } = net;
  const bad = check?.verdict.some((v) => v.status === 'bad');
  const next = () => {
    if (!bad) {
      try {
        localStorage.setItem(CHECK_KEY, new Date().toISOString());
      } catch {
        /* asked again next time */
      }
    }
    onNext();
  };

  const verdicts = check?.verdict ?? [];
  const fixes = verdicts.filter((v) => v.fix);
  const toFix = verdicts.filter((v) => v.status === 'warn' || v.status === 'bad').length;
  const byHand = verdicts.filter((v) => v.status === 'info').length;
  const okCount = verdicts.filter((v) => v.status === 'fine' || v.status === 'fixed').length;

  const summary: { key: string; title: string; text: ReactNode; tone: 'select' | 'ok' | 'warn' | 'bad' | 'neutral'; icon?: LucideIcon } = running
    ? { key: 'run', title: 'Checking…', text: 'Testing what a transfer needs. This takes a few seconds.', tone: 'select' }
    : !check
      ? { key: 'fail', title: 'The check couldn’t run', text: 'Try it again. If it keeps failing you can still carry on.', tone: 'bad', icon: X }
      : toFix > 0
        ? {
            key: `fix${toFix}`,
            title: `${toFix} ${toFix === 1 ? 'thing' : 'things'} to fix`,
            text: fixes.length ? 'Press Fix it and choose Yes when Windows asks.' : 'Open the item below to see what to do.',
            tone: bad ? 'bad' : 'warn',
            icon: AlertTriangle,
          }
        : byHand > 0
          ? { key: 'hand', title: 'Almost there', text: `${byHand === 1 ? 'One thing' : `${byHand} things`} to check by hand, below.`, tone: 'neutral', icon: Info }
          : { key: 'ok', title: 'All clear', text: 'Everything a transfer needs works on this PC.', tone: 'ok', icon: CheckIcon };

  const rows: { id: string; title: string; status?: Status; detail?: string; fix?: boolean }[] = check ? verdicts : running ? PENDING : [];

  return (
    <Page
      title="Check your connection"
      subtitle="We test this PC reaching GarlicSaves, IPv6, your Wi-Fi type and Windows Firewall, and fix what we can in one click."
      width="md"
      footer={
        <PageFooter
          onBack={onBack}
          note={running ? 'Checking…' : bad ? 'You can carry on, but a blocked item will likely stop a copy or a send.' : undefined}
          primary={
            fixes.length > 0 ? (
              <div className="flex items-center gap-4">
                <button type="button" onClick={next} disabled={running} className="text-[13px] font-medium text-muted-foreground hover:text-foreground hover:underline disabled:opacity-40">
                  Continue anyway
                </button>
                <Button onClick={() => void net.fix()} disabled={fixing || running}>
                  {fixing ? <Ring className="text-current" /> : <Wrench />}
                  {fixing ? (check?.fixHint?.waiting ?? 'Waiting for Windows…') : fixes.length > 1 ? `Fix ${fixes.length === 2 ? 'both' : 'all'}` : 'Fix it'}
                </Button>
              </div>
            ) : (
              <Button disabled={running} onClick={next}>
                {bad ? 'Continue anyway' : 'Continue'}
                <ArrowRight className="size-4" />
              </Button>
            )
          }
        />
      }
    >
      {/* The verdict, settling as the check finishes. */}
      <motion.div variants={rise} className="flex flex-col gap-4 rounded-2xl border border-line bg-panel p-5 shadow-[var(--glass-shadow)]" aria-live="polite">
        <div className="flex items-center gap-4">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={summary.key} variants={pop} initial="initial" animate="enter" exit="exit">
              <IconWell tone={summary.tone} className="size-12 rounded-2xl [&_svg]:size-[22px]">
                {summary.icon ? <summary.icon strokeWidth={1.75} /> : <Ring className="size-[22px]" />}
              </IconWell>
            </motion.span>
          </AnimatePresence>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={summary.key} variants={fade} initial="initial" animate="enter" exit="exit" className="flex flex-col gap-0.5">
                <span className="text-[19px] font-semibold tracking-[-0.02em]">{summary.title}</span>
                <span className="text-[13.5px] text-muted-foreground">{summary.text}</span>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
            <button type="button" onClick={() => void net.run()} disabled={running || fixing} className="text-[13px] font-medium text-select hover:underline disabled:pointer-events-none disabled:opacity-40">
              Check again
            </button>
            {check && !running && <span className="tabular text-[12px] text-faint">Checked in {(check.ms / 1000).toFixed(1)} s</span>}
          </div>
        </div>
        <Bar value={running || !check ? null : verdicts.length ? okCount / verdicts.length : 0} done={!running && !!check && toFix === 0} />
        <button type="button" onClick={() => void net.run()} disabled={running || fixing} className="self-start text-[13px] font-medium text-select hover:underline disabled:opacity-40 sm:hidden">
          Check again
        </button>
      </motion.div>

      {/* One row per test. */}
      {rows.length > 0 && (
        <motion.ul variants={rise} className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel shadow-[var(--glass-shadow)]" aria-label="Tests">
          {rows.map((v) => (
            <TestRow key={v.id} v={v} busy={running || (fixing && !!v.fix)} />
          ))}
        </motion.ul>
      )}

      {/* The fix: exactly what it changes, and Windows' prompt. */}
      <AnimatePresence initial={false}>
        {fixes.length > 0 && !running && (
          <motion.div key="fix-note" variants={fade} initial="initial" animate="enter" exit="exit">
            <Callout tone="neutral" icon={ShieldCheck}>
              Fix it changes only the items marked “Needs a fix”
              {fixes.some((v) => v.id === 'firewall') && !check?.fixHint ? ' (the firewall rule covers your local network only)' : ''}. {check?.fixHint?.note ?? 'Windows asks first: choose “Yes”. Nothing changes unless you do.'}
            </Callout>
          </motion.div>
        )}
        {fixNote && (
          <motion.div key="fix-result" variants={fade} initial="initial" animate="enter" exit="exit">
            <Callout tone={fixNote.tone === 'ok' ? 'ok' : fixNote.tone === 'bad' ? 'bad' : 'warn'} icon={fixNote.tone === 'ok' ? CheckIcon : AlertTriangle}>
              {fixNote.text}
            </Callout>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div variants={rise}>
        <Disclosure label="Tips if something stays red">
          <ol className="flex flex-col gap-2 text-[13.5px] leading-relaxed text-muted-foreground">
            {[
              'Keep your PS5 and this PC on the same home network (Wi-Fi or cable, same router).',
              'Turn off VPNs on this PC while you use the app. Some antivirus “web shields” get in the way too; the app works round the usual one by itself.',
              'Fix it asks Windows for permission once. Nothing changes unless you choose Yes.',
            ].map((t, i) => (
              <li key={i} className="flex gap-3">
                <span className="tabular mt-px grid size-5 shrink-0 place-items-center rounded-full bg-subtle text-[11.5px] font-semibold text-foreground">{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
        </Disclosure>
      </motion.div>
    </Page>
  );
}

/** One test: its icon well turns from a ring into a status, and its why opens underneath. */
function TestRow({ v, busy }: { v: { id: string; title: string; status?: Status; detail?: string }; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const Icon = ICON[v.id] ?? Activity;
  const tone = v.status ? TONE[v.status] : 'neutral';
  const done = !busy && !!v.status;
  const StatusIcon = v.status === 'info' ? Info : tone === 'ok' ? CheckIcon : tone === 'bad' ? X : AlertTriangle;
  const canOpen = done && !!v.detail;
  return (
    <motion.li layout="position" variants={rise} className="flex flex-col">
      <button
        type="button"
        onClick={() => canOpen && setOpen((o) => !o)}
        aria-expanded={canOpen ? open : undefined}
        aria-controls={canOpen ? id : undefined}
        className={cn('flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-200', canOpen ? 'hover:bg-tint/[0.03]' : 'cursor-default')}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={done ? `s-${v.status}` : 'busy'} variants={pop} initial="initial" animate="enter" exit="exit">
            <IconWell tone={done ? tone : 'neutral'}>{done ? <StatusIcon strokeWidth={2} /> : busy ? <Ring className="size-[18px]" /> : <Icon strokeWidth={1.75} />}</IconWell>
          </motion.span>
        </AnimatePresence>
        <span className={cn('min-w-0 flex-1 truncate text-[14px] font-medium', !done && 'text-muted-foreground')}>{v.title}</span>
        <AnimatePresence mode="wait" initial={false}>
          {done && v.status ? (
            <motion.span key={v.status} variants={pop} initial="initial" animate="enter" exit="exit">
              <Chip tone={tone}>{WORD[v.status]}</Chip>
            </motion.span>
          ) : (
            <motion.span key="wait" variants={fade} initial="initial" animate="enter" exit="exit" className="text-[12.5px] text-faint">
              {busy ? 'Testing' : ''}
            </motion.span>
          )}
        </AnimatePresence>
        {canOpen && <ChevronDown className={cn('size-4 shrink-0 text-faint transition-transform duration-200', open && 'rotate-180')} />}
      </button>
      <AnimatePresence initial={false}>
        {canOpen && open && (
          <motion.div
            id={id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease }}
            className="overflow-hidden"
          >
            <p className="pr-4 pb-3.5 pl-16 text-[13px] leading-relaxed text-muted-foreground">{v.detail}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

function Disclosure({ label, children }: { label: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-col">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1.5 self-start text-[13px] font-medium text-select hover:underline">
        {label}
        <ChevronDown className={cn('size-3.5 transition-transform duration-200', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={id} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease }} className="overflow-hidden">
            <div className="pt-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
