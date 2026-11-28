import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { favoritesApi } from '../api/endpoints';
import { parseApiError } from '../api/errors';
import { useAuth } from './AuthContext';

const FavoritesContext = createContext(null);
const EMPTY = new Set();

/** Favourite car ids for the logged-in user, with optimistic toggling (spec FAV-01). */
export function FavoritesProvider({ children }) {
  const { isAuthenticated, isAdmin } = useAuth();
  const [ids, setIds] = useState(() => new Set());

  const enabled = isAuthenticated && !isAdmin;

  useEffect(() => {
    if (!enabled) return;
    favoritesApi
      .ids()
      .then((list) => setIds(new Set(list)))
      .catch(() => {});
  }, [enabled]);

  const visibleIds = enabled ? ids : EMPTY;

  const toggle = useCallback(
    async (carId) => {
      const wasFavorite = visibleIds.has(carId);
      const apply = (add) =>
        setIds((prev) => {
          const next = new Set(prev);
          if (add) next.add(carId);
          else next.delete(carId);
          return next;
        });
      apply(!wasFavorite);
      try {
        if (wasFavorite) await favoritesApi.remove(carId);
        else await favoritesApi.add(carId);
        return !wasFavorite;
      } catch (err) {
        const parsed = parseApiError(err);
        if (parsed.code === 'duplicate') return true;
        apply(wasFavorite); // revert
        throw parsed;
      }
    },
    [visibleIds],
  );

  const value = useMemo(
    () => ({ ids: visibleIds, isFavorite: (id) => visibleIds.has(id), toggle }),
    [visibleIds, toggle],
  );
  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites() {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error('useFavorites must be used inside <FavoritesProvider>');
  return ctx;
}
