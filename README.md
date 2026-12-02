# Sidesave

A simple, guided editor for GTA VI story-mode saves on PS5 and PS5 Pro. No jailbreak, nothing installed on the
console. Only a spare save is edited, so a player's real progress is never touched.

> **Based on Save Garage by NotHGM (https://github.com/NotHGM/save-garage)**
>
> Sidesave is a modified version of Save Garage with a new interface. It is not the official Save Garage, and NotHGM
> does not make, check or support it. If you like the engine underneath, you can support its author at
> https://savegarage.dev/support.

Licence: GNU GPL v3 (see `LICENSE`), with Save Garage's additional terms (see `NOTICE-SaveGarage`). The GTA VI pictures
in `public/art` are (c) Rockstar Games / Take-Two Interactive and are not covered by the GPL; see `public/art/CREDITS.md`.
Not affiliated with Rockstar Games, Take-Two Interactive or Sony Interactive Entertainment.

## How it fits together

```
Sidesave (this app: React + Tailwind UI)
   │  same-origin HTTP: /api/...
   ▼
Save engine (vendor/save-garage/engine, Python)
   ├── PS5 Data Transfer  ──── your PS5, over your home network
   └── GarlicSaves client ──── garlicsaves (unlocks and re-locks saves)
```

- `src/lib/sg.ts` is the bridge: every call to the engine goes through `api()`. The engine's full API is documented
  in `vendor/save-garage/docs/API.md`.
- `src/lib/fake.ts` is demo mode: the same API answered from made-up data. Open the app with `?demo` to use it.
- `src/lib/draft.ts` turns the picks in the editor into one `/api/patch` request for the spare save.

## Run it (development)

Double-click `start.bat`. The first run sets everything up (engine, its Python packages, the app) and opens the app in
your browser at `http://127.0.0.1:7283`. Keep its window open while you use the app.

For working on the interface with live reload:

```
npm run dev          # http://localhost:5183, talks to an engine on 127.0.0.1:7283
                     # http://localhost:5183/?demo works without an engine
```

## Update the engine

```
powershell -ExecutionPolicy Bypass -File scripts\update-engine.ps1
```

This moves the engine to Save Garage's newest release tag and refreshes the art. Then run `start.bat` again. The
engine's built-in updater is switched off by the app, because it would install official Save Garage over this app.

## Folders

| Folder | What it is |
|---|---|
| `src/` | The app |
| `vendor/save-garage/` | The engine, as released by NotHGM (not edited) |
| `scripts/` | Setup, update and packaging scripts |
| `public/art/` | Game pictures, copied from the engine by `scripts/sync-art.ps1` |
| `runtime/` | Engine + built app put together by `scripts/stage-runtime.ps1` (generated) |
