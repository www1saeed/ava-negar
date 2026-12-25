# AVA Negar – Store-Eintrag des Browser-Add-ons (Deutsch)

**Name:** AVA Negar – Persisch diktieren

**Zusammenfassung** (Chrome/Edge: max. 132 Zeichen; AMO: max. 250):
Persische Spracherkennung offline für Textfelder im Web: auf deinem Gerät erkannt, mit Negar bereinigt.

**Beschreibung:**

Persisch sprechen, sauberen persischen Text bekommen – in den Textfeldern der Websites, die du nutzt, ohne deine Stimme irgendwohin zu senden.

AVA Negar erkennt persische Sprache direkt auf deinem Computer mit sherpa-onnx (WebAssembly). Nach dem einmaligen Laden eines Modells funktioniert es offline. Der Text wird mit Negar bereinigt: richtige persische Buchstaben statt arabischem ي/ك, Halbleerzeichen, Ziffern und Satzzeichen.

SO GEHT'S
• In ein Textfeld klicken und die Mikrofon-Taste am Feld drücken, oder
• Alt+Umschalt+A drücken (das Kürzel lässt sich ändern), oder
• auf das Symbol in der Leiste klicken und „Diktat starten“.
Sprechen und mit derselben Taste oder demselben Kürzel beenden: Der Text landet an der Cursorposition. Ist kein Feld ausgewählt, zeigt das Popup den Text zum Kopieren.

WAS ES KANN
• Funktioniert in Eingabefeldern, Textbereichen und bearbeitbaren Feldern gewöhnlicher Websites (nicht in Passwortfeldern).
• Neu in 0.3.0: Satzzeichen (، . ؟) auf Wunsch, gesetzt von einem zweiten Modell mit 60 MB. Anfangs aus; manche Zeichen sind falsch, lies den Text also noch einmal durch.
• Persische Modelle Shenava 115M (empfohlen), Shenava Koochik und Shenava Rizeh (klein, schnell) oder Whisper small.
• Die Bereinigung mit Negar ist abschaltbar, die Feld-Taste lässt sich ausblenden.
• Oberfläche auf Persisch, Englisch und Deutsch.

DATENSCHUTZ
• Die Erkennung läuft auf deinem Computer. Wenn du in ein Feld diktierst, kann die Zielwebsite den eingefügten Text lesen oder übertragen. Kein Konto, keine Werbung, keine Analyse, kein Tracking.
• Online geht das Add-on nur, wenn du ein Modell für Sprache oder Satzzeichen lädst (von Hugging Face).
• Datenschutzerklärung: https://ava.1irani.com/de/privacy/

KOSTENLOS UND OPEN SOURCE
Quellcode: https://github.com/www1saeed/ava-negar · Website und Android-App: https://ava.1irani.com
Modell-Lizenzen: Shenava 115M und das Satzzeichen-Modell Apache-2.0, Shenava Koochik und Rizeh cc-by-nc-4.0 (nicht kommerziell), Whisper MIT.

**Neu in 0.3.0** (AMO: Versionshinweise; Chrome und Edge haben kein Feld dafür):

• Satzzeichen (، . ؟) auf Wunsch: in den Einstellungen des Add-ons einschalten; das lädt einmalig 60 MB.
• In einzeiligen Feldern wie einer Suche entfällt ein am Ende gesetzter Punkt oder ein gesetztes Komma.
• In Firefox bleibt ein Modell-Download nicht mehr bei 0 % stehen, bis die Frage nach dem Speichern beantwortet ist.
