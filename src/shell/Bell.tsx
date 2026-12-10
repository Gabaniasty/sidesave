import { Bell as BellIcon, CheckCheck, CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { cn } from '../lib/cn';
import { ago, clearNotes, markAllRead, useNotes, type Note } from '../lib/notify';
import { rise, stagger } from '../kit/motion';

const ICON = { ok: CircleCheck, warn: TriangleAlert, bad: CircleAlert, info: Info } as const;
const TONE = { ok: 'text-ok bg-ok-soft', warn: 'text-warn bg-warn-soft', bad: 'text-bad bg-bad-soft', info: 'text-select bg-select-soft' } as const;

/** The notification bell: a dot when something new happened; the list opens under it. Opening marks it read. */
export function Bell({ onOpen }: { onOpen: (where: NonNullable<Note['open']>) => void }) {
  const notes = useNotes();
  const unread = notes.filter((n) => !n.read).length;
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) markAllRead();
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
          className="relative grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-tint/[0.06] hover:text-foreground data-[state=open]:bg-tint/[0.06] data-[state=open]:text-foreground"
        >
          <motion.span key={unread} animate={unread ? { rotate: [0, -14, 12, -8, 0] } : undefined} transition={{ duration: 0.6 }}>
            <BellIcon className="size-[18px]" strokeWidth={1.75} />
          </motion.span>
          <AnimatePresence>
            {unread > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                className="absolute top-1.5 right-1.5 size-2 rounded-full bg-bad ring-2 ring-[var(--panel)]"
              />
            )}
          </AnimatePresence>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-[80] w-[360px] rounded-[20px] border border-line bg-panel p-2 shadow-[var(--lift-2)] outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1"
        >
          <div className="flex items-center justify-between px-3 pt-2 pb-2">
            <span className="text-[14px] font-semibold">Notifications</span>
            {notes.length > 0 && (
              <button type="button" onClick={clearNotes} className="flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">
                <CheckCheck className="size-3.5" />
                Clear all
              </button>
            )}
          </div>
          {notes.length === 0 ? (
            <p className="px-3 pt-4 pb-6 text-center text-[13px] text-muted-foreground">Nothing new. The app tells you here when something happens.</p>
          ) : (
            <motion.ul variants={stagger(0.03)} initial="initial" animate="enter" className="flex max-h-[420px] flex-col gap-0.5 overflow-y-auto">
              {notes.map((n) => {
                const Icon = ICON[n.tone];
                return (
                  <motion.li key={n.key + n.at} variants={rise}>
                    <button
                      type="button"
                      disabled={!n.open}
                      onClick={() => {
                        if (!n.open) return;
                        setOpen(false);
                        markAllRead();
                        onOpen(n.open);
                      }}
                      className={cn('flex w-full items-start gap-3 rounded-xl p-3 text-left transition-colors duration-300', n.open && 'hover:bg-tint/[0.04]')}
                    >
                      <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', TONE[n.tone])}>
                        <Icon className="size-4" />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex items-start justify-between gap-2">
                          <span className="text-[13.5px] leading-snug font-medium">{n.title}</span>
                          <span className="shrink-0 pt-0.5 text-[11.5px] text-faint">{ago(n.at)}</span>
                        </span>
                        {n.body && <span className="text-[12.5px] leading-snug text-muted-foreground">{n.body}</span>}
                      </span>
                      {!n.read && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />}
                    </button>
                  </motion.li>
                );
              })}
            </motion.ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
