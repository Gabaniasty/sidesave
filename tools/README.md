# GTA 6 Unlocks — Network Fix

A small, open-source tool that gets a Windows 10/11 PC ready for the **GTA 6 Unlocks** (Save Garage) PS5 save transfer.

It fixes the common causes of:
- **"Can't transfer data" — `NW-102265-6`**
- **"Can't find your other console" — `CE-112025-1`**

Both come from a Windows **network or firewall setting**, not from your saves. **This tool never touches your game saves** — your original saves always stay backed up on your PC.

## How to use it

1. Download both files into the **same folder**:
   - `GTA6-Network-Fix.bat`
   - `GTA6-Network-Fix.ps1`
2. **Right-click `GTA6-Network-Fix.bat` → Run as administrator.**
3. Click **Yes** on the Windows permission prompt.
4. Read the summary at the end. Then try the transfer again.

## What it checks and fixes

| Step | What | Why |
|------|------|-----|
| 1 | Turns **IPv6** on for your connected adapters | Some routers need it for the transfer |
| 2 | Sets your network to **Private** | On Public, Windows hides this PC from the PS5 |
| 3 | Adds firewall rules: **TCP 1004-1005** and **UDP 1006** (local network only) | These are the ports the PS5 uses to connect |
| 4 | Allows **Network Discovery** + **File and Printer Sharing** on Private | Helps the PS5 find this PC |
| 5 | Removes any **block rule** for the app, flushes DNS, checks the firewall is on | Clears leftovers that silently block the transfer |

Every firewall rule is limited to your **local network only** (`LocalSubnet`), so nothing is exposed to the internet.

## What it can't fix (it will tell you)

- Your PS5 and PC on **different networks** (guest Wi-Fi, a phone hotspot, or different routers) — put them on the same router.
- A **third-party firewall/antivirus** (Avast, Norton, etc.) — allow GTA 6 Unlocks there too, or pause it during a transfer.

## Is it safe?

Yes. It's plain text you can read before running. It only changes the network/firewall settings listed above, all behind the Windows administrator prompt. It makes no changes to your games, saves or files.
