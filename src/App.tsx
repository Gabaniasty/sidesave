import { useCallback, useEffect, useRef, useState } from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { Scene, TopBar } from './components/layout';
import { WhatsNew } from './components/WhatsNew';
import { emptyDraft, type Draft } from './lib/draft';
import { EngineProvider, useEngine } from './lib/engine';
import { enterDemo, isDemo } from './lib/sg';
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
const STEP_OF: Partial<Record<Screen, number>> = { connect: 0, signin: 1, pair: 2, copy: 3, choose: 4, edit: 5, send: 6, restore: 6 };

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
      <TooltipProvider delayDuration={300}>
        <Flow />
        <Toaster position="bottom-right" />
        <WhatsNew />
      </TooltipProvider>
    </EngineProvider>
  );
}

function Flow() {
  const { state, offline, refresh } = useEngine();
  const [screen, setScreen] = useState<Screen>('welcome');
  const [file, setFile] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [safe, setSafe] = useState(true);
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
  const setDraft = useCallback(
    (fn: (d: Draft) => Draft) => file && setDrafts((all) => ({ ...all, [file]: fn(all[file] ?? emptyDraft()) })),
    [file],
  );

  const step = STEP_OF[screen];

  return (
    <div className="flex h-full flex-col">
      <Scene image={SCENE[screen]} />
      <TopBar step={step} />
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
        <Edit slot={slot} draft={draft} setDraft={setDraft} safe={safe} setSafe={setSafe} onBack={() => setScreen('choose')} onNext={() => setScreen('send')} />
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
      {screen === 'done' && slot && (
        <Done slot={slot} restored={restored} onMore={() => setScreen('edit')} onRestore={() => setScreen('restore')} />
      )}
    </div>
  );
}
