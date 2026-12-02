import { Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import changelog from '../changelog.json';
import { Button } from './ui';

type Entry = { version: string; date: string; notes: string[] };
const SEEN_KEY = 'sidesave-seen-version';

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
      const fresh = (changelog as Entry[]).filter((e) => newer(e.version, seen!) && !newer(e.version, v));
      if (fresh.length) setEntries(fresh);
    });
  }, []);

  return (
    <AnimatePresence>
      {entries && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-6 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="whatsnew-title"
        >
          <motion.div
            initial={{ y: 16, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 26 }}
            className="glass flex max-h-[80vh] w-[min(560px,100%)] flex-col overflow-hidden rounded-3xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-2xl bg-select-soft text-primary">
                  <Sparkles className="size-5" />
                </span>
                <div className="flex flex-col">
                  <h2 id="whatsnew-title" className="text-[20px] font-semibold tracking-[-0.02em]">
                    What's new in {version}
                  </h2>
                  <span className="text-[13px] text-muted-foreground">Sidesave updated itself. Here's what changed.</span>
                </div>
              </div>
              <button type="button" aria-label="Close" onClick={() => setEntries(null)} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-white/[0.08] hover:text-foreground">
                <X className="size-4" />
              </button>
            </div>
            <div className="flex flex-col gap-6 overflow-y-auto px-6 py-5">
              {entries.map((e) => (
                <section key={e.version} className="flex flex-col gap-2.5">
                  <span className="text-[12px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
                    Version {e.version} · {e.date}
                  </span>
                  <ul className="flex flex-col gap-2">
                    {e.notes.map((n, i) => (
                      <motion.li
                        key={i}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.1 + i * 0.05 }}
                        className="flex gap-3 text-[14.5px] leading-relaxed"
                      >
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                        {n}
                      </motion.li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <div className="flex justify-end border-t border-line px-6 py-4">
              <Button onClick={() => setEntries(null)}>Got it</Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
