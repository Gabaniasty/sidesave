# GTA 6 Unlocks — Network Fix

One small, open-source file that gets a Windows 10/11 PC ready for the **GTA 6 Unlocks** (Save Garage) PS5 save transfer.

It fixes the common causes of:
- **"Can't transfer data" — `NW-102265-6`**
- **"Can't find your other console" — `CE-112025-1`**

Both come from a Windows **network or firewall setting**, not from your saves. **This tool never touches your game saves** — your originals always stay backed up on your PC.

## How to use it

1. Download **`GTA6-Network-Fix.bat`** (that's the only file you need).
2. **Right-click it → Run as administrator.**
3. Click **Yes** on the Windows permission prompt.
4. Read the green checklist, then try the transfer again.

## What it checks and fixes

| Step | What | Why |
|------|------|-----|
| 1 | Turns **IPv6** on for connected adapters | Some routers need it for the transfer |
| 2 | Sets your network to **Private** | On Public, Windows hides this PC from the PS5 |
| 3 | Opens firewall ports **TCP 1004-1005** and **UDP 1006** (local network only) | The ports the PS5 uses to connect |
| 4 | Allows **Network Discovery** + **File and Printer Sharing** on Private | Helps the PS5 find this PC |
| 5 | Checks the firewall is on and warns about third-party antivirus | Those have their own firewall |
| 6 | Flushes the DNS cache | Clears stale network state |

Every firewall rule is limited to your **local network only** (`LocalSubnet`), so nothing is exposed to the internet. The PowerShell it runs is embedded in the `.bat` itself — it's plain text you can read before running.
