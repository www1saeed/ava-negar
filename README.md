# آوا نگار – AVA Negar

Offline-Spracherkennung für Persisch: sprechen, auf dem Gerät transkribieren, automatisch mit
[Negar](https://github.com/www1saeed/negar) typografisch bereinigen (Virastar: Halbleerzeichen,
persische statt arabischer Glyphen, Satzzeichen, Ziffern). Keine Cloud, kein CDN – die App läuft im
Flugmodus.

Status: **Grundgerüst (v0.1.0 in Arbeit)**. UI und Negar-Pipeline laufen mit einer simulierten
Spracherkennung; die native Erkennung auf Android ist als Plugin-Gerüst angelegt
([#8](https://github.com/www1saeed/ava-negar/issues/8)).
Plan: [Milestones](https://github.com/www1saeed/ava-negar/milestones).

## Tech-Stack

| Bereich         | Wahl                                                                     |
| --------------- | ------------------------------------------------------------------------ |
| Sprache         | TypeScript 6 (`strict`)                                                  |
| UI              | Angular 22 (Standalone, zoneless, Signals, `@if`/`@for`, `inject()`)     |
| Styling         | Tailwind CSS 4, RTL, Schrift Vazirmatn lokal aus `@fontsource/vazirmatn` |
| Mobile          | Capacitor 9 (Android zuerst, iOS vorbereitet)                            |
| Spracherkennung | eigenes Plugin `capacitor-offline-asr` (whisper.cpp über JNI geplant)    |
| Tests / Lint    | Vitest (über `ng test`), ESLint Flat Config, Prettier                    |

## Architektur (hexagonal)

```
src/app/
├─ core/
│  ├─ domain/            Ports, framework-frei (per ESLint-Regel erzwungen)
│  │  ├─ speech-to-text-engine.ts   SpeechToTextEngine
│  │  └─ text-normalizer.ts         TextNormalizer, NegarOptions
│  └─ di/                InjectionTokens + provideAvaNegar({ asr })
├─ infrastructure/
│  ├─ negar/             NegarNormalizerAdapter, Virastar-Regeln, vendor/ (Negar-Orthografie, MIT)
│  ├─ asr/               MockSpeechToTextAdapter, CapacitorWhisperAdapter
│  └─ platform/          Kopieren / Teilen (Capacitor Clipboard, Share)
└─ features/transcriber/ Hauptscreen: Store (Signals) + Komponente
plugins/capacitor-offline-asr/   lokales Capacitor-Plugin (TS-API, Web-Fallback, Android-Stub, JNI-Gerüst)
```

DI-Tokens: `SPEECH_TO_TEXT_ENGINE`, `TEXT_NORMALIZER`. Welche Engine läuft, legt
[`app.config.ts`](src/app/app.config.ts) fest: `provideAvaNegar({ asr: 'mock' | 'native' | 'auto' })`.
Bis #8 fertig ist, steht dort `mock`.

### Pipeline

```
Mikrofon (16 kHz, mono, PCM16) → SpeechToTextEngine → Rohtext → NegarNormalizerAdapter → Text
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

Die Orthografie stammt aus Negar (`src/engine/orthography.ts`) und liegt unverändert in
`infrastructure/negar/vendor/`, weil Negar noch nicht als Paket veröffentlicht ist
([#12](https://github.com/www1saeed/ava-negar/issues/12)). Die Virastar-Regeln, die Negar nicht
hat, stehen in `virastar-rules.ts`.

## Setup

Voraussetzungen: Node.js 22+ (getestet mit 24), npm 11. Für Android zusätzlich JDK 21 und Android
Studio mit SDK 37 und NDK (für #8).

```powershell
npm install
npm start            # http://localhost:4200 – mit simulierter Spracherkennung
```

## Befehle

| Befehl               | Zweck                                     |
| -------------------- | ----------------------------------------- |
| `npm start`          | Dev-Server                                |
| `npm run build`      | Produktions-Build nach `dist/ava/browser` |
| `npm test`           | Unit-Tests einmal (Vitest)                |
| `npm run test:watch` | Tests im Watch-Modus                      |
| `npm run lint`       | ESLint                                    |
| `npm run format`     | Prettier                                  |
| `npm run cap:sync`   | Build + `npx cap sync android`            |
| `npm run android`    | wie oben, danach Android Studio öffnen    |

Android manuell:

```powershell
npm run build
npx cap sync android
npx cap open android
```

`npx cap sync android` ist nach jeder Änderung am Web-Code, an Capacitor-Plugins oder am lokalen
Plugin nötig.

## Modelle: Ablagepfade

Das Modell wird einmalig heruntergeladen (oder importiert, [#9](https://github.com/www1saeed/ava-negar/issues/9))
und danach nur lokal gelesen.

| Was       | Android                                                  | Capacitor-Sicht               |
| --------- | -------------------------------------------------------- | ----------------------------- |
| Modelle   | `/data/data/org.avanegar.app/files/models/<datei>`       | `Directory.Data/models/`      |
| Aufnahmen | `/data/data/org.avanegar.app/cache/recordings/rec-*.wav` | `Directory.Cache/recordings/` |

Modell-Konfiguration (Dateiname, URL, SHA-256, Sprache): `DEFAULT_ASR_MODEL` in
[`capacitor-whisper.adapter.ts`](src/app/infrastructure/asr/capacitor-whisper.adapter.ts).
Modelldateien (`*.bin`, `*.gguf`) gehören nicht ins Repository (`.gitignore`).

Zum Testen auf dem Gerät ein Modell direkt ablegen (Debug-Build):

```powershell
adb push ggml-small-q5_1.bin /data/local/tmp/
adb shell run-as org.avanegar.app sh -c 'mkdir -p files/models && cp /data/local/tmp/ggml-small-q5_1.bin files/models/'
```

## Offline-Garantie

- Keine Laufzeit-Requests nach außen: Schrift und alle Assets werden gebündelt.
- `index.html` setzt eine Content-Security-Policy mit `default-src 'self'` und `connect-src 'self'`.
- Einzige Netzwerknutzung: der einmalige Modell-Download im nativen Plugin.

## Plugin `capacitor-offline-asr`

API: [`definitions.ts`](plugins/capacitor-offline-asr/src/definitions.ts) –
`getModelInfo`, `downloadModel` (+ Event `downloadProgress`), `importModel`, `deleteModel`,
`startRecording`, `stopRecording`, `transcribe`, Mikrofon-Berechtigung.

Android: [`OfflineAsrPlugin.kt`](plugins/capacitor-offline-asr/android/src/main/java/org/avanegar/offlineasr/OfflineAsrPlugin.kt),
`Pcm16Recorder.kt` (16-kHz-Aufnahme), `NativeAsr.kt` + `src/main/cpp/` (JNI für whisper.cpp).
Offene Stellen sind mit `TODO(#8)` bzw. `TODO(#9)` markiert.

## Lizenz

MIT. `src/app/infrastructure/negar/vendor/` stammt aus Negar (MIT, siehe `vendor/LICENSE`).
