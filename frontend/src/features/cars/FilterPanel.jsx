import { useState } from 'react';
import { useBrands, useMeta, useModels } from '../../hooks/useCatalog';
import { BUDGET_PRESETS } from '../../utils/constants';

const control =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-600 focus:outline-none';

function Group({ title, children }) {
  return (
    <fieldset className="border-b border-slate-100 py-4 first:pt-0 last:border-0">
      <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{title}</legend>
      {children}
    </fieldset>
  );
}

/** Min/max number pair that commits on blur or Enter (not on every keystroke). */
function RangeInputsBox({ label, minKey, maxKey, filters, onChange, placeholder = ['Min', 'Max'] }) {
  const [draft, setDraft] = useState({ min: filters[minKey] ?? '', max: filters[maxKey] ?? '' });
  const commit = () => {
    const clean = (v) => String(v).replace(/\D/g, '');
    onChange({
      ...filters,
      [minKey]: clean(draft.min) || undefined,
      [maxKey]: clean(draft.max) || undefined,
    });
  };
  const onKey = (e) => e.key === 'Enter' && commit();
  return (
    <div className="flex gap-2">
      <input
        aria-label={`${label} minimum`}
        inputMode="numeric"
        placeholder={placeholder[0]}
        className={control}
        value={draft.min}
        onChange={(e) => setDraft((d) => ({ ...d, min: e.target.value }))}
        onBlur={commit}
        onKeyDown={onKey}
      />
      <input
        aria-label={`${label} maximum`}
        inputMode="numeric"
        placeholder={placeholder[1]}
        className={control}
        value={draft.max}
        onChange={(e) => setDraft((d) => ({ ...d, max: e.target.value }))}
        onBlur={commit}
        onKeyDown={onKey}
      />
    </div>
  );
}

/** Keyed by the committed values so the inputs reset when filters change elsewhere (chips, presets). */
function RangeInputs(props) {
  const { filters, minKey, maxKey } = props;
  return <RangeInputsBox key={`${filters[minKey] ?? ''}-${filters[maxKey] ?? ''}`} {...props} />;
}

export default function FilterPanel({ filters, onChange }) {
  const meta = useMeta();
  const brands = useBrands() ?? [];
  const models = useModels(filters.brand);
  const set = (key, value) => onChange({ ...filters, [key]: value || undefined });

  const toggleFuel = (value) => {
    const current = new Set(filters.fuel ?? []);
    if (current.has(value)) current.delete(value);
    else current.add(value);
    onChange({ ...filters, fuel: current.size ? [...current] : undefined });
  };

  return (
    <div>
      <Group title="Brand & model">
        <div className="space-y-2">
          <select
            aria-label="Brand"
            className={control}
            value={filters.brand ?? ''}
            onChange={(e) => onChange({ ...filters, brand: e.target.value || undefined, model: undefined })}
          >
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Model"
            className={control}
            value={filters.model ?? ''}
            disabled={!filters.brand}
            onChange={(e) => set('model', e.target.value)}
          >
            <option value="">{filters.brand ? 'All models' : 'Choose a brand first'}</option>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      </Group>

      <Group title="Budget (₹)">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {BUDGET_PRESETS.map((p) => {
            const active =
              String(filters.min_price ?? '') === String(p.min ?? '') &&
              String(filters.max_price ?? '') === String(p.max ?? '');
            return (
              <button
                key={p.label}
                type="button"
                aria-pressed={active}
                className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${active ? 'border-ink bg-ink text-white' : 'border-slate-300 hover:border-ink'}`}
                onClick={() => onChange({ ...filters, min_price: p.min, max_price: p.max })}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <RangeInputs
          label="Price"
          minKey="min_price"
          maxKey="max_price"
          filters={filters}
          onChange={onChange}
        />
      </Group>

      <Group title="Fuel">
        <div className="grid grid-cols-2 gap-1.5">
          {meta?.fuels.map((f) => (
            <label key={f.value} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300"
                checked={(filters.fuel ?? []).includes(f.value)}
                onChange={() => toggleFuel(f.value)}
              />
              {f.label}
            </label>
          ))}
        </div>
      </Group>

      <Group title="Transmission & body">
        <div className="space-y-2">
          <select
            aria-label="Transmission"
            className={control}
            value={filters.transmission ?? ''}
            onChange={(e) => set('transmission', e.target.value)}
          >
            <option value="">Any transmission</option>
            {meta?.transmissions.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Body type"
            className={control}
            value={filters.body_type ?? ''}
            onChange={(e) => set('body_type', e.target.value)}
          >
            <option value="">Any body type</option>
            {meta?.body_types.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </Group>

      <Group title="Year">
        <RangeInputs
          label="Year"
          minKey="min_year"
          maxKey="max_year"
          filters={filters}
          onChange={onChange}
          placeholder={['From', 'To']}
        />
      </Group>

      <Group title="Kilometres driven">
        <RangeInputs
          label="Kilometres"
          minKey="min_km"
          maxKey="max_km"
          filters={filters}
          onChange={onChange}
        />
      </Group>

      <Group title="Owners & city">
        <div className="space-y-2">
          <select
            aria-label="Owners"
            className={control}
            value={filters.owners ?? ''}
            onChange={(e) => set('owners', e.target.value)}
          >
            <option value="">Any owners</option>
            {meta?.owners.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <select
            aria-label="City"
            className={control}
            value={filters.city ?? ''}
            onChange={(e) => set('city', e.target.value)}
          >
            <option value="">All cities</option>
            {meta?.cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </Group>
    </div>
  );
}
