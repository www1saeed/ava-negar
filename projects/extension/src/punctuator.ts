import { memoryStore } from '../../../src/app/infrastructure/platform/key-value-store';
import { OnnxPunctuator } from '../../../src/app/infrastructure/punctuation/onnx-punctuator';

/** The app's punctuation model, in the add-on's own OPFS and with the add-on's worker file. */
export const createPunctuator = () =>
  new OnnxPunctuator({
    prefs: memoryStore({}),
    worker: () => new Worker('punctuation-worker.js', { type: 'module', name: 'punctuation' }),
  });
