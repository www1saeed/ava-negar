import { WebPlugin } from '@capacitor/core';
import type {
  ImportModelResult,
  MicrophonePermissionStatus,
  ModelInfo,
  OfflineAsrPlugin,
  PickAudioFileResult,
  RecordingResult,
  TranscribeResult,
} from './definitions';

/**
 * Browser fallback. On-device ASR in the browser (sherpa-onnx as WASM)
 * is planned for the web app (issue #13); until then every call reports "unimplemented"
 * and the app uses the mock engine.
 */
export class OfflineAsrWeb extends WebPlugin implements OfflineAsrPlugin {
  async checkPermissions(): Promise<MicrophonePermissionStatus> {
    return { microphone: 'prompt' };
  }

  async requestPermissions(): Promise<MicrophonePermissionStatus> {
    throw this.unimplemented('requestPermissions is not available on web yet.');
  }

  async getModelInfo(): Promise<ModelInfo> {
    return { available: false, path: '', sizeBytes: 0 };
  }

  async loadModel(): Promise<void> {
    throw this.unimplemented('loadModel is not available on web yet.');
  }

  async downloadModel(): Promise<ModelInfo> {
    throw this.unimplemented('downloadModel is not available on web yet.');
  }

  async importModel(): Promise<ImportModelResult> {
    throw this.unimplemented('importModel is not available on web yet.');
  }

  async cancelDownload(): Promise<void> {
    // Nothing downloads here.
  }

  async deleteModel(): Promise<void> {
    throw this.unimplemented('deleteModel is not available on web yet.');
  }

  async startRecording(): Promise<void> {
    throw this.unimplemented('startRecording is not available on web yet.');
  }

  async stopRecording(): Promise<RecordingResult> {
    throw this.unimplemented('stopRecording is not available on web yet.');
  }

  async cancelTranscription(): Promise<void> {
    throw this.unimplemented('cancelTranscription is not available on web yet.');
  }

  /** What the service worker of the installed web app kept (public/share-worker.js), oldest first. */
  async takeSharedAudio(): Promise<PickAudioFileResult> {
    const page = new URL(location.href);
    const shared = page.searchParams.get('shared');
    if (shared !== null) {
      // Not again when the page is loaded again.
      page.searchParams.delete('shared');
      history.replaceState(history.state, '', page);
      if (shared === 'failed') throw new Error('The shared audio could not be kept');
    }
    if (typeof caches === 'undefined' || !(await caches.has('shared-audio'))) {
      return { cancelled: true };
    }
    const cache = await caches.open('shared-audio');
    const [request] = await cache.keys();
    const response = request && (await cache.match(request));
    if (!response) {
      await caches.delete('shared-audio');
      return { cancelled: true };
    }
    // Read first: a file that cannot be read is gone, too, or it would block those behind it.
    const file = await response.blob().finally(() => cache.delete(request));
    return {
      cancelled: false,
      uri: URL.createObjectURL(file),
      name: decodeURIComponent(response.headers.get('X-File-Name') ?? '') || 'audio',
      mimeType: file.type || undefined,
      sizeBytes: file.size,
    };
  }

  async getRecordings(): Promise<{ recordings: RecordingResult[] }> {
    return { recordings: [] };
  }

  async keepRecording(): Promise<{ filePath: string }> {
    throw this.unimplemented('keepRecording is not available on web yet.');
  }

  async deleteRecording(): Promise<void> {
    throw this.unimplemented('deleteRecording is not available on web yet.');
  }

  async discardRecording(): Promise<void> {
    throw this.unimplemented('discardRecording is not available on web yet.');
  }

  async transcribe(): Promise<TranscribeResult> {
    throw this.unimplemented('transcribe is not available on web yet.');
  }

  private lastObjectUrl: string | null = null;

  /** Browser file picker; the result is a `blob:` URL that only the mock engine can use for now. */
  async pickAudioFile(): Promise<PickAudioFileResult> {
    const file = await new Promise<File | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'audio/*';
      input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
      input.addEventListener('cancel', () => resolve(null), { once: true });
      input.click();
    });
    if (!file) return { cancelled: true };
    if (this.lastObjectUrl) URL.revokeObjectURL(this.lastObjectUrl);
    this.lastObjectUrl = URL.createObjectURL(file);
    return {
      cancelled: false,
      uri: this.lastObjectUrl,
      name: file.name,
      mimeType: file.type || undefined,
      sizeBytes: file.size,
    };
  }
}
