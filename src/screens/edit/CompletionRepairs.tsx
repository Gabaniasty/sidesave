import { Shell, Watch } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Draft } from '../../lib/draft';
import { ExperimentalTag, Group, List, Why } from './common';
import { PickListRow } from './CompletionStory';

type Team = { team: string; name: string; status: 'ready' | 'open' | 'counted' | 'stuck'; player: string | null; cards: string[]; keys: string[]; pockets: { lucia?: boolean; jason?: boolean } };
type HwLoc = {
  owner: string;
  label: string;
  item: string;
  basis: 'known' | 'bulk';
  canRepair: boolean;
  why: 'no_garment' | 'worn' | 'not_owned' | null;
  garments: { who: 'jason' | 'lucia'; name: string; id: string; label: string | null }[];
};
/** What GET /api/completion says about the repairs (collectibles2 REPAIRS, hideoutwatches.py). */
export type RepairData = {
  collectibles?: {
    categories?: { key: string; setsBack?: { teams: Team[] } | null; setsCompleted?: number }[];
    repairs?: {
      cardsBack?: { ready: string[] } | null;
      wymanShells?: { swept: string[] } | null;
      hideoutWatches?: { stuck: { owner: string; name: string; watch: string }[] } | null;
    };
  } | null;
  hideoutWatches?: { locations: HwLoc[]; problem?: string | null } | null;
};
type R = NonNullable<Draft['collRepair']>['repair'][number];
type HwPick = { locations?: string[]; watches?: Record<string, string[]> };

const HW_WHY: Record<string, string> = {
  no_garment: 'A Novak watch is left here, and the game has no Novak watch to wear, so there is nothing to remove for it. Pick the watch up in the game.',
  worn: 'The watch to remove is being worn. Take it off at a wardrobe in the game, save there, then copy the save again.',
  not_owned: 'The watch this hideout gives isn’t in the wardrobe, so there is nothing to remove. Pick it up in the game.',
};
const who = (w: string) => (w === 'jason' ? 'Jason' : 'Lucia');

/**
 * Repairs for a save an older bulk edit marked collectibles found in (Save Garage 1.55.0 and 1.56.0, all experimental and
 * not tested on a PS5): one player's cards per set back on the map so a real pickup completes the set (CARDS BACK, #121),
 * the gang hideouts' watch keys back to not found (HIDEOUT WATCHES, #116/#138), Wyman's shells back to not found (#166),
 * and the hideouts' luxury watches out of the wardrobe so the pickup gives them again (hideoutwatches.py, #116).
 */
export function CompletionRepairs({ data, draft, setDraft, safe }: { data: RepairData; draft: Draft; setDraft: (f: (d: Draft) => Draft) => void; safe: boolean }) {
  const co = data.collectibles;
  const cards = co?.categories?.find((c) => c.key === 'cards');
  const teams = cards?.setsBack?.teams ?? [];
  const ready = teams.filter((t) => t.status === 'ready');
  const open = teams.filter((t) => t.status === 'open');
  const counted = teams.filter((t) => t.status === 'counted');
  const swept = co?.repairs?.wymanShells?.swept ?? [];
  const stuck = co?.repairs?.hideoutWatches?.stuck ?? [];
  const hw = data.hideoutWatches && !data.hideoutWatches.problem ? data.hideoutWatches.locations : [];
  if (!ready.length && !swept.length && !stuck.length && !hw.length) return null;

  const rep = draft.collRepair?.repair ?? [];
  const sets = new Set(draft.collRepair?.card_sets ?? []);
  // the Collectibles pick marks every card found: putting cards back in the same edit is refused (bad_request)
  const cardsPicked = !!(draft.completion.collectibles as { categories?: string[] } | undefined)?.categories?.includes('cards');
  const setRep = (f: (r: R[], s: string[]) => [R[], string[]]) =>
    setDraft((d) => {
      const [r, s] = f(d.collRepair?.repair ?? [], d.collRepair?.card_sets ?? []);
      return { ...d, collRepair: r.length ? { repair: r, card_sets: s } : undefined };
    });
  const toggle = (r: R) => setRep((x, s) => [x.includes(r) ? x.filter((y) => y !== r) : [...x, r], s]);
  const tickSet = (team: string) =>
    setRep((x, s) => {
      const next = s.includes(team) ? s.filter((t) => t !== team) : [...s, team];
      const r = x.filter((y) => y !== 'cards_back');
      return [next.length ? [...r, 'cards_back'] : r, next];
    });

  const hwP = (draft.completion.hideoutWatches ?? {}) as HwPick;
  const setHw = (f: (p: HwPick) => HwPick) =>
    setDraft((d) => {
      const p = f((d.completion.hideoutWatches ?? {}) as HwPick);
      const watches = Object.fromEntries(Object.entries(p.watches ?? {}).filter(([, v]) => v.length));
      const next: HwPick = { ...(p.locations?.length ? { locations: p.locations } : {}), ...(Object.keys(watches).length ? { watches } : {}) };
      const completion = { ...d.completion };
      if (Object.keys(next).length) completion.hideoutWatches = next;
      else delete completion.hideoutWatches;
      return { ...d, completion, completionLabels: { ...d.completionLabels, hideoutWatches: 'Gang hideout watches, out of the wardrobe (experimental)' } };
    });
  const exp = <ExperimentalTag />;
  const off = safe ? 'Turn on Experimental at the top to use this repair.' : undefined;

  return (
    <Group
      title="Repairs for bulk-edited saves"
      note="An older bulk edit that marked collectibles found can stop the game counting them when you really pick them up. These put things back so a real pickup counts. Experimental: none is tested on a PS5 yet. Keep a copy of your save."
    >
      <List>
        {ready.length > 0 && (
          <Block title="Put one card per set back on the map" tag={exp}>
            <p className="max-w-[72ch] text-[13.5px] leading-relaxed text-muted-foreground">
              If an older edit marked every card found, each card you pick up completes a set that was complete already, and Don’t Touch My Deck stays at 0 of 3. For each
              set you tick, one player’s card is marked never found and taken out of the pocket if it’s there, so the card should be back on the map and the set incomplete
              again. Then pick that card up in the game. The trophy needs three sets. In Am Hero, Eduni, JOH, N1N and Ratface every player comes in three or more colours,
              so all of that player’s cards go back: pick up each of them.
            </p>
            {typeof cards?.setsCompleted === 'number' && (
              <p className="text-[13.5px] text-muted-foreground">
                The game counts {cards.setsCompleted} card {cards.setsCompleted === 1 ? 'set' : 'sets'} as completed in this save.
              </p>
            )}
            {cardsPicked ? (
              <Why tone="warn">Collectibles above marks every card found, the opposite of this. Switch Collectibles off to put cards back.</Why>
            ) : off ? (
              <Why tone="warn">{off}</Why>
            ) : (
              <>
                <div className="flex flex-wrap gap-4">
                  <button type="button" className="text-[13.5px] font-medium text-select hover:underline" onClick={() => setRep((x) => [[...x.filter((y) => y !== 'cards_back'), 'cards_back'], ready.map((t) => t.team)])}>
                    Tick all {ready.length}
                  </button>
                  {sets.size > 0 && (
                    <button type="button" className="text-[13.5px] text-muted-foreground hover:underline" onClick={() => setRep((x) => [x.filter((y) => y !== 'cards_back'), []])}>
                      Untick all
                    </button>
                  )}
                </div>
                <ul className="flex flex-col gap-2.5">
                  {ready.map((t) => {
                    const pk = [t.pockets.lucia && 'Lucia', t.pockets.jason && 'Jason'].filter(Boolean).join(' and ');
                    return (
                      <li key={t.team}>
                        <label className="flex cursor-pointer items-start gap-3 text-[14px] leading-relaxed">
                          <input type="checkbox" checked={sets.has(t.team)} onChange={() => tickSet(t.team)} className="mt-1 size-4 accent-[var(--color-primary)]" />
                          <span>
                            <span className="font-medium">{t.name}</span>: {t.cards.join(', ')}
                            {pk && <span className="text-muted-foreground"> · comes out of {pk}’s pocket</span>}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            {open.length > 0 && (
              <details className="text-[13px] text-muted-foreground">
                <summary className="cursor-pointer">Sets already incomplete ({open.length})</summary>
                <p className="mt-1">Nothing to put back: each of these still has cards to find in the game. {open.map((t) => `${t.name}: ${t.cards.join(', ')}`).join('; ')}.</p>
              </details>
            )}
            {counted.length > 0 && (
              <details className="text-[13px] text-muted-foreground">
                <summary className="cursor-pointer">Sets completed in play ({counted.length})</summary>
                <p className="mt-1">Every player of these sets has a card you picked up yourself, so the game counted them already: {counted.map((t) => t.name).join(', ')}.</p>
              </details>
            )}
          </Block>
        )}
        {stuck.length > 0 && (
          <PickListRow
            icon={Watch}
            title="Gang hideout watches marked found by a bulk edit"
            tag={exp}
            note={`These hideouts’ luxury watches are marked found with a bulk edit’s timestamp, but you haven’t picked them up there: ${stuck.map((x) => x.name).join(', ')}. A watch already marked found doesn’t register when you pick it up, so the hideout never counts as cleared. This marks them not found again and lowers the collectibles count and Discovered styles by as many. Then pick each watch up in the game.`}
            on={rep.includes('hideout_watches')}
            disabled={safe}
            why={off}
            onToggle={() => toggle('hideout_watches')}
          />
        )}
        {swept.length > 0 && (
          <PickListRow
            icon={Shell}
            title="Undo a sweep of Wyman’s shells"
            tag={exp}
            note={`Wyman’s Classic Car Collection counts the car shells you find. A bulk edit that marked them all found makes Wyman call a car complete after one real scan, and its wrecks go. ${swept.length === 1 ? '1 of the 15 shells is' : `${swept.length} of the 15 shells are`} marked found with a bulk edit’s timestamp: this puts them back to not found. Shells you scanned yourself stay. If Wyman’s texts have moved on to the next car, he may not count them again.`}
            on={rep.includes('wyman_shells')}
            disabled={safe}
            why={off}
            onToggle={() => toggle('wyman_shells')}
          />
        )}
        {hw.length > 0 && (
          <Block title="Gang hideout watches already in the wardrobe" tag={exp}>
            <p className="max-w-[72ch] text-[13.5px] leading-relaxed text-muted-foreground">
              For a hideout that keeps saying its key items aren’t all collected when only a luxury watch is left. The pickup seems not to count when the character already
              owns that watch, usually from Add everything in an older Wardrobe. This takes the watch out of the wardrobe, so picking it up in the hideout can give it again.
            </p>
            {hw.map((x) => {
              const on = !!hwP.locations?.includes(x.owner);
              const mine = new Set(hwP.watches?.[x.owner] ?? []);
              return (
                <div key={x.owner} className="flex flex-col gap-2 rounded-xl border border-line bg-subtle/60 px-4 py-3">
                  <span className="text-[14.5px] font-medium">
                    {x.label} <span className="font-normal text-muted-foreground">· the {x.item} here isn’t picked up</span>
                  </span>
                  {!x.canRepair ? (
                    <p className="text-[13px] text-muted-foreground">{HW_WHY[x.why ?? ''] ?? HW_WHY.not_owned}</p>
                  ) : safe ? (
                    <Why tone="warn">{off}</Why>
                  ) : x.basis === 'bulk' ? (
                    <>
                      <p className="text-[13px] text-muted-foreground">
                        Which watch this hideout gives isn’t known yet. These {x.garments.length} {x.item.replace(/ Watch$/, '')} watches came from a bulk add and one of them is
                        probably it. Tick the ones to remove: none is removed unless you tick it.
                      </p>
                      {x.garments.map((g) => (
                        <label key={g.id} className="flex cursor-pointer items-center gap-3 text-[14px]">
                          <input
                            type="checkbox"
                            checked={mine.has(g.id)}
                            onChange={() =>
                              setHw((p) => {
                                const cur = new Set(p.watches?.[x.owner] ?? []);
                                if (cur.has(g.id)) cur.delete(g.id);
                                else cur.add(g.id);
                                return { ...p, watches: { ...p.watches, [x.owner]: [...cur] } };
                              })
                            }
                            className="size-4 accent-[var(--color-primary)]"
                          />
                          {who(g.who)}: {g.label ?? g.name}
                        </label>
                      ))}
                    </>
                  ) : (
                    <label className="flex cursor-pointer items-center gap-3 text-[14px]">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => setHw((p) => ({ ...p, locations: on ? (p.locations ?? []).filter((o) => o !== x.owner) : [...(p.locations ?? []), x.owner] }))}
                        className="size-4 accent-[var(--color-primary)]"
                      />
                      Take out {x.garments.map((g) => `${who(g.who)}’s ${g.label ?? g.name}`).join(', ')}
                    </label>
                  )}
                  {(on || mine.size > 0) && <p className="text-[13px] text-select">Then go back to this hideout in the game and pick the watch up again.</p>}
                </div>
              );
            })}
          </Block>
        )}
      </List>
    </Group>
  );
}

/** A row of the repairs List that holds more than a switch: a title, then its own content. */
function Block({ title, tag, children }: { title: ReactNode; tag?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b border-line px-5 py-4 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[15px] font-medium tracking-[-0.005em]">{title}</span>
        {tag}
      </div>
      {children}
    </div>
  );
}
