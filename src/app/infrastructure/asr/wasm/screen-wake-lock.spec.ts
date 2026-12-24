import { keepScreenOn } from './screen-wake-lock';

const tick = () => new Promise((r) => setTimeout(r));

describe('keepScreenOn', () => {
  afterEach(() => vi.unstubAllGlobals());

  function fakeLock() {
    const release = vi.fn().mockResolvedValue(undefined);
    const request = vi.fn().mockImplementation(async () => ({ release }));
    vi.stubGlobal('navigator', { wakeLock: { request } });
    return { request, release };
  }

  it('holds the lock until it is let go, and takes it again after the page was hidden', async () => {
    const { request, release } = fakeLock();
    const letGo = keepScreenOn();
    await tick();
    document.dispatchEvent(new Event('visibilitychange'));
    await tick();
    expect(request).toHaveBeenCalledTimes(2);
    letGo();
    expect(release).toHaveBeenCalledTimes(1);
    document.dispatchEvent(new Event('visibilitychange'));
    await tick();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('gives back a lock that comes too late', async () => {
    const { release } = fakeLock();
    keepScreenOn()();
    await tick();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('does nothing without support', async () => {
    vi.stubGlobal('navigator', {});
    const letGo = keepScreenOn();
    await tick();
    expect(letGo).not.toThrow();
  });
});
