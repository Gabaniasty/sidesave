# GTA 6 Unlocks

**Edit your GTA VI story-mode save on a PS5 or PS5 Pro from a Windows PC, a Mac or a Linux computer. No jailbreak,
and nothing is installed on the console.**

GTA 6 Unlocks is a free, open-source app for Windows, macOS and Linux, made by JTA2K. It copies your saves from the PS5 over your home
network and lets you pick changes in a simple editor. Then it sends the edited save back. Only a spare save you make
for it is edited, so your real progress is never touched, and a backup of every save stays on your PC.

> **Based on Save Garage by NotHGM (https://github.com/NotHGM/save-garage)**
>
> GTA 6 Unlocks is a modified version of Save Garage with a new interface. It is not the official Save Garage, and
> NotHGM does not make, check or support it. If you like the engine underneath, you can support its author at
> https://savegarage.dev/support.

## Download and install

| Your computer | Download from the [latest release](https://github.com/Gabaniasty/sidesave/releases/latest) | Step-by-step guide |
|---|---|---|
| Windows 10 / 11 | `GTA6Unlocks-Setup.exe` | below, and [SETUP-GUIDE.md](SETUP-GUIDE.md) |
| Mac with Apple Silicon (M1, M2, M3, M4…) | `GTA6Unlocks-mac-arm64.dmg` | **[docs/SETUP-MACOS.md](docs/SETUP-MACOS.md)** |
| Mac with an Intel processor | `GTA6Unlocks-mac-x64.dmg` | **[docs/SETUP-MACOS.md](docs/SETUP-MACOS.md)** |
| Linux: Ubuntu, Debian, Mint… | `GTA6Unlocks-linux-amd64.deb` | **[docs/SETUP-LINUX.md](docs/SETUP-LINUX.md)** |
| Linux: Fedora, Arch, Steam Deck, others | `GTA6Unlocks-linux-x86_64.AppImage` | **[docs/SETUP-LINUX.md](docs/SETUP-LINUX.md)** |
| Mac, browser version (needs Python 3.9+) | `GTA6Unlocks-mac-browser.zip` | [docs/SETUP-MACOS.md](docs/SETUP-MACOS.md#the-browser-version-zip) |
| Linux, browser version (needs Python 3.9+) | `GTA6Unlocks-linux-browser.tar.gz` | [docs/SETUP-LINUX.md](docs/SETUP-LINUX.md#the-browser-version-targz) |

Mac and Linux each need a one-time step or two the first time (opening an app that isn't from Apple's developer
program, with *Open Anyway*; letting the PS5 reach the computer on its network ports). The browser versions are the
same app in your web browser, started by a script; use them when a release has no `.dmg`, `.deb` or AppImage. Their guides walk through it, and the app's connection check offers a
one-click fix that asks for your password first.

### Windows

1. Download **`GTA6Unlocks-Setup.exe`** from the
   **[latest release](https://github.com/Gabaniasty/sidesave/releases/latest)**.
2. Double-click it. Windows may show **"Windows protected your PC"** because the installer isn't code-signed. Click
   **More info › Run anyway**.
3. Say **Yes** when Windows asks for administrator rights. This is needed once, so the installer can let your PS5
   reach the app during Data Transfer (a firewall rule).

That's it. It installs in a few seconds, puts a shortcut on your desktop and in the Start menu, and opens the app.
**There is nothing else to install.** The save engine, Python, the app's runtime and the Visual C++ runtime are all
inside the one installer. The app updates itself when a new version comes out.

**Needs:** Windows 10 (version 1803 or newer) or Windows 11, 64-bit. Your PC and PS5 must be on the same home network,
and Windows must treat that network as **Private** (*Settings › Network & internet › your Wi-Fi or Ethernet › Private
network*). You also need a free **GarlicSaves** account, the online service that unlocks the save copy for editing
and locks it again afterwards.

## How it works

The app walks you through seven steps, and tells you exactly what to press on the PS5 at each one:

| Step | What happens |
|---|---|
| 1. Connect | The app finds your PS5 on the network. |
| 2. Sign in | You sign in to GarlicSaves once, with a code. |
| 3. Pair | The PS5 pairs with the app through *Data Transfer* (once per PS5). |
| 4. Copy | You save into an empty slot in GTA VI (your spare), and the app copies every save from the PS5. |
| 5. Choose | The app picks your spare. The autosave is never edited. |
| 6. Edit | Pick your changes. Every pick is listed before anything is written. |
| 7. Send | The app sends the saves back. Your other saves go back exactly as they came. |

Something wrong in the game? Open the app, and on the save list press **Put the original back** beside the edited
save. It goes back to how it was before you edited it.

The full walkthrough, with every PS5 menu, is in **[SETUP-GUIDE.md](SETUP-GUIDE.md)**.

## What you can change

| Section | What's there |
|---|---|
| Money | Bank, family savings, each character's cash |
| Garage | Your cars with pictures, number plates, hundreds of cars the game parks in garages, extra garages |
| Wardrobe | Saved outfits and clothing for Lucia and Jason |
| Weapons | Refill ammo to a full load, consumables, more guns, attachments, camos and kits |
| Character | Strength, cardio and focus levels, skills, health and armour, relationship, time of day |
| Completion | Robberies, ranges, collectibles, discovery, challenges, gyms, the compendium and cheats |
| Teleport | Move your character to a place on the map |

**Experimental features** are off by default. They hide anything that hasn't been confirmed on a real PS5 yet.

## Good to know

- **Story mode only.** GTA Online is never touched. No one can promise there's no risk: PSN's terms forbid modifying
  games. No ban for a single-player save edit has been reported. Use your own saves.
- **Trophies** aren't stored in the save and aren't changed.
- **Your saves stay on your PC.** Backups live in `%LOCALAPPDATA%\SaveGarage` (on a Mac
  `~/Library/Application Support/SaveGarage`, on Linux `~/.local/share/SaveGarage`). Saves are only sent to GarlicSaves to
  be unlocked and locked again, never anywhere else.
- **Uninstall** from *Settings › Apps*. That removes the app and its firewall rule; your backups stay until you delete
  that folder.

## Build it yourself

Only needed if you want to change the code. Players use the installer above.

Needs [Node.js](https://nodejs.org/) 20+, [Python](https://www.python.org/downloads/) 3.10+ and Git.

```
git clone --recurse-submodules https://github.com/Gabaniasty/sidesave.git
cd sidesave
start.bat               # first run sets up the engine and its Python packages, then opens the app in your browser
npm run installer       # builds release\GTA6Unlocks-Setup.exe (app + engine packed with PyInstaller)
```

On a Mac or Linux, `bash scripts/build-engine.sh` packs the engine and `npx electron-builder --mac` / `--linux` builds
the app: see the developer sections of [docs/SETUP-MACOS.md](docs/SETUP-MACOS.md) and
[docs/SETUP-LINUX.md](docs/SETUP-LINUX.md). Releases for all three systems are built by
[`.github/workflows/release.yml`](.github/workflows/release.yml) into a draft GitHub release (with `latest.yml`,
`latest-mac.yml` and `latest-linux.yml`, which the installed apps read to update themselves). The browser versions for
macOS and Linux need no CI and no Mac: `npm run build` then `python scripts/package-browser.py`, on any computer.

For working on the interface with live reload:

```
npm run dev             # http://localhost:5183, talks to an engine on 127.0.0.1:7283
                        # http://localhost:5183/?demo works without an engine or a PS5
```

### How it fits together

```
GTA 6 Unlocks (Electron + React + Tailwind)
   │  same-origin HTTP: /api/...
   ▼
Save engine (vendor/save-garage/engine, Python, a Git submodule)
   ├── PS5 Data Transfer  ──── your PS5, over your home network
   └── GarlicSaves client ──── unlocks and re-locks the save copy
```

| Folder | What it is |
|---|---|
| `src/` | The app. `src/lib/sg.ts` talks to the engine, `src/lib/draft.ts` turns picks into one edit, `src/lib/fake.ts` is demo mode |
| `electron/` | The desktop window; starts the engine hidden and stops it on close |
| `vendor/save-garage/` | The engine, as released by NotHGM. Its API is documented in `vendor/save-garage/docs/API.md` |
| `scripts/` | Setup, engine update, packaging and release scripts |
| `build-resources/` | Installer icon and the firewall rule the installer adds |

To move the engine to Save Garage's newest release:
`powershell -ExecutionPolicy Bypass -File scripts\update-engine.ps1`.

## Licence

GNU GPL v3 (see [`LICENSE`](LICENSE)), with Save Garage's additional terms (see
[`NOTICE-SaveGarage`](NOTICE-SaveGarage)). The GTA VI pictures are © Rockstar Games / Take-Two Interactive and are
not covered by the GPL.

Not affiliated with Rockstar Games, Take-Two Interactive or Sony Interactive Entertainment.
