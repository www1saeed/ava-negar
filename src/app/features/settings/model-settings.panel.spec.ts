import { TestBed } from '@angular/core/testing';
import { SPEECH_MODEL_MANAGER } from '../../core/di/tokens';
import { I18N_PREFS } from '../../core/i18n/i18n';
import { MockSpeechModelManager } from '../../infrastructure/asr/mock-speech-model-manager';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { LEARNED_PREFS, LearnedCorrections } from '../learning/learned-corrections';
import { ModelSettingsPanel } from './model-settings.panel';
import { ModelSettingsStore } from './model-settings.store';

async function render() {
  const manager = new MockSpeechModelManager({ delayMs: 0 });
  TestBed.configureTestingModule({
    providers: [
      ModelSettingsStore,
      { provide: SPEECH_MODEL_MANAGER, useValue: manager },
      { provide: LEARNED_PREFS, useValue: memoryStore() },
      { provide: I18N_PREFS, useValue: memoryStore({ 'app.language': 'en' }) },
    ],
  });
  const fixture = TestBed.createComponent(ModelSettingsPanel);
  fixture.detectChanges();
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const box = () => el.querySelector<HTMLInputElement>('input[type=checkbox]')!;
  return { fixture, manager, el, box, learned: TestBed.inject(LearnedCorrections) };
}

describe('ModelSettingsPanel hotwords', () => {
  it('shows the stored state again when the learned-words switch cannot be saved', async () => {
    const { fixture, manager, box } = await render();
    vi.spyOn(manager, 'setUseLearnedHotwords').mockRejectedValue(new Error('storage full'));
    box().click(); // the browser flips the box before `change`
    await fixture.whenStable();
    fixture.detectChanges();
    expect(box().checked).toBe(false);
    expect(manager.useLearnedHotwords()).toBe(false);
  });

  it('keeps the box checked when the switch is saved', async () => {
    const { fixture, manager, box } = await render();
    box().click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(box().checked).toBe(true);
    expect(manager.useLearnedHotwords()).toBe(true);
  });

  it('does not promise normal speed for an empty list while learned words apply', async () => {
    const { fixture, el, box, learned } = await render();
    await learned.ready;
    learned.learn('قربت', 'غربت');
    box().click();
    await fixture.whenStable();
    const save = [...el.querySelectorAll('button')].find((b) => /Save terms/.test(b.textContent!))!;
    save.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const status = el.querySelector('#hotwords-title')!.closest('section')!.textContent!;
    expect(status).toContain('Words from learned corrections are still favoured');
    expect(status).not.toContain('normal speed');
  });
});
