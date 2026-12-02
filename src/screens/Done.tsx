import { Check, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { PathChips } from '../components/layout';
import { Button, Panel } from '../components/ui';
import { missionName, slotTitle, type Slot } from '../lib/sg';

export function Done({ slot, restored, onMore, onRestore }: { slot: Slot; restored: boolean; onMore: () => void; onRestore: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="screen-in mx-auto grid w-full max-w-[1080px] gap-x-16 gap-y-10 px-6 py-14 sm:px-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="flex flex-col gap-5">
          <span className="grid size-11 place-items-center rounded-full bg-ok text-surface">
            <Check className="size-5" strokeWidth={3} />
          </span>
          <h1 className="text-[34px] leading-[1.1] font-semibold tracking-[-0.03em]">
            {restored ? 'Your original saves are back.' : 'Your edited save is on the PS5.'}
          </h1>
          <p className="max-w-[48ch] text-[16px] leading-relaxed text-muted-foreground">
            {restored ? 'Everything is as it was before you edited.' : 'Load it from the game’s menu. Your other saves are exactly where they were.'}
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            <Button onClick={onMore}>Make more changes</Button>
            {!restored && (
              <Button variant="secondary" onClick={() => setConfirm(true)}>
                <RotateCcw className="size-4" />
                Put my originals back
              </Button>
            )}
          </div>
          {confirm && (
            <Panel className="mt-2 flex flex-col gap-4 p-5">
              <p className="text-[14px] leading-relaxed">
                This sends the saves exactly as they were before editing. You'll do the same three PS5 steps as before.
              </p>
              <div className="flex gap-2">
                <Button size="sm" onClick={onRestore}>
                  Restore originals
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
                  Cancel
                </Button>
              </div>
            </Panel>
          )}
        </div>
        {!restored && (
          <Panel className="flex flex-col gap-4 self-start p-6">
            <span className="text-[13px] text-muted-foreground">In GTA VI, open</span>
            <PathChips parts={['Pause menu', 'Game', 'Load Game', `${slotTitle(slot)} · ${missionName(slot)}`]} />
            <p className="border-t border-line pt-4 text-[14px] leading-relaxed text-muted-foreground">
              Load the spare, not Continue. The game's autosave follows whichever save you play, so to go back to your
              normal game, load your own save the same way.
            </p>
          </Panel>
        )}
      </div>
    </div>
  );
}
