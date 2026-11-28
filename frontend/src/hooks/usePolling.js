import { useEffect, useRef } from 'react';

/** Call `fn` every `ms` while the tab is visible (spec ENQ-04: threads poll every 10 s). */
export function usePolling(fn, ms, enabled = true) {
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    if (!enabled) return undefined;
    const tick = () => {
      if (document.visibilityState === 'visible') fnRef.current();
    };
    const id = setInterval(tick, ms);
    return () => clearInterval(id);
  }, [ms, enabled]);
}
