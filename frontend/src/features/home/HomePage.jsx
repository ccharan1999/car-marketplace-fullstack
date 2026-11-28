import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { carsApi } from '../../api/endpoints';
import Button from '../../components/common/Button';
import { buttonClasses } from '../../components/common/buttonClasses';
import { CarGrid } from '../../components/car/CarCard';
import { CardGridSkeleton, EmptyState, ErrorState } from '../../components/common/Feedback';
import { useBrands, useMeta } from '../../hooks/useCatalog';
import { useDebounce } from '../../hooks/useDebounce';
import { useFetch } from '../../hooks/useFetch';
import { buildParams, quickFiltersToQuery } from '../../utils/filters';

function Hero() {
  return (
    <section className="rounded-2xl bg-gradient-to-r from-hero-from to-hero-to px-6 py-12 text-white shadow-lg sm:px-10 sm:py-16">
      <p className="text-xs font-semibold uppercase tracking-wider text-hero-accent">
        Aurobotix Auto Marketplace
      </p>
      <h1 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
        Find your perfect car.
        <br />
        <span className="text-hero-accent">Drive with confidence.</span>
      </h1>
      <p className="mt-4 max-w-md text-sm text-slate-200">
        Discover quality used cars, compare prices and find your next vehicle with confidence.
      </p>
      <Button to="/cars" variant="light" size="lg" className="mt-7">
        Explore Cars →
      </Button>
    </section>
  );
}

function TrustStrip() {
  const items = ['Find the right used car', 'Buy with confidence', 'Sell your car'];
  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-slate-700">
      {items.map((text, i) => (
        <span key={text} className="flex items-center gap-6">
          {i > 0 && <span className="h-4 w-px bg-amber-300" aria-hidden />}
          {text}
        </span>
      ))}
    </div>
  );
}

const cardClass = 'rounded-xl border border-slate-200 bg-white p-3 shadow-sm';
const label = 'mb-1.5 block text-xs font-bold';
const control =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none';

function QuickFilters({ value, onChange }) {
  const brands = useBrands() ?? [];
  const meta = useMeta();
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  return (
    <section aria-label="Quick search" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className={cardClass}>
        <label className={label} htmlFor="qf-brand">
          Brand
        </label>
        <select id="qf-brand" className={control} value={value.brand} onChange={set('brand')}>
          <option value="">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>
      <div className={cardClass}>
        <span className={label}>Budget (₹)</span>
        <div className="flex gap-2">
          <input
            aria-label="Minimum budget"
            inputMode="numeric"
            placeholder="Min"
            className={control}
            value={value.min_price}
            onChange={set('min_price')}
          />
          <input
            aria-label="Maximum budget"
            inputMode="numeric"
            placeholder="Max"
            className={control}
            value={value.max_price}
            onChange={set('max_price')}
          />
        </div>
      </div>
      <div className={cardClass}>
        <label className={label} htmlFor="qf-fuel">
          Fuel Type
        </label>
        <select id="qf-fuel" className={control} value={value.fuel} onChange={set('fuel')}>
          <option value="">All Types</option>
          {meta?.fuels.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
      <div className={cardClass}>
        <label className={label} htmlFor="qf-city">
          Location
        </label>
        <select id="qf-city" className={control} value={value.city} onChange={set('city')}>
          <option value="">All Locations</option>
          {meta?.cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}

const EMPTY_FILTERS = { brand: '', min_price: '', max_price: '', fuel: '', city: '' };

function CarsSection() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const debounced = useDebounce(filters, 400);
  const query = useMemo(() => quickFiltersToQuery(debounced), [debounced]);
  const filtering = Object.keys(query).length > 0;

  const { data, loading, error, refetch } = useFetch(
    () =>
      filtering
        ? carsApi.list({ ...query, page_size: 6 })
        : carsApi.featured().then((results) => ({ results, count: results.length })),
    [JSON.stringify(query)],
  );
  const cars = data?.results ?? [];
  const seeAll = `/cars?${buildParams({ filters: query })}`;

  return (
    <>
      <QuickFilters value={filters} onChange={setFilters} />
      <section className="mt-10" aria-labelledby="featured-heading">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 id="featured-heading" className="text-2xl font-extrabold tracking-tight">
              {filtering ? 'Matching Cars' : 'Featured Cars'}
            </h2>
            <p className="text-xs text-slate-500">Explore our latest used car listings</p>
          </div>
          {!loading && !error && (
            <p className="text-xs text-slate-500">
              {data?.count ?? 0} cars found
              {filtering && data?.count > cars.length && (
                <>
                  {' · '}
                  <Link to={seeAll} className="font-semibold text-blue-700 hover:underline">
                    See all →
                  </Link>
                </>
              )}
            </p>
          )}
        </div>
        {loading ? (
          <CardGridSkeleton count={3} />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : cars.length === 0 ? (
          <EmptyState
            title="No cars match these filters."
            message="Try a different budget, fuel type or location."
            action={
              <Button variant="secondary" onClick={() => setFilters(EMPTY_FILTERS)}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <CarGrid cars={cars} />
        )}
      </section>
    </>
  );
}

function CtaCards() {
  return (
    <section className="mt-12 grid gap-5 md:grid-cols-2">
      <div className="rounded-2xl border border-violet-200 bg-violet-50 p-7">
        <span className="text-xl" aria-hidden>
          ✦
        </span>
        <h2 className="mt-3 text-xl font-extrabold">Compare Cars</h2>
        <p className="mt-1 text-xs text-slate-600">
          Put up to 3 cars side by side — price, kilometres, owners and features.
        </p>
        <Link to="/compare" className={buttonClasses({ className: 'mt-5' })}>
          Compare Cars →
        </Link>
      </div>
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-7">
        <span className="text-xl" aria-hidden>
          ↗
        </span>
        <h2 className="mt-3 text-xl font-extrabold">Sell Your Car</h2>
        <p className="mt-1 text-xs text-slate-600">Create a listing in guided steps.</p>
        <Link to="/sell-car" className={buttonClasses({ className: 'mt-5' })}>
          Start Selling →
        </Link>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    ['Search', 'Filter verified listings by brand, budget, fuel and city.'],
    ['Connect', 'Send an enquiry to see the seller’s contact and chat securely.'],
    ['Drive away', 'Inspect the car, agree on a price and complete the sale in person.'],
  ];
  return (
    <section className="mt-12" aria-labelledby="how-heading">
      <h2 id="how-heading" className="text-2xl font-extrabold tracking-tight">
        How it works
      </h2>
      <ol className="mt-4 grid gap-4 sm:grid-cols-3">
        {steps.map(([title, text], i) => (
          <li key={title} className="rounded-xl border border-slate-200 bg-white p-5">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-sm font-bold text-white">
              {i + 1}
            </span>
            <p className="mt-3 font-bold">{title}</p>
            <p className="mt-1 text-sm text-slate-500">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function HomePage() {
  return (
    <>
      <Hero />
      <TrustStrip />
      <CarsSection />
      <CtaCards />
      <HowItWorks />
    </>
  );
}
