import { ChevronDown, History, LifeBuoy, Monitor, Moon, Music2, ScrollText, ShieldCheck, Sun, SunMoon, Terminal, type LucideIcon } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useEffect, useState } from 'react';
import { useMusic } from '../components/MusicPlayer';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { isDemo } from '../lib/sg';
import { useTheme, type ThemePref } from '../lib/theme';

/** This computer's name, from the desktop shell ("Demo PC" in the demo, "This PC" in a browser). */
export function usePcName() {
  const [name, setName] = useState<string>(isDemo() ? 'Demo PC' : 'This PC');
  useEffect(() => {
    void window.sidesave?.pcName?.().then((n) => n && setName(n)).catch(() => {});
  }, []);
  return name;
}

const initials = (s: string) =>
  s
    .replace(/[-_.]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || 'PC';

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn('grid size-7 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#84adff,#155eef)] text-[11px] font-semibold text-white', className)}>
      {initials(name)}
    </span>
  );
}

/**
 * The profile at the top right: this PC's name, and a menu (theme, music, My saves, help, logs, what's new,
 * credits). Its items are icon + title + one line, on a soft panel, as in a product's main menu.
 */
export function Profile({ onSaves, onHelp, onLogs, onChangelog, onCredits }: { onSaves: () => void; onHelp: () => void; onLogs: () => void; onChangelog: () => void; onCredits: () => void }) {
  const pc = usePcName();
  const { state } = useEngine();
  const music = useMusic();
  const user = state?.garlic?.signedIn ? state.garlic.username : null;
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="flex h-9 items-center gap-2 rounded-full py-1 pr-2 pl-1 transition-colors hover:bg-tint/[0.05] data-[state=open]:bg-tint/[0.06]"
        >
          <Avatar name={pc} />
          <span className="hidden max-w-[160px] truncate text-[13.5px] font-medium sm:inline">{pc}</span>
          <ChevronDown className="size-4 text-muted-foreground transition-transform duration-200 [[data-state=open]_&]:rotate-180" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-[80] w-[320px] rounded-[20px] border border-line bg-panel p-2 shadow-[var(--lift-2)] outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1"
        >
          <div className="flex items-center gap-3 px-3 pt-2 pb-3">
            <Avatar name={pc} className="size-10 text-[13px]" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-[14px] font-semibold">{pc}</span>
              <span className="truncate text-[12.5px] text-muted-foreground">{user ? `GarlicSaves: ${user}` : 'Not signed in to GarlicSaves'}</span>
            </span>
          </div>
          <DropdownMenu.Separator className="mx-2 mb-1.5 h-px bg-line" />
          <ThemeRow />
          {music && <Item icon={Music2} title={music.on ? 'Music off' : 'Music on'} desc="The soundtrack in the background" onSelect={music.toggle} />}
          <Item icon={ShieldCheck} title="My saves" desc="Where your saves are, and the way back" onSelect={onSaves} />
          <Item icon={LifeBuoy} title="Help" desc="Connection check, fixes and support" onSelect={onHelp} />
          <Item icon={Terminal} title="Logs" desc="What the engine is doing, live" onSelect={onLogs} />
          <Item icon={History} title="What's new" desc="Every update, in plain words" onSelect={onChangelog} />
          <Item icon={ScrollText} title="Credits" desc="Who made this, and the licences" onSelect={onCredits} />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function Item({ icon: Icon, title, desc, onSelect }: { icon: LucideIcon; title: string; desc: string; onSelect: () => void }) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-3 rounded-xl p-2.5 outline-none transition-colors duration-300 data-[highlighted]:bg-tint/[0.045]"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line bg-subtle text-foreground">
        <Icon className="size-[17px]" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[13.5px] font-medium">{title}</span>
        <span className="truncate text-[12px] text-muted-foreground">{desc}</span>
      </span>
    </DropdownMenu.Item>
  );
}

const THEMES: { id: ThemePref; label: string; icon: LucideIcon }[] = [
  { id: 'system', label: 'System', icon: Monitor },
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
];

/** Theme: System (follows the computer), Light or Dark. Switches straight away and is remembered; the menu stays open. */
function ThemeRow() {
  const { pref, setPref } = useTheme();
  return (
    <div className="flex items-center gap-3 p-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line bg-subtle text-foreground">
        <SunMoon className="size-[17px]" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[13.5px] font-medium">Theme</span>
        <div role="radiogroup" aria-label="Theme" className="mt-1.5 grid grid-cols-3 gap-0.5 rounded-[10px] border border-line bg-subtle p-0.5">
          {THEMES.map(({ id, label, icon: Icon }) => {
            const on = pref === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPref(id)}
                className={cn(
                  'flex h-7 items-center justify-center gap-1.5 rounded-[8px] text-[12.5px] font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring',
                  on ? 'border border-line bg-panel text-foreground shadow-[var(--lift-1)]' : 'border border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-3.5" strokeWidth={1.9} />
                {label}
              </button>
            );
          })}
        </div>
      </span>
    </div>
  );
}
