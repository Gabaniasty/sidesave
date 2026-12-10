import { ArrowRight, Check, ChevronDown, Gamepad2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import { ErrorNote } from '../components/layout';
import { Button, IconWell } from '../components/ui';
import { Dots, Ring } from '../kit/Loader';
import { Chip, Page, PageFooter, Path } from '../kit/Page';
import { ease, fade, pop, rise } from '../kit/motion';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { api, errorText, type Console } from '../lib/sg';

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

/**
 * Step 2, laid out as a scanner: a calm radar in the middle while the app looks for the PS5 on this network, consoles
 * popping in as cards underneath, and everything for when it can't find one (tips, typing the IP address) folded into
 * "Can't find it?".
 */
export function Connect({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { state, act } = useEngine();
  const [searching, setSearching] = useState(true);
  const [found, setFound] = useState<Console[]>([]);
  const [picking, setPicking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [ip, setIp] = useState('');

  const selected = state?.console?.host ?? null;

  const pick = useCallback(
    async (host: string) => {
      setPicking(host);
      setError(await act('/api/console', { host }));
      setPicking(null);
    },
    [act],
  );

  const scan = useCallback(async () => {
    setSearching(true);
    setError(null);
    try {
      const out = await api<{ consoles: Console[] }>('/api/discover', {});
      setFound(out.consoles ?? []);
      if (out.consoles?.length === 1 && !state?.console) void pick(out.consoles[0].host);
    } catch (e: any) {
      setError(errorText(e?.code, e?.detail));
    }
    setSearching(false);
  }, [pick, state?.console]);

  const [netChecking, setNetChecking] = useState(false);
  const checkNet = useCallback(async () => {
    setNetChecking(true);
    await act('/api/network', {});
    setNetChecking(false);
  }, [act]);

  useEffect(() => {
    void checkNet();
    void scan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A single failed GarlicSaves check (a hiccup right after starting) shouldn't stay red: try again every 10 s.
  const netDown = state?.network ? !state.network.ok : false;
  useEffect(() => {
    if (!netDown) return;
    const t = setInterval(() => void checkNet(), 10_000);
    return () => clearInterval(t);
  }, [netDown, checkNet]);

  const list = [...found];
  if (state?.console && !list.some((c) => c.host === state.console!.host)) list.push(state.console);

  // Nothing found: open the help (tips and the IP address) by itself.
  const nothing = !searching && list.length === 0;
  useEffect(() => {
    if (nothing) setManualOpen(true);
  }, [nothing]);

  const manual = () => {
    if (!IPV4.test(ip.trim())) {
      setError('That doesn’t look like an IP address. It looks like 192.168.1.42.');
      return;
    }
    void pick(ip.trim());
  };

  const status = searching ? 'searching' : list.length ? 'found' : 'none';
  const garlicOk = netChecking || !state?.network ? null : state.network.ok;
  const chosen = list.find((c) => c.host === selected);

  return (
    <Page
      title="Find your PS5"
      subtitle="Turn it on and stay on its home screen. It has to be on the same network as this PC."
      width="md"
      center
      footer={
        <PageFooter
          onBack={onBack}
          note={chosen ? `Using ${chosen.name || 'PS5'} at ${chosen.host}` : undefined}
          primary={
            <Button disabled={!selected} onClick={onNext}>
              Continue
              <ArrowRight className="size-4" />
            </Button>
          }
        />
      }
    >
      <motion.div variants={rise} className="flex flex-col items-center gap-5 pt-2">
        <Radar active={searching} found={!!selected} />

        <div className="flex min-h-[52px] flex-col items-center gap-1 text-center" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={status} variants={fade} initial="initial" animate="enter" exit="exit" className="flex flex-col items-center gap-1">
              {status === 'searching' && (
                <>
                  <span className="flex items-center gap-2.5 text-[15px] font-medium">
                    Looking for your PS5 on this network
                    <Dots className="text-primary" />
                  </span>
                  <span className="text-[13px] text-muted-foreground">This takes a few seconds.</span>
                </>
              )}
              {status === 'found' && (
                <>
                  <span className="text-[15px] font-medium">{list.length === 1 ? 'Found your PS5' : `Found ${list.length} consoles`}</span>
                  <span className="text-[13px] text-muted-foreground">{selected ? 'You’re connected. Continue when you’re ready.' : 'Pick yours.'}</span>
                </>
              )}
              {status === 'none' && (
                <>
                  <span className="text-[15px] font-medium">No PS5 found</span>
                  <span className="text-[13px] text-muted-foreground">Check it’s on and not in rest mode, then search again.</span>
                </>
              )}
            </motion.div>
          </AnimatePresence>
          {!searching && (
            <button type="button" onClick={() => void scan()} className="mt-1 text-[13px] font-medium text-select hover:underline">
              Search again
            </button>
          )}
        </div>
      </motion.div>

      {/* Consoles pop in as they're found. */}
      <motion.div variants={rise} role="radiogroup" aria-label="Consoles" className="flex flex-wrap justify-center gap-3">
        <AnimatePresence initial={false}>
          {list.map((c) => {
            const active = selected === c.host;
            return (
              <motion.button
                key={c.host}
                layout
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => void pick(c.host)}
                variants={pop}
                initial="initial"
                animate="enter"
                exit="exit"
                className={cn(
                  'flex w-[280px] items-center gap-3 rounded-2xl border bg-panel p-4 text-left shadow-[var(--glass-shadow)] transition-[border-color,box-shadow] duration-300 focus-visible:outline-2 focus-visible:outline-select',
                  active ? 'border-primary ring-4 ring-select-soft' : 'border-line hover:border-line-strong hover:shadow-[var(--lift-2)]',
                )}
              >
                <IconWell tone={active ? 'select' : 'neutral'}>
                  <Gamepad2 strokeWidth={1.75} />
                </IconWell>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[14.5px] font-medium">{c.name || 'PS5'}</span>
                  <span className="tabular truncate font-mono text-[12.5px] text-muted-foreground">{c.host}</span>
                  {c.sameSubnet === false && (
                    <span className="pt-1">
                      <Chip tone="warn">Different network</Chip>
                    </span>
                  )}
                </span>
                {picking === c.host ? (
                  <Ring className="size-5" />
                ) : (
                  <span className={cn('grid size-5 shrink-0 place-items-center rounded-full border transition-colors', active ? 'border-select bg-select' : 'border-line-strong')}>
                    {active && <span className="size-2 rounded-full bg-surface" />}
                  </span>
                )}
              </motion.button>
            );
          })}
        </AnimatePresence>
      </motion.div>

      {/* GarlicSaves from here: needed next, retried every 10 s when it fails. */}
      <motion.div variants={rise} className="flex flex-wrap items-center justify-center gap-2 text-[13px]">
        {garlicOk === null && (
          <Chip tone="neutral">
            <Ring className="size-3" />
            Checking GarlicSaves
          </Chip>
        )}
        {garlicOk === true && (
          <Chip tone="ok" icon={Check}>
            GarlicSaves can be reached
          </Chip>
        )}
        {garlicOk === false && (
          <>
            <Chip tone="bad">GarlicSaves can’t be reached</Chip>
            <button type="button" onClick={() => void checkNet()} className="font-medium text-select hover:underline">
              Check again
            </button>
          </>
        )}
      </motion.div>

      <AnimatePresence initial={false}>
        {error && (
          <motion.div key="err" variants={fade} initial="initial" animate="enter" exit="exit" className="mx-auto w-full max-w-[580px]">
            <ErrorNote>{error}</ErrorNote>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div variants={rise} className="mx-auto w-full max-w-[580px]">
        <Disclosure label="Can’t find it?" open={manualOpen} onOpenChange={setManualOpen}>
          <div className="flex flex-col gap-4 rounded-2xl border border-line bg-subtle/60 p-4 text-left">
            <ul className="flex flex-col gap-2.5 text-[13.5px] leading-relaxed text-muted-foreground">
              <Tip>Wake the PS5 fully and stay on its home screen. Rest mode hides it.</Tip>
              <Tip>Use the same home network as this PC (same router). Not a guest Wi-Fi.</Tip>
              <Tip>Turn off any VPN on this PC.</Tip>
              <Tip>
                <span className="flex flex-col gap-1.5">
                  Windows must treat your home network as Private, or it blocks the PS5 later on:
                  <Path parts={['Settings', 'Network & internet', 'your Wi-Fi or Ethernet', 'Network profile type']} />
                </span>
              </Tip>
            </ul>
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              <label htmlFor="ps5-ip" className="text-[13.5px] font-medium">
                Or type its IP address
              </label>
              <span className="text-[12.5px] text-muted-foreground">
                <Path parts={['Settings', 'Network', 'Connection Status', 'View Connection Status']} />
              </span>
              <div className="flex gap-2 pt-1">
                <input
                  id="ps5-ip"
                  inputMode="decimal"
                  placeholder="192.168.1.42"
                  value={ip}
                  onChange={(e) => setIp(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && manual()}
                  className="h-10 min-w-0 flex-1 rounded-full border border-line bg-panel px-4 font-mono text-[14px] outline-none transition-[border-color,box-shadow] focus:border-select focus:ring-4 focus:ring-select-soft"
                />
                <Button variant="secondary" onClick={manual}>
                  Connect
                </Button>
              </div>
            </div>
          </div>
        </Disclosure>
      </motion.div>
    </Page>
  );
}

/** Concentric rings that pulse slowly outwards while the search runs; the PS5 sits in the middle. */
function Radar({ active, found }: { active: boolean; found: boolean }) {
  return (
    <div className="relative grid size-[200px] place-items-center" aria-hidden="true">
      {[1, 0.7, 0.42].map((s) => (
        <span key={s} className="absolute inset-0 rounded-full border border-line" style={{ transform: `scale(${s})` }} />
      ))}
      <AnimatePresence>
        {active &&
          [0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="absolute inset-0 rounded-full border border-primary/30 bg-select-soft/50"
              initial={{ scale: 0.3, opacity: 0 }}
              animate={{ scale: [0.3, 1], opacity: [0, 0.9, 0] }}
              exit={{ opacity: 0, transition: { duration: 0.4 } }}
              transition={{ duration: 3.6, repeat: Infinity, delay: i * 1.2, ease: 'easeOut' }}
            />
          ))}
      </AnimatePresence>
      <motion.span
        animate={{ scale: found ? 1.04 : 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 18 }}
        className={cn(
          'relative grid size-16 place-items-center rounded-2xl border bg-panel shadow-[var(--lift-2)] transition-colors duration-500',
          found ? 'border-ok/30 text-ok' : active ? 'border-primary/25 text-select' : 'border-line text-muted-foreground',
        )}
      >
        <Gamepad2 className="size-7" strokeWidth={1.75} />
        <AnimatePresence>
          {found && (
            <motion.span key="ok" variants={pop} initial="initial" animate="enter" exit="exit" className="absolute -right-1.5 -bottom-1.5 grid size-6 place-items-center rounded-full border-2 border-panel bg-ok text-on-status">
              <Check className="size-3.5" strokeWidth={3} />
            </motion.span>
          )}
        </AnimatePresence>
      </motion.span>
    </div>
  );
}

function Tip({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-line-strong" />
      <span className="min-w-0 flex-1">{children}</span>
    </li>
  );
}

function Disclosure({ label, open, onOpenChange, children }: { label: ReactNode; open: boolean; onOpenChange: (v: boolean) => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col items-center">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => onOpenChange(!open)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-select hover:underline">
        {label}
        <ChevronDown className={cn('size-3.5 transition-transform duration-200', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={id} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease }} className="w-full overflow-hidden">
            <div className="pt-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
