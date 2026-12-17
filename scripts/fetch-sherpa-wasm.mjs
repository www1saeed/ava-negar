#!/usr/bin/env node
// Puts the sherpa-onnx browser engine (WebAssembly build) into public/sherpa-onnx/.
//
// The files come from k2-fsa's official pub.dev package `sherpa_onnx_web` (the generic web build
// without an embedded model, Apache-2.0). The archive and every extracted file are pinned by
// SHA-256, so a changed or tampered download fails the build. The archive is cached in
// node_modules/.cache, so this needs the network only once; the app itself never does.
//
// Runs automatically before `npm start` and `npm run build`; `--force` fetches again.

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const VERSION = '2.0.4';
const ARCHIVE_URL = `https://pub.dev/api/archives/sherpa_onnx_web-${VERSION}.tar.gz`;
const ARCHIVE_SHA256 = '428dfe500214efcdbac22cb449f1e77f52bd0907bedecba91fc2cb1a7a4196c5';

/** Path inside the archive → [served file name, SHA-256]. */
const FILES = {
  'assets/sherpa-onnx-wasm-web.wasm': [
    'sherpa-onnx-wasm-web.wasm',
    'a9302b3877e56cc212a4adc458efe0fc7bb0848fe53105c574c794146e4191f3',
  ],
  'assets/sherpa-onnx-wasm-web.js': [
    'sherpa-onnx-wasm-web.js',
    '92541e60fe081ab683134fb6b96f40d350fa09604418974ba009e8cc5bdf2b30',
  ],
  'assets/sherpa-onnx-asr.js': [
    'sherpa-onnx-asr.js',
    '191ee3602b62191c8d19a9cfa66d5f3a10f454365fafada3b56ed728d70b1302',
  ],
  LICENSE: ['LICENSE', 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30'],
};

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'sherpa-onnx');
const stamp = join(outDir, 'VERSION');
const cacheFile = join(root, 'node_modules', '.cache', 'sherpa-onnx', `web-${VERSION}.tar.gz`);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** True only when every file is there and still matches its pinned hash. */
async function upToDate() {
  if (!existsSync(stamp) || (await readFile(stamp, 'utf8')).trim() !== VERSION) return false;
  for (const [name, expected] of Object.values(FILES)) {
    const path = join(outDir, name);
    if (!existsSync(path) || sha256(await readFile(path)) !== expected) {
      console.log(`sherpa-onnx: ${name} is missing or changed, restoring it`);
      return false;
    }
  }
  return true;
}

async function archive() {
  if (existsSync(cacheFile)) {
    const cached = await readFile(cacheFile);
    if (sha256(cached) === ARCHIVE_SHA256) return cached;
  }
  console.log(`sherpa-onnx: downloading ${ARCHIVE_URL}`);
  const response = await fetch(ARCHIVE_URL);
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status} for ${ARCHIVE_URL}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (sha256(bytes) !== ARCHIVE_SHA256) {
    throw new Error(
      `Checksum mismatch for ${ARCHIVE_URL}: the download is not the pinned archive.`,
    );
  }
  await mkdir(dirname(cacheFile), { recursive: true });
  await writeFile(cacheFile, bytes);
  return bytes;
}

/** Minimal reader for the ustar archives pub.dev serves: regular files only. */
function* tarEntries(tar) {
  let offset = 0;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) return;
    const field = (start, length) =>
      header.toString('utf8', start, start + length).replace(/\0.*$/s, '');
    const prefix = field(345, 155);
    const name = (prefix ? `${prefix}/` : '') + field(0, 100);
    const size = parseInt(field(124, 12).trim() || '0', 8);
    const type = field(156, 1);
    const body = offset + 512;
    if (type === '0' || type === '')
      yield { name: name.replace(/^\.\//, ''), data: tar.subarray(body, body + size) };
    offset = body + Math.ceil(size / 512) * 512;
  }
}

async function main() {
  if (!process.argv.includes('--force') && (await upToDate())) return;
  const tar = gunzipSync(await archive());
  const found = new Map();
  for (const entry of tarEntries(tar)) if (entry.name in FILES) found.set(entry.name, entry.data);

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  for (const [path, [name, expected]] of Object.entries(FILES)) {
    const data = found.get(path);
    if (!data) throw new Error(`${path} is missing from the sherpa-onnx archive.`);
    if (sha256(data) !== expected) throw new Error(`Checksum mismatch for ${path}.`);
    await writeFile(join(outDir, name), data);
  }
  await writeFile(stamp, `${VERSION}\n`);
  console.log(`sherpa-onnx: web build ${VERSION} is in public/sherpa-onnx/`);
}

main().catch((e) => {
  console.error(`sherpa-onnx: ${e.message}`);
  process.exit(1);
});
