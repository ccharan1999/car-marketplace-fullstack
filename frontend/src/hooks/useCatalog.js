import { useEffect, useReducer } from 'react';
import { catalogApi } from '../api/endpoints';

// Module-level cache: dropdown lists rarely change, so load them once per page load.
const cache = new Map();
const inflight = new Map();

function load(key, loader) {
  if (!inflight.has(key)) {
    inflight.set(
      key,
      loader()
        .then((data) => {
          cache.set(key, data);
          return data;
        })
        .catch((err) => {
          inflight.delete(key); // allow a retry after a failure
          throw err;
        }),
    );
  }
  return inflight.get(key);
}

/** Read `key` from the cache; fetch it once if missing and re-render when it arrives. */
function useCached(key, loader) {
  const [, rerender] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    if (!key || cache.has(key)) return undefined;
    let alive = true;
    load(key, loader)
      .then(() => alive && rerender())
      .catch(() => {});
    return () => {
      alive = false;
    };
    // `loader` is derived from `key`, so `key` is the only real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return key ? (cache.get(key) ?? null) : null;
}

/** All fixed lists (cities, fuels, features, …) from GET /meta/ */
export const useMeta = () => useCached('meta', catalogApi.meta);

export const useBrands = () => useCached('brands', catalogApi.brands);

export const useModels = (brandId) =>
  useCached(brandId ? `models:${brandId}` : null, () => catalogApi.models(brandId)) ?? [];

/** Test helper */
export function __resetCatalogCache() {
  cache.clear();
  inflight.clear();
}
