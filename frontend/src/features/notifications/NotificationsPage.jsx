import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { notificationsApi } from '../../api/endpoints';
import Button from '../../components/common/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/common/Feedback';
import { PageHeader, Pagination } from '../../components/common/Navigation';
import { useFetch } from '../../hooks/useFetch';
import { timeAgo } from '../../utils/format';

const ICONS = {
  enquiry_new: '✉',
  message_new: '💬',
  listing_approved: '✓',
  listing_rejected: '!',
  price_drop: '↓',
};

export default function NotificationsPage() {
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const { data, loading, error, refetch, setData } = useFetch(() => notificationsApi.list({ page }), [page]);
  const unread = data?.results.some((n) => !n.is_read);

  const markAll = async () => {
    await notificationsApi.markAllRead();
    setData((d) => ({ ...d, results: d.results.map((n) => ({ ...n, is_read: true })) }));
  };

  const open = (n) => {
    if (!n.is_read) notificationsApi.markRead(n.id).catch(() => {});
    if (n.link) navigate(n.link);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Notifications"
        actions={
          unread && (
            <Button variant="secondary" size="sm" onClick={markAll}>
              Mark all read
            </Button>
          )
        }
      />
      {loading && !data ? (
        <Skeleton className="h-64 w-full" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.count === 0 ? (
        <EmptyState
          title="No notifications yet."
          message="We’ll let you know about enquiries, messages and your listings here."
        />
      ) : (
        <>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {data.results.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => open(n)}
                  className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50 ${n.is_read ? '' : 'bg-sky-50/70'}`}
                >
                  <span
                    className="grid h-8 w-8 flex-none place-items-center rounded-full bg-ink text-sm text-white"
                    aria-hidden
                  >
                    {ICONS[n.type] ?? '•'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">
                      {n.title} {!n.is_read && <span className="sr-only">(unread)</span>}
                    </span>
                    <span className="block text-xs text-slate-500">{n.body}</span>
                  </span>
                  <span className="flex-none text-[11px] text-slate-400">{timeAgo(n.updated_at)}</span>
                </button>
              </li>
            ))}
          </ul>
          <Pagination page={page} count={data.count} pageSize={20} onChange={setPage} />
        </>
      )}
    </div>
  );
}
