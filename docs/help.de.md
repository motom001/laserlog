# Hilfe

## So funktioniert laserlog

laserlog ist eine Webseite, die direkt über **Bluetooth** mit deinem Laser-Entfernungsmesser spricht. Den Bluetooth-Teil übernimmt dein Browser (die Schnittstelle „Web Bluetooth“), laserlog versteht, was der Laser sendet, und macht daraus Längen. Jede Messung landet in einer Liste auf deinem Gerät, nach Raum sortiert und auf Wunsch mit Notiz. Aus zwei Werten berechnet laserlog Fläche und Umfang, aus drei das Volumen.

## Warum es so ist

- **Keine App-Installation.** Eine Webseite läuft auf fast jedem Gerät und ist immer aktuell.
- **Kein Konto und keine Cloud.** Deine Messungen liegen nur in diesem Browser. Nichts wird hochgeladen.
- **Jeder Hersteller.** Jede Laser-Familie bekommt einen kleinen *Adapter*. Heute funktionieren Bosch-Laser, weitere folgen (siehe [Geräte](concept/03-devices.md)).
- **Offene Daten.** Als Tabelle kopieren oder als CSV herunterladen und überall weiterverwenden.

Der Preis dafür: Bluetooth aus einer Webseite klappt nur in **Chrome oder Edge** (Android, Windows, macOS, Linux, ChromeOS). Safari auf iPhone und iPad kann es nicht; dort tippst du Werte von Hand ein.

## So startest du

1. Bluetooth am Laser einschalten. Die Hersteller-App schließen, damit der Laser frei ist.
2. [laserlog](https://motom001.github.io/laserlog/) in Chrome oder Edge öffnen und **Laser verbinden** drücken.
3. Den Laser in der Liste des Browsers auswählen. Nicht vorher in den Systemeinstellungen koppeln; der Browser verbindet ihn selbst.
4. Raum eintragen, dann mit der Taste am Laser messen oder mit **Messen** in laserlog.
5. Zwei Werte ankreuzen für Fläche und Umfang, drei für Volumen.
6. **Import und Export** kopiert die Liste als Tabelle oder lädt eine CSV-Datei herunter.

## Der Laser wird nicht gefunden

Geh die Schritte der Reihe nach durch. Jeder schließt eine Ursache aus.

1. **Browser:** Nimm Chrome oder Edge. In der **Werkbank** zeigt die Karte *Diagnose*, ob *Web Bluetooth* verfügbar und Bluetooth eingeschaltet ist.
2. **Laser frei:** Schließ die Hersteller-App auf allen Handys und Tablets in der Nähe. Ein Laser nimmt nur eine Verbindung gleichzeitig an.
3. **Bluetooth am Laser:** Viele Laser schalten Bluetooth nach einer Weile ab. Schalte es direkt vor dem Verbinden wieder ein.
4. **Nicht im System gekoppelt:** Ist der Laser in den Systemeinstellungen gekoppelt, entferne ihn dort und versuche es erneut.
5. **Laser unterstützt?** Schau unter [Geräte](concept/03-devices.md). Steht dein Laser nicht dort, versteht laserlog ihn noch nicht, aber du kannst helfen.
6. **Eingrenzen:** Drück in der Werkbank unter *Laser nicht gefunden?* auf **Eingrenzen**. Der Browser zeigt dann *alle* Bluetooth-Geräte in der Nähe.
    - Dein Laser taucht auch dort **nicht** auf: Er nutzt wahrscheinlich das alte *Bluetooth Classic*, das Browser nicht erreichen, oder Bluetooth am Laser ist aus.
    - Dein Laser **taucht auf**: Wähl ihn aus. laserlog listet, was er anbietet, und schneidet 30 Sekunden mit, was er sendet. Miss in der Zeit ein paarmal und notiere die Werte vom Display. Genau das brauchen wir, um deinen Laser aufzunehmen.

## Problem melden

In der Werkbank stehen auf der Karte *Diagnose* unter **Problem melden** zwei Links:

- **Mein Laser wird nicht unterstützt** öffnet die Geräte-Vorlage auf GitHub.
- **Etwas anderes funktioniert nicht** öffnet die Problem-Vorlage.

Beide öffnen ein neues GitHub-Issue, in dem der Diagnose-Bericht schon steht. Du ergänzt nur Marke, Modell, die Werte vom Display und was passiert ist. Du kannst auch **Bericht kopieren** drücken und den Bericht irgendwo einfügen.

Der Bericht enthält Browser, Gerätenamen, Dienste und die Rohdaten, die der Laser gesendet hat. Er enthält **keine** Bluetooth-Adresse, **keine** Seriennummer und **nicht** deine Messliste. Schau ihn trotzdem kurz an, bevor du ihn abschickst.

Ohne GitHub-Konto kannst du den Bericht per E-Mail schicken, sobald der E-Mail-Link in der Werkbank erscheint.
