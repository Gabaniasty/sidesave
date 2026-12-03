import { ArrowRight, Cpu, Download, FileUp, Gamepad2, Link2, Lock, LogIn, Wifi, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { BlurText, Shine } from '../components/fx';
import { Button } from '../components/ui';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';

type Row = { icon: LucideIcon; label: string; value: string; ok: boolean | null };

const NEEDS = [
  { icon: Gamepad2, text: 'PS5 or PS5 Pro with GTA VI and a story save' },
  { icon: Wifi, text: 'This PC and the PS5 on the same network' },
  { icon: Lock, text: 'A free GarlicSaves account' },
];

/**
 * The home screen, like a loader's: the pitch on the left, and on the right a live check of everything the app
 * needs, read from the engine (engine, PS5, GarlicSaves, pairing, copied saves). The button picks up where you left off.
 */
export function Welcome({ onStart, onOpenFile }: { onStart: () => void; onOpenFile: () => void }) {
  const { state, offline } = useEngine();
  const g = state?.garlic;
  const rows: Row[] = [
    { icon: Cpu, label: 'Save engine', value: offline ? 'Not running' : state ? `Ready · ${state.version}` : 'Starting…', ok: offline ? false : state ? true : null },
    { icon: Gamepad2, label: 'PS5', value: state?.console ? `${state.console.name || 'PS5'} · ${state.console.host}` : 'Not connected yet', ok: state ? !!state.console : null },
    { icon: LogIn, label: 'GarlicSaves', value: !state ? '—' : !g ? 'Not needed' : g.signedIn ? (g.username ? `Signed in as ${g.username}` : 'Signed in') : 'Not signed in yet', ok: state ? !g || g.signedIn : null },
    { icon: Link2, label: 'Pairing', value: state?.paired ? 'This PC is paired' : 'Not paired yet', ok: state ? !!state.paired : null },
    {
      icon: Download,
      label: 'Saves',
      value: state?.hasSession ? `${state.slots.length} save${state.slots.length === 1 ? '' : 's'} copied, backed up` : 'Nothing copied yet',
      ok: state ? !!state.hasSession : null,
    },
  ];
  const ready = rows.filter((r) => r.ok).length;
  const started = ready > 1;

  return (
    <div className="@container min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid min-h-full w-full max-w-[1320px] items-center gap-10 px-6 py-10 sm:px-12 @5xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] @5xl:gap-16 lg:py-14">
        <div className="flex flex-col gap-7">
          <motion.span
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
            className="flex items-center gap-3 text-[14px] font-medium text-primary"
          >
            GTA VI story mode · PS5
          </motion.span>
          <h1 className="text-[clamp(44px,6vw,88px)] leading-[0.94] font-semibold tracking-[-0.045em]">
            <BlurText text="Your save." delay={0.05} />
            <br />
            <BlurText text="Your rules." delay={0.25} className="text-primary" />
          </h1>
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45, duration: 0.6 }}
            className="max-w-[46ch] text-[clamp(15px,1.25vw,18px)] leading-relaxed text-foreground/75"
          >
            Money, cars, outfits, weapons, skills and 100% completion. Only a spare copy is edited, so your real progress never changes. No
            jailbreak, nothing installed on the PS5.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.5 }} className="flex flex-wrap items-center gap-4">
            <Button size="lg" onClick={onStart} disabled={!state && !offline} className="relative overflow-hidden px-8">
              <Shine every={5} />
              {started ? 'Continue' : 'Get started'}
              <ArrowRight className="size-4" />
            </Button>
            <Button size="lg" variant="secondary" onClick={onOpenFile} disabled={!state && !offline}>
              <FileUp className="size-4" />
              {state?.localEdit ? 'Back to your file' : 'Open a save file'}
            </Button>
            {started && <span className="text-[13px] text-muted-foreground">Picks up at the first step that isn't done.</span>}
          </motion.div>
          <motion.ul initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="mt-4 flex flex-col gap-2.5">
            {NEEDS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-[13.5px] text-muted-foreground">
                <Icon className="size-4 shrink-0 text-foreground/60" strokeWidth={1.75} />
                {text}
              </li>
            ))}
          </motion.ul>
          <p className="max-w-[70ch] text-[11.5px] leading-relaxed text-muted-foreground/80">
            Based on Save Garage by NotHGM (https://github.com/NotHGM/save-garage). A modified version, not the official Save Garage, and not made or
            supported by NotHGM. Story mode only; GTA Online is never touched. Not affiliated with Rockstar Games or Sony Interactive Entertainment.
          </p>
        </div>

        <motion.section
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.2, duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }}
          className="glass overflow-hidden rounded-[26px]"
          aria-labelledby="check"
        >
          <header className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
            <span id="check" className="text-[15px] font-medium">
              System check
            </span>
            <span className="tabular text-[13px]">
              <span className={ready === rows.length ? 'text-ok' : 'text-foreground'}>{ready}</span>
              <span className="text-muted-foreground">/{rows.length} ready</span>
            </span>
          </header>
          <div className="h-[2px] bg-tint/[0.06]">
            <motion.div className="h-full bg-primary" animate={{ width: `${(ready / rows.length) * 100}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} />
          </div>
          <ul className="flex flex-col p-2">
            {rows.map((r, i) => (
              <CheckRow key={r.label} row={r} delay={0.35 + i * 0.12} />
            ))}
          </ul>
          <p className="border-t border-line px-6 py-4 text-[12.5px] leading-relaxed text-muted-foreground">
            Every save is backed up on this PC before anything is changed, and only the spare you pick is edited.
          </p>
        </motion.section>
      </div>
    </div>
  );
}

/** One line of the check: it "scans" briefly, then shows what the engine reported. */
function CheckRow({ row, delay }: { row: Row; delay: number }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShown(true), delay * 1000 + 350);
    return () => clearTimeout(t);
  }, [delay]);
  const Icon = row.icon;
  const pending = !shown || row.ok === null;
  return (
    <motion.li
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay, duration: 0.4 }}
      className="flex items-center gap-4 rounded-2xl px-4 py-3.5 transition-colors hover:bg-tint/[0.03]"
    >
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl transition-colors', !pending && row.ok ? 'bg-ok-soft text-ok' : 'bg-tint/[0.06] text-muted-foreground')}>
        <Icon className="size-[18px]" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[14.5px] font-medium">{row.label}</span>
        <span className="truncate text-[12.5px] text-muted-foreground">{pending ? 'Checking…' : row.value}</span>
      </span>
      <Status pending={pending} ok={row.ok} />
    </motion.li>
  );
}

function Status({ pending, ok }: { pending: boolean; ok: boolean | null }) {
  if (pending)
    return (
      <span className="flex items-center gap-1" aria-label="Checking">
        {[0, 1, 2].map((k) => (
          <motion.span
            key={k}
            className="size-1.5 rounded-full bg-muted-foreground"
            animate={{ opacity: [0.25, 1, 0.25] }}
            transition={{ duration: 0.9, repeat: Infinity, delay: k * 0.15 }}
          />
        ))}
      </span>
    );
  return (
    <motion.span
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className={cn('rounded-lg px-2.5 py-1 text-[12px] font-medium', ok ? 'bg-ok-soft text-ok' : ok === false ? 'bg-tint/[0.06] text-muted-foreground' : '')}
    >
      {ok ? 'Ready' : 'To do'}
    </motion.span>
  );
}
