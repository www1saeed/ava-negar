/**
 * The few WebExtension APIs the add-on uses, typed by hand (no @types/chrome dependency).
 * Firefox offers them as `browser.*` (and `chrome.*`), Chrome as `chrome.*`; both return promises
 * in Manifest V3.
 */
export interface MessageSender {
  readonly tab?: { readonly id?: number };
  readonly frameId?: number;
  readonly url?: string;
}

export interface Tab {
  readonly id?: number;
  readonly windowId?: number;
}

export interface ExtensionApi {
  runtime: {
    sendMessage(message: unknown): Promise<unknown>;
    onMessage: {
      addListener(
        listener: (
          message: unknown,
          sender: MessageSender,
          reply: (response?: unknown) => void,
        ) => boolean | void | Promise<unknown>,
      ): void;
    };
    getURL(path: string): string;
    openOptionsPage(): Promise<void>;
  };
  tabs: {
    query(info: {
      active: boolean;
      currentWindow?: boolean;
      lastFocusedWindow?: boolean;
    }): Promise<Tab[]>;
    sendMessage(tabId: number, message: unknown, options?: { frameId?: number }): Promise<unknown>;
    create(info: { url: string }): Promise<Tab>;
  };
  windows?: {
    create(info: {
      url: string;
      type: 'popup';
      width: number;
      height: number;
      focused?: boolean;
    }): Promise<{ id?: number }>;
    remove(windowId: number): Promise<void>;
    onRemoved: { addListener(listener: (windowId: number) => void): void };
  };
  commands?: { onCommand: { addListener(listener: (command: string) => void): void } };
  storage: {
    local: {
      get(keys: string | string[]): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
    onChanged: {
      addListener(
        listener: (changes: Record<string, { newValue?: unknown }>, area: string) => void,
      ): void;
    };
  };
  /** Chrome only: a hidden page with DOM (microphone, workers) for the service worker. */
  offscreen?: {
    createDocument(info: { url: string; reasons: string[]; justification: string }): Promise<void>;
    hasDocument?(): Promise<boolean>;
  };
}

declare const browser: ExtensionApi | undefined;
declare const chrome: ExtensionApi | undefined;

export function extensionApi(): ExtensionApi {
  const api =
    typeof browser !== 'undefined' ? browser : typeof chrome !== 'undefined' ? chrome : undefined;
  if (!api) throw new Error('Not running as a browser extension.');
  return api;
}
