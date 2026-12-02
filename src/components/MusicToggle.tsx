import { Music2, Pause, Play, Plus, SkipForward, Volume1, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Popover, Slider } from 'radix-ui';
import { cn } from '../lib/cn';
import { addFiles, next, pause, play, playTrack, removeTrack, setMode, setVolume, startPlayer, toggle, usePlayer, type MusicMode } from '../lib/player';

const MODES: { id: MusicMode; label: string }[] = [
  { id: 'builtin', label: 'Built-in' },
  { id: 'mine', label: 'My music' },
  { id: 'off', label: 'Off' },
];

/** Three bars that move while something plays. */
function Bars({ on, className }: { on: boolean; className?: string }) {
  return (
    <span className={cn('flex h-3 items-end gap-[2px]', className)} aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span key={i} className={cn('w-[2px] rounded-full bg-primary', on ? 'eq-bar' : 'h-[3px] opacity-50')} style={{ animationDelay: `${i * 0.17}s` }} />
      ))}
    </span>
  );
}

/** The music control at the bottom of the sidebar: a row that opens the player. */
export function MusicControl({ collapsed }: { collapsed: boolean }) {
  const p = usePlayer();
  useEffect(() => startPlayer(), []);
  const track = p.mode === 'mine' ? p.tracks[p.index] : null;
  const title = p.mode === 'off' ? 'Music off' : p.mode === 'builtin' ? 'Built-in track' : track ? track.name : 'My music';

  return (
    <Popover.Root>
      <div className={cn('flex items-center gap-1 rounded-xl', !collapsed && 'bg-white/[0.03] pr-1')}>
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label="Music player"
            title={collapsed ? title : undefined}
            className={cn(
              'flex h-10 min-w-0 flex-1 items-center gap-3 rounded-xl text-left text-[13px] transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-ring',
              collapsed ? 'justify-center px-0' : 'px-3',
            )}
          >
            <span className="relative grid size-5 shrink-0 place-items-center text-muted-foreground">
              <Music2 className="size-[17px]" />
              {collapsed && p.playing && <Bars on className="absolute -right-1.5 -bottom-1 scale-75" />}
            </span>
            {!collapsed && (
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate text-foreground/90">{title}</span>
                <span className="truncate text-[11.5px] text-muted-foreground">{p.mode === 'off' ? 'Choose music' : p.playing ? 'Playing' : 'Paused'}</span>
              </span>
            )}
          </button>
        </Popover.Trigger>
        {!collapsed && p.mode !== 'off' && (
          <button
            type="button"
            onClick={toggle}
            disabled={p.mode === 'mine' && !p.tracks.length}
            aria-label={p.playing ? 'Pause music' : 'Play music'}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-foreground/80 hover:bg-white/[0.08] hover:text-foreground disabled:opacity-30"
          >
            {p.playing ? <Pause className="size-3.5" fill="currentColor" /> : <Play className="size-3.5" fill="currentColor" />}
          </button>
        )}
      </div>
      <Popover.Portal>
        <Popover.Content
          side={collapsed ? 'right' : 'top'}
          align={collapsed ? 'end' : 'start'}
          sideOffset={10}
          collisionPadding={12}
          className="z-50 w-[300px] origin-(--radix-popover-content-transform-origin) rounded-2xl border border-line bg-popover/95 p-3 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)] backdrop-blur-xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95"
        >
          <Player />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Player() {
  const p = usePlayer();
  const input = useRef<HTMLInputElement>(null);
  const track = p.mode === 'mine' ? p.tracks[p.index] : null;
  const VolIcon = p.volume === 0 ? VolumeX : p.volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Music source" className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.05] p-1">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={p.mode === m.id}
            onClick={() => setMode(m.id)}
            className={cn(
              'h-8 rounded-lg text-[12.5px] font-medium transition-colors',
              p.mode === m.id ? 'bg-white/[0.12] text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      {p.mode !== 'off' && (
        <div className="flex flex-col gap-3 rounded-xl border border-line bg-black/25 p-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[linear-gradient(135deg,rgb(255_122_77/0.35),rgb(255_122_77/0.06))] text-primary">
              <Bars on={p.playing} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate text-[13.5px] font-medium">{p.mode === 'builtin' ? 'Built-in track' : (track?.name ?? 'No music added yet')}</span>
              <span className="truncate text-[11.5px] text-muted-foreground">
                {p.mode === 'builtin' ? 'Made live on this PC' : p.tracks.length ? `Track ${p.index + 1} of ${p.tracks.length}` : 'Add files from this PC below'}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (p.playing ? pause() : void play())}
              disabled={p.mode === 'mine' && !p.tracks.length}
              aria-label={p.playing ? 'Pause' : 'Play'}
              className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-background transition-opacity hover:opacity-90 disabled:opacity-30"
            >
              {p.playing ? <Pause className="size-4" fill="currentColor" /> : <Play className="ml-0.5 size-4" fill="currentColor" />}
            </button>
            {p.mode === 'mine' && (
              <button
                type="button"
                onClick={() => void next()}
                disabled={p.tracks.length < 2}
                aria-label="Next track"
                className="grid size-9 shrink-0 place-items-center rounded-full text-foreground/80 hover:bg-white/[0.08] disabled:opacity-30"
              >
                <SkipForward className="size-4" fill="currentColor" />
              </button>
            )}
            <span className="ml-1 flex flex-1 items-center gap-2">
              <VolIcon className="size-4 shrink-0 text-muted-foreground" />
              <Slider.Root
                value={[Math.round(p.volume * 100)]}
                onValueChange={([v]) => setVolume(v / 100)}
                max={100}
                step={1}
                aria-label="Volume"
                className="relative flex h-5 flex-1 touch-none items-center select-none"
              >
                <Slider.Track className="relative h-1 grow overflow-hidden rounded-full bg-white/[0.1]">
                  <Slider.Range className="absolute h-full rounded-full bg-primary" />
                </Slider.Track>
                <Slider.Thumb className="block size-3 rounded-full bg-foreground shadow outline-none focus-visible:ring-3 focus-visible:ring-ring/50" />
              </Slider.Root>
            </span>
          </div>
        </div>
      )}

      {p.mode === 'mine' && p.tracks.length > 0 && (
        <ul className="flex max-h-40 flex-col overflow-y-auto" aria-label="Your music">
          {p.tracks.map((t, i) => (
            <li key={t.id} className="group flex items-center gap-1">
              <button
                type="button"
                onClick={() => void playTrack(i)}
                className={cn(
                  'flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-[12.5px] hover:bg-white/[0.05]',
                  i === p.index ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                <span className="tabular w-4 shrink-0 text-right font-mono text-[11px] opacity-60">{i + 1}</span>
                <span className="truncate">{t.name}</span>
              </button>
              <button
                type="button"
                onClick={() => void removeTrack(t.id)}
                aria-label={`Remove ${t.name}`}
                className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground opacity-50 group-hover:opacity-100 hover:bg-white/[0.08] hover:text-foreground focus-visible:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {p.mode !== 'builtin' && (
        <>
          <input
            ref={input}
            type="file"
            accept="audio/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex h-9 items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-[12.5px] text-foreground/85 hover:border-primary/60 hover:bg-white/[0.03]"
          >
            <Plus className="size-3.5" />
            {p.tracks.length ? 'Add more music files' : 'Play your own music'}
          </button>
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">Pick music files from this PC. They're kept on this PC only, for next time.</p>
        </>
      )}
      {p.error && <p className="text-[12px] leading-relaxed text-warn">{p.error}</p>}
    </div>
  );
}
