# GTA 6 Unlocks on Linux: setup guide

Edit your GTA VI story-mode save on a PS5 or PS5 Pro from a Linux computer. No jailbreak, nothing installed on the PS5.
This guide goes from download to your edited save back on the PS5, one step at a time.

> Using Windows or a Mac? See the [Windows guide](../SETUP-GUIDE.md) or the [Mac guide](SETUP-MACOS.md).

## What you need

- A 64-bit PC (x86-64) with a desktop, running **Ubuntu 22.04 or newer**, **Debian 12 or newer**, **Linux Mint 21 or
  newer**, **Fedora 37 or newer**, a current Arch / Manjaro / openSUSE Tumbleweed, or a **Steam Deck** in Desktop Mode.
  (Older systems, such as Ubuntu 20.04, are too old for the save engine. ARM computers such as a Raspberry Pi aren't
  supported.)
- **curl** (most systems have it; the `.deb` installs it for you).
- The computer and the PS5 on the **same home network** (Wi-Fi or cable). Not a guest network, and **no VPN**.
- A PS5 or PS5 Pro with GTA VI and a story-mode save.
- A free **GarlicSaves** account (the online service that unlocks the save copy for editing and locks it again).
- Your computer's password (to allow the PS5's network ports once, see step 3).

## 1. Download

Open the **[latest release](https://github.com/Gabaniasty/sidesave/releases/latest)** and download one file:

| Your system | Download | Why |
|---|---|---|
| Ubuntu, Debian, Linux Mint, Pop!_OS, Zorin, elementary | **`GTA6Unlocks-linux-amd64.deb`** (recommended) | Installs like any app, with a menu entry, and updates itself. |
| Fedora, Arch, Manjaro, openSUSE, Steam Deck, anything else | **`GTA6Unlocks-linux-x86_64.AppImage`** | One file that runs anywhere, and updates itself. |

**No `.deb` or AppImage on the release page?** Use the browser version, **`GTA6Unlocks-linux-browser.tar.gz`**: see
[The browser version](#the-browser-version-targz) below.

## 2. Install and open

### The .deb (Ubuntu, Debian, Mint…)

1. Double-click the downloaded `GTA6Unlocks-linux-amd64.deb`. Your software centre opens: click **Install** and enter
   your password.

   Or in a terminal, from the folder you downloaded it to (this also installs curl if it's missing):

   ```sh
   sudo apt install ./GTA6Unlocks-linux-amd64.deb
   ```

2. Open **GTA 6 Unlocks** from your applications menu (or run `gta6unlocks` in a terminal).

### The AppImage (Fedora, Arch, Steam Deck…)

1. Make a folder for it in your home folder, for example **`Applications`**, and move the downloaded
   `GTA6Unlocks-linux-x86_64.AppImage` there. Keep it in a folder you own: the app replaces this file when it updates.
2. Allow it to run: right-click the file › **Properties** › **Permissions** › tick **Allow executing file as program**
   (KDE: *Is executable*). Or in a terminal:

   ```sh
   chmod +x ~/Applications/GTA6Unlocks-linux-x86_64.AppImage
   ```

3. Double-click it to open.

**Nothing happens, or an error mentions `libfuse.so.2` / FUSE?** AppImages need the FUSE 2 library, which newer systems
don't install by default. Install it once:

| System | Command |
|---|---|
| Ubuntu 24.04 and newer, Debian 13 | `sudo apt install libfuse2t64` |
| Ubuntu 22.04, Debian 12, Linux Mint 21 | `sudo apt install libfuse2` |
| Fedora | `sudo dnf install fuse-libs` |
| Arch, Manjaro | `sudo pacman -S fuse2` |
| openSUSE | `sudo zypper install libfuse2` |

(Or run it without FUSE: `./GTA6Unlocks-linux-x86_64.AppImage --appimage-extract-and-run`. It starts a little slower.)

If the app says **curl is missing**, install it: `sudo apt install curl` (Debian/Ubuntu), `sudo dnf install curl`
(Fedora), `sudo pacman -S curl` (Arch).

## 3. Let it reach your PS5

The PS5 Data Transfer works in both directions: the computer finds the PS5, and the PS5 connects back to the computer
on **TCP ports 1004-1005 and UDP port 1006**. On Linux two things can stop that:

1. **Linux keeps ports below 1024 for the system.** Apps like this one need permission to use ports 1004-1006.
2. **A firewall** (ufw on Ubuntu/Mint, firewalld on Fedora/openSUSE) may block the PS5.

### The easy way: let the app do it

The app's first setup step, **Check your Wi-Fi and connection**, checks all of this. So does the **Help & connection
check** button (the life-buoy at the top) at any time. It checks:

- that GarlicSaves can be reached (and that curl is installed);
- that the computer is on a home network, with IPv6 on (some PS5s send the save over it);
- that no VPN is connected;
- that ports 1004-1006 can be used;
- whether ufw or firewalld is on, and whether it lets the PS5 in.

If something needs changing it says exactly what, with a **Fix it** button. **Nothing changes until you click it**, and
then Linux asks for your password (a normal system password prompt). The fix:

- lets programs use ports from 1004 up (`net.ipv4.ip_unprivileged_port_start=1004`), now and after a restart (it writes
  `/etc/sysctl.d/99-gta6unlocks.conf`);
- with **ufw**: allows TCP 1004-1005 and UDP 1006 **from your home network only** (and link-local IPv6);
- with **firewalld**: opens TCP 1004-1005 and UDP 1006 in your network's zone.

**Steam Deck:** the password prompt needs a password for the `deck` user. If you've never set one, open Konsole and run
`passwd` first.

### Or do it yourself in a terminal

Ports (until the next restart):

```sh
sudo sysctl -w net.ipv4.ip_unprivileged_port_start=1004
```

To keep that after a restart:

```sh
echo 'net.ipv4.ip_unprivileged_port_start=1004' | sudo tee /etc/sysctl.d/99-gta6unlocks.conf
```

ufw (put your own network in place of `192.168.1.0/24`; `ip route` shows it):

```sh
sudo ufw allow proto tcp from 192.168.1.0/24 to any port 1004:1005
sudo ufw allow proto udp from 192.168.1.0/24 to any port 1006
```

firewalld:

```sh
sudo firewall-cmd --add-port=1004-1005/tcp --add-port=1006/udp
sudo firewall-cmd --permanent --add-port=1004-1005/tcp --add-port=1006/udp
```

Another firewall (nftables or iptables rules, a router-style firewall app)? Allow TCP 1004-1005 and UDP 1006 from your
PS5.

## 4. On the PS5, before you start

Turn off automatic upload of saved data while you edit, so the PS Plus cloud copy doesn't replace your edited save:
*Settings › Saved Data and Game/App Settings › Auto-Sync Saved Data*.

## 5. Edit your save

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
goes back in the transfer, and a backup of all of them stays on your computer (**Put the original back** on the save
list sends that backup if anything looks wrong).

## 6. Updates

The app checks for new versions while it's open, downloads them in the background and shows **Restart now**.

- **AppImage:** click **Restart now**. The app replaces its own file with the new version and opens again. (That's why
  it should live in a folder you own, such as `~/Applications`.)
- **.deb:** click **Restart now** and enter your password when Linux asks: the new package is installed and the app
  opens again.

Your saves and picks are kept. If an update can't get through, the app shows **Update … needs a hand** with
**Download it myself**: download the new file from the release page and install it the same way as the first time.

## The browser version (tar.gz)

The same app, running in your web browser instead of its own window: **`GTA6Unlocks-linux-browser.tar.gz`** on the
release page. It's there for when a release has no `.deb` or AppImage (those are built on GitHub's servers), and it
also runs on systems they don't (it uses your own Python, so ARM computers work too). It needs Python 3.9 or newer
with `venv`, and curl:

```sh
sudo apt install python3 python3-venv curl       # Debian, Ubuntu, Mint (Fedora and Arch have venv built in)
```

1. Unpack it where you want to keep it, and start it from a terminal:

   ```sh
   tar -xzf GTA6Unlocks-linux-browser.tar.gz
   cd GTA6Unlocks
   ./start-gta6unlocks.sh
   ```

2. The first start sets things up (about a minute; it installs two Python packages, psutil and cryptography, into
   `~/.local/share/Sidesave/browser-venv`, nothing system-wide), then your browser opens the app at
   `http://127.0.0.1:7290`. **Keep the terminal open** while you use it; **Ctrl+C** stops it.
3. Ports for the PS5: the start script checks whether Linux lets apps use ports 1004-1006. If not, it offers to run
   **`./fix-network-linux.sh`**, which makes the same changes as the app's **Fix it** button (step 3): it lists them
   first and asks, and `sudo` asks for your password. `./fix-network-linux.sh --undo` takes them back. Or use the
   commands in [Or do it yourself in a terminal](#or-do-it-yourself-in-a-terminal).

The browser version's connection check tests GarlicSaves and lists the rest as **Check by hand**: a page in a browser
can't look at the firewall. It has no window buttons, logs or support report of its own (the log is what the terminal
shows).

**Updates:** it checks for new versions while it runs and shows **Version … is out** with **Download it**. Unpack the
new one in place of the old **GTA6Unlocks** folder. Your saves, backups, PS5 pairing and sign-in stay in
`~/.local/share/SaveGarage`, shared with the desktop app.

## Troubleshooting

| Problem | What to do |
|---|---|
| The app doesn't open | AppImage: allow it to run (step 2) and install FUSE 2 (table in step 2). Start it from a terminal to see the error: `~/Applications/GTA6Unlocks-linux-x86_64.AppImage`. |
| "No PS5 found" | PS5 on and not in rest mode, same network, VPN off. Then **Search again**, or type the PS5's IP address (*PS5 Settings › Network › Connection Status*). |
| Pairing or sending fails at once with a permission error | Ports 1004-1006 aren't allowed yet: run the connection check and click **Fix it**, or the `sysctl` command in step 3. |
| Pairing never finishes, or the PS5 says it can't find the other console (CE-112025-1) | Firewall (step 3), same network, no VPN, no guest Wi-Fi. Close and reopen Data Transfer on the PS5, within 5 minutes of **Start pairing**. |
| "Ports 1004 to 1006 are in use" | Close any other save-transfer tool or a second copy of the app. |
| "This transfer needs IPv6 on the local network" | Set IPv6 to **Automatic** for your connection in the network settings, or `nmcli connection modify "<your connection>" ipv6.method auto` and reconnect. |
| The PS5 says there's nothing to transfer (CE-120064-3) or can't transfer (CE-112069-9) when sending back | The GTA VI save is still on the PS5. Delete it (and turn off auto-sync), then open Data Transfer again. |
| "GarlicSaves can't be reached" / "curl is missing" | Install curl (step 2). Check garlicsaves.com opens in your browser; turn off any VPN, proxy or web filter. |
| The password prompt never appears when you click Fix it | Your desktop has no polkit agent (some minimal window managers). Run the commands in step 3 in a terminal instead. |
| Something looks wrong in the game | **Put the original back** on the save list, or load your own save instead of the spare. |

Still stuck? Open **Help & connection check** › **Save a report for support** and send the file it saves. It has the
logs and what probably went wrong, with no passwords, keys or e-mail addresses.

## Where your files are

| What | Where |
|---|---|
| Your saves, backups and the PS5 pairing (the engine's data) | `~/.local/share/SaveGarage` |
| The app's settings and logs | `~/.config/Sidesave` (logs in `logs/`) |

**Uninstall:**

- .deb: `sudo apt remove gta6unlocks`
- AppImage: delete the file.

Your backups stay in the folders above until you delete them. To undo the network changes:

```sh
sudo rm -f /etc/sysctl.d/99-gta6unlocks.conf
sudo sysctl -w net.ipv4.ip_unprivileged_port_start=1024
sudo ufw status numbered          # then: sudo ufw delete <number> for each "GTA 6 Unlocks PS5" rule
sudo firewall-cmd --permanent --remove-port=1004-1005/tcp --remove-port=1006/udp && sudo firewall-cmd --reload
```

## For developers: building on Linux

Needs Node.js 20+, Python 3.10+ with `venv` (Debian/Ubuntu: `sudo apt install python3-venv`) and Git.

```sh
git clone --recurse-submodules https://github.com/Gabaniasty/sidesave.git
cd sidesave
npm ci
npm run build
bash scripts/build-engine.sh           # engine in build/engine/SidesaveEngine, then a quick start-up test
npx electron-builder --linux           # release/GTA6Unlocks-linux-x86_64.AppImage and GTA6Unlocks-linux-amd64.deb
```

`python scripts/package-browser.py` (after `npm run build`) makes the browser versions,
`release/GTA6Unlocks-linux-browser.tar.gz` and `GTA6Unlocks-mac-browser.zip`, on any computer with Python 3.9+.

`npm run app` opens the app from the project folder with the engine in `build/engine`. The engine only runs on Linux
versions with the same or a newer glibc than the machine that built it, so releases are built on Ubuntu 22.04 by
`.github/workflows/release.yml`.
