import { Archive, ArrowRight, FolderOpen, Hourglass, RotateCcw, ShieldCheck, Upload, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { onlineOrDown, useGarlic } from '../components/GarlicStatus';
import { ErrorNote } from '../components/layout';
import { Button, IconWell } from '../components/ui';
import { Ring, RowsSkeleton } from '../kit/Loader';
import { Callout, Card, Chip, Page, PageFooter, RowList, Section } from '../kit/Page';
import { rise } from '../kit/motion';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { backupDate, savesFolderGuess, useWaiting } from '../lib/safety';
import { api, errorText, type SgError } from '../lib/sg';

type History = { sessions: string[]; sent: string[] };

/**
 * My saves (0.4.2; 0.5.0 layout): where every save is, and the way back. GarlicSaves going down in the middle of a
 * send-back made players think their saves were gone. They never are: every copy keeps every save exactly as it came
 * off the PS5 (and the edited one), in the engine's folder on this computer. From here the player sends the edited
 * save again or puts every original back, without copying from the PS5 again, and can open any earlier copy.
 *
 * Two calm columns: on the left what you can do (the waiting note when the PS5 is waiting, then two big choices); on
 * the right your copies as a list and where they're kept.
 */
export function MySaves({
  onBack,
  onSend,
  onRestoreAll,
  onOpened,
  onCopy,
}: {
  onBack: () => void;
  /** Send the edited save that is ready (the copy open now). */
  onSend: () => void;
  /** Put every save's original back (the copy open now). */
  onRestoreAll: () => void;
  /** An earlier copy was opened: go pick a save in it. */
  onOpened: () => void;
  /** No copy on this computer yet. */
  onCopy: () => void;
}) {
  const { state, refresh } = useEngine();
  const waiting = useWaiting();
  const garlic = onlineOrDown(useGarlic());
  const [history, setHistory] = useState<History | null>(null);
  const [folder, setFolder] = useState<string>(savesFolderGuess());
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const desktop = typeof window !== 'undefined' && !!window.sidesave?.openSavesFolder;

  const load = useCallback(async () => {
    try {
      setHistory(await api<History>('/api/local-history'));
    } catch {
      setHistory({ sessions: [], sent: [] });
    }
  }, []);
  useEffect(() => {
    void load();
    void window.sidesave?.savesFolder?.().then(setFolder).catch(() => {});
  }, [load]);

  const busy = state?.job?.status === 'running';
  const open = state?.snapshot?.date ?? null;
  const hasCopy = !!state?.hasSession;
  const canSend = hasCopy && !!state?.readyToUpload;

  const openCopy = async (name: string) => {
    setError(null);
    setOpening(name);
    try {
      await api('/api/open-history', { session: name });
      await refresh();
      onOpened();
    } catch (e) {
      setError(errorText((e as SgError).code, (e as SgError).detail));
    } finally {
      setOpening(null);
    }
  };

  const down = garlic?.level === 'down';

  return (
    <Page
      eyebrow="My saves"
      title="Your saves are safe"
      subtitle="Every time you copy, the app keeps a full backup of every save, exactly as it came off your PS5. GarlicSaves being down never deletes them."
      width="lg"
      footer={<PageFooter onBack={onBack} />}
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* Left: what do you want to do. */}
        <div className="flex min-w-0 flex-col gap-4">
          <AnimatePresence initial={false}>
            {waiting && (
              <motion.div key="waiting" variants={rise} initial="initial" animate="enter" exit={{ opacity: 0, y: -4 }}>
                <Callout tone={down ? 'warn' : 'select'} icon={down ? Hourglass : ShieldCheck} title="Your PS5 is waiting for its saves">
                  You deleted the GTA VI save on your PS5 on{' '}
                  {new Date(waiting.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} and it hasn’t gone back yet.
                  Nothing is lost: pick one of the two below.{' '}
                  {down
                    ? 'GarlicSaves is down right now, and sending needs it for one short step (the PS5’s transfer keys). Leave the app open: it tells you the moment GarlicSaves is back.'
                    : 'GarlicSaves is up, so you can send now.'}
                </Callout>
              </motion.div>
            )}
          </AnimatePresence>

          <Section title="What do you want to do?">
            <div className="grid gap-3 sm:grid-cols-2">
              <Choice
                icon={Upload}
                title="Send my edited save"
                text={
                  canSend
                    ? 'Your edits are kept and ready. You go straight to Send: no copying from the PS5 again.'
                    : hasCopy
                      ? 'Nothing edited is waiting in the copy open now.'
                      : 'Open a copy first (right).'
                }
                action="Send it"
                disabled={!canSend || busy}
                onClick={onSend}
                primary={canSend}
              />
              <Choice
                icon={RotateCcw}
                title="Put all my original saves back"
                text={
                  hasCopy
                    ? 'Every save exactly as it was before you edited. Your game is just as you left it. Uses the backup on this computer.'
                    : 'Open a copy first (right).'
                }
                action="Put originals back"
                disabled={!hasCopy || busy}
                onClick={onRestoreAll}
                primary={!canSend && hasCopy}
              />
            </div>
          </Section>

          {!hasCopy && history && history.sessions.length === 0 && (
            <motion.div variants={rise}>
              <Button variant="secondary" onClick={onCopy}>
                Copy my saves
              </Button>
            </motion.div>
          )}
          <AnimatePresence initial={false}>
            {error && (
              <motion.div key="error" variants={rise} initial="initial" animate="enter" exit={{ opacity: 0 }}>
                <ErrorNote>{error}</ErrorNote>
              </motion.div>
            )}
          </AnimatePresence>
          <motion.p variants={rise} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" strokeWidth={1.75} />
            Both send through Data Transfer, the same way as always. If GarlicSaves stops halfway, nothing here changes: come back and press it again.
          </motion.p>
        </div>

        {/* Right: your copies, and where they're kept. */}
        <div className="flex min-w-0 flex-col gap-4">
          <Section
            title="Your copies"
            action={history && history.sessions.length > 0 ? <span className="tabular text-[12.5px] text-muted-foreground">{history.sessions.length}</span> : undefined}
          >
            {!history ? (
              <RowsSkeleton rows={3} />
            ) : history.sessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-[13.5px] text-muted-foreground">
                {state?.console ? 'No copies on this computer yet.' : 'Connect to your PS5 first to see the copies made from it.'}
              </div>
            ) : (
              <RowList>
                {history.sessions.slice(0, 12).map((name) => {
                  const isOpen = name === open && hasCopy;
                  const sent = history.sent.includes(name);
                  return (
                    <motion.div
                      key={name}
                      variants={rise}
                      className={cn(
                        'group flex items-center gap-3 rounded-xl border bg-panel p-2.5 pl-3 transition-[border-color,box-shadow] duration-300',
                        isOpen ? 'border-primary/40 ring-4 ring-select-soft' : 'border-line hover:border-line-strong hover:shadow-[var(--lift-1)]',
                      )}
                    >
                      <IconWell tone={isOpen ? 'select' : 'neutral'}>
                        <Archive strokeWidth={1.75} />
                      </IconWell>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="tabular truncate text-[14px] font-medium">{backupDate(name)}</span>
                        <span className="truncate text-[12.5px] text-muted-foreground">{isOpen ? 'Open now' : sent ? 'Sent back to your PS5' : 'Kept on this PC'}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {isOpen && <Chip tone="select">Open</Chip>}
                        <Chip tone={sent ? 'neutral' : 'ok'}>{sent ? 'Sent' : 'Not sent'}</Chip>
                        {!isOpen && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy || !!opening}
                            onClick={() => void openCopy(name)}
                            className={cn('transition-opacity', opening === name ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
                          >
                            {opening === name ? (
                              <>
                                <Ring className="size-3.5" />
                                Opening
                              </>
                            ) : (
                              <>
                                Open
                                <ArrowRight className="size-3.5" />
                              </>
                            )}
                          </Button>
                        )}
                      </span>
                    </motion.div>
                  );
                })}
              </RowList>
            )}
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">
              Opening an older copy brings back the saves from that day. Progress you made in the game after it isn’t in them.
            </p>
          </Section>

          <Card className="flex flex-col gap-3 p-4">
            <span className="flex items-center gap-2 text-[14px] font-medium">
              <FolderOpen className="size-4 text-muted-foreground" strokeWidth={1.75} />
              Where they’re kept
            </span>
            <code className="rounded-lg border border-line bg-subtle px-3 py-2 font-mono text-[12px] break-all text-foreground">{folder}</code>
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">
              One folder per copy, named by date. Each holds your saves as they came off the PS5 (<span className="font-mono">orig</span>) and your edits. Don’t
              move or delete anything in it: the app finds them by itself. For an extra copy, copy the whole folder somewhere else.
            </p>
            {desktop && (
              <Button size="sm" variant="secondary" className="self-start" onClick={() => window.sidesave?.openSavesFolder?.()}>
                <FolderOpen className="size-3.5" />
                Open the folder
              </Button>
            )}
          </Card>
        </div>
      </div>
    </Page>
  );
}

/** One big choice: icon, what it does, and its button (the dark pill only for the one that fits now). */
function Choice({
  icon: Icon,
  title,
  text,
  action,
  disabled,
  onClick,
  primary,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action: string;
  disabled: boolean;
  onClick: () => void;
  primary: boolean;
}) {
  return (
    <Card interactive={!disabled} active={primary && !disabled} className={cn('flex h-full flex-col gap-4 p-5', disabled && 'opacity-70')}>
      <IconWell tone={primary && !disabled ? 'select' : 'neutral'} className="size-11 rounded-xl [&_svg]:size-5">
        <Icon strokeWidth={1.75} />
      </IconWell>
      <span className="flex flex-1 flex-col gap-1.5">
        <span className="text-[15px] font-semibold tracking-[-0.01em]">{title}</span>
        <span className="text-[13px] leading-relaxed text-muted-foreground">{text}</span>
      </span>
      <Button className="self-start" variant={primary ? 'primary' : 'secondary'} disabled={disabled} onClick={onClick}>
        {action}
      </Button>
    </Card>
  );
}
