# آوا نگار – AVA Negar

[English](../README.md) · **Deutsch** · [فارسی](README.fa.md)

Offline-Spracherkennung für Persisch: sprechen, auf dem Gerät transkribieren, automatisch mit
[Negar](https://github.com/www1saeed/negar) typografisch bereinigen (Virastar: Halbleerzeichen,
persische statt arabischer Glyphen, Satzzeichen, Ziffern). Keine Cloud, kein CDN – die App läuft im
Flugmodus.

Die [neueste Version](https://github.com/www1saeed/ava-negar/releases/latest) ist auf GitHub verfügbar.

Website und Online-App: **https://ava.1irani.com** (Anleitungen, Funktionsweise, Downloads; die App
liegt unter [`/app/`](https://ava.1irani.com/app/)). Schwesterprojekt: [Negar](https://negar.1irani.com/),
der Pinglish-zu-Persisch-Konverter.

## Erste Schritte

1. Öffne die [Web-App](https://ava.1irani.com/app/) in einem Browser mit WebAssembly, Web Workers und privatem Dateispeicher für die Website (OPFS). Unter Android 8.0 oder neuer kannst du die signierte APK aus dem [GitHub-Release](https://github.com/www1saeed/ava-negar/releases/latest) installieren. Auf dem iPhone und iPad öffnest du die Web-App ab iOS bzw. iPadOS 26 in Safari und wählst **Teilen** und dann **Zum Home-Bildschirm**. Um am Computer in Textfelder von Websites zu diktieren, installiere das [Browser-Add-on](#browser-add-on) für [Chrome](https://chromewebstore.google.com/detail/mnofgaomjnnadjpkkkebpfkfnjmfablf), [Edge](https://microsoftedge.microsoft.com/addons/detail/eidddpadcelcgigafagghpahojpabnop) oder [Firefox](https://addons.mozilla.org/firefox/addon/ava/).
2. Öffne **Modelle** und lade einmalig ein Modell herunter oder importiere die Modelldateien aus dem lokalen Speicher. Das Standardmodell Shenava 115M benötigt rund 152 MB Speicherplatz, Shenava Koochik rund 132 MB, Shenava Rizeh rund 38 MB und Whisper Small rund 375 MB. App und Erkennungsmodul benötigen zusätzlichen Speicherplatz.
3. Erlaube den Mikrofonzugriff für eine Aufnahme oder öffne eine vorhandene Audiodatei. Unter Android kannst du auch eine Sprachnachricht aus einer anderen App mit AVA Negar teilen, ebenso mit der installierten Web-App, wo der Browser es unterstützt (Chrome und Edge, nicht Safari oder Firefox). Nach der Einrichtung funktioniert die Transkription offline. Negar kann persische Schreibkonventionen, Abstände und Satzzeichen vereinheitlichen. Prüfe Wortvorschläge im Editor und wähle in den Einstellungen, ob Umgangssprache stehen bleibt, schriftliche Formen vorgeschlagen oder erkannte umgangssprachliche Wörter ersetzt werden. Eine Pause von etwa zwei Sekunden beginnt einen neuen Absatz (nicht mit Whisper); das lässt sich in den Einstellungen abschalten. Zahlwörter lassen sich auf Wunsch als Ziffern schreiben (anfangs aus). Mit „Wörter anhören“ (anfangs aus) lässt sich zu einem angetippten Wort abspielen, was gesagt wurde; der Ton bleibt dann auf dem Gerät, solange sein Text im Editor steht. Der Text lässt sich als Textdatei, Word-Dokument oder, aus einer einzigen Aufnahme oder Datei, als Untertitel speichern (.srt, nicht mit Whisper).

## Tech-Stack

| Bereich         | Wahl                                                                       |
| --------------- | -------------------------------------------------------------------------- |
| Sprache         | TypeScript 6 (`strict`)                                                    |
| UI              | Angular 22 (Standalone, zoneless, Signals, `@if`/`@for`, `inject()`)       |
| Styling         | Tailwind CSS 4, RTL, Schrift Vazirmatn lokal aus `@fontsource/vazirmatn`   |
| Icons           | Lucide-Umrisse aus dem Paket `lucide`, mitgeliefert (nur die genutzten)    |
| Mobile          | Capacitor 9 (Android zuerst, iOS vorbereitet)                              |
| Spracherkennung | eigenes Plugin `capacitor-offline-asr` mit sherpa-onnx 2.0.4 (Android-AAR) |
| Tests / Lint    | Vitest (über `ng test`), ESLint Flat Config, Prettier                      |

## Architektur (hexagonal)

```
src/app/
├─ core/
│  ├─ settings/          AppSettings: Text-Einstellungen (Negar, Wortvorschläge)
│  ├─ domain/            Ports, framework-frei (per ESLint-Regel erzwungen)
│  │  ├─ audio-file-picker.ts       AudioFilePicker
│  │  ├─ speech-model-manager.ts    SpeechModelManager (Modelle wählen, laden, importieren, löschen)
│  │  ├─ speech-to-text-engine.ts   SpeechToTextEngine
│  │  ├─ text-normalizer.ts         TextNormalizer, NegarOptions
│  │  └─ word-suggester.ts          WordSuggester, WordSuggestion
│  └─ di/                InjectionTokens + provideAvaNegar({ asr })
├─ infrastructure/
│  ├─ negar/             NegarNormalizerAdapter, NegarWordSuggesterAdapter (auf Basis von @1irani/negar)
│  ├─ asr/               Modellkatalog, Engines und Modellverwaltung (nativ + Mock)
│  └─ platform/          Kopieren / Teilen, Audiodatei-Auswahl, Einstellungsspeicher
├─ features/transcriber/ Hauptscreen: Store (Signals) + Komponente
├─ features/suggestions/ Wortvorschläge: Store, Markierungsebene, Vorschlagsleiste
├─ features/learning/    gelernte Korrekturen: Store (Negar-Format), Einstellungsbereich
├─ features/settings/    Einstellungsdialog, Modelleinstellungen: Store + Panel
└─ shared/              Icons (Lucide, mitgeliefert) und Tooltip-Direktive
plugins/capacitor-offline-asr/   lokales Capacitor-Plugin (TS-API, Web-Fallback, Android: Aufnahme, Download, sherpa-onnx)
```

DI-Tokens: `SPEECH_TO_TEXT_ENGINE`, `SPEECH_MODEL_MANAGER`, `TEXT_NORMALIZER`, `WORD_SUGGESTER`, `AUDIO_FILE_PICKER`, `UPDATE_CHECKER`. Welche Engine läuft, legt
[`app.config.ts`](../src/app/app.config.ts) fest: `provideAvaNegar({ asr: 'mock' | 'native' | 'auto' })`.
Eingestellt ist `auto`: nativ auf Android/iOS, WebAssembly im Browser (simuliert, wo dem Browser
OPFS, Worker oder WebAssembly fehlen); `mock` ist für Tests und UI-Arbeit.

### Pipeline

```
Mikrofon (16 kHz, mono, PCM16) → SpeechToTextEngine → Rohtext → NegarNormalizerAdapter
  → Wortvorschläge (wahrscheinliche Schreibung) → Text
```

`NegarNormalizerAdapter` (synchron, idempotent) wendet in dieser Reihenfolge an, jeder Schritt per
`NegarOptions` abschaltbar:

1. `fixCharacters` – ي→ی, ك→ک, ة→ه, arabisch-indische → persische Ziffern (Negar)
2. `fixSpacing` – doppelte Leerzeichen, Zeilen trimmen
3. `fixDigits` – 0–9 → ۰–۹, Dezimal- `٫` und Tausendertrennzeichen `٬` (Negar)
4. `fixHalfSpaces` – می/نمی‌، ‌ها/‌های…، ‌تر/‌ترین، ‌ام/‌ای nach stummem ه
5. `fixPunctuation` – `, ; ? %` → `، ؛ ؟ ٪` nach persischem Text, Abstände um Satzzeichen
6. ZWNJ-Bereinigung (Negar) – entfernt Halbleerzeichen nach nicht verbindenden Buchstaben
   (`دیوار‌ها` → `دیوارها`)

Die Orthografie stammt aus Negars
npm-Paket [`@1irani/negar`](https://github.com/www1saeed/negar/tree/main/packages/core) (MIT, ohne
Abhängigkeiten), zusammen mit den Virastar-Regeln für Halbleerzeichen, Satzzeichen und Abstände.
Der Adapter legt nur Reihenfolge und aktive Schritte fest.

## Setup

Voraussetzungen: Node.js 22+ (getestet mit 24), npm 11. Für Android zusätzlich JDK 21 und Android
Studio mit SDK 37.

```powershell
npm install
npm start            # http://localhost:4200 – holt beim ersten Start den sherpa-onnx-Web-Build
```

## Befehle

| Befehl                | Zweck                                         |
| --------------------- | --------------------------------------------- |
| `npm start`           | Dev-Server                                    |
| `npm run build`       | Produktions-Build nach `dist/ava/browser`     |
| `npm test`            | Unit-Tests einmal (Vitest)                    |
| `npm run start:site`  | Dev-Server der Website (Port 4201)            |
| `npm run build:site`  | vorgerenderte Website nach `dist/site`        |
| `npm run build:pages` | Website + App unter `/app/` nach `dist/pages` |
| `npm run test:watch`  | Tests im Watch-Modus                          |
| `npm run lint`        | ESLint                                        |
| `npm run format`      | Prettier                                      |
| `npm run cap:sync`    | Build + `npx cap sync android`                |
| `npm run android`     | wie oben, danach Android Studio öffnen        |

Android manuell:

```powershell
npm run build
npx cap sync android
npx cap open android
```

`npx cap sync android` ist nach jeder Änderung am Web-Code, an Capacitor-Plugins oder am lokalen
Plugin nötig.

## CI und Release

**CI** ([`ci.yml`](../.github/workflows/ci.yml)) läuft bei jedem Pull Request auf dem Merge-Stand mit dem Zielbranch, bei Pushes auf `main` und manuell (`workflow_dispatch`):

- Web: `npm ci`, Lint, Prettier-Check, Tests, Build
- Android: `npx cap sync android`, `./gradlew assembleDebug`; die Debug-APK liegt 14 Tage als
  Artefakt `ava-negar-debug-apk` am Workflow-Lauf

**Release** ([`release.yml`](../.github/workflows/release.yml)): ein Tag `vMAJOR.MINOR.PATCH` (z. B.
`v0.1.0`, Vorabversion `v0.1.0-rc.1`) baut eine signierte APK und AAB und hängt sie mit
`SHA256SUMS.txt` an ein GitHub-Release.

- `versionName` = Tag ohne `v`, `versionCode` = `MAJOR·10000 + MINOR·100 + PATCH`
  (Vorabversion und finale Version haben denselben `versionCode`)
- Lokal ohne Keystore bleibt `assembleRelease` unsigniert

Einmalig einen Upload-Keystore anlegen und als Repository-Secrets hinterlegen (Settings → Secrets
and variables → Actions). Den Keystore sicher aufbewahren: ohne ihn lassen sich keine Updates mehr
signieren.

```powershell
keytool -genkeypair -v -keystore ava-negar-upload.jks -keyalg RSA -keysize 4096 -validity 10000 -alias upload
```

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("ava-negar-upload.jks")) | gh secret set ANDROID_KEYSTORE_BASE64
```

```powershell
gh secret set ANDROID_KEYSTORE_PASSWORD
```

```powershell
gh secret set ANDROID_KEY_ALIAS --body upload
```

```powershell
gh secret set ANDROID_KEY_PASSWORD
```

Release auslösen:

```powershell
git tag v0.1.0
```

```powershell
git push origin v0.1.0
```

## Modelle

Die Spracherkennung läuft mit [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). Die Modelle sind
in [`asr-models.ts`](../src/app/infrastructure/asr/asr-models.ts) definiert (`ASR_MODEL_CATALOG`),
jeweils mit URL, SHA-256 und Größe jeder Datei. Über **„مدل‌ها“** oben rechts wählt man das aktive
Modell (die Wahl bleibt gespeichert), lädt es herunter, importiert es offline aus einem Ordner oder
löscht es wieder. Standard ist das erste Modell im Katalog.

| Preset                                  | Typ             | Größe   | WER (FLEURS-fa)                 | Lizenz                   |
| --------------------------------------- | --------------- | ------- | ------------------------------- | ------------------------ |
| `FA_SHENAVA_115M_TRANSDUCER` (Standard) | NeMo-Transducer | ~152 MB | 12,5 %                          | Apache-2.0               |
| `FA_SHENAVA_KOOCHIK`                    | NeMo CTC        | ~132 MB | 13,2 %                          | **cc-by-nc-4.0** (s. u.) |
| `FA_SHENAVA_RIZEH`                      | NeMo CTC        | ~38 MB  | 17,4 %                          | **cc-by-nc-4.0** (s. u.) |
| `WHISPER_SMALL_FA`                      | Whisper         | ~375 MB | für Persisch deutlich schwächer | MIT                      |

Die WER ist auf allen 324 Sätzen des persischen FLEURS-Testsplits gemessen, mit Greedy-Suche und ZWNJ
als Wortgrenze; siehe [die Transducer-Validierung](shenava-transducer-validation.md). Shenava 115M ist nachtrainiert,
damit es Zahlen wie Jahreszahlen in Worten schreibt; siehe
[das Zahlen-Nachtraining](shenava-numbers-finetune.md). Nach einem Update geht eine gespeicherte Wahl des früheren
Shenava-115M-Exports auf das neue Modell über. Bis es installiert ist, erkennt der frühere Export
weiter; seine Dateien werden gelöscht, sobald das neue oder ein anderes gewähltes Modell installiert ist. Die Modellkarten
nennen mit ihrem eigenen Normalisierer niedrigere Werte. Ohne gespeicherte Wahl behält die App ein
bereits installiertes Modell, damit ein Update keinen neuen Download verlangt.

**Lizenzhinweis:** Die sherpa-onnx-Exporte der Shenava-Modelle (`mah92/…` auf Hugging Face) sind als
cc-by-nc-4.0 (nicht kommerziell) markiert, das Basismodell `Reza2kn/Shenava-Koochik-v1.0` als
apache-2.0. Vor einer kommerziellen Veröffentlichung klären oder auf Whisper wechseln.

Der App-Quellcode und Negar stehen unter der MIT-Lizenz. Für heruntergeladene Sprachmodelle gelten eigene Bedingungen. Lizenzquellen sind [Shenava Koochik](https://huggingface.co/mah92/sherpa-onnx-nemo-ctc-fa-shenava-koochik-v1.0-non-streaming-int8-2026-06-26), [Shenava Rizeh](https://huggingface.co/mah92/sherpa-onnx-nemo-ctc-fa-shenava-rizeh-v1.0-non-streaming-int8-2026-06-26) [Shenava 115M Transducer](https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-numbers-transducer) (Apache-2.0, nachtrainiert mit FLEURS (CC-BY-4.0) und exportiert aus [Reza2kn/shenava-fa-fastconformer-115m](https://huggingface.co/Reza2kn/shenava-fa-fastconformer-115m)) und der [Whisper-Small-Export](https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small) auf Basis von [OpenAI Whisper unter MIT](https://github.com/openai/whisper/blob/main/LICENSE).

### Ablagepfade

- **Download:** einmalig; abgebrochene Downloads werden fortgesetzt, Größe und SHA-256 geprüft.
- **Offline-Import:** „وارد کردن از پوشه“ öffnet die Ordnerauswahl des Systems. Der Ordner muss
  die Dateien mit genau den Namen aus dem Katalog enthalten (z. B. `model.int8.onnx` und
  `tokens.txt`). Jede Datei wird beim Kopieren auf Größe und SHA-256 geprüft; fehlt eine Datei
  oder stimmt die Prüfsumme nicht, wird nichts installiert.
- **Löschen:** zweimal tippen („حذف“, dann „حذف قطعی؟“). Während einer Aufnahme oder Transkription
  ist die Modellauswahl gesperrt.

| Was       | Android                                                  | Capacitor-Sicht               |
| --------- | -------------------------------------------------------- | ----------------------------- |
| Modelle   | `/data/data/org.avanegar.app/files/models/<model-id>/`   | `Directory.Data/models/<id>/` |
| Aufnahmen | `/data/data/org.avanegar.app/cache/recordings/rec-*.wav` | `Directory.Cache/recordings/` |

Modelldateien (`*.onnx`, `*.bin`, `*.gguf`) gehören nicht ins Repository (`.gitignore`).

Zum Testen ohne Download ein Modell direkt ablegen (Debug-Build, Dateinamen wie im Preset):

```powershell
adb push model.int8.onnx tokens.txt /data/local/tmp/
adb shell "run-as org.avanegar.app sh -c 'mkdir -p files/models/fa-shenava-koochik-v1.0-int8 && cp /data/local/tmp/model.int8.onnx /data/local/tmp/tokens.txt files/models/fa-shenava-koochik-v1.0-int8/'"
```

## Wortvorschläge

Spracherkenner verwechseln gleich klingende Buchstaben (ت/ط, س/ص/ث, ز/ذ/ض/ظ, ه/ح, ق/غ, ا/ع),
schreiben Wörter, die das Wörterbuch nicht kennt, und ziehen Wörter zusammen. Der Editor
korrigiert, was eindeutig ist, und bietet sonst andere Schreibungen an:

- **Eine sichere Korrektur wird übernommen**, bei jedem neuen Transkript (موزوع → موضوع).
  Ein geändertes Wort bekommt eine feine Unterstreichung. Ein Tipp darauf holt zurück, was der
  Erkenner geschrieben hat.
- **Zweifelhafte Wörter bleiben stehen und werden gepunktet unterstrichen**, etwa سد, wenn صد
  ebenso wahrscheinlich ist. Ein Screenreader hört, wie viele es sind.
- **Lücken werden rot markiert.** Wo der Erkenner kein Wort schreiben konnte, zeigt der Editor …
  statt seines `<unk>`. Shenava 115M hat keine Ziffern im Vokabular und schreibt bei manchen Zahlen
  `<unk>`. Eine Lücke zählt zu den zweifelhaften Wörtern; was man dort eintippt, wird nicht gelernt.
- **Ein Tipp auf ein Wort** öffnet die Vorschlagsleiste: seine Varianten, nummeriert, und
  _Behalten_. Eine Variante ersetzt das Wort wie Tippen, Strg+Z macht es rückgängig. Die Leiste
  lässt den Fokus im Editor und die Handytastatur offen.
- **Umgangssprachliche Wörter** (دیگه, نیومدی) bleiben, wie gesprochen; die Schriftform wird als
  Variante angeboten.
- Ist _Automatisch mit Negar bearbeiten_ aus, wird nichts geändert oder markiert.

Die Engine ist [`@1irani/negar/suggest`](https://github.com/www1saeed/negar/tree/main/packages/core)
hinter dem Port `WordSuggester`. Ihre Wortliste (rund 430 KB) ist ein eigener Chunk: Er wird erst
beim ersten Bedarf geladen und vom Service Worker zwischengespeichert. Auf Android ist er Teil der
App, also offline verfügbar. Die Markierungen liegen in einer Ebene hinter dem transparenten
Textfeld, mit gleicher Schrift, gleichem Innenabstand und gleichem Umbruch, und scrollen mit. So
bleibt der Editor ein normales Textfeld für Tastatur, Zeichenleiste und Systemeingabe. Die
Vorschläge werden 300 ms nach der letzten Änderung neu berechnet.

## Satzzeichen

Die Sprachmodelle schreiben keine Satzzeichen. Mit **Satzzeichen** in den Einstellungen (anfangs aus) setzt
ein zweites Modell ، . ؟ in neuen Text: [punct_cap_seg_47_language](https://huggingface.co/1-800-BAD-CODE/punct_cap_seg_47_language)
(Apache-2.0; [int8-Fassung](https://huggingface.co/Younicorn/punct_cap_seg_47_language-ONNX) von Younicorn, 60 MB, einmaliger Download ins OPFS). Es läuft mit ONNX Runtime als WebAssembly in einem
Worker, auch unter Android, und verlässt den Speicher eine Minute nach dem letzten Text. Der Rohtext bleibt
ohne die Zeichen. Text, der schon Satzzeichen hat (Whisper), bleibt, wie er ist.

Bei 1.391 persischen FLEURS-Sätzen, je vier hintereinander ohne Satzzeichen, stimmten 72 % der gesetzten
Punkte, und 91 % der Punkte wurden gefunden; bei Kommas 53 % und 42 %. Viele falsche Punkte stehen dort, wo
der Text ein Komma hat. Für ؟ enthält er zu wenige Fragen.

## Einstellungen

Der Zahnrad-Button in der Kopfzeile öffnet alle Einstellungen in einem Dialog (natives `<dialog>`:
auf dem Handy bildschirmfüllend, auf breiten Bildschirmen ein Fenster, Esc schließt). Änderungen
gelten sofort und bleiben auf dem Gerät gespeichert (Capacitor Preferences); speichern muss man
nichts.

- **Text:** mit Negar bereinigen; Wortvorschläge (brauchen Negar). Beides wird jetzt gespeichert; der
  Negar-Schalter unter dem Editor bleibt als Abkürzung zur selben Einstellung.
- **Eingabe:** am Desktop die persische Bildschirmtastatur und ob die Computertastatur Persisch
  schreibt; auf Touch-Geräten die Zeichenleiste.
- **Sprachmodell:** das aktive Modell und ein Button zur Modellverwaltung.
- **App:** Oberflächensprache und die Info-Seite.

Die Text-Einstellungen liegen in `AppSettings` (`core/settings`); Tastatur, Sprache und Modell
behalten ihre eigenen Stores, der Dialog zeigt sie zusammen.

## Browser-Add-on

Installation aus dem Store: [Chrome](https://chromewebstore.google.com/detail/mnofgaomjnnadjpkkkebpfkfnjmfablf), [Edge](https://microsoftedge.microsoft.com/addons/detail/eidddpadcelcgigafagghpahojpabnop) oder [Firefox](https://addons.mozilla.org/firefox/addon/ava/). Danach die Einstellungen öffnen (Symbol in der Leiste, eventuell hinter dem Puzzleteil →
**Einstellungen**), einmalig ein Sprachmodell laden und das Mikrofon erlauben. In ein Textfeld klicken, die
Mikrofon-Taste darin oder **Alt+Umschalt+A** drücken, sprechen und noch einmal drücken.

`projects/extension` ist ein Manifest-V3-Add-on für **Chrome/Edge und Firefox**: Persisch
diktieren in jedes Textfeld, auf dem Gerät erkannt mit derselben sherpa-onnx-WebAssembly-Engine und
denselben Modellen wie die Web-App, mit Negar bereinigt. Nichts wird gesendet; das Add-on verlangt
keine Host-Berechtigungen.

- **Diktat starten:** die Mikrofon-Taste am fokussierten Textfeld, das Tastenkürzel
  **Alt+Umschalt+A** oder das Popup in der Symbolleiste (Text in die Seite einfügen oder kopieren).
- **Einstellungsseite:** Sprachmodell laden, wählen und löschen (im eigenen OPFS des Add-ons),
  Mikrofon erlauben, Negar an/aus, [Satzzeichen](#satzzeichen) an/aus, Feld-Taste an/aus. In einzeiligen
  Feldern wie einer Suche entfällt ein gesetzter Punkt oder ein gesetztes Komma am Ende.
- **Chrome/Edge:** Der Service Worker nimmt in einem Offscreen-Dokument auf (das Modell bleibt
  geladen). **Firefox:** keine Offscreen-Dokumente und kein Mikrofon in der Hintergrundseite, daher
  zeigt ein kleines Aufnahmefenster das Diktat und schließt sich danach.
- Schlichtes TypeScript, mit esbuild gebündelt (kein Angular: Popup und Content-Script bleiben
  klein); Erkenner, Modellspeicher und Negar kommen aus `src/app/infrastructure`.

```powershell
npm run build:extension
```

Der Build liegt in `dist/extension/chrome` und `dist/extension/firefox`. Chrome/Edge:
`chrome://extensions` → Entwicklermodus → _Entpackte Erweiterung laden_ → `dist/extension/chrome`.
Firefox: `about:debugging` → Dieser Firefox → _Temporäres Add-on laden_ →
`dist/extension/firefox/manifest.json`. `npm run test:extension` prüft die Typen und führt die
Tests des Add-ons aus (Teil von `npm test`).

## Schnelle Durchsicht

_Nächstes unsicheres Wort_ unter dem Editor springt von einem zweifelhaften Wort zum nächsten (am
Ende wieder von vorn) und öffnet seine Vorschlagsleiste; der Zähler zeigt „3 von 7“ und wird
Screenreadern angesagt.

- Tastatur (wie in Negar): **Alt+1 … Alt+9** wählt eine Variante, **Alt+↓** / **Alt+↑** gehen zum
  nächsten / vorigen zweifelhaften Wort, **Esc** behält das Wort und geht weiter.
- Touch: seitlich über die Vorschlagsleiste wischen (links: nächstes Wort, rechts: voriges), wenn die
  Leiste selbst nicht scrollt.

## Umgangssprache → Schriftsprache

Gesprochenes ist oft umgangssprachlich (دیگه, نیومدی, میخوام). Die Einstellung _Umgangssprachliche
Wörter_ legt fest, was neue Diktate damit machen: _Wie gesprochen lassen_, _Schriftform anbieten_
(Standard: das Wort ist markiert, دیگر ist einen Tipp entfernt) oder _In Schriftform schreiben_. Die
Schaltfläche _Schriftsprache_ neben dem Editor wandelt den ganzen Text auf einmal um, auch getippte
Wörter; jedes umgewandelte Wort ist als korrigiert markiert, die gesprochene Form bleibt einen Tipp
entfernt, und die Meldung bietet Rückgängig an. Die Vergleichsansicht zeigt jetzt alles, was sich vom
Text des Erkenners zum Editor geändert hat (Bereinigung, Korrekturen, Umwandlung, Bearbeitungen).
Quelle: die kuratierte Tabelle und die Option `colloquial` von `@1irani/negar/suggest`.

## Gelernte Korrekturen

Wählt man in der Vorschlagsleiste eine Variante oder tippt ein markiertes oder korrigiertes Wort um,
lernt AVA Negar das nach einer kurzen Pause: Dasselbe Wort mit denselben Nachbarwörtern (beide, dann
das vorige, dann das nächste, wie in Negar) wird beim nächsten Diktat korrigiert und zeigt in der
Leiste „gelernt“. _Behalten_ bei einem gelernten Wort vergisst die Korrektur.

- Nur auf dem Gerät gespeichert (Capacitor Preferences, Schlüssel `ava.corrections.v1`); nichts wird
  gesendet.
- Einstellungen, _Gelernte Korrekturen_: Lernen abschalten, Korrekturen auflisten und einzeln
  vergessen, alle löschen, exportieren und importieren. Die Datei hat Negars Format
  (`pinglish-corrections`, Version 1), so lesen beide Apps die Exporte der anderen; ein einfaches
  Objekt `{ "Wort": "Korrektur" }` geht auch.
- `LearnedCorrections` (`features/learning`) gibt seine Nachschlagefunktion über den Port
  `WordSuggester` an `@1irani/negar/suggest` weiter.

## Oberflächensprache und Info-Seite

Die Oberfläche gibt es auf Persisch (Standard), Englisch und Deutsch; das Sprachmenü ist im
Einstellungsdialog. Beim ersten Start richtet sich die App nach der Browser- bzw. Systemsprache (Persisch,
wenn keine der drei passt); danach wird die Wahl gespeichert (Capacitor Preferences).

- Die Texte liegen in typisierten Wörterbüchern, `src/app/core/i18n/{fa,en,de}.ts`; `fa.ts` ist die
  Referenz, und der Typ `Messages` lässt den Compiler fehlende Texte ablehnen. `I18n` wechselt sie
  zur Laufzeit, ohne Neuladen und ohne Build pro Sprache, und setzt `lang`, `dir` und den Seitentitel.
- Zahlen erscheinen in den Ziffern der Sprache (`Intl.NumberFormat`); Fehlercodes der Modelle werden
  in `I18n.errorText()` zu Texten der Oberflächensprache.
- Editor, Tastatur und Zeichenleiste bleiben in jeder Sprache Persisch und von rechts nach links.
- _Über_ in der Kopfzeile öffnet die Info-Seite: Version (aus `package.json`), eine kurze Erklärung,
  Links zur Website in der Oberflächensprache, Negar, Quellcode, Issues und Lizenzen.

## Persische Eingabe

Zum Korrigieren braucht man persische Buchstaben, das Halbleerzeichen (ZWNJ), persische Ziffern und
Satzzeichen. `src/app/features/keyboard` gibt jedem Gerät das passende Werkzeug:

| Wo                         | Was                                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| Browser am Desktop         | Bildschirmtastatur (ISIRI 9147); optional die echte Tastatur als Persisch                |
| Handy, Tablet, Android-App | schmale Leiste über der System-Tastatur: Halbleerzeichen, « » ؟ ، ؛ ـ, Ziffern umwandeln |

- Ein grober Zeiger (`(pointer: coarse)`) oder die native App wählt die Leiste; Gboard und andere
  System-Tastaturen können persische Buchstaben schon gut, daher dort keine volle Tastatur.
- Die Tasten schreiben über den Editierbefehl des Browsers (`insertText`): Cursor, Auswahl und
  Rückgängig verhalten sich wie bei einer echten Tastatur, und der Editor behält den Fokus (die
  System-Tastatur bleibt offen). Die echte Tastatur wird über `KeyboardEvent.code` abgebildet und
  funktioniert so mit jedem Systemlayout; Kürzel mit Strg, Alt oder Meta bleiben unberührt.
- Die Schalter werden gespeichert (Capacitor Preferences).

## Web-App (PWA)

Der Produktions-Build ist eine installierbare PWA ([#13](https://github.com/www1saeed/ava-negar/issues/13)):
[`manifest.webmanifest`](../public/manifest.webmanifest) (persischer Name, RTL, eigene Icons aus
`public/icons/*.svg`) und der Angular Service Worker ([`ngsw-config.json`](../ngsw-config.json)). Er
speichert App und Vazirmatn-Schriften beim ersten Besuch, danach öffnet sich die App ohne Netz. Aktiv
ist er nur im Produktions-Build im Browser, nicht bei `ng serve` und nicht in der Android-App.
[`share-worker.js`](../public/share-worker.js) lädt ihn und nimmt davor Audio an, das andere Apps mit der
installierten App teilen (`share_target`): Es wartet in einem eigenen Cache, bis es umgewandelt
oder abgelehnt ist.

**Sprachmodelle im Browser** liegen im Origin Private File System (OPFS), siehe
[`opfs-speech-model-manager.ts`](../src/app/infrastructure/asr/opfs-speech-model-manager.ts). Der
Modelle-Dialog lädt sie einmalig von Hugging Face oder importiert sie offline aus einem Ordner
(Ordnerauswahl; Dateiauswahl, wo der Browser keine hat). Jede Datei wird schon beim Einlesen gegen
ihre SHA-256 geprüft (mit [`@noble/hashes`](https://github.com/paulmillr/noble-hashes), große Dateien
liegen also nie komplett im Speicher). Ein Modell gilt erst als installiert, wenn alle Dateien geprüft
sind, und ein fehlgeschlagener Versuch hinterlässt nichts. Die App bittet den Browser, den Speicher
dauerhaft zu behalten.

**Die Spracherkennung im Browser** ist sherpa-onnx, kompiliert zu WebAssembly, in einem Web Worker
([`public/asr/sherpa-worker.js`](../public/asr/sherpa-worker.js)): dieselben Modelle und Ergebnisse
wie auf Android, nichts verlässt das Gerät. Der Worker kopiert das aktive Modell aus dem OPFS in die
Engine, baut den Erkenner und gibt die Kopie wieder frei. Aufnahmen (MediaRecorder) und Audiodateien
dekodiert der Browser und rechnet sie auf 16 kHz mono um; lange Aufnahmen werden in Stücke von höchstens
28 s geschnitten, dort, wo am ehesten ein Satz endet: an der längsten deutlichen Pause in den letzten
12 s vor jeder Grenze, sonst an der leisesten Stelle. So werden Wörter selten zerschnitten (Grenze 1 Stunde; Android 6 Stunden). Gemessen mit Shenava Rizeh auf einem Desktop: Das Modell
lädt in etwa 3 s, 14,5 s Audio werden in etwa 1,2 s erkannt, mit einem Thread.

Die Engine-Dateien (`sherpa-onnx-wasm-web.wasm` 16,5 MB, sein JS-Glue und `sherpa-onnx-asr.js`)
stammen aus k2-fsas offiziellem allgemeinem Web-Build `sherpa_onnx_web` 2.0.4 (Apache-2.0, ohne
Modell). [`scripts/fetch-sherpa-wasm.mjs`](../scripts/fetch-sherpa-wasm.mjs) lädt das Archiv einmal,
prüft es und jede Datei gegen fest eingetragene SHA-256-Werte und legt sie in das von Git ignorierte
`public/sherpa-onnx/`; `npm start` und `npm run build` rufen es automatisch auf (`npm run
fetch:sherpa` holt neu). Der Service Worker lädt die Engine vorab, die Erkennung geht also auch
offline. Die Android-App lässt diese Dateien aus ihren Assets weg und nutzt weiter die native Engine.

Lokal testen (Service Worker brauchen `localhost` oder https):

```powershell
npm run build
python -m http.server 4300 --bind 127.0.0.1 --directory dist/ava/browser
```

## Website (GitHub Pages)

Die Website unter https://ava.1irani.com ist eine zweite Angular-Anwendung in diesem Workspace,
`projects/site`. Sie wird zu statischem HTML vorgerendert: Persisch unter `/`, Englisch unter `/en/`,
Deutsch unter `/de/`, jeweils mit Anleitung, „So funktioniert’s“, Download und „Über“. Farben und
Schrift teilt sie mit der App (`src/brand.css`); alle Texte liegen in
`projects/site/src/app/content/` (eine Datei pro Sprache, der Typ stellt sicher, dass keiner Sprache
ein Feld fehlt).

- `npm run build:pages` baut die Website, baut die App mit Base-Href `/app/` (Konfiguration `pages`)
  und legt beides in `dist/pages` zusammen, mit `CNAME`, `.nojekyll` und einer `404.html`.
- Der Workflow `.github/workflows/pages.yml` macht das bei jedem Push auf `main` und veröffentlicht
  auf GitHub Pages. Unter _Settings → Pages_ muss die Quelle _GitHub Actions_ sein; die eigene Domain
  ist `ava.1irani.com` (DNS: CNAME auf `www1saeed.github.io`), mit _Enforce HTTPS_.
- Der Service Worker der App gilt nur für `/app/` und speichert die Website-Seiten daher nie.
- Auch die Website lädt nichts von fremden Servern und hat keine Statistik.

## Entwurf

Der Editortext bleibt auf dem Gerät gespeichert und kommt nach einem Neuladen zurück, oder wenn das
System die App beendet hat, samt Rohtext und offenen Lücken. Gespeichert wird höchstens jede halbe
Sekunde und wenn die App in den Hintergrund geht. Ein geleerter Editor entfernt den Entwurf. Die
Web-App nutzt `localStorage` (ein neuer Tab bekommt die letzte Änderung; ein neu geladener Tab behält über `sessionStorage` seinen eigenen Text). Die Android-App
nutzt `files/drafts/`; ihre Backup-Regeln nehmen den Ordner von Systemsicherungen und
Geräteübertragungen aus.

## Offline-Garantie

- Die Spracherkennung verarbeitet Audio lokal. Schrift und Engine-Dateien sind gebündelt.
  Netzwerkzugriffe gibt es für die Auslieferung der Web-App, für Modell-Downloads und für
  Update-Prüfungen. Dabei werden weder Audio noch Transkripte übertragen. Beim Teilen oder
  Einfügen von Text kann das gewählte Ziel den Text erhalten.
- `index.html` setzt eine Content-Security-Policy mit `default-src 'self'`; `connect-src` erlaubt nur
  die App selbst, `blob:` (gewählte Audiodateien) und Hugging Face (`huggingface.co` und seine
  Download-Hosts) für den Modell-Download sowie `api.github.com` für die Update-Prüfung;
  `worker-src 'self'` für den Sprach-Worker. Ein Server, der
  einen eigenen CSP-Header sendet, muss in `script-src` auch `'wasm-unsafe-eval'` erlauben, sonst
  startet die Engine nicht.
- Netzwerknutzung: der einmalige Modell-Download (natives Plugin oder Browser, nur https), den der
  Offline-Import vollständig ersetzt, und die abschaltbare Update-Prüfung (unten). Für die Arbeit
  braucht die App keins von beiden.

## Update-Prüfung

Beim Öffnen (und wenn die Web-App wieder in den Vordergrund kommt) sucht die App nach einer neueren
Version, sofern _Nach Updates suchen_ in den Einstellungen an ist (Standard). Offline oder bei einem
Fehler findet sie nichts und startet wie immer; die Prüfung verzögert den Start nie.

- **Web-App:** Angulars Service Worker (`SwUpdate`) fragt die eigene Website. Eine heruntergeladene
  Version zeigt den Hinweis _Neu laden_; der Editortext wird über das Neuladen mitgenommen
  (`sessionStorage`). Ein beschädigter Cache (`unrecoverable`) bekommt einen eigenen Hinweis.
- **Android-App:** höchstens einmal am Tag eine Anfrage an
  `api.github.com/repos/www1saeed/ava-negar/releases/latest`. Ein neuerer Tag zeigt _Herunterladen_,
  das die Release-Seite öffnet; die App lädt oder installiert selbst nichts. Es werden keine Daten
  gesendet; GitHub sieht die IP-Adresse. Info-Seite und Einstellungen sagen das.
- **Build für Google Play** (`npm run build:play`, das AAB eines Releases): keine Prüfung, keine
  Einstellung und kein Link zur APK, denn Apps von Google Play darf nur Google Play aktualisieren.
  Der Schalter ist `IS_PLAY_BUILD` ([`distribution.ts`](../src/app/core/distribution.ts)).
- Port `UpdateChecker` (Token `UPDATE_CHECKER`) mit `PwaUpdateChecker` und `GithubReleaseChecker`
  (`infrastructure/update`); `UpdateStore` (`features/update`) zeigt den Hinweis.

## Plugin `capacitor-offline-asr`

API: [`definitions.ts`](../plugins/capacitor-offline-asr/src/definitions.ts) –
`getModelInfo`, `downloadModel` (+ Event `downloadProgress`), `importModel` (Ordner oder Ordnerauswahl), `deleteModel`,
`loadModel`, `startRecording`, `stopRecording`, `transcribe`, `cancelTranscription`, `pickAudioFile`, `takeSharedAudio`, Mikrofon-Berechtigung. Ein Modell
wird als `AsrModelSpec` übergeben (Typ `nemo_ctc` oder `whisper` und seine Dateien).

Android (`plugins/capacitor-offline-asr/android/src/main/java/org/avanegar/offlineasr/`):

| Datei                 | Aufgabe                                                                                             |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| `OfflineAsrPlugin.kt` | Capacitor-Methoden, Dateiauswahl (`ACTION_OPEN_DOCUMENT`); Inferenz auf eigenem Thread              |
| `RecordingService.kt` | Behält das Mikrofon im Hintergrund (Vordergrunddienst), Benachrichtigung mit Stopp-Knopf            |
| `Pcm16Recorder.kt`    | Aufnahme mit `AudioRecord`, 16 kHz mono PCM16, als WAV                                              |
| `AudioDecoder.kt`     | alle Formate (auch WAV) über MediaCodec → 16 kHz mono, gestreamt, max. 6 h                          |
| `ModelDownloader.kt`  | Download mit Fortsetzen (HTTP Range), SHA-256-Prüfung                                               |
| `ModelImporter.kt`    | Offline-Import aus einem Ordner (SAF-Ordner-URI oder Pfad), Größe und SHA-256 beim Kopieren geprüft |
| `SherpaEngine.kt`     | `OfflineRecognizer` laden/cachen; dekodiert den Stream in Stücken bis 28 s (eines im Speicher)      |
| `LevelRaiser.kt`      | hebt leise Aufnahmen vor der Erkennung an                                                           |
| `PauseSplitter.kt`    | findet die Schnittstelle in langem Audio: an einer Pause, sonst an der leisesten Stelle             |
| `ModelSpec.kt`        | Modellbeschreibung prüfen (sichere Dateinamen, nur https)                                           |

sherpa-onnx kommt als AAR von JitPack (`com.github.k2-fsa.sherpa-onnx:sherpa-onnx:v2.0.4`, Version
über `sherpaOnnxVersion` in `android/variables.gradle` überschreibbar). Die App packt nur die ABIs
`arm64-v8a`, `armeabi-v7a` und `x86_64`.

Audiodateien: Über „فایل“ wählt man eine Datei aus (Android: Systemdialog, `content://`-URI,
keine Speicherberechtigung nötig). Unterstützt wird alles, was MediaCodec dekodiert, dazu ADPCM-WAV,
bis 6 Stunden.

Bekannte Grenzen: Langes Audio wird in Stücken von höchstens 28 s dekodiert. Beide Engines schneiden
an der längsten deutlichen Pause nahe der Grenze, sonst an der leisesten Stelle; ohne jede Pause kann
ein Wort trotzdem zerschnitten werden. Im Browser liefert die Dateiauswahl eine `blob:`-URL, die die
WebAssembly-Engine direkt liest.

## Lizenz

MIT. Die Textnormalisierung stammt aus [`@1irani/negar`](https://github.com/www1saeed/negar) (MIT).
