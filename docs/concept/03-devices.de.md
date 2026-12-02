# Geräte

laserlog spricht mit Lasern über **Bluetooth Low Energy**, über die Web-Bluetooth-Schnittstelle des Browsers. Jede Gerätefamilie hat einen *Adapter* in [`src/laser/adapters.ts`](https://github.com/motom001/laserlog/blob/main/src/laser/adapters.ts): GATT-Dienst und Merkmal, die Befehle nach dem Verbinden und eine Auswertung, die eine Meldung in Meter umrechnet.

Kein Hersteller veröffentlicht sein Protokoll offen. Was wir nutzen, stammt aus öffentlich nachvollzogenen Beschreibungen und aus Mitschnitten echter Geräte.

## Unterstützung

| Marke | Modelle (Beispiele) | Stand | Was wir wissen |
| --- | --- | --- | --- |
| **Bosch** | Universal Distance 50C, Advanced Distance 50C, PLR 30 C / 40 C / 50 C, GLM 50 C, GLM 50-27 C, GLM 100 C, GLM 150 C | **funktioniert** (getestet mit Universal Distance 50C) | Ein Protokoll („MT“) für alle Modelle, nur die UUIDs unterscheiden sich. Von der Community gut beschrieben. |
| **Leica DISTO** | D1, D2, D110, D510, D810, X3, X4, X6 | geplant | Eigener Dienst `3ab10100-f831-4395-b29d-570977d5bf94`; der Messwert kommt als 4-Byte-Gleitkommazahl auf `3ab10101-…`. Leica gibt ein SDK auf Anfrage heraus. |
| **Huepar** | S120 und S-Serie | geplant | Dienst `0xAE30`, Meldungen auf `0xAE02`, Entfernung als 16-Bit-Millimeter, Befehle beginnen mit `0xF1`. |
| **Mileseey** | S50C, P7, T7, M120, dTAPE | gesucht | Noch keine öffentliche Beschreibung; bitte mit einem Mitschnitt helfen. |
| **Stabila** | LD 250 BT, LD 530 BT | gesucht | wie oben |
| **Stanley** | TLM 99s, Fatmax TLM 165s | gesucht | wie oben |
| **DeWalt, Hilti, Johnson Level, Hersch** | einzelne Modelle | gesucht | wie oben |

Ältere Laser, die nur *Bluetooth Classic* (serielle Schnittstelle) sprechen, sind aus dem Browser nicht erreichbar.

## Browser

| Plattform | Browser | Web Bluetooth |
| --- | --- | --- |
| Android | Chrome, Edge | ja |
| Windows, macOS, Linux, ChromeOS | Chrome, Edge | ja |
| iPhone, iPad | Safari und alle anderen iOS-Browser (Chrome und Edge nutzen dort die Technik von Safari) | nein (Werte von Hand eintippen) |
| iPhone, iPad | Bluefy – Web BLE Browser ([App Store](https://apps.apple.com/app/id1492822055), kostenlos, keine Verbindung zu laserlog) | ja, Web Bluetooth; laserlog zeigt den Weg auf dem iPhone |
| alle | Firefox | nein |

## Gerätefamilie ergänzen

1. Mitschneiden, was das Gerät sendet: Befehle in Hexadezimal zusammen mit dem Wert im Display.
2. In `src/laser/adapters.ts` einen `LaserMeterAdapter` mit Namensanfängen, GATT-Profil, Startbefehlen und Auswertung ergänzen.
3. Die Mitschnitte als Tests in `tests/adapters.test.ts` aufnehmen.
4. Pull Request öffnen. Bitte niemals Seriennummern oder Bluetooth-Adressen des eigenen Geräts einchecken.

## Quellen

- Bosch: [pymtprotocol](https://github.com/piannucci/pymtprotocol), [jttdev/open3dFloorplan](https://github.com/jttdev/open3dFloorplan) (Ursprung unseres Bosch-Adapters, MIT)
- Leica: [d2relay](https://github.com/seichter/d2relay)
- Huepar: [S120-Protokollnotizen](https://s120.supported.systems/developer/explanation/protocol-overview/)
- Modelllisten: [magicplan](https://help.magicplan.app/laser-distance-meters), [Floor Plan Creator](https://floorplancreator.net/help/bluetooth)
