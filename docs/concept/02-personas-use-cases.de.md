# Personas und Anwendungsfälle

Jedes Issue nennt mindestens eine Persona. Anwendungsfälle folgen dem Muster *„Als <Persona> wünsche ich mir <…>, damit ich <…>“*.

## Personas

| Persona | Wer | Was zählt |
| --- | --- | --- |
| **Mara**, die Bewohnerin | Keine IT-Expertin, nur Deutsch. Misst für ein neues Sofa, Vorhänge oder einen Schrank. | Nichts installieren, kein Konto, klare Worte. |
| **Hannah**, die Handwerkerin | Malermeisterin mit kleinem Betrieb. Misst Räume für Angebote, am Android-Handy, oft mit Handschuhen. | Schnell, große Knöpfe, Werte je Raum direkt in ihre Tabelle. |
| **Viktor**, der Vermieter | Vermietet zwei Wohnungen. Braucht die Wohnfläche je Raum für Inserate und die Nebenkostenabrechnung. | Richtige Flächen, Summen je Raum, sauberer Export. |
| **Ben**, der Bastler | Baut mit DomusVox und openPlan3D einen digitalen Zwilling seines Hauses. | Genaue Werte, die er an seinen Grundriss übergeben kann. |
| **Renate**, 68 | Hat einen Laser im Baumarkt gekauft; die Hersteller-App will ein Abo. | Große Schrift, wenige Schritte, nichts geht kaputt. |
| **Jonas**, blind | Nutzt einen Screenreader auf dem Handy. | Jede Messung wird angesagt, jedes Bedienelement hat einen Namen. |
| **Sam**, mit anderem Laser | Hat einen Leica DISTO, keinen Bosch. | Möchte, dass laserlog ihn unterstützt, und hilft gern mit einem Mitschnitt. |
| **Pia**, die Mitwirkende | Entwicklerin, die eine Gerätefamilie ergänzen will. | Klare Adapter-Schnittstelle, Testdaten, ein gut prüfbarer Pull Request. |

## Anwendungsfälle

| ID | Persona | Anwendungsfall | Meilenstein | Stand |
| --- | --- | --- | --- | --- |
| M1 | Mara | Als Mara wünsche ich mir, eine Webseite zu öffnen und meinen Laser zu verbinden, damit ich keine App installieren und kein Konto anlegen muss. | First measure | erledigt |
| M2 | Hannah | Als Hannah wünsche ich mir, dass jeder Druck auf die Lasertaste in einer Liste landet, damit ich einen Raum messen kann, ohne das Handy anzufassen. | First measure | erledigt |
| M3 | Hannah | Als Hannah wünsche ich mir, den Raum einmal festzulegen und kurze Notizen zu ergänzen, damit ich später weiß, welcher Wert die Breite der Küche war. | First measure | erledigt |
| M4 | Hannah, Viktor | Als Hannah wünsche ich mir, die Liste in meine Tabelle zu kopieren oder als CSV zu laden, damit ich das Angebot am Schreibtisch schreiben kann. | First measure | erledigt |
| M5 | Viktor | Als Viktor wünsche ich mir, zwei Werte anzukreuzen und Fläche und Umfang zu sehen, bei drei Werten das Volumen, damit ich keinen Taschenrechner brauche. | First measure | erledigt |
| M6 | Renate | Als Renate wünsche ich mir, Werte von Hand einzutippen, wenn Bluetooth nicht geht, damit ich die Liste auch auf meinem iPad nutzen kann. | First measure | erledigt |
| M7 | Jonas | Als Jonas wünsche ich mir, dass mein Screenreader jede neue Messung ansagt, damit ich messen kann, ohne hinzusehen. | First measure | erledigt |
| M8 | Sam | Als Sam wünsche ich mir, dass laserlog mit meinem Leica DISTO funktioniert, damit ich nicht von Leicas App abhänge. | Every laser | offen |
| M9 | Sam, Pia | Als Sam wünsche ich mir, mitzuschneiden, was mein unbekannter Laser sendet, und das zu teilen, damit jemand die Unterstützung ergänzen kann. | Every laser | offen |
| M10 | Hannah | Als Hannah wünsche ich mir Wandflächen abzüglich Türen und Fenster, damit ich die richtige Menge Farbe bestelle. | Room by room | offen |
| M11 | Viktor | Als Viktor wünsche ich mir die Wohnfläche je Raum und gesamt, damit ich das Inserat richtig ausfülle. | Room by room | offen |
| M13 | Hannah | Als Hannah wünsche ich mir, laserlog auf den Startbildschirm zu legen und offline im Keller zu nutzen, damit ich ohne mobile Daten messen kann. | Room by room | offen |
| M14 | Ben | Als Ben wünsche ich mir, gemessene Längen an DomusVox oder openPlan3D zu schicken, damit mein Grundriss echte Maße bekommt. | Room by room | in Arbeit (#51, #52) |
| M15 | Pia | Als Pia wünsche ich mir, das Bluetooth-Modul als Paket einzubinden, damit meine eigene App mit Lasern sprechen kann. | Later | offen |
| M16 | Hannah | Als Hannah wünsche ich mir Projekte und mehrere Aufmaße je Projekt, damit jeder Kunde und jeder Raum seinen Platz hat. | Sketch and check | offen |
| M17 | Hannah | Als Hannah wünsche ich mir, einen Raum grob mit dem Finger zu skizzieren und einen sauberen Umriss mit rechten Winkeln zu bekommen, damit ich vor Ort nicht wie ein Architekt zeichnen muss. | Sketch and check | offen |
| M18 | Hannah | Als Hannah wünsche ich mir, Türen und Fenster auf Wände zu ziehen, damit die Maßketten sie enthalten. | Sketch and check | offen |
| M19 | Hannah | Als Hannah wünsche ich mir, ein Maß anzutippen und dann mit dem Laser zu messen, damit jeder Wert an der richtigen Stelle landet und einen Haken bekommt. | Sketch and check | offen |
| M20 | Viktor | Als Viktor wünsche ich mir, dass widersprüchliche Maße rot mit Erklärung markiert werden, damit ich nachmesse, bevor ich die Wohnung verlasse. | Sketch and check | offen |
| M21 | Mara | Als Mara wünsche ich mir, mit zwei Fingern oder dem Mausrad zu zoomen, damit ich kleine Maße lesen kann. | Sketch and check | offen |
| M22 | Hannah | Als Hannah wünsche ich mir, Projekte, Räume und Notizen zu durchsuchen, damit ich den Auftrag vom letzten Jahr schnell finde. | Sketch and check | offen |
| M23 | Sam | Als Sam wünsche ich mir, dass die Werkbank meinen Laser findet und mir hilft, einen unbekannten beizusteuern, damit er unterstützt werden kann. | Every laser | offen |
| M24 | Renate | Als Renate wünsche ich mir, einen Fehler oder Wunsch aus der App zu melden, damit ich nicht wissen muss, wie GitHub funktioniert. | Every laser | offen |
| M25 | Viktor | Als Viktor wünsche ich mir, alles (Projekte, Einstellungen) in gängigen Formaten zu exportieren und zu importieren, damit meine Daten nie eingesperrt sind. | Room by room | offen |
| M26 | Ben | Als Ben wünsche ich mir, einen skizzierten Raum in openPlan3D zu öffnen, in 2D und 3D, damit ich dort weiterplanen kann. | Later | offen |
| M27 | Hannah | Als Hannah wünsche ich mir, dass das gerade gewählte Maß in der Skizze von Anfang bis Ende hervorgehoben ist, damit ich auch bei vielen Maßen auf engem Raum weiß, wo ich den Laser anlege. | Room by room | offen |
| M28 | Hannah | Als Hannah wünsche ich mir, beim Messen einen Schacht oder Vorsprung in eine Wand zu setzen und gleich mitzumessen, damit ich den Raum nicht neu zeichnen muss. | Room by room | offen |
| M29 | Viktor | Als Viktor wünsche ich mir, jeden Raum als eigenes Aufmaß zu messen und dann zu sagen, welche Tür im Nachbarraum dieselbe ist, damit laserlog die Räume zu einer Wohnung zusammensetzt. | Room by room | offen |
