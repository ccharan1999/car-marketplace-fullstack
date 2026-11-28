/** Browse filters ⇄ URL search params (spec BRW-06). Pure functions, easy to test. */

export const FILTER_KEYS = [
  'q',
  'brand',
  'model',
  'min_price',
  'max_price',
  'min_year',
  'max_year',
  'fuel',
  'transmission',
  'min_km',
  'max_km',
  'owners',
  'body_type',
  'city',
];

export const DEFAULT_ORDERING = '-approved_at';

export function paramsToFilters(searchParams) {
  const filters = {};
  for (const key of FILTER_KEYS) {
    const value = searchParams.get(key);
    if (value) filters[key] = key === 'fuel' ? value.split(',').filter(Boolean) : value;
  }
  return {
    filters,
    ordering: searchParams.get('ordering') || DEFAULT_ORDERING,
    page: Number(searchParams.get('page')) || 1,
  };
}

/** Build the next URLSearchParams. Changing filters/ordering resets to page 1. */
export function buildParams({ filters = {}, ordering = DEFAULT_ORDERING, page = 1 }) {
  const params = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = filters[key];
    if (Array.isArray(value) ? value.length : value !== undefined && value !== null && value !== '') {
      params.set(key, Array.isArray(value) ? value.join(',') : String(value));
    }
  }
  if (ordering && ordering !== DEFAULT_ORDERING) params.set('ordering', ordering);
  if (page > 1) params.set('page', String(page));
  return params;
}

/** API query object for GET /cars/ */
export function toApiQuery({ filters, ordering, page }) {
  const query = { ordering, page };
  for (const [key, value] of Object.entries(filters)) {
    query[key] = Array.isArray(value) ? value.join(',') : value;
  }
  return query;
}

export const activeFilterCount = (filters) => Object.keys(filters).length;

/** Clean quick-filter values: digits only for budget, drop empties. */
export function quickFiltersToQuery(values) {
  const query = {};
  for (const [key, raw] of Object.entries(values)) {
    const v = key.endsWith('_price') ? String(raw).replace(/\D/g, '') : raw;
    if (v) query[key] = v;
  }
  return query;
}
