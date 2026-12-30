import type { SiteContent } from './types';

export const DE: SiteContent = {
  lang: 'de',
  dir: 'ltr',
  siteName: 'AVA Negar',
  nav: {
    home: 'Start',
    guide: 'Anleitung',
    how: 'So funktioniert’s',
    algorithm: 'Algorithmus',
    download: 'Download',
    about: 'Über',
    privacy: 'Datenschutz',
    openApp: 'App öffnen',
  },
  home: {
    title: 'AVA Negar – Persische Sprache zu Text, offline',
    tagline: 'Persisch sprechen, sauberen persischen Text bekommen. Auf dem Gerät, ohne Internet.',
    description:
      'Kostenlose persische Spracherkennung offline für Android, Web, iPhone (PWA) und Chrome/Edge/Firefox: diktieren oder Audio umwandeln, mit Negar bereinigt. Ohne Cloud.',
    intro:
      'AVA Negar wandelt persische Sprache direkt auf dem Handy oder Computer in Text um. Keine Cloud, kein Konto: Was du diktierst, verlässt das Gerät nie. Danach bereinigt Negar den Text, mit korrekten persischen Buchstaben, Halbleerzeichen und Satzzeichen.',
    primary: 'Persisches Diktat starten',
    firstRun:
      'Lade das Sprachmodell in der Web-App herunter. Sobald App und Modell auf deinem Gerät verfügbar sind, kannst du offline diktieren.',
    secondary: 'Download: Android, iPhone, Add-on',
    featuresTitle: 'Warum AVA Negar',
    features: [
      {
        title: '100 % auf dem Gerät',
        text: 'Die Erkennung läuft lokal mit sherpa-onnx. Nach dem einmaligen Modell-Download funktioniert sie im Flugmodus.',
      },
      {
        title: 'Für Persisch gemacht',
        text: 'Persische Modelle (Shenava) mit 12,5 % Wortfehlerrate (Standardmodell, Benchmark FLEURS-fa), Oberfläche von rechts nach links, Schrift Vazirmatn.',
      },
      {
        title: 'Sauberer Text',
        text: 'Negar korrigiert arabisches ي/ك, Halbleerzeichen, Ziffern und Satzzeichen. Rohtext und bereinigter Text lassen sich Wort für Wort vergleichen.',
      },
      {
        title: 'Aufnahmen und Dateien',
        text: 'Mit dem Mikrofon diktieren oder Audiodateien (WAV, MP3, M4A, OGG, FLAC) umwandeln, auch stundenlange (im Browser bis 1 Stunde).',
      },
      {
        title: 'Frei und offen',
        text: 'Quelloffen auf GitHub. Keine Werbung, kein Tracking, keine Statistik, auch nicht auf dieser Website.',
      },
      {
        title: 'Modell nach Wahl',
        text: 'Ein schnelles kleines oder ein genaueres großes Modell wählen; Modelle offline aus einem Ordner importieren.',
      },
      {
        title: 'Kluge Wortvorschläge',
        text: 'Wörter, bei denen die Erkennung unsicher war, sind markiert; ein Tipp zeigt Varianten. Die schnelle Durchsicht springt von Wort zu Wort, Alt+1 … 9 wählt eine Variante.',
      },
      {
        title: 'Lernt von dir',
        text: 'Gewählte Varianten und umgetippte Wörter merkt sich das Gerät und wendet sie beim nächsten Mal an; Export und Import im Negar-Format.',
      },
      {
        title: 'Umgangssprache → Schriftsprache',
        text: 'Gesprochene Formen wie دیگه oder نیومدی bekommen ihre Schriftform (دیگر, نیامدی), Wort für Wort oder für den ganzen Text auf einmal.',
      },
      {
        title: 'Persische Tastatur',
        text: 'Persische Bildschirmtastatur, eine Zeichenleiste für Halbleerzeichen und persische Ziffern, und jede Hardware-Tastatur schreibt Persisch.',
      },
    ],
    platformsTitle: 'Plattformen',
    platforms: [
      {
        title: 'Android',
        text: 'Native App mit denselben Modellen und Erkennung auf dem Gerät; signierte APK auf GitHub.',
      },
      {
        title: 'Web-App (PWA) – auch auf iPhone und iPad',
        text: 'Läuft in Chrome, Edge, Firefox und Safari unter Windows, macOS, Linux, ChromeOS, auf iPhone und iPad. Aus dem Browser installierbar, nach dem ersten Besuch offline.',
      },
      {
        title: 'Browser-Add-on',
        text: 'Für Chrome, Edge und Firefox: Persisch in die Textfelder gewöhnlicher Websites diktieren, per Mikrofon-Taste oder Alt+Umschalt+A.',
      },
    ],
    faqTitle: 'Häufige Fragen',
    faq: [
      {
        q: 'Funktioniert AVA Negar ohne Internet?',
        a: 'Ja. Nach dem einmaligen Laden eines Sprachmodells laufen Erkennung, Bereinigung und Vorschläge komplett auf deinem Gerät, auch im Flugmodus.',
      },
      {
        q: 'Ist es kostenlos?',
        a: 'Ja. AVA Negar ist kostenlos und Open Source, ohne Werbung, Konto oder Tracking.',
      },
      {
        q: 'Geht es auf iPhone oder iPad?',
        a: 'Ja, als Web-App ab iOS / iPadOS 26: in Safari öffnen, auf „Teilen“ und dann „Zum Home-Bildschirm“ tippen. Danach startet sie wie eine App und diktiert offline. Ältere Versionen können kein Sprachmodell speichern.',
      },
      {
        q: 'Wie genau ist die persische Erkennung?',
        a: 'Das Standardmodell Shenava erreicht auf dem Benchmark FLEURS-fa eine Wortfehlerrate von 12,5 %. Unsichere Wörter sind markiert, damit du sie schnell prüfen kannst.',
      },
      {
        q: 'Kann es Audiodateien umwandeln?',
        a: 'Ja: WAV-, MP3-, M4A-, OGG- und FLAC-Aufnahmen und alte ADPCM-WAV-Dateien: auf Android mehrere Stunden, im Browser bis 1 Stunde.',
      },
      {
        q: 'Kann ich in andere Websites diktieren?',
        a: 'Ja, mit dem Browser-Add-on für Chrome, Edge und Firefox: Es fügt den erkannten Text in das Textfeld ein, in dem du gerade schreibst.',
      },
      {
        q: 'Was passiert mit meiner Stimme?',
        a: 'Die Spracherkennung läuft auf deinem Gerät und lädt weder Audio noch Transkripte hoch. Die Web-App lädt ihre Dateien von dieser Website und prüft dort auf Updates. Modelle werden von Hugging Face geladen. Die Android-App prüft standardmäßig bei GitHub auf Updates. Das lässt sich in den Einstellungen abschalten. Diese Dienste können deine IP-Adresse sehen. Wenn du Text teilst oder in eine Website einfügst, kann das Ziel den Text erhalten. Eine Ausnahme beim Teilen von Audio mit der installierten Web-App beschreibt die Datenschutzerklärung.',
      },
    ],
  },
  pages: {
    guide: {
      title: 'Anleitung',
      lead: 'Vom ersten Start zum sauberen Text in wenigen Schritten.',
      sections: [
        {
          title: 'Web-App installieren',
          steps: [
            'ava.1irani.com/app/ in Chrome, Edge oder Firefox öffnen.',
            'Desktop: auf das Installieren-Symbol in der Adressleiste klicken. Android: Menü → „App installieren“. iPhone: Teilen → „Zum Home-Bildschirm“.',
            'Nach dem ersten Besuch öffnet sich die App auch ohne Internet.',
          ],
        },
        {
          title: 'Sprachmodell holen',
          paragraphs: [
            'Die Erkennung braucht einmalig ein persisches Modell. „Modelle“ öffnen und eines laden; die App prüft jede Datei gegen ihre SHA-256-Prüfsumme.',
          ],
          list: [
            'Shenava 115M (≈152 MB): Standard; in unserem Test weniger Zeichenfehler als Koochik bei vergleichbarer Wortfehlerrate.',
            'Shenava Koochik (≈132 MB): vergleichbare Wortfehlerrate, nur nicht-kommerzielle Nutzung.',
            'Shenava Rizeh (≈38 MB): schnell und klein, gut für Handys.',
            'Whisper small (≈375 MB): mehrsprachig, MIT-Lizenz, für Persisch ungenauer.',
            'Ohne Internet: die Modelldateien aufs Gerät kopieren und „Aus Ordner importieren“ wählen.',
          ],
        },
        {
          title: 'Diktieren und umwandeln',
          steps: [
            'Auf das Mikrofon tippen, sprechen, erneut tippen zum Beenden. Der Text erscheint im Editor.',
            'Oder „Audiodatei umwandeln“ wählen und eine Aufnahme auswählen.',
            'Oder eine Sprachnachricht aus einer anderen App mit AVA Negar teilen: mit der Android-App oder in Chrome und Edge mit der installierten Web-App.',
            'Weitere Aufnahmen kommen in eine neue Zeile.',
          ],
        },
        {
          title: 'Bereinigen und teilen',
          list: [
            '„Automatisch mit Negar bearbeiten“ ist eingeschaltet und bereinigt den Text beim Eintreffen.',
            '„Vergleich“ zeigt jede Änderung von Negar.',
            'AVA Negar korrigiert eindeutige Schreibfehler; zweifelhafte Wörter bleiben wie gehört und sind gepunktet unterstrichen. Ein Tipp auf ein Wort zeigt seine Varianten oder lässt es, wie es ist. Gewählte Varianten lernt die App auf dem Gerät und wendet sie beim nächsten Mal an; Liste, Export und Import (Negars Format) sind in den Einstellungen. Umgangssprachliche Wörter (دیگه) lassen sich behalten, in Schriftform anbieten oder umschreiben; die Schaltfläche Schriftsprache wandelt den ganzen Text auf einmal um, mit Rückgängig. Nächstes unsicheres Wort springt durch die markierten Wörter; Alt+1 … 9 wählt eine Variante, Alt+↓/↑ springt, Esc behält.',
            'Eine Pause von etwa zwei Sekunden beginnt einen neuen Absatz (nicht mit Whisper). Das lässt sich in den Einstellungen abschalten. Zahlwörter lassen sich dort auf Ziffern umstellen. Punkte, Kommas und Fragezeichen lassen sich dort ebenfalls einschalten. Das braucht einmalig einen Download von 60 MB, und einzelne Zeichen sitzen falsch.',
            'Mit „Wörter anhören“ (in den Einstellungen einzuschalten) zeigt ein Tipp auf ein Wort eine Taste, die abspielt, was gesagt wurde (nicht mit Whisper).',
            'Frei bearbeiten, dann kopieren oder teilen oder als Textdatei, Word-Dokument oder Untertitel speichern (.srt, aus einer einzigen Aufnahme oder Datei, nicht mit Whisper).',
            'Die Oberfläche gibt es auf Persisch, Englisch und Deutsch (Auswahl in den Einstellungen, Zahnrad oben, zusammen mit Negar, Wortvorschlägen und Tastatur); „Über“ zeigt die Version und verlinkt auf diese Website. Der Editor bleibt immer Persisch.',
          ],
        },
        {
          title: 'Persisch tippen',
          list: [
            'Computer: „Persische Tastatur“ unter dem Editor öffnet eine Bildschirmtastatur mit dem persischen Standardlayout (ISIRI 9147), mit Halbleerzeichen-Taste und persischen oder lateinischen Ziffern.',
            'Mit „Computertastatur schreibt auch Persisch“ tippt jede Tastatur Persisch; Umschalt+Leertaste gibt ein Halbleerzeichen. Tastenkürzel wie Strg+C funktionieren weiter.',
            'Handy und Android-App: Beim Bearbeiten bietet eine schmale Leiste über der System-Tastatur Halbleerzeichen, « » ؟ ، ؛ ـ und wandelt Ziffern zwischen Persisch und Lateinisch um.',
            'Jede Taste schreibt an der Cursorposition und ersetzt eine Auswahl; Rückgängig funktioniert wie gewohnt.',
          ],
        },
        {
          title: 'Auf Android installieren',
          steps: [
            'Die neueste APK auf der Download-Seite laden.',
            'Öffnen und die Installation aus dieser Quelle erlauben, wenn Android fragt.',
            'AVA Negar starten und ein Modell laden oder importieren.',
          ],
        },
        {
          title: 'Hilfe bei Problemen',
          list: [
            'Kein Mikrofon: den Mikrofonzugriff im Browser oder in den Android-Einstellungen erlauben.',
            '„Nicht genug Platz“: Speicher freigeben oder das kleinere Modell wählen.',
            'Alter Browser: Die Modellspeicherung braucht ein aktuelles Chrome, Edge oder Firefox.',
            'Lange Dateien werden in Stücke von höchstens 28 s geteilt, und zwar am Satzende: an der längsten deutlichen Pause, denn nach dem abschließenden Verb wird gewöhnlich eine Pause gemacht. Die Grenze liegt auf Android bei 6 Stunden, im Browser bei 1 Stunde.',
          ],
        },
      ],
    },
    how: {
      title: 'So funktioniert’s',
      lead: 'Was zwischen deiner Stimme und dem Text passiert – alles auf deinem Gerät.',
      sections: [
        {
          title: 'Der Ablauf',
          steps: [
            'Audio: Aufnahme oder Audiodatei wird dekodiert und in 16 kHz mono umgewandelt.',
            'Segmentierung: Lange Aufnahmen werden in Stücke von höchstens 28 s geschnitten, jeweils dort, wo am wahrscheinlichsten ein Satz endet: an der längsten deutlichen Pause vor der Grenze, sonst an der leisesten Stelle, damit Wörter selten zerschnitten werden.',
            'Erkennung: sherpa-onnx führt das gewählte Modell aus (NeMo CTC oder Whisper) und liefert den Rohtext.',
            'Bereinigung: Negar wendet persische Rechtschreibung und Virastar-Regeln an: ي→ی, ك→ک, Halbleerzeichen, persische Ziffern, Satzzeichen.',
          ],
        },
        {
          title: 'Wo es läuft',
          list: [
            'Android: die native sherpa-onnx-Bibliothek in der App.',
            'Browser: sherpa-onnx als WebAssembly, in einem Web Worker, damit die Seite flüssig bleibt.',
            'In beiden Fällen wird nichts versendet. Netz braucht nur der einmalige Modell-Download, den ein Offline-Import ersetzen kann.',
          ],
        },
        {
          title: 'Die Modelle',
          list: [
            'Shenava 115M: NeMo-Transducer, 115 Mio. Parameter, für Zahlen nachtrainiert, int8-Encoder, Wortfehlerrate 12,5 % auf FLEURS-fa. Apache-2.0.',
            'Shenava Koochik: 114 Mio. Parameter, int8, Wortfehlerrate 13,2 %.',
            'Shenava Rizeh: 32 Mio. Parameter, int8, Wortfehlerrate 17,4 %.',
            'Whisper small: mehrsprachig (MIT); größer und für Persisch schwächer.',
            'Die Exporte von Koochik und Rizeh stehen unter cc-by-nc-4.0: nur nicht-kommerzielle Nutzung.',
          ],
        },
        {
          title: 'Integrität und Datenschutz',
          list: [
            'Jede Modelldatei wird beim Einlesen gegen ihre SHA-256 geprüft; installiert ist ein Modell erst, wenn alle Dateien bestehen.',
            'Im Browser liegen die Modelle im privaten Dateispeicher dieser Website (OPFS).',
            'Die App lädt nichts von fremden Servern: Schriften und Code sind gebündelt, eine Content-Security-Policy erzwingt das.',
          ],
        },
      ],
    },
    algorithm: {
      title: 'Der Algorithmus, anschaulich',
      lead: 'Jeder Schritt von der Stimme zum Text, mit Live-Demos: wie lange Aufnahmen am Satzende geteilt und wie unsichere Wörter gefunden werden.',
      sections: [],
    },
    download: {
      title: 'Download',
      lead: 'AVA Negar auf Android, im Browser, auf iPhone und iPad als Web-App oder als Browser-Add-on nutzen.',
      sections: [
        {
          title: 'Android',
          paragraphs: [
            'Die signierte APK lädst du direkt aus dem neuesten Release auf GitHub; mit der SHA256SUMS.txt daneben kannst du die Datei prüfen. Die App sagt dir, wenn es eine neuere Version gibt.',
          ],
        },
        {
          title: 'Web-App',
          paragraphs: [
            'Keine Installation nötig: die App im Browser öffnen und auf Wunsch von dort installieren.',
          ],
        },
      ],
    },
    about: {
      title: 'Über AVA Negar',
      lead: 'AVA Negar ist ein Open-Source-Projekt für persische Spracherkennung ohne Internet.',
      sections: [
        {
          title: 'Schwesterprojekt: Negar',
          paragraphs: [
            'Negar wandelt Pinglish (Persisch in lateinischen Buchstaben) in persische Schrift um und bereinigt persischen Text. AVA Negar nutzt seine Regeln über das npm-Paket @1irani/negar.',
          ],
        },
        {
          title: 'Lizenzen',
          list: [
            'AVA Negar: siehe Repository auf GitHub.',
            'sherpa-onnx: Apache-2.0; ONNX Runtime: MIT.',
            'Shenava-Modelle: cc-by-nc-4.0 (nicht-kommerziell); Whisper: MIT; Satzzeichen-Modell: Apache-2.0.',
            'Schrift Vazirmatn: SIL Open Font License.',
          ],
        },
        {
          title: 'Rückmeldung',
          paragraphs: [
            'Einen Fehler gefunden oder eine Idee? Ein Issue auf GitHub öffnen – auf Persisch, Englisch oder Deutsch.',
          ],
        },
      ],
    },
    privacy: {
      title: 'Datenschutzerklärung',
      lead: 'AVA Negar (Android-App, Web-App und Browser-Add-on) erhebt keine personenbezogenen Daten. Deine Stimme und dein Text werden nur auf deinem Gerät verarbeitet. Stand: 30. Dezember 2026.',
      sections: [
        {
          title: 'Kurz gesagt',
          list: [
            'Kein Konto, keine Werbung, keine Analyse, kein Tracking, keine Cookies.',
            'Spracherkennung und Textkorrektur laufen auf deinem Gerät. Ava Negar lädt weder Ton noch Transkripte zur Verarbeitung hoch.',
            'Es gibt keinen eigenen Server, der Daten empfängt.',
          ],
        },
        {
          title: 'Mikrofon und Audiodateien',
          paragraphs: [
            'Das Mikrofon wird nur während einer Aufnahme genutzt. In der Android-App läuft eine Aufnahme weiter, wenn der Bildschirm gesperrt oder eine andere App offen ist, bis du sie beendest; eine Benachrichtigung zeigt sie an, wenn du Benachrichtigungen erlaubst. Der Ton wird auf dem Gerät in Text umgewandelt und verlässt es nie. Im Browser bleibt er im Arbeitsspeicher und wird danach verworfen. Die Android-App schreibt die Aufnahme während der Umwandlung in ihren privaten Cache und löscht sie danach; schlägt die Umwandlung fehl oder wird die App vorher geschlossen, bleibt sie dort und die App bietet sie wieder an, bis sie Text geworden ist, du sie verwirfst oder der Cache der App geleert wird. Schaltest du „Wörter anhören“ ein, bleibt der Ton auf dem Gerät, solange sein Text im Editor steht: im Browser im Arbeitsspeicher, in der Android-App im privaten Cache. Er wird gelöscht, wenn du den ganzen Text leerst, die Option ausschaltest oder die App schließt, spätestens beim nächsten Start der App. Deine eigenen Audiodateien bleiben unberührt. Audiodateien, die du umwandelst, auch aus anderen Apps geteilte, werden auf dem Gerät gelesen und nicht hochgeladen. Was du mit der installierten Web-App teilst, wartet im Speicher des Browsers, bis die Umwandlung beendet ist oder du ablehnst. Löschst du die Websitedaten, behältst aber die App, dann öffne sie einmal und warte eine halbe Minute, bevor du wieder etwas teilst: Bis dahin würde der Browser die Datei an den Server dieser Website (GitHub Pages) senden.',
          ],
        },
        {
          title: 'Text, Einstellungen und gelernte Korrekturen',
          paragraphs: [
            'Die App speichert Einstellungen, geladene Modelle und gelernte Korrekturen im App- oder Browserspeicher. Dort liegt auch der Text im Editor, damit er bei einem Neustart nicht verloren geht; „Leeren“ entfernt ihn. Android-Systemsicherungen und direkte Geräteübertragungen lassen diesen Text aus. Modelle und gelernte Korrekturen kannst du in den Einstellungen löschen. Um lokale Einstellungen zu entfernen, lösche die App- oder Website-Daten in den Geräte- oder Browsereinstellungen oder deinstalliere die Android-App oder das Browser-Add-on. Für bestehende Google-Cloud-Sicherungen gelten die Aufbewahrungsregeln von Google. Wenn die Android-Systemsicherung aktiviert ist, kann sie dafür vorgesehene App-Daten wie Einstellungen und gelernte Korrekturen sichern. Der Modellordner kann ebenfalls in eine Sicherung oder eine direkte Übertragung auf ein anderes Gerät aufgenommen werden. Er enthält geladene Modelle und gegebenenfalls vorübergehend eine Datei mit eingegebenen Schlüsselwörtern oder Begriffen aus gelernten Korrekturen. Überschreiten die sicherungsfähigen App-Daten das Google-Cloud-Limit von 25 MB pro App, überspringt Android diese Cloud-Sicherung. Eine direkte Geräteübertragung kann den Modellordner weiterhin einschließen. Der temporäre Aufnahme-Cache ist von Android Auto Backup ausgenommen.',
            'Du kannst ein Transkript in die Zwischenablage kopieren oder über die Teilen-Funktion deines Geräts weitergeben, sofern sie verfügbar ist. Die Ziel-App kann den empfangenen Text verarbeiten. Du kannst es auch als Textdatei, Word-Dokument oder Untertitel speichern. Unter Android bleibt die Datei für die Teilen-Funktion bis zum nächsten Export oder bis zum nächsten Start der App in deren temporärem Cache.',
          ],
        },
        {
          title: 'Netzwerkverbindungen',
          paragraphs: [
            'Nach der Einrichtung funktioniert die Erkennung offline. Beim Laden der Website, beim Modell-Download und bei der Update-Prüfung entstehen die folgenden Verbindungen. Diese Anfragen enthalten weder Ton noch Transkripte.',
          ],
          list: [
            'Sprachmodelle werden von Hugging Face (huggingface.co) geladen, wenn du ein Modell lädst. Das gilt auch für das Modell, das Satzzeichen setzt, wenn du das einschaltest.',
            'Die Android-App aus dem APK-Download fragt beim Öffnen bei GitHub (api.github.com) nach einer neuen Version; das lässt sich in den Einstellungen abschalten. Eine über Google Play installierte Version fragt nicht bei GitHub nach; sie wird von Google Play aktualisiert.',
            'Die Website und die Web-App liegen auf GitHub Pages. Der Service Worker der Web-App prüft dort auf Updates und lädt neue App-Dateien.',
            'Diese Anbieter erhalten, wie bei jedem Download, deine IP-Adresse und die üblichen technischen Anfragedaten und verarbeiten sie nach ihren eigenen Datenschutzbestimmungen (Hugging Face, GitHub).',
          ],
        },
        {
          title: 'Browser-Add-on',
          paragraphs: [
            'Das Add-on fügt Textfeldern eine Mikrofon-Taste hinzu und setzt den erkannten Text in das Feld ein, in dem du schreibst. Um zu entscheiden, ob vor dem neuen Text ein Leerzeichen nötig ist und ob danach ein gesetztes Satzzeichen passt, liest es den Text dieses Feldes um den Cursor, nur auf deinem Gerät; es speichert oder sendet ihn nicht, ebenso wenig andere Inhalte von Websites. Berechtigungen: „storage“ für deine Einstellungen, „offscreen“ (Chrome/Edge) für die Aufnahme im Hintergrund und ein Inhaltsskript auf Webseiten für die Feld-Taste. Das Add-on erklärt, dass es keine Daten sammelt.',
            'Die Zielwebsite und ihre Skripte können den in das Feld eingefügten Text lesen oder übertragen.',
          ],
        },
        {
          title: 'Android-Berechtigungen',
          list: [
            'RECORD_AUDIO: um deine Stimme für die Erkennung auf dem Gerät aufzunehmen.',
            'FOREGROUND_SERVICE und FOREGROUND_SERVICE_MICROPHONE: damit eine von dir gestartete Aufnahme weiterläuft, wenn der Bildschirm gesperrt oder eine andere App offen ist.',
            'POST_NOTIFICATIONS: für die Benachrichtigung, die eine laufende Aufnahme anzeigt und beenden kann. Ohne sie geht die Aufnahme auch.',
            'INTERNET: nur für das Laden der Modelle und die oben beschriebene Update-Prüfung (nicht in der Version von Google Play).',
          ],
        },
        {
          title: 'Kinder',
          paragraphs: ['AVA Negar erhebt von niemandem Daten, auch nicht von Kindern.'],
        },
        {
          title: 'Änderungen und Kontakt',
          paragraphs: [
            'Änderungen dieser Erklärung werden auf dieser Seite veröffentlicht. Fragen: ein Issue auf GitHub eröffnen (github.com/www1saeed/ava-negar/issues). Verantwortlich: Saeed Hatami.',
          ],
        },
      ],
    },
  },
  download: {
    apk: 'Android-APK herunterladen',
    apkRelease: 'Alle Dateien und Prüfsummen auf GitHub',
    apkPending: 'Die Android-APK kommt mit dem ersten Release. Bis dahin die Web-App nutzen.',
    web: 'Web-App öffnen',
    stores:
      'Ein Store-Link für die Android-App erscheint hier, sobald sie dort veröffentlicht ist.',
    iosTitle: 'iPhone und iPad: die Web-App installieren',
    iosLead:
      'AVA Negar läuft auf iPhone und iPad ab iOS / iPadOS 26 als Web-App (PWA) – ohne App Store und auch offline.',
    iosSteps: [
      'Sicherstellen, dass iOS / iPadOS 26 oder neuer installiert ist, dann ⁦ava.1irani.com/app/⁩ in Safari öffnen.',
      'Auf „Teilen“ tippen und „Zum Home-Bildschirm“ wählen.',
      'AVA Negar vom Home-Bildschirm starten und einmal ein Sprachmodell laden; danach diktiert es ohne Internet.',
    ],
    androidTitle: 'Android: die APK installieren',
    androidLead:
      'Die App ist noch nicht bei Google Play: Du installierst die signierte APK (etwa 115 MB, ab Android 8) direkt von hier.',
    androidSteps: [
      'Oben auf „Android-APK herunterladen“ tippen und warten, bis der Download fertig ist.',
      'Die geladene Datei ava-negar.apk über die Benachrichtigung oder im Ordner „Downloads“ öffnen.',
      'Wenn Android fragt: dem Browser oder Dateimanager erlauben, Apps zu installieren („Unbekannte Apps installieren“), und zurückgehen.',
      'Warnt Play Protect, dass es die App nicht kennt: „Weitere Details“ und dann „Trotzdem installieren“ wählen.',
      'AVA Negar öffnen und einmal ein Sprachmodell laden (Shenava Rizeh mit 38 MB ist das kleinste); danach diktiert es ohne Internet.',
      'Updates: Die App sagt dir, wenn es eine neue Version gibt. Die neue APK genauso über die alte installieren; Einstellungen und Modelle bleiben.',
    ],
  },
  addon: {
    title: 'Browser-Add-on für Chrome, Edge und Firefox',
    lead: 'Persisch in die Textfelder gewöhnlicher Websites diktieren (Eingabefelder, Textbereiche und bearbeitbare Felder; keine Passwortfelder): mit der Mikrofon-Taste am Feld, dem Tastenkürzel Alt+Umschalt+A oder dem Symbol in der Leiste. Die Erkennung läuft wie in der App auf deinem Computer.',
    steps: [
      'Öffne mit einer der Tasten oben den Store deines Browsers und füge AVA Negar hinzu.',
      'Öffne die Einstellungen des Add-ons: auf sein Symbol in der Leiste klicken (eventuell hinter dem Puzzleteil), dann auf „Einstellungen“. Lade dort einmalig ein Sprachmodell.',
      'Erlaube auf derselben Seite das Mikrofon.',
      'Klicke in ein Textfeld und dann auf die Mikrofon-Taste darin, oder drücke Alt+Umschalt+A. Sprich Persisch und klicke noch einmal: Der Text erscheint im Feld. In Firefox zeigt ein kleines Fenster die Aufnahme; auch dort kannst du sie beenden.',
    ],
    imageAlt:
      'Eine auf Persisch diktierte Nachricht auf einer Website, mit der Mikrofon-Taste im Textfeld',
    trademarks:
      'Namen und Logos von Chrome, Edge, Firefox und Android gehören ihren Inhabern. AVA Negar ist nicht mit ihnen verbunden.',
    more: 'So installierst du es',
  },
  footer: {
    privacy: 'Datenschutzerklärung',
    sister: 'Schwesterprojekt: Negar',
    sisterText: 'Pinglish → Persisch',
    source: 'Quellcode',
    license: 'Keine Werbung, kein Tracking.',
    madeBy: 'Von',
    author: 'Saeed Hatami',
  },
};
