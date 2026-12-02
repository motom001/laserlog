# Help

## How laserlog works

laserlog is a web page that talks to your laser meter directly over **Bluetooth**. Your browser does the Bluetooth part (the "Web Bluetooth" interface), laserlog understands what the laser sends and turns it into lengths. Each measurement lands in a list on your device, sorted by room, with a note if you like. From two values laserlog calculates area and perimeter, from three the volume.

## Why it works this way

- **No app to install.** A web page runs on almost any device and is always up to date.
- **No account and no cloud.** Your measurements are stored only in this browser. Nothing is uploaded.
- **Any manufacturer.** Each laser family gets a small *adapter*. Today Bosch lasers work, more follow (see [Devices](concept/03-devices.md)).
- **Open data.** Copy as a table or download CSV, and take your data anywhere.

The price for this: Bluetooth from a web page only works in **Chrome or Edge** (Android, Windows, macOS, Linux, ChromeOS). On iPhone and iPad Bluetooth works in the free app **Bluefy – Web BLE Browser** ([App Store](https://apps.apple.com/app/id1492822055), by PNN Soft, not affiliated): get it, open app.laserlog.de there and connect the laser. Chrome, Edge and Safari cannot do it there, because Apple has every browser use Safari's engine, which has no Web Bluetooth. laserlog shows this way itself on an iPhone, with a button that copies the address.

## Getting started

1. Switch on Bluetooth on the laser. Close the manufacturer's app, so the laser is free.
2. Open [laserlog](https://app.laserlog.de/) in Chrome or Edge and press **Connect laser**.
3. Choose your laser in the list of the browser. Do not pair it in the system settings beforehand; the browser connects it by itself.
4. Measure right away, with the button on the laser or with **Measure** in laserlog. The values land under **Quick measure**, where you assign them to a survey later. Or create a project first, open a survey and enter a room.
5. Tick two values for area and perimeter, three for volume.
6. **Import and export** copies the list as a table or downloads a CSV file.

## The laser is not found

Go through these steps one after another. Each one rules out a cause.

1. **Browser:** Use Chrome or Edge. In the **Workbench**, the *Diagnostics* card shows whether *Web Bluetooth* is available and Bluetooth is switched on.
2. **Laser free:** Close the manufacturer app on every phone and tablet nearby. A laser accepts only one connection at a time.
3. **Bluetooth on the laser:** Many lasers switch Bluetooth off after a while. Switch it on again right before you connect.
4. **Not paired in the system:** If the laser is paired in the system settings, remove it there and try again.
5. **Laser supported?** Check [Devices](concept/03-devices.md). If your laser is not listed, laserlog cannot understand it yet, but you can help.
6. **Narrow it down** in the Workbench, under *Laser not found?*:
    1. **Switch on the laser** and its Bluetooth.
    2. **Make it free:** no manufacturer app open, not paired in the system settings.
    3. Press **Narrow it down**. The browser now shows *every* Bluetooth device nearby.
    4. **Find your laser:** watch the signal strength where the browser shows it. Hold the laser right next to your phone or computer, then step a few metres away. The entry whose signal follows is your laser. Or switch Bluetooth on the laser off for a moment: its entry disappears.
    5. **Choose it and connect.** laserlog reads which services and characteristics it offers.
    6. **Measure:** for 30 seconds laserlog records what the laser sends. Measure a few times and note the values on the display.

    Your laser does **not** appear in the list at all: it probably uses old *Bluetooth Classic*, which browsers cannot reach, or Bluetooth on the laser is off.

    Why no Bluetooth address (MAC)? Browsers do not give it to web pages, on purpose: it would identify a device across all websites. Instead you find the laser by its signal strength, as above.

## Connect the laser by itself

laserlog can connect the laser you used last as soon as it is switched on, without the chooser: **Workbench → Your devices → Connect a known laser by itself**. The browser has to remember lasers for that. In Chrome and Edge (computer and Android) this is still an experiment you switch on once:

1. Open a new tab.
2. Copy this address into the address bar and press Enter (web pages may not link it):
   `chrome://flags/#enable-web-bluetooth-new-permissions-backend`
3. At the entry **Use the new permissions backend for Web Bluetooth** choose **Enabled** on the right.
4. Restart the browser with the button at the bottom.
5. Connect the laser once more in laserlog, then switch on **Connect a known laser by itself**.

From then on laserlog waits for the laser when it opens; the laser entry on the left says "Waiting for …" until it shows up. The Workbench says when the browser cannot do it.

## Report a problem

In the Workbench, the *Diagnostics* card has links under **Report a problem**:

- **My laser is not supported** opens the device template on GitHub.
- **Something else does not work** opens the problem template.

Both open a new GitHub issue with the diagnostics report already filled in. You only add brand, model, the values from the display and what happened. You can also press **Copy report** and paste the report anywhere.

The report contains the browser, the device name, the services and the frames the laser sent. It contains **no** Bluetooth address, **no** serial number and **not** your measurements list. Please check it before you send it anyway.

Without a GitHub account, use **Send by e-mail** in the Workbench: it opens your mail program with the report addressed to devices@laserlog.de.
