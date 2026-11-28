import { Link, useLocation } from 'react-router-dom';
import { carsApi } from '../../api/endpoints';
import { CarImage } from '../../components/car/CarCard';
import Button from '../../components/common/Button';
import { Alert, EmptyState, ErrorState, Spinner } from '../../components/common/Feedback';
import { PageHeader } from '../../components/common/Navigation';
import { useAuth } from '../../context/AuthContext';
import { useCompare } from '../../context/CompareContext';
import { useMeta } from '../../hooks/useCatalog';
import { useFetch } from '../../hooks/useFetch';
import { formatPrice } from '../../utils/format';
import { bestIds, COMPARE_ROWS } from './comparison';

function CarHeader({ car, onRemove }) {
  return (
    <div className="flex h-full flex-col">
      <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-slate-100">
        <CarImage
          src={car.primary_image}
          alt={`${car.manufacture_year} ${car.title}`}
          className={car.available ? '' : 'grayscale'}
        />
        {!car.available && (
          <span className="absolute inset-x-0 bottom-0 bg-ink/80 py-1 text-center text-[11px] font-semibold text-white">
            No longer available
          </span>
        )}
      </div>
      <p className="mt-2 text-xs text-slate-500">{car.manufacture_year}</p>
      <p className="font-bold leading-snug">
        {car.available ? (
          <Link to={`/cars/${car.id}`} className="hover:underline">
            {car.title}
          </Link>
        ) : (
          car.title
        )}
      </p>
      <button
        type="button"
        className="mt-1 self-start text-xs font-semibold text-rose-600 hover:underline"
        onClick={() => onRemove(car.id)}
      >
        Remove
      </button>
    </div>
  );
}

export default function ComparePage() {
  const { ids, remove } = useCompare();
  const { isAuthenticated } = useAuth();
  const meta = useMeta();
  const location = useLocation();
  const { data, loading, error, refetch } = useFetch(
    () => (ids.length ? carsApi.compare(ids) : Promise.resolve([])),
    [ids.join(','), isAuthenticated],
  );

  if (!ids.length) {
    return (
      <>
        <PageHeader title="Compare cars" />
        <EmptyState
          title="No cars selected yet."
          message="Use “+ Compare” on up to 3 cars, then come back here."
          action={<Button to="/cars">Browse cars</Button>}
        />
      </>
    );
  }
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const cars = data ?? [];
  const missing = ids.filter((id) => !cars.some((c) => c.id === id));
  // Fixed label column + equal car columns; the table scrolls sideways on small screens.
  const columns = `10rem repeat(${cars.length}, minmax(0, 1fr))`;
  const tableMinWidth = `${10 + cars.length * 14}rem`;
  const prices = bestIds(cars, COMPARE_ROWS[0]);

  return (
    <div>
      <PageHeader
        title="Compare cars"
        subtitle={`${cars.length} of 3 selected`}
        actions={
          <Button variant="secondary" to="/cars">
            Add more cars
          </Button>
        }
      />
      {missing.length > 0 && (
        <div className="mb-4">
          <Alert tone="warning">
            {missing.length} car{missing.length > 1 ? 's were' : ' was'} removed from the marketplace.{' '}
            <button type="button" className="font-semibold underline" onClick={() => missing.forEach(remove)}>
              Clear them
            </button>
          </Alert>
        </div>
      )}

      {!isAuthenticated && (
        <div className="mb-5">
          <Alert tone="info">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                Guests can compare prices. <strong>Log in to compare full specs</strong> — kilometres, owners,
                features and more.
              </span>
              <Button size="sm" to={`/login?next=${encodeURIComponent(location.pathname)}`}>
                Log in
              </Button>
            </div>
          </Alert>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <div role="table" aria-label="Car comparison" style={{ minWidth: tableMinWidth }}>
          <div
            role="row"
            className="grid gap-4 border-b border-slate-100 p-4"
            style={{ gridTemplateColumns: columns }}
          >
            <div role="columnheader">
              <span className="sr-only">Detail</span>
            </div>
            {cars.map((car) => (
              <div role="columnheader" key={car.id}>
                <CarHeader car={car} onRemove={remove} />
              </div>
            ))}
          </div>
          {isAuthenticated ? (
            COMPARE_ROWS.map((row) => {
              const best = bestIds(cars, row);
              return (
                <div
                  role="row"
                  key={row.key}
                  className="grid gap-4 border-b border-slate-100 px-4 py-2.5 text-sm last:border-0 odd:bg-slate-50/60"
                  style={{ gridTemplateColumns: columns }}
                >
                  <span role="rowheader" className="text-xs font-semibold text-slate-500">
                    {row.label}
                  </span>
                  {cars.map((car) => (
                    <span
                      role="cell"
                      key={car.id}
                      className={best.has(car.id) ? 'font-bold text-emerald-700' : 'font-medium'}
                    >
                      {car.available ? row.format(car, meta) : '—'}
                      {best.has(car.id) && (
                        <span className="ml-1 text-[10px] font-semibold uppercase">best</span>
                      )}
                    </span>
                  ))}
                </div>
              );
            })
          ) : (
            <div role="row" className="grid gap-4 px-4 py-3 text-sm" style={{ gridTemplateColumns: columns }}>
              <span role="rowheader" className="text-xs font-semibold text-slate-500">
                Price
              </span>
              {cars.map((car) => (
                <span
                  role="cell"
                  key={car.id}
                  className={
                    prices.has(car.id) ? 'text-lg font-extrabold text-emerald-700' : 'text-lg font-extrabold'
                  }
                >
                  {formatPrice(car.price)}
                  {prices.has(car.id) && (
                    <span className="ml-1 text-[10px] font-semibold uppercase">lowest</span>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
