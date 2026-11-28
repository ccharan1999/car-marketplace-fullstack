/** Pure helpers for the analytics page. */

const iso = (d) => {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

/** Last `days` days ending today, as { from, to, preset }. */
export function rangeFor(days, today = new Date()) {
  const start = new Date(today);
  start.setDate(start.getDate() - (days - 1));
  return { from: iso(start), to: iso(today), preset: days };
}

/** Merge several [{date,count}] series into [{date, a, b, c}] rows for one line chart. */
export function mergeDaily(data, keys) {
  const rows = new Map();
  for (const key of keys) {
    for (const { date, count } of data[key] ?? []) {
      if (!rows.has(date)) rows.set(date, { date, ...Object.fromEntries(keys.map((k) => [k, 0])) });
      rows.get(date)[key] = count;
    }
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** "2026-11-27" → "27 Nov" */
export function shortDate(value) {
  const [y, m, d] = String(value).split('-').map(Number);
  if (!y || !m || !d) return value;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
