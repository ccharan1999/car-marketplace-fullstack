import { Link, useSearchParams } from 'react-router-dom';
import { enquiriesApi } from '../../api/endpoints';
import { CarImage } from '../../components/car/CarCard';
import { Badge } from '../../components/common/Badge';
import { EmptyState, ErrorState, Skeleton } from '../../components/common/Feedback';
import { PageHeader, Pagination, Tabs } from '../../components/common/Navigation';
import { useFetch } from '../../hooks/useFetch';
import { usePolling } from '../../hooks/usePolling';
import { formatPrice, timeAgo } from '../../utils/format';

export default function EnquiriesPage() {
  const [params, setParams] = useSearchParams();
  const box = params.get('box') === 'received' ? 'received' : 'sent';
  const page = Number(params.get('page')) || 1;
  const { data, loading, error, refetch } = useFetch(() => enquiriesApi.list(box, { page }), [box, page]);
  usePolling(refetch, 30000);

  return (
    <div>
      <PageHeader title="My enquiries" subtitle="Conversations with buyers and sellers." />
      <Tabs
        label="Enquiry box"
        value={box}
        onChange={(v) => setParams({ box: v })}
        tabs={[
          { value: 'sent', label: 'Sent (buying)' },
          { value: 'received', label: 'Received (selling)' },
        ]}
      />
      <div className="mt-5">
        {loading && !data ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.count === 0 ? (
          <EmptyState
            title={
              box === 'sent' ? 'You haven’t contacted any sellers yet.' : 'No enquiries on your cars yet.'
            }
            message={
              box === 'sent'
                ? 'Open a car and use “Contact seller” to start a conversation.'
                : 'When buyers contact you, their messages appear here.'
            }
          />
        ) : (
          <>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {data.results.map((enq) => (
                <li key={enq.id}>
                  <Link
                    to={`/my-enquiries/${enq.id}`}
                    className="flex items-center gap-4 p-4 hover:bg-slate-50"
                  >
                    <div className="h-14 w-20 flex-none overflow-hidden rounded-md">
                      <CarImage src={enq.car.primary_image} alt="" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-bold">{enq.car.title}</p>
                        {enq.status === 'closed' && <Badge tone="gray">Closed</Badge>}
                      </div>
                      <p className="text-xs text-slate-500">
                        {box === 'sent' ? 'Seller' : 'Buyer'}: {enq.other_party.first_name} ·{' '}
                        {formatPrice(enq.car.price)}
                      </p>
                      <p
                        className={`mt-0.5 truncate text-sm ${enq.unread_count ? 'font-semibold text-ink' : 'text-slate-500'}`}
                      >
                        {enq.last_message}
                      </p>
                    </div>
                    <div className="flex flex-none flex-col items-end gap-1">
                      <span className="text-[11px] text-slate-400">{timeAgo(enq.last_message_at)}</span>
                      {enq.unread_count > 0 && (
                        <span
                          className="rounded-full bg-blue-600 px-2 py-0.5 text-[11px] font-bold text-white"
                          aria-label={`${enq.unread_count} unread`}
                        >
                          {enq.unread_count}
                        </span>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination
              page={page}
              count={data.count}
              pageSize={20}
              onChange={(p) => setParams({ box, page: String(p) })}
            />
          </>
        )}
      </div>
    </div>
  );
}
