import { REVIEWED_STATUSES } from '../../utils/constants';

/** Pure helpers for the sell wizard (no React). */
export const STEPS = ['Vehicle', 'Condition', 'Features', 'Photos', 'Price', 'Review'];

export const STEP_OF_FIELD = {
  model_id: 0,
  variant: 0,
  manufacture_year: 0,
  registration_year: 0,
  km_driven: 1,
  fuel: 1,
  transmission: 1,
  owners: 1,
  engine_cc: 1,
  color: 1,
  city: 1,
  features: 2,
  service_history: 2,
  description: 2,
  images: 3,
  price: 4,
};

const str = (v) => (v === null || v === undefined ? '' : String(v));

export function defaultsFor(step, car) {
  const c = car ?? {};
  switch (step) {
    case 0:
      return {
        brand_id: str(c.brand_id),
        model_id: str(c.model_id),
        variant: c.variant ?? '',
        manufacture_year: str(c.manufacture_year),
        registration_year: str(c.registration_year),
      };
    case 1:
      return {
        km_driven: str(c.km_driven),
        fuel: c.fuel ?? '',
        transmission: c.transmission ?? '',
        owners: str(c.owners),
        engine_cc: str(c.engine_cc),
        color: c.color ?? '',
        city: c.city ?? '',
      };
    case 2:
      return {
        features: c.features ?? [],
        service_history: c.service_history ?? '',
        description: c.description ?? '',
      };
    case 4:
      return { price: str(c.price) };
    default:
      return {};
  }
}

/** Where to resume a draft: the first step that still has missing data. */
export function firstIncompleteStep(car) {
  if (!car) return 0;
  if (!REVIEWED_STATUSES.includes(car.status) && car.status !== 'pending') {
    if (car.km_driven === null || !car.fuel || !car.city) return 1;
    if (!car.features?.length || !car.description) return 2;
    if (!car.images?.length) return 3;
    if (!car.price) return 4;
    return 5;
  }
  return 0;
}
