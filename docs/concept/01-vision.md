# Vision

> **Measure with any Bluetooth laser, in any browser, without an account.**

Laser distance meters with Bluetooth are cheap and common. The apps that come with them are not: many need an account, lock exports or room sketches behind a subscription, block screenshots or only run on one phone platform. People who simply want their numbers in a list are left alone.

laserlog is the small, free tool for exactly that job: connect, measure, collect, calculate, export.

## Principles

1. **Free and open.** Apache-2.0, no paid tier, no ads.
2. **No account, no cloud.** Measurements stay in the browser on your device. Nothing is uploaded; there is no tracking.
3. **Vendor-neutral.** One adapter per device family. Bosch is the first, Leica, Huepar and others follow. Brand names only describe compatibility ("works with ...").
4. **Open the web.** A plain web page on GitHub Pages; nothing to install. Can be added to the home screen and works offline later.
5. **Accessible.** Big targets for gloved hands, high contrast in light and dark, every measurement is announced to screen readers, German and English from day one.
6. **Small and reusable.** The Bluetooth part is a tiny, framework-free module (`src/laser`) that other projects can use, for example [DomusVox](https://github.com/motom001/domusvox) when you walk through your home.
7. **Release early, release often.** Every merge to `main` goes live.

## What laserlog will not become

- No floor plan editor. For plans use [openPlan3D](https://github.com/motom001/openPlan3D) or DomusVox; laserlog can hand values over.
- No cloud sync and no user accounts.
- No replacement for the manufacturer's calibration or firmware tools.

## Milestones

| Milestone | Goal |
| --- | --- |
| **First measure** | Bosch lasers, list by room, notes, area/volume, copy and CSV, German and English |
| **Every laser** | Leica DISTO, Huepar and more; a page that records unknown devices so people can contribute them |
| **Room by room** | Several lists (projects), wall area minus openings, living space per room, offline and installable |
| **Later** | Hand-over to DomusVox and openPlan3D, the Bluetooth module as an npm package |
