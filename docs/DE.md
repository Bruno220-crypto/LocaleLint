# LocaleLint auf Deutsch

Mit LocaleLint prüfst du eine Roblox-Übersetzungstabelle vor dem Import. Das Programm läuft lokal im Browser. Du brauchst weder ein Konto noch einen Server.

**[Demo direkt ausprobieren](https://bruno220-crypto.github.io/LocaleLint/?lang=de)** · [Offline herunterladen](https://github.com/Bruno220-crypto/LocaleLint/releases/latest/download/LocaleLint.html) · [English README](../README.md)

## Die Demo in einer Minute

1. Öffne die Demo im Browser oder die heruntergeladene HTML-Datei per Doppelklick. Die mitgelieferte Datei `skyport.csv` enthält absichtlich zwei Fehler und fünf Hinweise.
2. Beim ersten Eintrag `gate.welcome` fehlt der Spielername. Klicke unter dem Textfeld auf **+ {Player_Name}**. Ergänze bei Bedarf das Komma nach „Willkommen“.
3. Klicke auf **Übernehmen** oder drücke **Strg + Enter**. Die Zahl der Fehler sinkt von zwei auf einen. Über **Rückgängig** kannst du deine Änderung zurücknehmen.
4. Über **Exportieren** kannst du eine CSV-Kopie oder einen JSON-Bericht speichern. Zum Vergleich gibt es eine [vollständig korrigierte Tabelle](../examples/clean.csv).

## Deine eigene Datei prüfen

Lade deine Cloud Localization Table über die [Lokalisierungseinstellungen in Roblox](https://create.roblox.com/docs/production/localization/add-translations) herunter. Bewahre das Original als Sicherung auf. Ziehe die UTF-8-Datei ins Browserfenster oder klicke auf **CSV öffnen**.

Die erste Zeile muss eine Spalte `Source` enthalten. Weitere mögliche Überschriften sind `Key`, `Context`, `Example`, `de`, `fr` und `es-MX`. Trenne Felder durch Kommas. Das Programm interpretiert auch andere kurze Kürzel wie `ID` als mögliche Sprache.

**Fehler** zeigen z. B. doppelte Schlüssel, fehlende Platzhalternamen oder denselben Ausgangstext mit identischem Kontext. **Hinweise** betreffen unter anderem leere Übersetzungen und geänderte Zahlenformate. Entscheide selbst, ob diese Änderungen gewollt sind. Die Prozentanzeigen messen den Anteil ausgefüllter Zellen. Sie bewerten keine Übersetzungsqualität.

Ein Klick auf eine Sprache filtert die Liste. Der Export enthält weiterhin alle Sprachen. Die CSV-Kopie bewahrt Zellinhalte, Spaltenfolge und ein vorhandenes UTF-8-BOM. Anführungszeichen und Zeilenenden zwischen Datensätzen können vereinheitlicht werden. Leerzeilen ohne Daten werden ausgelassen.

**Vor dem Hochladen** solltest du alle Änderungen prüfen. Leere Übersetzungen können beim Import vorhandene Übersetzungen entfernen. Teste das Ergebnis im Spiel. Das Werkzeug prüft keine tatsächlichen Änderungen gegenüber dem bisherigen Stand in Roblox.

## Im Terminal

Mit Node.js ab Version 20 kannst du diese Befehle im Projektordner ausführen.

```sh
npm test
npm run build
node bin/localelint.js examples/clean.csv --strict
node bin/localelint.js examples/skyport.csv --locales de,fr --json
```

Der Editor liegt danach unter `dist/LocaleLint.html`. Die Kommandozeile gibt bei bestandener Prüfung 0 zurück. Bei Fehlern liefert sie 1, mit `--strict` auch bei Hinweisen. Für ungültige Argumente und unlesbare oder fehlerhaft aufgebaute Eingabedateien ist der Rückgabewert 2.

## Feedback

[Was hat bei deinem Test funktioniert und wo bist du hängen geblieben?](https://github.com/Bruno220-crypto/LocaleLint/issues/new?template=feedback.yml) Eine kurze Beobachtung hilft. Wenn dein Team Übersetzungen in GitHub verwaltet, kannst du mit der [GitHub Action](CI.md) jeden Pull Request prüfen. Die Prüfung läuft dort auf einem GitHub-Runner. Dateinamen, Schlüssel und Platzhalter können im Protokoll stehen.

Wenn du eine falsche Meldung entdeckst, erstelle bitte einen [Fehlerbericht](https://github.com/Bruno220-crypto/LocaleLint/issues/new/choose). Nutze ein erfundenes Beispiel mit möglichst wenigen Zeilen. Echte Spieldateien und Spielernamen gehören nicht in öffentliche Issues.
