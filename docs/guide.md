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

**New here? A short tour** is the first tile on the start page: it shows where everything is and what happens when you connect the laser. You can take it again at any time: **Tour** on the start page, or the [tour link](https://app.laserlog.de/#tour) itself. The first room and the first shape explain themselves once with a short tour of their own.


1. Switch on Bluetooth on the laser. Close the manufacturer's app, so the laser is free.
2. Open [laserlog](https://app.laserlog.de/) in Chrome or Edge and press **Connect laser**.
3. Choose your laser in the list of the browser. Do not pair it in the system settings beforehand; the browser connects it by itself.
4. Measure right away, with the button on the laser or with **Measure** in laserlog. The values land under **Quick measure**, where you assign them to a room later. Or create a project first: laserlog asks for its name and straight away for the first room, with its rough size.
5. Tick two values for area and perimeter, three for volume.
6. **Import and export** copies the list as a table or downloads a CSV file.

## Sketch a room

A room opens as a **sketch**, a floor plan. If you gave it a rough size, the shape you draw takes that size; with one number that is the longest side. **Full screen** shows only the drawing, the pieces and one line for the next value; ✕ ends it. **Show as: List** shows the same values as a list, for instance with a screen reader.

1. **Draw roughly.** Once round the room with a finger or the mouse. laserlog finds the corners, makes nearly square corners square and closes the room. Walls drawn clearly slanted stay slanted. **Draw an example** shows how it works.
2. **Doors and windows:** drag them from *Drag onto a wall* onto a wall. The wall lights up and the opening shows in place while you drag. A tap puts it on the chosen wall. Afterwards slide it along the wall; tap it to remove it (Undo brings it back). A **shaft** (a duct or projection in the wall) goes the same way: it splits the wall and adds its width and depth as values to measure.
3. **Measure value by value.** Tap a value, then measure with the laser or type it in. laserlog goes on to the next open value, round the room, and zooms there. On a phone, **Take** is the Enter key: the iPhone number pad has none, and the keyboard stays open for the next value. **Show all** shows the whole room again. Two fingers or the mouse wheel zoom, one finger on an empty spot moves the plan.
4. **Can't reach it?** next to the chosen value offers the ways that fit: measure in parts, across the diagonal, the opposite wall, indirectly (Pythagoras), or estimate it for now.
5. **Check.** When every open value is there, laserlog leads you through the calculated ones as checks. A check does not move the plan; it shows the deviation: within the tolerance yellow (±), beyond it red (!), with the deviation in cm above the plan. Set the tolerance in the **Workbench** under *Settings*, *Checking sketches*.

6. **Windows and doors in detail:** tap one, then **Measure … in detail**. It shows from the front, with reveal, frame and glass in width and height, sill height, lintel (straight, segmental or round arch), reveal depth and window board; for a door the reveal, the frame outside, the clear opening and the wall thickness. The chosen value lights up in the view. Glass not smaller than the frame, or a frame not smaller than the reveal, turns red.
7. **On to openPlan3D:** **Open in openPlan3D** takes the room there to plan on in 2D and 3D. The room travels in the link only; nothing is uploaded. **Save as openPlan3D file** gives the same as a file. The full sketch with every value is in the laserlog file (Workbench, *Your data*).

## A project at a glance

Tap a project: its overview shows all rooms, the plan of the whole flat as far as the rooms are joined, which door leads where, and **Export** for the whole project or one room, as a table (CSV), as a laserlog file or straight into openPlan3D.

## Put rooms together into a flat

Add every room to the same project and measure it there. Then join them door by door; laserlog never snaps rooms together by their walls.

1. Tap a door, then **Where does door … lead?** It lists the other rooms of the project with a small plan and their numbered doors, free or already joined. Pick the same door there, or **Outside** or **Don't know yet**.
2. The rooms are put together at once: the other room is turned and moved until its door faces this one, with the wall in between (the wall thickness measured at the door, else 12 cm). Nothing about the position is stored, so a room follows by itself when one of its values changes.
3. The joined rooms show faintly around the open one, with name and area; tap one to open it, or use **Go to …** at the door. **Show all** shows the whole flat. Below the plan: the joined area and the number of rooms.
4. Measuring the width of a joined door measures it in both rooms. If one room lies inside another, or two doors of a ring of rooms do not meet, laserlog says so above the plan: a value or a door does not fit yet.
5. **Open in openPlan3D** and the file then take the whole flat, a shared door only once.

States of a value: ✓ measured · ≈ estimated from the sketch · [ ] calculated · ± measured, small deviation · ! does not fit.

## When the laser does not measure

A laser measures the light its dot sends back. If too little or the wrong light comes back, it shows an error or a value that is off. The cause is almost always the surface, the light or the angle. Your laser's own manual has the details; these hints apply to most devices.

- **Dark or matte surfaces** (black, dark blue or green, felt, insulation) send little light back, and the range drops. Hold a target plate or a sheet of white paper at the point you aim at.
- **Glass, mirrors, polished metal, glossy tiles, water:** the dot passes through or bounces off, so the laser measures something behind or beside it. Put a sheet of paper or tape flat on the surface, or aim at the frame.
- **Rough surfaces** (roughcast, natural stone) give an average over the dot. Aim at a smooth spot or use the target plate.
- **Bright sunlight** hides the dot and shortens the range. Shade the target, measure from the other side, or use a target plate; laser viewing glasses help you see the dot.
- **Slanted surfaces:** aim as square to the surface as you can. A very flat angle sends little light back.
- **Long distances:** use a target plate and rest the laser on something firm, a tripod if you have one. Do not move it while it measures.
- **Outside corners and edges:** the dot falls off the edge. Hold a board or a book flush with the edge and aim at that.
- **Where it measures from:** check the reference point on the laser (usually the back edge). A value too short or too long by the length of the device means the wrong reference.
- **Something in the way:** a curtain, a plant or your hand at the lens is enough. Keep the beam and both lenses clear; warm air rising from a radiator can also unsettle the value.

Still odd? Measure a known length, such as a folding rule laid on the floor, a few times. If the laser is off there too, check it as its manual describes.

Sources: [Bosch GLM 50 C manual](https://www.bosch-professional.com/lb/en/services/downloads/user-manuals/200356428/en-GB/5617274891.html), Bosch GLM 80 manual ("Influences on the measuring range"), Hilti PD 40 manual ("Measuring with the aid of target objects"). laserlog is not affiliated with any manufacturer.

## The laser is not found

Go through these steps one after another. Each one rules out a cause.

1. **Browser:** Use Chrome or Edge. In the **Workbench**, the *Diagnostics* card shows whether *Web Bluetooth* is available and Bluetooth is switched on.
2. **Android: let Chrome search:** If Chrome says while pairing that it needs permission to look for nearby devices, tap *Update permissions* and allow **Nearby devices** (on older Android this is **Location**). To set it for good, go to *Settings → Apps → Chrome → Permissions*. Bluetooth on the phone or tablet must be on too. After that, Android often lists the laser without its name, as *Unknown or unsupported device*. The list only shows devices that match a supported laser; choose it and tap *Pair*.
3. **Laser free:** Close the manufacturer app on every phone and tablet nearby. A laser accepts only one connection at a time.
4. **Bluetooth on the laser:** Many lasers switch Bluetooth off after a while. Switch it on again right before you connect.
5. **Not paired in the system:** If the laser is paired in the system settings, remove it there and try again.
6. **Laser supported?** Check [Devices](concept/03-devices.md). If your laser is not listed, laserlog cannot understand it yet, but you can help.
7. **Narrow it down** in the Workbench, under *Laser not found?*:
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

The report names the version of laserlog you use: its date and commit. You also find them under **Workbench → About laserlog**; the commit links to exactly that state of the code on GitHub.

The report contains the browser, the device name, the services and the frames the laser sent. It contains **no** Bluetooth address, **no** serial number and **not** your measurements list. Please check it before you send it anyway.

Without a GitHub account, use **Send by e-mail** in the Workbench: it opens your mail program with the report addressed to devices@laserlog.de.
