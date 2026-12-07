import { ArrowRight, Check, Copy, ExternalLink, Info, LogIn, LogOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NetChecklist, useNetCheck } from '../components/HelpCenter';
import { ErrorNote, Numbered, Step } from '../components/layout';
import { Button, Panel, StatusLine } from '../components/ui';
import { useEngine } from '../lib/engine';
import { shellLog } from '../lib/shell';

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
  useEffect(() => {
    if (!starting) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [starting]);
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
      /* the code is selectable */
    }
  };
  const pretty = signin?.code ? `${signin.code.slice(0, 3)}–${signin.code.slice(3)}` : '';

  return (
    <Step
      title="Sign in to GarlicSaves"
      lead={trouble ? undefined : 'Your PS5 locks every save to your account. GarlicSaves unlocks the copy so it can be edited, then locks it again before it goes back. You sign in once on this computer.'}
      onBack={onBack}
      primary={
        <Button disabled={!g?.signedIn} onClick={onNext}>
          Continue
          <ArrowRight className="size-4" />
        </Button>
      }
      aside={
        <div className="flex flex-col gap-5">
          <Panel className="flex flex-col gap-[clamp(14px,2.6vh,24px)] p-[clamp(16px,2.4vh,24px)]">
            {g?.signedIn ? (
              <div className="flex flex-col gap-4">
                <StatusLine state="done">Signed in{g.username ? ` as ${g.username}` : ''}</StatusLine>
                {confirmOut ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-line bg-tint/[0.03] p-4">
                    <span className="text-[14px] leading-relaxed">
                      Sign out{g.username ? ` of ${g.username}` : ''} on this computer? Your saves and backups stay. To copy or send saves again, you sign
                      in with a new code.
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
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="self-start"
                    disabled={busy}
                    title={busy ? 'Wait for the copy or transfer that’s running to finish first.' : undefined}
                    onClick={() => setConfirmOut(true)}
                  >
                    <LogOut className="size-3.5" />
                    Sign out
                  </Button>
                )}
              </div>
            ) : waiting ? (
              <>
                <div className="flex flex-col gap-3">
                  <span className="text-[13px] text-muted-foreground">Confirm this code on the GarlicSaves page</span>
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="font-mono text-[40px] leading-none font-medium tracking-[0.1em] select-all">{pretty}</span>
                    <Button variant="secondary" size="sm" onClick={() => void copy()}>
                      {copied ? <Check className="size-3.5 text-ok" strokeWidth={3} /> : <Copy className="size-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                </div>
                {signin?.link && (
                  <a
                    href={signin.link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-11 items-center gap-2 self-start rounded-[10px] border border-line bg-surface px-5 text-[14px] font-medium hover:border-line-strong"
                  >
                    <ExternalLink className="size-4" />
                    Open GarlicSaves
                  </a>
                )}
                <div className="border-t border-line pt-5">
                  <StatusLine state="working">Waiting for you to confirm…</StatusLine>
                </div>
              </>
            ) : (
              <>
                <p className="text-[15px] leading-relaxed">
                  We'll show you a short code. You confirm it on GarlicSaves' own page, and this app gets a key to use
                  your account. Your password never comes here.
                </p>
                <Button className="self-start" onClick={() => void start()}>
                  <LogIn className="size-4" />
                  Get a sign-in code
                </Button>
              </>
            )}
            {signin?.error && <ErrorNote>{signin.error}</ErrorNote>}
            {error && <ErrorNote>{error}</ErrorNote>}
            {slow && !signin?.error && <StatusLine state="working">Still asking GarlicSaves for a code ({Math.round((Date.now() - (askedAt ?? 0)) / 1000)} s)…</StatusLine>}
            {trouble && !g?.signedIn && (
              <Button variant="secondary" className="self-start" onClick={() => void start()}>
                <LogIn className="size-4" />
                Ask for a code again
              </Button>
            )}
          </Panel>
          {!trouble && (
          <p className="flex gap-3 text-[14px] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" />
            You don't need to add a PS4/PS5 profile or an account ID on GarlicSaves. This app reads your PSN account ID
            from the save itself. GarlicSaves gets the locked save files and that ID, nothing else.
          </p>
          )}
        </div>
      }
    >
      {trouble ? (
        <Panel className="flex flex-col gap-3 p-[clamp(14px,2.2vh,20px)]">
          <div className="flex flex-col gap-0.5">
            <span className="eyebrow text-sun">No code?</span>
            <h2 className="text-[19px]">Let’s find out why</h2>
            <p className="text-[13.5px] leading-snug text-muted-foreground">Checked the same way the app asks for the code, with the usual workarounds tried by itself.</p>
          </div>
          <NetChecklist net={net} />
        </Panel>
      ) : (
      <Numbered
          items={[
            <>
              No GarlicSaves account yet? Make one at{' '}
              <a href="https://garlicsaves.com" target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
                garlicsaves.com
              </a>{' '}
              and log in.
            </>,
            <>
              Press <strong className="font-medium">Get a sign-in code</strong>, then <strong className="font-medium">Open GarlicSaves</strong>.
              It opens <span className="font-mono text-[13.5px]">garlicsaves.com/device</span> in your browser.
            </>,
            <>Type the code shown here into the box on that page and confirm. The code lasts 10 minutes.</>,
            <>Come back here. This screen says Signed in by itself, then press Continue.</>,
          ]}
        />
      )}
    </Step>
  );
}
