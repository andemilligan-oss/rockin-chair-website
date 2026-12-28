# Gig-Karte

`gig-map.html` ist eine separate Seite der bestehenden Band-Website. Sie nutzt Leaflet und OpenStreetMap. `gig-data.js` enthält die öffentlichen Auftrittsdaten; kein Zugriff auf den privaten Terminplan ist beim Laden erforderlich.

## Datenpflege

Der Stand vom 28.12.2026 beruht auf dem Terminplan 2025–2027 (nur vergangene Termine) und älteren Auftrittsunterlagen ab 2018. Die Karte ist kein lückenloser Nachweis für jedes Jahr. Keine Gagen, privaten Namen, Kontaktdaten oder Privatadressen wurden übernommen. Spielortpositionen ohne genaue Koordinaten sind als `approx` oder `town` markiert; Naumburg ist als `uncertain` gekennzeichnet. Die Daten haben pro Ort eine öffentliche geografische Quelle. Ungeprüfte Bandauftritte sind `pending: true` und standardmäßig ausgeblendet. Für weitere Termine das `gigs`-Array ergänzen, Datum `YYYY-MM-DD` und ggf. Uhrzeit/Notiz eintragen. Keine zukünftigen oder abgesagten Termine hinzufügen.

## Fotos

Auf der Karte einen Pin und den gewünschten Auftritt wählen. `Foto hinzufügen` öffnet die eigene Bildauswahl, verkleinert das Bild und speichert eine JPG-Vorschau lokal im Browser. `JPG herunterladen` lädt die automatisch benannte Datei herunter. In GitHub unter `photos/` hochladen und committen. Nach dem Pages-Update wird das Foto öffentlich angezeigt. Ein lokaler Entwurf allein ist nicht öffentlich und wird nicht auf andere Geräte synchronisiert. Fotos können über GitHub ersetzt oder entfernt werden.

## Noch nicht datierte Auftritte

Bestätigte Auftritte ohne Datum sind mit einem stabilen `slot` und leerem `date` erfasst. Sie zählen im Gesamtarchiv. Die Suche auf der Karte bezieht sich nur auf Spielorte; die Auftrittsdaten sind in den jeweiligen Ortsdetails auswählbar. Im Detailbereich Datum auswählen und speichern; ein Entwurf bleibt lokal. Mit „Datumsdatei herunterladen“ die Datei `gig-dates.json` herunterladen, im Hauptordner des Repositorys ersetzen und committen. Alternativ direkt die JSON-Datei ergänzen (`"slot-id": "YYYY-MM-DD"`). Keine zukünftigen Auftritte eintragen. Fotos dieser Auftritte verwenden die stabile Slot-ID statt des Datums, damit sie nach Ergänzung eines Datums erhalten bleiben. Der Termin Frauwalde 29.08.2026 bleibt bis zur Zuordnung zur Feuerwehr oder zum Dorfkrug ungeprüft und wird nicht zusätzlich gezählt.

## Offene Archivhinweise

Noch nicht zugeordnete Datumsnotizen sind in `gig-archive-notes.json` erhalten; sie werden nicht als Spielort dargestellt oder als bestätigte Auftritte gezählt. Alle Dateien im öffentlichen Repository und die angezeigten Auftrittsdaten bleiben öffentlich zugänglich.
