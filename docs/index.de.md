# laserlog

![laserlog](assets/logo/laserlog-wordmark.svg){ width="260" }

**Kostenlose Web-App für Laser-Entfernungsmesser mit Bluetooth.** Mit dem Laser messen, Werte nach Raum sammeln, Notizen dazuschreiben, Fläche und Volumen berechnen und alles kopieren oder als CSV exportieren. Keine App-Installation, kein Konto, kein Abo. Deine Messungen bleiben auf deinem Gerät.

[App öffnen](../../){ .md-button .md-button--primary } [Quellcode](https://github.com/motom001/laserlog){ .md-button }

## Was du brauchst

- Einen Laser-Entfernungsmesser mit Bluetooth. Bosch-Modelle funktionieren heute (z. B. Universal Distance 50C, PLR 30 C / 50 C, GLM 50 C, GLM 100 C). Weitere Marken folgen, siehe [Geräte](concept/03-devices.md).
- **Chrome oder Edge** auf Android, Windows, macOS, Linux oder ChromeOS. Safari auf iPhone und iPad kann kein Web Bluetooth; dort kannst du Werte von Hand eintippen.

## So geht's

1. App öffnen und **Laser verbinden** drücken. Vorher die Hersteller-App schließen, damit der Laser frei ist.
2. Den Laser in der Liste des Browsers auswählen.
3. Raum eintragen, dann mit der Messtaste am Laser-Gerät selbst messen (nicht in der App). Jeder Wert landet in der Liste.
4. Zwei Werte ankreuzen für Fläche und Umfang, drei für Volumen.
5. **Kopieren** fügt in eine Tabelle ein, **CSV herunterladen** liefert eine Datei.

Hängt es? Die [Hilfe](guide.md) erklärt, wie laserlog funktioniert, wie du startest und was tun, wenn der Laser nicht gefunden wird.

## Konzept

- [Zielbild](concept/01-vision.md): was laserlog ist und was es nicht werden soll
- [Personas und Anwendungsfälle](concept/02-personas-use-cases.md): für wen wir was bauen
- [Geräte](concept/03-devices.md): unterstützte Laser und was wir über ihre Protokolle wissen
- [Aufbau und Bedienung](concept/05-interaction.md): Kopfleiste, Projekte, Skizzen, Werkbank, Export
- [Entscheidungslog](concept/04-decision-log.md)

## Projekt unterstützen

laserlog ist und bleibt kostenlos. Wer die Entwicklung freiwillig unterstützen möchte, kann das über [GitHub Sponsors](https://github.com/sponsors/motom001) tun, einmalig oder monatlich, mit frei gewähltem Betrag. In der App steht der Hinweis nur in der Werkbank.

laserlog steht in keiner Verbindung zu Bosch, Leica oder anderen Herstellern. Markennamen nennen wir nur, um zu sagen, welche Geräte funktionieren.
