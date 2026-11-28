import { Link } from 'react-router-dom';
import { adminApi } from '../../api/endpoints';
import Button from '../../components/common/Button';
import { ErrorState, Skeleton } from '../../components/common/Feedback';
import { PageHeader } from '../../components/common/Navigation';
import { useFetch } from '../../hooks/useFetch';
import { activityText } from './adminHelpers';
import { formatPrice, timeAgo } from '../../utils/format';

const CARDS = [
  [
    'pending_approvals',
    'Pending approvals',
    '/admin/listings?status=pending',
    'bg-amber-50 border-amber-200',
  ],
  ['active_listings', 'Active listings', '/admin/listings?status=active', 'bg-emerald-50 border-emerald-200'],
  ['total_users', 'Registered users', '/admin/users', 'bg-sky-50 border-sky-200'],
  ['enquiries_this_week', 'Enquiries this week', '/admin/enquiries', 'bg-violet-50 border-violet-200'],
  ['cars_sold', 'Cars sold', '/admin/listings?status=sold', 'bg-blue-50 border-blue-200'],
  ['open_reports', 'Open reports', '/admin/reports', 'bg-rose-50 border-rose-200'],
];

export default function AdminOverviewPage() {
  const stats = useFetch(adminApi.stats, []);
  const queue = useFetch(() => adminApi.cars({ status: 'pending', page_size: 5 }), []);

  if (stats.error) return <ErrorState error={stats.error} onRetry={stats.refetch} />;
  return (
    <div>
      <PageHeader title="Overview" subtitle="Marketplace at a glance." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {CARDS.map(([key, label, to, tone]) => {
          const body = (
            <div className={`rounded-xl border p-4 ${tone}`}>
              <p className="text-xs font-semibold text-slate-600">{label}</p>
              {stats.data ? (
                <p className="mt-1 text-3xl font-extrabold">{stats.data[key]}</p>
              ) : (
                <Skeleton className="mt-2 h-8 w-16" />
              )}
            </div>
          );
          return to ? (
            <Link key={key} to={to} className="transition hover:-translate-y-0.5">
              {body}
            </Link>
          ) : (
            <div key={key}>{body}</div>
          );
        })}
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
            <h2 className="font-bold">Waiting for review</h2>
            <Button size="sm" variant="secondary" to="/admin/listings?status=pending">
              Open queue
            </Button>
          </div>
          {queue.data?.results.length ? (
            <ul className="divide-y divide-slate-100">
              {queue.data.results.map((car) => (
                <li key={car.id}>
                  <Link
                    to={`/admin/listings/${car.id}`}
                    className="flex items-center justify-between px-5 py-3 text-sm hover:bg-slate-50"
                  >
                    <span>
                      <span className="font-semibold">{car.title}</span>{' '}
                      <span className="text-slate-500">· {car.seller_name}</span>
                    </span>
                    <span className="text-xs text-slate-500">
                      {formatPrice(car.price)} · {timeAgo(car.submitted_at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-sm text-slate-500">
              {queue.loading ? 'Loading…' : 'Nothing waiting. 🎉'}
            </p>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white">
          <h2 className="border-b border-slate-100 px-5 py-3 font-bold">Recent activity</h2>
          {stats.data && stats.data.recent_activity.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">No admin or user activity recorded yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {(stats.data?.recent_activity ?? []).map((entry) => (
                <li key={entry.id} className="flex justify-between gap-3 px-5 py-2.5 text-sm">
                  <span className="truncate">{activityText(entry)}</span>
                  <span className="flex-none text-xs text-slate-400">{timeAgo(entry.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
