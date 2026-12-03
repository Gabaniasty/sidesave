import { AnimatePresence, motion } from 'motion/react';

/** Official GTA VI artwork (rockstargames.com/VI, see public/art/CREDITS.md), one per part of the app. */
export const ART = {
  home: 'art/official/jl-beach-1920.webp',
  setup: 'art/official/jl-rooftop-1920.webp',
  choose: 'art/official/jl-motel-1920.webp',
  edit: 'art/official/jl-lock-and-load-1920.webp',
  done: 'art/official/cover-art-1920.webp',
} as const;
export type ArtKey = keyof typeof ART;

/**
 * The picture behind the content panel: the artwork in the top right, fading out to the left and down into the panel,
 * with violet glows over it. It crossfades when you move between parts of the app and drifts very slowly. Sits under
 * the content and never takes clicks.
 */
export function PanelArt({ art }: { art: ArtKey }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <AnimatePresence initial={false}>
        <motion.div
          key={art}
          className="panel-art absolute top-0 right-0 aspect-video w-[82%] max-w-[1280px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9, ease: [0.4, 0, 0.2, 1] }}
        >
          <img src={ART[art]} alt="" draggable={false} className="drift size-full object-cover" />
        </motion.div>
      </AnimatePresence>
      {/* Violet light: strongest top right over the art, a second one low on the left. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_88%_0%,var(--art-glow),transparent_70%),radial-gradient(ellipse_55%_50%_at_0%_100%,var(--art-glow-2),transparent_72%)]" />
    </div>
  );
}
