import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { music, musicWanted, setMusicWanted } from '../lib/music';
import { cn } from '../lib/cn';

/** Speaker button in the top bar. Music starts with the first click anywhere, if it's switched on. */
export function MusicToggle() {
  const [on, setOn] = useState(musicWanted);

  useEffect(() => {
    if (!on) return;
    const begin = () => void music.start();
    void music.start().catch(() => {});
    window.addEventListener('pointerdown', begin, { once: true });
    return () => window.removeEventListener('pointerdown', begin);
  }, [on]);

  const toggle = () => {
    const next = !on;
    setOn(next);
    setMusicWanted(next);
    if (next) void music.start();
    else music.stop();
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={on}
          aria-label={on ? 'Mute music' : 'Play music'}
          className={cn(
            'relative grid size-9 place-items-center rounded-full transition-colors hover:bg-white/[0.08]',
            on ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          {on ? <Volume2 className="size-[18px]" /> : <VolumeX className="size-[18px]" />}
          {on && (
            <span className="absolute -right-0.5 -bottom-0.5 flex h-2.5 items-end gap-[1.5px]" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span key={i} className="w-[2px] animate-pulse rounded-full bg-primary" style={{ height: `${5 + i * 2}px`, animationDelay: `${i * 0.18}s` }} />
              ))}
            </span>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent>{on ? 'Mute music' : 'Play music'}</TooltipContent>
    </Tooltip>
  );
}
