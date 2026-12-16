import { WebPlugin } from '@capacitor/core';
import type {
  MicrophonePermissionStatus,
  ModelInfo,
  OfflineAsrPlugin,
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

  async importModel(): Promise<ModelInfo> {
    throw this.unimplemented('importModel is not available on web yet.');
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

  async transcribe(): Promise<TranscribeResult> {
    throw this.unimplemented('transcribe is not available on web yet.');
  }
}
