import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import type { Directory, FilesystemPlugin } from '@capacitor/filesystem';
import { Share, type SharePlugin } from '@capacitor/share';

/** The folder in the app's cache for files on their way to another app. */
const FOLDER = 'export';
/** `Directory.Cache`, without loading the plugin for it in the browser. */
const CACHE = 'CACHE' as Directory.Cache;

/** Hands a file to the user: a download in the browser, the share sheet in the app. Offline. */
@Injectable({ providedIn: 'root' })
export class FileSaver {
  /** The Android plugins, replaceable in tests (they are proxies that cannot be spied on). */
  files: () => Promise<Pick<FilesystemPlugin, 'rmdir' | 'writeFile'>> = async () => {
    const { Filesystem } = await import('@capacitor/filesystem');
    // Not the plugin itself: a promise would take the proxy for another promise and call `then`.
    return {
      rmdir: (options) => Filesystem.rmdir(options),
      writeFile: (options) => Filesystem.writeFile(options),
    };
  };
  shareSheet: Pick<SharePlugin, 'share'> = Share;

  /** Resolves also when the user closes the share sheet; rejects if the file cannot be written. */
  async save(name: string, data: Uint8Array<ArrayBuffer>, type: string): Promise<void> {
    if (Capacitor.isNativePlatform()) await this.shareFile(name, data);
    else download(name, new Blob([data], { type }));
  }

  /**
   * Deletes the last shared file, at the start of the app and before the next one: the other app
   * may still read it when the share sheet has closed, so it cannot go any earlier.
   */
  async cleanUp(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    const files = await this.files();
    await files.rmdir({ path: FOLDER, directory: CACHE, recursive: true }).catch(
      () => undefined, // There was none.
    );
  }

  private async shareFile(name: string, data: Uint8Array): Promise<void> {
    await this.cleanUp();
    const files = await this.files();
    const { uri } = await files.writeFile({
      path: `${FOLDER}/${name}`,
      directory: CACHE,
      data: toBase64(data),
      recursive: true,
    });
    try {
      await this.shareSheet.share({ files: [uri] });
    } catch (e) {
      // The user closed the share sheet – not an error.
      if (!/cancell?ed/i.test(e instanceof Error ? e.message : '')) throw e;
    }
  }
}

function download(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Late: iOS asks before it downloads.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** In pieces: the arguments of one call are limited. */
export function toBase64(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) {
    binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
