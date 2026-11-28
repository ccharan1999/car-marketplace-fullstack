import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { adminApi } from '../../api/endpoints';
import { parseApiError } from '../../api/errors';
import { Badge, StatusBadge } from '../../components/common/Badge';
import Button from '../../components/common/Button';
import { Alert, ErrorState, Spinner } from '../../components/common/Feedback';
import { ConfirmDialog, ReasonDialog } from '../../components/common/Modal';
import { useToast } from '../../context/ToastContext';
import { useMeta } from '../../hooks/useCatalog';
import { useFetch } from '../../hooks/useFetch';
import { moderationActions } from './adminHelpers';
import { formatDate, formatKm, formatPrice, labelOf, ownerLabel } from '../../utils/format';
import CarGallery from '../cars/CarGallery';

const ACTIONS = {
  approve: {
    label: 'Approve',
    tone: 'success',
    confirm: { title: 'Approve this listing?', message: 'It will go live and the seller will be notified.' },
    run: (id) => adminApi.approve(id),
    done: 'Listing approved and live.',
  },
  reject: {
    label: 'Reject',
    tone: 'danger',
    reason: { title: 'Reject listing', message: 'Tell the seller what to change.' },
    run: (id, r) => adminApi.reject(id, r),
    done: 'Listing rejected. The seller was notified.',
  },
  deactivate: {
    label: 'Deactivate',
    tone: 'secondary',
    reason: { title: 'Hide listing', message: 'The listing will be hidden from buyers.' },
    run: (id, r) => adminApi.deactivate(id, r),
    done: 'Listing hidden.',
  },
  remove: {
    label: 'Remove',
    tone: 'danger',
    reason: { title: 'Remove listing', message: 'The listing will be deleted from the marketplace.' },
    run: (id, r) => adminApi.removeCar(id, r),
    done: 'Listing removed.',
  },
  feature: {
    label: 'Toggle featured',
    tone: 'secondary',
    confirm: { title: 'Change featured status?', message: 'Featured cars appear on the home page.' },
    run: (id) => adminApi.toggleFeatured(id),
    done: 'Featured status updated.',
  },
};

export default function AdminListingDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const meta = useMeta();
  const { data: car, loading, error, refetch, setData } = useFetch(() => adminApi.car(id), [id]);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async (key, reason) => {
    setBusy(true);
    try {
      setData(await ACTIONS[key].run(car.id, reason));
      toast.success(ACTIONS[key].done);
      setOpen(null);
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !car) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const specs = [
    ['Variant', car.variant],
    ['Manufacture / registration', `${car.manufacture_year} / ${car.registration_year}`],
    ['Kilometres', formatKm(car.km_driven)],
    ['Fuel', labelOf(meta?.fuels, car.fuel)],
    ['Transmission', labelOf(meta?.transmissions, car.transmission)],
    ['Owners', ownerLabel(car.owners)],
    ['Engine', car.engine_cc ? `${car.engine_cc} cc` : '—'],
    ['Colour', car.color],
    ['City', car.city],
    ['Service history', labelOf(meta?.service_history, car.service_history)],
    ['Features', (car.features ?? []).map((f) => labelOf(meta?.features, f)).join(', ')],
  ];
  const active = open && ACTIONS[open];

  return (
    <div>
      <Link to="/admin/listings" className="text-xs font-semibold text-slate-500 hover:text-ink">
        ← Listings
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">{car.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={car.status} />
            {car.is_featured && <Badge tone="violet">Featured</Badge>}
            {car.is_deleted && <Badge tone="rose">Deleted</Badge>}
            <span className="font-extrabold">{formatPrice(car.price)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {moderationActions(car).map((key) => (
            <Button key={key} variant={ACTIONS[key].tone} onClick={() => setOpen(key)}>
              {key === 'feature' ? (car.is_featured ? 'Unfeature' : 'Feature') : ACTIONS[key].label}
            </Button>
          ))}
        </div>
      </div>

      {car.reject_reason && (
        <div className="mt-4">
          <Alert tone="error">
            <strong>Rejection reason:</strong> {car.reject_reason}
          </Alert>
        </div>
      )}
      {car.admin_note && (
        <div className="mt-4">
          <Alert tone="warning">
            <strong>Admin note:</strong> {car.admin_note}
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <CarGallery images={car.images} alt={car.title} />
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 font-bold">Details</h2>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {specs.map(([label, value]) => (
                <div key={label} className={label === 'Features' ? 'sm:col-span-2' : ''}>
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="font-medium">{value || '—'}</dd>
                </div>
              ))}
            </dl>
            <h3 className="mt-4 text-xs text-slate-500">Description</h3>
            <p className="whitespace-pre-line text-sm">{car.description || '—'}</p>
          </section>
        </div>
        <aside className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-5 text-sm">
            <h2 className="mb-2 font-bold">Seller</h2>
            <p className="font-semibold">{car.seller_name}</p>
            <p className="text-slate-600">{car.seller_email}</p>
            <p className="text-slate-600">{car.seller_contact?.phone}</p>
            <Link
              to={`/admin/users?search=${encodeURIComponent(car.seller_email)}`}
              className="mt-2 inline-block text-xs font-semibold text-blue-700 hover:underline"
            >
              View user →
            </Link>
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-5 text-sm">
            <h2 className="mb-2 font-bold">Timeline</h2>
            <p>Submitted: {formatDate(car.submitted_at)}</p>
            <p>Approved: {formatDate(car.approved_at)}</p>
            <p>Views: {car.views_count}</p>
          </section>
        </aside>
      </div>

      {active?.confirm && (
        <ConfirmDialog
          open
          title={active.confirm.title}
          message={active.confirm.message}
          confirmLabel={active.label}
          tone={active.tone === 'secondary' ? 'primary' : active.tone}
          loading={busy}
          onConfirm={() => run(open)}
          onClose={() => setOpen(null)}
        />
      )}
      {active?.reason && (
        <ReasonDialog
          open
          title={active.reason.title}
          message={active.reason.message}
          confirmLabel={active.label}
          tone={active.tone === 'secondary' ? 'primary' : active.tone}
          loading={busy}
          onConfirm={(reason) => run(open, reason)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
