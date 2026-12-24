/**
 * Keeps the screen on until the returned function is called: a phone that locks itself ends the
 * recording of a web page. Without support (or with a low battery) nothing happens.
 */
export function keepScreenOn(): () => void {
  let done = false;
  let lock: WakeLockSentinel | undefined;
  const request = async () => {
    if (done || document.visibilityState !== 'visible') return;
    try {
      const next = await navigator.wakeLock.request('screen');
      if (done) void next.release();
      else lock = next;
    } catch {
      // Refused or not available: the recording works as before.
    }
  };
  // The browser gives the lock up whenever the page is hidden.
  document.addEventListener('visibilitychange', request);
  void request();
  return () => {
    done = true;
    document.removeEventListener('visibilitychange', request);
    void lock?.release();
    lock = undefined;
  };
}
