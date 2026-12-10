import { ArrowRight, Check, Cloud, CloudOff, Download, Gamepad2, HardDrive, LogIn, PenLine, Send, ShieldCheck, Wifi, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { onlineOrDown, useGarlic } from '../components/GarlicStatus';
import { openHelp } from '../components/HelpCenter';
import { Bar, Button } from '../components/ui';
import { Card, Chip, Page, Section } from '../kit/Page';
import { rise } from '../kit/motion';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { usePcName } from '../shell/Profile';
import { CHECK_KEY } from './Check';

const hello = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

/**
 * Home (0.5.0): a small dashboard, not a poster. A greeting to this PC; three tiles saying how things stand (your PS5,
 * GarlicSaves, the saves kept here); then the one thing to do. First run, that's the setup checklist with a progress
 * bar; after it, the three moves of every session as cards, the next one marked.
 */
export function Welcome({ onStart, onSaves }: { onStart: () => void; onSaves: () => void }) {
  const { state, offline } = useEngine();
  const pc = usePcName();
  const garlic = onlineOrDown(useGarlic());
  const g = state?.garlic;
  const [checked] = useState(() => {
    try {
      return !!localStorage.getItem(CHECK_KEY);
    } catch {
      return false;
    }
  });
  const setup = [
    { key: 'check', icon: Wifi, title: 'Check your connection', text: 'GarlicSaves, IPv6 and your firewall, fixed in one click if needed.', done: checked },
    { key: 'signin', icon: LogIn, title: 'Sign in to GarlicSaves', text: 'The free service that unlocks PS5 saves. Once.', done: !!state && (!g || g.signedIn) },
    { key: 'pair', icon: Gamepad2, title: 'Pair your PS5', text: 'One code on your PS5. It stays paired.', done: !!state?.paired },
  ];
  const doneCount = setup.filter((s) => s.done).length;
  const setupDone = doneCount === 3 && !!state?.console;
  const nextSetup = setup.find((s) => !s.done);
  const starting = !state && !offline;

  const cta = starting ? 'Starting…' : setupDone ? (state?.hasSession ? 'Continue with my saves' : 'Copy my saves') : doneCount ? 'Continue setup' : 'Start setup';

  return (
    <Page
      eyebrow={new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
      title={
        <>
          {hello()}, <span className="text-muted-foreground">{pc}</span>
        </>
      }
      subtitle={
        setupDone
          ? state?.hasSession
            ? 'Your saves are copied and backed up. Pick one, change what you like, send it back.'
            : 'Everything is set up. Copy your saves from the PS5 when you’re ready.'
          : 'Edit your GTA VI story save from this PC. First, a short setup you only ever do once.'
      }
      actions={
        <Button size="lg" onClick={onStart} disabled={starting} className="group">
          {cta}
          <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        </Button>
      }
      width="lg"
    >
      {/* How things stand. */}
      <motion.div variants={rise} className="grid gap-3 sm:grid-cols-3">
        <Stat
          icon={Gamepad2}
          label="PlayStation 5"
          value={state?.console ? state.console.name || 'PS5' : 'Not found yet'}
          chip={state?.paired ? <Chip tone="ok" icon={Check}>Paired</Chip> : state?.console ? <Chip tone="warn">Not paired</Chip> : <Chip tone="neutral">Off or away</Chip>}
        />
        <Stat
          icon={garlic?.level === 'down' ? CloudOff : Cloud}
          label="GarlicSaves"
          value={g?.signedIn ? g.username || 'Signed in' : 'Not signed in'}
          chip={garlic ? <Chip tone={garlic.level === 'down' ? 'bad' : 'ok'}>{garlic.word}</Chip> : <Chip tone="neutral">Checking</Chip>}
        />
        <Stat
          icon={HardDrive}
          label="On this PC"
          value={state?.hasSession ? `${state.slots.length} saves, backed up` : 'No saves yet'}
          chip={
            <button type="button" onClick={onSaves} className="text-[12.5px] font-medium text-select hover:underline">
              My saves
            </button>
          }
        />
      </motion.div>

      {setupDone ? (
        <Section title="Every session" action={<span className="text-[12.5px] text-muted-foreground">Three moves, about five minutes</span>}>
          <motion.div variants={rise} className="grid gap-3 md:grid-cols-3">
            {[
              { icon: Download, title: 'Copy from PS5', text: 'Your saves come over and are backed up here first.', now: !state?.hasSession, done: !!state?.hasSession },
              { icon: PenLine, title: 'Change what you like', text: 'Money, cars, outfits, 100%… on a spare save.', now: !!state?.hasSession && !state.readyToUpload, done: !!state?.readyToUpload },
              { icon: Send, title: 'Send it back', text: 'Locked first, so nothing is lost if anything stops.', now: !!state?.readyToUpload, done: false },
            ].map((m, i) => (
              <Card key={m.title} onClick={onStart} active={m.now} className="flex flex-col gap-4 p-5">
                <span className="flex items-center justify-between">
                  <span className={cn('grid size-10 place-items-center rounded-xl border', m.now ? 'border-primary/20 bg-select-soft text-select' : 'border-line bg-subtle text-muted-foreground')}>
                    <m.icon className="size-[18px]" strokeWidth={1.75} />
                  </span>
                  {m.done ? <Chip tone="ok" icon={Check}>Done</Chip> : m.now ? <Chip>Next</Chip> : <span className="font-mono text-[11.5px] text-faint">0{i + 1}</span>}
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-[15px] font-semibold">{m.title}</span>
                  <span className="text-[13px] leading-snug text-muted-foreground">{m.text}</span>
                </span>
              </Card>
            ))}
          </motion.div>
        </Section>
      ) : (
        <Section title="Set up, once" action={<span className="tabular text-[12.5px] text-muted-foreground">{doneCount} of 3 done</span>}>
          <Card className="flex flex-col gap-1 p-2">
            <div className="px-3 pt-2 pb-3">
              <Bar value={doneCount / 3} done={doneCount === 3} />
            </div>
            {setup.map((s, i) => {
              const now = s === nextSetup;
              return (
                <motion.button
                  key={s.key}
                  type="button"
                  variants={rise}
                  onClick={onStart}
                  className={cn('group flex items-center gap-4 rounded-xl px-3 py-3 text-left transition-colors duration-300 hover:bg-tint/[0.035]', now && 'bg-select-soft/60 hover:bg-select-soft')}
                >
                  <span
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-full border text-[13px] font-semibold',
                      s.done ? 'border-transparent bg-ok text-on-status' : now ? 'border-primary bg-panel text-primary' : 'border-line-strong text-faint',
                    )}
                  >
                    {s.done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={cn('text-[14.5px] font-medium', s.done && 'text-muted-foreground line-through decoration-line-strong')}>{s.title}</span>
                    <span className="truncate text-[13px] text-muted-foreground">{s.text}</span>
                  </span>
                  <s.icon className="size-[18px] shrink-0 text-faint transition-colors group-hover:text-muted-foreground" strokeWidth={1.75} />
                </motion.button>
              );
            })}
          </Card>
        </Section>
      )}

      <motion.div variants={rise} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-subtle/60 px-4 py-3">
        <span className="flex items-center gap-2.5 text-[13.5px] text-muted-foreground">
          <ShieldCheck className="size-[18px] shrink-0 text-ok" />
          Your real save is never touched: you edit a spare, and every original stays backed up on this PC.
        </span>
        <button type="button" onClick={openHelp} className="text-[13px] font-medium text-select hover:underline">
          What does this app change on my PC?
        </button>
      </motion.div>
    </Page>
  );
}

function Stat({ icon: Icon, label, value, chip }: { icon: LucideIcon; label: string; value: string; chip: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-panel p-4 shadow-[var(--glass-shadow)]">
      <span className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <Icon className="size-4" strokeWidth={1.75} />
          {label}
        </span>
        {chip}
      </span>
      <span className="truncate text-[17px] font-semibold tracking-[-0.01em]">{value}</span>
    </div>
  );
}
