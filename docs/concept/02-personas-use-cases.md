# Personas and use cases

Every issue names at least one persona. Use cases are written as *"As <persona>, I want <...>, so that I <...>"*.

## Personas

| Persona | Who | What matters |
| --- | --- | --- |
| **Mara**, the resident | Not into IT, German only. Measures for a new sofa, curtains or a wardrobe. | Nothing to install, no account, plain words. |
| **Hannah**, the craftswoman | Painter with her own small business. Measures rooms for quotes, on an Android phone, often with gloves. | Fast, big buttons, values per room straight into her spreadsheet. |
| **Viktor**, the landlord | Lets two flats. Needs the living space per room for listings and the service charge statement. | Correct areas, sums per room, a clean export. |
| **Ben**, the tinkerer | Builds a digital twin of his house with DomusVox and openPlan3D. | Precise values that he can hand over to his floor plan. |
| **Renate**, 68 | Bought a laser at the hardware store; the manufacturer app wants a subscription. | Large text, few steps, nothing that breaks. |
| **Jonas**, who is blind | Uses a screen reader on his phone. | Every measurement is announced, every control has a name. |
| **Sam**, with another laser | Owns a Leica DISTO, not a Bosch. | Wants laserlog to support it and is happy to help with a recording. |
| **Pia**, the contributor | Developer who wants to add a device family. | Clear adapter interface, test frames, a reviewable pull request. |

## Use cases

| ID | Persona | Use case | Milestone | State |
| --- | --- | --- | --- | --- |
| M1 | Mara | As Mara, I want to open a web page and connect my laser, so that I do not have to install an app or create an account. | First measure | done |
| M2 | Hannah | As Hannah, I want every press of the laser button to land in a list, so that I can measure a room without touching the phone. | First measure | done |
| M3 | Hannah | As Hannah, I want to set the room once and add short notes, so that I know later which value was the width of the kitchen. | First measure | done |
| M4 | Hannah, Viktor | As Hannah, I want to copy the list into my spreadsheet or download a CSV, so that I can write the quote at my desk. | First measure | done |
| M5 | Viktor | As Viktor, I want to tick two values and see the area and perimeter, three values and see the volume, so that I need no calculator. | First measure | done |
| M6 | Renate | As Renate, I want to type a value by hand when Bluetooth is not available, so that I can still use the list on my iPad. | First measure | done |
| M7 | Jonas | As Jonas, I want my screen reader to announce each new measurement, so that I can measure without looking. | First measure | done |
| M8 | Sam | As Sam, I want laserlog to work with my Leica DISTO, so that I do not depend on Leica's app. | Every laser | open |
| M9 | Sam, Pia | As Sam, I want to record what my unknown laser sends and share it, so that someone can add support for it. | Every laser | open |
| M10 | Hannah | As Hannah, I want wall areas minus doors and windows, so that I can order the right amount of paint. | Room by room | open |
| M11 | Viktor | As Viktor, I want the living space per room and in total, so that I can fill in the listing correctly. | Room by room | open |
| M13 | Hannah | As Hannah, I want to install laserlog on my home screen and use it offline in a cellar, so that I can measure without mobile data. | Room by room | open |
| M14 | Ben | As Ben, I want to send measured lengths to DomusVox or openPlan3D, so that my floor plan gets real dimensions. | Room by room | in progress (#51, #52) |
| M15 | Pia | As Pia, I want to import the Bluetooth module as a package, so that my own app can talk to laser meters. | Later | open |
| M16 | Hannah | As Hannah, I want projects and several surveys per project, so that each customer and each room has its place. | Sketch and check | open |
| M17 | Hannah | As Hannah, I want to sketch a room roughly with my finger and get a clean outline with right angles, so that I do not draw like an architect on site. | Sketch and check | open |
| M18 | Hannah | As Hannah, I want to drag doors and windows onto walls, so that the dimension chains include them. | Sketch and check | open |
| M19 | Hannah | As Hannah, I want to tap a dimension and then measure it with the laser, so that every value lands in the right place and gets a tick. | Sketch and check | open |
| M20 | Viktor | As Viktor, I want contradicting dimensions marked in red with an explanation, so that I measure again before I leave the flat. | Sketch and check | open |
| M21 | Mara | As Mara, I want to zoom with two fingers or the mouse wheel, so that I can read small dimensions. | Sketch and check | open |
| M22 | Hannah | As Hannah, I want to search projects, rooms and notes, so that I find last year's job quickly. | Sketch and check | open |
| M23 | Sam | As Sam, I want the workbench to find my laser and help me contribute an unknown one, so that support for it can be added. | Every laser | open |
| M24 | Renate | As Renate, I want to report a problem or a wish from the app, so that I do not need to know how GitHub works. | Every laser | open |
| M25 | Viktor | As Viktor, I want to export and import everything (projects, settings) in common formats, so that my data is never locked in. | Room by room | open |
| M26 | Ben | As Ben, I want to open a sketched room in openPlan3D, in 2D and 3D, so that I can keep planning there. | Later | open |
| M27 | Hannah | As Hannah, I want the measure being taken to stand out in the sketch, from start to end, so that I know where to put the laser even when many measures are close together. | Room by room | open |
| M28 | Hannah | As Hannah, I want to set a shaft or projection into a wall while measuring and measure it right away, so that I do not have to draw the room again. | Room by room | open |
| M29 | Viktor | As Viktor, I want to measure each room as its own survey and then say which door in the next room is the same door, so that laserlog puts the rooms together into one flat. | Room by room | open |
