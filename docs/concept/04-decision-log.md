# Decision log

| ID | Date | Decision | Why |
| --- | --- | --- | --- |
| L1 | 2026-12-02 | The project is called **laserlog**, always lower case. | Short, says what it does, names no brand. |
| L2 | 2026-12-02 | A plain web app (TypeScript, Vite, no framework) on GitHub Pages. No native apps. | Nothing to install; Web Bluetooth covers Android and desktop. |
| L3 | 2026-12-02 | Vendor-neutral: one adapter per device family. Brand names only as "works with ...". | The market has at least ten brands; Bosch is only the start. |
| L4 | 2026-12-02 | Measurements are stored only in the browser (localStorage). No accounts, no server, no tracking. | Privacy and zero running costs. |
| L5 | 2026-12-02 | Apache-2.0. The Bosch adapter builds on MIT-licensed work by Janosch Tepesch; the notice is kept in `NOTICE`. | Same licence as DomusVox; credit where it is due. |
| L6 | 2026-12-02 | The Bluetooth module (`src/laser`) has no dependencies on the app, so DomusVox and others can reuse it. | One implementation for all projects. |
| L7 | 2026-12-02 | English is the base language; German is the first translation. | Same rule as DomusVox. |
| L8 | 2026-12-02 | Same look and feel as Ablago and DomusVox: Ablago's colour tokens and building blocks (button, field, menu, expander, result at the button, display choices) with DomusVox's English names, and the shared rules (one filled main button, links go somewhere, buttons act, undo instead of dialogs, feedback where you pressed). | People switch between the three apps; the same element must mean the same thing. Calm, nothing alarming. |
| L9 | 2026-12-02 | Layout like Ablago: header bar with Measure · Workbench, search and menus; three columns projects, surveys, survey. | Same expectations as in Ablago and DomusVox. |
| L10 | 2026-12-02 | Rooms are sketched by hand, recognised as shapes (90° by default) and stored in the openPlan3D format; laserlog's own view is for measuring and checking, openPlan3D shows 2D and 3D. | Reuse openPlan3D instead of building a second plan editor. |
| L11 | 2026-12-02 | All data can be exported and imported in every common format. | Complete openness; nobody is locked in. |
| L12 | 2026-12-02 | Where Ablago and DomusVox differ, Ablago wins: framed area tabs, menus as plain rows (a sheet from the bottom on phones), appearance Automatic · Light · Dark · High contrast and text size Small · Normal · Large, high contrast light as in Ablago, delete with undo as a normal button (Ablago principle 5). The differences in DomusVox are listed in motom001/domusvox#272. | One scheme across all apps of the same developer; Ablago is the original the others follow. |
| L13 | 2026-12-02 | Measure and Workbench use Ablago's three columns ("Dreiteilung", `src/app/columns.ts`): grips on the dividing lines to drag the width or collapse a column with a short click, a labelled tab to open it again, arrow keys and Home on the grip, widths kept per device; on a phone one column at a time with a way back. Measure: projects, surveys, survey. Workbench: areas, the area (no middle column until an area has a list). | The same hands work in Ablago and laserlog; taken over, not reinvented. |
| L14 | 2026-12-02 | The website lives at **https://laserlog.de/** (app at `/`, docs at `/docs/`), still built and hosted by GitHub Pages. The old address redirects there. | A short address people can remember and type on a phone. Data stays per browser and address, so measurements saved under the old address are not carried over. |
