# Setup guide: edit a GTA VI save on PS5 with GTA 6 Unlocks

Everything a player does, start to finish. Written to follow along in a video.

> This is the Windows guide. On a Mac see [docs/SETUP-MACOS.md](docs/SETUP-MACOS.md); on Linux see
> [docs/SETUP-LINUX.md](docs/SETUP-LINUX.md).

## What you need

- A PS5 or PS5 Pro with GTA VI and a story-mode save. Any firmware the game runs on; tested by Save Garage on 14.23.
- A Windows 10 or 11 computer on the **same home network** as the PS5 (Wi-Fi or cable). Not a guest network.
- A **GarlicSaves** account. GarlicSaves is the online service that unlocks the save copy so it can be edited, and
  locks it again afterwards. Make the account on their website before you start.
- About 10 minutes the first time, 3 minutes after that.

Nothing is installed on the PS5. No jailbreak. GTA Online is never touched.

## Before you start: two settings

1. **Windows network:** your home network must be set to **Private** in Windows. The installer already allows the
   app through the firewall on private networks. (The PS5 transfer uses TCP ports 1004 and 1005 and UDP port 1006.)
2. **PS5 auto-sync:** turn off automatic upload of saved data while you edit, so the PS Plus cloud copy doesn't
   replace your edited save: *Settings › Saved Data and Game/App Settings › Auto-Sync Saved Data*.

## The steps in the app

| Step | What you do | Only the first time? |
|---|---|---|
| 1. Connect | Turn on the PS5, stay on its home screen. The app finds it. | |
| 2. Sign in | Press **Get a sign-in code**, confirm the code on GarlicSaves' page. | Yes |
| 3. Pair | Press **Start pairing**. On the PS5 open *Settings › System › System Software › Data Transfer* and pick **Save Garage Pairing**. Back out on the PS5 once the app says Paired. | Yes, per PS5 |
| 4. Copy saves | In GTA VI save into an **empty slot** (*Pause › Game › Save Game*). That spare is what you'll edit. Press the PS button for the home screen, press **Copy from PS5**, and when asked tap the PS5 **power button** once (short press, until it beeps). | |
| 5. Choose save | The app picks the newest manual save, your spare. Confirm it. The autosave is never edited. | |
| 6. Edit | Money, garage, wardrobe, weapons, character and completion. Every pick shows on the right. | |
| 7. Send back | On the PS5: turn off *Auto-Sync Saved Data* and **delete the GTA VI saved data**. Press **Send to PS5**, then on the PS5 open *Data Transfer*, pick **Save Garage**, tick **User data** only (not Console settings) and press **Start transfer**. The PS5 counts to 100% and restarts by itself. | |

**Why "Save Garage" on the PS5?** The engine inside GTA 6 Unlocks is Save Garage's, and that is the name it shows the PS5.

### Everything you do on the PS5, in order

1. *Once:* Data Transfer › **Save Garage Pairing** (step 3).
2. *Each time:* save into an empty slot in GTA VI, go to the home screen, tap the **power button** when the app asks (step 4).
3. *Each time:* turn off auto-sync, delete the GTA VI saved data, then Data Transfer › **Save Garage** (step 7).
4. In GTA VI: *Load Game* › your spare.

Then in GTA VI: *Pause › Game › Load Game ›* your spare save.

### Why the PS5 save has to be deleted

The PS5 only accepts a Data Transfer when the game has no saves on it. Every save goes back in the transfer, your real
ones unchanged, and a backup of all of them stays on the computer. The **Put the original back** button on the save list
sends that backup if anything looks wrong.

## What you can change

| Tab | What's there |
|---|---|
| Money | Bank (up to what your BuckMe card tier holds, max $2,000,000), family savings, each character's cash ($20,000 cap) |
| Garage | Your parked cars with pictures, number plates, 334 vehicles to add, extra garages for free |
| Wardrobe | Saved outfits (Mascot, SWAT, Police, Diver, Costume Party and more), every clothing item, per character |
| Weapons | Refill all ammo, fill pocket items, add every gun |
| Character | Strength, cardio and focus levels; health, stamina and focus bars; skills to 99; health 250; full armour; time of day; reveal the map |
| Completion | Robberies, shooting ranges, fencing, collectibles, discovery, challenges, gyms, hoops, compendium; unlock all 62 cheats; the new 100% figure before you save |

**Experimental features** (off by default) are things that haven't been confirmed on a real PS5 yet.

## Good to know

- **Bans.** No one can promise there's no risk. PSN's terms forbid modifying games. No ban for a single-player save
  edit has been reported. Use story mode only and your own saves.
- **Trophies** aren't stored in the save and aren't changed. Using a cheat turns off trophies for that session.
- **Story missions** can't be completed or skipped.
- **Money:** the bank goes up to what your BuckMe card tier holds. More than that goes in extra money stacks
  (experimental), and a very large amount can freeze the game when you pay for something.

## Troubleshooting

| Problem | Fix |
|---|---|
| "No PS5 found" | PS5 on and not in rest mode, same network, then **Search again**, or type its IP (*Settings › Network › Connection Status*). |
| Pairing never finishes | Check the Windows firewall allowed the app on private networks. Close and reopen Data Transfer on the PS5. |
| "Tap the power button" timed out | Press **Try again** and tap the button within a few seconds. A short press, not a hold. |
| GarlicSaves is busy or limiting requests | Wait a minute and try again. Nothing is wrong with your PS5. |
| The PS5 doesn't start the transfer | Make sure the GTA VI saved data was deleted on the PS5 and Data Transfer is open. |
| Something looks wrong in the game | **Put the original back** on the save list, or load your own save instead of the spare. |

## Installing

1. Download **GTA6Unlocks-Setup.exe** from the
   [latest release](https://github.com/Gabaniasty/sidesave/releases/latest) and double-click it.
2. Windows may say **"Windows protected your PC"** because the installer isn't code-signed yet. Click
   **More info › Run anyway**.
3. Say **Yes** when Windows asks for administrator rights: the installer adds a firewall rule so your PS5 can reach
   the app during Data Transfer.
4. It installs by itself and opens **GTA 6 Unlocks**. Nothing else needs installing: the save engine, Python and the
   Visual C++ runtime are inside the installer. Next time, open it from the desktop or the Start menu.

**Your home network must be set to Private** in Windows (*Settings › Network & internet › Wi-Fi or Ethernet › your
network › Private network*). On a Public network Windows blocks the PS5 transfer.

Uninstalling (Settings › Apps) removes the app and its firewall rule. Your backups stay in
`%LOCALAPPDATA%\SaveGarage` (the engine's data folder) until you delete them.

## Building the installer (for the developer)

Needs Python 3.10+ and Node.js on the build PC only.

```
start.bat                # first run: sets up the engine and its Python packages
npm run installer        # builds the app, packs the engine (PyInstaller) and makes release\GTA6Unlocks-Setup.exe
```

`npm run app` opens the desktop window straight from the project folder, using the engine in `build\engine`.
