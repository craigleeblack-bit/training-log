import { useEffect, useRef, useState } from 'react';

/**
 * Keep the screen on while `active` is true. The lock is dropped by the browser whenever the
 * page is hidden, so it is taken again each time the page comes back.
 *
 * Returns true when the phone refused to keep the screen on (battery saver, say, or a browser
 * without wake locks), so a screen can say the alarm may not sound if the phone locks
 * (`docs/plans/rest-timer.md`, step 3). False while inactive or held.
 */
export function useWakeLock(active: boolean): boolean {
  const lock = useRef<WakeLockSentinel | null>(null);
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const acquire = async () => {
      if (!active || lock.current || document.visibilityState !== 'visible') return;
      if (!('wakeLock' in navigator)) {
        setRefused(true);
        return;
      }
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) void sentinel.release();
        else {
          lock.current = sentinel;
          setRefused(false);
          sentinel.addEventListener('release', () => (lock.current = null));
        }
      } catch {
        // Denied (battery saver, or the page lost focus): the screen may turn off.
        if (!cancelled) setRefused(true);
      }
    };
    if (active) {
      void acquire();
      document.addEventListener('visibilitychange', acquire);
    } else {
      void lock.current?.release();
      lock.current = null;
      setRefused(false);
    }
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
    };
  }, [active]);

  // Let go when the screen using it goes away.
  useEffect(
    () => () => {
      void lock.current?.release();
      lock.current = null;
    },
    [],
  );

  return refused;
}
