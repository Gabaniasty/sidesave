import * as Tabs from '@radix-ui/react-tabs';
import { ArrowRight, Award, Car, Crosshair, MapPin, Shirt, SlidersHorizontal, Trophy, User, Wallet, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { Step } from '../components/layout';
import { TabBoundary } from '../components/TabBoundary';
import { Button, Panel, Switch } from '../components/ui';
import { loadArt, type ArtMap } from '../lib/art';
import { lines, type Draft } from '../lib/draft';
import { missionName, slotTitle, type Slot } from '../lib/sg';
import { Character } from './edit/Character';
import { Advanced } from './edit/Advanced';
import { Completion } from './edit/Completion';
import { Teleport } from './edit/Teleport';
import { Trophies } from './edit/Trophies';
import { Garage } from './edit/Garage';
import { Money } from './edit/Money';
import { Wardrobe } from './edit/Wardrobe';
import { Weapons } from './edit/Weapons';

type Props = {
  slot: Slot;
  draft: Draft;
  setDraft: (fn: (d: Draft) => Draft) => void;
  safe: boolean;
  setSafe: (v: boolean) => void;
  onBack: () => void;
  onNext: () => void;
};

const TABS = [
  { id: 'money', label: 'Money', icon: Wallet, C: Money },
  { id: 'garage', label: 'Garage', icon: Car, C: Garage },
  { id: 'wardrobe', label: 'Wardrobe', icon: Shirt, C: Wardrobe },
  { id: 'weapons', label: 'Weapons', icon: Crosshair, C: Weapons },
  { id: 'character', label: 'Character', icon: User, C: Character },
  { id: 'completion', label: 'Completion', icon: Trophy, C: Completion },
  { id: 'trophies', label: 'Trophies', icon: Award, C: Trophies },
  { id: 'teleport', label: 'Teleport', icon: MapPin, C: Teleport },
  { id: 'advanced', label: 'Advanced', icon: SlidersHorizontal, C: Advanced },
] as const;

export function Edit({ slot, draft, setDraft, safe, setSafe, onBack, onNext }: Props) {
  const [art, setArt] = useState<ArtMap | null>(null);
  const [tab, setTab] = useState<string>('money');
  useEffect(() => {
    void loadArt().then(setArt);
  }, []);
  const all = lines(draft);

  return (
    <Step
      wide
      title="Make changes"
      onBack={onBack}
      footerNote={`Editing ${slotTitle(slot)} only. Every other save goes back as it was.`}
      primary={
        <Button disabled={all.length === 0} onClick={onNext}>
          Review and send
          {all.length > 0 && <span className="tabular -ml-0.5 opacity-60">({all.length})</span>}
          <ArrowRight className="size-4" />
        </Button>
      }
    >
      <div className="-mt-2 flex flex-col gap-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-[15px] text-muted-foreground">
            <span className="text-ink">{slotTitle(slot)}</span> · {missionName(slot)}
          </p>
          <label
            htmlFor="safe-mode"
            title="On: only edits confirmed on a real PS5. Off: also experimental ones (vehicles that may not spawn, items only seen in edited saves)."
            className="flex cursor-pointer items-center gap-2.5 rounded-full bg-white/[0.04] py-1.5 pr-2 pl-3.5 text-[13px] text-muted-foreground"
          >
            {safe ? 'Only PS5-tested edits' : 'Showing experimental edits'}
            <Switch id="safe-mode" checked={safe} onChange={setSafe} />
          </label>
        </div>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Tabs.Root value={tab} onValueChange={setTab} className="flex min-w-0 flex-col gap-4">
            <Tabs.List aria-label="What to change" className="glass flex gap-1 overflow-x-auto rounded-2xl p-1.5">
              {TABS.map((t) => (
                <TabTrigger key={t.id} value={t.id} active={tab === t.id} icon={<t.icon className="size-4" />}>
                  {t.label}
                </TabTrigger>
              ))}
            </Tabs.List>
            {TABS.map((t) => (
              <Tabs.Content key={t.id} value={t.id} className="outline-none">
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  className="glass rounded-2xl p-6 sm:p-7"
                >
                  <TabBoundary name={t.label}>
                    <t.C slot={slot} draft={draft} setDraft={setDraft} safe={safe} art={art} />
                  </TabBoundary>
                </motion.div>
              </Tabs.Content>
            ))}
          </Tabs.Root>
          <Changes draft={draft} setDraft={setDraft} target={slotTitle(slot)} />
        </div>
      </div>
    </Step>
  );
}

function TabTrigger({ value, active, icon, children }: { value: string; active: boolean; icon: ReactNode; children: ReactNode }) {
  return (
    <Tabs.Trigger
      value={value}
      className="relative flex h-10 shrink-0 items-center gap-2 rounded-xl px-4 text-[14px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[state=active]:text-primary-foreground"
    >
      {active && (
        <motion.span
          layoutId="edit-tab"
          className="absolute inset-0 rounded-xl bg-primary shadow-[0_6px_22px_-8px_rgb(255_122_77/0.9)]"
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        />
      )}
      <span className="relative flex items-center gap-2">
        {icon}
        {children}
      </span>
    </Tabs.Trigger>
  );
}

function Changes({ draft, setDraft, target }: { draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; target: string }) {
  const all = lines(draft);
  const groups = Array.from(new Set(all.map((l) => l.group)));
  return (
    <aside className="lg:sticky lg:top-0 lg:self-start">
      <Panel className="flex flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <span className="text-[14px] font-medium">Changes</span>
          <span className="text-[13px] text-muted-foreground">→ {target}</span>
        </div>
        {all.length === 0 ? (
          <p className="px-5 py-8 text-[14px] leading-relaxed text-muted-foreground">Nothing yet. Pick something and it shows up here.</p>
        ) : (
          <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto py-3">
            {groups.map((g) => (
              <div key={g} className="flex flex-col">
                <span className="px-5 pb-1 text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">{g}</span>
                <ul>
                  {all
                    .filter((l) => l.group === g)
                    .map((l, i) => (
                      <li key={l.label + i} className="group flex items-center gap-3 px-5 py-1.5">
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-[13px] text-muted-foreground">{l.label}</span>
                          <span className="tabular truncate text-[14px]">{l.value}</span>
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${l.label}`}
                          onClick={() => setDraft(l.remove)}
                          className="grid size-7 place-items-center rounded-md text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100 hover:bg-subtle hover:text-ink focus-visible:opacity-100"
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </aside>
  );
}
