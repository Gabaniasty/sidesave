import { Wifi } from 'lucide-react';
import { cn } from '../lib/cn';

/**
 * Proactive guidance for the one networking gotcha at the send step: newer PS5s (Slim/Pro and recent system software)
 * ask for the save over IPv6, and this app answers over IPv6 automatically. If the PC's network adapter has IPv6 turned
 * off, the PS5 connects but the transfer never actually starts. Most setups already have IPv6 on, so this stays a quiet,
 * collapsed note rather than a warning — it's only worth opening if the transfer won't begin. The matching error-time
 * hint (local_ipv6) still appears from the engine if it detects this during the job.
 */
export function Ipv6Help({ className }: { className?: string }) {
  return (
    <details className={cn('group rounded-2xl border border-line bg-tint/[0.03]', className)}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-[14px] font-medium [&::-webkit-details-marker]:hidden">
        <Wifi className="size-[18px] shrink-0 text-muted-foreground" strokeWidth={2} aria-hidden="true" />
        <span className="min-w-0 flex-1">Transfer won’t start, or the PS5 won’t connect?</span>
        <span className="text-[12.5px] font-normal text-muted-foreground transition-transform group-open:rotate-90">›</span>
      </summary>
      <div className="flex flex-col gap-2 px-4 pb-4 pl-[49px] text-[13.5px] leading-relaxed text-muted-foreground">
        <p>
          Newer PS5s (Slim, Pro, recent system software) ask for the save over <strong className="font-medium text-foreground">IPv6</strong>, and this app
          answers over IPv6 automatically. If this PC’s network adapter has IPv6 turned <strong className="font-medium text-foreground">off</strong>, the PS5
          can connect but the transfer never begins.
        </p>
        <p>
          Turn IPv6 on for your adapter in Windows network settings (<span className="text-foreground">Network &amp; internet → your adapter → Edit → Internet
          Protocol Version 6</span>), then start Data Transfer on the PS5 again.
        </p>
        <p className="text-[13px]">Most PCs already have IPv6 on — only check this if the transfer won’t start. Your saves are never at risk either way.</p>
      </div>
    </details>
  );
}
