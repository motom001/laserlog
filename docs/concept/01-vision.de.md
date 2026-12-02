# Zielbild

> **Mit jedem Bluetooth-Laser messen, in jedem Browser, ohne Konto.**

Laser-Entfernungsmesser mit Bluetooth sind günstig und weit verbreitet. Die mitgelieferten Apps sind es nicht: Viele verlangen ein Konto, sperren Export oder Raumskizzen hinter einem Abo, verbieten Bildschirmfotos oder laufen nur auf einer Handy-Plattform. Wer einfach nur seine Zahlen in einer Liste haben will, bleibt allein.

laserlog ist das kleine, freie Werkzeug genau dafür: verbinden, messen, sammeln, rechnen, exportieren.

## Grundsätze

1. **Frei und offen.** Apache-2.0, keine Bezahlstufe, keine Werbung.
2. **Kein Konto, keine Cloud.** Messungen bleiben im Browser auf deinem Gerät. Es wird nichts hochgeladen, es gibt kein Tracking.
3. **Herstellerneutral.** Ein Adapter pro Gerätefamilie. Bosch ist der erste, Leica, Huepar und weitere folgen. Markennamen beschreiben nur die Verträglichkeit („funktioniert mit …“).
4. **Einfach Web.** Eine schlichte Webseite auf GitHub Pages, nichts zu installieren. Lässt sich auf den Startbildschirm legen und funktioniert später auch offline.
5. **Barrierearm.** Große Schaltflächen auch mit Handschuhen, guter Kontrast hell und dunkel, jede Messung wird dem Screenreader angesagt, Deutsch und Englisch von Anfang an.
6. **Klein und wiederverwendbar.** Der Bluetooth-Teil ist ein winziges Modul ohne Framework (`src/laser`), das andere Projekte nutzen können, etwa [DomusVox](https://github.com/motom001/domusvox) beim Rundgang durchs Zuhause.
7. **Release early, release often.** Jeder Merge auf `main` geht live.

## Was laserlog nicht wird

- Kein Grundriss-Editor. Für Pläne gibt es [openPlan3D](https://github.com/motom001/openPlan3D) oder DomusVox; laserlog kann Werte übergeben.
- Keine Cloud-Synchronisation und keine Benutzerkonten.
- Kein Ersatz für Kalibrier- oder Firmware-Werkzeuge der Hersteller.

## Meilensteine

| Meilenstein | Ziel |
| --- | --- |
| **First measure** | Bosch-Laser, Liste nach Raum, Notizen, Fläche/Volumen, Kopieren und CSV, Deutsch und Englisch |
| **Every laser** | Leica DISTO, Huepar und weitere; eine Seite, die unbekannte Geräte mitschneidet, damit Leute sie beisteuern können |
| **Room by room** | Mehrere Listen (Projekte), Wandfläche abzüglich Öffnungen, Wohnfläche je Raum, offline und installierbar |
| **Later** | Übergabe an DomusVox und openPlan3D, das Bluetooth-Modul als npm-Paket |
