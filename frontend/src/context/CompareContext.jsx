import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const KEY = 'aurobotix.compare';
export const MAX_COMPARE = 3;

const CompareContext = createContext(null);

function load() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
}

/**
 * Up to 3 cars to compare, kept in localStorage so the list survives reloads (spec CMP-01).
 * Each item is a small summary ({ id, title, primary_image }) so the compare bar needs no API call.
 */
export function CompareProvider({ children }) {
  const [items, setItems] = useState(load);
  // Latest list, so rapid clicks (several toggles before a re-render) still respect the limit.
  const latest = useRef(items);

  const save = useCallback((next) => {
    latest.current = next;
    setItems(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Storage can be full or disabled; the list still works for this visit.
    }
  }, []);

  /** Returns "added" | "removed" | "full". */
  const toggle = useCallback(
    (car) => {
      const current = latest.current;
      if (current.some((i) => i.id === car.id)) {
        save(current.filter((i) => i.id !== car.id));
        return 'removed';
      }
      if (current.length >= MAX_COMPARE) return 'full';
      save([...current, { id: car.id, title: car.title, primary_image: car.primary_image ?? null }]);
      return 'added';
    },
    [save],
  );

  const value = useMemo(
    () => ({
      items,
      ids: items.map((i) => i.id),
      has: (id) => items.some((i) => i.id === id),
      toggle,
      remove: (id) => save(latest.current.filter((i) => i.id !== id)),
      clear: () => save([]),
    }),
    [items, toggle, save],
  );

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error('useCompare must be used inside <CompareProvider>');
  return ctx;
}
