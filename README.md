<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo/laserlog-wordmark-dark.svg"><img src="docs/assets/logo/laserlog-wordmark.svg" alt="laserlog" width="260"></picture></p>

**Free web app for Bluetooth laser distance meters.** Measure with your laser, collect the values by room, add notes, calculate area and volume, copy or export as CSV. No app to install, no account, no subscription, no upload.

**[Open laserlog](https://app.laserlog.de/)** · [Docs](https://app.laserlog.de/help/) · [Deutsch](https://app.laserlog.de/help/de/)

## Works with

- **Bosch** laser meters with Bluetooth, e.g. Universal Distance 50C, PLR 30 C / 50 C, GLM 50 C, GLM 100 C
- Leica DISTO, Huepar and others are planned, see [Devices](docs/concept/03-devices.md). Your laser is missing? [Tell us](https://github.com/motom001/laserlog/issues/new?template=2-device.yml).

Needs **Chrome or Edge** on Android, Windows, macOS, Linux or ChromeOS. Safari on iPhone/iPad has no Web Bluetooth; you can still type values in.

laserlog is not affiliated with Bosch, Leica or any other manufacturer.

## Develop

```sh
npm ci
npm run dev        # app on http://localhost:5173
npm run lint       # oxlint; size and complexity limits are warnings
npm test           # unit tests (protocol, calculations, export, texts)
npm run test:e2e   # browser tests with a simulated laser and an accessibility check
```

- `src/laser/`: the reusable Bluetooth module, free of app code. One adapter per device family.
- `src/sketch/`: the room sketch model (`sketch.ts` gathers room, review, record, openings, shafts, guide, sanitize), free of app code.
- `src/app/`: the web app (TypeScript, no framework). `app.ts` holds the shared state, one module per part (laser, measurements, nav, projects, start, workbench, survey view), started by `main.ts`; the room sketch is `sketchview.ts` with its parts `sketch*.ts`, which share `sketchctx.ts`; the texts are in `lang/`, one file per language.
- `docs/`: concept and website (MkDocs, English and German).

## Deutsch

laserlog ist eine kostenlose Web-App für Laser-Entfernungsmesser mit Bluetooth: messen, nach Raum sammeln, Notizen, Fläche und Volumen, Kopieren und CSV. Ohne Installation, ohne Konto, die Daten bleiben auf deinem Gerät. [Zur Doku auf Deutsch](https://app.laserlog.de/help/de/). Unterstützen kannst du das Projekt freiwillig über [GitHub Sponsors](https://github.com/sponsors/motom001).

## Support

laserlog is and remains free to use. If you would like to support development voluntarily, you can do so via [GitHub Sponsors](https://github.com/sponsors/motom001), once or monthly, with an amount of your choice. In the app, the note appears only in the workbench.

## Licence

Apache-2.0, see [LICENSE](LICENSE). The Bosch adapter builds on MIT-licensed work by Janosch Tepesch, see [NOTICE](NOTICE).
