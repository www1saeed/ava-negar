import type { SiteContent } from './types';

export const DE: SiteContent = {
  lang: 'de',
  dir: 'ltr',
  languageName: 'Deutsch',
  siteName: 'AVA Negar',
  nav: {
    home: 'Start',
    guide: 'Anleitung',
    how: 'So funktioniert’s',
    download: 'Download',
    about: 'Über',
    openApp: 'App öffnen',
  },
  home: {
    title: 'AVA Negar – Persische Sprache zu Text, offline',
    tagline: 'Persisch sprechen, sauberen persischen Text bekommen. Auf dem Gerät, ohne Internet.',
    intro:
      'AVA Negar wandelt persische Sprache direkt auf dem Handy oder Computer in Text um. Keine Cloud, kein Konto, kein Upload: Ihre Stimme verlässt das Gerät nie. Danach bereinigt Negar den Text, mit korrekten persischen Buchstaben, Halbleerzeichen und Satzzeichen.',
    primary: 'Online-App öffnen',
    secondary: 'Für Android laden',
    featuresTitle: 'Warum AVA Negar',
    features: [
      {
        title: '100 % auf dem Gerät',
        text: 'Die Erkennung läuft lokal mit sherpa-onnx. Nach dem einmaligen Modell-Download funktioniert sie im Flugmodus.',
      },
      {
        title: 'Für Persisch gemacht',
        text: 'Persische Modelle (Shenava) mit rund 10 % Wortfehlerrate, Oberfläche von rechts nach links, Schrift Vazirmatn.',
      },
      {
        title: 'Sauberer Text',
        text: 'Negar korrigiert arabisches ي/ك, Halbleerzeichen, Ziffern und Satzzeichen. Rohtext und bereinigter Text lassen sich Wort für Wort vergleichen.',
      },
      {
        title: 'Aufnahmen und Dateien',
        text: 'Mit dem Mikrofon diktieren oder Audiodateien (WAV, MP3, M4A, OGG, FLAC) bis 30 Minuten umwandeln.',
      },
      {
        title: 'Frei und offen',
        text: 'Quelloffen auf GitHub. Keine Werbung, kein Tracking, keine Statistik, auch nicht auf dieser Website.',
      },
      {
        title: 'Modell nach Wahl',
        text: 'Ein schnelles kleines oder ein genaueres großes Modell wählen; Modelle offline aus einem Ordner importieren.',
      },
    ],
    platformsTitle: 'Plattformen',
    platforms: [
      {
        title: 'Web-App',
        text: 'Läuft in Chrome, Edge und Firefox, als App installierbar, nach dem ersten Besuch auch offline.',
      },
      { title: 'Android', text: 'Native App mit denselben Modellen; signierte APK auf GitHub.' },
      { title: 'Später', text: 'iOS und Browser-Add-ons zum Diktieren in beliebige Textfelder.' },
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
            'Shenava Koochik (≈132 MB): am genauesten, empfohlen am Computer.',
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
            'Weitere Aufnahmen kommen in eine neue Zeile.',
          ],
        },
        {
          title: 'Bereinigen und teilen',
          list: [
            '„Automatisch mit Negar bearbeiten“ ist eingeschaltet und bereinigt den Text beim Eintreffen.',
            '„Rohtext und bearbeiteten Text vergleichen“ zeigt jede Änderung von Negar.',
            'Wie bei Negar zeigt AVA Negar für falsch gehörte Wörter die wahrscheinlichste Schreibung; zweifelhafte Wörter sind gepunktet unterstrichen. Ein Tipp auf ein Wort zeigt seine Varianten oder lässt es, wie es ist. Gewählte Varianten lernt die App auf dem Gerät und wendet sie beim nächsten Mal an; Liste, Export und Import (Negars Format) sind in den Einstellungen. Umgangssprachliche Wörter (دیگه) lassen sich behalten, in Schriftform anbieten oder umschreiben; die Schaltfläche Schriftsprache wandelt den ganzen Text auf einmal um, mit Rückgängig. Nächstes unsicheres Wort springt durch die markierten Wörter; Alt+1 … 9 wählt eine Variante, Alt+↓/↑ springt, Esc behält.',
            'Frei bearbeiten, dann kopieren oder teilen.',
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
            'Lange Dateien werden an Pausen in Stücke von höchstens 30 s geteilt; die Grenze liegt bei 30 Minuten.',
          ],
        },
      ],
    },
    how: {
      title: 'So funktioniert’s',
      lead: 'Was zwischen Ihrer Stimme und dem Text passiert – alles auf Ihrem Gerät.',
      sections: [
        {
          title: 'Der Ablauf',
          steps: [
            'Audio: Aufnahme oder Audiodatei wird dekodiert und in 16 kHz mono umgewandelt.',
            'Segmentierung: Lange Aufnahmen werden in Stücke von höchstens 30 s geschnitten, jeweils an der leisesten Stelle vor der Grenze, damit Wörter selten zerschnitten werden.',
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
            'Shenava Koochik: 114 Mio. Parameter, int8, Wortfehlerrate 10,6 % auf FLEURS-fa.',
            'Shenava Rizeh: 32 Mio. Parameter, int8, Wortfehlerrate 14,5 %.',
            'Whisper small: mehrsprachig (MIT); größer und für Persisch schwächer.',
            'Die Shenava-Exporte stehen unter cc-by-nc-4.0: nur nicht-kommerzielle Nutzung.',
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
    download: {
      title: 'Download',
      lead: 'AVA Negar im Browser nutzen oder auf Android installieren.',
      sections: [
        {
          title: 'Android',
          paragraphs: [
            'Signierte APK-Dateien erscheinen mit jedem Release auf GitHub. Google Play folgt.',
          ],
        },
        {
          title: 'Web-App',
          paragraphs: [
            'Keine Installation nötig: die App im Browser öffnen und auf Wunsch von dort installieren.',
          ],
        },
        {
          title: 'iPhone und Browser-Add-ons',
          paragraphs: [
            'Eine iOS-Version und Add-ons für Chrome und Firefox sind geplant. Bis dahin läuft die Web-App auch auf dem iPhone.',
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
            'sherpa-onnx: Apache-2.0.',
            'Shenava-Modelle: cc-by-nc-4.0 (nicht-kommerziell); Whisper: MIT.',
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
  },
  download: {
    apk: 'Neueste APK auf GitHub',
    apkPending: 'Die Android-APK kommt mit dem ersten Release. Bis dahin die Web-App nutzen.',
    web: 'Web-App öffnen',
    stores: 'Store-Links erscheinen hier, sobald die App veröffentlicht ist.',
  },
  footer: {
    sister: 'Schwesterprojekt: Negar',
    sisterText: 'Pinglish → Persisch',
    source: 'Quellcode',
    license: 'Keine Werbung, kein Tracking.',
    madeBy: 'Von',
    author: 'Saeed Hatami',
  },
};
