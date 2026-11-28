import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { adminApi } from '../../api/endpoints';
import { parseApiError } from '../../api/errors';
import { Badge, StatusBadge } from '../../components/common/Badge';
import Button from '../../components/common/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/common/Feedback';
import { Textarea } from '../../components/common/Field';
import { Modal } from '../../components/common/Modal';
import { PageHeader, Pagination, Tabs } from '../../components/common/Navigation';
import { useToast } from '../../context/ToastContext';
import { useFetch } from '../../hooks/useFetch';
import { noteSchema } from '../../schemas/report';
import { formatDate, timeAgo } from '../../utils/format';

const TABS = [
  { value: 'open', label: 'Open' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];
const TONE = { open: 'amber', resolved: 'emerald', dismissed: 'gray' };

function CloseReportDialog({ report, action, onDone, onClose }) {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(noteSchema), defaultValues: { note: '' } });
  const resolve = action === 'resolve';
  const onSubmit = async ({ note }) => {
    try {
      const updated = await (resolve ? adminApi.resolveReport : adminApi.dismissReport)(report.id, note);
      toast.success(resolve ? 'Report resolved.' : 'Report dismissed.');
      onDone(updated);
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };
  return (
    <Modal
      open
      title={resolve ? 'Resolve report' : 'Dismiss report'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="close-report"
            variant={resolve ? 'success' : 'primary'}
            loading={isSubmitting}
          >
            {resolve ? 'Resolve' : 'Dismiss'}
          </Button>
        </>
      }
    >
      <form id="close-report" noValidate onSubmit={handleSubmit(onSubmit)}>
        <p className="mb-3 text-sm text-slate-600">
          {resolve
            ? 'Use this when you took action (for example hid or removed the listing).'
            : 'Use this when the listing is fine.'}
        </p>
        <Textarea label="Note" required rows={3} error={errors.note?.message} {...register('note')} />
      </form>
    </Modal>
  );
}

/** Reports queue (spec ADM-07). */
export default function AdminReportsPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || 'open';
  const page = Number(params.get('page')) || 1;
  const [closing, setClosing] = useState(null); // { report, action }
  const { data, loading, error, refetch } = useFetch(
    () => adminApi.reports({ status, page }),
    [status, page],
  );

  return (
    <div>
      <PageHeader
        title="Reports"
        subtitle={status === 'open' ? 'Oldest first. Open the listing to hide or remove it.' : undefined}
      />
      <Tabs label="Report status" tabs={TABS} value={status} onChange={(v) => setParams({ status: v })} />
      <div className="mt-5">
        {loading && !data ? (
          <Skeleton className="h-48 w-full" />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.count === 0 ? (
          <EmptyState title={status === 'open' ? 'No open reports. 🎉' : 'Nothing here yet.'} />
        ) : (
          <>
            <ul className="space-y-3">
              {data.results.map((r) => (
                <li key={r.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <Badge tone={TONE[r.status]}>{TABS.find((t) => t.value === r.status)?.label}</Badge>
                        <span className="font-bold">{r.reason_label}</span>
                        <span className="text-xs text-slate-500">
                          · {timeAgo(r.created_at)} by {r.reporter_email}
                        </span>
                      </p>
                      <p className="mt-1 text-sm">
                        <Link
                          to={`/admin/listings/${r.car_id}`}
                          className="font-semibold text-blue-700 hover:underline"
                        >
                          {r.car_title}
                        </Link>{' '}
                        <StatusBadge status={r.car_status} />
                      </p>
                      {r.details && (
                        <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">
                          “{r.details}”
                        </p>
                      )}
                      {r.resolution_note && (
                        <p className="mt-2 text-xs text-slate-500">
                          {r.status === 'resolved' ? 'Resolved' : 'Dismissed'} by {r.resolved_by_email} on{' '}
                          {formatDate(r.resolved_at)}: {r.resolution_note}
                        </p>
                      )}
                    </div>
                    {r.status === 'open' && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() => setClosing({ report: r, action: 'resolve' })}
                        >
                          Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setClosing({ report: r, action: 'dismiss' })}
                        >
                          Dismiss
                        </Button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <Pagination
              page={page}
              count={data.count}
              pageSize={20}
              onChange={(p) => setParams({ status, page: String(p) })}
            />
          </>
        )}
      </div>
      {closing && (
        <CloseReportDialog
          report={closing.report}
          action={closing.action}
          onClose={() => setClosing(null)}
          onDone={() => {
            setClosing(null);
            refetch();
          }}
        />
      )}
    </div>
  );
}
