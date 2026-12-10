import { ChevronDown, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { DropdownMenu } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export type EditorTab = { id: string; label: string; icon: LucideIcon; count?: number; desc?: string };

/** The editor's main sections, always on show; the rest sit under "More". */
export const MAIN_TABS = ['overview', 'money', 'garage', 'wardrobe', 'character'];

/**
 * The editor's section bar (0.5.0): the five sections people use most as tabs, the others under "More" (with what each
 * does). The one you're on has a dark underline that slides between tabs; a count says how many picks a section has.
 * Hovering one tab steps the others back.
 */
export function EditorTabs({ tabs, active, onPick, right }: { tabs: EditorTab[]; active: string; onPick: (id: string) => void; right?: ReactNode }) {
  const main = tabs.filter((t) => MAIN_TABS.includes(t.id));
  const more = tabs.filter((t) => !MAIN_TABS.includes(t.id));
  const moreOn = more.find((t) => t.id === active);
  return (
    <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-panel px-4">
      <nav className="dim-others flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]" aria-label="Editor sections">
        {main.map((t) => (
          <Tab key={t.id} tab={t} on={t.id === active} onClick={() => onPick(t.id)} />
        ))}
        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className={cn(
                'relative flex h-12 shrink-0 items-center gap-1.5 px-3 text-[13.5px] outline-none',
                moreOn ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {moreOn ? (
                <>
                  <moreOn.icon className="size-4" strokeWidth={1.75} />
                  {moreOn.label}
                </>
              ) : (
                'More'
              )}
              <ChevronDown className="size-3.5 transition-transform duration-200 [[data-state=open]_&]:rotate-180" />
              {moreOn && <motion.span layoutId="editor-tab" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-foreground" />}
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="start"
              sideOffset={6}
              className="z-[80] w-[300px] rounded-[20px] border border-line bg-panel p-2 shadow-[var(--lift-2)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1"
            >
              {more.map((t) => (
                <DropdownMenu.Item
                  key={t.id}
                  onSelect={() => onPick(t.id)}
                  className="flex cursor-pointer items-center gap-3 rounded-xl p-2.5 outline-none transition-colors duration-300 data-[highlighted]:bg-tint/[0.045]"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line bg-subtle">
                    <t.icon className="size-[17px]" strokeWidth={1.75} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[13.5px] font-medium">{t.label}</span>
                    {t.desc && <span className="truncate text-[12px] text-muted-foreground">{t.desc}</span>}
                  </span>
                  {!!t.count && <Count n={t.count} />}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </nav>
      {right}
    </div>
  );
}

function Tab({ tab: t, on, onClick }: { tab: EditorTab; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={on ? 'page' : undefined}
      className={cn('relative flex h-12 shrink-0 items-center gap-1.5 px-3 text-[13.5px] outline-none', on ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground')}
    >
      <t.icon className="size-4" strokeWidth={1.75} />
      {t.label}
      {!!t.count && <Count n={t.count} />}
      {on && <motion.span layoutId="editor-tab" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-foreground" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
    </button>
  );
}

const Count = ({ n }: { n: number }) => <span className="tabular grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[10.5px] font-semibold text-primary-foreground">{n}</span>;
