# laserlog

![laserlog](assets/logo/laserlog-wordmark.svg){ width="260" }

**Free web app for Bluetooth laser distance meters.** Measure with your laser, collect the values by room, add notes, calculate area and volume, and copy or export everything as CSV. No app to install, no account, no subscription. Your measurements stay on your device.

[Open the app](../){ .md-button .md-button--primary } [Source code](https://github.com/motom001/laserlog){ .md-button }

## What you need

- A laser distance meter with Bluetooth. Bosch models work today (for example Universal Distance 50C, PLR 30 C / 50 C, GLM 50 C, GLM 100 C). More brands follow, see [Devices](concept/03-devices.md).
- **Chrome or Edge** on Android, Windows, macOS, Linux or ChromeOS. Safari on iPhone and iPad does not support Web Bluetooth; there you can still type values in by hand.

## How it works

1. Open the app and press **Connect laser**. Close the manufacturer's app first so the laser is free.
2. Choose your laser in the browser's list.
3. Enter the room, then press the measure key on the laser device itself (not in the app). Every value lands in the list.
4. Tick two values for area and perimeter, three for volume.
5. **Copy** pastes into a spreadsheet, **Download CSV** gives you a file.

Stuck? The [help](guide.md) explains how laserlog works, how to start and what to do when the laser is not found.

## Concept

- [Vision](concept/01-vision.md): what laserlog is and what it will not become
- [Personas and use cases](concept/02-personas-use-cases.md): for whom we build what
- [Devices](concept/03-devices.md): supported lasers and what we know about their protocols
- [Layout and interaction](concept/05-interaction.md): header bar, projects, sketches, workbench, export
- [Decision log](concept/04-decision-log.md)

## Support the project

laserlog is and remains free. If you would like to support development voluntarily, you can do so via [GitHub Sponsors](https://github.com/sponsors/motom001), once or monthly, with an amount of your choice. In the app, the note appears only in the workbench.

laserlog is not affiliated with Bosch, Leica or any other manufacturer. Brand names are only used to say which devices work.
