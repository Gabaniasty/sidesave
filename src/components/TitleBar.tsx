import { ArrowRight, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';

/**
 * The bar above the content: where you are, as "Setup → Sign in", and whatever this screen puts at the right. The
 * desktop window has no system frame, so this bar is what you drag, and Windows draws its minimise / maximise / close
 * buttons over its right end (electron/main.cjs, titleBarOverlay), which therefore stays empty.
 */
export function TitleBar({ icon: Icon, section, page, right }: { icon: LucideIcon; section: string; page?: string; right?: ReactNode }) {
  const desktop = !!window.sidesave?.win; // the desktop window's own buttons (not the browser version)
  return (
    <div className="drag flex h-[68px] shrink-0 items-center gap-4 pr-3 pl-2 select-none">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={section + page}
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 6 }}
          transition={{ duration: 0.18 }}
          className="flex min-w-0 items-center gap-3 text-[17px]"
        >
          <Icon className="size-[22px] shrink-0 text-foreground" strokeWidth={1.75} />
          <span className="font-medium">{section}</span>
          {page && (
            <>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              <span className="truncate text-muted-foreground">{page}</span>
            </>
          )}
        </motion.div>
      </AnimatePresence>
      <div className="no-drag ml-auto flex min-w-0 items-center gap-2" style={desktop ? { marginRight: 138 } : undefined}>
        {right}
      </div>
    </div>
  );
}
