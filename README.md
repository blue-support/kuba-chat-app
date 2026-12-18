# Kuba Chat – Gruppenchat

Eine kleine Gruppenchat-Webapp mit:
- Registrierung/Anmeldung mit Benutzername und Passwort (mindestens 6 Zeichen)
- Gruppen erstellen; pro Gruppe ein gemeinsamer Chat
- 12-stellige Einladungscodes, die nur Besitzer/Admins erstellen können
- Beitrittsanfragen, die Admins annehmen oder ablehnen
- Mitglieder entfernen, sperren und entsperren
- Textnachrichten, Fotos und Audiodateien
- Footer: „Made with ❤ by Kuba_e45“

## Wichtig zu Login-Daten
Die Passwörter werden **nicht** in Firestore gespeichert. Firebase Authentication speichert/verarbeitet sie geschützt. In dieser Demo wird der Benutzername intern in eine synthetische Anmeldeadresse (`name@kuba-chat.invalid`) umgewandelt, damit Firebase E-Mail/Passwort-Authentifizierung verwenden kann. Nutzer brauchen keine echte E-Mail-Adresse, können darüber aber auch keine E-Mail-Passwort-Zurücksetzung erhalten. Für einen öffentlichen Produktivbetrieb ist ein eigener Username-Login-Endpunkt (z. B. Cloud Functions + Admin SDK) besser. Nutze außerdem längere Passwörter als 6 Zeichen.

## 1. Firebase-Projekt erstellen
1. Öffne https://console.firebase.google.com/ und erstelle ein Projekt.
2. Unter **Authentication → Sign-in method** aktiviere **E-Mail/Passwort**.
3. Unter **Firestore Database** erstelle eine Datenbank (Produktionsmodus).
4. Unter **Storage** richte Firebase Storage ein.
5. Unter **Projekteinstellungen → Allgemein → Deine Apps** eine Web-App hinzufügen.
6. Kopiere die Firebase-Konfiguration in `app.js` in `firebaseConfig`.

## 2. Regeln veröffentlichen
- Firebase Console → Firestore Database → Regeln: Inhalt von `firestore.rules` einsetzen und veröffentlichen.
- Firebase Console → Storage → Regeln: Inhalt von `storage.rules` einsetzen und veröffentlichen.

## 3. Lokal starten
Die Seite muss über einen lokalen Webserver geöffnet werden (nicht per Doppelklick auf `index.html`).
Mit installiertem Node.js im Projektordner:
```bash
npx serve .
```
Dann die angezeigte lokale Adresse im Browser öffnen.

## 4. Online stellen
Ein einfacher Weg ist Firebase Hosting:
```bash
npm install -g firebase-tools
firebase login
firebase init hosting
```
Bei der Abfrage zum öffentlichen Ordner den Projektordner bzw. einen passenden Ordner wählen, in dem `index.html`, `style.css` und `app.js` liegen. Danach:
```bash
firebase deploy
```
Alternativ kannst du die Dateien bei Netlify oder einem anderen statischen Webhost veröffentlichen. Firebase Auth, Firestore und Storage bleiben dabei dein Backend.

## Daten, die gespeichert werden
- Firebase Authentication: Kontozugang und Passwort-Hash-Verarbeitung (kein Klartextpasswort in deiner Datenbank).
- Firestore: Benutzernamen, Gruppen, Mitgliedschaften, Einladungen, Anfragen und Nachrichten-Metadaten.
- Firebase Storage: Foto- und Audiodateien.

## Vor echtem öffentlichem Einsatz
Dies ist ein Starterprojekt, kein fertig gehärteter Messenger. Vor öffentlichem Einsatz sollten u. a. Username-Reservierung serverseitig atomar umgesetzt, Rollen-/Gruppenregeln mit Emulator-Tests geprüft, Rate-Limits und Moderations-/Meldeoptionen ergänzt, Dateitypen serverseitig validiert und Datenschutz/Impressum/AGB passend zum Einsatz ergänzt werden. Die gezeigten Firestore-Regeln sind eine Ausgangsbasis und müssen getestet werden.
