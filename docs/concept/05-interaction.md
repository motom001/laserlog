# Layout and interaction

laserlog follows the same layout as Ablago and DomusVox: a header on every page and three columns below. On a phone the columns become screens you move through.

## Header

| Left | Middle | Right |
| --- | --- | --- |
| Logo, then the switch **Measure** · **Workbench** | **Search** across projects, rooms and notes | Laser status and **Help** |

- **Measure** is everyday work: projects, their rooms and the room itself.
- **Workbench** holds the set-up: devices, **Settings** (language, unit, appearance, text size; later more, such as the measuring tolerance), **Your data** with export and import (CSV, laserlog file), sample project.
- **Measure** · **Workbench** is one switch (Ablago's segmented button): one frame, the chosen side filled and outlined.
- **No menu at the top right**, only **Help**. Settings, import and export are set-up and live in the Workbench. *Copy as table* sits below a room's list, where its measurements are.
- **On a phone** the header is one line: logo, the switch and Help.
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
| laserlog JSON | Everything, lossless: projects, rooms, sketches, measurements, settings. Import restores it exactly. |
| CSV | Measurements as a table (room, note, length, state, time). |
| openPlan3D project | Sketched rooms with walls, doors and windows. |
| SVG and PDF | The room sketch with its dimensions, for printing and quotes. |
| DXF | The sketch for CAD programs. |

## Three columns in Measure

| Left: projects | Middle: rooms | Right: the room |
| --- | --- | --- |
| Create, rename, archive projects (e.g. one per customer or per flat). | The rooms of the selected project, with state: how many values are measured, any problems. | The room itself: a quick **list** of measurements, or a **sketch** with dimension chains. |

The columns behave as in Ablago: a grip on each dividing line drags the width, a short click collapses the column into a labelled tab at the edge, a click on the tab opens it again. Arrow keys move a focused grip, Home restores the default width; widths are kept on the device. On a phone one column at a time: the start page first; "☰ Navigation" leads to the list, where the open project shows its rooms below it as a tree; in a room "‹ Project" leads there. Side by side the open project's rooms stand below it in the left column too. A room was called a "survey" until the second hands-on test (2.12., L22); the data keep that name.

The Workbench uses the same columns: its areas on the left (devices and diagnostics, your data, about), the chosen area on the right.

## Start and Quick measure

Above the projects, the left column has two entries, as Ablago has "Start" and "New post" above its views:

- **Start** is where laserlog opens. As Ablago's start page it spans the middle and the right column, without a heading (L22). Ways in come first: "New here? A short tour" always first and highlighted until the tour was taken once, connect the laser, "Create a first project" (later "+ New project") and, while nothing is made yet, "Try it without a laser" with a sample flat. On the first visit a box offers text size and look right there (buttons when wide, a select on a phone). Once something is measured, four tiles with one number each follow (laser, Quick measure, projects, measured today; the whole tile is a link) and the rooms measured last. A reading that arrives on the start page goes to Quick measure, which opens.
- **Quick measure** is for measuring without a project, like Ablago's inbox for new post. The values collect there; choose some (or none for all), pick a room and press "Assign", with undo right there. In the CSV export they stand under "Quick measure".

## The project overview

A tap on a project opens its overview (#49): "Export project" and "Edit project" at the top; the plan of the whole flat, with the rooms joined door to door as far as their doors say (#37) and the others beside them, with one sentence on how to join rooms; which door of which room leads where; and the rooms as tiles with their rough size, "Open" and "Export". Export asks for the format, each with one sentence on what it is good for: table (CSV), laserlog file (JSON), open in openPlan3D; PDF and image follow with the printable sketch (#13). Side by side a second tap on the open project folds its rooms away.

## Tours

As in Ablago a tour lights its place and dims the rest, but its card is unmistakable (L22): inverted colours with an accent ring, "🧭 Tour" at the top, round buttons, and it never covers its place. The start tour opens from its tile on the start page (on a phone first the navigation, then the laser, allowing Bluetooth and choosing the laser with small pictures of what the browser shows, projects and rooms). The first room explains itself once (drawing, sketch or list, edit room, full screen, draw example), and so does the first shape (fits or draw again, pieces, tapping for details, measuring, the project when done). Before the first connection two short pages say what the browser will ask.

## Create, edit and delete projects and rooms

"+ Project" stands at the height of the heading "Projects". A new project and a new room open a small dialog with the name and suggestions to tap; a room asks for its rough size first (length × width, optional; one number is the longest side), and Enter goes from field to field, so the size is never skipped unseen behind a phone keyboard. After the first project laserlog asks for the first room straight away. "⋯" behind each entry offers Edit, "+ Room" (for a project) and Delete; "Edit room" stands in words above the room. A description only appears when editing, together with Delete. On a touch screen an entry can also be swiped: a project to the left deletes it, to the right adds a room to it; a room to the left deletes it. The action shows behind the entry while it moves and only happens past a third of its width. A short tip below the list explains this until the first swipe. Ablago has no swipe gestures; they are new in laserlog, and every one of them has its button. What is deleted comes back with Undo in the list, where the entry stood, never with an "Are you sure?".

## Sketch a room

1. **Draw roughly** with finger or mouse, once round the room. laserlog finds the corners, makes nearly right angles 90°, keeps clearly slanted walls slanted and closes the room ("Recognised: L shape").
2. **Add doors and windows** by dragging them from the strip "Drag onto a wall" above the plan (or tap: they go into the chosen wall). The target wall lights up while dragging. They slide along the wall afterwards; Undo brings a removed one back.
3. laserlog draws **dimension chains** for every wall, opening and offset, like a hand-made measuring sketch. No value hides another.
4. **Tap a value, then measure** with the laser, or type it. The sketch follows every value. Then laserlog **guides** to the next one, walking round the room (the wall, its gaps and openings, the next wall), then the room height, and glides the view there; the zoom stays as it is.
5. When all values are there, guidance continues with the calculated ones as **checks**. A check does not move the sketch; it shows the deviation.
6. **Can't reach it?** next to a chosen value offers only the ways that fit: measure in parts, via the diagonal, the opposite wall, indirectly (Pythagoras), or estimate for now.
7. **Windows and doors in detail**: reveal, frame and glass (window) or reveal, outer frame and clear size (door), sill, lintel (straight, segmental, round arch), reveal depth and window ledge, shown in a front view.
8. **Pinch to zoom** and pan with two fingers; mouse wheel and drag on desktop; "− Show all +" as in DomusVox.

## States of a dimension

| Look | Meaning |
| --- | --- |
| **✓ 4.36**, green | Measured with the laser (or typed and confirmed). |
| **≈ 3.35**, grey | Estimated from the sketch, not measured yet. |
| **[2.51]**, grey in brackets | Calculated from other values (e.g. wall minus window and offsets). |
| **± 4.37**, yellow | Measured, but off by no more than the tolerance (likely measuring inaccuracy). The header names the deviation in cm. |
| **! 7.83**, red | Does not fit the other values beyond the tolerance. The header explains why and by how many cm. |

The tolerance (0.5 to 3 cm, optionally 1 mm more per metre) and whether checks are asked for are settings in the Workbench.

Colour is never the only signal: every state also has its symbol, and screen readers announce it ("4.36 metres, measured").

## Plans and 3D with openPlan3D

A sketched room is stored in laserlog's own data and handed to openPlan3D in its handoff format (version 1): walls on their centre lines (laserlog measures surface to surface), doors, windows with their sill, the room height. **Open in openPlan3D** works without a server, as in DomusVox (the plan travels after the `#` of a link); the embedding mode can follow once openPlan3D is hosted alongside.
