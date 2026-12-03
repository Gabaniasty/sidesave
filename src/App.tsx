import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { Boot } from './components/Boot';
import { Header, Scene } from './components/layout';
import { Sidebar } from './components/Sidebar';
import { TitleBar } from './components/TitleBar';
import { WhatsNew } from './components/WhatsNew';
import { emptyDraft, lines, type Draft } from './lib/draft';
import { EngineProvider, useEngine } from './lib/engine';
import { enterDemo, isDemo, missionName, slotTitle } from './lib/sg';
import { stepInfo, type StepId } from './lib/steps';
import { ChooseSave } from './screens/ChooseSave';
import { Connect } from './screens/Connect';
import { CopySaves } from './screens/CopySaves';
import { Done } from './screens/Done';
import { Edit } from './screens/Edit';
import { Offline } from './screens/Offline';
import { Pair } from './screens/Pair';
import { Send } from './screens/Send';
import { SignIn } from './screens/SignIn';
import { Welcome } from './screens/Welcome';

const DRAFTS_KEY = 'sidesave-drafts-v1';

type Screen = 'welcome' | 'offline' | 'connect' | 'signin' | 'pair' | 'copy' | 'choose' | 'edit' | 'send' | 'restore' | 'done';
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
const ORDER: StepId[] = ['connect', 'signin', 'pair', 'copy', 'choose', 'edit', 'send'];

/** The header's title and a few words of context for each screen. */
const HEAD: Record<Screen, [string, string]> = {
  welcome: ['Welcome', 'Edit a spare copy of your GTA VI story save'],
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

/** The still from the game behind each step (public/art, from the engine; (c) Rockstar Games). */
const SCENE: Record<Screen, string> = {
  welcome: 'extra-vice-city-sign-1600.webp',
  offline: 'texture-night-city-1600.webp',
  connect: 'place-leonida-keys-1600.webp',
  signin: 'place-mount-kalaga-1600.webp',
  pair: 'texture-sunset-palms-1600.webp',
  copy: 'extra-vice-city-sign-1600.webp',
  choose: 'place-port-gellhorn-1600.webp',
  edit: 'texture-night-city-1600.webp',
  send: 'place-port-gellhorn-1600.webp',
  restore: 'place-port-gellhorn-1600.webp',
  done: 'place-leonida-keys-1600.webp',
};

export function App() {
  return (
    <EngineProvider>
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={300}>
          <Flow />
          <Toaster position="bottom-right" />
          <WhatsNew />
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

  const slot = state?.slots.find((s) => s.file === file) ?? null;
  const draft = (file && drafts[file]) || emptyDraft();
  const setDraft = useCallback((fn: (d: Draft) => Draft) => file && setDrafts((all) => ({ ...all, [file]: fn(all[file] ?? emptyDraft()) })), [file]);

  const current = STEP_OF[screen] ?? null;
  const changes = slot ? lines(draft).length : 0;
  const steps = useMemo(() => stepInfo(state, slot, changes, offline && !isDemo()), [state, slot, changes, offline]);
  const locked = state?.job?.status === 'running';
  const go = (id: StepId) => {
    if (id === 'edit' && !slot) return;
    setScreen(id);
  };
  const [title, sub] = HEAD[screen];
  const showSave = slot && ['choose', 'edit', 'send', 'restore', 'done'].includes(screen);

  return (
    <div className="flex h-full flex-col">
      <Scene image={SCENE[screen]} />
      <Boot ready={!!state || offline} />
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar steps={steps} current={current} locked={locked} onGo={go} />
        <main className="flex min-w-0 flex-1 flex-col">
          <Header
            index={current ? ORDER.indexOf(current) : undefined}
            title={title}
            sub={sub}
            right={
              showSave && slot ? (
                <span className="flex min-w-0 items-center gap-2 rounded-full border border-line bg-tint/[0.04] py-1 pr-3 pl-1.5 text-[12.5px]">
                  <span className="rounded-full bg-select-soft px-2 py-0.5 font-medium text-select">{slotTitle(slot)}</span>
                  <span className="truncate text-muted-foreground">{missionName(slot)}</span>
                </span>
              ) : undefined
            }
          />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={screen}
              className="flex min-h-0 flex-1 flex-col"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }}
            >
              {screens()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );

  function screens() {
    return (
      <>
        {screen === 'welcome' && <Welcome onStart={resume} />}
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
            setSafe={setSafe}
            onBack={() => setScreen('choose')}
            onNext={() => setScreen('send')}
          />
        )}
        {(screen === 'send' || screen === 'restore') && slot && (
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
