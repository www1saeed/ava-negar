import { RecordingMonitor } from './recording-monitor';

describe('RecordingMonitor', () => {
  let monitor: RecordingMonitor;
  beforeEach(() => {
    vi.useFakeTimers();
    monitor = new RecordingMonitor();
    monitor.start();
  });
  afterEach(() => {
    monitor.stop();
    vi.useRealTimers();
  });

  /** A quiet room, as the microphone reports it. */
  function quiet(ms: number) {
    for (let t = 0; t < ms; t += 50) {
      monitor.report(0.001);
      vi.advanceTimersByTime(50);
    }
  }

  it('counts the seconds and starts over with the next recording', () => {
    vi.advanceTimersByTime(65_000);
    expect(monitor.seconds()).toBe(65);
    monitor.start();
    expect(monitor.seconds()).toBe(0);
  });

  it('shows the level on a decibel scale', () => {
    const levels = [0, 0.001, 0.0316, 1, 2].map((rms) => {
      monitor.report(rms);
      return monitor.level();
    });
    expect(levels).toEqual([0, 0, 50, 100, 100]);
  });

  it('says when nothing has been heard for six seconds, until a voice comes', () => {
    monitor.report(0.05);
    quiet(5500);
    expect(monitor.silent()).toBe(false);
    quiet(750);
    expect(monitor.silent()).toBe(true);
    monitor.report(0.05);
    expect(monitor.silent()).toBe(false);
  });

  it('claims no silence without a level to judge by', () => {
    vi.advanceTimersByTime(60_000);
    expect(monitor.silent()).toBe(false);
  });

  it('claims no silence when the level stops coming, and starts over when it is back', () => {
    monitor.report(0.05);
    vi.advanceTimersByTime(20_000);
    expect(monitor.silent()).toBe(false);
    expect(monitor.level()).toBe(0);
    quiet(5000);
    expect(monitor.silent()).toBe(false);
    quiet(1500);
    expect(monitor.silent()).toBe(true);
  });

  it('ignores a level that comes after the end', () => {
    monitor.stop();
    monitor.report(0.5);
    expect(monitor.level()).toBe(0);
  });
});
