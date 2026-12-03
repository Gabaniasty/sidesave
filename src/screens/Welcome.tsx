import { ArrowRight, Gamepad2, Lock, ShieldCheck, Wifi } from 'lucide-react';
import { motion } from 'motion/react';
import { Button, Panel } from '../components/ui';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';

const SLOTS = [
  { name: 'Autosave', note: 'Stays the same' },
  { name: 'Save 1', note: 'Stays the same' },
  { name: 'Save 2', note: 'Your spare, edited', copy: true },
];

const NEEDS = [
  { icon: Gamepad2, title: 'PS5 or PS5 Pro', body: 'With GTA VI and a story save.' },
  { icon: Wifi, title: 'Same home network', body: 'This PC and the PS5 on the same router.' },
  { icon: Lock, title: 'GarlicSaves account', body: 'Free. It unlocks the save copy for editing.' },
];

export function Welcome({ onStart }: { onStart: () => void }) {
  const { state, offline } = useEngine();
  // Real status, read from the engine: is it running, and can it reach GarlicSaves?
  const engineLine = offline ? 'Engine not running' : !state ? 'Starting the engine…' : `Engine ${state.version} ready`;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-16 px-6 py-14 sm:px-12 lg:py-20">
        <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }}
            className="flex flex-col gap-7"
          >
            <span className="text-[12px] font-medium tracking-[0.16em] text-primary uppercase">GTA VI story save editor · PS5</span>
            <h1 className="max-w-[13ch] text-[56px] leading-[0.98] font-semibold tracking-[-0.04em] dark:drop-shadow-[0_4px_30px_rgb(0_0_0/0.7)] sm:text-[68px]">
              Your save. Your rules.
            </h1>
            <p className="max-w-[44ch] text-[17px] leading-relaxed text-foreground/75">
              Money, cars, outfits, weapons, skills and 100% completion. Only a spare copy is edited, so your real
              progress never changes. No jailbreak, nothing installed on the PS5.
            </p>
            <div className="flex flex-wrap items-center gap-5">
              <Button size="lg" onClick={onStart} className="px-7">
                Get started
                <ArrowRight className="size-4" />
              </Button>
              <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <span className={cn('size-2 rounded-full', offline ? 'bg-bad' : state ? 'bg-ok' : 'bg-warn')} />
                {engineLine}
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12, ease: [0.2, 0.7, 0.2, 1] }}
            className="relative"
          >
            <div className="mb-3 grid grid-cols-2 gap-3" aria-hidden="true">
              {(['lucia', 'jason'] as const).map((who, i) => (
                <motion.div
                  key={who}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 + i * 0.1, duration: 0.6 }}
                  className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-tint/10"
                >
                  <img
                    src={`art/${who}-portrait-1200.webp`}
                    alt=""
                    className="size-full object-cover object-[50%_18%] transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                  <span className="absolute bottom-3 left-4 font-heading text-[18px] font-semibold capitalize">{who}</span>
                </motion.div>
              ))}
            </div>
            <Panel className="relative p-2">
              <div className="flex items-center justify-between px-4 pt-3 pb-2 text-[11.5px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                <span>Your saves after editing</span>
                <ShieldCheck className="size-4 text-ok" />
              </div>
              <ul className="flex flex-col gap-1">
                {SLOTS.map((s, i) => (
                  <motion.li
                    key={s.name}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.35 + i * 0.09 }}
                    className={cn(
                      'flex h-14 items-center justify-between gap-4 rounded-xl px-4',
                      s.copy ? 'border border-primary/40 bg-select-soft' : 'bg-tint/[0.04]',
                    )}
                  >
                    <span className="flex items-center gap-3 text-[15px]">
                      {s.copy ? <span className="size-2 rounded-full bg-primary shadow-[0_0_12px_rgb(255_122_77)]" /> : <Lock className="size-3.5 text-muted-foreground" />}
                      {s.name}
                    </span>
                    <span className={cn('text-[13px]', s.copy ? 'font-medium text-select' : 'text-muted-foreground')}>{s.note}</span>
                  </motion.li>
                ))}
              </ul>
            </Panel>
          </motion.div>
        </div>

        <section aria-labelledby="needs" className="grid gap-3 sm:grid-cols-3">
          <h2 id="needs" className="sr-only">
            What you need
          </h2>
          {NEEDS.map(({ icon: Icon, title, body }, i) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 + i * 0.08 }}
            >
              <Panel className="flex h-full items-start gap-4 p-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint/[0.07]">
                  <Icon className="size-5 text-primary" strokeWidth={1.75} />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-[15px] font-medium">{title}</span>
                  <span className="text-[13.5px] leading-relaxed text-muted-foreground">{body}</span>
                </span>
              </Panel>
            </motion.div>
          ))}
        </section>

        <p className="max-w-[90ch] text-[12.5px] leading-relaxed text-muted-foreground/80">
          Based on Save Garage by NotHGM (https://github.com/NotHGM/save-garage). A modified version, not the official
          Save Garage, and not made or supported by NotHGM. Story mode only; GTA Online is never touched. Not affiliated
          with Rockstar Games or Sony Interactive Entertainment.
        </p>
      </div>
    </div>
  );
}
