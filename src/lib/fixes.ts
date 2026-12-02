/**
 * When the engine refuses to save the changes, say which pick caused it and how to fix it, with the removal ready
 * to apply. Codes come from docs/API.md (each part's "Refused, with nothing written" list); the job's error carries
 * them with a "save_" prefix.
 */
import type { Draft } from './draft';

export type Fix = { part: string; what: string; how: string; remove?: (d: Draft) => Draft };

const dropCompletion = (k: string) => (d: Draft) => {
  const { [k]: _, ...completion } = d.completion;
  return { ...d, completion };
};

export function fixFor(code: string | undefined, d: Draft): Fix | null {
  const c = (code ?? '').replace(/^save_/, '');
  switch (c) {
    case 'unproven_format':
      return {
        part: 'Completion › Collectibles',
        what: 'It asked for collectible types that haven’t been confirmed on a PS5, so the engine wrote nothing.',
        how: 'Remove it, or pick the normal Collectibles option (magazines, cards and watches).',
        remove: dropCompletion('collectibles'),
      };
    case 'cheats_layout':
      return { part: 'Completion › Cheats', what: 'This save keeps its cheat records in a way the engine doesn’t recognise.', how: 'Remove the cheats pick.', remove: dropCompletion('cheats') };
    case 'item_limit':
      return {
        part: 'Wardrobe and weapons',
        what: 'A character’s inventory would go past the most the game has ever stored (4,422 entries).',
        how: 'Remove some clothes or guns. Removing all wardrobe picks is the quickest fix.',
        remove: (x) => ({ ...x, items: {}, outfits: {} }),
      };
    case 'slot_in_use':
    case 'outfits_layout':
      return {
        part: 'Wardrobe › Saved outfits',
        what: c === 'slot_in_use' ? 'An outfit slot already holds one of your own outfits.' : 'This save keeps its outfits in a way the engine doesn’t recognise.',
        how: 'Remove the saved-outfit picks.',
        remove: (x) => ({ ...x, outfits: {} }),
      };
    case 'items_layout':
    case 'inventory_damaged':
    case 'guid_overflow':
      return {
        part: 'Wardrobe and weapons',
        what: 'This character’s inventory isn’t laid out the way the engine expects, so it won’t add to it.',
        how: 'Remove the clothes, outfits and guns picks.',
        remove: (x) => ({ ...x, items: {}, outfits: {}, guns: {}, consumables: {} }),
      };
    case 'guns_layout':
    case 'consumables_layout':
    case 'ammo_layout':
      return { part: 'Weapons', what: 'This save’s weapons aren’t laid out the way the engine expects.', how: 'Remove the weapons picks.', remove: (x) => ({ ...x, guns: {}, consumables: {}, ammo: {} }) };
    case 'vehicle_limit':
    case 'no_free_spot':
    case 'spot_taken':
    case 'bad_spot':
      return {
        part: 'Garage',
        what: c === 'vehicle_limit' ? 'That would be more than 40 vehicles, the most the phone lists.' : 'There aren’t enough free garage spots for every car you picked.',
        how: 'Remove some cars, or add a garage under “Get more garage space”.',
        remove: (x) => ({ ...x, garageAdd: x.garageAdd.slice(0, Math.max(0, x.garageAdd.length - 3)) }),
      };
    case 'no_donor':
    case 'unknown_model':
    case 'not_supported_yet':
    case 'experimental_only':
    case 'garage_layout':
    case 'bad_plate':
    case 'plate_too_long':
    case 'plate_characters':
    case 'read_only':
    case 'stale_item':
      return {
        part: 'Garage',
        what: c.startsWith('plate') || c === 'bad_plate' ? 'A number plate isn’t valid (3 letters or numbers each side).' : 'One of the garage picks can’t be written into this save.',
        how: 'Remove the garage picks (cars, garages and plates) and try again.',
        remove: (x) => ({ ...x, garageAdd: [], garageGive: [], plates: {} }),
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
      return { part: 'Character and world', what: 'One of the character or world picks can’t be written into this save.', how: 'Remove the Character tab picks.', remove: (x) => ({ ...x, world: {} }) };
    case 'not_offered':
    case 'not_editable':
    case 'out_of_range':
    case 'bad_value':
      return d.raw && Object.keys(d.raw).length
        ? { part: 'Teleport and Advanced', what: 'A single save value was refused by the engine’s rules.', how: 'Remove the Teleport and Advanced picks.', remove: (x) => ({ ...x, raw: {} }) }
        : null;
    default:
      return null;
  }
}
