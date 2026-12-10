import { History, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import changelog from '../changelog.json';
import { APP_NAME, AUTHOR } from './layout';
import { Button } from './ui';

type Entry = { version: string; date: string; notes: string[] };
const SEEN_KEY = 'sidesave-seen-version';
/** The changelog's entries, skipping anything malformed (a bad entry must never take the app down). */
export const ALL: Entry[] = (Array.isArray(changelog) ? (changelog as unknown[]) : [])
  .filter((e): e is Entry => !!e && typeof (e as Entry).version === 'string')
  .map((e) => ({ ...e, notes: ([] as unknown[]).concat(e.notes ?? []).map(String) }));

/** "0.1.10" > "0.1.9": compare each number. */
const newer = (a: string, b: string) => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
};

/**
 * After an update, shows what changed since the version this PC last ran. Nothing on a fresh install.
 * The entries come from src/changelog.json, which scripts/release.ps1 fills in from each release's notes.
 */
export function WhatsNew() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    if (!window.sidesave) return;
    void window.sidesave.version().then((v) => {
      setVersion(v);
      let seen: string | null = null;
      try {
        seen = localStorage.getItem(SEEN_KEY);
        localStorage.setItem(SEEN_KEY, v);
      } catch {
        return;
      }
      if (!seen || seen === v) return;
      const fresh = ALL.filter((e) => newer(e.version, seen!) && !newer(e.version, v));
      if (fresh.length) setEntries(fresh);
    });
  }, []);

  return (
    <ChangelogDialog
      open={!!entries}
      onClose={() => setEntries(null)}
      entries={entries ?? []}
      title={`What's new in ${version ?? ''}`}
      subtitle={`${APP_NAME} updated itself. Here's what changed.`}
    />
  );
}

/** Every version and what it changed, newest first, with who makes it. Opened from the sidebar. */
export function Changelog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    void window.sidesave?.version().then(setVersion);
  }, []);
  return (
    <ChangelogDialog
      open={open}
      onClose={onClose}
      entries={ALL}
      current={version}
      title="Changelog"
      subtitle={
        <>
          {APP_NAME} by {AUTHOR}{version ? ` · you’re on ${version}` : ''}. Based on Save Garage by NotHGM (
          <a href="https://github.com/NotHGM/save-garage" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
            github.com/NotHGM/save-garage
          </a>
          ), modified.
        </>
      }
    />
  );
}

export function ChangelogDialog({
  open,
  onClose,
  entries,
  title,
  subtitle,
  current,
}: {
  open: boolean;
  onClose: () => void;
  entries: Entry[];
  title: string;
  subtitle: ReactNode;
  current?: string | null;
}) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open, onClose]);

  // Rendered on <body>: inside the sidebar (a transformed element) a fixed overlay would be squeezed into the sidebar.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-6 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => e.target === e.currentTarget && onClose()}
          role="dialog"
          aria-modal="true"
          aria-labelledby="changelog-title"
        >
          <motion.div
            initial={{ y: 16, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 26 }}
            className="glass flex max-h-[80vh] w-[min(600px,100%)] flex-col overflow-hidden rounded-[20px] shadow-[var(--lift-2)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-select-soft text-primary">
                  <History className="size-5" />
                </span>
                <div className="flex flex-col gap-0.5">
                  <h2 id="changelog-title" className="text-[20px] font-semibold tracking-[-0.02em]">
                    {title}
                  </h2>
                  <span className="text-[13px] leading-relaxed text-muted-foreground">{subtitle}</span>
                </div>
              </div>
              <button type="button" aria-label="Close" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-tint/[0.08] hover:text-foreground">
                <X className="size-4" />
              </button>
            </div>
            <div className="flex flex-col gap-7 overflow-y-auto px-6 py-5">
              {entries.map((e) => (
                <section key={e.version} className="flex flex-col gap-2.5">
                  <span className="flex items-center gap-2 text-[12px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
                    Version {e.version} · {e.date}
                    {current === e.version && <span className="rounded-full bg-ok-soft px-2 py-0.5 text-[10.5px] tracking-normal text-ok normal-case">You’re on this one</span>}
                  </span>
                  <ul className="flex flex-col gap-2">
                    {e.notes.map((n, i) => (
                      <li key={i} className="flex gap-3 text-[14.5px] leading-relaxed">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                        {n}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <div className="flex justify-end border-t border-line px-6 py-4">
              <Button onClick={onClose}>Close</Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
