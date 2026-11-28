import { useCallback, useEffect, useRef, useState } from 'react';
import { parseApiError } from '../api/errors';

/**
 * Run an async loader and track { data, loading, error }. Re-runs when `deps` change.
 * Ignores results from stale runs so fast filter changes never show old data.
 */
export function useFetch(loader, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, loading: enabled, error: null });
  const runId = useRef(0);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader; // runs before the fetch effect below (effects run in order)
  });

  const run = useCallback(async () => {
    const id = ++runId.current;
    setState((s) => (s.loading && !s.error ? s : { ...s, loading: true, error: null }));
    try {
      const data = await loaderRef.current();
      if (id === runId.current) setState({ data, loading: false, error: null });
      return data;
    } catch (err) {
      if (id === runId.current) setState((s) => ({ ...s, loading: false, error: parseApiError(err) }));
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (enabled) run();
    // `deps` is the caller's dependency list, like useEffect's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }));
  }, []);

  return { ...state, refetch: run, setData };
}
