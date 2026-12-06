import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '../lib/cn';

export type CoverItem = {
  key: string;
  img: string;
  icon?: LucideIcon;
  label: string;
  tag?: string;
  /** Shown over the card when it is the centre one. */
  badge?: ReactNode;
};

/**
 * A 3D cover-flow carousel (the reference's game-card carousel): the centre card is large and face-on, the cards to
 * each side shrink and angle away into depth. Click a side card, use the arrows, drag, or the arrow keys to move the
 * focus. `active`/`onActive` are controlled; `onOpen` fires when the centre card is clicked (or Enter is pressed).
 */
export function Coverflow({
  items,
  active,
  onActive,
  onOpen,
  cardW = 188,
  cardH = 256,
  className,
}: {
  items: CoverItem[];
  active: number;
  onActive: (i: number) => void;
  onOpen?: (i: number) => void;
  cardW?: number;
  cardH?: number;
  className?: string;
}) {
  const n = items.length;
  const clamp = useCallback((i: number) => Math.max(0, Math.min(n - 1, i)), [n]);
  const go = useCallback((i: number) => onActive(clamp(i)), [clamp, onActive]);

  // Drag to flick between cards.
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    if (Math.abs(dx) > cardW * 0.45) {
      go(active + (dx < 0 ? 1 : -1));
      drag.current = { x: e.clientX, moved: true };
    }
  };
  const onUp = () => (drag.current = null);

  return (
    <div
      className={cn('relative flex items-center justify-center select-none', className)}
      style={{ perspective: 1600 }}
      role="listbox"
      aria-label="Choose"
      aria-activedescendant={items[active] ? `cover-${items[active].key}` : undefined}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') (e.preventDefault(), go(active + 1));
        else if (e.key === 'ArrowLeft') (e.preventDefault(), go(active - 1));
        else if (e.key === 'Enter' && onOpen) onOpen(active);
      }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div className="relative" style={{ width: cardW, height: cardH, transformStyle: 'preserve-3d' }}>
        {items.map((it, i) => {
          const off = i - active;
          const abs = Math.abs(off);
          const hidden = abs > 3;
          const x = off * (cardW * 0.62);
          const rot = off === 0 ? 0 : off < 0 ? 42 : -42;
          const scale = off === 0 ? 1 : Math.max(0.5, 0.82 - (abs - 1) * 0.14);
          const opacity = hidden ? 0 : off === 0 ? 1 : Math.max(0, 0.9 - (abs - 1) * 0.32);
          const z = 100 - abs;
          const center = off === 0;
          const Icon = it.icon;
          return (
            <motion.button
              key={it.key}
              id={`cover-${it.key}`}
              type="button"
              role="option"
              aria-selected={center}
              aria-label={it.label}
              tabIndex={-1}
              onClick={() => {
                if (drag.current?.moved) return;
                if (center) onOpen?.(i);
                else go(i);
              }}
              className="absolute top-0 left-0 origin-center overflow-hidden rounded-[18px] outline-none"
              style={{ width: cardW, height: cardH, zIndex: z, pointerEvents: hidden ? 'none' : 'auto', cursor: center ? (onOpen ? 'pointer' : 'default') : 'pointer' }}
              initial={false}
              animate={{ x, rotateY: rot, scale, opacity, filter: center ? 'brightness(1)' : `brightness(${0.55 - (abs - 1) * 0.12})` }}
              transition={{ type: 'spring', stiffness: 260, damping: 30 }}
            >
              <img src={it.img} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
              {/* The centre card gets the brand ring + glow. */}
              <span
                className={cn(
                  'absolute inset-0 rounded-[18px] transition-opacity duration-300',
                  center
                    ? 'opacity-100 ring-2 shadow-[0_0_0_1px_var(--loader-a),0_30px_60px_-20px_var(--loader-glow)] ring-[color:var(--loader-a)]'
                    : 'opacity-0 ring-1 ring-white/10',
                )}
              />
              <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-3.5 text-left">
                {it.tag && <span className="text-[10.5px] font-semibold tracking-[0.14em] text-white/55 uppercase">{it.tag}</span>}
                <span className="flex items-center gap-2">
                  {Icon && <Icon className="size-4 shrink-0 text-white" strokeWidth={2} />}
                  <span className="text-[15px] leading-tight font-semibold text-white">{it.label}</span>
                </span>
              </span>
              {center && it.badge && <span className="absolute top-3 right-3">{it.badge}</span>}
            </motion.button>
          );
        })}
      </div>

      {/* Arrows */}
      <Arrow side="left" disabled={active === 0} onClick={() => go(active - 1)} />
      <Arrow side="right" disabled={active === n - 1} onClick={() => go(active + 1)} />
    </div>
  );
}

function Arrow({ side, disabled, onClick }: { side: 'left' | 'right'; disabled: boolean; onClick: () => void }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === 'left' ? 'Previous' : 'Next'}
      className={cn(
        'absolute top-1/2 z-[200] grid size-10 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-black/40 text-white/80 backdrop-blur transition-all hover:bg-black/60 hover:text-white disabled:pointer-events-none disabled:opacity-0',
        side === 'left' ? 'left-1 sm:left-4' : 'right-1 sm:right-4',
      )}
    >
      <Icon className="size-5" strokeWidth={2} />
    </button>
  );
}

/** Small dots under the carousel showing where you are. */
export function CoverDots({ n, active, onActive }: { n: number; active: number; onActive: (i: number) => void }) {
  return (
    <div className="flex items-center justify-center gap-1.5" role="tablist" aria-label="Pages">
      {Array.from({ length: n }, (_, i) => (
        <button
          key={i}
          type="button"
          role="tab"
          aria-selected={i === active}
          aria-label={`Card ${i + 1}`}
          onClick={() => onActive(i)}
          className={cn('h-1.5 rounded-full transition-all', i === active ? 'w-6 bg-[color:var(--loader-a)]' : 'w-1.5 bg-white/25 hover:bg-white/45')}
        />
      ))}
    </div>
  );
}

/** Keeps a title/subtitle in step with the centre card, re-animating on change. */
export function useCoverIndex(initial = 0) {
  const [i, setI] = useState(initial);
  useEffect(() => {}, [i]);
  return [i, setI] as const;
}
