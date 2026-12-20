import type { AlgorithmContent } from '../types';

export const en: AlgorithmContent = {
  onThisPage: 'On this page',
  pipeline: {
    h2: 'From voice to text, step by step',
    intro:
      'Seven steps run on your device, one after the other. Press play, or pick a step to see what it does to an example.',
    play: 'Play',
    pause: 'Pause',
    example: 'Example',
    stages: {
      input: {
        name: 'Audio',
        text: 'A microphone recording or an audio file: WAV, MP3, M4A, OGG or FLAC, at any sample rate, mono or stereo.',
        sample: 'lecture.m4a · 44.1 kHz · stereo · 52 min',
      },
      decode: {
        name: 'Decode',
        text: 'The file is decoded and turned into what the models expect: one channel, 16,000 samples per second, values between −1 and 1. On Android this streams, so a long file never sits in memory as a whole.',
        sample: '16 kHz · mono · 49,920,000 samples',
      },
      split: {
        name: 'Split',
        text: 'The recognizer handles at most about half a minute at once. Long audio is cut into pieces of at most 28 s, each where a sentence most likely ends – see the demo below.',
        sample: '0 – 24.3 s · 24.3 – 50.9 s · 50.9 – 77.2 s · …',
      },
      recognize: {
        name: 'Recognize',
        text: 'sherpa-onnx runs the chosen model (NeMo CTC "Shenava" or Whisper) on each piece. The texts of the pieces are joined.',
        sample: 'مي خواهم ساعت 9 به كتابخانه برم',
      },
      cleanup: {
        name: 'Clean up',
        text: 'Negar applies Persian orthography: Arabic letters become Persian (ي→ی, ك→ک), half-spaces go in (می‌خواهم), digits become Persian, punctuation and spacing are fixed.',
        sample: 'می‌خواهم ساعت ۹ به کتابخانه برم',
      },
      check: {
        name: 'Check words',
        text: 'Negar checks every word against its dictionary and marks those that are probably wrong or colloquial, with better spellings to choose from.',
        sample: 'برم → بروم (colloquial)',
      },
      learn: {
        name: 'Learn',
        text: 'What you pick or retype is remembered on the device, together with the neighbouring words, and wins next time.',
        sample: 'کتاب خانه → کتابخانه (learned)',
      },
    },
  },
  split: {
    h2: 'Cutting at the end of a sentence',
    intro:
      'A cut in the middle of a word costs that word, and often its neighbours. So the app does not cut every 28 s, but looks back from the limit for the place where a sentence most likely ends. Persian closes a sentence with the verb, and speakers then pause – longer than between two words. The demo runs the same rules as the app on a made-up recording.',
    noise: 'Background noise',
    minPause: 'Shortest sentence pause',
    regenerate: 'New recording',
    legend: {
      limit: '28 s limit',
      search: 'searched (last 12 s)',
      clear: 'pause long enough',
      short: 'short gap',
      cut: 'cut',
    },
    cutClear: 'Cut {n} at {at} s, in a {length} s pause: the end of a sentence.',
    cutFallback: 'Cut {n} at {at} s: no pause long enough, so the quietest 20 ms.',
    points: [
      'The last 12 s before the limit are measured in windows of 20 ms.',
      '"Quiet" is relative to this stretch: close to its noise floor and well below its usual loudness. So a noisy old recording works as well as a clean one.',
      'Of all quiet stretches the longest wins; on a tie the later one, for fewer pieces. It must last at least 250 ms.',
      'Without such a pause the cut goes to the quietest window, so even then a word is rarely cut.',
      'The cut lies in the middle of the pause; the rest of the audio starts the next piece.',
    ],
  },
  words: {
    h2: 'Marking uncertain words',
    intro:
      'After the clean-up, Negar looks at every word. Words that are probably wrong are underlined; a tap shows better spellings. Try it on this example – tap a marked word.',
    mode: 'Colloquial words',
    modes: { keep: 'keep as spoken', offer: 'offer written form', replace: 'prefer written form' },
    pick: 'Tap a marked word.',
    sure: 'Looks right: not marked.',
    best: 'Most likely',
    others: 'Also possible',
    reasons: {
      unknown: {
        name: 'unknown',
        text: 'Neither a dictionary word nor a known inflection of one. Close words are offered.',
      },
      homophone: {
        name: 'sounds the same',
        text: 'Other words are pronounced the same way (خواستن/خاستن, صد/سد); the recognizer only hears the sound.',
      },
      split: { name: 'written together', text: 'Probably two words without a space.' },
      merge: {
        name: 'written apart',
        text: 'Probably one word, written as two – the mark spans both.',
      },
      colloquial: {
        name: 'colloquial',
        text: 'The spoken form; the written form is offered, depending on the setting.',
      },
    },
    illustrative:
      'The example is made up to show every kind of mark; real recognition makes fewer mistakes.',
  },
  learning: {
    h2: 'Learning from your corrections',
    items: [
      'A picked variant or a retyped word is stored as a correction, with the word before and after it.',
      'Next time it wins over the dictionary wherever the same word has the same neighbours: both, else the one before, else the one after.',
      'The app stores learned corrections on the device. Android system backup may include them. The settings list every correction, to delete, export or import.',
    ],
  },
  more: {
    text: 'How Negar scores and ranks spellings is shown on its own algorithm page. The plain-text overview of AVA is on "How it works".',
    negar: 'Negar website',
  },
};
