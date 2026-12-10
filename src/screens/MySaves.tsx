import { FolderOpen, History, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { onlineOrDown, useGarlic } from '../components/GarlicStatus';
import { ErrorNote, Step } from '../components/layout';
import { Button, Panel, Tag } from '../components/ui';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { backupDate, savesFolderGuess, useWaiting } from '../lib/safety';
import { api, errorText, type SgError } from '../lib/sg';

type History = { sessions: string[]; sent: string[] };

/**
 * My saves (0.4.2): where every save is, and the way back. GarlicSaves going down in the middle of a send-back made
 * players think their saves were gone. They never are: every copy keeps every save exactly as it came off the PS5
 * (and the edited one), in the engine's folder on this computer. From here the player sends the edited save again or
 * puts every original back, without copying from the PS5 again, and can open any earlier copy.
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

  return (
    <Step
      title="Your saves are safe"
      eyebrow="My saves"
      lead="Every time you copy, the app keeps a full backup of every save, exactly as it came off your PS5. GarlicSaves being down never deletes them."
      onBack={onBack}
      aside={
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-col gap-3 p-5">
            <span className="flex items-center gap-2 text-[15px] font-medium">
              <FolderOpen className="size-4 text-primary" />
              Where they’re kept
            </span>
            <code className="rounded-lg bg-tint/[0.06] px-3 py-2 font-mono text-[12.5px] break-all">{folder}</code>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">
              One folder per copy, named by date. Each holds your saves as they came off the PS5 (<span className="font-mono">orig</span>) and your
              edits. Don’t move or delete anything in it: the app finds them by itself. For an extra copy, copy the whole folder somewhere else.
            </p>
            {desktop && (
              <Button size="sm" variant="secondary" className="self-start" onClick={() => window.sidesave?.openSavesFolder?.()}>
                <FolderOpen className="size-3.5" />
                Open the folder
              </Button>
            )}
          </Panel>

          <Panel className="flex flex-col gap-3 p-5">
            <span className="flex items-center gap-2 text-[15px] font-medium">
              <History className="size-4 text-primary" />
              Your copies
            </span>
            {!history ? (
              <span className="text-[13.5px] text-muted-foreground">Looking…</span>
            ) : history.sessions.length === 0 ? (
              <span className="text-[13.5px] text-muted-foreground">
                {state?.console ? 'No copies on this computer yet.' : 'Connect to your PS5 first to see the copies made from it.'}
              </span>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {history.sessions.slice(0, 12).map((name) => {
                  const isOpen = name === open && hasCopy;
                  return (
                    <li key={name} className="flex items-center gap-3 py-2.5">
                      <span className="min-w-0 flex-1 text-[14px]">{backupDate(name)}</span>
                      {isOpen && <Tag tone="select">Open now</Tag>}
                      <Tag tone={history.sent.includes(name) ? 'neutral' : 'ok'}>{history.sent.includes(name) ? 'Sent back' : 'Not sent yet'}</Tag>
                      {!isOpen && (
                        <Button size="sm" variant="ghost" disabled={busy || !!opening} onClick={() => void openCopy(name)}>
                          {opening === name ? 'Opening…' : 'Open'}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">
              Opening an older copy brings back the saves from that day. Progress you made in the game after it isn’t in them.
            </p>
          </Panel>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {waiting && (
          <Panel className={cn('flex flex-col gap-2 p-5', garlic?.level === 'down' ? 'border-warn/40' : 'border-select')}>
            <span className="text-[16px] font-medium">Your PS5 is waiting for its saves</span>
            <p className="text-[14px] leading-relaxed text-muted-foreground">
              You deleted the GTA VI save on your PS5 on {new Date(waiting.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{' '}
              and it hasn’t gone back yet. Nothing is lost: pick one of the two below.{' '}
              {garlic?.level === 'down'
                ? 'GarlicSaves is down right now, and sending needs it for one short step (the PS5’s transfer keys). Leave the app open: it tells you the moment GarlicSaves is back.'
                : 'GarlicSaves is up, so you can send now.'}
            </p>
          </Panel>
        )}

        <Choice
          icon={<Upload className="size-5" />}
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
          icon={<RotateCcw className="size-5" />}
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
        {!hasCopy && history && history.sessions.length === 0 && (
          <Button variant="secondary" className="self-start" onClick={onCopy}>
            Copy my saves
          </Button>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <p className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-[18px] shrink-0 text-ok" />
          Both send through Data Transfer, the same way as always. If GarlicSaves stops halfway, nothing here changes: come back and press it again.
        </p>
      </div>
    </Step>
  );
}

function Choice({
  icon,
  title,
  text,
  action,
  disabled,
  onClick,
  primary,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  action: string;
  disabled: boolean;
  onClick: () => void;
  primary: boolean;
}) {
  return (
    <Panel className={cn('flex items-start gap-4 p-5', disabled && 'opacity-70')}>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint/[0.08] text-primary">{icon}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-[16px] font-medium">{title}</span>
        <p className="text-[14px] leading-relaxed text-muted-foreground">{text}</p>
      </div>
      <Button className="shrink-0 self-center" variant={primary ? 'primary' : 'secondary'} disabled={disabled} onClick={onClick}>
        {action}
      </Button>
    </Panel>
  );
}
