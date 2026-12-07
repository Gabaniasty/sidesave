/**
 * Ready-made saves: real GTA VI story saves, played on a PS5 and decrypted once, that replace one of the player's own
 * saves in one go. They go through the engine's own way of putting a file into a save (POST /api/recover-slot, docs
 * "Saves on this computer"): GarlicSaves locks the file to the player's account, the save it replaces is kept on this
 * PC (Put the original back undoes it), and Send to PS5 takes it over as usual.
 *
 * Every number below was read from the file itself by the engine (its Completion, Garage and Money readers), and each
 * file passed the engine's recovery checks against real PS5 manual saves. Nothing here is estimated.
 */
export type PresetFact = { label: string; value: string };

export type SavePreset = {
  id: string;
  /** Served from the app's own files (public/presets). */
  url: string;
  /** The save's own name inside its image (what /api/recover-slot calls the source). Any manual save will do. */
  source: string;
  bytes: number;
  title: string;
  tagline: string;
  art: string;
  /** The game's 100% checklist, as the engine reads it. */
  completion: number;
  story: number;
  facts: PresetFact[];
  /** What's already finished, in the game's own words. */
  done: string[];
  /** Known issues only (from the engine's own notes), each with what to do about it. */
  cautions: string[];
};

const BIG_BANK =
  'The bank holds $999 million. Very large balances have made the game lag when it pays for something (seen with $273 million). If buying lags in the game, lower it under Money before you send.';

export const SAVE_PRESETS: SavePreset[] = [
  {
    id: 'story-complete',
    url: 'presets/story-complete.sav',
    source: 'SARC0000',
    bytes: 1_988_400,
    title: 'Story complete',
    tagline: 'The whole story done, with every collectible set, every style and a full garage.',
    art: 'art/official/cover-art-1920.webp',
    completion: 72.3,
    story: 100,
    facts: [
      { label: 'Bank', value: '$999M' },
      { label: 'Savings', value: '$2M' },
      { label: 'Cars kept', value: '30' },
      { label: 'Cheats unlocked', value: '30 of 62' },
    ],
    done: [
      'Story 100%',
      'All 15 card sets',
      'All 30 magazines, books and comics',
      'All 33 underwater discoveries',
      'All 100 WAiNK locations',
      'All 70 styles discovered',
      '158 of 200 base vehicles',
      'Every standard-issue weapon',
    ],
    cautions: [BIG_BANK],
  },
  {
    id: 'story-halfway',
    url: 'presets/story-halfway.sav',
    source: 'SARC0001',
    bytes: 1_637_811,
    title: 'Halfway through',
    tagline: 'A bit over half the story played, so the big missions are still ahead of you, with money to spend.',
    art: 'art/official/jl-motel-1920.webp',
    completion: 32.8,
    story: 54,
    facts: [
      { label: 'Bank', value: '$67M' },
      { label: 'Savings', value: '$100K' },
      { label: 'Cars kept', value: '24' },
      { label: 'Last mission', value: 'Company Property' },
    ],
    done: ['Story 54%', '31 optional tasks', '24 cars in the garage'],
    cautions: [],
  },
  {
    id: 'story-early',
    url: 'presets/story-early.sav',
    source: 'SARC0013',
    bytes: 1_710_962,
    title: 'Early story, rich',
    tagline: 'A third of the story played, with both wallets full and almost a billion in the bank.',
    art: 'art/official/jl-lock-and-load-1920.webp',
    completion: 22.3,
    story: 34,
    facts: [
      { label: 'Bank', value: '$999M' },
      { label: 'Cash', value: '$20K each' },
      { label: 'Cars kept', value: '11' },
      { label: 'Cheats unlocked', value: '3 of 62' },
    ],
    done: ['Story 34%', 'Both characters at the $20,000 cash cap'],
    cautions: [BIG_BANK, 'This save was made in a Chinese-language game. Its last mission’s name is stored in Chinese, so it may show that way in the game’s save list.'],
  },
];
