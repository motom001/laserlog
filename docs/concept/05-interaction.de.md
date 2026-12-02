# Aufbau und Bedienung

laserlog folgt demselben Aufbau wie Ablago und DomusVox: eine Kopfleiste auf jeder Seite und darunter drei Spalten. Auf dem Handy werden die Spalten zu Bildschirmen, durch die man sich bewegt.

## Kopfleiste

| Links | Mitte | Rechts |
| --- | --- | --- |
| Logo, dann der Wechsel **Messen** · **Werkbank** | **Suche** über Projekte, Räume und Notizen | Laser-Status und **Hilfe** |

- **Messen** ist die tägliche Arbeit: Projekte, ihre Räume und der Raum selbst.
- **Werkbank** enthält das Einrichten: Geräte, **Einstellungen** (Sprache, Einheit, Aussehen, Schriftgröße; später mehr, etwa die Messtoleranz), **Deine Daten** mit Export und Import (CSV, laserlog-Datei), Musterprojekt.
- **Messen** · **Werkbank** ist ein Umschalter (Ablagos Segmentknopf): ein Rahmen, die gewählte Seite gefüllt und umrandet.
- **Kein Menü oben rechts**, nur **Hilfe**. Einstellungen, Import und Export sind Einrichten und liegen in der Werkbank. *Als Tabelle kopieren* steht unter der Liste eines Raums, bei seinen Messungen.
- **Am Handy** ist die Kopfleiste einzeilig: Logo, der Umschalter und Hilfe.
- Die Kopfleiste zeigt auch **Probleme**: Passen Maße nicht zusammen, erklärt eine rote Zeile, was nicht stimmt („Wand oben: 4,36 + 3,45 ≠ 7,83 gemessen“). Ein Tipp darauf springt zum Wert.
- Eine **neue Version** meldet sich in einer Leiste unter der Kopfleiste mit dem Knopf „Seite neu laden“, damit niemand hart neu laden muss (wie in Ablago und DomusVox). Die Seite sieht beim Öffnen, alle fünf Minuten und beim Zurückkehren ins Fenster nach. Die Messungen bleiben erhalten.

## Werkbank

Links vier Bereiche, rechts der gewählte:

- **Deine Geräte**: die Laser, die in diesem Browser verbunden waren (nur Name und Familie, keine Bluetooth-Adresse, keine Seriennummer), jeweils mit „Vergessen“ und Rückgängig. **Automatisch verbinden**: Wo der Browser früher erlaubte Laser kennt (`getDevices()` und `watchAdvertisements()`), wartet laserlog beim Öffnen auf den letzten Laser und verbindet sich ohne Auswahlfenster. Wo er das nicht kann, ist der Schalter aus und sagt das offen (in Chrome und Edge hinter dem Flag „Web Bluetooth new permissions backend“).
- **Deine Daten**: Name oder Firma und Logo für spätere Exporte; Export und Import von allem als eine laserlog-JSON-Datei (Laden ersetzt, Rückgängig holt es zurück); alle Messungen löschen mit Rückgängig.
- **Diagnose**: was laserlog über Browser und Laser weiß, das Protokoll, „Laser nicht gefunden?“ Schritt für Schritt und ein vorbereitetes GitHub-Issue (nichts Persönliches).
- **Über laserlog**: Dokumentation, Quellcode, Unterstützung.

## Export und Import

Vollständige Offenheit: Alles kann laserlog verlassen und wieder zurückkommen.

| Format | Enthält |
| --- | --- |
| laserlog-JSON | Alles, verlustfrei: Projekte, Räume, Skizzen, Messungen, Einstellungen. Der Import stellt es genau wieder her. |
| CSV | Messungen als Tabelle (Raum, Notiz, Länge, Zustand, Zeit). |
| openPlan3D-Projekt | Skizzierte Räume mit Wänden, Türen und Fenstern. |
| SVG und PDF | Die Raumskizze mit ihren Maßen, zum Drucken und für Angebote. |
| DXF | Die Skizze für CAD-Programme. |

## Drei Spalten in „Messen“

| Links: Projekte | Mitte: Räume | Rechts: der Raum |
| --- | --- | --- |
| Projekte anlegen, umbenennen, archivieren (z. B. eines je Kunde oder Wohnung). | Die Räume des gewählten Projekts, mit Stand: wie viele Werte gemessen sind, ob es Probleme gibt. | Der Raum selbst: eine schnelle **Liste** von Messungen oder eine **Skizze** mit Maßketten. |

Die Spalten verhalten sich wie in Ablago: Ein Greifer auf jeder Trennlinie ändert beim Ziehen die Breite, ein kurzer Klick klappt die Spalte zu einer beschrifteten Lasche am Rand ein, ein Klick auf die Lasche klappt sie wieder auf. Pfeiltasten verschieben einen Greifer mit Fokus, Pos1 stellt die Standardbreite her; die Breiten merkt sich das Gerät. Am Handy steht eine Spalte nach der anderen da: zuerst die Startseite; „☰ Navigation“ führt zur Liste, in der das offene Projekt seine Räume als Baum darunter zeigt; in einem Raum führt „‹ Projekt“ dorthin. Nebeneinander stehen die Räume des offenen Projekts ebenso darunter in der linken Spalte. Bis zum zweiten Praxistest (2.12., L22) hieß ein Raum „Aufmaß“; in den Daten bleibt dieser Name.

Die Werkbank nutzt dieselben Spalten: links ihre Bereiche (Geräte und Diagnose, Deine Daten, Über laserlog), rechts der gewählte Bereich.

## Start und Schnell messen

Über den Projekten stehen links zwei Einträge, so wie Ablago „Start“ und „Neue Post“ über seinen Ansichten hat:

- **Start** ist der Ort, an dem laserlog öffnet. Wie Ablagos Startseite nutzt er Mitte und rechte Spalte zusammen, ohne Überschrift (L22). Zuerst stehen Einstiege: „Neu hier? Kurzer Rundgang“ immer als erstes, hervorgehoben, bis der Rundgang einmal angesehen wurde, Laser verbinden, „Erstes Projekt anlegen“ (später „+ Neues Projekt“) und, solange noch nichts angelegt ist, „Ohne Laser ausprobieren“ mit einer Beispielwohnung. Beim ersten Besuch bietet ein Kasten dort gleich Schrift und Aussehen an (breit als Knöpfe, am Handy als Auswahlfeld). Sobald etwas gemessen ist, folgen vier Kacheln mit je einer Zahl (Laser, Schnell messen, Projekte, heute gemessen; die ganze Kachel ist ein Link) und die zuletzt gemessenen Räume. Ein Messwert, der auf der Startseite ankommt, landet in „Schnell messen“, das sich öffnet.
- **Schnell messen** ist zum Messen ohne Projekt, wie Ablagos Eingang für neue Post. Die Werte sammeln sich dort; einige auswählen (oder keinen für alle), einen Raum wählen und „Zuordnen“ drücken, mit Rückgängig an Ort und Stelle. Im CSV-Export stehen sie unter „Schnell messen“.

## Die Projekt-Übersicht

Ein Tipp auf ein Projekt öffnet seine Übersicht (#49): oben „Projekt exportieren“ und „Projekt bearbeiten“; der Grundriss der ganzen Wohnung, die Räume so weit über ihre Türen zusammengesetzt, wie diese es sagen (#37), die übrigen daneben, mit einem Satz, wie man Räume verbindet; welche Tür welches Raums wohin führt; und die Räume als Kacheln mit ihrer ungefähren Größe, „Öffnen“ und „Exportieren“. Exportieren fragt nach dem Format, jedes mit einem Satz, wofür es gut ist: Tabelle (CSV), laserlog-Datei (JSON), in openPlan3D öffnen; PDF und Bild kommen mit der druckbaren Skizze (#13). Nebeneinander klappt ein zweiter Tipp auf das offene Projekt seine Räume wieder zu.

## Rundgänge

Wie bei Ablago leuchtet ein Rundgang seine Stelle aus und dunkelt den Rest ab, aber seine Karte ist unverwechselbar (L22): umgekehrte Farben mit farbigem Rand, oben „🧭 Rundgang“, runde Knöpfe, und sie verdeckt nie ihre Stelle. Der Rundgang Start öffnet sich über seine Kachel auf der Startseite (am Handy zuerst die Navigation, dann der Laser, Bluetooth erlauben und den Laser wählen mit kleinen Bildern dessen, was der Browser zeigt, Projekte und Räume). Der erste Raum erklärt sich einmal selbst (Zeichnen, Skizze oder Liste, Raum bearbeiten, Vollbild, Beispiel zeichnen), ebenso die erste Form (Passt oder Neu zeichnen, Teile, Antippen für Einzelheiten, Messen, zum Schluss das Projekt). Vor dem ersten Verbinden sagen zwei kurze Seiten, was der Browser fragen wird.

## Projekte und Räume anlegen, bearbeiten und löschen

„+ Projekt“ steht auf Höhe der Überschrift „Projekte“. Ein neues Projekt und ein neuer Raum öffnen einen kleinen Dialog mit Namen und Vorschlägen zum Antippen; ein Raum fragt zuerst nach seiner ungefähren Größe (Länge × Breite, freiwillig; eine Zahl ist die längste Seite), und Enter führt von Feld zu Feld, damit niemand die Größe hinter der Handytastatur übersieht. Nach dem ersten Projekt fragt laserlog gleich nach dem ersten Raum. „⋯“ hinter jedem Eintrag bietet Bearbeiten, „+ Raum“ (beim Projekt) und Löschen; „Raum bearbeiten“ steht als Wort über dem Raum. Eine Beschreibung gibt es nur beim Bearbeiten, zusammen mit Löschen. Am Touchscreen lässt sich ein Eintrag auch wischen: ein Projekt nach links löscht es, nach rechts legt es darin einen Raum an; ein Raum nach links löscht es. Die Handlung zeigt sich hinter dem Eintrag, während er sich bewegt, und geschieht erst ab einem Drittel seiner Breite. Ein kurzer Tipp unter der Liste erklärt das bis zum ersten Wischen. Ablago hat keine Wischgesten; sie sind neu in laserlog, und jede hat ihren Knopf. Was gelöscht ist, kommt mit „Rückgängig“ in der Liste zurück, dort wo der Eintrag stand, nie mit einer Rückfrage.

## Einen Raum skizzieren

1. **Grob einmalen** mit Finger oder Maus, einmal um den Raum. laserlog findet die Ecken, stellt fast rechte Winkel auf 90°, lässt deutlich schräge Wände schräg und schließt den Raum („Erkannt: L-Form“).
2. **Türen und Fenster** aus der Leiste „Auf eine Wand ziehen“ über der Skizze auf eine Wand ziehen (oder antippen: dann kommen sie in die gewählte Wand). Die Zielwand leuchtet beim Ziehen auf. Danach lassen sie sich entlang der Wand schieben; Rückgängig holt eine entfernte zurück.
3. laserlog zeichnet **Maßketten** für jede Wand, Öffnung und jeden Abstand, wie eine Aufmaßskizze von Hand. Kein Wert verdeckt einen anderen.
4. **Wert antippen, dann messen** mit dem Laser oder eintippen. Die Skizze folgt jedem Wert. Danach **führt** laserlog zum nächsten, rund um den Raum (die Wand, ihre Abstände und Öffnungen, die Nachbarwand), dann zur Raumhöhe, und fährt die Ansicht dorthin; der Zoom bleibt, wie er ist.
5. Sind alle Werte da, geht die Führung mit den berechneten als **Kontrollmaße** weiter. Ein Kontrollmaß verschiebt die Skizze nicht, es zeigt die Abweichung.
6. **Komme nicht ran?** neben einem gewählten Wert bietet nur die passenden Wege: in Teilen messen, über die Diagonale, die Gegenwand, indirekt (Pythagoras) oder vorerst schätzen.
7. **Fenster und Türen genauer**: Leibung, Rahmen und Glas (Fenster) bzw. Leibung, Zarge außen und lichtes Maß (Tür), Brüstung, Sturz (gerade, Stichbogen, Rundbogen), Leibungstiefe und Fensterbrett, in einer Ansicht von vorn.
8. **Mit zwei Fingern zoomen** und verschieben; am Rechner Mausrad und Ziehen; „− Alles zeigen +“ wie in DomusVox.

## Zustände eines Maßes

| Aussehen | Bedeutung |
| --- | --- |
| **✓ 4,36**, grün | Mit dem Laser gemessen (oder eingetippt und bestätigt). |
| **≈ 3,35**, grau | Aus der Skizze geschätzt, noch nicht gemessen. |
| **[2,51]**, grau in Klammern | Aus anderen Werten berechnet (z. B. Wand minus Fenster und Abstände). |
| **± 4,37**, gelb | Gemessen, weicht aber höchstens um die Toleranz ab (wohl Messungenauigkeit). Die Kopfleiste nennt die Abweichung in cm. |
| **! 7,83**, rot | Passt über die Toleranz hinaus nicht zu den anderen Werten. Die Kopfleiste erklärt, warum und um wie viele cm. |

Die Toleranz (0,5 bis 3 cm, auf Wunsch 1 mm mehr je Meter) und ob Kontrollmaße abgefragt werden, sind Einstellungen in der Werkbank.

Farbe ist nie das einzige Signal: Jeder Zustand hat auch sein Zeichen, und Screenreader sagen ihn an („4,36 Meter, gemessen“).

## Pläne und 3D mit openPlan3D

Ein skizzierter Raum wird in laserlogs eigenen Daten gespeichert und an openPlan3D in dessen Übergabeformat (Version 1) gegeben: Wände in der Wandmitte (laserlog misst von Wandfläche zu Wandfläche), Türen, Fenster mit Brüstung, die Raumhöhe. **In openPlan3D öffnen** geht ohne Server, wie in DomusVox (der Plan steckt hinter dem `#` eines Links); der Einbettmodus kann folgen, sobald openPlan3D daneben gehostet wird.
