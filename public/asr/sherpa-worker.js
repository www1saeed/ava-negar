// Speech recognition worker: sherpa-onnx (WebAssembly) off the main thread.
//
// A classic worker on purpose: the sherpa-onnx glue code is a classic script and is loaded with
// importScripts from public/sherpa-onnx/ (see scripts/fetch-sherpa-wasm.mjs). The model files are
// read from the origin private file system, where OpfsSpeechModelManager stores them.
//
// Protocol (every request carries an `id`, every reply repeats it):
//   → { id, type: 'load', modelId, modelType: 'nemo_ctc' | 'nemo_transducer' | 'whisper', language,
//       files: [{ role, fileName }], hotwords?: string[], hotwordsScore?: number }
//                                                              ← { id, type: 'loaded' }
//     Hotwords (transducer with a bpeVocab file only) switch to modified beam search.
//   → { id, type: 'transcribe', samples: Float32Array (16 kHz mono) }
//                                                              ← { id, type: 'result', text, tokens, times }
//     times: ms where each token begins; empty for models without them (Whisper).
//   any failure                                                ← { id, type: 'error', message }
/* global SherpaOnnx, OfflineRecognizer */

'use strict';

const SAMPLE_RATE = 16000;
const ENGINE_DIR = new URL('../sherpa-onnx/', self.location.href);
const MODEL_DIR = '/model';

importScripts(
  new URL('sherpa-onnx-wasm-web.js', ENGINE_DIR).href,
  new URL('sherpa-onnx-asr.js', ENGINE_DIR).href,
);

let modulePromise = null;
let recognizer = null;
let loadedKey = null;

function engine() {
  modulePromise ??= SherpaOnnx({
    locateFile: (path) => new URL(path, ENGINE_DIR).href,
    print: () => undefined,
    printErr: (text) => console.warn('[sherpa-onnx]', text),
  }).catch((e) => {
    // A failed start (e.g. the .wasm request dropped) is retried on the next request.
    modulePromise = null;
    throw e;
  });
  return modulePromise;
}

async function readModelFile(modelId, fileName) {
  const root = await navigator.storage.getDirectory();
  const models = await root.getDirectoryHandle('models');
  const dir = await models.getDirectoryHandle(modelId);
  const file = await (await dir.getFileHandle(fileName)).getFile();
  return new Uint8Array(await file.arrayBuffer());
}

function recognizerConfig(request, paths, hotwordsFile) {
  const modelConfig = {
    tokens: paths.tokens,
    numThreads: 1,
    provider: 'cpu',
    debug: 0,
  };
  if (request.modelType === 'nemo_ctc') {
    modelConfig.nemoCtc = { model: paths.model };
  } else if (request.modelType === 'nemo_transducer') {
    modelConfig.transducer = {
      encoder: paths.encoder,
      decoder: paths.decoder,
      joiner: paths.joiner,
    };
    modelConfig.modelType = 'nemo_transducer';
    if (hotwordsFile) {
      modelConfig.modelingUnit = 'bpe';
      modelConfig.bpeVocab = paths.bpeVocab;
    }
  } else if (request.modelType === 'whisper') {
    modelConfig.whisper = {
      encoder: paths.encoder,
      decoder: paths.decoder,
      language: request.language,
      task: 'transcribe',
    };
  } else {
    throw new Error(`Unsupported model type: ${request.modelType}`);
  }
  const config = {
    featConfig: { sampleRate: SAMPLE_RATE, featureDim: 80 },
    modelConfig,
    decodingMethod: 'greedy_search',
  };
  if (hotwordsFile) {
    Object.assign(config, {
      decodingMethod: 'modified_beam_search',
      maxActivePaths: 4,
      hotwordsFile,
      hotwordsScore: request.hotwordsScore || 4,
    });
  }
  return config;
}

/**
 * The load request's identity: the same model with other files or hotwords needs a new
 * recognizer.
 */
function loadKey(request) {
  const files = request.files.map((f) => f.fileName).join('|');
  return [request.modelId, files, request.hotwordsScore ?? '', ...(request.hotwords ?? [])].join(
    '\n',
  );
}

async function load(request) {
  if (loadedKey === loadKey(request) && recognizer) return;
  const Module = await engine();
  recognizer?.free();
  recognizer = null;
  loadedKey = null;

  // The engine reads models from its in-memory file system: copy them in, build the
  // recognizer, then delete the copies again so the model is not held in memory twice.
  try {
    Module.FS.mkdir(MODEL_DIR);
  } catch {
    // already there from an earlier model
  }
  const paths = {};
  const written = [];
  try {
    for (const file of request.files) {
      const path = `${MODEL_DIR}/${file.fileName}`;
      let bytes;
      try {
        bytes = await readModelFile(request.modelId, file.fileName);
      } catch (e) {
        // The hotwords vocabulary is optional: without it, decoding runs without hotwords.
        if (file.role === 'bpeVocab' && e?.name === 'NotFoundError') continue;
        throw e;
      }
      Module.FS.writeFile(path, bytes);
      written.push(path);
      paths[file.role] = path;
    }
    // A file that was listed but missing must not count as loaded: the next request retries it.
    const skipped = request.files.some((f) => !paths[f.role]);
    let hotwordsFile = '';
    if (request.modelType === 'nemo_transducer' && paths.bpeVocab && request.hotwords?.length) {
      hotwordsFile = `${MODEL_DIR}/hotwords.txt`;
      Module.FS.writeFile(hotwordsFile, request.hotwords.join('\n') + '\n');
      written.push(hotwordsFile);
    }
    recognizer = new OfflineRecognizer(recognizerConfig(request, paths, hotwordsFile), Module);
    loadedKey = skipped ? null : loadKey(request);
  } finally {
    for (const path of written) Module.FS.unlink(path);
  }
}

function transcribe(request) {
  if (!recognizer) throw new Error('No speech model is loaded.');
  const stream = recognizer.createStream();
  try {
    stream.acceptWaveform(SAMPLE_RATE, request.samples);
    recognizer.decode(stream);
    const { text, tokens = [], timestamps = [] } = recognizer.getResult(stream);
    return { text: text.trim(), tokens, times: timestamps.map((s) => s * 1000) };
  } finally {
    stream.free();
  }
}

self.onmessage = async ({ data: request }) => {
  try {
    if (request.type === 'load') {
      await load(request);
      self.postMessage({ id: request.id, type: 'loaded' });
    } else if (request.type === 'transcribe') {
      self.postMessage({ id: request.id, type: 'result', ...transcribe(request) });
    } else {
      throw new Error(`Unknown request: ${request.type}`);
    }
  } catch (e) {
    self.postMessage({
      id: request.id,
      type: 'error',
      message: e instanceof Error ? e.message : String(e),
    });
  }
};
