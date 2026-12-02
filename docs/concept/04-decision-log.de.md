# Entscheidungslog

| ID | Datum | Entscheidung | Warum |
| --- | --- | --- | --- |
| L1 | 02.12.2026 | Das Projekt heißt **laserlog**, immer klein geschrieben. | Kurz, sagt, was es tut, nennt keine Marke. |
| L2 | 02.12.2026 | Eine schlichte Web-App (TypeScript, Vite, ohne Framework) auf GitHub Pages. Keine nativen Apps. | Nichts zu installieren; Web Bluetooth deckt Android und Desktop ab. |
| L3 | 02.12.2026 | Herstellerneutral: ein Adapter je Gerätefamilie. Markennamen nur als „funktioniert mit …“. | Am Markt gibt es mindestens zehn Marken; Bosch ist nur der Anfang. |
| L4 | 02.12.2026 | Messungen liegen nur im Browser (localStorage). Keine Konten, kein Server, kein Tracking. | Datenschutz und keine laufenden Kosten. |
| L5 | 02.12.2026 | Apache-2.0. Der Bosch-Adapter baut auf MIT-lizenzierter Arbeit von Janosch Tepesch auf; der Hinweis steht in `NOTICE`. | Gleiche Lizenz wie DomusVox; Anerkennung, wem sie gebührt. |
| L6 | 02.12.2026 | Das Bluetooth-Modul (`src/laser`) hängt nicht von der App ab, damit DomusVox und andere es nutzen können. | Eine Umsetzung für alle Projekte. |
| L7 | 02.12.2026 | Englisch ist die Basissprache, Deutsch die erste Übersetzung. | Gleiche Regel wie bei DomusVox. |
| L8 | 02.12.2026 | Gleiches Look & Feel wie Ablago und DomusVox: Farbwerte und Bausteine von Ablago (Knopf, Feld, Menü, Aufklapper, Ergebnis am Knopf, Darstellung) mit den englischen Namen aus DomusVox, dazu die gemeinsamen Regeln (ein gefüllter Hauptknopf, Links führen wohin, Knöpfe tun etwas, Rückgängig statt Rückfragen, Rückmeldung dort, wo man gedrückt hat). | Man wechselt zwischen den drei Apps; dasselbe Element muss dasselbe bedeuten. Ruhig, nichts Aufregendes. |
| L9 | 02.12.2026 | Aufbau wie Ablago: Kopfleiste mit Messen · Werkbank, Suche und Menüs; drei Spalten Projekte, Aufmaße, Aufmaß. | Gleiche Erwartungen wie in Ablago und DomusVox. |
| L10 | 02.12.2026 | Räume werden von Hand skizziert, als Formen erkannt (standardmäßig 90°) und im openPlan3D-Format gespeichert; die eigene Ansicht dient dem Messen und Prüfen, openPlan3D zeigt 2D und 3D. | openPlan3D nutzen, statt einen zweiten Grundriss-Editor zu bauen. |
| L11 | 02.12.2026 | Alle Daten lassen sich in jedem gängigen Format exportieren und importieren. | Vollständige Offenheit; niemand wird eingesperrt. |
| L12 | 02.12.2026 | Wo Ablago und DomusVox sich unterscheiden, gilt Ablago: gerahmte Bereichsreiter, Menüs als schlichte Zeilen (am Handy als Blatt von unten), Aussehen Automatisch · Hell · Dunkel · Hoher Kontrast und Schriftgröße Klein · Normal · Groß, hoher Kontrast hell wie in Ablago, Löschen mit Rückgängig als normaler Knopf (Ablago-Leitsatz 5). Die Abweichungen in DomusVox stehen in motom001/domusvox#272. | Ein Schema über alle Apps desselben Entwicklers; Ablago ist das Vorbild, dem die anderen folgen. |
| L13 | 02.12.2026 | Messen und Werkbank nutzen die Dreiteilung von Ablago (`src/app/columns.ts`): Greifer auf den Trennlinien, Ziehen ändert die Breite, kurzer Klick klappt ein, eine beschriftete Lasche klappt wieder auf, Pfeiltasten und Pos1 am Greifer, Breiten je Gerät gemerkt; am Handy eine Spalte nach der anderen mit Weg zurück. Messen: Projekte, Aufmaße, Aufmaß. Werkbank: Bereiche, der Bereich (ohne Mitte, bis ein Bereich eine Liste hat). | Dieselben Handgriffe wie in Ablago; übernommen, nicht neu erfunden. |
