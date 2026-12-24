import { keepScreenOn } from './screen-wake-lock';

const tick = () => new Promise((r) => setTimeout(r));

describe('keepScreenOn', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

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
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await tick();
    expect(request).toHaveBeenCalledTimes(1);
    visibility.mockReturnValue('visible');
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

  it('goes on without the lock when it is refused', async () => {
    const { request } = fakeLock();
    request.mockRejectedValue(new DOMException('low battery', 'NotAllowedError'));
    const letGo = keepScreenOn();
    await tick();
    expect(letGo).not.toThrow();
  });

  it('does nothing without support', async () => {
    vi.stubGlobal('navigator', {});
    const letGo = keepScreenOn();
    await tick();
    expect(letGo).not.toThrow();
  });
});
