import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { carsApi } from '../../api/endpoints';
import { CarGrid } from '../../components/car/CarCard';
import CompareButton from '../../components/car/CompareButton';
import FavoriteButton from '../../components/car/FavoriteButton';
import { Badge, StatusBadge } from '../../components/common/Badge';
import Button from '../../components/common/Button';
import { Alert, EmptyState, ErrorState, Spinner } from '../../components/common/Feedback';
import { useAuth } from '../../context/AuthContext';
import { useFetch } from '../../hooks/useFetch';
import { useMeta } from '../../hooks/useCatalog';
import { CAR_STATUS } from '../../utils/constants';
import { formatDate, formatKm, formatPrice, formatPriceShort, labelOf, ownerLabel } from '../../utils/format';
import CarGallery from './CarGallery';
import ContactSellerDialog from './ContactSellerDialog';
import ReportDialog from './ReportDialog';

function Specs({ car, meta }) {
  const rows = [
    ['Manufacture year', car.manufacture_year],
    ['Registration year', car.registration_year],
    ['Kilometres', formatKm(car.km_driven)],
    ['Fuel', labelOf(meta?.fuels, car.fuel)],
    ['Transmission', labelOf(meta?.transmissions, car.transmission)],
    ['Owners', ownerLabel(car.owners)],
    ['Engine', car.engine_cc ? `${car.engine_cc} cc` : car.fuel === 'electric' ? 'Electric' : '—'],
    ['Body type', labelOf(meta?.body_types, car.body_type)],
    ['Colour', car.color || '—'],
    ['City', car.city || '—'],
    ['Service history', labelOf(meta?.service_history, car.service_history)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-slate-500">{label}</dt>
          <dd className="text-sm font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SellerCard({ car, onContact }) {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const contact = car.seller_contact;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Seller</p>
      <p className="mt-1 text-base font-bold">{car.seller.first_name}</p>
      <p className="text-xs text-slate-500">
        {car.seller.city} · Member since {formatDate(car.seller.member_since)}
      </p>
      {contact ? (
        <dl className="mt-4 space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
          <div>
            <dt className="inline text-slate-500">Phone: </dt>
            <dd className="inline font-semibold">
              <a href={`tel:${contact.phone}`}>{contact.phone}</a>
            </dd>
          </div>
          <div>
            <dt className="inline text-slate-500">Email: </dt>
            <dd className="inline font-semibold">
              <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </dd>
          </div>
        </dl>
      ) : (
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
          Send an enquiry to see the seller’s phone and email.
        </p>
      )}
      {!car.is_owner &&
        !isAdmin &&
        (car.my_enquiry_id ? (
          <Button block className="mt-4" onClick={() => navigate(`/my-enquiries/${car.my_enquiry_id}`)}>
            Open conversation
          </Button>
        ) : (
          <Button block className="mt-4" onClick={onContact} disabled={car.status !== 'active'}>
            Contact seller
          </Button>
        ))}
    </div>
  );
}

export default function CarDetailPage() {
  const { id } = useParams();
  const meta = useMeta();
  const [contactOpen, setContactOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const { isAdmin } = useAuth();
  const { data: car, loading, error, refetch } = useFetch(() => carsApi.get(id), [id]);
  const similar = useFetch(() => carsApi.similar(id), [id], { enabled: Boolean(car?.status === 'active') });

  if (loading && !car) return <Spinner />;
  if (error?.status === 404) {
    return (
      <EmptyState
        title="This car is no longer available."
        message="It may have been sold or removed by the seller."
        action={<Button to="/cars">Browse other cars</Button>}
      />
    );
  }
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const alt = `${car.manufacture_year} ${car.title}`;
  const features = (car.features ?? []).map((f) => labelOf(meta?.features, f));

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-4 text-xs text-slate-500">
        <Link to="/cars" className="hover:text-ink">
          Buy cars
        </Link>{' '}
        / <span>{car.brand}</span> / <span className="text-ink">{car.model}</span>
      </nav>

      {car.is_owner && (
        <div className="mb-5">
          <Alert tone={car.status === 'rejected' ? 'error' : 'info'}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                <strong>This is your listing</strong> · <StatusBadge status={car.status} />{' '}
                {CAR_STATUS[car.status]?.message}
                {car.status === 'rejected' && car.reject_reason && <> Reason: {car.reject_reason}</>}
              </span>
              <Button size="sm" variant="secondary" to="/my-listings">
                Manage listing
              </Button>
            </div>
          </Alert>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <CarGallery images={car.images} alt={alt} />
          <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="mb-4 text-lg font-bold">Specifications</h2>
            <Specs car={car} meta={meta} />
          </section>
          {features.length > 0 && (
            <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="mb-3 text-lg font-bold">Features</h2>
              <ul className="flex flex-wrap gap-2">
                {features.map((f) => (
                  <li key={f}>
                    <Badge tone="slate" className="px-3 py-1 text-xs">
                      {f}
                    </Badge>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="mb-2 text-lg font-bold">Description</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {car.description || '—'}
            </p>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                {car.is_verified && <Badge tone="emerald">Verified Listing</Badge>}
                <h1 className="mt-2 text-xl font-extrabold leading-tight">{car.title}</h1>
                <p className="mt-1 text-xs text-slate-500">
                  {car.manufacture_year} · {formatKm(car.km_driven)} · {labelOf(meta?.fuels, car.fuel)} ·{' '}
                  {car.city}
                </p>
              </div>
              {car.status === 'active' && !car.is_owner && (
                <FavoriteButton carId={car.id} className="border border-slate-200" />
              )}
            </div>
            <p className="mt-4 text-3xl font-extrabold">{formatPrice(car.price)}</p>
            <p className="text-xs text-slate-500">
              {formatPriceShort(car.price)} · {car.views_count} views
            </p>
          </div>
          <SellerCard car={car} onContact={() => setContactOpen(true)} />
          {car.status === 'active' && (
            <div className="flex items-center justify-between gap-3">
              <CompareButton car={car} variant="button" />
              {!car.is_owner && !isAdmin && (
                <button
                  type="button"
                  className="text-xs font-semibold text-slate-500 hover:text-rose-600 hover:underline"
                  onClick={() => setReportOpen(true)}
                >
                  Report listing
                </button>
              )}
            </div>
          )}
        </aside>
      </div>

      {similar.data?.length > 0 && (
        <section className="mt-12" aria-labelledby="similar-heading">
          <h2 id="similar-heading" className="mb-4 text-2xl font-extrabold tracking-tight">
            Similar cars
          </h2>
          <CarGrid cars={similar.data} />
        </section>
      )}

      {reportOpen && <ReportDialog car={car} onClose={() => setReportOpen(false)} />}

      {contactOpen && (
        <ContactSellerDialog
          car={car}
          open
          onClose={() => setContactOpen(false)}
          onSent={() => {
            setContactOpen(false);
            refetch(); // reveals the seller's contact and switches the button to "Open conversation"
          }}
        />
      )}
    </div>
  );
}
