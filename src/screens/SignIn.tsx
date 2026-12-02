import { ArrowRight, Check, Copy, ExternalLink, Info, LogIn } from 'lucide-react';
import { useState } from 'react';
import { ErrorNote, Step } from '../components/layout';
import { Button, Panel, StatusLine } from '../components/ui';
import { useEngine } from '../lib/engine';

export function SignIn({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { state, act } = useEngine();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const g = state?.garlic;
  const signin = g?.signin;
  const waiting = !!signin?.code && !g?.signedIn;

  const start = async () => setError(await act('/api/signin', {}));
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
      lead="Your PS5 locks every save to your account. GarlicSaves unlocks the copy so it can be edited, then locks it again before it goes back. You sign in once on this computer."
      onBack={onBack}
      primary={
        <Button disabled={!g?.signedIn} onClick={onNext}>
          Continue
          <ArrowRight className="size-4" />
        </Button>
      }
      aside={
        <div className="flex flex-col gap-5">
          <Panel className="flex flex-col gap-6 p-6">
            {g?.signedIn ? (
              <StatusLine state="done">Signed in{g.username ? ` as ${g.username}` : ''}</StatusLine>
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
          </Panel>
          <p className="flex gap-3 text-[14px] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" />
            GarlicSaves gets the locked save files and your PSN account ID, nothing else. No account yet? Make one on
            their site first. Their own terms and pricing apply.
          </p>
        </div>
      }
    />
  );
}
