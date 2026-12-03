import { Download, FileLock2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { JobLine } from '../components/job';
import { ErrorNote, Numbered, Step } from '../components/layout';
import { Button, Panel } from '../components/ui';
import { toPatch, type Draft } from '../lib/draft';
import { fixFor } from '../lib/fixes';
import { useEngine } from '../lib/engine';
import { isDemo, slotTitle, type Slot } from '../lib/sg';

/**
 * The last step for a save opened from this computer (OpenFile): the picks are saved into the file here, then it's
 * downloaded. An encrypted PS5 save is locked again first (experimental), as a file of the same name and size to copy
 * over the original on the PS5.
 */
export function SaveFile({
  slot,
  draft,
  onBack,
  onFix,
  onClosed,
}: {
  slot: Slot;
  draft: Draft;
  onBack: () => void;
  onFix: (fn: (d: Draft) => Draft) => void;
  onClosed: () => void;
}) {
  const { state, act } = useEngine();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const enc = state?.encrypted ?? null;
  const sel = state?.selectionId ?? '';

  useEffect(() => {
    if (started.current || !state) return;
    started.current = true;
    void act('/api/patch', toPatch(draft, slot, state.selectionId)).then(setError);
  }, [state, act, draft, slot]);

  const job = state?.job;
  const patchJob = job?.kind === 'patch' ? job : null;
  const exportJob = job?.kind === 'enc-export' ? job : null;
  // Saved once the patch job has finished; it stays saved while the export (a later job) runs and after.
  const [savedOnce, setSavedOnce] = useState(false);
  useEffect(() => {
    if (patchJob?.status === 'done') setSavedOnce(true);
  }, [patchJob?.status]);
  const saved = savedOnce || patchJob?.status === 'done' || !!exportJob;
  const exported = !!enc?.export?.upToDate;
  const name = slot.file === 'sdimg_sce_sdmemory' ? 'memory.dat' : slot.file.replace(/^sdimg_SAVEDATA/, '');
  const href = enc ? `/api/local-enc/download?selectionId=${encodeURIComponent(sel)}` : `/api/local-file?selectionId=${encodeURIComponent(sel)}`;

  const close = async () => {
    const e = await act('/api/local-close', { selectionId: sel });
    if (e) setError(e);
    else onClosed();
  };

  const download = (
    <a
      href={isDemo() ? undefined : href}
      download={enc ? enc.name : name}
      aria-disabled={!saved || (!!enc && !exported)}
      className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-[14px] font-medium text-primary-foreground hover:opacity-90 aria-disabled:pointer-events-none aria-disabled:opacity-40"
    >
      <Download className="size-4" />
      Download {enc ? enc.name : name}
    </a>
  );

  return (
    <Step
      title="Save your edited file"
      eyebrow="On this computer"
      lead={
        enc
          ? 'Your picks go into the save, then it is locked again for your PS5 account, as a file with the same name and size as the one you opened.'
          : 'Your picks go into the save here. Then download it and put it back the way it came.'
      }
      onBack={job?.status === 'running' ? undefined : onBack}
      footerNote={!saved ? 'Saving your changes…' : enc && !exported ? 'Saved. Now make the PS5 copy.' : 'Ready to download.'}
      primary={
        <Button variant="secondary" disabled={job?.status === 'running'} onClick={() => void close()}>
          <X className="size-4" />
          Close this file
        </Button>
      }
      aside={
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-col gap-4 p-5">
            {exportJob && exportJob.status !== 'done' ? (
              <JobLine job={exportJob} stages={['enc_preparing', 'encrypting', 'enc_checking', 'enc_exported']} />
            ) : patchJob && !saved ? (
              <JobLine job={patchJob} stages={['patching', 'local_saved']} />
            ) : saved ? (
              <span className="text-[14px] leading-relaxed">
                <strong className="font-medium text-ok">{slotTitle(slot)} is saved with your changes.</strong>{' '}
                {enc && !exported ? 'Make the PS5 copy, then download it.' : 'Download it below.'}
              </span>
            ) : (
              <span className="text-[14px] text-muted-foreground">Getting ready…</span>
            )}
            {error && <ErrorNote>{error}</ErrorNote>}
            {saved && enc && !exported && (
              <Button className="self-start" disabled={exportJob?.status === 'running'} onClick={() => void act('/api/local-enc/export', { selectionId: sel, account: null }).then(setError)}>
                <FileLock2 className="size-4" />
                Make the PS5 copy
              </Button>
            )}
            {saved && (!enc || exported) && download}
          </Panel>
          {patchJob?.status === 'error' &&
            (() => {
              const fix = fixFor(patchJob.error?.code, draft);
              return fix ? (
                <Panel className="flex flex-col gap-3 border-warn/40 p-5">
                  <span className="text-[12px] font-medium tracking-[0.1em] text-warn uppercase">How to fix it</span>
                  <span className="text-[15px] font-medium">The problem is in {fix.part}</span>
                  <span className="text-[14px] leading-relaxed text-muted-foreground">{fix.what}</span>
                  <span className="text-[14px] leading-relaxed">{fix.how}</span>
                  <span className="flex flex-wrap gap-2 pt-1">
                    {fix.remove && <Button onClick={() => onFix(fix.remove!)}>{fix.removeLabel ?? 'Remove it and go back'}</Button>}
                    <Button variant="secondary" onClick={onBack}>
                      Back to my changes
                    </Button>
                  </span>
                </Panel>
              ) : null;
            })()}
        </div>
      }
    >
      <Numbered
        items={
          enc
            ? [
                <>Wait while your changes are saved, then press <strong className="font-medium">Make the PS5 copy</strong>.</>,
                <>Download <strong className="font-medium">{enc.name}</strong>.</>,
                <>Close GTA VI on the PS5, then copy the file over the original, in the same folder you copied it from, keeping its name.</>,
                <>Start GTA VI and load the save. Keep your original copy until you've checked it.</>,
              ]
            : [
                <>Wait while your changes are saved.</>,
                <>Download <strong className="font-medium">{name}</strong>.</>,
                <>Put it back the way you got it: with the tool you decrypted it with, encrypt it again and send it to your PS5.</>,
                <>Keep your original file until you've loaded the edited save in the game.</>,
              ]
        }
      />
    </Step>
  );
}
