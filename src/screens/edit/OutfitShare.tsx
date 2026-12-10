import { AlertTriangle, Check, Copy, Download, FileUp, Plus, Search, Send, Shirt, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Thumb } from '../../components/Thumb';
import { Button } from '../../components/ui';
import { cn } from '../../lib/cn';
import { whoName, type OETarget, type Who } from '../../lib/draft';
import { copyText, download, outfitShare, SHARE_ERR, shareCode, type FitNote, type SharedOutfit } from '../../lib/outfitShare';
import { api } from '../../lib/sg';
import type { Thumbs } from '../../lib/thumbs';

/**
 * Share on an outfit (Save Garage 1.52.0+): Copy code puts an SG1- code on the clipboard to paste in a chat, Download
 * file saves it as a .sgoutfit.json. Only an outfit with clothes and a name can be shared. Nothing about the save goes
 * in it: the name label, the flag and the garments with how each is worn (and the piece names, in the file).
 */
export function ShareOutfit({ who, target, name, pieceName }: { who: Who; target: OETarget | null; name: string; pieceName: (id: string) => string }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const can = !!target && target.kits.length > 0 && !!target.label && target.label !== '00000000';
  const S = outfitShare();
  const copy = async () => {
    if (!S || !target) return;
    try {
      const code = S.encode(who, target.kits, target.label, target.flag || 0);
      setMsg((await copyText(code)) ? { ok: true, text: 'Code copied. Paste it in a chat, or in Import a shared outfit.' } : { ok: false, text: 'Couldn’t copy the code. Use Download file instead.' });
    } catch (e) {
      setMsg({ ok: false, text: SHARE_ERR[shareCode(e)] ?? 'This outfit can’t be shared.' });
    }
  };
  const file = () => {
    if (!S || !target) return;
    try {
      const pieces = Object.fromEntries(target.kits.map(([id]) => [id, pieceName(id).slice(0, 100)]));
      const o: SharedOutfit = { character: who, label: target.label, flag: target.flag || 0, kits: target.kits, name: name.slice(0, 100), pieces };
      download(S.buildFile([o]), S.fileName(`${whoName(who)}-${name}`));
      setMsg({ ok: true, text: 'Outfit file saved to your downloads.' });
    } catch (e) {
      setMsg({ ok: false, text: SHARE_ERR[shareCode(e)] ?? 'This outfit can’t be shared.' });
    }
  };
  return (
    <span className="relative">
      <Button variant="secondary" size="sm" disabled={!can || !S} title={!can ? 'Only an outfit with clothes and a name can be shared.' : undefined} onClick={() => { setOpen((o) => !o); setMsg(null); }} aria-expanded={open}>
        <Send className="size-3.5" /> Share
      </Button>
      {open && can && (
        <span role="group" aria-label={`Share ${name}`} className="absolute top-full right-0 z-20 mt-1 flex w-64 flex-col gap-1 rounded-xl border border-line bg-panel p-1.5 shadow-[var(--lift-2)]">
          <Button variant="ghost" size="sm" className="justify-start" onClick={copy}>
            <Copy className="size-3.5" /> Copy code
          </Button>
          <Button variant="ghost" size="sm" className="justify-start" onClick={file}>
            <Download className="size-3.5" /> Download file
          </Button>
          {msg && <span role="status" className={cn('px-2 pb-1 text-[12.5px] leading-snug', msg.ok ? 'text-ok' : 'text-warn')}>{msg.text}</span>}
        </span>
      )}
    </span>
  );
}

/** A slot an imported outfit may go into: listed, known, not the one being worn. */
export type ShareSlot = { slot: string; n: number; free: boolean; holds: string; flag: number };

/**
 * Import a shared outfit (Save Garage 1.52.0+, upstream ui/app.js oshPanel): paste a code or open an outfit file. It is
 * read by Save Garage's reader here, then by the engine (POST /api/outfit-editor/import: the engine's answer counts),
 * shown with its pieces, and put into the slot the player picks through the Outfit editor's own path, so the editor's
 * check, Undo and allow switches apply as for an outfit built by hand. Its flag and name are fitted to that slot
 * (SGOutfitShare.fit, 1.54.0), and nothing is saved until the edits are sent.
 */
export function ImportOutfit({
  who,
  slots,
  labels,
  labelName,
  pieceName,
  thumbs,
  onPut,
}: {
  who: Who;
  slots: ShareSlot[];
  labels: string[];
  labelName: (h: string) => string;
  pieceName: (id: string) => string;
  thumbs: Thumbs | null;
  onPut: (slot: string, t: OETarget, fits: FitNote[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ code: string; detail?: string } | null>(null);
  const [list, setList] = useState<SharedOutfit[] | null>(null);
  const [pick, setPick] = useState(0);
  const [slot, setSlot] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const reading = useRef(0);
  const S = outfitShare();

  const read = async (kind: 'code' | 'file', body: string) => {
    if (!S) return;
    const n = ++reading.current;
    setErr(null);
    setList(null);
    setDone(null);
    try {
      if (kind === 'code') S.decode(body);
      else S.parseFile(body);
    } catch (e) {
      setErr({ code: shareCode(e), detail: (e as { detail?: string }).detail });
      return;
    }
    setBusy(true);
    let r: { outfits?: SharedOutfit[]; refused?: string; detail?: string };
    try {
      r = await api('/api/outfit-editor/import', kind === 'code' ? { code: body } : { file: body });
    } catch (e) {
      r = { refused: (e as { code?: string })?.code ?? 'request_failed', detail: (e as Error)?.message };
    }
    if (n !== reading.current) return;
    setBusy(false);
    if (r.refused || !r.outfits?.length) {
      setErr({ code: r.refused ?? 'share_bad_file', detail: r.detail });
      return;
    }
    setList(r.outfits);
    const i = Math.max(0, r.outfits.findIndex((o) => o.character === who));
    setPick(i);
    setSlot(slots.find((s) => s.free)?.slot ?? '');
  };

  const o = list?.[pick] ?? null;
  const sl = slots.find((s) => s.slot === slot);
  const fitted = o && S ? S.fit(o, labels, sl?.flag ?? 0) : null;

  if (!open)
    return (
      <Button variant="secondary" size="sm" className="self-start" onClick={() => setOpen(true)} disabled={!S}>
        <Plus className="size-3.5" /> Import a shared outfit
      </Button>
    );
  return (
    <section aria-labelledby="osh-h" className="flex flex-col gap-3 rounded-2xl border border-line bg-subtle/60 p-5">
      <div className="flex items-center justify-between gap-2">
        <h5 id="osh-h" className="text-[15px] font-semibold tracking-[-0.01em]">Import a shared outfit</h5>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)} aria-label="Close">
          <X className="size-3.5" />
        </Button>
      </div>
      <p className="text-[12.5px] leading-relaxed text-muted-foreground">
        Paste a code someone shared (it starts with SG1-), or open an outfit file (.sgoutfit.json). You see the outfit before anything changes.
      </p>
      <textarea
        aria-label="Outfit code"
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="SG1-L-…"
        spellCheck={false}
        autoComplete="off"
        className="w-full rounded-xl border border-line-strong bg-panel px-3 py-2.5 font-mono text-[13px] text-foreground outline-none focus:border-primary/60 focus:ring-4 focus:ring-select-soft"
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => read('code', text)} disabled={busy}>
          <Search className="size-3.5" /> Read the code
        </Button>
        <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-panel px-3.5 text-[13px] font-medium hover:bg-subtle">
          <FileUp className="size-3.5" /> Open outfit file
          <input
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f || !S) return;
              if (f.size > S.MAX_FILE) {
                setErr({ code: 'share_too_big' });
                return;
              }
              void read('file', await f.text());
            }}
          />
        </label>
      </div>

      {busy && <p className="text-[12.5px] text-muted-foreground" role="status">Reading…</p>}
      {err && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-bad/10 px-3 py-2 text-[12.5px] leading-relaxed text-bad">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            {SHARE_ERR[err.code] ?? 'Couldn’t read that outfit.'}
            {err.detail && <span className="ml-1 text-[12px] opacity-70">({err.code} {err.detail})</span>}
          </span>
        </p>
      )}

      {list && list.length > 1 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="text-[12px] text-muted-foreground">Outfits in this file</legend>
          {list.map((x, i) => (
            <label key={i} className="flex items-center gap-2 text-[12.5px]">
              <input type="radio" name="osh-pick" checked={pick === i} onChange={() => setPick(i)} />
              {whoName(x.character)}: {x.name || 'Outfit'} <span className="text-muted-foreground">· {x.kits.length} pieces</span>
            </label>
          ))}
        </fieldset>
      )}

      {o && o.character !== who && (
        <p role="alert" className="rounded-lg bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
          This outfit is {whoName(o.character)}’s, so it can’t go on {whoName(who)}: their clothes don’t fit each other. Switch to {whoName(o.character)} at the top of the Wardrobe to import it.
        </p>
      )}

      {o && o.character === who && fitted && (
        <div className="flex flex-col gap-2.5">
          <h6 className="text-[14px] font-semibold">
            Preview: {o.name || labelName(fitted[0].label)} <span className="font-normal text-muted-foreground">· {o.kits.length} piece{o.kits.length === 1 ? '' : 's'}</span>
          </h6>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {o.kits.map(([id]) => (
              <li key={id} className="flex items-center gap-2 rounded-lg border border-line p-1.5">
                <Thumb src={thumbs?.url(who, id)} alt="" className="size-10 shrink-0 rounded-md" fallback={<Shirt className="size-4 text-white/60" strokeWidth={1.5} />} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[12.5px]">{pieceName(id)}</span>
                  {o.pieces?.[id] && o.pieces[id] !== pieceName(id) && <span className="truncate text-[12px] text-muted-foreground">Shared as “{o.pieces[id]}”</span>}
                </span>
              </li>
            ))}
          </ul>
          {fitted[1].map((n) => (
            <p key={n.what} className="text-[12px] text-muted-foreground">
              {n.what === 'flag'
                ? `The code has flag ${n.from}, a number from the sharer’s own outfit slot, so it goes in with 0.`
                : `Its name in the game (0x${String(n.from).toUpperCase()}) isn’t one this save uses, so it goes in named Outfit.`}
            </p>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[12.5px]">
              Put it in
              <select value={slot} onChange={(e) => setSlot(e.target.value)} className="rounded-md border border-line bg-surface px-1.5 py-1 text-[12.5px] text-foreground">
                <option value="">Choose an outfit slot</option>
                {slots.map((s) => (
                  <option key={s.slot} value={s.slot}>
                    {s.free ? `Slot ${s.n} (empty)` : `Slot ${s.n}: ${s.holds} (replaced)`}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="secondary"
              size="sm"
              disabled={!slot}
              onClick={() => {
                const [x, notes] = fitted;
                onPut(slot, { kits: x.kits.map((k) => [k[0], k[1]] as [string, string]), label: x.label, flag: x.flag, allowUnwritten: false }, notes);
                setDone(slot);
              }}
            >
              <Plus className="size-3.5" /> Put it in this slot
            </Button>
          </div>
          {done ? (
            <p role="status" className="flex items-center gap-1.5 text-[12.5px] text-ok">
              <Check className="size-3.5" /> In slot {slots.find((s) => s.slot === done)?.n}. The editor checks it below; nothing is saved until you send the edits.
            </p>
          ) : (
            <p className="text-[12px] text-muted-foreground">Nothing is saved yet: it goes into the Outfit editor, where the same check as any outfit runs before it can be saved.</p>
          )}
        </div>
      )}
    </section>
  );
}
