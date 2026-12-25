import { TestBed } from '@angular/core/testing';
import { provideAvaNegar } from '../../core/di/providers';
import { UPDATE_CHECKER } from '../../core/di/tokens';
import { I18N_PREFS } from '../../core/i18n/i18n';
import { APP_PREFS } from '../../core/settings/app-settings';
import type { DraftStorage } from '../../infrastructure/platform/draft-storage';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { KEYBOARD_PREFS } from '../keyboard/keyboard-settings';
import { CARRY_OVER } from '../update/update.store';
import { DRAFT_STORAGE, parseDraft } from './draft-keeper';
import { TranscriberPage } from './transcriber.page';
import { TranscriberStore } from './transcriber.store';

function fakeStorage(initial: string | null = null) {
  const storage = {
    value: initial,
    load: vi.fn(async () => storage.value),
    save: vi.fn(async (value: string) => void (storage.value = value)),
    remove: vi.fn(async () => void (storage.value = null)),
  };
  return storage;
}

async function open(storage: DraftStorage) {
  TestBed.configureTestingModule({
    imports: [TranscriberPage],
    providers: [
      provideAvaNegar({ asr: 'mock' }),
      { provide: UPDATE_CHECKER, useValue: { check: async () => null } },
      { provide: APP_PREFS, useValue: memoryStore({}) },
      { provide: I18N_PREFS, useValue: memoryStore({ 'app.language': 'en' }) },
      { provide: KEYBOARD_PREFS, useValue: memoryStore({}) },
      { provide: DRAFT_STORAGE, useValue: storage },
    ],
  });
  const fixture = TestBed.createComponent(TranscriberPage);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    store: fixture.componentRef.injector.get(TranscriberStore),
    editor: root.querySelector('textarea')!,
  };
}

const hide = () => window.dispatchEvent(new Event('pagehide'));
const draft = (text: string, raw = '', gaps: number[] = []) => JSON.stringify({ text, raw, gaps });

describe('DraftKeeper', () => {
  it('brings text, raw text and open gaps back at start, and writes nothing for it', async () => {
    const storage = fakeStorage(draft('سال … بود', 'سال <unk> بود', [4]));
    const { store, editor, fixture } = await open(storage);
    expect(editor.value).toBe('سال … بود');
    expect(store.rawText()).toBe('سال <unk> بود');
    expect(store.openGaps()).toEqual([4]);
    hide();
    await fixture.whenStable();
    expect(storage.save).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('keeps the words of a number in digits, and writes nothing for it', async () => {
    const stored = JSON.stringify({
      text: 'سال ۱۹۴۰ بود',
      raw: 'سال هزار و نهصد و چهل بود',
      gaps: [],
      numbers: [[4, 8, 'هزار و نهصد و چهل']],
    });
    const storage = fakeStorage(stored);
    const { store, fixture } = await open(storage);
    expect(store.numbers()).toEqual([[4, 8, 'هزار و نهصد و چهل']]);
    hide();
    await fixture.whenStable();
    expect(storage.save).not.toHaveBeenCalled();
    // A damaged entry is left out.
    expect(parseDraft('{"text":"x","numbers":[[1,2],3,null]}')?.numbers).toEqual([]);
  });

  it('saves typed text after a moment', async () => {
    const storage = fakeStorage();
    const { editor, fixture } = await open(storage);
    editor.value = 'سلام';
    editor.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(storage.save).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(parseDraft(storage.value)?.text).toBe('سلام'), 2000);
    expect(storage.save).toHaveBeenCalledTimes(1);
  });

  it('saves at once when the page goes away', async () => {
    const storage = fakeStorage();
    const { store } = await open(storage);
    store.editText('سلام');
    hide();
    expect(storage.save).toHaveBeenCalledTimes(1);
  });

  it('saves when the app goes to the background, not when it comes back', async () => {
    const storage = fakeStorage();
    const { store } = await open(storage);
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    store.editText('سلام');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(storage.save).not.toHaveBeenCalled();
    state.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(storage.save).toHaveBeenCalledTimes(1);
    state.mockRestore();
  });

  it('Clear also removes what a failed save may have left', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const storage = fakeStorage();
    storage.save.mockRejectedValueOnce(new Error('full'));
    const { store, fixture } = await open(storage);
    store.editText('سلام');
    hide();
    await new Promise((r) => setTimeout(r));
    store.clear();
    await fixture.whenStable();
    expect(storage.remove).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('Clear removes the draft at once, and its undo stores it again', async () => {
    const storage = fakeStorage(draft('سلام', 'سلام'));
    const { root, fixture, store } = await open(storage);
    root.querySelector<HTMLButtonElement>('button[aria-label="Clear"]')!.click();
    await fixture.whenStable();
    expect(storage.value).toBeNull();
    const undo = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Undo'),
    )!;
    undo.click();
    await fixture.whenStable();
    expect(store.text()).toBe('سلام');
    hide();
    expect(parseDraft(storage.value)).toEqual({ text: 'سلام', raw: 'سلام', gaps: [] });
  });

  it('does not touch the stored draft before it was read, nor text typed meanwhile', async () => {
    let answer!: (value: string | null) => void;
    const storage = fakeStorage();
    storage.load.mockImplementation(() => new Promise((r) => (answer = r)));
    const { store, fixture, editor } = await open(storage);
    // Nothing can be typed that would take the place of the draft.
    expect(editor.readOnly).toBe(true);
    hide();
    store.editText('تازه');
    hide();
    expect(storage.save).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
    answer(draft('قدیمی'));
    await fixture.whenStable();
    expect(store.text()).toBe('تازه');
    expect(editor.readOnly).toBe(false);
  });

  it('prefers the text carried over an update', async () => {
    sessionStorage.setItem(CARRY_OVER, draft('همراه'));
    const { store } = await open(fakeStorage(draft('قدیمی')));
    expect(store.text()).toBe('همراه');
  });

  it('starts empty with a damaged draft or blocked storage, and tries a failed save again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const storage = fakeStorage('{"text":');
    storage.save.mockRejectedValueOnce(new Error('full'));
    const { store, fixture } = await open(storage);
    expect(store.text()).toBe('');
    store.editText('سلام');
    hide();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    hide();
    expect(storage.save).toHaveBeenCalledTimes(2);
    vi.restoreAllMocks();
  });
});
