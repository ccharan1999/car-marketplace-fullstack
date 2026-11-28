import { labelOf } from '../../utils/format';

/** Human-readable chips for active filters (spec BRW-06). */
export function filterChips(filters, { brands = [], models = [], meta } = {}) {
  const chips = [];
  const add = (keys, text) => chips.push({ keys: [].concat(keys), text });
  if (filters.q) add('q', `“${filters.q}”`);
  if (filters.brand)
    add(['brand', 'model'], brands.find((b) => String(b.id) === String(filters.brand))?.name ?? 'Brand');
  if (filters.model)
    add('model', models.find((m) => String(m.id) === String(filters.model))?.name ?? 'Model');
  if (filters.min_price || filters.max_price)
    add(
      ['min_price', 'max_price'],
      `₹${filters.min_price ?? 0} – ${filters.max_price ? `₹${filters.max_price}` : 'any'}`,
    );
  (filters.fuel ?? []).forEach((f) =>
    chips.push({ keys: ['fuel'], value: f, text: labelOf(meta?.fuels, f) }),
  );
  if (filters.transmission) add('transmission', labelOf(meta?.transmissions, filters.transmission));
  if (filters.body_type) add('body_type', labelOf(meta?.body_types, filters.body_type));
  if (filters.min_year || filters.max_year)
    add(['min_year', 'max_year'], `Year ${filters.min_year ?? '…'} – ${filters.max_year ?? '…'}`);
  if (filters.min_km || filters.max_km)
    add(['min_km', 'max_km'], `${filters.min_km ?? 0} – ${filters.max_km ?? 'any'} km`);
  if (filters.owners) add('owners', labelOf(meta?.owners, Number(filters.owners)));
  if (filters.city) add('city', filters.city);
  return chips;
}

export function removeChip(filters, chip) {
  const next = { ...filters };
  if (chip.value) {
    const rest = (next.fuel ?? []).filter((f) => f !== chip.value);
    next.fuel = rest.length ? rest : undefined;
  } else {
    chip.keys.forEach((k) => delete next[k]);
  }
  return next;
}
