import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { carsApi, usersApi } from '../../api/endpoints';
import { parseApiError } from '../../api/errors';
import { CarImage } from '../../components/car/CarCard';
import { StatusBadge } from '../../components/common/Badge';
import Button from '../../components/common/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/common/Feedback';
import { ConfirmDialog } from '../../components/common/Modal';
import { PageHeader, Pagination, Tabs } from '../../components/common/Navigation';
import { useToast } from '../../context/ToastContext';
import { useFetch } from '../../hooks/useFetch';
import { CAR_STATUS } from '../../utils/constants';
import { formatDate, formatPrice } from '../../utils/format';
import { actionsFor } from './listingActions';

const TAB_ORDER = ['all', 'draft', 'pending', 'active', 'inactive', 'rejected', 'sold'];

const ACTIONS = {
  delete: {
    title: 'Delete this listing?',
    message: 'It will be removed from My listings. This cannot be undone.',
    label: 'Delete',
    tone: 'danger',
    run: carsApi.remove,
    done: 'Listing deleted.',
  },
  deactivate: {
    title: 'Hide this listing?',
    message: 'Buyers will no longer see it. You can reactivate it any time.',
    label: 'Deactivate',
    tone: 'primary',
    run: carsApi.deactivate,
    done: 'Listing hidden from buyers.',
  },
  reactivate: {
    title: 'Show this listing again?',
    message: 'It will be visible to buyers again.',
    label: 'Reactivate',
    tone: 'success',
    run: carsApi.reactivate,
    done: 'Listing is visible again.',
  },
  sold: {
    title: 'Mark as sold?',
    message: 'The listing leaves search and open conversations are closed. This cannot be undone.',
    label: 'Mark as sold',
    tone: 'success',
    run: carsApi.markSold,
    done: 'Congratulations on the sale!',
  },
};

function ListingRow({ car, onAction }) {
  const { primary, buttons } = actionsFor(car);
  const note =
    car.status === 'rejected'
      ? car.reject_reason
      : car.status === 'inactive' && car.admin_note
        ? `Hidden by admin: ${car.admin_note}`
        : null;
  return (
    <li className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row">
      <Link to={`/cars/${car.id}`} className="block h-28 w-full flex-none overflow-hidden rounded-lg sm:w-44">
        <CarImage src={car.primary_image} alt={car.title} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={car.status} />
          <span className="text-xs text-slate-500">Updated {formatDate(car.updated_at)}</span>
        </div>
        <h2 className="mt-1 truncate text-base font-bold">
          <Link to={`/cars/${car.id}`} className="hover:underline">
            {car.title}
          </Link>
        </h2>
        <p className="text-sm font-extrabold">{car.price ? formatPrice(car.price) : 'Price not set'}</p>
        <p className="mt-1 text-xs text-slate-500">
          {CAR_STATUS[car.status]?.message} · {car.views_count} views · {car.enquiry_count} enquiries
        </p>
        {note && (
          <p className="mt-2 rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <strong>Changes required:</strong> {note}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-2 sm:w-48 sm:flex-col sm:items-stretch">
        {primary && (
          <Button size="sm" to={primary[1]}>
            {primary[0]}
          </Button>
        )}
        {buttons.map((key) => (
          <Button
            key={key}
            size="sm"
            variant={key === 'delete' ? 'ghost' : 'secondary'}
            className={key === 'delete' ? 'text-rose-600' : ''}
            onClick={() => onAction(key, car)}
          >
            {ACTIONS[key].label}
          </Button>
        ))}
      </div>
    </li>
  );
}

export default function MyListingsPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || 'all';
  const page = Number(params.get('page')) || 1;
  const toast = useToast();
  const [pending, setPending] = useState(null); // { key, car }
  const [running, setRunning] = useState(false);

  const { data, loading, error, refetch } = useFetch(
    () => usersApi.myListings({ ...(status !== 'all' && { status }), page }),
    [status, page],
  );

  const runAction = async () => {
    const { key, car } = pending;
    setRunning(true);
    try {
      await ACTIONS[key].run(car.id);
      toast.success(ACTIONS[key].done);
      setPending(null);
      refetch();
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setRunning(false);
    }
  };

  const counts = data?.status_counts ?? {};
  const tabs = TAB_ORDER.map((value) => ({
    value,
    label: value === 'all' ? 'All' : CAR_STATUS[value].label,
    count: counts[value] ?? 0,
  }));
  const action = pending && ACTIONS[pending.key];

  return (
    <div>
      <PageHeader
        title="My listings"
        subtitle="Manage the cars you are selling."
        actions={<Button to="/sell-car">+ Sell a car</Button>}
      />
      <Tabs
        label="Listing status"
        tabs={tabs}
        value={status}
        onChange={(v) => setParams(v === 'all' ? {} : { status: v })}
      />
      <div className="mt-5">
        {loading && !data ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-32 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.count === 0 ? (
          <EmptyState
            title={
              status === 'all'
                ? "You haven't listed a car yet."
                : `No ${CAR_STATUS[status].label.toLowerCase()} listings.`
            }
            message={status === 'all' ? 'List your car in a few guided steps.' : undefined}
            action={status === 'all' ? <Button to="/sell-car">Sell your first car</Button> : undefined}
          />
        ) : (
          <>
            <ul className="space-y-3">
              {data.results.map((car) => (
                <ListingRow key={car.id} car={car} onAction={(key, c) => setPending({ key, car: c })} />
              ))}
            </ul>
            <Pagination
              page={page}
              count={data.count}
              pageSize={20}
              onChange={(p) => setParams({ ...(status !== 'all' && { status }), page: String(p) })}
            />
          </>
        )}
      </div>
      <ConfirmDialog
        open={Boolean(pending)}
        title={action?.title}
        message={action?.message}
        confirmLabel={action?.label}
        tone={action?.tone}
        loading={running}
        onConfirm={runAction}
        onClose={() => setPending(null)}
      />
    </div>
  );
}
