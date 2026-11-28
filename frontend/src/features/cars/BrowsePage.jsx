import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { carsApi } from '../../api/endpoints';
import { CarGrid } from '../../components/car/CarCard';
import Button from '../../components/common/Button';
import { CardGridSkeleton, EmptyState, ErrorState } from '../../components/common/Feedback';
import { Modal } from '../../components/common/Modal';
import { Pagination } from '../../components/common/Navigation';
import { useBrands, useMeta, useModels } from '../../hooks/useCatalog';
import { useFetch } from '../../hooks/useFetch';
import { PAGE_SIZE } from '../../utils/constants';
import { activeFilterCount, buildParams, paramsToFilters, toApiQuery } from '../../utils/filters';
import { filterChips, removeChip } from './filterChips';
import FilterPanel from './FilterPanel';

export default function BrowsePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const state = useMemo(() => paramsToFilters(searchParams), [searchParams]);
  const { filters, ordering, page } = state;
  const meta = useMeta();
  const brands = useBrands() ?? [];
  const models = useModels(filters.brand);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data, loading, error, refetch } = useFetch(
    () => carsApi.list(toApiQuery(state)),
    [searchParams.toString()],
  );

  const update = (next) => {
    setSearchParams(buildParams({ ...state, ...next, page: next.page ?? 1 }));
    if (next.page) window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const setFilters = (nextFilters) => update({ filters: nextFilters });
  const chips = filterChips(filters, { brands, models, meta });
  const count = data?.count ?? 0;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Buy used cars</h1>
          <p className="text-sm text-slate-500" aria-live="polite">
            {loading ? 'Searching…' : `${count.toLocaleString('en-IN')} car${count === 1 ? '' : 's'} found`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" className="lg:hidden" onClick={() => setDrawerOpen(true)}>
            Filters{activeFilterCount(filters) ? ` (${activeFilterCount(filters)})` : ''}
          </Button>
          <label htmlFor="sort" className="sr-only">
            Sort by
          </label>
          <select
            id="sort"
            value={ordering}
            onChange={(e) => update({ ordering: e.target.value })}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
          >
            {(meta?.sort_options ?? [{ value: '-approved_at', label: 'Newest first' }]).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <button
              key={chip.keys.join() + (chip.value ?? '')}
              type="button"
              onClick={() => setFilters(removeChip(filters, chip))}
              className="flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-xs font-semibold text-white"
              aria-label={`Remove filter ${chip.text}`}
            >
              {chip.text} <span aria-hidden>✕</span>
            </button>
          ))}
          <button
            type="button"
            className="text-xs font-semibold text-blue-700 hover:underline"
            onClick={() => setFilters({})}
          >
            Clear all
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside
          className="hidden self-start rounded-xl border border-slate-200 bg-white p-4 lg:block"
          aria-label="Filters"
        >
          <FilterPanel filters={filters} onChange={setFilters} />
        </aside>

        <section aria-label="Results" className="min-w-0">
          {loading && !data ? (
            <CardGridSkeleton />
          ) : error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : count === 0 ? (
            <EmptyState
              title="No cars match these filters."
              message="Try widening your budget or removing a filter."
              action={
                <Button variant="secondary" onClick={() => setFilters({})}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <div className={loading ? 'opacity-60 transition-opacity' : ''}>
              <CarGrid cars={data.results} />
              <Pagination
                page={page}
                count={count}
                pageSize={PAGE_SIZE}
                onChange={(p) => update({ page: p })}
              />
            </div>
          )}
        </section>
      </div>

      <Modal
        open={drawerOpen}
        title="Filters"
        onClose={() => setDrawerOpen(false)}
        footer={<Button onClick={() => setDrawerOpen(false)}>Show {count} cars</Button>}
      >
        <div className="max-h-[65vh] overflow-y-auto pr-1">
          <FilterPanel filters={filters} onChange={setFilters} />
        </div>
      </Modal>
    </div>
  );
}
