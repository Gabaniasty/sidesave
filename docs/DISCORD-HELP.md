# GTA 6 Unlocks: help guide for Discord

Four posts, each under Discord's 2,000-character limit. Copy each block between the lines as one message.

---

**🛠️ GTA 6 Unlocks: having problems? Start here (Windows 10 & 11)**

**1. Update to v0.3.2 or newer**
The app updates by itself. When it says *Restart to update* and Windows asks *"Do you want to allow this app to make changes?"*, click **Yes**.
Stuck on an older version? Download the newest installer and run it. Your saves and settings are kept:
👉 https://github.com/Gabaniasty/sidesave/releases/latest
(Grab `GTA6Unlocks-Setup-x.x.x.exe`. If Windows shows *"Windows protected your PC"*, click **More info → Run anyway**.)
Saw *"GarlicSaves can't be reached"* or *curl exit 43*? That was a bug in the copy of curl Windows ships. **v0.3.2 works round it by itself** — just update.
App looked zoomed in or cut off on a laptop? Fixed in v0.3.0: it fits any screen and scaling. Resize it, maximize it or press **F11** for full screen.

**2. Run the Wi-Fi & connection check**
It's the **first step** when you open the app, and you can reopen it any time: the **lifebuoy icon** (top right) → **Help**. It tests GarlicSaves, IPv6, whether your Wi-Fi is Public or Private, and your firewall.
If something says **Needs a fix** or **Blocked**, press **Fix it** and click **Yes** when Windows asks. That's it — it can turn on IPv6, open the firewall for your PS5, and set your network to Private for you, all in one go.

**3. Still stuck? Send us a report**
Help → **Save a report for support** → post the `.txt` file here.
It says what probably went wrong. It has no passwords, keys or e-mail addresses.

---

**🌐 Can't get the GarlicSaves sign-in code / "GarlicSaves can't be reached"**

0. **First: update to v0.3.2.** The most common cause of *"can't be reached"* and *curl exit 43* was a bug in the curl that Windows ships; v0.3.2 works round it automatically. Most people need nothing else.
1. Open **https://garlicsaves.com** in your browser. If it doesn't load, GarlicSaves itself is down. Wait and try later.
2. **Turn off any VPN** while using the app.
3. Antivirus with "web protection" / "HTTPS scanning" (Avast, AVG, Kaspersky, ESET, Bitdefender…) can block it. The app works round the usual cause by itself. If it still fails, pause the web shield for 10 minutes and try again.
4. Restart your router and PC. Then in the app: **Help → Check again**.
5. On the sign-in screen, wait for the **"No code? Let's find out why"** box. It shows exactly what's failing.

⏳ **Sending seems stuck?** v0.3.0 shows where your save is: *"Waiting in GarlicSaves' queue · number 3"*. That's GarlicSaves being busy, not your PC. Leave it running. It moves on by itself and retries if they're down.

---

**💻 PC / laptop: the PS5 can't find or connect to the PC**

**Same network:** the PS5 and PC must be on the same router. No guest Wi-Fi (it blocks devices from seeing each other), no phone hotspot.

**Set your network to Private** (or let *Help → Fix it* do it)
• **Windows 11:** Settings → Network & internet → Wi-Fi (or Ethernet) → your network → **Network profile type → Private network**
• **Windows 10:** Settings → Network & Internet → Status → **Properties** → Network profile → **Private**

**Turn IPv6 on** (or let *Help → Fix it* do it)
Press **Win + R** → type `ncpa.cpl` → Enter → right-click your Wi-Fi/Ethernet → **Properties** → tick **Internet Protocol Version 6 (TCP/IPv6)** → OK.

**Firewall** (or let *Help → Fix it* do it)
Press **Win + R** → `firewall.cpl` → **Allow an app or feature through Windows Defender Firewall** → **Change settings** → find **Sidesave engine** → tick **Private** and **Public** → OK.
If you ever clicked **Cancel** on a Windows "allow access" popup for the app, *Fix it* removes that block.

**Laptops:** plug in the charger and keep the lid open during a transfer, so Windows doesn't sleep or turn off Wi-Fi.

---

**🎮 PS5 checklist**

• PS5 **on**, on its home screen, **not in rest mode**, on the **same network** as the PC.
• **Pairing** (once): Settings → System → System Software → **Data Transfer** → pick **Save Garage Pairing**. Afterwards the PS5 shows *CE-112069-9*. That's normal, press OK.
• **Copying saves:** when the app asks, **hold the PS5 power button for 1 second** until it beeps.
• **Before sending back:**
 1. Settings → Saved Data and Game/App Settings → **Auto-Sync Saved Data → Off**
 2. Settings → Saved Data and Game/App Settings → Saved Data (PS5) → Console Storage → **Delete** the GTA VI saved data. (Your saves come back in the transfer, and the app keeps a backup on the PC.)
• **Sending:** Data Transfer → pick **Save Garage** → tick **User data only** (NOT Console settings) → **Start transfer → Yes**. Then don't touch the PS5 until the app says done.
• Got **CE-112069-9 while sending**? The GTA VI saved data wasn't deleted first. Delete it and send again.

Your original saves are **always** backed up on your PC. Nothing is ever lost. ❤️
