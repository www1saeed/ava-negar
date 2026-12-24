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
    vi.advanceTimersByTime(5500);
    monitor.report(0.001);
    expect(monitor.silent()).toBe(false);
    vi.advanceTimersByTime(750);
    expect(monitor.silent()).toBe(true);
    monitor.report(0.05);
    expect(monitor.silent()).toBe(false);
  });

  it('claims no silence without a level to judge by', () => {
    vi.advanceTimersByTime(60_000);
    expect(monitor.silent()).toBe(false);
  });

  it('ignores a level that comes after the end', () => {
    monitor.stop();
    monitor.report(0.5);
    expect(monitor.level()).toBe(0);
  });
});
