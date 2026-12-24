import { Capacitor } from '@capacitor/core';

/** Keeps one text, the editor's draft, on the device. */
export interface DraftStorage {
  load(): Promise<string | null>;
  save(value: string): Promise<void>;
  /** Afterwards nothing of any earlier draft is left. */
  remove(): Promise<void>;
}

const KEY = 'ava.draft';

/**
 * The browser's localStorage, shared by all tabs, with a copy per tab in sessionStorage: a reload
 * brings back what this tab showed, whatever another tab did. Both write at once, so a save still
 * works while the page closes.
 */
export const browserDraftStorage: DraftStorage = {
  load: async () => {
    const value = sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
    try {
      if (value !== null) sessionStorage.setItem(KEY, value);
    } catch {
      // No room for the copy: the draft itself still comes back.
    }
    return value;
  },
  save: async (value) => {
    localStorage.setItem(KEY, value);
    sessionStorage.setItem(KEY, value);
  },
  remove: async () => {
    sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);
  },
};

/** The file operations the draft needs, in the app's private files; replaced in tests. */
export interface DraftFiles {
  /** Rejects when the file does not exist. */
  read(name: string): Promise<string>;
  write(name: string, data: string): Promise<void>;
  /** Does nothing when the file does not exist. */
  delete(name: string): Promise<void>;
}

/**
 * Android: files in `drafts/`, a folder that res/xml/backup_rules.xml and
 * data_extraction_rules.xml keep out of system backups (Capacitor Preferences are backed up).
 */
const capacitorFiles: DraftFiles = {
  read: async (name) => {
    const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
    const { data } = await Filesystem.readFile({
      path: `drafts/${name}`,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
    return data as string;
  },
  write: async (name, data) => {
    const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
    await Filesystem.writeFile({
      path: `drafts/${name}`,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
      recursive: true,
      data,
    });
  },
  delete: async (name) => {
    const { Directory, Filesystem } = await import('@capacitor/filesystem');
    const { files } = await Filesystem.readdir({ path: 'drafts', directory: Directory.Data }).catch(
      () => ({ files: [] }),
    );
    if (!files.some((f) => f.name === name)) return;
    await Filesystem.deleteFile({ path: `drafts/${name}`, directory: Directory.Data });
  },
};

const SLOTS = ['0.json', '1.json'] as const;

/**
 * Writes in turn to two files, so a process that ends in the middle of a write leaves the draft
 * before it readable. The operations run one after another.
 */
export class FileDraftStorage implements DraftStorage {
  private queue: Promise<unknown> = Promise.resolve();
  /** Number of the newest draft; the slot is its remainder. Null until the files were read. */
  private newest: number | null = null;

  constructor(private readonly files: DraftFiles = capacitorFiles) {}

  load(): Promise<string | null> {
    return this.run(async () => (await this.readNewest())?.value ?? null);
  }

  save(value: string): Promise<void> {
    return this.run(async () => {
      if (this.newest === null) await this.readNewest();
      const n = this.newest! + 1;
      await this.files.write(SLOTS[n % 2], JSON.stringify({ n, value }));
      this.newest = n;
    });
  }

  remove(): Promise<void> {
    return this.run(async () => {
      const results = await Promise.allSettled(SLOTS.map((name) => this.files.delete(name)));
      const failed = results.find((r) => r.status === 'rejected');
      if (failed) throw failed.reason;
    });
  }

  private async readNewest(): Promise<{ n: number; value: string } | null> {
    const drafts = await Promise.all(
      SLOTS.map(async (name) => {
        try {
          const { n, value } = JSON.parse(await this.files.read(name)) as Record<string, unknown>;
          return Number.isInteger(n) && typeof value === 'string'
            ? { n: n as number, value }
            : null;
        } catch {
          return null; // Missing, or cut off while it was written.
        }
      }),
    );
    const newest = drafts.reduce((a, b) => (!a || (b && b.n > a.n) ? b : a));
    this.newest = newest?.n ?? 0;
    return newest;
  }

  private run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => undefined);
    return result;
  }
}

export const deviceDraftStorage = (): DraftStorage =>
  Capacitor.isNativePlatform() ? new FileDraftStorage() : browserDraftStorage;
