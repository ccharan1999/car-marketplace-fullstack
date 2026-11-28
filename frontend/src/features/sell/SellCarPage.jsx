import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { carsApi, usersApi } from '../../api/endpoints';
import { parseApiError } from '../../api/errors';
import { StatusBadge } from '../../components/common/Badge';
import Button from '../../components/common/Button';
import { Alert, ErrorState, Spinner } from '../../components/common/Feedback';
import { ConfirmDialog } from '../../components/common/Modal';
import { useToast } from '../../context/ToastContext';
import { useMeta } from '../../hooks/useCatalog';
import { useFetch } from '../../hooks/useFetch';
import { STEP_SCHEMAS, toPayload } from '../../schemas/car';
import { REVIEWED_STATUSES } from '../../utils/constants';
import { defaultsFor, firstIncompleteStep, STEP_OF_FIELD, STEPS } from './wizard';
import { formatKm, formatPrice, labelOf, ownerLabel } from '../../utils/format';
import PhotoUploader from './PhotoUploader';
import StepForm, { WizardFooter } from './StepForm';
import { ConditionFields, ConfirmAccurate, FeatureFields, PriceFields, VehicleFields } from './steps';

function Stepper({ step, onJump, maxReachable }) {
  return (
    <ol className="mb-8 grid grid-cols-6 gap-1" aria-label="Progress">
      {STEPS.map((name, i) => {
        const state = i < step ? 'done' : i === step ? 'current' : 'todo';
        return (
          <li key={name}>
            <button
              type="button"
              disabled={i > maxReachable}
              onClick={() => onJump(i)}
              aria-current={state === 'current' ? 'step' : undefined}
              className="group w-full text-left disabled:cursor-not-allowed"
            >
              <span className={`block h-1.5 rounded-full ${state === 'todo' ? 'bg-slate-200' : 'bg-ink'}`} />
              <span
                className={`mt-2 hidden text-xs font-semibold sm:block ${state === 'current' ? 'text-ink' : 'text-slate-500'}`}
              >
                {i + 1}. {name}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function DraftsBanner() {
  const { data } = useFetch(() => usersApi.myListings({ status: 'draft' }), []);
  if (!data?.count) return null;
  return (
    <div className="mb-6">
      <Alert tone="info">
        <p className="font-semibold">
          You have {data.count} unfinished draft{data.count > 1 ? 's' : ''}.
        </p>
        <ul className="mt-1 space-y-0.5">
          {data.results.slice(0, 3).map((car) => (
            <li key={car.id}>
              <Link to={`/sell-car/${car.id}`} className="font-semibold text-blue-700 hover:underline">
                Continue {car.title} ({car.manufacture_year}) →
              </Link>
            </li>
          ))}
        </ul>
      </Alert>
    </div>
  );
}

function Review({ car, meta, onEdit }) {
  const sections = [
    [
      0,
      'Vehicle',
      [
        ['Car', car.title],
        ['Manufacture year', car.manufacture_year],
        ['Registration year', car.registration_year],
      ],
    ],
    [
      1,
      'Condition',
      [
        ['Kilometres', formatKm(car.km_driven)],
        ['Fuel', labelOf(meta?.fuels, car.fuel)],
        ['Transmission', labelOf(meta?.transmissions, car.transmission)],
        ['Owners', ownerLabel(car.owners)],
        ['Engine', car.engine_cc ? `${car.engine_cc} cc` : '—'],
        ['Colour', car.color],
        ['City', car.city],
      ],
    ],
    [
      2,
      'Features',
      [
        ['Features', (car.features ?? []).map((f) => labelOf(meta?.features, f)).join(', ') || '—'],
        ['Service history', labelOf(meta?.service_history, car.service_history)],
        ['Description', car.description],
      ],
    ],
    [3, 'Photos', [['Photos', `${car.images?.length ?? 0} uploaded`]]],
    [4, 'Price', [['Asking price', formatPrice(car.price)]]],
  ];
  return (
    <div className="space-y-4">
      {sections.map(([step, title, rows]) => (
        <section key={title} className="rounded-lg border border-slate-200 p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-bold">{title}</h3>
            <button
              type="button"
              className="text-xs font-semibold text-blue-700 hover:underline"
              onClick={() => onEdit(step)}
            >
              Edit
            </button>
          </div>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {rows.map(([label, value]) => (
              <div
                key={label}
                className={label === 'Description' || label === 'Features' ? 'sm:col-span-2' : ''}
              >
                <dt className="inline text-slate-500">{label}: </dt>
                <dd className="inline font-medium">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      {car.images?.length > 0 && (
        <div className="flex gap-2 overflow-x-auto">
          {car.images.map((img) => (
            <img
              key={img.id}
              src={img.thumbnail}
              alt=""
              className="h-16 w-24 flex-none rounded object-cover"
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SellCarWizard() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const meta = useMeta();
  const [car, setCar] = useState(null);
  const [loadState, setLoadState] = useState({ loading: Boolean(id), error: null });
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmAccurate, setConfirmAccurate] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [editWarning, setEditWarning] = useState(null); // { resolve }
  const [reloadKey, setReloadKey] = useState(0);
  const acknowledged = useRef(false);

  // Load the listing named in the URL unless it is already in state (a draft created on this page).
  // The route wrapper below remounts this component when switching to another listing or to "new".
  useEffect(() => {
    if (!id || car?.id === Number(id)) return undefined;
    let alive = true;
    carsApi
      .get(id)
      .then((loaded) => {
        if (!alive) return;
        setCar(loaded);
        setStep(firstIncompleteStep(loaded));
        setLoadState({ loading: false, error: null });
      })
      .catch((err) => alive && setLoadState({ loading: false, error: parseApiError(err) }));
    return () => {
      alive = false;
    };
    // Re-run only when the URL id changes or on an explicit retry; see comment above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, reloadKey]);

  const retry = () => {
    setLoadState({ loading: true, error: null });
    setReloadKey((k) => k + 1);
  };

  /** Warn once before the first change to an approved/rejected listing (spec SEL-07). */
  const confirmChange = () => {
    if (!car || acknowledged.current || !REVIEWED_STATUSES.includes(car.status)) return Promise.resolve(true);
    return new Promise((resolve) => setEditWarning({ resolve }));
  };
  const closeWarning = (ok) => {
    if (ok) acknowledged.current = true;
    editWarning?.resolve(ok);
    setEditWarning(null);
  };

  const goTo = (next) => {
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveStep = async (stepIndex, values, intent, isDirty) => {
    if (car && !isDirty) {
      // Nothing changed on this step: don't save (and don't trigger a re-review).
      if (intent === 'continue') goTo(stepIndex + 1);
      else toast.info('No changes to save.');
      return null;
    }
    const payload = toPayload(stepIndex, values);
    if (car && !(await confirmChange())) return null;
    setBusy(true);
    try {
      let saved;
      if (!car) {
        saved = await carsApi.create(payload);
        setCar(saved);
        navigate(`/sell-car/${saved.id}`, { replace: true });
      } else {
        saved = await carsApi.update(car.id, payload);
        setCar(saved);
      }
      if (intent === 'continue') goTo(stepIndex + 1);
      else toast.success(saved.status === 'draft' ? 'Draft saved.' : 'Changes saved and sent for review.');
      return null;
    } catch (err) {
      const parsed = parseApiError(err);
      if (!Object.keys(parsed.fields).length) toast.error(parsed.message);
      return parsed;
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (['active', 'inactive'].includes(car.status)) {
      toast.info('No changes were made to this listing.');
      navigate('/my-listings');
      return;
    }
    setBusy(true);
    try {
      if (['draft', 'rejected'].includes(car.status)) setCar(await carsApi.submit(car.id));
      setSubmitted(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      const parsed = parseApiError(err);
      const fields = Object.keys(parsed.fields);
      if (fields.length) {
        const target = Math.min(...fields.map((f) => STEP_OF_FIELD[f] ?? 5));
        toast.error(`Please complete: ${fields.join(', ').replaceAll('_', ' ')}.`);
        goTo(target);
      } else {
        toast.error(parsed.message);
      }
    } finally {
      setBusy(false);
    }
  };

  if (loadState.loading) return <Spinner />;
  if (loadState.error) {
    return loadState.error.status === 404 ? (
      <ErrorState title="Listing not found." error={{ message: 'It may have been deleted.' }} />
    ) : (
      <ErrorState error={loadState.error} onRetry={retry} />
    );
  }
  if (car && !car.is_owner) return <ErrorState title="You can only edit your own listings." />;
  if (car?.status === 'sold') {
    return (
      <Alert tone="info">
        This car is marked as sold, so it can no longer be edited.{' '}
        <Link className="font-semibold underline" to="/my-listings">
          Back to My listings
        </Link>
      </Alert>
    );
  }

  if (submitted) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-3xl" aria-hidden>
          ✓
        </p>
        <h1 className="mt-2 text-2xl font-extrabold">Your listing has been submitted for review</h1>
        <p className="mt-2 text-sm text-slate-500">
          An admin will check it shortly. You’ll see it go live in My listings once it’s approved.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button to="/my-listings">Go to My listings</Button>
          <Button variant="secondary" onClick={() => navigate('/sell-car')}>
            Sell another car
          </Button>
        </div>
      </div>
    );
  }

  const isEdit = car && car.status !== 'draft';
  const saveLabel = isEdit ? 'Save changes' : 'Save draft';
  const maxReachable = car ? (car.status === 'draft' ? Math.max(step, firstIncompleteStep(car)) : 5) : 0;
  const back = step > 0 ? () => goTo(step - 1) : undefined;

  return (
    <div className="mx-auto max-w-3xl">
      {!id && <DraftsBanner />}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            {isEdit ? 'Edit your listing' : 'Sell your car'}
          </h1>
          <p className="text-sm text-slate-500">
            Step {step + 1} of {STEPS.length}: {STEPS[step]}
          </p>
        </div>
        {car && <StatusBadge status={car.status} />}
      </div>
      {car && REVIEWED_STATUSES.includes(car.status) && (
        <div className="mb-6">
          <Alert tone={car.status === 'rejected' ? 'error' : 'warning'}>
            {car.status === 'rejected' && car.reject_reason ? (
              <p className="mb-1">
                <strong>Admin feedback:</strong> {car.reject_reason}
              </p>
            ) : null}
            Saving any change sends this listing back for admin review
            {car.status === 'active' ? ' and hides it from buyers until approved' : ''}.
          </Alert>
        </div>
      )}

      <Stepper step={step} onJump={goTo} maxReachable={maxReachable} />

      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        {[0, 1, 2, 4].includes(step) && (
          <StepForm
            key={`${step}-${car?.id ?? 'new'}`}
            schema={STEP_SCHEMAS[step]}
            defaultValues={defaultsFor(step, car)}
            onSave={(values, intent, isDirty) => saveStep(step, values, intent, isDirty)}
            onBack={back}
            saveLabel={saveLabel}
            busy={busy}
          >
            {(form) =>
              step === 0 ? (
                <VehicleFields form={form} />
              ) : step === 1 ? (
                <ConditionFields form={form} meta={meta} />
              ) : step === 2 ? (
                <FeatureFields form={form} meta={meta} />
              ) : (
                <PriceFields form={form} />
              )
            }
          </StepForm>
        )}

        {step === 3 && car && (
          <>
            <PhotoUploader car={car} onChange={setCar} beforeChange={confirmChange} />
            <WizardFooter
              onBack={back}
              busy={busy}
              continueDisabled={!car.images?.length}
              onContinue={() => goTo(4)}
              continueLabel={car.images?.length ? 'Continue' : 'Add at least one photo'}
            />
          </>
        )}

        {step === 5 && car && (
          <>
            <Review car={car} meta={meta} onEdit={goTo} />
            <div className="mt-6">
              <ConfirmAccurate checked={confirmAccurate} onChange={setConfirmAccurate} />
            </div>
            <WizardFooter
              onBack={back}
              busy={busy}
              onContinue={submit}
              continueDisabled={!confirmAccurate}
              continueLabel={['draft', 'rejected'].includes(car.status) ? 'Submit for review' : 'Done'}
            />
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(editWarning)}
        title="Send for review again?"
        message="Saving this change sends the listing back for admin review. It will be hidden from buyers until it is approved again."
        confirmLabel="Save and send for review"
        onConfirm={() => closeWarning(true)}
        onClose={() => closeWarning(false)}
      />
    </div>
  );
}

/**
 * Route element for /sell-car and /sell-car/:id. Creating a draft moves the URL from /sell-car to
 * /sell-car/:id and must keep the wizard's state; opening "new" or a different listing starts fresh.
 */
export default function SellCarPage() {
  const { id } = useParams();
  const [session, setSession] = useState({ id, key: 0 });
  if (id !== session.id) {
    // Adjusting state during render (React docs pattern) — no effect needed.
    const continuesNewDraft = !session.id && id;
    setSession({ id, key: continuesNewDraft ? session.key : session.key + 1 });
  }
  return <SellCarWizard key={session.key} />;
}
