import { TestBed } from '@angular/core/testing';
import { I18n } from '../../core/i18n/i18n';
import { FileSaver } from '../../infrastructure/platform/file-saver';
import { ExportDialog, fileName } from './export.dialog';

function setup(save: FileSaver['save']) {
  TestBed.configureTestingModule({ providers: [{ provide: FileSaver, useValue: { save } }] });
  const fixture = TestBed.createComponent(ExportDialog);
  fixture.componentRef.setInput('text', 'سلام\nدنیا');
  const closed = vi.fn();
  fixture.componentInstance.closed.subscribe(closed);
  fixture.detectChanges();
  const t = TestBed.inject(I18n).t().export;
  const element = fixture.nativeElement as HTMLElement;
  const press = (label: string) =>
    [...element.querySelectorAll('button')].find((b) => b.textContent.trim() === label)!.click();
  return { fixture, element, press, closed, t };
}

describe('ExportDialog', () => {
  it('saves the text as it is and closes', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { press, closed, t } = setup(save);
    press(t.txt);
    await vi.waitFor(() => expect(closed).toHaveBeenCalled());
    const [name, data, type] = save.mock.calls[0];
    expect(name).toMatch(/^ava-negar-[\d-]+\.txt$/);
    expect(new TextDecoder().decode(data)).toBe('سلام\nدنیا');
    expect(type).toContain('text/plain');
  });

  it('hands over the text itself and closes', () => {
    const { fixture, press, closed, t } = setup(vi.fn());
    const shared = vi.fn();
    fixture.componentInstance.shareText.subscribe(shared);
    press(t.text);
    expect(shared).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('saves a Word document', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { press, closed, t } = setup(save);
    press(t.docx);
    await vi.waitFor(() => expect(closed).toHaveBeenCalled());
    const [name, data] = save.mock.calls[0];
    expect(name).toMatch(/\.docx$/);
    expect(new TextDecoder().decode(data.subarray(0, 2))).toBe('PK');
  });

  it('saves subtitles only where the times are known', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { press, closed, t, fixture, element } = setup(save);
    expect(element.textContent).toContain(t.srtMissing);
    press(t.srt);
    expect(save).not.toHaveBeenCalled();
    fixture.componentRef.setInput('words', [
      { text: 'سلام', time: { start: 1000, end: 1200 }, newLine: true },
    ]);
    fixture.detectChanges();
    expect(element.textContent).toContain(t.srtHint);
    press(t.srt);
    await vi.waitFor(() => expect(closed).toHaveBeenCalled());
    const [name, data] = save.mock.calls[0];
    expect(name).toMatch(/\.srt$/);
    expect([...data.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(data)).toContain('00:00:00,800 --> 00:00:02,000');
  });

  it('stays open and says so when the file cannot be written', async () => {
    const { press, closed, t, element, fixture } = setup(vi.fn().mockRejectedValue(new Error('x')));
    press(t.txt);
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(element.querySelector('[role=alert]')!.textContent).toBe(t.failed);
    });
    expect(closed).not.toHaveBeenCalled();
  });

  it('names files by the local time', () => {
    expect(fileName(new Date(2026, 0, 31, 9, 5))).toBe('ava-negar-2026-01-31-0905');
  });
});
