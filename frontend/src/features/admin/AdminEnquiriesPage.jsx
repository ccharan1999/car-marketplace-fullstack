import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { adminApi } from '../../api/endpoints';
import { Badge } from '../../components/common/Badge';
import ExportButton from '../../components/common/ExportButton';
import { EmptyState, ErrorState, Skeleton, Spinner } from '../../components/common/Feedback';
import { PageHeader, Pagination } from '../../components/common/Navigation';
import { useDebounce } from '../../hooks/useDebounce';
import { useFetch } from '../../hooks/useFetch';
import { formatDate, timeAgo } from '../../utils/format';

/** Read-only list of all conversations (spec ADM-06). */
export default function AdminEnquiriesPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const query = useDebounce(search, 400);
  const status = params.get('status') ?? '';
  const page = Number(params.get('page')) || 1;
  const filters = { ...(query && { search: query }), ...(status && { status }) };
  const { data, loading, error, refetch } = useFetch(
    () => adminApi.enquiries({ ...filters, page }),
    [query, status, page],
  );

  return (
    <div>
      <PageHeader
        title="Enquiries"
        subtitle="All buyer–seller conversations (read-only)."
        actions={<ExportButton resource="enquiries" params={filters} />}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <label htmlFor="enq-search" className="sr-only">
          Search enquiries
        </label>
        <input
          id="enq-search"
          type="search"
          placeholder="Search car, buyer or seller email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-xs rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">Any status</option>
          <option value="open">Open</option>
          <option value="closed">Closed</option>
        </select>
      </div>
      {loading && !data ? (
        <Skeleton className="h-48 w-full" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.count === 0 ? (
        <EmptyState title="No enquiries found." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Car</th>
                  <th className="px-4 py-3">Buyer</th>
                  <th className="px-4 py-3">Seller</th>
                  <th className="px-4 py-3">Messages</th>
                  <th className="px-4 py-3">Last message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link to={`/admin/enquiries/${e.id}`} className="font-semibold hover:underline">
                        {e.car_title}
                      </Link>{' '}
                      {e.status === 'closed' && <Badge tone="gray">Closed</Badge>}
                    </td>
                    <td className="px-4 py-3 text-xs">{e.buyer_email}</td>
                    <td className="px-4 py-3 text-xs">{e.seller_email}</td>
                    <td className="px-4 py-3">{e.message_count}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{timeAgo(e.last_message_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            count={data.count}
            pageSize={20}
            onChange={(p) => setParams({ ...(status && { status }), page: String(p) })}
          />
        </>
      )}
    </div>
  );
}

export function AdminEnquiryDetailPage() {
  const { id } = useParams();
  const { data: enq, loading, error, refetch } = useFetch(() => adminApi.enquiry(id), [id]);
  if (loading && !enq) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  return (
    <div className="max-w-3xl">
      <Link to="/admin/enquiries" className="text-xs font-semibold text-slate-500 hover:text-ink">
        ← Enquiries
      </Link>
      <PageHeader
        title={enq.car_title}
        subtitle={`Buyer ${enq.buyer_email} · Seller ${enq.seller_email} · started ${formatDate(enq.created_at)}`}
        actions={
          <Link
            to={`/admin/listings/${enq.car_id}`}
            className="text-sm font-semibold text-blue-700 hover:underline"
          >
            View listing →
          </Link>
        }
      />
      <ol className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        {enq.messages.map((m) => {
          const fromBuyer = m.sender_email === enq.buyer_email;
          return (
            <li key={m.id} className={`flex ${fromBuyer ? 'justify-start' : 'justify-end'}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${fromBuyer ? 'bg-slate-100' : 'bg-sky-100'}`}
              >
                <p className="text-[11px] font-semibold text-slate-500">
                  {fromBuyer ? 'Buyer' : 'Seller'} · {timeAgo(m.created_at)}
                </p>
                <p className="whitespace-pre-line">{m.body}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
