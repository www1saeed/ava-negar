import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { provideAvaNegar } from './core/di/providers';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideAvaNegar({ asr: 'mock' })],
    }).compileComponents();
  });

  it('renders the Persian transcriber screen', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('آوا نگار');
    const textarea = el.querySelector('textarea');
    expect(textarea?.getAttribute('dir')).toBe('rtl');
    expect(textarea?.getAttribute('lang')).toBe('fa');
    expect(el.textContent).toContain('دانلود مدل');
  });
});
