import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/**
 * The app's background music. One <audio> lives at the app root and loops for the whole session, so it keeps playing
 * across every screen. It starts on launch by default; a visible button in the sidebar turns it off or back on, and
 * that choice is remembered between launches.
 *
 * The desktop app allows autoplay (electron webPreferences.autoplayPolicy), so it just starts. In a plain browser
 * (the dev preview) autoplay with sound is blocked until the user interacts, so we also try again on the first click
 * or key press. Nothing here throws if the file or audio is unavailable.
 */
const OFF_KEY = 'sidesave-music-off';
const VOLUME = 0.32;

type MusicCtx = { on: boolean; toggle: () => void };
const Ctx = createContext<MusicCtx | null>(null);

export function MusicProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(OFF_KEY) !== '1';
    } catch {
      return true;
    }
  });

  // Start on mount (if not turned off), and fall back to the first user gesture when the browser blocks autoplay.
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = VOLUME;
    const play = () => void a.play().catch(() => {});
    if (on) play();
    const onGesture = () => {
      if (!a.paused) return;
      if (localStorage.getItem(OFF_KEY) !== '1') play();
    };
    window.addEventListener('pointerdown', onGesture);
    window.addEventListener('keydown', onGesture);
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
    // Mount once; the toggle handles later play/pause.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = useCallback(() => {
    const a = audioRef.current;
    setOn((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(OFF_KEY, next ? '0' : '1');
      } catch {
        /* choice not remembered */
      }
      if (a) {
        if (next) void a.play().catch(() => {});
        else a.pause();
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ on, toggle }), [on, toggle]);
  return (
    <Ctx.Provider value={value}>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={audioRef} src="/music.mp3" loop preload="auto" aria-hidden="true" />
      {children}
    </Ctx.Provider>
  );
}

/** {on, toggle} for the music, or null outside the provider. */
export function useMusic() {
  return useContext(Ctx);
}
