# AVA Negar veröffentlichen: Schritt für Schritt

Die Android-App gibt es vorerst nur als signierte APK direkt aus den GitHub-Releases (Download-Seite der Website); die App weist selbst auf neue Versionen hin. Google Play (Teil 1) ist für später, wenn sich die einmaligen 25 USD lohnen. Dafür muss dann derselbe Signaturschlüssel zu Play (siehe 1.5), damit die Nutzer der APK weiter updaten können.

Diese Anleitung führt durch die Veröffentlichung der Android-App bei Google Play und des Browser-Add-ons im Chrome Web Store, bei Microsoft Edge Add-ons und bei addons.mozilla.org (Firefox). Alle Texte und Bilder liegen in diesem Ordner:

| Was                                                                      | Wo                                                 |
| ------------------------------------------------------------------------ | -------------------------------------------------- |
| Play-Texte (Titel, Kurz- und Langbeschreibung)                           | `android/<fa-IR, en-US, de-DE>/*.txt`              |
| Play-Neuerungen je Version (Dateiname = versionCode, 0.3.0 = 300)        | `android/<Sprache>/changelogs/300.txt`             |
| Play-Bilder (Icon 512, Feature-Grafik 1024×500, 6 Screenshots 1080×1920) | `android/<Sprache>/images/`                        |
| Add-on-Texte                                                             | `extension/<fa, en, de>/listing.md`                |
| Add-on-Bilder (3 Screenshots 1280×800, Promo 440×280 und 1400×560)       | `extension/<Sprache>/`                             |
| Add-on-Icon 128×128, Edge-Logo 300×300                                   | `extension/icon-128.png`, `extension/logo-300.png` |
| Antworten für Prüfer (Berechtigungen, Datenschutz, Build-Anleitung)      | `extension/review-notes.md`                        |

Die drei Add-on-Screenshots je Sprache macht `npm run build:extension` und danach `node scripts/store-addon-pictures.mjs` neu, die sechs App-Screenshots je Sprache `npm run build:pages` und danach `node scripts/store-app-pictures.mjs` (beide laden einmal die Modelle).

Datenschutzerklärung (verlangen alle Stores): https://ava.1irani.com/en/privacy/ (de: `/de/privacy/`, fa: `/privacy/`).

---

## Teil 0: Einmalig vorbereiten (ca. 30 Minuten)

### 0.1 Upload-Schlüssel für Android erzeugen

Google Play verwaltet den eigentlichen Signaturschlüssel der App („Play App Signing“). Du brauchst nur einen **Upload-Schlüssel**, mit dem die CI das AAB signiert.

1. Auf einem Rechner mit Java (JDK 17 oder neuer) ausführen:

   ```powershell
   keytool -genkeypair -v -keystore ava-negar-upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
   ```

   keytool fragt nach einem Passwort und nach Name/Organisation (Name genügt).

2. Die Datei `ava-negar-upload.jks` und das Passwort **sicher aufbewahren** (Passwortmanager plus Backup). Niemals ins Repository legen.
3. Die Datei für GitHub in Base64 umwandeln:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("ava-negar-upload.jks")) | Set-Clipboard
   ```

4. Auf GitHub: Repository → Settings → Secrets and variables → Actions → „New repository secret“, vier Secrets anlegen:
   - `ANDROID_KEYSTORE_BASE64`: der Inhalt der Zwischenablage
   - `ANDROID_KEYSTORE_PASSWORD`: das Keystore-Passwort
   - `ANDROID_KEY_ALIAS`: `upload`
   - `ANDROID_KEY_PASSWORD`: das Schlüssel-Passwort (bei keytool meist dasselbe)

### 0.2 Erstes Release bauen

1. Einen Tag pushen, zum Beispiel:

   ```powershell
   git tag v0.1.0
   ```

   ```powershell
   git push origin v0.1.0
   ```

2. Der Workflow „Release“ baut alles und hängt es an ein GitHub-Release:
   - `ava-negar-0.1.0.aab`: für Google Play
   - `ava-negar-0.1.0.apk`: für den direkten Download
   - `ava-negar-extension-chrome-0.1.0.zip`: für Chrome und Edge
   - `ava-negar-extension-firefox-0.1.0.zip`: für Firefox
   - `ava-negar-source-0.1.0.zip`: Quellcode für die Firefox-Prüfung

   Die beiden Add-on-ZIPs gibt es nur bei stabilen Tags (`v0.1.0`), nicht bei Vorabversionen (`v0.1.0-rc.1`): Im Add-on steht für beide dieselbe Version 0.1.0, und die Stores verlangen bei jedem Upload eine höhere.

3. Mir danach Bescheid geben: Ich stelle auf der Website den APK-Link scharf (`APK_RELEASED = true`).

> **Wichtig:** Die Paket-ID `org.avanegar.app` ist nach dem ersten Upload zu Google Play **endgültig**. Wenn du eine andere willst (z. B. `com.irani1.avanegar`), muss das vorher geändert werden.

---

## Teil 1: Google Play (Android, optional für später)

> Ausführlicher und aktueller, mit allen Texten zum Kopieren: [PLAY-EINREICHUNG.md](PLAY-EINREICHUNG.md). Bei Abweichungen gilt jene Datei.

### 1.1 Entwicklerkonto (einmalig, 25 USD)

1. https://play.google.com/console öffnen, mit deinem Google-Konto anmelden.
2. Kontotyp **„Für mich selbst“** (privat) wählen, die Gebühr von 25 USD zahlen.
3. Identität bestätigen (Ausweis) und eine Kontakt-E-Mail und Telefonnummer hinterlegen. Die Prüfung kann einige Tage dauern.

> **Neue private Konten müssen erst geschlossen testen:** mindestens **12 Tester** über **14 Tage am Stück**, bevor Google die Veröffentlichung für alle freigibt. Am besten sofort Freunde und Familie mit Android-Handy und Google-Konto sammeln.

### 1.2 App anlegen

1. „App erstellen“:
   - App-Name: `آوا نگار – گفتار به متن فارسی`
   - Standardsprache: **Persisch – fa-IR**
   - App oder Spiel: **App**
   - Kostenlos oder kostenpflichtig: **Kostenlos**
2. Die Erklärungen (Richtlinien, US-Exportgesetze) bestätigen.

### 1.3 Store-Eintrag („Hauptstore-Eintrag“)

Für **fa-IR** (Standard) ausfüllen, danach unter „Übersetzungen verwalten“ **en-US** und **de-DE** hinzufügen und genauso füllen:

| Feld                         | Datei                                                       |
| ---------------------------- | ----------------------------------------------------------- |
| App-Name (max. 30)           | `android/<Sprache>/title.txt`                               |
| Kurzbeschreibung (max. 80)   | `android/<Sprache>/short_description.txt`                   |
| Vollständige Beschreibung    | `android/<Sprache>/full_description.txt`                    |
| App-Symbol 512×512           | `android/<Sprache>/images/icon.png`                         |
| Feature-Grafik 1024×500      | `android/<Sprache>/images/featureGraphic.png`               |
| Smartphone-Screenshots (2–8) | `android/<Sprache>/images/phoneScreenshots/1.png` … `6.png` |

Weiter auf der Seite:

- Kategorie: **Produktivität** · Tags: Spracheingabe, Notizen
- E-Mail-Adresse: deine Kontakt-E-Mail (wird öffentlich angezeigt)
- Website: `https://ava.1irani.com`

### 1.4 App-Inhalte (Menü „Richtlinien → App-Inhalte“)

| Abschnitt                                       | Antwort                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Datenschutzerklärung                            | `https://ava.1irani.com/en/privacy/`                                                                                                                                                                                                                                                                                                                 |
| Werbung                                         | **Nein**, die App enthält keine Werbung                                                                                                                                                                                                                                                                                                              |
| App-Zugriff                                     | **Alle Funktionen sind ohne besonderen Zugriff verfügbar.** Hinweis für Prüfer: „Download a speech model once in Models (Shenava Rizeh, 38 MB), then tap the microphone.“                                                                                                                                                                            |
| Einstufung (IARC-Fragebogen)                    | Kategorie **„Dienstprogramme, Produktivität, Kommunikation oder Sonstiges“**, alle Fragen **Nein** → Einstufung „Alle / USK 0“                                                                                                                                                                                                                       |
| Zielgruppe                                      | **13–15, 16–17, 18 und älter** (nicht unter 13, sonst gelten die Familien-Richtlinien); „Spricht die App Kinder an?“ **Nein**                                                                                                                                                                                                                        |
| Datensicherheit                                 | Vor der Veröffentlichung prüfen. Die Spracherkennung läuft lokal. Berücksichtige beim Ausfüllen das Teilen von Text auf Nutzerwunsch und mögliche Android-Systembackups von Einstellungen und gelernten Korrekturen.                                                                                                                                 |
| Vordergrunddienste                              | Typ **Mikrofon** (`FOREGROUND_SERVICE_MICROPHONE`). Beschreibung: „Records the user's dictation, started by the user in the app. It goes on while the screen is locked or another app is open, and can be stopped in the notification.“ Google verlangt dazu ein kurzes Video: Aufnahme starten, Bildschirm sperren, in der Benachrichtigung beenden |
| Behörden-App, Finanzen, Gesundheit, Nachrichten | jeweils **Nein**                                                                                                                                                                                                                                                                                                                                     |

### 1.5 Geschlossener Test (Pflicht für neue Konten)

1. „Testen → Geschlossene Tests“ → Track „Closed testing“ → **Tester**: eine E-Mail-Liste mit mindestens 12 Google-Konten anlegen.
2. „Neuen Release erstellen“ → beim App-Signaturschlüssel **nicht** den von Google erzeugten nehmen, sondern „App-Signaturschlüssel ändern“ → **„Aus Java-Keystore exportieren und hochladen“** und dem Assistenten (PEPK-Tool) mit derselben `release.jks` folgen, mit der die CI signiert. Dann das **AAB** aus dem GitHub-Release hochladen.

   > **Warum:** Die APK im GitHub-Release ist mit diesem Schlüssel signiert, und die App weist auf neue GitHub-Versionen hin. Signiert Google die Play-Version mit einem eigenen Schlüssel, lässt Android die eine nicht über die andere installieren (gleiche Paket-ID, anderer Signaturschlüssel). Mit demselben Schlüssel bleiben beide Wege austauschbar. Das lässt sich nach dem ersten Upload nicht mehr ändern.

3. Versionshinweise (Beispiel fa/en/de):
   - `<fa-IR>نخستین نسخهٔ آزمایشی آوا نگار.</fa-IR>`
   - `<en-US>First test release of AVA Negar.</en-US>`
   - `<de-DE>Erste Testversion von AVA Negar.</de-DE>`
4. Länder: alle (oder gezielt). Zur Prüfung senden.
5. Den Testern den Opt-in-Link schicken. Sie müssen beitreten, die App installieren und **14 Tage** dabeibleiben.

### 1.6 Produktion

1. Nach 14 Tagen erscheint im Dashboard „Zugriff auf Produktion beantragen“: den kurzen Fragebogen zum Test beantworten.
2. Nach der Freigabe: „Produktion → Neuen Release erstellen“ → AAB übernehmen oder neu hochladen → zur Prüfung senden. Die Prüfung dauert meist 1 bis 7 Tage.
3. Mir die Play-Adresse schicken: Ich trage den Store-Link auf der Website ein.

---

## Teil 2: Chrome Web Store (Chrome)

### 2.1 Konto (einmalig, 5 USD)

1. https://chrome.google.com/webstore/devconsole öffnen, mit einem Google-Konto anmelden. Bestätigung in zwei Schritten muss aktiv sein.
2. Die Registrierungsgebühr (5 USD) zahlen und die Kontakt-E-Mail bestätigen.

### 2.2 Eintrag anlegen

1. „+ Neues Element“ → `ava-negar-extension-chrome-<version>.zip` hochladen.
2. **Store-Eintrag** (Sprache Englisch; weitere Sprachen über „Sprachen“ hinzufügen: Deutsch, Persisch):
   - Beschreibung: aus `extension/<Sprache>/listing.md`
   - Kategorie: **Produktivität → Tools**
   - Sprache: Englisch (zusätzlich Deutsch, Persisch)
   - Store-Symbol: `extension/icon-128.png`
   - Screenshots: `extension/<Sprache>/screenshot-1.png` bis `-3.png`
   - Kleine Promo-Kachel: `extension/<Sprache>/promo-small-440x280.png`
   - Marquee (optional): `extension/<Sprache>/promo-marquee-1400x560.png`
   - Website: `https://ava.1irani.com` · Support: `https://github.com/www1saeed/ava-negar/issues`
3. **Datenschutz** (Antworten in `extension/review-notes.md`):
   - Einziger Zweck: Abschnitt „Single purpose“
   - Begründungen für `storage`, `offscreen` und den Host-Zugriff (Content-Script): Abschnitt „Permission justifications“
   - Remote-Code: **Nein**
   - Datennutzung: **keine Kategorie** ankreuzen, die drei Zusicherungen bestätigen
   - Datenschutz-URL: `https://ava.1irani.com/en/privacy/`
4. **Vertrieb:** kostenlos, öffentlich, alle Regionen.
5. „Zur Überprüfung einreichen“. Wegen des Content-Scripts auf allen Seiten kann die Prüfung etwas länger dauern (einige Tage).

---

## Teil 3: Microsoft Edge Add-ons

1. https://partner.microsoft.com/dashboard/microsoftedge öffnen und mit einem Microsoft-Konto als Entwickler registrieren (kostenlos, Konto-Typ „Individual“).
2. „Neue Erweiterung erstellen“ → **dieselbe** Chrome-ZIP hochladen.
3. **Verfügbarkeit:** öffentlich, alle Märkte.
4. **Eigenschaften:**
   - Kategorie: **Produktivität**
   - Datenschutz-URL: `https://ava.1irani.com/en/privacy/`
   - Website: `https://ava.1irani.com`
   - Support: GitHub-Issues
5. **Store-Einträge:** Englisch, Deutsch und Persisch hinzufügen, jeweils:
   - Beschreibung aus `listing.md`
   - Logo: `extension/logo-300.png`
   - Kleine Kachel: `promo-small-440x280.png`
   - Screenshots: `screenshot-1..3.png`
6. Unter „Hinweise für die Zertifizierung“ den Abschnitt „Notes for the reviewer“ aus `review-notes.md` einfügen.
7. Veröffentlichen. Die Prüfung dauert bis zu 7 Werktage.

---

## Teil 4: Firefox (addons.mozilla.org)

1. https://addons.mozilla.org/developers/ öffnen und mit einem Mozilla-Konto anmelden (kostenlos).
2. „Neues Add-on einreichen“ → **„Auf dieser Website“** (gelistet) → `ava-negar-extension-firefox-<version>.zip` hochladen.
3. „Muss der Quellcode eingereicht werden?“ → **Ja** → `ava-negar-source-<version>.zip` hochladen. Das ist nötig, weil der Code mit esbuild gebündelt ist.
4. Hinweise für Prüfer: Abschnitte „Notes for the reviewer“ und „addons.mozilla.org: source code and build“ aus `review-notes.md` einfügen.
5. **Eintrag:**
   - Name und Zusammenfassung: aus `listing.md`
   - Kategorien: **Sprachunterstützung**, **Sonstiges**
   - Support-Website: `https://github.com/www1saeed/ava-negar/issues`
   - Homepage: `https://ava.1irani.com`
   - Lizenz: **MIT**
   - Datenschutzrichtlinie: Link oder Text von `https://ava.1irani.com/en/privacy/`
6. Nach dem Einreichen kommen Beschreibung und Screenshots dazu (`screenshot-1..3.png`), weitere Sprachen über „Andere Sprache hinzufügen“.
7. Die automatische Prüfung läuft sofort, die manuelle dauert bis zu einige Tage.

---

## Teil 5: Danach

- **iPhone und iPad:** Dafür ist nichts zu tun. Die Website erklärt die Installation der PWA über Safari (ab iOS/iPadOS 26).
- **Store-Links:** Sobald es Adressen für Play, Chrome, Edge und Firefox gibt, schick sie mir. Ich trage sie auf der Download-Seite ein.
- **Updates:**
  - Neuen Tag pushen (`v0.1.1` usw.). Dann baut die CI alles neu.
  - Bei Play: AAB als neuen Release hochladen.
  - In den Add-on-Stores: die neue ZIP hochladen, bei Firefox zusammen mit der neuen Quell-ZIP.
- **Optional F-Droid:** Die Texte und Bilder in `store/android/` folgen schon dem fastlane-Aufbau, den F-Droid liest. Dafür müssten sie nur nach `fastlane/metadata/android/` umziehen. Eine Aufnahme ist kostenlos, braucht aber einen Antrag im F-Droid-Repository.
