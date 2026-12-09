# GTA 6 Unlocks on a Mac: setup guide

Edit your GTA VI story-mode save on a PS5 or PS5 Pro from a Mac. No jailbreak, nothing installed on the PS5. This guide
goes from download to your edited save back on the PS5, one step at a time.

> Using Windows or Linux? See the [Windows guide](../SETUP-GUIDE.md) or the [Linux guide](SETUP-LINUX.md).

## What you need

- A Mac with **macOS 12 Monterey or newer**, Apple Silicon (M1, M2, M3, M4…) or Intel.
- The Mac and the PS5 on the **same home network** (Wi-Fi or cable). Not a guest network, and **no VPN** on the Mac.
- A PS5 or PS5 Pro with GTA VI and a story-mode save.
- A free **GarlicSaves** account (the online service that unlocks the save copy for editing and locks it again).
- About 10 minutes the first time.

## 1. Download

Open the **[latest release](https://github.com/Gabaniasty/sidesave/releases/latest)** and download the file for
your Mac's chip. Not sure which? Apple menu (top left) › **About This Mac**: it says **Chip: Apple M…** or **Processor: Intel**.

| Your Mac | Download |
|---|---|
| Apple Silicon (M1, M2, M3, M4…) | **`GTA6Unlocks-mac-arm64.dmg`** |
| Intel | **`GTA6Unlocks-mac-x64.dmg`** |

(The `-arm64.zip` / `-x64.zip` files on the release page are for the app's update check. You don't need them.)

**No `.dmg` on the release page?** Use the browser version, **`GTA6Unlocks-mac-browser.zip`**, which works on both
kinds of Mac: see [The browser version](#the-browser-version-zip) below.

## 2. Install

1. Double-click the downloaded `.dmg`. A window opens with the **GTA 6 Unlocks** app and an **Applications** folder.
2. **Drag GTA 6 Unlocks onto Applications.**
3. Eject the disk image (the eject button next to it in Finder's sidebar).

Always run the app from **Applications**. Run from the disk image or from Downloads, macOS won't let it update itself.

## 3. Open it the first time

Open **Applications** and double-click **GTA 6 Unlocks**.

macOS says it can't open the app ("Apple could not verify GTA 6 Unlocks is free of malware", or "GTA 6 Unlocks Not
Opened"). That's expected: GTA 6 Unlocks isn't signed through Apple's paid developer program, so macOS asks you to
allow it once yourself:

- **macOS 15 Sequoia and newer**
  1. Click **Done** in the message.
  2. Open **System Settings** › **Privacy & Security**.
  3. Scroll down to **Security**. Next to *"GTA 6 Unlocks" was blocked to protect your Mac*, click **Open Anyway**.
  4. Enter your Mac password, then click **Open Anyway** once more.
- **macOS 12 to 14**
  1. In Applications, **Control-click** (or right-click) **GTA 6 Unlocks** and choose **Open**.
  2. Click **Open** in the message. (Or use **Open Anyway** in *System Settings › Privacy & Security* as above.)

After that it opens normally with a double-click.

**"GTA 6 Unlocks is damaged and can't be opened"?** That's macOS refusing an unsigned download, not a broken file.
Open **Terminal** (Applications › Utilities) and paste this line, then press Return and open the app again:

```sh
xattr -dr com.apple.quarantine "/Applications/GTA 6 Unlocks.app"
```

## 4. Let it reach your PS5

The PS5 Data Transfer works in both directions: the Mac finds the PS5, and the PS5 connects back to the Mac on
**TCP ports 1004-1005 and UDP port 1006**. macOS has two switches that can stop that.

### Local Network permission (macOS 15 and newer)

The first time the app looks for your PS5, macOS asks:
*"GTA 6 Unlocks" would like to find and connect to devices on your local network.* Click **Allow**.

Clicked *Don't Allow* by mistake? Open **System Settings** › **Privacy & Security** › **Local Network**, turn
**GTA 6 Unlocks** on, then quit the app (GTA 6 Unlocks menu › Quit) and open it again.

### The macOS firewall

The macOS firewall is off on most Macs. If yours is on, macOS may ask during pairing or a transfer:
*Do you want the application "SidesaveEngine" to accept incoming network connections?* Click **Allow**.
(SidesaveEngine is the save engine inside GTA 6 Unlocks.)

To check it yourself: **System Settings** › **Network** › **Firewall**. If it's on, click **Options…** and make sure
**Block all incoming connections** is **off**. GTA 6 Unlocks (or SidesaveEngine) should be listed as
**Allow incoming connections**.

### Let the app check for you

The app's first setup step, **Check your Wi-Fi and connection**, looks at all of this. So does the **Help & connection
check** button (the life-buoy at the top) at any time. It checks:

- that GarlicSaves can be reached;
- that the Mac is on a home network, with IPv6 on (some PS5s send the save over it);
- that no VPN is connected;
- the macOS firewall, and the Local Network permission.

If something needs changing it says exactly what, with a **Fix it** button. Nothing changes until you click it, and
macOS asks for your password before the firewall is changed. Local Network permission can only be switched on by you:
the fix opens the right page in System Settings.

## 5. On the PS5, before you start

Turn off automatic upload of saved data while you edit, so the PS Plus cloud copy doesn't replace your edited save:
*Settings › Saved Data and Game/App Settings › Auto-Sync Saved Data*.

## 6. Edit your save

The app walks you through it and tells you what to press on the PS5 at each step.

| Step | What you do | Only the first time? |
|---|---|---|
| 1. Connect | Turn on the PS5 and stay on its home screen. The app finds it. | |
| 2. Sign in | Press **Get a sign-in code** and confirm the code on GarlicSaves' page. | Yes |
| 3. Pair | Press **Start pairing**. On the PS5 open *Settings › System › System Software › Data Transfer* and pick **Save Garage Pairing**. Back out on the PS5 once the app says Paired. | Yes, per PS5 |
| 4. Copy saves | In GTA VI save into an **empty slot** (*Pause › Game › Save Game*): that spare is what you'll edit. Press the PS button for the home screen, press **Copy from PS5**, and when asked tap the PS5 **power button** once (a short press, until it beeps). | |
| 5. Choose save | The app picks your spare. Confirm it. The autosave is never edited. | |
| 6. Edit | Pick your changes. Every pick is listed before anything is written. | |
| 7. Send back | On the PS5: turn off *Auto-Sync Saved Data* and **delete the GTA VI saved data**. Press **Send to PS5**, then on the PS5 open *Data Transfer*, pick **Save Garage**, tick **User data** only and press **Start transfer**. The PS5 counts to 100% and restarts by itself. | |

Then in GTA VI: *Pause › Game › Load Game ›* your spare save.

**Why "Save Garage" on the PS5?** The engine inside GTA 6 Unlocks is Save Garage's, and that's the name it shows.
**Why delete the save on the PS5?** The PS5 only accepts a Data Transfer when the game has no saves on it. Every save
goes back in the transfer, and a backup of all of them stays on your Mac (**Put the original back** on the save list
sends that backup if anything looks wrong).

Keep the Mac awake during a transfer (don't close the lid of a MacBook).

## 7. Updates

The app checks for new versions while it's open, but on a Mac it doesn't install them by itself: macOS only lets an
app replace itself with a version signed through Apple's developer program, and GTA 6 Unlocks isn't. When a new
version is out the app shows **Version … is out** with a **Download it myself** button:

1. Click it. The new `.dmg` for your Mac downloads.
2. Quit GTA 6 Unlocks, open the `.dmg`, drag **GTA 6 Unlocks** onto **Applications** and choose **Replace**.
3. Open it. macOS may want **Open Anyway** again for the new version (step 3).

Your saves, backups and picks are kept: they live outside the app (see *Where your files are*).

## The browser version (zip)

The same app, running in your web browser instead of its own window: **`GTA6Unlocks-mac-browser.zip`** on the release
page. It's there for when a release has no `.dmg` (the Mac apps are built on GitHub's servers), and for Macs where the
app won't open. It runs the save engine with your Mac's Python, so it needs:

- **Python 3.9 or newer** from **[python.org](https://www.python.org/downloads/macos/)** (the macOS installer; the
  first start tells you if it's missing and opens that page);
- an internet connection the first time (it installs two Python packages, psutil and cryptography, into its own
  folder; nothing system-wide).

1. Double-click the downloaded zip. Move the **GTA6Unlocks** folder where you want to keep it (Documents, say).
2. Double-click **Start GTA 6 Unlocks** in it. macOS blocks it the first time, like the app in step 3: click **Done**,
   then **System Settings** › **Privacy & Security** › **Open Anyway** next to *"Start GTA 6 Unlocks" was blocked*,
   enter your password and click **Open Anyway** again (macOS 14 and older: Control-click it › **Open** › **Open**).
3. A Terminal window opens and sets things up (first start only, about a minute), then your browser opens the app at
   `http://127.0.0.1:7290`. **Keep the Terminal window open** while you use it. Closing the browser tab stops it a little
   later; so does closing the Terminal window.

So the PS5 can reach the Mac (the same ports as step 4):

- If macOS asks whether **Python** may accept incoming network connections, click **Allow**. With the firewall on,
  *System Settings › Network › Firewall › Options…* should list Python as **Allow incoming connections**.
- macOS 15 and newer: if it asks whether **Terminal** may find devices on your local network, click **Allow**. (The
  browser version runs in Terminal, so the permission is Terminal's.) Clicked *Don't Allow*? *System Settings ›
  Privacy & Security › Local Network*: turn **Terminal** on, close the Terminal window and start again.

The browser version's connection check tests GarlicSaves and lists these as **Check by hand**: a page in a browser
can't look at the firewall. It has no window buttons, logs or support report of its own (the log is what the Terminal
window shows).

**Updates:** it checks for new versions while it runs and shows **Version … is out** with **Download it**. Download the
new zip and put its **GTA6Unlocks** folder in place of the old one. Your saves, backups, PS5 pairing and sign-in stay:
they're in the same folders as the app's (see below), so you can also switch between the two.

## Troubleshooting

| Problem | What to do |
|---|---|
| "No PS5 found" | PS5 on and not in rest mode, Mac on the same network, VPN off. Then **Search again**, or type the PS5's IP address (*PS5 Settings › Network › Connection Status*). On macOS 15+, check **Local Network** is on for GTA 6 Unlocks (step 4). |
| Pairing never finishes, or the PS5 says it can't find the other console (CE-112025-1) | Local Network permission on, firewall not blocking (step 4), same network, no VPN, no guest Wi-Fi. Close and reopen Data Transfer on the PS5, within 5 minutes of **Start pairing**. |
| "This transfer needs IPv6 on the local network" | *System Settings › Network ›* your connection *› Details › TCP/IP › Configure IPv6: Automatically*. |
| The PS5 says there's nothing to transfer (CE-120064-3) or can't transfer (CE-112069-9) when sending back | The GTA VI save is still on the PS5. Delete it (and turn off auto-sync), then open Data Transfer again. |
| "GarlicSaves can't be reached" | Check garlicsaves.com opens in Safari. Turn off any VPN, proxy or web filter. GarlicSaves may also be down for a while. |
| The app shows "The save engine didn't answer in time" | Quit it and open it again. If it keeps happening, check no security app is blocking *SidesaveEngine*, and download the app again. |
| The transfer stops halfway | The Mac went to sleep, or Wi-Fi dropped. Keep the Mac awake and plugged in, and try again. |
| Something looks wrong in the game | **Put the original back** on the save list, or load your own save instead of the spare. |

Still stuck? Open **Help & connection check** › **Save a report for support** and send the file it saves. It has the
logs and what probably went wrong, with no passwords, keys or e-mail addresses.

## Where your files are

| What | Where |
|---|---|
| Your saves, backups and the PS5 pairing (the engine's data) | `~/Library/Application Support/SaveGarage` |
| The app's settings and logs | `~/Library/Application Support/Sidesave` (logs in `logs/`) |

(In Finder: **Go › Go to Folder…** and paste the path.)

**Uninstall:** quit the app and drag **GTA 6 Unlocks** from Applications to the Trash. Your backups stay in the folders
above until you delete them. If you allowed it in the firewall, you can remove it in *System Settings › Network ›
Firewall › Options…*.

## For developers: building the Mac app

Needs Xcode's command line tools, Node.js 20+, Python 3.10+ (the python.org installer is universal2, which can build
both Mac engines) and Git.

```sh
git clone --recurse-submodules https://github.com/Gabaniasty/sidesave.git
cd sidesave
npm ci
npm run build
bash scripts/build-engine.sh                      # engine for this Mac's chip: build/engine-arm64 or build/engine-x64
ENGINE_ARCH=x64 bash scripts/build-engine.sh      # on Apple Silicon: also the Intel engine (Rosetta 2)
npx electron-builder --mac --arm64                # or --x64, or both; output in release/ (ad-hoc signed)
```

The browser versions for macOS and Linux need no Mac at all: on any computer with Python 3.9+ (Windows included), with
the `vendor/save-garage` submodule checked out,

```sh
npm run build
python scripts/package-browser.py      # release/GTA6Unlocks-mac-browser.zip and GTA6Unlocks-linux-browser.tar.gz
```

`npm run app` opens the app from the project folder with the engine in `build/engine-<arch>`. Releases are built by
`.github/workflows/release.yml`. The apps are ad-hoc signed (`mac.identity: "-"` in package.json), never notarized.
