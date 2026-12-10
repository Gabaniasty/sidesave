import { ArrowRight, Check, ChevronDown, Copy, ExternalLink, KeyRound, LogIn, LogOut, RotateCcw, ShieldCheck, TimerOff, TriangleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NetChecklist, useNetCheck } from '../components/HelpCenter';
import { ErrorNote } from '../components/layout';
import { Bar, Button, DoneMark, IconWell } from '../components/ui';
import { Dots, Ring } from '../kit/Loader';
import { Callout, Card, Chip, Code, Page, PageFooter } from '../kit/Page';
import { fade, pop, rise, stagger } from '../kit/motion';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { shellLog } from '../lib/shell';

const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;

/**
 * Sign in (0.5.0): a "device code" screen. Left, the one thing on show changes with the state (get a code, asking,
 * the code in boxes with a live waiting line and its expiry, the code ran out, signed in); right, the three things to
 * do in the browser, ticked off as they happen. When no code comes, the right side becomes the connection check.
 */
export function SignIn({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { state, act } = useEngine();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const busy = state?.job?.status === 'running';
  const g = state?.garlic;
  const signin = g?.signin;
  const waiting = !!signin?.code && !g?.signedIn;

  const [askedAt, setAskedAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  const retried = useRef(0);
  const start = async () => {
    setAskedAt(Date.now());
    setError(await act('/api/signin', {}));
  };
  // No code yet 12 s after asking, or an error: something between this PC and GarlicSaves. Say so and check why.
  const starting = !g?.signedIn && !signin?.code && askedAt !== null && !signin?.error;
  // The clock ticks while asking (for "still asking… N s") and while a code waits (for its expiry).
  useEffect(() => {
    if (!starting && !waiting) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [starting, waiting]);
  const slow = starting && Date.now() - (askedAt ?? 0) > 12_000;
  const trouble = !g?.signedIn && (!!signin?.error || !!error || slow);
  // Self-recovery: one quiet second try after a failed request for a code (a dropped connection, a busy moment).
  useEffect(() => {
    if (!signin?.error || g?.signedIn || retried.current >= 1) return;
    retried.current += 1;
    shellLog('signin', 'sign-in code request failed; trying once more', { error: signin.error });
    const t = setTimeout(() => void start(), 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signin?.error, g?.signedIn]);
  const net = useNetCheck(trouble);
  const signOut = async () => {
    setConfirmOut(false);
    setError(await act('/api/signout', {}));
  };
  const copy = async () => {
    if (!signin?.code) return;
    try {
      await navigator.clipboard.writeText(signin.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* the code is read out in the boxes */
    }
  };

  // The code's expiry, counted from when this screen first saw it (expiresIn is seconds left at that moment).
  const [seen, setSeen] = useState<{ code: string; at: number; secs: number } | null>(null);
  useEffect(() => {
    if (signin?.code && signin.expiresIn && seen?.code !== signin.code) setSeen({ code: signin.code, at: Date.now(), secs: signin.expiresIn });
  }, [signin?.code, signin?.expiresIn, seen?.code]);
  const left = seen && waiting && seen.code === signin?.code ? Math.max(0, seen.secs - (Date.now() - seen.at) / 1000) : null;
  const expired = left !== null && left <= 0;

  // Signed in: move the keyboard to Continue, the one thing left to do.
  const next = useRef<HTMLButtonElement>(null);
  const wasIn = useRef(!!g?.signedIn);
  useEffect(() => {
    if (g?.signedIn && !wasIn.current) setTimeout(() => next.current?.focus(), 400);
    wasIn.current = !!g?.signedIn;
  }, [g?.signedIn]);

  const phase = g?.signedIn ? 'in' : waiting ? (expired ? 'expired' : 'waiting') : starting && !error ? 'starting' : 'idle';
  const codeForBoxes = signin?.code ? `${signin.code.slice(0, 3)}-${signin.code.slice(3)}` : '';

  return (
    <Page
      title="Sign in to GarlicSaves"
      subtitle="GarlicSaves unlocks your PS5 save so it can be edited, then locks it again before it goes back. You sign in once on this PC."
      actions={
        g?.signedIn ? (
          <Chip tone="ok" icon={Check}>
            Signed in
          </Chip>
        ) : waiting && !expired ? (
          <Chip tone="select">Waiting for you</Chip>
        ) : undefined
      }
      footer={
        <PageFooter
          onBack={onBack}
          note={g?.signedIn ? 'You stay signed in on this PC.' : 'Your password never comes to this app.'}
          primary={
            <Button ref={next} disabled={!g?.signedIn} onClick={onNext}>
              Continue
              <ArrowRight className="size-4" />
            </Button>
          }
        />
      }
    >
      <motion.div variants={rise} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* Left: the sign-in itself, one state at a time. */}
        <Card className="flex min-h-[340px] flex-col gap-5 p-6 sm:p-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={phase} variants={fade} initial="initial" animate="enter" exit="exit" className="flex flex-1 flex-col">
              {phase === 'in' && (
                <motion.div variants={stagger(0.08)} initial="initial" animate="enter" className="flex flex-1 flex-col items-center justify-center gap-4 py-4 text-center">
                  <motion.span variants={pop} className="relative grid place-items-center">
                    <motion.span
                      className="absolute size-16 rounded-full bg-ok-soft"
                      initial={{ scale: 0.6, opacity: 0.9 }}
                      animate={{ scale: 1.8, opacity: 0 }}
                      transition={{ duration: 0.9, ease: 'easeOut' }}
                      aria-hidden="true"
                    />
                    <DoneMark size={56} />
                  </motion.span>
                  <motion.div variants={rise} className="flex flex-col gap-1">
                    <span className="text-[20px] font-semibold tracking-[-0.02em]">Signed in{g?.username ? ` as ${g.username}` : ''}</span>
                    <span className="text-[14px] text-muted-foreground">This PC has a key to your GarlicSaves account. Press Continue.</span>
                  </motion.div>
                  <motion.div variants={rise} className="w-full max-w-[420px]">
                    <AnimatePresence mode="wait" initial={false}>
                      {confirmOut ? (
                        <motion.div key="confirm" variants={fade} initial="initial" animate="enter" exit="exit" className="flex flex-col gap-3 rounded-xl border border-line bg-subtle p-4 text-left">
                          <span className="text-[13.5px] leading-relaxed">
                            Sign out{g?.username ? ` of ${g.username}` : ''} on this computer? Your saves and backups stay. To copy or send saves again, you sign in with a new
                            code.
                          </span>
                          <span className="flex gap-2">
                            <Button size="sm" variant="secondary" onClick={() => void signOut()}>
                              <LogOut className="size-3.5" />
                              Yes, sign out
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setConfirmOut(false)}>
                              Cancel
                            </Button>
                          </span>
                        </motion.div>
                      ) : (
                        <motion.span key="link" variants={fade} initial="initial" animate="enter" exit="exit" className="block">
                          <button
                            type="button"
                            disabled={busy}
                            title={busy ? 'Wait for the copy or transfer that’s running to finish first.' : undefined}
                            onClick={() => setConfirmOut(true)}
                            className="text-[13px] font-medium text-muted-foreground hover:text-foreground hover:underline disabled:opacity-40 disabled:hover:no-underline"
                          >
                            Not you? Sign out
                          </button>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.div>
                </motion.div>
              )}

              {phase === 'waiting' && signin?.code && (
                <div className="flex flex-col gap-6">
                  <div className="flex flex-col gap-1">
                    <span className="eyebrow text-muted-foreground">Your sign-in code</span>
                    <span className="text-[14px] text-muted-foreground">Type it on the GarlicSaves page and confirm.</span>
                  </div>
                  <Code value={codeForBoxes} className="justify-start" />
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                    {signin.link && (
                      <a
                        href={signin.link}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-11 items-center gap-2 rounded-full bg-ink-button px-6 text-[14.5px] font-medium text-ink-button-fg transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/45 focus-visible:outline-none"
                      >
                        <ExternalLink className="size-4" />
                        Open GarlicSaves
                      </a>
                    )}
                    <button type="button" onClick={() => void copy()} className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-select hover:underline">
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.span key={copied ? 'y' : 'n'} variants={pop} initial="initial" animate="enter" exit="exit" className="inline-flex">
                          {copied ? <Check className="size-3.5 text-ok" strokeWidth={3} /> : <Copy className="size-3.5" />}
                        </motion.span>
                      </AnimatePresence>
                      {copied ? 'Copied' : 'Copy code'}
                    </button>
                  </div>
                  <div className="mt-auto flex flex-col gap-3 border-t border-line pt-5" aria-live="polite">
                    <span className="flex items-center gap-2.5 text-[14px] text-muted-foreground">
                      <Dots className="text-primary" />
                      Waiting for you to confirm…
                    </span>
                    {left !== null && seen && (
                      <div className="flex items-center gap-3">
                        <Bar value={left / seen.secs} className="h-1" />
                        <span className="tabular shrink-0 font-mono text-[12px] text-faint">{clock(left)}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {phase === 'expired' && (
                <div className="flex flex-1 flex-col items-start justify-center gap-4">
                  <IconWell tone="warn" className="size-12 rounded-2xl [&_svg]:size-5">
                    <TimerOff />
                  </IconWell>
                  <div className="flex flex-col gap-1">
                    <span className="text-[18px] font-semibold tracking-[-0.02em]">That code ran out</span>
                    <span className="text-[14px] leading-relaxed text-muted-foreground">A code lasts 10 minutes. Get a new one and confirm it on GarlicSaves.</span>
                  </div>
                  <Button onClick={() => void start()}>
                    <RotateCcw className="size-4" />
                    Get a new code
                  </Button>
                </div>
              )}

              {phase === 'starting' && (
                <div className="flex flex-col gap-6" aria-live="polite">
                  <div className="flex flex-col gap-1">
                    <span className="eyebrow text-muted-foreground">Your sign-in code</span>
                    <span className="text-[14px] text-muted-foreground">Asking GarlicSaves for one…</span>
                  </div>
                  <span className="flex gap-1.5">
                    {[0, 1, 2, -1, 3, 4, 5].map((i) => (i < 0 ? <span key="gap" className="w-2" /> : <span key={i} className="skel h-14 w-11 rounded-xl" />))}
                  </span>
                  <div className="mt-auto flex flex-col gap-3 border-t border-line pt-5">
                    <span className="flex items-center gap-2.5 text-[14px] text-muted-foreground">
                      <Ring />
                      {slow ? `Still asking GarlicSaves for a code (${Math.round((Date.now() - (askedAt ?? 0)) / 1000)} s)…` : 'Asking GarlicSaves…'}
                    </span>
                    {slow && (
                      <Button variant="secondary" size="sm" className="self-start" onClick={() => void start()}>
                        <RotateCcw className="size-3.5" />
                        Ask for a code again
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {phase === 'idle' && (
                <div className="flex flex-1 flex-col items-start justify-center gap-5">
                  <IconWell tone="select" className="size-12 rounded-2xl [&_svg]:size-5">
                    <KeyRound />
                  </IconWell>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[18px] font-semibold tracking-[-0.02em]">{trouble ? 'No code came through' : 'Get a sign-in code'}</span>
                    <span className="max-w-[46ch] text-[14px] leading-relaxed text-muted-foreground">
                      {trouble
                        ? 'The check on the right shows what may be in the way. Fix it there, then ask again.'
                        : 'We show you a short code. You confirm it on GarlicSaves’ own page, and this app gets a key to your account.'}
                    </span>
                  </div>
                  {g?.refused && (
                    <Callout tone="warn" icon={TriangleAlert} title="GarlicSaves turned down the last sign-in">
                      Sign in again with a new code.
                    </Callout>
                  )}
                  <Button size="lg" onClick={() => void start()}>
                    {trouble ? <RotateCcw className="size-4" /> : <LogIn className="size-4" />}
                    {trouble ? 'Ask for a code again' : 'Get a sign-in code'}
                  </Button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* What went wrong, in plain words; the engine's own account of it behind a disclosure. */}
          <AnimatePresence initial={false}>
            {!g?.signedIn && (signin?.error || error) && (
              <motion.div key="errors" layout variants={fade} initial="initial" animate="enter" exit="exit" className="flex flex-col gap-2">
                {signin?.error && <ErrorNote>{signin.error}</ErrorNote>}
                {error && <ErrorNote>{error}</ErrorNote>}
                {signin?.detail && (
                  <More label="Show details">
                    <pre className="max-h-48 overflow-auto rounded-xl border border-line bg-subtle p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-muted-foreground select-text">
                      {signin.detail}
                    </pre>
                  </More>
                )}
                {phase === 'waiting' && (
                  <Button variant="secondary" size="sm" className="self-start" onClick={() => void start()}>
                    <RotateCcw className="size-3.5" />
                    Ask for a code again
                  </Button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </Card>

        {/* Right: what to do in the browser, or, when no code comes, why. */}
        <AnimatePresence mode="wait" initial={false}>
          {trouble ? (
            <motion.div key="net" variants={fade} initial="initial" animate="enter" exit="exit" className="flex flex-col gap-3 rounded-2xl border border-line bg-subtle/60 p-5">
              <div className="flex flex-col gap-0.5">
                <span className="eyebrow text-warn">No code?</span>
                <span className="text-[16px] font-semibold tracking-[-0.01em]">Let’s find out why</span>
                <span className="text-[13px] leading-snug text-muted-foreground">Checked the way the app asks for the code, with the usual workarounds tried by itself.</span>
              </div>
              <NetChecklist net={net} />
            </motion.div>
          ) : (
            <motion.div key="steps" variants={fade} initial="initial" animate="enter" exit="exit" className="flex flex-col gap-5 rounded-2xl border border-line bg-subtle/60 p-5">
              <span className="eyebrow text-muted-foreground">In your browser</span>
              <ol className="flex flex-col gap-4">
                <Tiny n={1} done={!!g?.signedIn} now={phase === 'waiting'} title="Open GarlicSaves">
                  It opens <span className="font-mono text-[12.5px]">garlicsaves.com/device</span>. No account yet? Make one at{' '}
                  <a href="https://garlicsaves.com" target="_blank" rel="noreferrer" className="text-select hover:underline">
                    garlicsaves.com
                  </a>{' '}
                  and log in.
                </Tiny>
                <Tiny n={2} done={!!g?.signedIn} now={phase === 'waiting'} title="Type the code and confirm">
                  The code lasts 10 minutes.
                </Tiny>
                <Tiny n={3} done={!!g?.signedIn} title="Come back here">
                  This screen says Signed in by itself.
                </Tiny>
              </ol>
              <div className="border-t border-line pt-4">
                <More label="What does GarlicSaves get?" icon={ShieldCheck}>
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    You don’t need to add a PS4/PS5 profile or an account ID on GarlicSaves. This app reads your PSN account ID from the save itself. GarlicSaves gets the
                    locked save files and that ID, nothing else. Your password never comes here.
                  </p>
                </More>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </Page>
  );
}

/** One tiny numbered step of the browser side: a number (a tick once signed in), a title and one line. */
function Tiny({ n, title, children, done, now }: { n: number; title: string; children: ReactNode; done?: boolean; now?: boolean }) {
  return (
    <li className="flex gap-3">
      <span
        className={cn(
          'grid size-6 shrink-0 place-items-center rounded-full border text-[11.5px] font-semibold transition-colors duration-300',
          done ? 'border-transparent bg-ok text-on-status' : now ? 'border-primary bg-panel text-primary' : 'border-line-strong bg-panel text-faint',
        )}
      >
        {done ? <Check className="size-3" strokeWidth={3} /> : n}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 pt-0.5">
        <span className={cn('text-[14px] font-medium', done && 'text-muted-foreground')}>{title}</span>
        <span className="text-[13px] leading-snug text-muted-foreground">{children}</span>
      </span>
    </li>
  );
}

/** A quiet disclosure: a text toggle that opens what's rarely needed. */
function More({ label, icon: Icon, children }: { label: string; icon?: typeof ShieldCheck; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 self-start text-[13px] font-medium text-muted-foreground hover:text-foreground"
      >
        {Icon && <Icon className="size-3.5" strokeWidth={1.75} />}
        {label}
        <ChevronDown className={cn('size-3.5 transition-transform duration-200', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 0.61, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="pt-2.5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
