import { formatKm, formatPrice, fuelLabel, labelOf, ownerLabel } from '../../utils/format';

/** Rows of the full comparison table. `best` picks which value to highlight (spec CMP-02). */
export const COMPARE_ROWS = [
  { key: 'price', label: 'Price', format: (c) => formatPrice(c.price), best: 'min' },
  { key: 'manufacture_year', label: 'Manufacture year', format: (c) => c.manufacture_year, best: 'max' },
  { key: 'registration_year', label: 'Registration year', format: (c) => c.registration_year },
  { key: 'km_driven', label: 'Kilometres', format: (c) => formatKm(c.km_driven), best: 'min' },
  { key: 'fuel', label: 'Fuel', format: (c) => fuelLabel(c.fuel) },
  {
    key: 'transmission',
    label: 'Transmission',
    format: (c, meta) => labelOf(meta?.transmissions, c.transmission),
  },
  { key: 'owners', label: 'Owners', format: (c) => ownerLabel(c.owners), best: 'min' },
  {
    key: 'engine_cc',
    label: 'Engine',
    format: (c) => (c.engine_cc ? `${c.engine_cc} cc` : c.fuel === 'electric' ? 'Electric' : '—'),
  },
  { key: 'body_type', label: 'Body type', format: (c, meta) => labelOf(meta?.body_types, c.body_type) },
  { key: 'color', label: 'Colour', format: (c) => c.color || '—' },
  { key: 'city', label: 'City', format: (c) => c.city || '—' },
  {
    key: 'service_history',
    label: 'Service history',
    format: (c, meta) => labelOf(meta?.service_history, c.service_history),
  },
  { key: 'features', label: 'Features', format: (c) => `${c.features?.length ?? 0} features` },
];

/** Ids of the cars holding the best value for a row (only among available cars, and only if they differ). */
export function bestIds(cars, row) {
  if (!row.best) return new Set();
  const candidates = cars.filter((c) => c.available && c[row.key] !== null && c[row.key] !== undefined);
  if (candidates.length < 2) return new Set();
  const values = candidates.map((c) => c[row.key]);
  const target = row.best === 'min' ? Math.min(...values) : Math.max(...values);
  if (values.every((v) => v === target)) return new Set();
  return new Set(candidates.filter((c) => c[row.key] === target).map((c) => c.id));
}
