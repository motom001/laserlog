# Layout and interaction

laserlog follows the same layout as Ablago and DomusVox: a header on every page and three columns below. On a phone the columns become screens you move through.

## Header

| Left | Middle | Right |
| --- | --- | --- |
| Logo, then the switch **Measure** · **Workbench** | **Search** across projects, surveys, rooms and notes | Laser status, **Help** and one **Menu** with import and export and the way to the settings |

- **Measure** is everyday work: projects, surveys and the survey itself.
- **Workbench** holds the set-up: devices, **Settings** (language, unit, appearance, text size; later more, such as the measuring tolerance), data with backup and restore, sample project.
- **Measure** · **Workbench** is one switch (Ablago's segmented button): one frame, the chosen side filled and outlined.
- **One menu** on every screen width: import and export and "Settings …", which leads to the settings in the Workbench. Things you set once do not sit next to things you do often.
- **On a phone** the header is one line, as in Ablago: logo, the switch and the **Menu** on the right. It opens as a sheet from the bottom and also holds help.
- The header also shows **problems**: when dimensions do not fit together, a red line explains what is wrong ("Wall top: 4.36 + 3.45 ≠ 7.83 measured"). Tapping it jumps to the value.
- A **new version** announces itself in a bar below the header with the button "Reload page", so nobody needs a forced reload (as in Ablago and DomusVox). The page looks when it opens, every five minutes and when it comes back into view. Measurements stay.

## Workbench

Four areas on the left, the chosen one on the right:

- **Your devices**: the lasers connected in this browser (name and family only, no Bluetooth address, no serial number), each with "Forget" and Undo. **Connect automatically**: where the browser can list lasers allowed before (`getDevices()` and `watchAdvertisements()`), laserlog waits for the last laser when it opens and connects without the chooser. Where it cannot, the switch is off and says so honestly (in Chrome and Edge behind the flag "Web Bluetooth new permissions backend").
- **Your data**: name or company and logo for exports later; export and import of everything as one laserlog JSON file (loading replaces, Undo brings it back); delete all measurements with Undo.
- **Diagnostics**: what laserlog knows about browser and laser, the log, "Laser not found?" step by step, and a ready-made GitHub issue (nothing personal).
- **About laserlog**: documentation, source code, support.

## Export and import

Complete openness: everything can leave laserlog and come back.

| Format | Contains |
| --- | --- |
| laserlog JSON | Everything, lossless: projects, surveys, sketches, measurements, settings. Import restores it exactly. |
| CSV | Measurements as a table (room, note, length, state, time). |
| openPlan3D project | Sketched rooms with walls, doors and windows. |
| SVG and PDF | The survey sketch with its dimensions, for printing and quotes. |
| DXF | The sketch for CAD programs. |

## Three columns in Measure

| Left: projects | Middle: surveys | Right: the survey |
| --- | --- | --- |
| Create, rename, archive projects (e.g. one per customer or per flat). | The surveys of the selected project (e.g. one per room or floor), with state: how many values are measured, any problems. | The survey itself: a quick **list** of measurements, or a **sketch** with dimension chains. |

The columns behave as in Ablago: a grip on each dividing line drags the width, a short click collapses the column into a labelled tab at the edge, a click on the tab opens it again. Arrow keys move a focused grip, Home restores the default width; widths are kept on the device. On a phone one column at a time: the start page first; in a survey "‹ Project" leads to its surveys, "‹ Projects" to all projects.

The Workbench uses the same columns: its areas on the left (devices and diagnostics, your data, about), the chosen area on the right.

## Start and Quick measure

Above the projects, the left column has two entries, as Ablago has "Start" and "New post" above its views:

- **Start** is where laserlog opens. As Ablago's start page it spans the middle and the right column: the date, four tiles with one number each (laser, Quick measure, projects, measured today; the whole tile is a link) and the surveys measured last. The first time, while nothing is measured, ways in stand instead: connect the laser, create a first project, help, which lasers work. A reading that arrives on the start page goes to Quick measure, which opens.
- **Quick measure** is for measuring without a project, like Ablago's inbox for new post. The values collect there; choose some (or none for all), pick a survey and press "Assign", with undo right there. In the CSV export they stand under "Quick measure".

## Delete projects and surveys

"Delete" stands next to "Rename" in the head of a project and of a survey. On a touch screen an entry can also be swiped: a project to the left deletes it, to the right adds a survey to it; a survey to the left deletes it. The action shows behind the entry while it moves and only happens past a third of its width. A short tip below the list explains this until the first swipe. Ablago has no swipe gestures; they are new in laserlog, and every one of them has its button. What is deleted comes back with Undo in the list, where the entry stood, never with an "Are you sure?".

## Sketch a room

1. **Draw roughly** with finger or mouse. laserlog recognises lines and turns them into a room outline. Rooms usually have right angles, so angles snap to 90° unless the drawing clearly says otherwise; walls close into a polygon.
2. **Add doors and windows** by dragging them from a small palette onto a wall.
3. laserlog draws **dimension chains** for every wall, opening and offset, like a hand-made survey sketch.
4. **Tap a value, then measure** with the laser. The value is filled in and marked as measured.
5. **Pinch to zoom** and pan with two fingers; mouse wheel and drag on desktop.

## States of a dimension

| Look | Meaning |
| --- | --- |
| **✓ 4.36**, green | Measured with the laser (or typed and confirmed). |
| **≈ 3.35**, grey | Estimated from the sketch, not measured yet. |
| **[2.51]**, grey in brackets | Calculated from other values (e.g. wall minus window and offsets). |
| **! 7.83**, red | Does not fit the other values. The header explains why. |

Colour is never the only signal: every state also has its symbol, and screen readers announce it ("4.36 metres, measured").

## Plans and 3D with openPlan3D

A sketched room is stored in the openPlan3D project format (walls, doors, windows). laserlog's own view is made for measuring and checking; **Open in openPlan3D** shows the same room in openPlan3D, in 2D first, with 3D available. Changes come back to laserlog. This uses the embedding mode of the openPlan3D fork, the same as DomusVox.
