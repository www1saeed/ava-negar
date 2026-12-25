# AVA Negar – browser add-on listing (English)

**Name:** AVA Negar – Persian dictation

**Summary** (Chrome/Edge: max. 132 characters; AMO: max. 250):
Offline Persian speech-to-text for text fields on the web: recognized on your device, cleaned up with Negar.

**Category:** Chrome: Productivity › Tools · Edge: Productivity · Firefox: Language Support (and Other)

**Description:**

Speak Persian, get clean Persian text – in the text fields of the websites you use, without sending your voice anywhere.

AVA Negar recognizes Persian speech right on your computer with sherpa-onnx (WebAssembly). After a one-time model download it works offline. The text is cleaned up with Negar: proper Persian letters instead of Arabic ي/ك, half-spaces, digits and punctuation.

HOW TO USE
• Click into a text field and press the microphone button at the field, or
• press Alt+Shift+A (you can change the shortcut), or
• click the toolbar button and “Start dictation”.
Speak, then stop with the same button or shortcut: the text is inserted where your cursor is. If no field is focused, the popup shows the text to copy.

WHAT IT CAN DO
• Works in text boxes, text areas and editable fields of ordinary websites (not in password fields).
• New in 0.3.0: optional punctuation marks (، . ؟), added by a second model of 60 MB. Off at first; some marks are wrong, so read the text over.
• Persian models Shenava 115M (recommended), Shenava Koochik and Shenava Rizeh (small, fast), or Whisper small.
• Cleanup with Negar can be turned off; the field button can be hidden.
• Interface in Persian, English and German.

PRIVACY
• Recognition runs on your computer. When you dictate into a field, the destination website can read or transmit the inserted text. No account, no ads, no analytics, no tracking.
• The add-on only goes online when you download a model for speech or punctuation (from Hugging Face).
• Privacy policy: https://ava.1irani.com/en/privacy/

FREE AND OPEN SOURCE
Source code: https://github.com/www1saeed/ava-negar · Website and Android app: https://ava.1irani.com
Model licences: Shenava 115M and the punctuation model Apache-2.0, Shenava Koochik and Rizeh cc-by-nc-4.0 (non-commercial use), Whisper MIT.

**What's new in 0.3.0** (AMO: release notes; Chrome and Edge have no field for it):

• Optional punctuation marks (، . ؟): turn them on in the add-on's settings; this downloads 60 MB once.
• A full stop or comma added at the end is left out in fields of one line, such as a search.
• In Firefox, a model download no longer waits at 0 % until the question about storage is answered.
