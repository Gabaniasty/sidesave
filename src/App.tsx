import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { Boot } from './components/Boot';
import { DemoPanel } from './components/DemoPanel';
import { SavesWaitingBanner } from './components/SavesWaiting';
import { Intro } from './components/Intro';
import { MusicProvider } from './components/MusicPlayer';
import { StepCtx } from './components/layout';
import { openHelp } from './components/HelpCenter';
import { openLogs } from './lib/logsPanel';
import { Assistant } from './shell/Assistant';
import { EditorTabs, type EditorTab } from './shell/EditorTabs';
import { Rail, type RailItem } from './shell/Rail';
import { openChangelog, TopBar } from './shell/TopBar';
import { useNotifySources } from './shell/useNotifySources';
import { UpdateNotice } from './components/UpdateNotice';
import { WhatsNew } from './components/WhatsNew';
import { emptyDraft, lines, type Draft } from './lib/draft';
import { EngineProvider, useEngine } from './lib/engine';
import { useJobErrorReports } from './lib/errors';
import { AppBoundary, RecoveryBanner, useWatchdog } from './lib/watchdog';
import { enterDemo, isDemo, missionName, slotTitle } from './lib/sg';
import { stepInfo, type StepId } from './lib/steps';
import { CHECK_KEY, Check } from './screens/Check';
import { ChooseSave } from './screens/ChooseSave';
import { Connect } from './screens/Connect';
import { CopySaves } from './screens/CopySaves';
import { Done } from './screens/Done';
import { EDIT_NAV, Edit, ExperimentalSwitch, groupCount } from './screens/Edit';
import { MySaves } from './screens/MySaves';
import { onOpenMySaves } from './lib/safety';
import { Offline } from './screens/Offline';
import { Pair } from './screens/Pair';
import { Send } from './screens/Send';
import { SignIn } from './screens/SignIn';
import { Welcome } from './screens/Welcome';

const DRAFTS_KEY = 'sidesave-drafts-v1';

type Screen = 'welcome' | 'offline' | 'check' | 'connect' | 'signin' | 'pair' | 'copy' | 'choose' | 'edit' | 'send' | 'restore' | 'restoreAll' | 'saves' | 'done';
const STEP_OF: Partial<Record<Screen, StepId>> = {
  check: 'check',
  connect: 'connect',
  signin: 'signin',
  pair: 'pair',
  copy: 'copy',
  choose: 'choose',
  edit: 'edit',
  send: 'send',
  restore: 'send',
  restoreAll: 'send',
};
const ORDER: StepId[] = ['check', 'connect', 'signin', 'pair', 'copy', 'choose', 'edit', 'send'];

/** The header's title and a few words of context for each screen. */
const HEAD: Record<Screen, [string, string]> = {
  welcome: ['Welcome', 'Edit a spare copy of your GTA VI story save'],
  offline: ['Start the engine', 'The part that talks to your PS5'],
  check: ['Check', 'GarlicSaves, IPv6 and the firewall'],
  connect: ['Connect', 'Find your PS5 on this network'],
  signin: ['Sign in', 'GarlicSaves unlocks the copy for editing'],
  pair: ['Pair', 'Let your PS5 trust this computer'],
  copy: ['Copy', 'Every save comes over, with a backup'],
  choose: ['Choose', 'Pick the spare to edit'],
  edit: ['Edit', 'Pick your changes, then review and send'],
  send: ['Send', 'Back to your PS5'],
  restore: ['Restore', 'Put your original saves back'],
  restoreAll: ['Restore', 'Put all your original saves back'],
  saves: ['My saves', 'Where your saves are, and the way back'],
  done: ['Done', 'Load it from the game’s menu'],
};

export function App() {
  return (
    <EngineProvider>
      <MusicProvider>
        <MotionConfig reducedMotion="user">
          <TooltipProvider delayDuration={300}>
            <AppBoundary>
              <Flow />
            </AppBoundary>
            <Toaster position="bottom-right" />
            <WhatsNew />
            <UpdateNotice />
          </TooltipProvider>
        </MotionConfig>
      </MusicProvider>
    </EngineProvider>
  );
}

function Flow() {
  const { state, offline, refresh } = useEngine();
  // Surface any failed task clearly and save a log for it the moment it happens.
  useJobErrorReports();
  const engineHealth = useWatchdog();
  const [screen, setScreen] = useState<Screen>('welcome');
  const [file, setFile] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  // The Experimental features switch (safe = off), remembered between launches.
  const [safe, setSafeState] = useState(() => {
    try {
      return localStorage.getItem('sidesave-experimental') !== '1';
    } catch {
      return true;
    }
  });
  const setSafe = (v: boolean) => {
    setSafeState(v);
    try {
      localStorage.setItem('sidesave-experimental', v ? '0' : '1');
    } catch {
      /* not saved: it starts off next time */
    }
  };
  const [restored, setRestored] = useState(false);
  // Setup step 1 (the connection check) passed on this PC before: asked again only from the Help centre or the rail.
  const [checked, setChecked] = useState(() => {
    try {
      return !!localStorage.getItem(CHECK_KEY);
    } catch {
      return false;
    }
  });

  /** The first step that isn't done yet. */
  const resume = useCallback(() => {
    if (offline && !isDemo()) return setScreen('offline');
    if (!checked) return setScreen('check');
    if (!state?.console) return setScreen('connect');
    if (state.garlic && !state.garlic.signedIn) return setScreen('signin');
    if (!state.paired) return setScreen('pair');
    if (!state.hasSession) return setScreen('copy');
    setScreen('choose');
  }, [offline, state, checked]);

  // The Help centre's My saves button.
  useEffect(() => onOpenMySaves(() => setScreen('saves')), []);

  // Leave the "start the engine" screen by itself once the engine answers.
  useEffect(() => {
    if (screen === 'offline' && !offline && state && !isDemo()) resume(); // the demo's engine always answers: the owner panel opens this screen on purpose
  }, [screen, offline, state, resume]);

  // Picks survive a crash, a restart or an update: kept on this PC per copied-saves session (selectionId),
  // and brought back when the same session is open again.
  const selectionId = state?.selectionId;
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!selectionId || loadedFor.current === selectionId) return;
    loadedFor.current = selectionId;
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFTS_KEY) ?? '{}')[selectionId];
      if (saved?.drafts) setDrafts((now) => (Object.keys(now).length ? now : saved.drafts));
      if (saved?.file) setFile((now) => now ?? saved.file);
    } catch {
      /* nothing saved, or storage unavailable */
    }
  }, [selectionId]);
  useEffect(() => {
    if (!selectionId || loadedFor.current !== selectionId) return;
    try {
      localStorage.setItem(DRAFTS_KEY, JSON.stringify({ [selectionId]: { file, drafts } }));
    } catch {
      /* storage full or unavailable: picks stay in memory */
    }
  }, [selectionId, file, drafts]);

  const slot = state?.slots.find((s) => s.file === file) ?? null;
  const draft = (file && drafts[file]) || emptyDraft();
  const setDraft = useCallback((fn: (d: Draft) => Draft) => file && setDrafts((all) => ({ ...all, [file]: fn(all[file] ?? emptyDraft()) })), [file]);

  const current = STEP_OF[screen] ?? null;
  const changes = slot ? lines(draft).length : 0;
  const steps = useMemo(() => stepInfo(state, slot, changes, offline && !isDemo(), checked), [state, slot, changes, offline, checked]);
  const locked = state?.job?.status === 'running';
  const go = (id: StepId) => {
    if (id === 'edit' && !slot) return;
    setScreen(id);
  };
  const n = current ? ORDER.indexOf(current) + 1 : undefined;
  const ready = !!state || offline;
  const editing = screen === 'edit' && !!slot;
  const [editTab, setEditTab] = useState('overview');

  // The rail: the eight steps (the editor's sections have their own bar above the editor).
  const railItems: RailItem[] = steps.map((s) => ({
    id: s.id,
    label: s.label,
    icon: s.icon,
    detail: s.failed ? 'Stopped. Open it to see why' : s.detail,
    state: s.failed ? 'failed' : s.busy ? 'busy' : s.done ? 'done' : null,
    disabled: locked || !s.open || s.id === 'send',
  }));
  const editorTabs: EditorTab[] = EDIT_NAV.map((t) => ({ id: t.id, label: t.label, icon: t.icon, desc: t.desc, count: groupCount(lines(draft), t.id) }));
  useNotifySources();
  const openWhere = (to: string) => {
    if (to === 'saves') setScreen('saves');
    else if (to === 'help') openHelp();
    else if (to === 'logs') openLogs();
    else if (to === 'changelog') openChangelog();
    else if (to === 'check') setScreen('check');
    else if (to === 'copy') setScreen('copy');
    else if (to === 'send' && state?.readyToUpload) setScreen('send');
  };

  return (
    <div className="grain relative isolate flex h-full flex-col p-2">
      <Boot ready={ready} />
      <RecoveryBanner engine={engineHealth} />
      <Intro />
      {/* Only on the owner's ?demo address, not in the demo players can open from the "engine not running" screen. */}
      {isDemo() && new URLSearchParams(location.search).has('demo') && (
        <DemoPanel
          screen={screen}
          onOpen={async (s, f, tab) => {
            await refresh();
            if (f) setFile(f);
            setEditTab(tab ?? 'overview');
            setScreen(s);
          }}
        />
      )}
      <motion.div
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] border border-line bg-panel shadow-[var(--panel-shadow)]"
        initial={{ opacity: 0, y: 8, scale: 0.995 }}
        animate={ready ? { opacity: 1, y: 0, scale: 1 } : undefined}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <TopBar
          onSaves={() => setScreen('saves')}
          onNote={openWhere}
          middle={
            slot && ['choose', 'edit', 'send', 'restore', 'done'].includes(screen) ? (
              <span className="no-drag hidden min-w-0 items-center gap-2 rounded-full border border-line bg-subtle px-3 py-1 text-[12.5px] md:flex">
                <span className="size-1.5 rounded-full bg-primary" />
                <span className="font-medium">{slotTitle(slot)}</span>
                <span className="truncate text-muted-foreground">{missionName(slot)}</span>
              </span>
            ) : undefined
          }
        />
        <SavesWaitingBanner inline hidden={['send', 'restore', 'restoreAll', 'saves', 'offline'].includes(screen)} onOpen={() => setScreen('saves')} />
        <div className="flex min-h-0 flex-1">
          <Rail
            items={railItems}
            active={current}
            onPick={(id) => go(id as StepId)}
            onHome={() => setScreen('welcome')}
            onSaves={() => setScreen('saves')}
            onHelp={openHelp}
            home={screen === 'welcome'}
            saves={screen === 'saves'}
          />
          <StepCtx.Provider value={{ n, total: ORDER.length, label: HEAD[screen][1] }}>
            <main className="relative isolate flex min-w-0 flex-1 flex-col overflow-hidden bg-surface">
              {editing && <EditorTabs tabs={editorTabs} active={editTab} onPick={setEditTab} right={<ExperimentalSwitch on={!safe} onChange={(v) => setSafe(!v)} />} />}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={screen}
                  className="relative flex min-h-0 flex-1 flex-col"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                >
                  {screens()}
                </motion.div>
              </AnimatePresence>
            </main>
          </StepCtx.Provider>
          {screen !== 'edit' && <Assistant screen={screen} onAction={openWhere} />}
        </div>
      </motion.div>
    </div>
  );

  function screens() {
    return (
      <>
        {screen === 'welcome' && <Welcome onStart={resume} onSaves={() => setScreen('saves')} />}
        {screen === 'offline' && (
          <Offline
            onBack={() => setScreen('welcome')}
            onDemo={() => {
              enterDemo();
              void refresh().then(() => setScreen('connect'));
            }}
          />
        )}
        {screen === 'check' && (
          <Check
            onBack={() => setScreen('welcome')}
            onNext={() => {
              setChecked(true);
              setScreen(!state?.console ? 'connect' : state.garlic && !state.garlic.signedIn ? 'signin' : 'connect');
            }}
          />
        )}
        {screen === 'connect' && <Connect onBack={() => setScreen('check')} onNext={() => setScreen(state?.garlic?.signedIn ? 'pair' : 'signin')} />}
        {screen === 'signin' && <SignIn onBack={() => setScreen('connect')} onNext={() => setScreen(state?.paired ? 'copy' : 'pair')} />}
        {screen === 'pair' && <Pair onBack={() => setScreen('signin')} onNext={() => setScreen('copy')} />}
        {screen === 'copy' && <CopySaves onBack={() => setScreen('pair')} onNext={() => setScreen('choose')} onSaves={() => setScreen('saves')} />}
        {screen === 'choose' && <ChooseSave
            file={file}
            onFile={setFile}
            onBack={() => setScreen('copy')}
            onNext={() => setScreen('edit')}
            onRestore={(f) => {
              setFile(f);
              setScreen('restore');
            }}
            onPreset={(f) => {
              // The picks made for the save it replaced don't fit the new one: they go, and the editor opens on it.
              setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== f)));
              setFile(f);
              setEditTab('overview');
              setScreen('edit');
            }}
          />}
        {screen === 'edit' && slot && (
          <Edit
            slot={slot}
            draft={draft}
            setDraft={setDraft}
            safe={safe}
            tab={editTab}
            setTab={setEditTab}
            onBack={() => setScreen('choose')}
            onNext={() => setScreen('send')}
          />
        )}
        {screen === 'saves' && (
          <MySaves
            onBack={() => setScreen('welcome')}
            onSend={() => {
              // the edited save waiting in the copy open now
              const ready = state?.slots.find((s) => s.modified) ?? state?.slots[0];
              if (ready) setFile(ready.file);
              setScreen('send');
            }}
            onRestoreAll={() => {
              if (!slot && state?.slots[0]) setFile(state.slots[0].file);
              setScreen('restoreAll');
            }}
            onOpened={() => setScreen('choose')}
            onCopy={() => setScreen('copy')}
          />
        )}
        {(screen === 'send' || screen === 'restore' || screen === 'restoreAll') && slot && (
          <Send
            key={screen}
            mode={screen === 'send' ? 'edits' : screen === 'restoreAll' ? 'restoreAll' : 'restore'}
            onSaves={() => setScreen('saves')}
            slot={slot}
            draft={draft}
            onBack={() => setScreen(screen === 'send' ? 'edit' : screen === 'restoreAll' ? 'saves' : 'done')}
            onFix={(fn) => {
              setDraft(fn);
              setScreen('edit');
            }}
            onDone={() => {
              setRestored(screen !== 'send');
              // The original is back, so the picks that made the edit go too: they'd only send the same edit again.
              if (screen === 'restore') setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([f]) => f !== slot.file)));
              if (screen === 'restoreAll') setDrafts({});
              setScreen('done');
            }}
          />
        )}
        {screen === 'done' && slot && <Done slot={slot} restored={restored} onMore={() => setScreen('edit')} onRestore={() => setScreen('restore')} />}
      </>
    );
  }
}
