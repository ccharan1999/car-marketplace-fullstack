import { z } from 'zod';

/** Rules mirror the backend serializer (spec §6.4) so users see errors before submitting. */
export const LIMITS = {
  minYear: 1990,
  minPrice: 10_000,
  maxPrice: 5_00_00_000,
  maxKm: 9_99_999,
  minCc: 600,
  maxCc: 8000,
};

const currentYear = () => new Date().getFullYear();

/** Number field from a text/number input: '' → "required" message, otherwise range checked. */
const requiredNumber = (label, min, max, { minMessage, maxMessage } = {}) =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z
      .number({ error: `${label} is required.` })
      .int(`${label} must be a whole number.`)
      .min(min, minMessage ?? `${label} must be at least ${min.toLocaleString('en-IN')}.`)
      .max(max, maxMessage ?? `${label} must be at most ${max.toLocaleString('en-IN')}.`),
  );

const requiredText = (message) => z.string({ error: message }).min(1, message);

export const step1Schema = z
  .object({
    brand_id: requiredText('Choose a brand.'),
    model_id: requiredText('Choose a model.'),
    variant: z
      .string()
      .trim()
      .min(1, 'Enter the variant (e.g. SX, VXi).')
      .max(50, 'Keep it under 50 characters.'),
    manufacture_year: requiredNumber('Manufacture year', LIMITS.minYear, 9999).refine(
      (v) => v <= currentYear(),
      `Year cannot be later than ${currentYear()}.`,
    ),
    registration_year: requiredNumber('Registration year', LIMITS.minYear, 9999).refine(
      (v) => v <= currentYear(),
      `Year cannot be later than ${currentYear()}.`,
    ),
  })
  .superRefine((d, ctx) => {
    if (d.registration_year < d.manufacture_year) {
      ctx.addIssue({
        code: 'custom',
        path: ['registration_year'],
        message: 'Registration year cannot be before the manufacture year.',
      });
    }
  });

export const step2Schema = z
  .object({
    km_driven: requiredNumber('Kilometres driven', 0, LIMITS.maxKm),
    fuel: requiredText('Choose the fuel type.'),
    transmission: requiredText('Choose the transmission.'),
    owners: requiredNumber('Number of owners', 1, 5),
    engine_cc: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
      z.number().optional(),
    ),
    color: requiredText('Choose the colour.'),
    city: requiredText('Choose the city.'),
  })
  .superRefine((d, ctx) => {
    if (d.fuel === 'electric') return;
    if (d.engine_cc === undefined || Number.isNaN(d.engine_cc)) {
      ctx.addIssue({ code: 'custom', path: ['engine_cc'], message: 'Engine capacity is required.' });
    } else if (d.engine_cc < LIMITS.minCc || d.engine_cc > LIMITS.maxCc) {
      ctx.addIssue({
        code: 'custom',
        path: ['engine_cc'],
        message: `Engine capacity must be between ${LIMITS.minCc} and ${LIMITS.maxCc} cc.`,
      });
    }
  });

export const step3Schema = z.object({
  features: z.array(z.string()).min(1, 'Select at least one feature.'),
  service_history: requiredText('Choose the service history.'),
  description: z
    .string()
    .trim()
    .min(30, 'Describe the car in at least 30 characters.')
    .max(2000, 'Keep the description under 2000 characters.'),
});

export const step5Schema = z.object({
  price: requiredNumber('Price', LIMITS.minPrice, LIMITS.maxPrice, {
    minMessage: 'Price must be at least ₹10,000.',
    maxMessage: 'Price must be at most ₹5,00,00,000.',
  }),
});

export const STEP_SCHEMAS = [step1Schema, step2Schema, step3Schema, null, step5Schema, null];

/** A draft only needs Step 1 (spec D12). */
export const draftSchema = step1Schema;

/** Map a step's validated values to the API payload. */
export function toPayload(stepIndex, values) {
  switch (stepIndex) {
    case 0:
      return {
        model_id: Number(values.model_id),
        variant: values.variant.trim(),
        manufacture_year: values.manufacture_year,
        registration_year: values.registration_year,
      };
    case 1:
      return {
        km_driven: values.km_driven,
        fuel: values.fuel,
        transmission: values.transmission,
        owners: values.owners,
        engine_cc: values.fuel === 'electric' ? null : values.engine_cc,
        color: values.color,
        city: values.city,
      };
    case 2:
      return {
        features: values.features,
        service_history: values.service_history,
        description: values.description.trim(),
      };
    case 4:
      return { price: values.price };
    default:
      return {};
  }
}
