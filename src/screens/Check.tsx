import { ArrowRight } from 'lucide-react';
import { NetChecklist, useNetCheck } from '../components/HelpCenter';
import { Numbered, Step } from '../components/layout';
import { Button, Panel } from '../components/ui';

export const CHECK_KEY = 'gta6u-netcheck-ok';

/**
 * Setup step 1: the connection check. Tests what decides whether the rest works — GarlicSaves from this PC (with the
 * engine's own fallbacks), IPv6, and Windows Firewall for the PS5's connection back — and fixes the system side with
 * one Windows permission prompt, only when the player presses Fix it.
 */
export function Check({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const net = useNetCheck(true);
  const bad = net.check?.verdict.some((v) => v.status === 'bad');
  const next = () => {
    if (!bad) {
      try {
        localStorage.setItem(CHECK_KEY, new Date().toISOString());
      } catch {
        /* asked again next time */
      }
    }
    onNext();
  };
  return (
    <Step
      title="Check your Wi-Fi and connection"
      lead="Before anything else, we scan what makes a transfer work: this PC reaching GarlicSaves, IPv6, whether your Wi-Fi is Public or Private, and Windows Firewall for your PS5 — and fix what we can in one click."
      onBack={onBack}
      footerNote={net.running ? 'Checking…' : bad ? 'You can carry on, but the red item will likely stop a copy or a send.' : undefined}
      primary={
        <Button disabled={net.running} onClick={next}>
          {bad ? 'Continue anyway' : 'Continue'}
          <ArrowRight className="size-4" />
        </Button>
      }
      aside={
        <Numbered
          items={[
            <>Keep your PS5 and this PC on the same home network (Wi-Fi or cable, same router).</>,
            <>
              Turn off VPNs on this PC while you use the app. Some antivirus “web shields” also get in the way; the app works round the
              usual one by itself.
            </>,
            <>
              If something needs a fix, press <strong className="font-semibold">Fix it</strong>. Windows asks for permission once; nothing
              changes unless you choose Yes.
            </>,
          ]}
        />
      }
    >
      <Panel className="flex flex-col gap-4 p-[clamp(14px,2.2vh,20px)]">
        <NetChecklist net={net} />
      </Panel>
    </Step>
  );
}
