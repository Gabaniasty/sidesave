import { History, Moon, Sun } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useTheme } from '../lib/theme';
import { isDemo } from '../lib/sg';
import { APP_NAME, Mark } from './layout';
import { Changelog } from './WhatsNew';

/**
 * The window's own top bar. The desktop window has no system frame: this bar is what you drag, and Windows draws
 * its minimise / maximise / close buttons over the right end (electron/main.cjs, titleBarOverlay), so that end stays
 * empty. In a plain browser (the demo) there are no such buttons and the bar ends at the edge.
 */
export function TitleBar() {
  const { theme, toggle } = useTheme();
  const [log, setLog] = useState(false);
  const desktop = !!window.sidesave;
  const dark = theme === 'dark';

  return (
    <div className="drag relative z-30 flex h-11 shrink-0 items-center gap-2.5 border-b border-tint/[0.06] bg-chrome pl-3.5 select-none">
      <Changelog open={log} onClose={() => setLog(false)} />
      <Mark className="size-[20px] rounded-[6px]" />
      <span className="font-heading text-[13.5px] font-semibold tracking-[-0.01em]">{APP_NAME}</span>
      {isDemo() && <span className="rounded-md border border-dashed border-line-strong px-1.5 py-px font-mono text-[10.5px] text-muted-foreground">demo</span>}

      <div className="no-drag ml-auto flex items-center gap-1 pr-2" style={desktop ? { marginRight: 138 } : undefined}>
        <BarButton label="Changelog" onClick={() => setLog(true)}>
          <History className="size-[15px]" />
        </BarButton>
        <BarButton label={dark ? 'Light theme' : 'Dark theme'} onClick={toggle}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ rotate: -90, scale: 0.5, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              exit={{ rotate: 90, scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="grid place-items-center"
            >
              {dark ? <Sun className="size-[15px]" /> : <Moon className="size-[15px]" />}
            </motion.span>
          </AnimatePresence>
        </BarButton>
      </div>
    </div>
  );
}

function BarButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-tint/[0.07] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
