import { CircleCheck, Home, Pencil } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { Boot } from './components/Boot';
import { AppSidebar, type NavItem } from './components/AppSidebar';
import { Intro } from './components/Intro';
import { PanelArt, type ArtKey } from './components/PanelArt';
import { StepCtx } from './components/layout';
import { TitleBar } from './components/TitleBar';
import { UpdateNotice } from './components/UpdateNotice';
import { WhatsNew } from './components/WhatsNew';
import { emptyDraft, lines, type Draft } from './lib/draft';
import { EngineProvider, useEngine } from './lib/engine';
import { enterDemo, isDemo, missionName, slotTitle } from './lib/sg';
import { STEP_META, stepInfo, type StepId } from './lib/steps';
import { ChooseSave } from './screens/ChooseSave';
import { Connect } from './screens/Connect';
import { CopySaves } from './screens/CopySaves';
import { Done } from './screens/Done';
import { EDIT_NAV, Edit, ExperimentalSwitch, groupCount } from './screens/Edit';
import { Offline } from './screens/Offline';
import { OpenFile } from './screens/OpenFile';
import { Pair } from './screens/Pair';
import { SaveFile } from './screens/SaveFile';
import { Send } from './screens/Send';
import { SignIn } from './screens/SignIn';
import { Welcome } from './screens/Welcome';

const DRAFTS_KEY = 'sidesave-drafts-v1';

type Screen = 'welcome' | 'open' | 'offline' | 'connect' | 'signin' | 'pair' | 'copy' | 'choose' | 'edit' | 'send' | 'restore' | 'done';
const STEP_OF: Partial<Record<Screen, StepId>> = {
  connect: 'connect',
  signin: 'signin',
  pair: 'pair',
  copy: 'copy',
  choose: 'choose',
  edit: 'edit',
  send: 'send',
  restore: 'send',
};
/** Which artwork sits behind the panel on each screen. */
const ART_OF: Record<Screen, ArtKey> = {
  welcome: 'home',
  open: 'choose',
  offline: 'home',
  connect: 'setup',
  signin: 'setup',
  pair: 'setup',
  copy: 'setup',
  choose: 'choose',
  edit: 'edit',
  send: 'setup',
  restore: 'setup',
  done: 'done',
};
const ORDER: StepId[] = ['connect', 'signin', 'pair', 'copy', 'choose', 'edit', 'send'];

/** The header's title and a few words of context for each screen. */
const HEAD: Record<Screen, [string, string]> = {
  welcome: ['Welcome', 'Edit a spare copy of your GTA VI story save'],
  open: ['Open a file', 'A save on this computer, no PS5 needed'],
  offline: ['Start the engine', 'The part that talks to your PS5'],
  connect: ['Connect', 'Find your PS5 on this network'],
  signin: ['Sign in', 'GarlicSaves unlocks the copy for editing'],
  pair: ['Pair', 'Let your PS5 trust this computer'],
  copy: ['Copy', 'Every save comes over, with a backup'],
  choose: ['Choose', 'Pick the spare to edit'],
  edit: ['Edit', 'Pick your changes, then review and send'],
  send: ['Send', 'Back to your PS5'],
  restore: ['Restore', 'Put your original saves back'],
  done: ['Done', 'Load it from the game’s menu'],
};

export function App() {
  return (
    <EngineProvider>
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={300}>
          <Flow />
          <Toaster position="bottom-right" />
          <WhatsNew />
          <UpdateNotice />
        </TooltipProvider>
      </MotionConfig>
    </EngineProvider>
  );
}

function Flow() {
  const { state, offline, refresh } = useEngine();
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

  /** The first step that isn't done yet. */
  const resume = useCallback(() => {
    if (offline && !isDemo()) return setScreen('offline');
    if (state?.localEdit) return setScreen('edit');
    if (!state?.console) return setScreen('connect');
    if (state.garlic && !state.garlic.signedIn) return setScreen('signin');
    if (!state.paired) return setScreen('pair');
    if (!state.hasSession) return setScreen('copy');
    setScreen('choose');
  }, [offline, state]);

  // Leave the "start the engine" screen by itself once the engine answers.
  useEffect(() => {
    if (screen === 'offline' && !offline && state) resume();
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

  // A save file opened on its own from this computer holds the only slot: edit that one.
  const localFile = state?.localEdit ? (state.slots[0]?.file ?? null) : null;
  useEffect(() => {
    if (localFile && file !== localFile) setFile(localFile);
  }, [localFile, file]);

  const slot = state?.slots.find((s) => s.file === file) ?? null;
  const draft = (file && drafts[file]) || emptyDraft();
  const setDraft = useCallback((fn: (d: Draft) => Draft) => file && setDrafts((all) => ({ ...all, [file]: fn(all[file] ?? emptyDraft()) })), [file]);

  const current = state?.localEdit && screen === 'send' ? null : (STEP_OF[screen] ?? null);
  const changes = slot ? lines(draft).length : 0;
  const steps = useMemo(() => stepInfo(state, slot, changes, offline && !isDemo()), [state, slot, changes, offline]);
  const locked = state?.job?.status === 'running';
  const go = (id: StepId) => {
    if (id === 'edit' && !slot) return;
    setScreen(id);
  };
  const n = current ? ORDER.indexOf(current) + 1 : undefined;
  const ready = !!state || offline;
  const editing = screen === 'edit' && !!slot;
  const [editTab, setEditTab] = useState('overview');

  // The sidebar: the editor's sections while editing, else the seven steps.
  const navItems: NavItem[] = editing
    ? EDIT_NAV.map((t) => ({ id: t.id, label: t.label, icon: t.icon, count: groupCount(lines(draft), t.id) }))
    : steps.map((s) => ({
        id: s.id,
        label: s.label,
        icon: s.icon,
        hint: s.failed ? 'Stopped. Open it to see why' : s.detail,
        state: s.failed ? 'failed' : s.busy ? 'busy' : s.done ? 'done' : null,
        disabled: locked || !s.open || s.id === 'send',
      }));
  const editPage = EDIT_NAV.find((t) => t.id === editTab);

  return (
    <div className="relative isolate flex h-full bg-chrome">
      {/* The window's own ground: a violet glow low on the left under the sidebar and one at the top right. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_420px_520px_at_0%_100%,var(--chrome-glow),transparent_70%),radial-gradient(ellipse_520px_200px_at_100%_0%,var(--chrome-glow),transparent_75%)]"
      />
      <Boot ready={ready} />
      <Intro />
      <motion.div
        className="flex h-full shrink-0"
        initial={{ opacity: 0, x: -20 }}
        animate={ready ? { opacity: 1, x: 0 } : undefined}
        transition={{ duration: 0.55, ease: [0.2, 0.7, 0.2, 1] }}
      >
      <AppSidebar
        title={editing ? 'Editor' : 'Steps'}
        items={navItems}
        active={editing ? editTab : current}
        onPick={(id) => (editing ? setEditTab(id) : go(id as StepId))}
      />
      </motion.div>
      <motion.div
        className="flex min-w-0 flex-1 flex-col"
        initial={{ opacity: 0, y: 16 }}
        animate={ready ? { opacity: 1, y: 0 } : undefined}
        transition={{ duration: 0.6, delay: 0.08, ease: [0.2, 0.7, 0.2, 1] }}
      >
        <TitleBar
          icon={editing ? (editPage?.icon ?? Pencil) : current ? STEP_META.find((m) => m.id === current)!.icon : screen === 'done' ? CircleCheck : Home}
          section={editing ? 'Editor' : current ? 'Setup' : screen === 'done' ? 'Finished' : 'Home'}
          page={editing ? editPage?.label : HEAD[screen][0]}
          right={
            editing ? (
              <ExperimentalSwitch on={!safe} onChange={(v) => setSafe(!v)} />
            ) : slot && ['choose', 'send', 'restore', 'done'].includes(screen) ? (
              <span className="flex min-w-0 items-center gap-2 rounded-xl bg-tint/[0.05] px-3 py-2 text-[13px]">
                <span className="font-medium text-select">{slotTitle(slot)}</span>
                <span className="truncate text-muted-foreground">{missionName(slot)}</span>
              </span>
            ) : undefined
          }
        />
        <StepCtx.Provider value={{ n, label: HEAD[screen][1] }}>
          <main className="relative isolate flex min-h-0 flex-1 flex-col overflow-hidden rounded-tl-[22px] border-t border-l border-line bg-panel shadow-[var(--panel-shadow)]">
            <PanelArt art={ART_OF[screen]} />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={screen}
                className="relative flex min-h-0 flex-1 flex-col"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                {screens()}
              </motion.div>
            </AnimatePresence>
          </main>
        </StepCtx.Provider>
      </motion.div>
    </div>
  );

  function screens() {
    return (
      <>
        {screen === 'welcome' && <Welcome onStart={resume} onOpenFile={() => setScreen(state?.localEdit ? 'edit' : 'open')} />}
        {screen === 'open' && <OpenFile onBack={() => setScreen('welcome')} onOpened={() => setScreen('edit')} />}
        {screen === 'offline' && (
          <Offline
            onBack={() => setScreen('welcome')}
            onDemo={() => {
              enterDemo();
              void refresh().then(() => setScreen('connect'));
            }}
          />
        )}
        {screen === 'connect' && <Connect onBack={() => setScreen('welcome')} onNext={() => setScreen(state?.garlic?.signedIn ? 'pair' : 'signin')} />}
        {screen === 'signin' && <SignIn onBack={() => setScreen('connect')} onNext={() => setScreen(state?.paired ? 'copy' : 'pair')} />}
        {screen === 'pair' && <Pair onBack={() => setScreen('signin')} onNext={() => setScreen('copy')} />}
        {screen === 'copy' && <CopySaves onBack={() => setScreen('pair')} onNext={() => setScreen('choose')} />}
        {screen === 'choose' && <ChooseSave file={file} onFile={setFile} onBack={() => setScreen('copy')} onNext={() => setScreen('edit')} />}
        {screen === 'edit' && slot && (
          <Edit
            slot={slot}
            draft={draft}
            setDraft={setDraft}
            safe={safe}
            tab={editTab}
            setTab={setEditTab}
            onBack={() => setScreen(state?.localEdit ? 'welcome' : 'choose')}
            onNext={() => setScreen('send')}
          />
        )}
        {screen === 'send' && slot && state?.localEdit && (
          <SaveFile
            slot={slot}
            draft={draft}
            onBack={() => setScreen('edit')}
            onFix={(fn) => {
              setDraft(fn);
              setScreen('edit');
            }}
            onClosed={() => {
              setFile(null);
              setScreen('welcome');
            }}
          />
        )}
        {(screen === 'send' || screen === 'restore') && slot && !state?.localEdit && (
          <Send
            key={screen}
            mode={screen === 'send' ? 'edits' : 'restore'}
            slot={slot}
            draft={draft}
            onBack={() => setScreen(screen === 'send' ? 'edit' : 'done')}
            onFix={(fn) => {
              setDraft(fn);
              setScreen('edit');
            }}
            onDone={() => {
              setRestored(screen === 'restore');
              setScreen('done');
            }}
          />
        )}
        {screen === 'done' && slot && <Done slot={slot} restored={restored} onMore={() => setScreen('edit')} onRestore={() => setScreen('restore')} />}
      </>
    );
  }
}
