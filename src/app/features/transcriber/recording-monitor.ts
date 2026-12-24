import { signal } from '@angular/core';

/** Below this loudness (-50 dB of full scale) there is no voice, only a quiet room or no signal. */
const SILENCE_DB = -50;
/** The meter starts here; everything softer shows as empty. */
const METER_FLOOR_DB = -60;
/** Longer than a pause for thought. */
const SILENCE_MS = 6000;
/** Without a level for so long, nothing is known about the voice. */
const STALE_MS = 1000;

const decibels = (rms: number) => (rms > 0 ? 20 * Math.log10(rms) : -Infinity);

/** What the screen shows about the running recording: its time, its level, and long silence. */
export class RecordingMonitor {
  readonly seconds = signal(0);
  /** 0 (silent) to 100 (full scale). */
  readonly level = signal(0);
  /** The microphone delivers a level, but nobody has been heard for a while. */
  readonly silent = signal(false);

  private startedAt = 0;
  private lastVoice = 0;
  /** When the last level came; null: none yet. */
  private lastLevel: number | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;

  start(): void {
    this.stop();
    this.startedAt = this.lastVoice = performance.now();
    this.timer = setInterval(() => this.tick(), 250);
  }

  /** Loudness of the last moment as root mean square, 0 to 1. */
  report(rms: number): void {
    if (this.timer === undefined) return;
    const now = performance.now();
    // The first level, or the first after a gap (e.g. in the background): silence counts from here.
    if (this.lastLevel === null || now - this.lastLevel > STALE_MS) this.lastVoice = now;
    this.lastLevel = now;
    const db = decibels(rms);
    this.level.set(Math.round(Math.min(1, Math.max(0, 1 - db / METER_FLOOR_DB)) * 100));
    if (db > SILENCE_DB) {
      this.lastVoice = now;
      this.silent.set(false);
    }
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this.lastLevel = null;
    this.seconds.set(0);
    this.level.set(0);
    this.silent.set(false);
  }

  private tick(): void {
    const now = performance.now();
    this.seconds.set(Math.floor((now - this.startedAt) / 1000));
    const measured = this.lastLevel !== null && now - this.lastLevel <= STALE_MS;
    if (!measured) this.level.set(0);
    this.silent.set(measured && now - this.lastVoice >= SILENCE_MS);
  }
}
