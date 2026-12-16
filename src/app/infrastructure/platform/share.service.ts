import { Injectable } from '@angular/core';
import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';

/** Clipboard and system share sheet; both work offline. */
@Injectable({ providedIn: 'root' })
export class ShareService {
  async copy(text: string): Promise<void> {
    await Clipboard.write({ string: text });
  }

  /** Opens the share sheet; falls back to the clipboard where sharing is unavailable. Returns true if shared. */
  async share(text: string): Promise<boolean> {
    const { value } = await Share.canShare();
    if (!value) {
      await this.copy(text);
      return false;
    }
    try {
      await Share.share({ text });
    } catch {
      // The user closed the share sheet – not an error.
    }
    return true;
  }
}
