# GTA 6 Unlocks — UI/UX redesign spec

Visual target taken 1:1 from the reference the user supplied: **"Dear ImGui — Modern loader design"**
(youtube.com/watch?v=cE8UMae0Ahk), reconciled with the app's own branding (GTA 6 Unlocks by JTA2K).

## What the reference is
A dark, premium game-**loader** UI:
- Near-black base with a soft dark-scene gradient + vignette, faint warm glow near top-center.
- A **3D coverflow card carousel**: the centre card is scaled up and in focus, side cards are smaller, dimmed and
  slightly angled; rounded corners (~14px) and soft drop-shadows give real elevation/depth.
- Minimal top bar (small text tabs + a status chip), dark pill buttons (START / LOAD).
- Signature motion: a glossy **violet→magenta circular loader** ring.

## Palette — HERO IS VIOLET (user decision), reference *structure* only
Keep the app's violet as the hero/brand color. Borrow the reference's dark depth, 3D coverflow cards and glossy
loaders; use red/gold only as small accent pops (status, warnings, highlights).
- `--bg` near-black: `#0a0a0b`
- **Hero / primary: violet** (keep the app's existing `--primary`); signature loader **violet→magenta** `#7C3AED → #D946A6`
- Accent pops only: **red** `~#E0362A`, **gold/amber** `~#E0B020`
- Surfaces: charcoal cards `~#1a1a1e` on the near-black base; hairline borders `rgba(255,255,255,.08)`
- Text: near-white `#F5F5F7`, muted `#A0A0A8`

## Branding to keep
- Wordmark "GTA 6 Unlocks" (the "6" in accent), "by JTA2K".
- The GTA VI Vice photography already used behind panels.

## Build principles (do NOT break functionality)
- View layer only: restyle `src/components/*` and `src/screens/**`. Keep ALL logic/wiring in `src/lib`
  (`draft.ts`, `engine.tsx`, `sg.ts`, `fixes.ts`, `steps.ts`) and the Python engine untouched. Every control, prop
  and engine call stays wired; the 7-step flow stays.
- Drive the look from tokens in `src/index.css` + shared primitives (`components/ui`, `components/layout`,
  `Step`, `Panel`, `Button`, cards) so the whole app shifts coherently.
- Signature pieces: a custom circular **Loader** (violet→magenta glossy ring), a **coverflow card** treatment for
  carousels (save picker / editor section cards), elevated 3D cards everywhere, springy motion, custom skeletons.
- Demo locally with `?demo` (no PS5 needed) via the `gta6saves` dev server.

## Done (branch `ui-overhaul`)
- Background music auto-plays on launch (`public/music.mp3`), volume 0.32, looping; visible on/off toggle in the
  sidebar (`components/MusicPlayer.tsx`), choice remembered; Electron `autoplayPolicy` set.
- Depth tokens in `index.css`: `--loader-a/-b/-glow` (violet→magenta), `--accent-red/-gold` pops, `--lift-1/-2`
  layered shadows (deeper in `.dark`). `@theme inline` maps accent colors.
- Signature custom **Loader** (`.sg-loader` glossy ring + `.sg-loader-core`), exposed as `components/Loader.tsx`
  (`Loader`, `LoaderOrb`). The shared `Spinner` (`components/ui.tsx`) and the sidebar busy marker now render it, so
  every spinner in the app is the glossy violet→magenta ring. `LoaderOrb` added to the `Boot` launch screen.
- 3D elevation: `.glass` cards carry `--lift-1` + a smooth transition; `.card-3d` hover-lift (rise + deepen) on the
  interactive selection cards (save picker in `ChooseSave`, add-a-car picker in `Garage`). Reduced-motion respected.
- Verified end-to-end in `?demo` through all 7 steps (Welcome→Done); `tsc --noEmit` clean; music confirmed playing.

## Deliberate decision: no literal coverflow carousel
The reference's coverflow was a game *launcher* picking one title. Our equivalent screens (save picker, garage,
add-a-car) hold rich comparison data and editable controls (plates, toggles, money). A carousel would hide those and
fight the "minimalistic, really easy to use" requirement. We kept usable grids and delivered the "3D card" feel via
elevation + hover-lift instead. A literal coverflow save-picker can still be built on request.
