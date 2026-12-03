# Hilfe

## So funktioniert laserlog

laserlog ist eine Webseite, die direkt über **Bluetooth** mit deinem Laser-Entfernungsmesser spricht. Den Bluetooth-Teil übernimmt dein Browser (die Schnittstelle „Web Bluetooth“), laserlog versteht, was der Laser sendet, und macht daraus Längen. Jede Messung landet in einer Liste auf deinem Gerät, nach Raum sortiert und auf Wunsch mit Notiz. Aus zwei Werten berechnet laserlog Fläche und Umfang, aus drei das Volumen.

## Warum es so ist

- **Keine App-Installation.** Eine Webseite läuft auf fast jedem Gerät und ist immer aktuell.
- **Kein Konto und keine Cloud.** Deine Messungen liegen nur in diesem Browser. Nichts wird hochgeladen.
- **Jeder Hersteller.** Jede Laser-Familie bekommt einen kleinen *Adapter*. Heute funktionieren Bosch-Laser, weitere folgen (siehe [Geräte](concept/03-devices.md)).
- **Offene Daten.** Als Tabelle kopieren oder als CSV herunterladen und überall weiterverwenden.

Der Preis dafür: Bluetooth aus einer Webseite klappt nur in **Chrome oder Edge** (Android, Windows, macOS, Linux, ChromeOS). Auf iPhone und iPad klappt Bluetooth in der kostenlosen App **Bluefy – Web BLE Browser** ([App Store](https://apps.apple.com/app/id1492822055), von PNN Soft, keine Verbindung zu laserlog): laden, dort app.laserlog.de öffnen und den Laser verbinden. Chrome, Edge und Safari können es dort nicht, weil Apple jeden Browser mit der Technik von Safari laufen lässt, und die hat kein Web Bluetooth. laserlog zeigt diesen Weg auf dem iPhone selbst, mit einem Knopf, der die Adresse kopiert.

## So startest du

**Neu hier? Kurzer Rundgang** ist die erste Kachel auf der Startseite: Er zeigt, wo was ist und was beim Verbinden des Lasers passiert. Du kannst ihn jederzeit wieder ansehen: **Rundgang** auf der Startseite oder direkt über den [Link zum Rundgang](https://app.laserlog.de/#tour). Der erste Raum und die erste Form erklären sich einmal mit einem eigenen kurzen Rundgang.


1. Bluetooth am Laser einschalten. Die Hersteller-App schließen, damit der Laser frei ist.
2. [laserlog](https://app.laserlog.de/) in Chrome oder Edge öffnen und **Laser verbinden** drücken.
3. Den Laser in der Liste des Browsers auswählen. Nicht vorher in den Systemeinstellungen koppeln; der Browser verbindet ihn selbst.
4. Gleich messen: mit der Taste am Laser oder mit **Messen** in laserlog. Die Werte landen unter **Schnell messen**; dort ordnest du sie später einem Raum zu. Oder erst ein Projekt anlegen: laserlog fragt nach seinem Namen und gleich nach dem ersten Raum, mit seiner ungefähren Größe.
5. Zwei Werte ankreuzen für Fläche und Umfang, drei für Volumen.
6. **Import und Export** kopiert die Liste als Tabelle oder lädt eine CSV-Datei herunter.

## Raum skizzieren

Ein Raum öffnet als **Skizze**, als Grundriss. Hast du eine ungefähre Größe angegeben, bekommt die gezeichnete Form diese Größe; mit einer Zahl ist das die längste Seite. **Vollbild** zeigt nur die Zeichnung, die Teile und eine Zeile für den nächsten Wert; ✕ beendet es. **Zeigen als: Liste** zeigt dieselben Werte als Liste, etwa für einen Screenreader.

1. **Grob zeichnen.** Einmal mit dem Finger oder der Maus um den Raum. laserlog findet die Ecken, macht fast rechte Winkel rechtwinklig und schließt den Raum. Deutlich schräg gezeichnete Wände bleiben schräg. **Beispiel zeichnen** zeigt, wie es geht.
2. **Türen und Fenster** aus *Auf eine Wand ziehen* auf eine Wand ziehen. Die Wand leuchtet auf, die Öffnung erscheint schon beim Ziehen an ihrem Platz. Antippen setzt sie auf die gewählte Wand. Danach entlang der Wand schieben; antippen, um sie zu entfernen (Rückgängig holt sie zurück). Ein **Schacht** (Schacht oder Vorsprung in der Wand) geht genauso: Er teilt die Wand und bringt Breite und Tiefe als Maße mit.
3. **Wert für Wert messen.** Einen Wert antippen, dann mit dem Laser messen oder eintippen. laserlog geht zum nächsten offenen Wert, rund um den Raum, und zoomt dorthin. Am Handy ist **Übernehmen** die Enter-Taste: Das iPhone-Zahlenfeld hat keine, und die Tastatur bleibt für den nächsten Wert offen. **Alles zeigen** zeigt wieder den ganzen Raum. Zwei Finger oder das Mausrad zoomen, ein Finger auf freier Fläche schiebt.
4. **Komme nicht ran?** neben dem gewählten Wert bietet die Wege, die passen: in Teilen messen, über die Diagonale, die Gegenwand, indirekt (Pythagoras) oder vorerst schätzen.
5. **Prüfen.** Sind alle offenen Werte da, führt laserlog durch die berechneten als Kontrollmaße. Ein Kontrollmaß verschiebt nichts, es zeigt die Abweichung: in der Toleranz gelb (±), darüber rot (!), mit der Abweichung in cm über dem Grundriss. Die Toleranz stellst du in der **Werkbank** unter *Einstellungen*, *Skizzen prüfen* ein.

6. **Fenster und Türen genauer:** antippen, dann **… genauer messen**. Es zeigt sich von vorn, mit Leibung, Rahmen und Glas in Breite und Höhe, Brüstungshöhe, Sturz (gerade, Stichbogen, Rundbogen), Leibungstiefe und Fensterbrett; bei einer Tür Leibung, Zarge außen, lichtes Innenmaß und Wandstärke. Der gewählte Wert leuchtet in der Ansicht auf. Ist das Glas nicht kleiner als der Rahmen oder der Rahmen nicht kleiner als die Leibung, wird es rot.
7. **Weiter in openPlan3D:** **In openPlan3D öffnen** nimmt den Raum mit, um in 2D und 3D weiterzuplanen. Der Raum steckt nur im Link, nichts wird hochgeladen. **Als openPlan3D-Datei sichern** gibt dasselbe als Datei. Die ganze Skizze mit allen Werten steckt in der laserlog-Datei (Werkbank, *Deine Daten*).

## Ein Projekt auf einen Blick

Tippe auf ein Projekt: Seine Übersicht zeigt alle Räume, den Grundriss der ganzen Wohnung, so weit die Räume verbunden sind, welche Tür wohin führt, und **Exportieren** für das ganze Projekt oder einen Raum, als Tabelle (CSV), als laserlog-Datei oder direkt in openPlan3D.

## Räume zur Wohnung zusammensetzen

Leg jeden Raum im selben Projekt an und miss ihn dort. Dann verbinde sie Tür für Tür; laserlog rastet Räume nie an ihren Wänden ein.

1. Eine Tür antippen, dann **Wohin führt Tür …?** Es zeigt die anderen Räume des Projekts mit kleinem Grundriss und nummerierten Türen, frei oder schon verbunden. Wähle dort dieselbe Tür, oder **Nach draußen** oder **Weiß noch nicht**.
2. Die Räume sind sofort zusammengesetzt: Der andere Raum wird gedreht und verschoben, bis seine Tür dieser gegenüberliegt, mit der Wand dazwischen (die an der Tür gemessene Wandstärke, sonst 12 cm). Die Lage wird nicht gespeichert, ein Raum folgt also von selbst, wenn sich eines seiner Maße ändert.
3. Die verbundenen Räume erscheinen blass um den geöffneten, mit Name und Fläche; antippen öffnet einen, ebenso **Zu …** an der Tür. **Alles zeigen** zeigt die ganze Wohnung. Unter dem Grundriss: die verbundene Fläche und die Zahl der Räume.
4. Die Breite einer verbundenen Tür gilt in beiden Räumen. Liegt ein Raum in einem anderen oder treffen sich zwei Türen eines Rings von Räumen nicht, sagt laserlog das über dem Grundriss: Ein Maß oder eine Tür passt noch nicht.
5. **In openPlan3D öffnen** und die Datei nehmen dann die ganze Wohnung mit, eine gemeinsame Tür nur einmal.

Zustände eines Werts: ✓ gemessen · ≈ aus der Skizze geschätzt · [ ] berechnet · ± gemessen, kleine Abweichung · ! passt nicht.

## Wenn der Laser nicht misst

Ein Laser misst das Licht, das sein Punkt zurückwirft. Kommt zu wenig oder das falsche Licht zurück, zeigt er einen Fehler oder einen Wert, der nicht stimmt. Ursache ist fast immer die Fläche, das Licht oder der Winkel. Die Einzelheiten stehen in der Anleitung deines Lasers; diese Hinweise gelten für die meisten Geräte.

- **Dunkle oder matte Flächen** (schwarz, dunkelblau oder -grün, Filz, Dämmung) werfen wenig Licht zurück, die Reichweite sinkt. Halte eine Zieltafel oder ein weißes Blatt Papier an den Punkt, den du anpeilst.
- **Glas, Spiegel, blankes Metall, glänzende Fliesen, Wasser:** Der Punkt geht durch oder prallt ab, der Laser misst dann etwas dahinter oder daneben. Leg ein Blatt Papier oder Klebeband flach auf die Fläche oder ziel auf den Rahmen.
- **Raue Flächen** (Rauputz, Naturstein) ergeben einen Mittelwert über den Punkt. Ziel auf eine glatte Stelle oder nimm die Zieltafel.
- **Helles Sonnenlicht** überstrahlt den Punkt und verkürzt die Reichweite. Schatte das Ziel ab, miss von der anderen Seite oder nimm eine Zieltafel; eine Laser-Sichtbrille hilft, den Punkt zu sehen.
- **Schräge Flächen:** so gerade wie möglich auf die Fläche zielen. Bei sehr flachem Winkel kommt wenig Licht zurück.
- **Große Entfernungen:** Zieltafel nehmen und den Laser fest auflegen, wenn vorhanden auf ein Stativ. Während der Messung nicht bewegen.
- **Außenecken und Kanten:** Der Punkt rutscht über die Kante. Halte ein Brett oder ein Buch bündig an die Kante und ziel darauf.
- **Wovon aus gemessen wird:** Prüfe die Bezugskante am Laser (meist die Hinterkante). Ist ein Wert genau um die Gerätelänge zu kurz oder zu lang, stimmt die Bezugskante nicht.
- **Etwas im Weg:** Ein Vorhang, eine Pflanze oder der Finger an der Linse reichen schon. Halte Strahl und beide Linsen frei; warme Luft über einer Heizung kann den Wert ebenfalls unruhig machen.

Immer noch seltsam? Miss eine bekannte Länge, etwa einen am Boden ausgelegten Zollstock, ein paarmal. Weicht der Laser auch dort ab, prüfe ihn, wie es seine Anleitung beschreibt.

Quellen: [Anleitung Bosch GLM 50 C](https://www.bosch-professional.com/lb/en/services/downloads/user-manuals/200356428/en-GB/5617274891.html), Anleitung Bosch GLM 80 („Einflüsse auf den Messbereich“), Anleitung Hilti PD 40 („Messen mit Zielobjekten“). laserlog hat keine Verbindung zu einem Hersteller.

## Der Laser wird nicht gefunden

Geh die Schritte der Reihe nach durch. Jeder schließt eine Ursache aus.

1. **Browser:** Nimm Chrome oder Edge. In der **Werkbank** zeigt die Karte *Diagnose*, ob *Web Bluetooth* verfügbar und Bluetooth eingeschaltet ist.
2. **Android: Chrome darf suchen:** Zeigt Chrome beim Koppeln „Chrome benötigt die Berechtigung, nach Geräten in der Nähe zu suchen“, tipp dort auf *Berechtigungen aktualisieren* und erlaube **Geräte in der Nähe** (bei älterem Android heißt das **Standort**). Dauerhaft geht es unter *Einstellungen → Apps → Chrome → Berechtigungen*. Außerdem muss Bluetooth am Tablet oder Handy eingeschaltet sein. Danach erscheint der Laser unter Android oft ohne Namen als *Unbekanntes oder nicht unterstütztes Gerät*. Die Liste zeigt nur Geräte, die zu einem unterstützten Laser passen; wähl ihn aus und tipp auf *Koppeln*.
3. **Laser frei:** Schließ die Hersteller-App auf allen Handys und Tablets in der Nähe. Ein Laser nimmt nur eine Verbindung gleichzeitig an.
4. **Bluetooth am Laser:** Viele Laser schalten Bluetooth nach einer Weile ab. Schalte es direkt vor dem Verbinden wieder ein.
5. **Nicht im System gekoppelt:** Ist der Laser in den Systemeinstellungen gekoppelt, entferne ihn dort und versuche es erneut.
6. **Laser unterstützt?** Schau unter [Geräte](concept/03-devices.md). Steht dein Laser nicht dort, versteht laserlog ihn noch nicht, aber du kannst helfen.
7. **Eingrenzen** in der Werkbank unter *Laser nicht gefunden?*:
    1. **Laser einschalten** und sein Bluetooth aktivieren.
    2. **Frei machen:** keine Hersteller-App offen, nicht in den Systemeinstellungen gekoppelt.
    3. **Eingrenzen** drücken. Der Browser zeigt jetzt *alle* Bluetooth-Geräte in der Nähe.
    4. **Laser finden:** auf die Signalstärke achten, wo der Browser sie anzeigt. Halte den Laser ganz nah an dein Handy oder deinen Rechner und geh dann ein paar Meter weg. Der Eintrag, dessen Signal mitgeht, ist dein Laser. Oder schalte Bluetooth am Laser kurz aus: Sein Eintrag verschwindet.
    5. **Auswählen und verbinden.** laserlog liest aus, welche Dienste und Merkmale er anbietet.
    6. **Messen:** 30 Sekunden lang schneidet laserlog mit, was der Laser sendet. Miss ein paarmal und notiere die Werte vom Display.

    Taucht dein Laser in der Liste **gar nicht** auf, nutzt er wahrscheinlich das alte *Bluetooth Classic*, das Browser nicht erreichen, oder Bluetooth am Laser ist aus.

    Warum keine Bluetooth-Adresse (MAC)? Browser geben sie Webseiten absichtlich nicht heraus, weil sie ein Gerät über alle Webseiten hinweg wiedererkennbar machen würde. Du findest den Laser stattdessen wie oben über die Signalstärke.

## Laser von selbst verbinden

laserlog kann den zuletzt genutzten Laser verbinden, sobald er eingeschaltet ist, ohne Auswahlfenster: **Werkbank → Deine Geräte → Bekannten Laser von selbst verbinden**. Dafür muss sich der Browser Laser merken können. In Chrome und Edge (Rechner und Android) ist das noch ein Experiment, das du einmal einschaltest:

1. Einen neuen Tab öffnen.
2. Diese Adresse in die Adresszeile kopieren und Enter drücken (Webseiten dürfen sie nicht verlinken):
   `chrome://flags/#enable-web-bluetooth-new-permissions-backend`
3. Beim Eintrag **Use the new permissions backend for Web Bluetooth** rechts **Enabled** wählen.
4. Den Browser mit dem Knopf unten neu starten.
5. Den Laser in laserlog noch einmal verbinden, dann **Bekannten Laser von selbst verbinden** einschalten.

Danach wartet laserlog beim Öffnen auf den Laser; der Laser-Eintrag links zeigt „Wartet auf …“, bis er auftaucht. Kann der Browser es nicht, sagt die Werkbank das.

## Problem melden

In der Werkbank stehen auf der Karte *Diagnose* unter **Problem melden** zwei Links:

- **Mein Laser wird nicht unterstützt** öffnet die Geräte-Vorlage auf GitHub.
- **Etwas anderes funktioniert nicht** öffnet die Problem-Vorlage.

Beide öffnen ein neues GitHub-Issue, in dem der Diagnose-Bericht schon steht. Du ergänzt nur Marke, Modell, die Werte vom Display und was passiert ist. Du kannst auch **Bericht kopieren** drücken und den Bericht irgendwo einfügen.

Der Bericht nennt die Version von laserlog, die du nutzt: Datum und Commit. Beides steht auch unter **Werkbank → Über laserlog**; der Commit führt auf GitHub genau zu diesem Stand des Codes.

Der Bericht enthält Browser, Gerätenamen, Dienste und die Rohdaten, die der Laser gesendet hat. Er enthält **keine** Bluetooth-Adresse, **keine** Seriennummer und **nicht** deine Messliste. Schau ihn trotzdem kurz an, bevor du ihn abschickst.

Ohne GitHub-Konto nimm in der Werkbank **Per E-Mail senden**: Dein Mailprogramm öffnet sich mit dem Bericht an devices@laserlog.de.
