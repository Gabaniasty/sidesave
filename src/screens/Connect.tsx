import { ArrowRight, Check, Gamepad2, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ErrorNote, Step } from '../components/layout';
import { Button, Panel, Spinner } from '../components/ui';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { api, errorText, type Console } from '../lib/sg';

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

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

  const manual = () => {
    if (!IPV4.test(ip.trim())) {
      setError('That doesn’t look like an IP address. It looks like 192.168.1.42.');
      return;
    }
    void pick(ip.trim());
  };

  const checks = [
    { label: 'PS5 found on your network', ok: state?.console ? true : searching || picking ? null : false },
    { label: 'Same network as this computer', ok: state?.console ? state.console.sameSubnet !== false : null },
    { label: 'GarlicSaves can be reached', ok: netChecking || !state?.network ? null : state.network.ok, retry: true },
  ];

  return (
    <Step
      title="Connect your PS5"
      lead="Turn on your PS5 and stay on its home screen. It has to be on the same network as this computer."
      onBack={onBack}
      primary={
        <Button disabled={!selected} onClick={onNext}>
          Continue
          <ArrowRight className="size-4" />
        </Button>
      }
      aside={
        <div className="flex flex-col gap-4">
          <Panel className="p-2">
            {searching && list.length === 0 && (
              <div className="flex h-[72px] items-center gap-3 px-4 text-muted-foreground" aria-live="polite">
                <Spinner />
                Looking for your PS5…
              </div>
            )}
            {!searching && list.length === 0 && (
              <div className="flex flex-col gap-1 px-4 py-4">
                <span className="font-medium">No PS5 found</span>
                <span className="text-[14px] text-muted-foreground">
                  Check it's on and not in rest mode, then search again or type its IP address.
                </span>
              </div>
            )}
            <div role="radiogroup" aria-label="Consoles" className="flex flex-col gap-1">
              {list.map((c) => {
                const active = selected === c.host;
                return (
                  <button
                    key={c.host}
                    role="radio"
                    aria-checked={active}
                    onClick={() => void pick(c.host)}
                    className={cn(
                      'flex h-[72px] items-center gap-4 rounded-xl px-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-select',
                      active ? 'bg-select-soft' : 'hover:bg-subtle',
                    )}
                  >
                    <Gamepad2 className={cn('size-5', active ? 'text-select' : 'text-muted-foreground')} strokeWidth={1.75} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[15px] font-medium">{c.name || 'PS5'}</span>
                      <span className="tabular font-mono text-[13px] text-muted-foreground">{c.host}</span>
                    </span>
                    {picking === c.host ? (
                      <Spinner className="size-4 text-muted-foreground" />
                    ) : (
                      <span className={cn('grid size-5 place-items-center rounded-full border', active ? 'border-select bg-select' : 'border-line-strong')}>
                        {active && <span className="size-2 rounded-full bg-surface" />}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </Panel>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => void scan()} disabled={searching}>
              <RefreshCw className="size-3.5" />
              Search again
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setManualOpen((v) => !v)} aria-expanded={manualOpen}>
              Type the IP address instead
            </Button>
          </div>

          {manualOpen && (
            <div className="flex flex-col gap-2">
              <label htmlFor="ps5-ip" className="text-[13px] text-muted-foreground">
                On the PS5: Settings › Network › Connection Status › View Connection Status
              </label>
              <div className="flex gap-2">
                <input
                  id="ps5-ip"
                  inputMode="decimal"
                  placeholder="192.168.1.42"
                  value={ip}
                  onChange={(e) => setIp(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && manual()}
                  className="h-11 min-w-0 flex-1 rounded-[10px] border border-line bg-surface px-3 font-mono text-[14px] outline-none focus:border-select"
                />
                <Button variant="secondary" onClick={manual}>
                  Connect
                </Button>
              </div>
            </div>
          )}

          {error && <ErrorNote>{error}</ErrorNote>}

          <section aria-label="Checks" className="mt-2 flex flex-col gap-3 border-t border-line pt-5">
            {checks.map((c) => (
              <div key={c.label} className="flex items-center gap-3 text-[14px]">
                {c.ok === true && <Check className="size-4 text-ok" strokeWidth={2.5} />}
                {c.ok === false && <X className="size-4 text-bad" strokeWidth={2.5} />}
                {c.ok === null && <span className="size-4 rounded-full border border-line-strong" />}
                <span className={c.ok ? '' : 'text-muted-foreground'}>{c.label}</span>
                {'retry' in c && c.ok === false && (
                  <button type="button" onClick={() => void checkNet()} className="ml-auto rounded-md px-2 py-0.5 text-[12.5px] text-primary hover:bg-white/[0.07]">
                    Check again
                  </button>
                )}
              </div>
            ))}
            <p className="pt-1 text-[13px] leading-relaxed text-muted-foreground">
              Windows must treat your home network as Private, or it blocks the PS5 later on. Check it in Settings ›
              Network & internet › your Wi-Fi or Ethernet › Network profile type.
            </p>
          </section>
        </div>
      }
    />
  );
}
