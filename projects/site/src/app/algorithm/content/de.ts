import type { AlgorithmContent } from '../types';

export const de: AlgorithmContent = {
  onThisPage: 'Auf dieser Seite',
  pipeline: {
    h2: 'Von der Stimme zum Text, Schritt für Schritt',
    intro:
      'Sieben Schritte laufen nacheinander auf Ihrem Gerät. Drücken Sie auf Abspielen oder wählen Sie einen Schritt, um zu sehen, was er mit einem Beispiel macht.',
    play: 'Abspielen',
    pause: 'Anhalten',
    example: 'Beispiel',
    stages: {
      input: {
        name: 'Audio',
        text: 'Eine Mikrofonaufnahme oder eine Audiodatei: WAV, MP3, M4A, OGG oder FLAC, mit beliebiger Abtastrate, mono oder stereo.',
        sample: 'vorlesung.m4a · 44,1 kHz · stereo · 52 min',
      },
      decode: {
        name: 'Dekodieren',
        text: 'Die Datei wird dekodiert und in das gebracht, was die Modelle erwarten: ein Kanal, 16.000 Werte pro Sekunde zwischen −1 und 1. Auf Android geschieht das gestreamt, eine lange Datei liegt also nie ganz im Speicher.',
        sample: '16 kHz · mono · 49.920.000 Werte',
      },
      split: {
        name: 'Teilen',
        text: 'Die Erkennung verarbeitet höchstens etwa eine halbe Minute am Stück. Lange Aufnahmen werden in Stücke von höchstens 28 s geteilt, jeweils dort, wo am wahrscheinlichsten ein Satz endet – siehe die Demo unten.',
        sample: '0 – 24,3 s · 24,3 – 50,9 s · 50,9 – 77,2 s · …',
      },
      recognize: {
        name: 'Erkennen',
        text: 'sherpa-onnx lässt das gewählte Modell (NeMo CTC „Shenava“ oder Whisper) über jedes Stück laufen. Die Texte der Stücke werden aneinandergehängt.',
        sample: 'مي خواهم ساعت 9 به كتابخانه برم',
      },
      cleanup: {
        name: 'Bereinigen',
        text: 'Negar wendet die persische Rechtschreibung an: arabische Buchstaben werden persisch (ي→ی, ك→ک), Halbleerzeichen kommen hinein (می‌خواهم), Ziffern werden persisch, Satzzeichen und Abstände werden korrigiert.',
        sample: 'می‌خواهم ساعت ۹ به کتابخانه برم',
      },
      check: {
        name: 'Wörter prüfen',
        text: 'Negar prüft jedes Wort gegen sein Wörterbuch und markiert die, die wahrscheinlich falsch oder umgangssprachlich sind, mit besseren Schreibweisen zur Auswahl.',
        sample: 'برم → بروم (umgangssprachlich)',
      },
      learn: {
        name: 'Lernen',
        text: 'Was Sie auswählen oder neu tippen, merkt sich das Gerät zusammen mit den Nachbarwörtern, und beim nächsten Mal gewinnt es.',
        sample: 'کتاب خانه → کتابخانه (gelernt)',
      },
    },
  },
  split: {
    h2: 'Schneiden am Satzende',
    intro:
      'Ein Schnitt mitten im Wort kostet dieses Wort und oft auch seine Nachbarn. Deshalb schneidet die App nicht stur alle 28 s, sondern sucht vor der Grenze die Stelle, an der am wahrscheinlichsten ein Satz endet. Im Persischen schließt das Verb den Satz, und danach macht man eine Pause – länger als zwischen zwei Wörtern. Die Demo wendet dieselben Regeln wie die App auf eine erfundene Aufnahme an.',
    noise: 'Hintergrundrauschen',
    minPause: 'Kürzeste Satzpause',
    regenerate: 'Neue Aufnahme',
    legend: {
      limit: 'Grenze 28 s',
      search: 'durchsucht (letzte 12 s)',
      clear: 'Pause lang genug',
      short: 'kurze Lücke',
      cut: 'Schnitt',
    },
    cutClear: 'Schnitt {n} bei {at} s, in einer Pause von {length} s: Satzende.',
    cutFallback: 'Schnitt {n} bei {at} s: keine Pause lang genug, also die leisesten 20 ms.',
    points: [
      'Die letzten 12 s vor der Grenze werden in Fenstern von 20 ms gemessen.',
      '„Leise“ ist relativ zu diesem Abschnitt: nahe an seinem Grundrauschen und deutlich unter seiner üblichen Lautstärke. Eine verrauschte alte Aufnahme funktioniert deshalb genauso wie eine saubere.',
      'Von allen leisen Stellen gewinnt die längste, bei Gleichstand die spätere, für weniger Stücke. Sie muss mindestens 250 ms dauern.',
      'Gibt es keine solche Pause, wird im leisesten Fenster geschnitten, sodass selbst dann selten ein Wort zerteilt wird.',
      'Der Schnitt liegt in der Mitte der Pause; der Rest beginnt das nächste Stück.',
    ],
  },
  words: {
    h2: 'Unsichere Wörter markieren',
    intro:
      'Nach der Bereinigung schaut Negar sich jedes Wort an. Wahrscheinlich falsche Wörter werden unterstrichen, ein Tippen zeigt bessere Schreibweisen. Probieren Sie es an diesem Beispiel – tippen Sie auf ein markiertes Wort.',
    mode: 'Umgangssprachliche Wörter',
    modes: {
      keep: 'gesprochen lassen',
      offer: 'Schriftform anbieten',
      replace: 'Schriftform bevorzugen',
    },
    pick: 'Tippen Sie auf ein markiertes Wort.',
    sure: 'Sieht richtig aus: nicht markiert.',
    best: 'Am wahrscheinlichsten',
    others: 'Auch möglich',
    reasons: {
      unknown: {
        name: 'unbekannt',
        text: 'Weder ein Wörterbuchwort noch eine bekannte Beugung davon. Ähnliche Wörter werden angeboten.',
      },
      homophone: {
        name: 'gleich klingend',
        text: 'Andere Wörter werden gleich ausgesprochen (خواستن/خاستن, صد/سد); die Erkennung hört nur den Klang.',
      },
      split: { name: 'zusammengeschrieben', text: 'Wahrscheinlich zwei Wörter ohne Leerzeichen.' },
      merge: {
        name: 'getrennt geschrieben',
        text: 'Wahrscheinlich ein Wort, als zwei geschrieben – die Markierung umfasst beide.',
      },
      colloquial: {
        name: 'umgangssprachlich',
        text: 'Die gesprochene Form; je nach Einstellung wird die Schriftform angeboten.',
      },
    },
    illustrative:
      'Das Beispiel ist erfunden, damit jede Art von Markierung vorkommt; die echte Erkennung macht weniger Fehler.',
  },
  learning: {
    h2: 'Aus Ihren Korrekturen lernen',
    items: [
      'Eine ausgewählte Variante oder ein neu getipptes Wort wird als Korrektur gespeichert, mit dem Wort davor und danach.',
      'Beim nächsten Mal gewinnt sie gegen das Wörterbuch, wo dasselbe Wort dieselben Nachbarn hat: beide, sonst das Wort davor, sonst das Wort danach.',
      'Die App speichert gelernte Korrekturen auf dem Gerät. Die Android-Systemsicherung kann sie einschließen. Die Einstellungen listen jede Korrektur auf, zum Löschen, Exportieren oder Importieren.',
    ],
  },
  more: {
    text: 'Wie Negar Schreibweisen bewertet und ordnet, zeigt seine eigene Algorithmus-Seite. Die Übersicht über AVA als Text steht unter „So funktioniert’s“.',
    negar: 'Website von Negar',
  },
};
