import { Link } from 'react-router-dom';
import { usersApi } from '../../api/endpoints';
import { CarGrid } from '../../components/car/CarCard';
import Button from '../../components/common/Button';
import { ErrorState, Skeleton } from '../../components/common/Feedback';
import { PageHeader } from '../../components/common/Navigation';
import { useAuth } from '../../context/AuthContext';
import { useFetch } from '../../hooks/useFetch';
import { CAR_STATUS } from '../../utils/constants';

function Stat({ label, value, to, highlight }) {
  const body = (
    <div
      className={`rounded-xl border p-4 ${highlight ? 'border-blue-200 bg-blue-50' : 'border-slate-200 bg-white'}`}
    >
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-extrabold">{value}</p>
    </div>
  );
  return to ? (
    <Link to={to} className="block transition hover:-translate-y-0.5">
      {body}
    </Link>
  ) : (
    body
  );
}

function Onboarding() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl border border-violet-200 bg-violet-50 p-6">
        <h2 className="text-lg font-extrabold">Find your next car</h2>
        <p className="mt-1 text-sm text-slate-600">
          Browse verified listings, save favourites and contact sellers.
        </p>
        <Button to="/cars" className="mt-4">
          Browse cars
        </Button>
      </div>
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
        <h2 className="text-lg font-extrabold">Sell your first car</h2>
        <p className="mt-1 text-sm text-slate-600">
          List it in six guided steps. Our team reviews every listing.
        </p>
        <Button to="/sell-car" className="mt-4">
          Start selling
        </Button>
      </div>
    </div>
  );
}

/** Buying + Selling overview (spec DSH-01/02). */
export default function DashboardPage() {
  const { user } = useAuth();
  const { data, loading, error, refetch } = useFetch(usersApi.dashboard, []);
  const recent = useFetch(usersApi.recentlyViewed, []);

  if (error) return <ErrorState error={error} onRetry={refetch} />;
  const buying = data?.buying;
  const selling = data?.selling;
  const isNew =
    data && !buying.favorites && !buying.enquiries_sent && !selling.listings.all && !recent.data?.length;

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Hi, ${user.full_name.split(' ')[0]}`}
        subtitle="Your buying and selling at a glance."
        actions={<Button to="/sell-car">+ Sell a car</Button>}
      />
      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : isNew ? (
        <Onboarding />
      ) : (
        <>
          <section aria-labelledby="buying-heading">
            <h2 id="buying-heading" className="mb-3 text-lg font-extrabold">
              Buying
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Favourites" value={buying.favorites} to="/favorites" />
              <Stat label="Enquiries sent" value={buying.enquiries_sent} to="/my-enquiries?box=sent" />
              <Stat
                label="Unread replies"
                value={buying.unread_messages}
                to="/my-enquiries?box=sent"
                highlight={buying.unread_messages > 0}
              />
            </div>
          </section>
          <section aria-labelledby="selling-heading">
            <h2 id="selling-heading" className="mb-3 text-lg font-extrabold">
              Selling
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat
                label="Enquiries received"
                value={selling.enquiries_received}
                to="/my-enquiries?box=received"
              />
              <Stat
                label="Unread messages"
                value={selling.unread_messages}
                to="/my-enquiries?box=received"
                highlight={selling.unread_messages > 0}
              />
              <Stat label="Total views" value={selling.total_views} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {['active', 'pending', 'draft', 'rejected', 'inactive', 'sold'].map((s) => (
                <Link
                  key={s}
                  to={`/my-listings?status=${s}`}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold hover:border-ink"
                >
                  {CAR_STATUS[s].label}: {selling.listings[s]}
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
      {recent.data?.length > 0 && (
        <section aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="mb-3 text-lg font-extrabold">
            Recently viewed
          </h2>
          <CarGrid cars={recent.data.slice(0, 6)} />
        </section>
      )}
    </div>
  );
}
