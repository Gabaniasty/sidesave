import { AlertTriangle } from 'lucide-react';
import { cn } from '../lib/cn';

/**
 * The one PS5-side error people hit at the send step: "Couldn't transfer data (CE-112069-9)". The PS5 shows it, not
 * this app, so the engine never sees a code for it — the only real cure is making sure the GTA VI saved data was
 * deleted and PS Plus auto-sync is off before the transfer, because the PS5 refuses to receive a save while the game
 * still has one. Shown proactively on the send screen and again if the upload fails. Reassures that nothing on the PS5
 * was changed and the saves are safe. Style-neutral (uses the shared warn tokens) so it fits the whole app.
 */
export function CeTransferHelp({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn('flex items-start gap-3 rounded-2xl border border-warn/30 bg-warn-soft p-4', className)}>
      <AlertTriangle className="mt-0.5 size-[18px] shrink-0 text-warn" strokeWidth={2} aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-1.5 text-[13.5px] leading-relaxed">
        <span className="text-[14px] font-semibold text-foreground">
          PS5 says “Couldn’t transfer data” (CE-112069-9)?
        </span>
        <p className="text-muted-foreground">
          The PS5 won’t receive a save while the game still has one. It almost always means the <strong className="font-medium text-foreground">GTA VI saved
          data wasn’t deleted</strong> on the PS5, or <strong className="font-medium text-foreground">auto-sync is still on</strong>. Do both steps above, then
          press Send again.
        </p>
        {!compact && (
          <p className="text-muted-foreground">
            Your saves are safe — nothing on the PS5 was changed, and a backup of every save is on this PC. This is different from the CE-112069-9 you see
            during pairing, which is normal.
          </p>
        )}
      </div>
    </div>
  );
}
