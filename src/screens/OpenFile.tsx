import { FileLock2, FileUp, FolderOpen, HardDrive } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { JobLine } from '../components/job';
import { ErrorNote, Step } from '../components/layout';
import { Button, Panel, Spinner, Tag } from '../components/ui';
import { cn } from '../lib/cn';
import { api, apiUpload, errorText, SgError } from '../lib/sg';
import { useEngine } from '../lib/engine';

type EncSave = { name: string; inner: string; size: number; autosave: boolean };
type Inspected = { id: string; fileName: string; saves: EncSave[] };
type Library = { files: { id: string; name: string; modified?: number | string | null; savedAt?: string | null }[] };

/** The engine's name for a decrypted story save: SARC0000 to SARC0014 for the manual saves, memory.dat for the Autosave. */
function innerName(file: string) {
  const sarc = file.match(/SARC(\d{4})/i);
  if (sarc) return `SARC${sarc[1]}`;
  if (/memory/i.test(file)) return 'memory.dat';
  return null;
}
const isEncrypted = (file: string) => /^sdimg_/i.test(file) || /\.zip$/i.test(file);
const saveName = (inner: string) => (inner === 'memory.dat' ? 'Autosave' : `Save ${Number(inner.replace(/\D/g, ''))}`);

/**
 * Open a GTA VI story save from this computer, without the PS5: a decrypted file (SARC0001, memory.dat), as other save
 * tools give them, or an encrypted save copied off a PS5 (sdimg_…, its folder or a zip; experimental). The engine opens
 * it on its own (localEdit); the edits are saved into it here and it's downloaded at the end.
 */
export function OpenFile({ onBack, onOpened }: { onBack: () => void; onOpened: () => void }) {
  const { state, refresh, act } = useEngine();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [inspected, setInspected] = useState<Inspected | null>(null);
  const [opening, setOpening] = useState(false);
  const [library, setLibrary] = useState<Library['files']>([]);

  useEffect(() => {
    void api<Library>('/api/local-library')
      .then((r) => setLibrary(r.files ?? []))
      .catch(() => setLibrary([]));
  }, []);

  // Done once the engine has the file open (and the unlock job, for an encrypted one, has finished).
  const job = state?.job;
  const encJob = job?.kind === 'enc-open' ? job : null;
  useEffect(() => {
    if (state?.localEdit && state.slots.length && job?.status !== 'running') onOpened();
  }, [state?.localEdit, state?.slots.length, job?.status, onOpened]);
  useEffect(() => {
    if (opening && encJob?.status === 'error') {
      setOpening(false);
      setError(errorText(encJob.error?.code, encJob.error?.detail));
    }
  }, [opening, encJob]);

  const fail = (e: unknown) => setError(e instanceof SgError ? errorText(e.code, e.detail) : 'Something went wrong. Try again.');

  async function pick(file: File) {
    setError(null);
    setInspected(null);
    if (state?.localEdit) return setError('A file is already open. Close it first (in the last step), then open this one.');
    setBusy(true);
    try {
      if (isEncrypted(file.name)) {
        if (state && !state.encryptedCrypto) {
          setError('Encrypted saves are unlocked with your GarlicSaves sign-in. Sign in first (Setup › Sign in), then open it again.');
          return;
        }
        const r = await apiUpload<Inspected>('/api/local-enc/inspect?name=' + encodeURIComponent(file.name), file, file.name);
        if (!r.saves?.length) return setError(errorText('enc_none'));
        if (r.saves.length === 1) await openEncrypted(r.id, r.saves[0]);
        else setInspected(r);
      } else {
        const inner = innerName(file.name);
        if (!inner) return setError(errorText('invalid_recovery_file'));
        await apiUpload('/api/local-open?name=' + inner, file, inner);
        await refresh();
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function openEncrypted(id: string, save: EncSave) {
    setError(null);
    setOpening(true);
    const e = await act('/api/local-enc/open', { id, name: save.name });
    if (e) {
      setOpening(false);
      setError(e);
    }
  }

  async function reopen(id: string) {
    setError(null);
    const e = await act('/api/local-reopen', { id });
    if (e) setError(e);
  }

  return (
    <Step
      title="Open a save file"
      lead="Edit a GTA VI story save that's on this computer, without connecting your PS5. When you're done you download the edited file."
      onBack={onBack}
      aside={
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-col gap-4 p-5">
            <span className="text-[15px] font-medium">Which files work</span>
            <Kind
              icon={HardDrive}
              title="A decrypted save"
              body="SARC0000 to SARC0014 (your manual saves) or memory.dat (the Autosave), from another save tool's decrypted folder or zip. Pick the file itself."
            />
            <Kind
              icon={FileLock2}
              title="An encrypted save from a PS5"
              tag="Experimental"
              body="sdimg_SAVEDATASARC0001 and so on (or sdimg_sce_sdmemory), copied off a PS5 over FTP with its sce_sys, or a zip of the folder. It's unlocked with your GarlicSaves sign-in, and you get back a file of the same name to copy over the original with the game closed. Not tested on a PS5 yet."
            />
          </Panel>
          {library.length > 0 && (
            <Panel className="flex flex-col">
              <div className="border-b border-line px-5 py-4 text-[14px] font-medium">Files you edited here before</div>
              <ul className="flex flex-col py-2">
                {library.slice(0, 8).map((f) => (
                  <li key={f.id} className="flex h-12 items-center justify-between gap-3 px-5 text-[14px]">
                    <span className="truncate">{saveName(f.name)}</span>
                    <Button variant="ghost" size="sm" onClick={() => void reopen(f.id)}>
                      Open again
                    </Button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <input
          ref={input}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void pick(f);
          }}
        />
        <button
          type="button"
          disabled={busy || opening}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void pick(f);
          }}
          className={cn(
            'glass flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed px-6 text-center transition-colors',
            drag ? 'border-primary bg-select-soft' : 'border-line hover:border-line-strong',
          )}
        >
          {busy ? <Spinner className="size-6" /> : <FileUp className="size-8 text-primary" strokeWidth={1.5} />}
          <span className="text-[17px] font-medium">{busy ? 'Reading the file…' : 'Drop a save here, or choose one'}</span>
          <span className="max-w-[44ch] text-[13.5px] text-muted-foreground">SARC0001, memory.dat, or an encrypted sdimg_ save. Your file isn't changed: the app works on its own copy.</span>
          {!busy && (
            <span className="mt-1 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-[14px] font-medium text-primary-foreground">
              <FolderOpen className="size-4" />
              Choose a file
            </span>
          )}
        </button>

        {inspected && !opening && (
          <Panel className="flex flex-col">
            <div className="border-b border-line px-5 py-4 text-[14px] font-medium">That holds {inspected.saves.length} saves. Which one?</div>
            <ul className="flex flex-col py-2">
              {inspected.saves.map((s) => (
                <li key={s.name} className="flex h-12 items-center justify-between gap-3 px-5 text-[14px]">
                  <span className="flex items-center gap-2">
                    {saveName(s.inner)}
                    <span className="text-[12.5px] text-muted-foreground">{s.name}</span>
                  </span>
                  <Button size="sm" onClick={() => void openEncrypted(inspected.id, s)}>
                    Open
                  </Button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {opening && encJob && (
          <Panel className="p-5">
            <JobLine job={encJob} stages={['enc_decrypting', 'enc_checking', 'enc_opened']} />
          </Panel>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
    </Step>
  );
}

function Kind({ icon: Icon, title, body, tag }: { icon: typeof HardDrive; title: string; body: string; tag?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-tint/[0.06]">
        <Icon className="size-[18px] text-foreground/70" strokeWidth={1.75} />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex items-center gap-2 text-[14.5px] font-medium">
          {title}
          {tag && <Tag tone="warn">{tag}</Tag>}
        </span>
        <span className="text-[13.5px] leading-relaxed text-muted-foreground">{body}</span>
      </div>
    </div>
  );
}
