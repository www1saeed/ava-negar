# AVA Negar bei Google Play einreichen

Stand: 30. Dezember 2026, App-Version 0.3.0. Menünamen in der Play Console können je nach Sprache und Zeitpunkt leicht abweichen.

**Ablauf:** Version 0.3.1 bauen → Konto → App anlegen → Store-Eintrag → App-Inhalte → geschlossener Test (12 Tester, 14 Tage) → Produktionszugriff → Veröffentlichung

---

## 1. Vor dem Hochladen: Version 0.3.1 bauen

Version 0.3.0 nicht einreichen: Sie fragt noch bei GitHub nach Updates, und der Datenschutz-Link fehlt in der App. Im Code ist beides behoben und gilt ab dem nächsten Release:

- **Eigener Build für Google Play** (`npm run build:play`): kein Update-Hinweis, keine Update-Einstellung, kein Link zur APK. Der Release-Workflow baut damit das **AAB**. Die **APK** auf GitHub behält den Update-Hinweis.
- **Datenschutz-Link** unter „Über AVA Negar“ und in den Einstellungen
- **Feature-Grafiken** ohne Alphakanal, wie Google es verlangt
- **Datenschutzerklärung** nennt den Unterschied zwischen APK und Google-Play-Version

So geht es weiter:

1. Änderungen nach `main` übernehmen. Damit erscheint auch die neue Datenschutzerklärung auf der Website.
2. Tag `v0.3.1` pushen (versionCode 301). Der Workflow „Release“ hängt `ava-negar-0.3.1.aab` an das GitHub-Release.
3. Die App auf einem Handy testen.

Ebenfalls in Ordnung: Ziel-API 37 (verlangt wird mindestens 36), 64-Bit-Bibliotheken mit 16-KB-Ausrichtung, Textlängen, App-Symbol und Screenshot-Größen.

---

## 2. Entwicklerkonto anlegen

Bereithalten: Google-Konto, Ausweis, Kreditkarte (keine Prepaid-Karte), Android-Handy.

1. <https://play.google.com/console/signup> öffnen und anmelden.
2. Kontotyp **Privat / Für mich selbst** wählen.
3. Eingaben:

| Feld                           | Eingabe                                                     |
| ------------------------------ | ----------------------------------------------------------- |
| Entwicklername (öffentlich)    | `Saeed Hatami` oder ein eigener Name                        |
| Rechtlicher Name und Adresse   | genau wie im Ausweis                                        |
| Kontakt-E-Mail und Telefon     | für Google                                                  |
| Entwickler-E-Mail (öffentlich) | am besten eine eigene Adresse nur für die App               |
| Händlerstatus (EU)             | selbst einschätzen: Google fragt, ob du gewerblich handelst |

4. Einmalig 25 USD zahlen.
5. E-Mail-Adressen und Telefon per Code bestätigen, Ausweis hochladen.
6. Die **Play-Console-App** auf dem Android-Handy installieren und den Gerätezugriff bestätigen.

> **Öffentlich sichtbar** sind bei privaten Konten rechtlicher Name, Land und Entwickler-E-Mail. Das Telefon kommt bei Händlerstatus dazu, die volle Adresse, wenn du mit Apps Geld verdienst.

---

## 3. App anlegen

**Alle Apps → App erstellen**

| Feld                                                    | Eingabe                            |
| ------------------------------------------------------- | ---------------------------------- |
| App-Name                                                | `آوا نگار – گفتار به متن فارسی`    |
| Paketname                                               | `org.avanegar.app` (**endgültig**) |
| Standardsprache                                         | Persisch (fa-IR)                   |
| App oder Spiel                                          | App                                |
| Kostenlos oder kostenpflichtig                          | Kostenlos                          |
| Kontakt-E-Mail                                          | deine Entwickler-E-Mail            |
| Programmrichtlinien, US-Exportgesetze, Play App Signing | lesen und bestätigen               |

---

## 4. Store-Eintrag

**Nutzer gewinnen → Store-Präsenz → Hauptstore-Eintrag**. Zuerst Persisch ausfüllen, dann über **Übersetzungen verwalten** Englisch (en-US) und Deutsch (de-DE) hinzufügen.

Bilder je Sprache aus `store/android/<fa-IR | en-US | de-DE>/images/`:

| Feld                      | Datei                                |
| ------------------------- | ------------------------------------ |
| App-Symbol                | `icon.png`                           |
| Feature-Grafik            | `featureGraphic.png`                 |
| Smartphone-Screenshots    | `phoneScreenshots/1.png` bis `6.png` |
| Tablet-Screenshots, Video | leer lassen                          |

**Store-Einstellungen:** Kategorie **Produktivität**, Website `https://ava.1irani.com`, E-Mail wie oben, Telefon leer.

### Persisch (fa-IR)

**App-Name** (29 von 30 Zeichen)

```text
آوا نگار – گفتار به متن فارسی
```

**Kurzbeschreibung** (77 von 80 Zeichen)

```text
تبدیل گفتار فارسی به متن، بدون اینترنت: ضبط صدا یا فایل صوتی و متن تمیز فارسی
```

**Vollständige Beschreibung** (2132 von 4000 Zeichen)

```text
آوا نگار گفتار فارسی را همان‌جا روی گوشی شما و بدون اینترنت به متن تمیز فارسی تبدیل می‌کند. بازشناسی روی گوشی شما انجام می‌شود. بدون حساب کاربری و بدون تبلیغ.

<b>صددرصد روی دستگاه</b>
• بازشناسی گفتار با sherpa-onnx روی خود دستگاه انجام می‌شود. پس از یک بار بارگیری مدل، در حالت هواپیما هم کار می‌کند.
• مدل‌های فارسی «شنوا» با نرخ خطای واژه‌ای ۱۲٫۵٪ (مدل پیش‌فرض، معیار FLEURS-fa) یا Whisper small.
• وارد کردن مدل بدون اینترنت از یک پوشه.

<b>متن فارسی تمیز</b>
• نگار «ي» و «ك» عربی، نیم‌فاصله‌ها، رقم‌ها و نشانه‌ها را خودکار درست می‌کند.
• نشانه‌گذاری دلخواه (، . ؟) با مدلی به حجم ۶۰ مگابایت؛ برخی نشانه‌ها نادرست‌اند.
• مکث‌های بلند بند تازه می‌سازند؛ عددهای نوشته‌شده با حروف را می‌توان به شکل رقم نوشت (در تنظیمات روشن کنید).
• مقایسهٔ واژه به واژهٔ متن خام و ویرایش‌شده.
• شکل‌های گفتاری (دیگه، نمیتونم) را نگه دارید، پیشنهاد بگیرید یا به نوشتاری تبدیل کنید – واژه به واژه یا کل متن یک‌جا، با امکان بازگردانی.

<b>پیشنهاد هوشمند واژه</b>
• واژه‌هایی که بازشناس درباره‌شان مطمئن نبود نشان‌دار می‌شوند؛ با یک ضربه گزینه‌ها را ببینید و اگر روشن کرده باشید، آنچه گفته شده را بشنوید.
• بازبینی سریع از یک واژهٔ نامطمئن به بعدی می‌پرد.
• آوا نگار از گزینه‌های برگزیده و واژه‌هایی که از نو می‌نویسید یاد می‌گیرد – فقط روی دستگاه شما. فهرست را می‌توانید برون‌بری و درون‌بری کنید.

<b>ضبط و فایل</b>
• با میکروفون بگویید؛ متن در جای مکان‌نما می‌آید. ضبط با صفحهٔ قفل هم ادامه می‌یابد.
• تبدیل فایل‌های صوتی (WAV، MP3، M4A، OGG، FLAC و WAVهای قدیمی ADPCM)، حتی چندساعته: فایل‌های بلند در پایان جمله تکه می‌شوند.
• تبدیل پیام‌های صوتی که از برنامه‌های دیگر هم‌رسانی می‌کنید.
• کپی یا هم‌رسانی متن، یا ذخیرهٔ آن به شکل فایل متنی، سند Word یا زیرنویس (SRT).

<b>ساخته‌شده برای فارسی</b>
• رابط راست‌به‌چپ به فارسی، انگلیسی یا آلمانی با قلم وزیرمتن، روشن یا تیره.
• نواری باریک بالای صفحه‌کلید برای نیم‌فاصله، « » ؟ ، ؛ و رقم‌های فارسی.

<b>رایگان و متن‌باز</b>
بدون تبلیغ، ردیابی و تحلیل آماری. کد منبع: github.com/www1saeed/ava-negar
نسخهٔ وب (روی آیفون و آیپد هم) و افزونهٔ مرورگر: ava.1irani.com

پروانهٔ مدل‌ها: شنوا ۱۱۵M و مدل نشانه‌گذاری Apache-2.0، شنوا کوچیک و ریزه cc-by-nc-4.0 (فقط استفادهٔ غیرتجاری)، Whisper با پروانهٔ MIT.
```

### Englisch (en-US)

**App-Name** (29 von 30 Zeichen)

```text
AVA Negar – Persian Dictation
```

**Kurzbeschreibung** (76 von 80 Zeichen)

```text
Offline Persian speech to text: dictate or convert audio into clean Persian.
```

**Vollständige Beschreibung** (2204 von 4000 Zeichen)

```text
AVA Negar turns Persian speech into clean Persian text – right on your phone, without the internet. Recognition runs on your phone. No account or ads.

<b>100 % on the device</b>
• Speech recognition runs locally with sherpa-onnx. After a one-time model download it works in flight mode.
• Persian models (Shenava) with a word error rate of 12.5 % (default model, FLEURS-fa benchmark), or Whisper small.
• Import models offline from a folder.

<b>Clean Persian text</b>
• Negar fixes Arabic ي/ك, half-spaces, digits and punctuation automatically.
• Optional punctuation marks (، . ؟) from a model of 60 MB; some are wrong.
• Long pauses start a new paragraph; numbers in words can be written as digits (turn it on in the settings).
• Compare raw and cleaned text word by word.
• Colloquial forms (دیگه، نمیتونم) can be kept, offered or converted to written Persian – word by word or the whole text at once, with undo.

<b>Smart word suggestions</b>
• Words the recognizer was unsure about are marked; tap one to see its variants and, if you turn it on, to hear what was said.
• Quick review jumps from one uncertain word to the next.
• AVA Negar learns from the variants you pick and the words you retype – on your device only. Export and import the list.

<b>Recordings and files</b>
• Dictate with the microphone; the text is inserted at the cursor. Recording goes on with the screen locked.
• Convert audio files (WAV, MP3, M4A, OGG, FLAC, also old ADPCM WAV), even hours long: long recordings are split where a sentence ends.
• Convert voice messages shared from other apps.
• Copy or share the text, or save it as a text file, Word document or subtitles (SRT).

<b>Made for Persian</b>
• Right-to-left interface in Persian, English or German, Vazirmatn font, light or dark.
• A slim bar above the keyboard for the half-space, « » ؟ ، ؛ and Persian digits.

<b>Free and open source</b>
No ads, no tracking, no analytics. Source code: github.com/www1saeed/ava-negar
Also available as a web app (also on iPhone and iPad) and as a browser add-on: ava.1irani.com

Model licences: Shenava 115M and the punctuation model Apache-2.0, Shenava Koochik and Rizeh cc-by-nc-4.0 (non-commercial use), Whisper MIT.
```

### Deutsch (de-DE)

**App-Name** (30 von 30 Zeichen)

```text
AVA Negar – Persisch diktieren
```

**Kurzbeschreibung** (74 von 80 Zeichen)

```text
Persische Spracherkennung offline: diktieren oder Audio in Text umwandeln.
```

**Vollständige Beschreibung** (2435 von 4000 Zeichen)

```text
AVA Negar wandelt persische Sprache in sauberen persischen Text um – direkt auf deinem Handy, ohne Internet. Die Erkennung läuft auf deinem Handy. Kein Konto, keine Werbung.

<b>100 % auf dem Gerät</b>
• Die Spracherkennung läuft lokal mit sherpa-onnx. Nach dem einmaligen Laden eines Modells funktioniert sie im Flugmodus.
• Persische Modelle (Shenava) mit 12,5 % Wortfehlerrate (Standardmodell, FLEURS-fa) oder Whisper small.
• Modelle offline aus einem Ordner importieren.

<b>Sauberer persischer Text</b>
• Negar korrigiert arabisches ي/ك, Halbleerzeichen, Ziffern und Satzzeichen automatisch.
• Satzzeichen (، . ؟) auf Wunsch von einem Modell mit 60 MB; manche sind falsch.
• Lange Pausen beginnen einen neuen Absatz; Zahlwörter lassen sich als Ziffern schreiben (in den Einstellungen einschalten).
• Rohtext und bereinigten Text Wort für Wort vergleichen.
• Umgangssprachliche Formen (دیگه، نمیتونم) behalten, anbieten oder in Schriftsprache umwandeln – Wort für Wort oder den ganzen Text auf einmal, mit Rückgängig.

<b>Kluge Wortvorschläge</b>
• Wörter, bei denen die Erkennung unsicher war, sind markiert; ein Tipp zeigt die Varianten und spielt, wenn du es einschaltest, das Gesagte ab.
• Die schnelle Durchsicht springt von einem unsicheren Wort zum nächsten.
• AVA Negar lernt aus gewählten Varianten und umgetippten Wörtern – nur auf deinem Gerät. Die Liste lässt sich exportieren und importieren.

<b>Aufnahmen und Dateien</b>
• Mit dem Mikrofon diktieren; der Text kommt an die Cursorposition. Die Aufnahme läuft bei gesperrtem Bildschirm weiter.
• Audiodateien (WAV, MP3, M4A, OGG, FLAC, auch alte ADPCM-WAV) umwandeln, auch stundenlange: lange Aufnahmen werden am Satzende geteilt.
• Sprachnachrichten umwandeln, die du aus anderen Apps teilst.
• Den Text kopieren, teilen oder als Textdatei, Word-Dokument oder Untertitel (SRT) speichern.

<b>Für Persisch gemacht</b>
• Oberfläche von rechts nach links auf Persisch, Englisch oder Deutsch, Schrift Vazirmatn, hell oder dunkel.
• Eine schmale Leiste über der Tastatur für Halbleerzeichen, « » ؟ ، ؛ und persische Ziffern.

<b>Kostenlos und Open Source</b>
Keine Werbung, kein Tracking, keine Analyse. Quellcode: github.com/www1saeed/ava-negar
Auch als Web-App (auch für iPhone und iPad) und als Browser-Add-on: ava.1irani.com

Modell-Lizenzen: Shenava 115M und das Satzzeichen-Modell Apache-2.0, Shenava Koochik und Rizeh cc-by-nc-4.0 (nicht kommerziell), Whisper MIT.
```

---

## 5. App-Inhalte

**Überwachen und verbessern → Richtlinien → App-Inhalte**. Die Antworten hier sind auf Englisch, weil internationale Prüfer sie lesen.

| Erklärung                  | Antwort                                       |
| -------------------------- | --------------------------------------------- |
| Datenschutzerklärung       | `https://ava.1irani.com/en/privacy/`          |
| Werbung                    | Nein                                          |
| App-Zugriff / Anmeldedaten | Alle Funktionen sind ohne Anmeldung verfügbar |
| Werbe-ID                   | Nein                                          |
| Zielgruppe                 | 13–15, 16–17, 18 und älter                    |
| Spricht die App Kinder an? | Nein                                          |
| Behörden-App               | Nein                                          |
| Finanzfunktionen           | Keine                                         |
| Gesundheitsfunktionen      | Keine                                         |
| Nachrichten-App            | Nein                                          |

### Altersfreigabe

Kategorie **Dienstprogramm, Produktivität, Kommunikation oder Sonstiges**. Fragen zu Gewalt, Sexualität, Sprache, Drogen, Glücksspiel, Käufen, Standortfreigabe und Kontakt zwischen Nutzern: **Nein**.

### Datensicherheit

Erfasst oder teilt die App erforderliche Nutzerdatentypen? **Nein**

- Audio und Text werden nur auf dem Gerät verarbeitet. Das gilt laut Google nicht als Erfassen.
- Text teilt nur der Nutzer selbst über das Android-Menü. Dafür gibt es eine Ausnahme.
- **Selbst abwägen:** Beim Laden der Modelle sieht Hugging Face die IP-Adresse. Android kann Einstellungen und gelernte Korrekturen im Google-Backup des Nutzers sichern. Beides nennt die Datenschutzerklärung. Googles Hilfeseite beantwortet diese zwei Fälle nicht ausdrücklich; „Nein“ ist meine Einschätzung.

### Vordergrunddienst: Mikrofon

Der Abschnitt erscheint, sobald ein AAB hochgeladen ist. Anwendungsfall: **Background Audio Access** (Sprachaufnahme).

Beschreibung der Funktion:

```text
AVA Negar is a dictation app that turns Persian speech into text on the device. The user starts a recording by tapping the microphone button in the app. The foreground service keeps this recording going while the screen is locked or another app is open. A notification shows the running recording and has a button to stop it. The service ends as soon as the recording stops. It never starts by itself.
```

Folgen, wenn der Dienst verzögert oder unterbrochen wird:

```text
If the service is deferred or interrupted, the microphone is cut off as soon as the screen locks or the user switches apps. The rest of the dictation is lost and cannot be recovered, because the user's speech happens in real time.
```

Video (Bildschirmaufnahme von etwa 30–60 Sekunden, als nicht gelistetes YouTube-Video):

1. App öffnen, Mikrofon antippen, einige Worte sprechen
2. Zu einer anderen App wechseln, weitersprechen
3. Bildschirm sperren und wieder entsperren
4. Benachrichtigung zeigen, dort die Aufnahme beenden
5. In der App den erkannten Text zeigen

Vorher ein Modell laden und Benachrichtigungen erlauben. Zeigt die Bildschirmaufnahme den Sperrbildschirm nicht, mit einem zweiten Handy filmen.

### Hinweis für Prüfer

Einfügen, wo die Console Anweisungen zulässt:

```text
No account is needed. The app needs a speech model, which is downloaded once:
1. Open the model settings and download "Shenava Rizeh" (38 MB, the smallest model).
2. Go back, tap the microphone and allow microphone access.
3. Speak Persian, then tap the button again. The text appears in the editor.
You can also convert an audio file that contains Persian speech.
After the download, speech recognition works offline.
```

---

## 6. Geschlossener Test

Pflicht für private Konten, die nach dem 13.11.2023 angelegt wurden: mindestens **12 Tester**, die **14 Tage ohne Unterbrechung** angemeldet sind. Lade besser 15 bis 20 ein. Interne Tests zählen nicht.

### 6.1 Signaturschlüssel festlegen

Damit Play-Version und GitHub-APK austauschbar bleiben, brauchen beide denselben Schlüssel.

1. In der App-Signatur-Verwaltung (**Protected with Play → Play Store distribution → Manage Play app signing**) **Schlüssel ändern** wählen.
2. **Eine Kopie des eigenen App-Signaturschlüssels bereitstellen** wählen und der Anleitung mit dem PEPK-Tool folgen.
3. Den Keystore nehmen, mit dem GitHub Actions signiert (Secret `ANDROID_KEYSTORE_BASE64`, Alias aus `ANDROID_KEY_ALIAS`).
4. Danach den SHA-256-Fingerabdruck in der Console mit deinem vergleichen:

```powershell
keytool -list -v -keystore ava-negar-upload.jks -alias upload
```

> **Vor dem Test erledigen.** Google erlaubt den Wechsel nur, bis ein Release im offenen Test oder in der Produktion ausgerollt ist. Tester mit anders signierter Version müssten außerdem neu installieren. Keystore und Passwort nie weitergeben oder ins Repository legen.

### 6.2 Release anlegen

1. **Testen und veröffentlichen → Testen → Geschlossene Tests → Track verwalten**
2. **Länder/Regionen:** alle Länder, in denen deine Tester sind, oder einfach alle
3. **Tester:** E-Mail-Liste `AVA Negar Tester` mit den Google-Konten anlegen; Feedback-Adresse eintragen
4. **Neuen Release erstellen** und `ava-negar-0.3.1.aab` aus dem GitHub-Release hochladen (nicht die APK)
5. Release-Name: `0.3.1`
6. Versionshinweise einfügen:

```text
<fa-IR>
نخستین نسخهٔ آوا نگار در گوگل پلی:
• تبدیل گفتار فارسی به متن روی خود گوشی، بدون اینترنت پس از بارگیری مدل
• ضبط با میکروفون یا تبدیل فایل صوتی
• درست کردن خودکار نیم‌فاصله، حروف و نشانه‌ها
• ذخیره به شکل فایل متنی، سند Word یا زیرنویس
</fa-IR>
<en-US>
First version of AVA Negar on Google Play:
• Persian speech to text on your phone, offline after the model download
• Dictate with the microphone or convert audio files
• Automatic correction of half-spaces, letters and punctuation
• Save as a text file, Word document or subtitles
</en-US>
<de-DE>
Erste Version von AVA Negar bei Google Play:
• Persische Sprache auf dem Handy in Text umwandeln, nach dem Laden des Modells offline
• Mit dem Mikrofon diktieren oder Audiodateien umwandeln
• Halbleerzeichen, Buchstaben und Satzzeichen automatisch korrigieren
• Als Textdatei, Word-Dokument oder Untertitel speichern
</de-DE>
```

7. **Weiter → Speichern**, dann unter **Veröffentlichungsübersicht** alle Änderungen zur Prüfung senden.

### 6.3 Tester einladen

Der Link gilt, sobald Google den Test freigegeben hat. Vergleiche ihn mit dem Link in der Console.

**Persisch**

```text
سلام! برای انتشار برنامه‌ام «آوا نگار» در گوگل پلی به چند آزمایش‌کننده نیاز دارم. این برنامه گفتار فارسی را روی خود گوشی به متن تبدیل می‌کند.

۱. نشانی جیمیلی را که در گوگل پلی گوشی‌تان استفاده می‌کنید برایم بفرستید.
۲. پس از خبر من، این پیوند را با همان حساب باز کنید و آزمایش‌کننده شوید:
https://play.google.com/apps/testing/org.avanegar.app
۳. برنامه را از گوگل پلی نصب کنید و یک مدل بارگیری کنید.
۴. دست‌کم ۱۴ روز پشت سر هم عضو آزمایش بمانید و چند بار از برنامه استفاده کنید.

لطفاً بنویسید چه چیزی خوب بود و چه چیزی درست کار نکرد. سپاسگزارم!
```

**Englisch**

```text
Hi! I need a few testers to publish my app AVA Negar on Google Play. It turns Persian speech into text right on your phone.

1. Send me the Gmail address you use for Google Play on your phone.
2. When I let you know, open this link with the same account and become a tester:
https://play.google.com/apps/testing/org.avanegar.app
3. Install the app from Google Play and download a model.
4. Stay in the test for at least 14 days in a row and use the app a few times.

Please tell me what you liked and what did not work. Thank you!
```

**Deutsch**

```text
Hallo! Ich brauche ein paar Tester, um meine App AVA Negar bei Google Play zu veröffentlichen. Sie wandelt persische Sprache direkt auf dem Handy in Text um.

1. Schick mir die Gmail-Adresse, die du auf deinem Handy für Google Play nutzt.
2. Sobald ich Bescheid gebe, öffne diesen Link mit demselben Konto und werde Tester:
https://play.google.com/apps/testing/org.avanegar.app
3. Installiere die App über Google Play und lade ein Modell.
4. Bleib mindestens 14 Tage am Stück im Test und nutze die App ein paar Mal.

Schreib mir bitte, was dir gefallen hat und was nicht funktioniert. Danke!
```

Während des Tests Rückmeldungen und Korrekturen mit Datum notieren. Google fragt danach.

---

## 7. Produktionszugriff beantragen

Nach 14 Tagen: **Dashboard → Produktionszugriff beantragen**. Die Prüfung dauert laut Google meist höchstens sieben Tage. Alles in `[…]` durch echte Angaben ersetzen und nichts behaupten, was nicht stimmt.

**Wie leicht war es, Tester zu finden?** Ehrlich auswählen.

**Wie haben die Tester die App genutzt?**

```text
[NUMBER] testers used the app on their own Android phones. They used [dictation with the microphone, audio file conversion, sharing voice messages, export]. We expect production users to use the app in the same way. Differences: [NONE / DESCRIBE].
```

**Welches Feedback gab es, und wie wurde es gesammelt?**

```text
Feedback was collected by [email / messenger / GitHub issues]. Testers liked [POINTS]. They reported [PROBLEMS] and suggested [IDEAS].
```

**Für wen ist die App?**

```text
People aged 13 and over who write Persian: students, journalists, writers and anyone who wants to dictate Persian text or turn Persian recordings into text.
```

**Welchen Nutzen hat sie?**

```text
AVA Negar turns Persian speech into clean Persian text on the device. After a one-time model download it works offline. It needs no account, shows no ads and does not upload audio or text. It also corrects half-spaces, letters and punctuation, which general dictation tools often get wrong in Persian.
```

**Erwartete Installationen im ersten Jahr:** realistisch schätzen, zum Beispiel die kleinste oder zweitkleinste Stufe.

**Was hast du nach dem Test geändert?**

```text
Based on the closed test we [FIXED / IMPROVED ...] in version [VERSION].
```

**Warum ist die App bereit?**

```text
The main features were tested on [NUMBER] devices with Android [VERSIONS]. All serious problems reported in the test are fixed, and automated tests run for every release. There are no known crashes. [ONLY IF TRUE]
```

---

## 8. Veröffentlichen

1. **Testen und veröffentlichen → Produktion → Länder/Regionen** wählen.
2. **Neuen Release erstellen**, das getestete AAB aus der Bibliothek übernehmen und die Versionshinweise aus 6.2 einfügen.
3. Warnungen lesen, speichern und zur Prüfung senden.
4. Nach der Freigabe ist die App hier erreichbar: `https://play.google.com/store/apps/details?id=org.avanegar.app`

**Spätere Updates:** Jeder Upload braucht einen höheren versionCode. Der Release-Workflow berechnet ihn aus dem Tag, zum Beispiel `v0.3.2` → 302. `v0.3.2-rc.1` und `v0.3.2` ergeben denselben Code, deshalb nur eine der beiden Versionen hochladen.

---

## 9. Checkliste

- [ ] Änderungen in `main`, Datenschutzerklärung auf der Website aktualisiert
- [ ] Version 0.3.1 gebaut und auf einem Handy getestet
- [ ] Konto, Ausweis und Android-Gerät bestätigt
- [ ] Store-Eintrag in drei Sprachen
- [ ] Alle App-Inhalte ausgefüllt, Video verlinkt
- [ ] Eigener Signaturschlüssel hinterlegt, Fingerabdruck verglichen
- [ ] Mindestens 12 Tester, 14 Tage am Stück
- [ ] Produktionszugriff beantragt und erhalten
- [ ] Produktions-Release eingereicht

## Quellen

- [Testpflicht für neue private Konten](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Updates nur über Google Play, Regeln für Vordergrunddienste](https://support.google.com/googleplay/android-developer/answer/16559646)
- [Erklärung zu Vordergrunddiensten](https://support.google.com/googleplay/android-developer/answer/13392821)
- [Datenschutzerklärung und Nutzerdaten](https://support.google.com/googleplay/android-developer/answer/10144311)
- [Datensicherheit](https://support.google.com/googleplay/android-developer/answer/10787469)
- [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756)
- [Konto registrieren](https://support.google.com/googleplay/android-developer/answer/6112435) und [Angaben zum Konto](https://support.google.com/googleplay/android-developer/answer/13628312)
- [App anlegen](https://support.google.com/googleplay/android-developer/answer/9859152)
- [Bilder](https://support.google.com/googleplay/android-developer/answer/9866151)
- [Ziel-API](https://support.google.com/googleplay/android-developer/answer/11926878)
- [16-KB-Seiten](https://developer.android.com/guide/practices/page-sizes)
