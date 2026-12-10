import { useEffect, useState, type ReactNode } from 'react';
import { Credits } from '../components/Credits';
import { GarlicPill } from '../components/GarlicStatus';
import { HelpCenter, onOpenHelp, openHelp } from '../components/HelpCenter';
import { LogConsole } from '../components/LogConsole';
import { UpdateButton } from '../components/UpdateButton';
import { WindowControls } from '../components/WindowControls';
import { Changelog } from '../components/WhatsNew';
import { onOpenLogs, openLogs } from '../lib/logsPanel';
import type { Note } from '../lib/notify';
import { Bell } from './Bell';
import { Logo } from './Mark';
import { Profile } from './Profile';

/** Opened from the assistant ("What's new") and the bell. */
const changelogOpeners = new Set<() => void>();
export const openChangelog = () => changelogOpeners.forEach((f) => f());

/**
 * The top bar (0.5.0): the logo on the left; on the right GarlicSaves' light, the version or update, the bell and this
 * PC's profile with its menu. The middle is empty on purpose: it's where you drag the window.
 */
export function TopBar({ middle, onSaves, onNote }: { middle?: ReactNode; onSaves: () => void; onNote: (where: NonNullable<Note['open']>) => void }) {
  const [help, setHelp] = useState(false);
  const [logs, setLogs] = useState(false);
  const [log, setLog] = useState(false);
  const [credits, setCredits] = useState(false);
  useEffect(() => onOpenHelp(() => setHelp(true)), []);
  useEffect(() => onOpenLogs(() => setLogs(true)), []);
  useEffect(() => {
    const f = () => setLog(true);
    changelogOpeners.add(f);
    return () => {
      changelogOpeners.delete(f);
    };
  }, []);

  return (
    <>
      <HelpCenter open={help} onClose={() => setHelp(false)} onLogs={() => setLogs(true)} />
      <Credits open={credits} onClose={() => setCredits(false)} />
      <Changelog open={log} onClose={() => setLog(false)} />
      <LogConsole open={logs} onClose={() => setLogs(false)} />
      <header className="drag flex h-14 shrink-0 items-center gap-3 border-b border-line pr-2 pl-4">
        <Logo />
        <div className="flex min-w-0 flex-1 justify-center">{middle}</div>
        <div className="no-drag flex shrink-0 items-center gap-1.5">
          <GarlicPill />
          <span className="px-1 text-[11.5px]">
            <UpdateButton />
          </span>
          <Bell onOpen={onNote} />
          <span className="mx-1 h-5 w-px bg-line" />
          <Profile onSaves={onSaves} onHelp={openHelp} onLogs={openLogs} onChangelog={() => setLog(true)} onCredits={() => setCredits(true)} />
          <WindowControls className="ml-1" />
        </div>
      </header>
    </>
  );
}
