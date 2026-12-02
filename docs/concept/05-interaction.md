# Layout and interaction

laserlog follows the same layout as Ablago and DomusVox: a header on every page and three columns below. On a phone the columns become screens you move through.

## Header

| Left | Middle | Right |
| --- | --- | --- |
| Logo, then the switch **Measure** · **Workbench** | **Search** across projects, surveys, rooms and notes | Laser status, **menu** with import and export |

- **Measure** is everyday work: projects, surveys and the survey itself.
- **Workbench** holds the set-up: devices, units, language and display, backup and restore, sample project.
- The header also shows **problems**: when dimensions do not fit together, a red line explains what is wrong ("Wall top: 4.36 + 3.45 ≠ 7.83 measured"). Tapping it jumps to the value.
- A **new version** announces itself in a bar below the header with the button "Reload page", so nobody needs a forced reload (as in Ablago and DomusVox). The page looks when it opens, every five minutes and when it comes back into view. Measurements stay.

## Workbench

- **Find a device**: search for lasers nearby, connect, see name, battery and firmware where the device tells them.
- **Contribute a device**: record what an unknown laser sends and turn it into a ready-made GitHub issue.
- **Report a problem or a wish** on GitHub, with the app version, browser and device filled in (and nothing personal).
- **Settings**: export and import them as a file.
- **Projects**: export and import single projects or everything.
- **Your data**: storage used, backup and restore, delete with undo.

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

The columns behave as in Ablago: a grip on each dividing line drags the width, a short click collapses the column into a labelled tab at the edge, a click on the tab opens it again. Arrow keys move a focused grip, Home restores the default width; widths are kept on the device. On a phone one column at a time: the survey first, "‹ Project" leads to its surveys, "‹ Projects" to all projects.

The Workbench uses the same columns: its areas on the left (devices and diagnostics, your data, about), the chosen area on the right.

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
