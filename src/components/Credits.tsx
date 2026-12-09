import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { APP_NAME, AUTHOR } from './layout';
import { Button } from './ui';

/** Where this app's own source code is published (the GPL asks for it to be offered with every copy). */
export const SOURCE_URL = 'https://github.com/Gabaniasty/sidesave';

const PEOPLE: [string, string, string][] = [
  ['Save Garage', 'NotHGM', 'The save engine: reading and writing GTA VI saves, the PS5 transfer and the GarlicSaves client. GPL-3.0.'],
  ['gta6-save-editor', 'CoreyLyu76', 'What Save Garage started from: the local service, the money editor and the GarlicSaves client. GPL-3.0.'],
  ['GarlicTransfer', 'earthonion', 'The PS5 Data Transfer code and the GarlicSaves sign-in flow. GPL-3.0.'],
  ['GTA-VI-61-CheatCodes-Unlocker', 'EizoVoid', 'The cheat mapping. GPL-3.0.'],
  ['ViceHex', 'spk-c', 'Parts of the other-platform save code. GPL-3.0.'],
  ['gta6-ps5-to-victory', 'Noamb15', 'Xbox save code. MIT.'],
  ['Research saves', 'slaysohard', 'The "mega" and "100%" saves much of the garage and outfit data comes from.'],
];

const LIBS = 'React (MIT), Radix UI (MIT), Tailwind CSS (MIT), Lucide icons (ISC), Motion (MIT), Outfit, Unbounded, Geist and Geist Mono fonts (SIL OFL 1.1), three.js (MIT) and the meshoptimizer decoder (MIT) for the 3D views, Electron (MIT).';

export function Credits({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="credits-title"
      className="m-auto w-[min(720px,calc(100vw-32px))] rounded-2xl border border-line bg-surface p-0 text-ink backdrop:bg-black/50"
    >
      <div className="flex max-h-[85vh] flex-col">
        <header className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id="credits-title" className="text-[17px] font-semibold">
            Credits and licences
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-subtle hover:text-ink">
            <X className="size-4" />
          </button>
        </header>
        <div className="flex flex-col gap-7 overflow-y-auto px-6 py-6 text-[14px] leading-relaxed">
          <section className="flex flex-col gap-1">
            <p className="font-heading text-[20px] font-semibold tracking-[-0.02em]">{APP_NAME}</p>
            <p className="text-muted-foreground">
              Made by <span className="font-medium text-foreground">{AUTHOR}</span>.
            </p>
          </section>
          <section className="flex flex-col gap-2">
            <p className="text-[15px] font-medium">
              Based on Save Garage by NotHGM (
              <a href="https://github.com/NotHGM/save-garage" target="_blank" rel="noreferrer" className="underline underline-offset-2">
                https://github.com/NotHGM/save-garage
              </a>
              )
            </p>
            <p className="text-muted-foreground">
              {APP_NAME} is a modified version of Save Garage with a new interface. It is not the official Save Garage, and
              NotHGM does not make, check or support it. If you like the engine underneath, you can support its author at{' '}
              <a href="https://savegarage.dev/support" target="_blank" rel="noreferrer" className="underline underline-offset-2">
                savegarage.dev/support
              </a>
              .
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-[12px] font-medium tracking-[0.06em] text-muted-foreground uppercase">Made with work by</h3>
            <ul className="flex flex-col">
              {PEOPLE.map(([what, who, note]) => (
                <li key={what} className="grid gap-1 border-t border-line py-3 first:border-t-0 first:pt-0 sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-4">
                  <span>
                    <span className="font-medium">{what}</span> <span className="text-muted-foreground">· {who}</span>
                  </span>
                  <span className="text-muted-foreground">{note}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-[12px] font-medium tracking-[0.06em] text-muted-foreground uppercase">Licence</h3>
            <p className="text-muted-foreground">
              {APP_NAME} is free software under the GNU General Public License version 3, with Save Garage's additional
              terms (section 7). It comes with no warranty. Source code:{' '}
              <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                {SOURCE_URL}
              </a>
              . The licence texts are in the install folder (LICENSE, NOTICE-SaveGarage).
            </p>
            <p className="text-muted-foreground">Also uses: {LIBS}</p>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-[12px] font-medium tracking-[0.06em] text-muted-foreground uppercase">Game pictures</h3>
            <p className="text-muted-foreground">
              The vehicle and weapon pictures show Grand Theft Auto VI and are (c) Rockstar Games / Take-Two Interactive,
              used in a fan-made tool. They are not covered by the GPL. {APP_NAME} is not made, approved or endorsed by
              Rockstar Games, Take-Two Interactive or Sony Interactive Entertainment.
            </p>
          </section>
        </div>
        <footer className="flex justify-end border-t border-line px-6 py-4">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </footer>
      </div>
    </dialog>
  );
}
