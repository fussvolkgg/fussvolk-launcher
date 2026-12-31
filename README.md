# FUSSVOLK Launcher

Der Quelltext des Windows-Programms für Mitglieder von [FUSSVOLK](https://fussvolk.gg), einer Gilde deutschsprachiger Streamer in WoW: Forever.

Er liegt hier offen, damit jeder nachlesen kann, was das Programm tut. Laden können ihn nur Mitglieder über „Meine Schmiede“ auf fussvolk.gg. Hier gibt es keinen Download des fertigen Programms. Bietet ihn jemand anders an, stammt er nicht von uns.

## Was er tut
- Er installiert das Addon „Fussvolk“ in WoW: Forever und hält es aktuell. Verändert wird nur der Ordner `Interface/AddOns/Fussvolk`.
- Er liest die Datei `Fussvolk.lua`, in der das Spiel die Daten dieses Addons speichert, und überträgt Tode, Stufen und besiegte Endbosse an fussvolk.gg.
- Er zeigt, ob alles für das Projekt eingerichtet ist, und startet das Spiel auf Knopfdruck.
- Er hält sich selbst aktuell.

## Was er nicht tut
- Er greift nicht in das laufende Spiel ein. Er sieht nur in der Liste der laufenden Programme nach, ob `Wow.exe` läuft.
- Er fragt nie nach einem Passwort. Die Anmeldung läuft im Browser bei Twitch.
- Er liest keine Dateien anderer Addons und durchsucht den Rechner nicht. Das Spiel findet er über den Vermerk von Battle.net und die üblichen Ordner.

## Womit er spricht
Nur mit `https://fussvolk.gg`. Seiten von Twitch und von uns öffnet er im Browser.

## Schutz
- Addon und Aktualisierungen nimmt er nur mit unserer Unterschrift an (Ed25519). Der öffentliche Schlüssel steht in `launcher/quelle/schluessel.ts`. Den geheimen kennt kein Server.
- Der Zugangsschlüssel entsteht auf dem eigenen Rechner und wird mit den Mitteln von Windows verschlüsselt abgelegt. Trennen lässt er sich jederzeit unter „Meine Schmiede“.

## Aufbau
- `launcher/quelle`: das Programm. `kern.ts` enthält alles, was er tut, `haupt.ts` das Fenster und das Symbol neben der Uhr.
- `launcher/fenster`: das Aussehen.
- `web` und `material`: Bilder, Schriften und Gestaltung, die er von der Website übernimmt.
- `launcher/paket.ts` baut das Programm: im Ordner `launcher` erst `npm ci`, dann `npm run paket`. Gebraucht wird Node 26.

Der Ordner `launcher/quelle` entspricht der Fassung, die in `launcher/package.json` steht und die unsere Mitglieder nutzen. Unsere internen Prüfungen und das Werkzeug zum Unterschreiben sind nicht enthalten.

## Sicherheitslücke gefunden?
Bitte nicht öffentlich beschreiben, sondern an info@fussvolk.gg schreiben.

## In English
This is the source code of the FUSSVOLK launcher, published so that anyone can check what it does. It installs and updates one World of Warcraft addon, reads the saved data of that addon, and sends deaths and progress to fussvolk.gg. It never asks for a password and does not interfere with the running game. The program itself is only available to members. Please report security issues to info@fussvolk.gg.

---

© 2026 FUSSVOLK. Alle Rechte vorbehalten, siehe `LICENSE.txt`.

FUSSVOLK ist ein Fan-Projekt und steht in keiner Verbindung zu Blizzard Entertainment. World of Warcraft®, Warcraft® und Blizzard Entertainment® sind Marken oder eingetragene Marken von Blizzard Entertainment, Inc. in den USA und/oder anderen Ländern.
