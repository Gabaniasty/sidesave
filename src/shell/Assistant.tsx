import { ArrowUp, CircleAlert, CircleCheck, FileText, Info, TriangleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { ago, useNotes } from '../lib/notify';
import { Dots } from '../kit/Loader';
import { rise } from '../kit/motion';
import { LogoMark } from './Mark';
import { answer, FAQ, guideFor, type GuideAction, type GuideLine } from './guide';

type Msg = { id: number; from: 'me' | 'guide'; text: string; action?: GuideLine['action'] };

/**
 * The assistant panel on the right (0.5.0): what to do on this screen, in a few short lines that "type" in when the
 * screen changes; what happened lately (the bell's notifications, under a "New" line); and quick questions with
 * answers built into the app. Typing a question finds the closest built-in answer. Nothing leaves this PC.
 */
export function Assistant({ screen, onAction }: { screen: string; onAction: (to: GuideAction) => void }) {
  const { state, offline } = useEngine();
  const lines = useMemo(() => guideFor(screen, state, offline), [screen, state, offline]);
  const key = lines.map((l) => l.text).join('|');
  const [typing, setTyping] = useState(true);
  useEffect(() => {
    setTyping(true);
    const t = setTimeout(() => setTyping(false), 550);
    return () => clearTimeout(t);
  }, [key]);

  const notes = useNotes().slice(0, 3);
  const [chat, setChat] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const idRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = endRef.current?.closest('[data-scroll]');
    if (box && chat.length) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
  }, [chat.length, thinking]);

  const ask = (q: string) => {
    const query = q.trim();
    if (!query) return;
    setText('');
    setChat((c) => [...c.slice(-8), { id: ++idRef.current, from: 'me', text: query }]);
    setThinking(true);
    setTimeout(() => {
      const f = answer(query);
      setChat((c) => [
        ...c,
        f
          ? { id: ++idRef.current, from: 'guide', text: f.a, action: f.action }
          : { id: ++idRef.current, from: 'guide', text: 'I don’t have an answer for that one. Help has the connection check and a report you can send to support.', action: { label: 'Open Help', to: 'help' } },
      ]);
      setThinking(false);
    }, 650);
  };

  const asked = new Set(chat.filter((m) => m.from === 'me').map((m) => m.text));
  const quick = FAQ.filter((f) => !asked.has(f.q)).slice(0, 3);

  return (
    <aside className="hidden w-[320px] shrink-0 flex-col border-l border-line bg-panel xl:flex" aria-label="Assistant">
      <div data-scroll className="min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-3">
        <div className="flex flex-col gap-4 text-[13.5px] leading-relaxed">
          <AnimatePresence mode="wait">
            {typing ? (
              <motion.div key="typing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 text-muted-foreground">
                <LogoMark className="size-5" />
                <Dots />
              </motion.div>
            ) : (
              <motion.div key={key} initial="initial" animate="enter" variants={{ enter: { transition: { staggerChildren: 0.12 } } }} className="flex flex-col gap-3">
                {lines.map((l, i) => (
                  <motion.div key={i} variants={rise} className="flex flex-col gap-2">
                    {i === 0 && <LogoMark className="size-5" />}
                    <p className="text-foreground/90">{l.text}</p>
                    {l.action && <ActionCard label={l.action.label} onClick={() => onAction(l.action!.to)} />}
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {notes.length > 0 && (
            <>
              <div className="flex items-center gap-2 pt-1">
                <span className="text-[11px] font-medium text-bad">New</span>
                <span className="h-px flex-1 bg-bad/50" />
              </div>
              <ul className="flex flex-col gap-3">
                {notes.map((n) => {
                  const Icon = n.tone === 'ok' ? CircleCheck : n.tone === 'warn' ? TriangleAlert : n.tone === 'bad' ? CircleAlert : Info;
                  return (
                    <motion.li key={n.key + n.at} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2.5">
                      <Icon className={cn('mt-0.5 size-4 shrink-0', n.tone === 'ok' ? 'text-ok' : n.tone === 'warn' ? 'text-warn' : n.tone === 'bad' ? 'text-bad' : 'text-select')} />
                      <span className="flex min-w-0 flex-col">
                        <span className="font-medium">{n.title}</span>
                        {n.body && <span className="text-[12.5px] text-muted-foreground">{n.body}</span>}
                        <span className="text-[11px] text-faint">{ago(n.at)} ago</span>
                      </span>
                    </motion.li>
                  );
                })}
              </ul>
            </>
          )}

          {chat.map((m) =>
            m.from === 'me' ? (
              <motion.span key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="self-end rounded-xl bg-tint/[0.06] px-3 py-1.5 text-[12.5px]">
                {m.text}
              </motion.span>
            ) : (
              <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-2">
                <p className="text-foreground/90">{m.text}</p>
                {m.action && <ActionCard label={m.action.label} onClick={() => onAction(m.action!.to)} />}
              </motion.div>
            ),
          )}
          {thinking && <Dots className="text-muted-foreground" />}
          <div ref={endRef} />
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t border-line p-3">
        {quick.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {quick.map((f) => (
              <button
                key={f.q}
                type="button"
                onClick={() => ask(f.q)}
                className="rounded-full border border-line bg-panel px-2.5 py-1 text-[12px] text-muted-foreground transition-colors duration-300 hover:border-line-strong hover:text-foreground"
              >
                {f.q}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(text);
          }}
          className="flex items-end gap-2 rounded-xl border border-line bg-panel p-2 shadow-[var(--lift-1)] transition-colors focus-within:border-primary/50"
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ask about saves, PS5, GarlicSaves…"
            className="min-w-0 flex-1 bg-transparent px-1.5 py-1 text-[13px] outline-none placeholder:text-faint"
          />
          <button type="submit" disabled={!text.trim()} aria-label="Ask" className="grid size-7 shrink-0 place-items-center rounded-full bg-ink-button text-ink-button-fg transition-opacity disabled:opacity-25">
            <ArrowUp className="size-3.5" strokeWidth={2.5} />
          </button>
        </form>
      </div>
    </aside>
  );
}

/** A small card to open what the line talks about (like an attachment in a chat). */
function ActionCard({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 rounded-xl border border-line bg-panel px-3 py-2.5 text-left shadow-[var(--lift-1)] transition-[border-color,box-shadow] duration-300 hover:border-line-strong hover:shadow-[var(--lift-2)]"
    >
      <FileText className="size-4 shrink-0 text-muted-foreground" />
      <span className="text-[13px] font-medium">{label}</span>
    </button>
  );
}
