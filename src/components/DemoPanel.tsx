import { ChevronDown, FlaskConical, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { demoStage } from '../lib/fake';
import { setDemoGarlic } from '../lib/garlicStatus';
import { getWaiting, setWaiting } from '../lib/safety';
import type { UpdateStatus } from '../lib/updates';
import { EDIT_NAV } from '../screens/Edit';
import { openHelp } from './HelpCenter';
import { ALL, ChangelogDialog } from './WhatsNew';

type Stage = Parameters<typeof demoStage>[0];
export type DemoScreen = 'welcome' | 'offline' | 'check' | 'connect' | 'signin' | 'pair' | 'copy' | 'choose' | 'edit' | 'send' | 'restore' | 'restoreAll' | 'saves' | 'done';

/** Every screen, in the order a player meets them, and the stage the pretend engine needs for it. */
const SCREENS: { id: DemoScreen; label: string; stage: Stage }[] = [
  { id: 'welcome', label: 'Home', stage: 'fresh' },
  { id: 'check', label: '1 · Connection check', stage: 'fresh' },
  { id: 'connect', label: '2 · Find your PS5', stage: 'fresh' },
  { id: 'signin', label: '3 · Sign in to GarlicSaves', stage: 'fresh' },
  { id: 'pair', label: '4 · Pair your PS5', stage: 'setup' },
  { id: 'copy', label: '5 · Copy your saves', stage: 'setup' },
  { id: 'choose', label: '6 · Choose a save', stage: 'copied' },
  { id: 'edit', label: '7 · Editor', stage: 'copied' },
  { id: 'send', label: '8 · Send back to PS5', stage: 'edited' },
  { id: 'restore', label: 'Put the original back', stage: 'copied' },
  { id: 'saves', label: 'My saves (the way back)', stage: 'edited' },
  { id: 'restoreAll', label: 'Put all originals back', stage: 'copied' },
  { id: 'done', label: 'Done', stage: 'edited' },
  { id: 'offline', label: 'Engine not running', stage: 'fresh' },
];

const demoUpdate = (s: UpdateStatus) => (window as unknown as { __demoUpdate?: (s: UpdateStatus) => void }).__demoUpdate?.(s);

/**
 * The owner's test panel, only in the demo (?demo): open any screen or editor tab straight away, make GarlicSaves look
 * online or down, and bring up the pop-ups (intro, What's new, update, help). Everything here is pretend: no PS5, no
 * GarlicSaves, no save is touched.
 */
export function DemoPanel({ screen, onOpen }: { screen: string; onOpen: (s: DemoScreen, file: string | null, tab?: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [garlic, setGarlic] = useState<'online' | 'down' | 'busy' | 'limited'>('online');
  const [news, setNews] = useState(false);
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);

  const go = async (s: DemoScreen, stage: Stage, tab?: string) => {
    setBusy(tab ?? s);
    try {
      const file = demoStage(stage);
      await onOpen(s, file, tab);
    } finally {
      setBusy(null);
    }
  };
  const pickGarlic = (g: typeof garlic) => {
    setGarlic(g);
    setDemoGarlic(g === 'online' ? null : g);
  };

  return (
    <>
      <ChangelogDialog open={news} onClose={() => setNews(false)} entries={ALL.slice(0, 1)} title={`What's new in ${ALL[0]?.version ?? ''}`} subtitle="GTA 6 Unlocks updated itself. Here's what changed." />
      <div className="no-drag fixed bottom-3 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
        {open && (
          <div className="flex max-h-[min(78vh,720px)] w-[300px] flex-col overflow-hidden rounded-2xl border border-line bg-[var(--panel)] shadow-[var(--lift-2)]">
            <div className="flex items-center gap-2 border-b border-line px-4 py-3">
              <FlaskConical className="size-4 text-primary" />
              <span className="flex-1 text-[14px] font-semibold">Owner demo</span>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-tint/[0.07]">
                <X className="size-4" />
              </button>
            </div>
            <div className="flex flex-col gap-4 overflow-y-auto px-4 py-3 text-[13px]">
              <p className="text-[12px] leading-relaxed text-muted-foreground">Pretend data only. No PS5, no GarlicSaves and no real save is used.</p>

              <Section title="Screens">
                {SCREENS.map((s) => (
                  <Item key={s.id} on={screen === s.id} busy={busy === s.id} onClick={() => void go(s.id, s.stage)}>
                    {s.label}
                  </Item>
                ))}
              </Section>

              <Section title="Editor tabs" collapsible>
                {EDIT_NAV.map((t) => (
                  <Item key={t.id} busy={busy === t.id} onClick={() => void go('edit', 'copied', t.id)}>
                    {t.label}
                  </Item>
                ))}
              </Section>

              <Section title="GarlicSaves">
                <div className="grid grid-cols-2 gap-1.5">
                  {(['online', 'down', 'busy', 'limited'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => pickGarlic(g)}
                      className={cn('rounded-lg border px-2 py-1.5 capitalize transition-colors', garlic === g ? 'border-primary bg-select-soft font-medium text-foreground' : 'border-line text-muted-foreground hover:bg-tint/[0.05]')}
                    >
                      {g}
                    </button>
                  ))}
                </div>
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">Down, busy and limited hold Copy and Send in the waiting line. Pick Online to let it through.</p>
              </Section>

              <Section title="Safety net">
                <Item
                  onClick={() => {
                    setWaiting(getWaiting() ? null : { at: Date.now() - 20 * 60_000, mode: 'edits', file: 'sdimg_SAVEDATASARC0001' });
                    setTick((n) => n + 1);
                  }}
                >
                  {getWaiting() ? 'PS5 save deleted: on (turn off)' : 'Pretend the PS5 save was deleted'}
                </Item>
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">Shows the “PS5 is waiting” banner. With GarlicSaves down, Send stops at “Locking your save” before any delete.</p>
              </Section>

              <Section title="Pop-ups">
                <Item onClick={() => { localStorage.removeItem('gta6u-intro-v1'); location.reload(); }}>Intro (reloads the demo)</Item>
                <Item onClick={() => setNews(true)}>What’s new</Item>
                <Item onClick={() => openHelp()}>Help & connection check</Item>
                <Item onClick={() => demoUpdate({ state: 'downloading', version: '9.9.9', percent: 42, speed: 3_400_000 })}>Update downloading</Item>
                <Item onClick={() => demoUpdate({ state: 'ready', version: '9.9.9', notes: ['A pretend update for testing'] })}>Update ready to install</Item>
                <Item onClick={() => demoUpdate({ state: 'failed', version: '9.9.9', reason: 'The download was interrupted.', kind: 'network', manualUrl: 'https://github.com/Gabaniasty/sidesave/releases/latest' })}>Update failed</Item>
                <Item onClick={() => demoUpdate({ state: 'idle', version: null })}>Clear the update</Item>
              </Section>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 rounded-full border border-primary/40 bg-[var(--panel)] px-3.5 py-2 text-[12.5px] font-medium shadow-[var(--lift-2)] hover:bg-select-soft"
        >
          <FlaskConical className="size-4 text-primary" />
          Owner demo
        </button>
      </div>
    </>
  );
}

function Section({ title, children, collapsible }: { title: string; children: ReactNode; collapsible?: boolean }) {
  const [shut, setShut] = useState(!!collapsible);
  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" disabled={!collapsible} onClick={() => setShut((v) => !v)} className="flex items-center gap-1 text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
        {collapsible && <ChevronDown className={cn('size-3.5 transition-transform', !shut && 'rotate-180')} />}
      </button>
      {!shut && <div className="flex flex-col gap-0.5">{children}</div>}
    </div>
  );
}

function Item({ children, onClick, on, busy }: { children: ReactNode; onClick: () => void; on?: boolean; busy?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors', on ? 'bg-select-soft font-medium text-foreground' : 'text-foreground/85 hover:bg-tint/[0.06]')}
    >
      {children}
      {busy && <span className="sg-loader size-3.5" aria-hidden="true" />}
    </button>
  );
}
