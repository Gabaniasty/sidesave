/**
 * When the engine refuses to save the changes, say which picks caused it, by name, and how to fix it, with the removal
 * ready to apply. Codes come from docs/API.md and the engine's own modules (each part's "Refused, with nothing written"
 * list); the job's error carries them with a "save_" prefix. Nothing is written when a save is refused.
 */
import { lines, type Draft } from './draft';

export type Fix = {
  part: string;
  what: string;
  how: string;
  /** The exact picks to remove, by the names shown under Changes. */
  items?: string[];
  remove?: (d: Draft) => Draft;
  /** The remove button's words, when it removes fewer than all of `items`. */
  removeLabel?: string;
};

const dropCompletion = (...ks: string[]) => (d: Draft) => ({
  ...d,
  completion: Object.fromEntries(Object.entries(d.completion).filter(([k]) => !ks.includes(k))),
});

/** The Completion keys whose engine part raises each code that only one kind of part raises. */
const COMPLETION_CODES: Record<string, string[]> = {
  unknown_spot: ['activities'],
  unknown_line: ['activities2', 'fencing', 'robberies'],
  award_condition: ['challenges'],
  unknown_challenge: ['challenges'],
  card_items_unknown: ['collectibles'],
  watch_items_unknown: ['collectibles'],
  unknown_group: ['compendium'],
  unknown_fence: ['fencing'],
  unknown_gym: ['gyms'],
  unknown_hoop: ['hoops'],
  unknown_category: ['challenges', 'collectibles', 'discovery'],
};

const compName = (d: Draft, k: string) => d.completionLabels[k] ?? k;
const s = (n: number) => (n === 1 ? '' : 's');

/** Completion picks present in the draft, from a list of keys. */
const present = (d: Draft, ks: string[]) => ks.filter((k) => k in d.completion);

function completionFix(d: Draft, ks: string[], what: string): Fix | null {
  const have = present(d, ks);
  if (!have.length) return null;
  const names = have.map((k) => compName(d, k));
  return {
    part: 'Completion',
    what,
    how: `Remove ${names.length === 1 ? 'this pick' : `these ${names.length} picks`} and save again. Everything else stays.`,
    items: names,
    remove: dropCompletion(...have),
  };
}

/** The fix for a refusal; when the part it names has no pick in this draft, every pick is listed instead. */
export function fixFor(code: string | undefined, d: Draft): Fix | null {
  const f = fixForPart(code, d);
  if (f && f.items && f.items.length === 0) return fallback((code ?? '').replace(/^save_/, ''), d) ?? { ...f, items: undefined };
  return f;
}

function fixForPart(code: string | undefined, d: Draft): Fix | null {
  const c = (code ?? '').replace(/^save_/, '');
  const garageCars = d.garageAdd.map((a) => a.label);
  switch (c) {
    case 'unverified': {
      return {
        part: 'Completion › Races, ranges and games',
        what: 'Some of its lines (Bret’s target decks and lines the save only counts, never lists) haven’t been checked on a PS5, and the editor didn’t say it was fine to write them.',
        how: 'This version sends that permission by itself, so going back and saving again should work. If it still fails, remove this pick:',
        items: [compName(d, 'activities2')],
        remove: dropCompletion('activities2'),
      };
    }
    case 'counter_only_required':
      return completionFix(d, ['gangs', 'tasks'], 'Gang operations and tasks can only be raised as a counter in this save, and the pick asked for more.');
    case 'vehicles_unverified':
      return completionFix(d, ['compendium'], 'The vehicle part of the compendium hasn’t been checked on a PS5 yet.');
    case 'unproven_format':
      return {
        part: 'Completion › Collectibles',
        what: 'It asked for collectible types that haven’t been confirmed on a PS5, so the engine wrote nothing.',
        how: 'Remove it, or pick the normal Collectibles option (magazines, cards and watches).',
        items: [compName(d, 'collectibles')],
        remove: dropCompletion('collectibles'),
      };
    case 'cheats_layout':
      return { part: 'Completion › Cheats', what: 'This save keeps its cheat records in a way the engine doesn’t recognise.', how: 'Remove the cheats pick.', items: [compName(d, 'cheats')], remove: dropCompletion('cheats') };
    case 'model_not_garageable': {
      const bad = d.garageAdd.filter((a) => a.unseen !== false);
      const names = (bad.length ? bad : d.garageAdd).map((a) => a.label);
      return {
        part: 'Garage › Add vehicles',
        what: `${names.length} car${s(names.length)} you picked ha${names.length === 1 ? 's' : 've'} never been in a game-written garage (police, emergency, military and similar), and the save was sent without the Experimental permission they need.`,
        how: 'This version sends that permission for them, so going back and saving again should work. Or remove just these cars, and the rest stay:',
        items: names,
        remove: (x) => ({ ...x, garageAdd: x.garageAdd.filter((a) => !names.includes(a.label)) }),
      };
    }
    case 'item_limit': {
      const items = lines(d).filter((l) => l.group === 'Wardrobe' || l.group === 'Weapons').map((l) => `${l.label}: ${l.value}`);
      return {
        part: 'Wardrobe and weapons',
        what: 'A character’s inventory would go past the most the game has ever stored (4,422 entries).',
        how: 'Remove some of these. Removing them all is the quickest fix:',
        items,
        remove: (x) => ({ ...x, items: {}, outfits: {}, guns: {}, consumables: {} }),
      };
    }
    case 'slot_in_use':
    case 'outfits_layout': {
      const items = lines(d).filter((l) => l.label.endsWith('· outfits')).map((l) => `${l.label}: ${l.value}`);
      return {
        part: 'Wardrobe › Saved outfits',
        what: c === 'slot_in_use' ? 'An outfit slot already holds one of your own outfits.' : 'This save keeps its outfits in a way the engine doesn’t recognise.',
        how: c === 'slot_in_use' ? 'Remove these outfit picks, or empty that slot first in the trunk view:' : 'Remove these outfit picks:',
        items,
        remove: (x) => ({ ...x, outfits: {} }),
      };
    }
    case 'items_layout':
    case 'inventory_damaged':
    case 'guid_overflow':
    case 'no_base_kit':
    case 'gun_not_owned': {
      const items = lines(d).filter((l) => l.group === 'Wardrobe' || l.group === 'Weapons').map((l) => `${l.label}: ${l.value}`);
      return {
        part: 'Wardrobe and weapons',
        what:
          c === 'gun_not_owned'
            ? 'An attachment or skin was picked for a gun the character doesn’t own.'
            : c === 'no_base_kit'
              ? 'A clothing piece needs a base item the character doesn’t have.'
              : 'This character’s inventory isn’t laid out the way the engine expects, so it won’t add to it.',
        how: 'Remove these picks:',
        items,
        remove: (x) => ({ ...x, items: {}, outfits: {}, guns: {}, consumables: {} }),
      };
    }
    case 'guns_layout':
    case 'consumables_layout':
    case 'ammo_layout': {
      const items = lines(d).filter((l) => l.group === 'Weapons' || l.group === 'Ammo').map((l) => `${l.label}: ${l.value}`);
      return { part: 'Weapons', what: 'This save’s weapons aren’t laid out the way the engine expects.', how: 'Remove these picks:', items, remove: (x) => ({ ...x, guns: {}, consumables: {}, ammo: {} }) };
    }
    case 'vehicle_limit':
    case 'no_free_spot':
    case 'spot_taken':
    case 'bad_spot': {
      const extra = c === 'vehicle_limit' ? 1 : Math.max(1, Math.ceil(d.garageAdd.length / 4));
      const drop = d.garageAdd.slice(-extra).map((a) => a.label);
      return {
        part: 'Garage › Add vehicles',
        what: c === 'vehicle_limit' ? 'That would be more than 40 vehicles, the most the phone lists.' : 'There aren’t enough free garage spots for every car you picked.',
        how: `Remove ${drop.length === 1 ? 'this car' : `these ${drop.length} cars`} (the last you picked), or add a garage under “Get more garage space”:`,
        items: drop,
        remove: (x) => ({ ...x, garageAdd: x.garageAdd.filter((a) => !drop.includes(a.label)) }),
      };
    }
    case 'bad_plate':
    case 'plate_too_long':
    case 'plate_characters':
    case 'plate_right_short':
    case 'read_only':
    case 'stale_item':
      if (Object.keys(d.plates).length)
        return {
          part: 'Garage › Number plates',
          what: c === 'read_only' || c === 'stale_item' ? 'A plate can’t be changed on that car any more (the save changed since it was read).' : 'A number plate isn’t valid: 1 to 3 letters or numbers on each side.',
          how: 'Remove these plate changes:',
          items: Object.values(d.plates).map((p) => `${p.label}: ${p.to}`),
          remove: (x) => ({ ...x, plates: {} }),
        };
      break;
    case 'vehicle_active':
      return {
        part: 'Garage › Your vehicles',
        what: 'One car you picked to remove is a character’s only personal vehicle right now, so the game still needs it.',
        how: 'In the game, switch that character to another car and save, then copy your saves again. For now, remove these picks:',
        items: (d.garageRemove ?? []).map((r) => `Remove car: ${r.label}`),
        remove: (x) => ({ ...x, garageRemove: [] }),
      };
    case 'armour_layout':
      return {
        part: 'Character › Body armour',
        what: 'This save keeps the vest or its armour in a way the editor doesn’t recognise, so it can’t be removed safely.',
        how: 'Remove these picks:',
        items: lines(d).filter((l) => /body armour/.test(l.label)).map((l) => `${l.label}: ${l.value}`),
        remove: (x) => ({ ...x, world: { ...x.world, lucia: { ...x.world.lucia, removeVest: undefined }, jason: { ...x.world.jason, removeVest: undefined } } }),
      };
    case 'unlock_layout':
      return {
        part: 'Weapons',
        what: 'This save’s weapon unlock lists aren’t laid out the way the engine expects, so the variants are left alone.',
        how: 'Remove this pick:',
        items: ['Weapon variants: Make equippable'],
        remove: (x) => ({ ...x, fixVariants: undefined }),
      };
    case 'record_shared':
    case 'remove_unsupported':
      if (d.garageRemove?.length)
        return {
          part: 'Garage › Your vehicles',
          what: 'One car you picked to remove shares its record with another car, or is a kind the editor can’t take out.',
          how: 'Remove these picks:',
          items: d.garageRemove.map((r) => `Remove car: ${r.label}`),
          remove: (x) => ({ ...x, garageRemove: [] }),
        };
      break;
    case 'no_donor':
    case 'unknown_model':
    case 'no_edition_car':
    case 'not_supported_yet':
      if (garageCars.length)
        return {
          part: 'Garage › Add vehicles',
          what: 'One of these cars can’t be written into this save: the engine has no record to copy for it.',
          how: 'Remove the cars below one at a time, starting with the experimental ones, and save after each:',
          items: garageCars,
          remove: (x) => ({ ...x, garageAdd: x.garageAdd.filter((a) => a.unseen === false) }),
          removeLabel: 'Remove the experimental cars and go back',
        };
      break;
    case 'experimental_only':
    case 'unknown_property':
    case 'not_owned':
    case 'garage_layout':
      return {
        part: 'Garage',
        what: c === 'garage_layout' ? 'This save’s garages aren’t laid out the way the engine expects.' : 'One of the garages you picked can only be added with Experimental features on.',
        how: 'Remove these garage picks:',
        items: [...d.garageGive.map((g) => `Get property: ${g.label}`), ...(c === 'garage_layout' ? garageCars.map((n) => `Add car: ${n}`) : [])],
        remove: (x) => ({ ...x, garageGive: [], ...(c === 'garage_layout' ? { garageAdd: [], plates: {} } : {}) }),
      };
    case 'autosave_too_big':
      return { part: 'The Autosave', what: 'The Autosave has a fixed size and these changes don’t fit.', how: 'Go back and pick a manual save (your spare) instead.' };
    case 'levels_layout':
    case 'growth_layout':
    case 'attributes_layout':
    case 'relationship_locked':
    case 'relationship_disabled':
    case 'no_vest':
    case 'fog_version':
    case 'fog_entry':
    case 'fog_repeat':
    case 'bad_time': {
      const group = c.startsWith('fog') ? ['World'] : c === 'bad_time' ? ['World'] : ['Character'];
      const items = lines(d).filter((l) => group.includes(l.group)).map((l) => `${l.label}: ${l.value}`);
      return {
        part: c.startsWith('fog') ? 'World › Map' : c === 'bad_time' ? 'World › Time of day' : 'Character',
        what: c === 'no_vest' ? 'Full armour needs a vest the character doesn’t have.' : 'This part of the save isn’t laid out the way the engine expects.',
        how: 'Remove these picks:',
        items,
        remove: (x) => {
          const w = { ...x.world };
          if (c.startsWith('fog')) delete w.fog;
          else if (c === 'bad_time') delete w.time;
          else if (c === 'no_vest') delete w.armour;
          else return { ...x, world: { time: w.time, fog: w.fog } };
          return { ...x, world: w };
        },
      };
    }
    case 'not_offered':
    case 'not_editable':
    case 'out_of_range':
    case 'bad_value':
    case 'protected_stat':
      if (d.raw && Object.keys(d.raw).length)
        return {
          part: 'Teleport and Advanced',
          what: 'A single save value was refused by the engine’s rules.',
          how: 'Remove these value changes:',
          items: Object.values(d.raw).map((r) => `${r.label}: ${r.newValue}`),
          remove: (x) => ({ ...x, raw: {} }),
        };
      break;
  }
  if (COMPLETION_CODES[c]) {
    const f = completionFix(d, COMPLETION_CODES[c], 'This save doesn’t have every line this pick tries to complete.');
    if (f) return f;
  }
  return fallback(c, d);
}

/** Completion picks that go past what a PS5 has confirmed: counters without records, Bret's decks, experimental
 *  collectible types, the profile awards. */
export function experimentalPicks(d: Draft) {
  const c = d.completion as Record<string, any>;
  return Object.keys(c).filter(
    (k) =>
      k === 'gangs' ||
      k === 'tasks' ||
      k === 'awards' ||
      (k === 'collectibles' && Array.isArray(c[k]?.experimental) && c[k].experimental.length > 0) ||
      (k === 'activities2' && Array.isArray(c[k]?.lines) && c[k].lines.includes('bret')),
  );
}

/**
 * A refusal any part can raise (layout_changed, verify_failed, bad_request ...): name every pick, experimental ones first,
 * since those are the likeliest cause, and offer to remove the experimental ones.
 */
function fallback(c: string, d: Draft): Fix | null {
  const all = lines(d);
  if (!all.length) return null;
  const expNames = new Set(experimentalPicks(d).map((k) => compName(d, k)));
  const isExp = (l: { label: string; group: string }) => /experimental/i.test(l.label) || (l.group === 'Completion' && expNames.has(l.label));
  const exp = all.filter(isExp);
  const why =
    c === 'layout_changed'
      ? 'Part of this save isn’t laid out the way the engine expects, so it refused the whole save.'
      : c === 'verify_failed'
        ? 'The engine wrote the changes, checked them, and something didn’t match, so it threw them away.'
        : c === 'stale_item'
          ? 'Something in the save changed since it was read. Copy your saves again from the PS5.'
          : `The engine refused it (${c || 'no code'}).`;
  return {
    part: 'one of these picks',
    what: why,
    how: `Remove one at a time from the top and save after each.${exp.length ? ' The experimental ones are listed first.' : ''}`,
    items: [...exp, ...all.filter((l) => !isExp(l))].map((l) => `${l.group} › ${l.label}: ${l.value}`),
    remove: exp.length ? (x) => exp.reduce((acc, l) => l.remove(acc), x) : undefined,
    removeLabel: `Remove the ${exp.length} experimental pick${s(exp.length)} and go back`,
  };
}
