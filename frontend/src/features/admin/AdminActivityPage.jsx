import { useState } from 'react';
import { adminApi } from '../../api/endpoints';
import ExportButton from '../../components/common/ExportButton';
import { EmptyState, ErrorState, Skeleton } from '../../components/common/Feedback';
import { PageHeader, Pagination } from '../../components/common/Navigation';
import { useDebounce } from '../../hooks/useDebounce';
import { useFetch } from '../../hooks/useFetch';
import { activityText } from './adminHelpers';

const ACTION_GROUPS = [
  ['', 'All actions'],
  ['listing.', 'Listings'],
  ['user.', 'Users'],
  ['report.', 'Reports'],
  ['enquiry.', 'Enquiries'],
  ['brand.', 'Brands'],
  ['model.', 'Models'],
];

const control = 'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm';

/** Read-only audit trail with filters and CSV export (spec ADM-09, ADM-10). */
export default function AdminActivityPage() {
  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [page, setPage] = useState(1);
  const actorQuery = useDebounce(actor, 400);
  const filters = {
    ...(actorQuery && { actor: actorQuery }),
    ...(action && { action }),
    ...(range.from && { from: range.from }),
    ...(range.to && { to: range.to }),
  };
  const key = JSON.stringify(filters);
  const { data, loading, error, refetch } = useFetch(
    () => adminApi.activity({ ...filters, page }),
    [key, page],
  );
  const set = (fn) => {
    fn();
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="Activity log"
        subtitle="Every admin action and key user action."
        actions={<ExportButton resource="activity" params={filters} />}
      />
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <input
          aria-label="Actor email"
          type="search"
          placeholder="Actor email…"
          value={actor}
          className={`${control} w-56`}
          onChange={(e) => set(() => setActor(e.target.value))}
        />
        <select
          aria-label="Action type"
          value={action}
          className={control}
          onChange={(e) => set(() => setAction(e.target.value))}
        >
          {ACTION_GROUPS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <label className="text-xs font-semibold text-slate-600">
          From
          <input
            type="date"
            value={range.from}
            className={`${control} ml-1`}
            onChange={(e) => set(() => setRange((r) => ({ ...r, from: e.target.value })))}
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          To
          <input
            type="date"
            value={range.to}
            className={`${control} ml-1`}
            onChange={(e) => set(() => setRange((r) => ({ ...r, to: e.target.value })))}
          />
        </label>
      </div>
      {loading && !data ? (
        <Skeleton className="h-64 w-full" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.count === 0 ? (
        <EmptyState title="No activity matches these filters." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">What happened</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((a) => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">
                      {new Date(a.created_at).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-2.5">{activityText(a)}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">
                      {Object.entries(a.meta ?? {})
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(' · ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} count={data.count} pageSize={20} onChange={setPage} />
        </>
      )}
    </div>
  );
}
