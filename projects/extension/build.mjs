// Builds the browser add-on for Chrome/Edge and Firefox into dist/extension/<browser>/.
// Usage: node projects/extension/build.mjs
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { manifest } from './manifest.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');
// Add-on versions are 1–4 dot-separated numbers: a pre-release (0.2.0-rc.1) becomes 0.2.0, so the
// release workflow attaches add-on packages to stable releases only.
const version = JSON.parse(await readFile(join(repo, 'package.json'), 'utf8')).version.split(
  '-',
)[0];
const entries = ['background', 'content', 'popup', 'options', 'recorder'];

for (const browser of ['chrome', 'firefox']) {
  const out = join(repo, 'dist', 'extension', browser);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await build({
    entryPoints: Object.fromEntries(entries.map((e) => [e, join(here, 'src', `${e}.ts`)])),
    outdir: out,
    bundle: true,
    format: 'iife',
    // Only the app's Angular build needs it; the add-on names its worker file itself.
    define: { 'import.meta.url': '""' },
    minify: true,
    target: browser === 'chrome' ? 'chrome116' : 'firefox128',
    legalComments: 'none',
    logLevel: 'warning',
  });
  // The worker that adds punctuation marks, and ONNX Runtime for it.
  await build({
    entryPoints: {
      'punctuation-worker': join(repo, 'src/app/infrastructure/punctuation/punctuation.worker.ts'),
    },
    outdir: out,
    bundle: true,
    format: 'esm',
    minify: true,
    target: browser === 'chrome' ? 'chrome116' : 'firefox128',
    legalComments: 'none',
    logLevel: 'warning',
  });
  // The folder in public holds the licence text.
  await cp(join(repo, 'public', 'onnxruntime'), join(out, 'onnxruntime'), { recursive: true });
  await cp(
    join(repo, 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm'),
    join(out, 'onnxruntime/ort-wasm-simd-threaded.wasm'),
  );
  await cp(join(here, 'public'), out, { recursive: true });
  await cp(join(repo, 'public', 'icons'), join(out, 'icons'), { recursive: true });
  // The recognizer: the worker and the sherpa-onnx WebAssembly build, as in the web app.
  await cp(join(repo, 'public', 'asr'), join(out, 'asr'), { recursive: true });
  await cp(join(repo, 'public', 'sherpa-onnx'), join(out, 'sherpa-onnx'), { recursive: true });
  await writeFile(
    join(out, 'manifest.json'),
    JSON.stringify(manifest(browser, version), null, 2) + '\n',
  );
  console.log(`Built ${browser}: ${out}`);
}
