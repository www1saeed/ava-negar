import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

/** The folder in the app's cache for files on their way to another app. */
const FOLDER = 'export';

/** Hands a file to the user: a download in the browser, the share sheet in the app. Offline. */
@Injectable({ providedIn: 'root' })
export class FileSaver {
  /** Resolves also when the user closes the share sheet; rejects if the file cannot be written. */
  async save(name: string, data: Uint8Array<ArrayBuffer>, type: string): Promise<void> {
    if (Capacitor.isNativePlatform()) await this.shareFile(name, data);
    else download(name, new Blob([data], { type }));
  }

  private async shareFile(name: string, data: Uint8Array): Promise<void> {
    const { Directory, Filesystem } = await import('@capacitor/filesystem');
    // The one before: the other app may have needed it until now, so it cannot go any earlier.
    await Filesystem.rmdir({ path: FOLDER, directory: Directory.Cache, recursive: true }).catch(
      () => undefined, // There was none.
    );
    const { uri } = await Filesystem.writeFile({
      path: `${FOLDER}/${name}`,
      directory: Directory.Cache,
      data: toBase64(data),
      recursive: true,
    });
    try {
      await Share.share({ files: [uri] });
    } catch {
      // The user closed the share sheet – not an error.
    }
  }
}

function download(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** In pieces: the arguments of one call are limited. */
export function toBase64(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) {
    binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
