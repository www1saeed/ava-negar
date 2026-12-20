import type { SuggestRequest, WordSuggester, WordSuggestion } from '../../core/domain';
import { NegarWordSuggesterAdapter } from '../../infrastructure/negar/negar-word-suggester.adapter';
import {
  BENCH_WORDS,
  type BenchEngine,
  benchMarkdown,
  benchTranscript,
  runSuggestBenchmark,
} from './suggest-benchmark';

/** A suggester that takes a set time per call on a fake clock: 100 ms the first time, then 10. */
function fakeEngines() {
  let clock = 0;
  const made: { engine: BenchEngine; suggester: WordSuggester }[] = [];
  const disposed: WordSuggester[] = [];
  const create = (engine: BenchEngine): WordSuggester => {
    let calls = 0;
    const suggester: WordSuggester = {
      suggest: async (text: string, request?: SuggestRequest) => {
        clock += calls++ === 0 ? 100 : 10;
        const unknown: WordSuggestion = {
          start: 0,
          end: 3,
          text: 'زنب',
          best: 'زنب',
          candidates: [],
          confidence: 0.5,
          reasons: ['unknown'],
          uncertain: request?.marking === 'unknown',
          known: false,
        };
        return text ? [unknown] : [];
      },
      candidates: async () => {
        clock += 2;
        return ['زنبیل'];
      },
    };
    made.push({ engine, suggester });
    return suggester;
  };
  return {
    engines: { create, dispose: (s: WordSuggester) => disposed.push(s) },
    now: () => clock,
    made,
    disposed,
  };
}

describe('suggestion benchmark', () => {
  it('builds a transcript of about 5 minutes of speech', () => {
    const words = benchTranscript().split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(BENCH_WORDS);
    expect(words).toBeLessThan(BENCH_WORDS + 20);
  });

  it('times the first and later checks per engine and level, and the spellings', async () => {
    const fake = fakeEngines();
    const steps: number[] = [];
    const result = await runSuggestBenchmark(fake.engines, {
      runs: 3,
      now: fake.now,
      onStep: (at, of) => {
        steps.push(at);
        expect(of).toBe(17);
      },
    });
    expect(steps).toEqual(Array.from({ length: 17 }, (_, i) => i + 1));
    expect(fake.made.map((m) => m.engine)).toEqual(['worker', 'main']);
    expect(result.rows.map((r) => [r.engine, r.level, r.first, r.median, r.max, r.marked])).toEqual(
      [
        ['worker', 'few', 100, 10, 10, 0],
        ['worker', 'unknown', undefined, 10, 10, 1],
        ['main', 'few', 100, 10, 10, 0],
        ['main', 'unknown', undefined, 10, 10, 1],
      ],
    );
    // Spellings through the worker, for the unknown words found.
    expect(result.candidates).toEqual({ engine: 'worker', words: 1, ms: 2 });
    expect(result.unavailable).toEqual([]);
    expect(fake.disposed).toEqual(fake.made.map((m) => m.suggester));
  });

  it('writes the result as a table for an issue', async () => {
    const fake = fakeEngines();
    const result = await runSuggestBenchmark(fake.engines, { runs: 1, now: fake.now });
    const md = benchMarkdown(result, { App: 'AVA Negar 1.0 (web app)' });
    expect(md).toContain('- App: AVA Negar 1.0 (web app)');
    expect(md).toContain('| Web worker | Only words in doubt | 100 ms | 10 ms / 10 ms | 0 |');
    expect(md).toContain('| Main thread | Every unknown word | – | 10 ms / 10 ms | 1 |');
    expect(md).toContain('Spellings on demand (web worker): 1 word in 2 ms.');
  });

  it('leaves out an engine the device lacks and marks a warm index', async () => {
    const fake = fakeEngines();
    const result = await runSuggestBenchmark(
      {
        ...fake.engines,
        create: (e) => (e === 'worker' ? null : fake.engines.create(e)),
        warm: (e) => e === 'main',
      },
      { runs: 1, now: fake.now },
    );
    expect(result.unavailable).toEqual(['worker']);
    expect(result.rows.map((r) => [r.engine, r.level, r.warm])).toEqual([
      ['main', 'few', true],
      ['main', 'unknown', undefined],
    ]);
    expect(result.candidates.engine).toBe('main');
    expect(result.pause.worker).toBeUndefined();
    const md = benchMarkdown(result, {});
    expect(md).toContain('| Main thread | Only words in doubt | 100 ms (index already built) |');
    expect(md).toContain('| Web worker | not available on this device | | | |');
  });

  it('disposes every suggester it made when a step fails', async () => {
    const fake = fakeEngines();
    const failing = (e: BenchEngine) => {
      const s = fake.engines.create(e);
      return e === 'main' ? { ...s, suggest: () => Promise.reject(new Error('boom')) } : s;
    };
    const disposed: unknown[] = [];
    await expect(
      runSuggestBenchmark(
        { create: failing, dispose: (s) => disposed.push(s) },
        { runs: 1, now: fake.now },
      ),
    ).rejects.toThrow('boom');
    expect(disposed).toHaveLength(2);
  });

  it('runs with the real Negar suggester', async () => {
    const result = await runSuggestBenchmark(
      { create: () => new NegarWordSuggesterAdapter(undefined, { contextModel: false }) },
      { runs: 1 },
    );
    const unknown = result.rows.find((r) => r.level === 'unknown')!;
    const few = result.rows.find((r) => r.level === 'few')!;
    expect(unknown.marked).toBeGreaterThan(few.marked);
    expect(result.candidates.words).toBeGreaterThan(0);
  });
});
