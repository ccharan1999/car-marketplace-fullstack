import { changePasswordSchema, loginSchema, registerSchema } from './auth';
import { draftSchema, step1Schema, step2Schema, step3Schema, step5Schema, toPayload } from './car';
import { enquirySchema } from './enquiry';

const errorsOf = (schema, data) => {
  const result = schema.safeParse(data);
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.message]));
};

const REGISTER = {
  full_name: 'Arjun Mehta',
  email: 'arjun@example.com',
  phone: '9876543210',
  city: 'Chennai',
  password: 'Passw0rd1',
  confirm_password: 'Passw0rd1',
  accept_terms: true,
};

describe('auth schemas', () => {
  it('accepts a valid registration', () => {
    expect(errorsOf(registerSchema, REGISTER)).toEqual({});
  });

  it.each([
    ['phone', '5876543210', 'Enter a valid 10-digit Indian mobile number.'],
    ['email', 'nope', 'Enter a valid email address.'],
    ['password', 'abcdefgh', 'Use letters and numbers.'],
    ['full_name', 'A1', 'Use letters only.'],
    ['accept_terms', false, 'You must accept the terms to register.'],
  ])('rejects bad %s', (field, value, message) => {
    expect(errorsOf(registerSchema, { ...REGISTER, [field]: value })[field]).toBe(message);
  });

  it('checks matching passwords', () => {
    expect(errorsOf(registerSchema, { ...REGISTER, confirm_password: 'Other123' }).confirm_password).toBe(
      'Passwords do not match.',
    );
    expect(
      errorsOf(changePasswordSchema, {
        current_password: 'x',
        new_password: 'Passw0rd1',
        confirm_password: 'Passw0rd2',
      }),
    ).toHaveProperty('confirm_password');
  });

  it('requires login fields', () => {
    expect(errorsOf(loginSchema, { email: '', password: '' })).toEqual({
      email: 'Email is required.',
      password: 'Password is required.',
    });
  });
});

describe('car schemas', () => {
  const step1 = {
    brand_id: '1',
    model_id: '10',
    variant: 'SX',
    manufacture_year: '2020',
    registration_year: '2021',
  };

  it('draft needs only step 1', () => {
    expect(draftSchema).toBe(step1Schema);
    expect(errorsOf(step1Schema, step1)).toEqual({});
    expect(errorsOf(step1Schema, { ...step1, registration_year: '2019' }).registration_year).toMatch(
      /before the manufacture year/,
    );
    expect(
      errorsOf(step1Schema, { ...step1, manufacture_year: '2999', registration_year: '2999' }),
    ).toHaveProperty('manufacture_year');
  });

  it('step 2 requires engine cc unless electric', () => {
    const base = {
      km_driven: '1000',
      fuel: 'petrol',
      transmission: 'manual',
      owners: '1',
      engine_cc: '',
      color: 'White',
      city: 'Pune',
    };
    expect(errorsOf(step2Schema, base).engine_cc).toBe('Engine capacity is required.');
    expect(errorsOf(step2Schema, { ...base, engine_cc: '100' }).engine_cc).toMatch(/between 600 and 8000/);
    expect(errorsOf(step2Schema, { ...base, fuel: 'electric' })).toEqual({});
    expect(errorsOf(step2Schema, { ...base, km_driven: '' }).km_driven).toBe(
      'Kilometres driven is required.',
    );
  });

  it('step 3 and step 5 rules', () => {
    expect(errorsOf(step3Schema, { features: [], service_history: '', description: 'short' })).toEqual({
      features: 'Select at least one feature.',
      service_history: 'Choose the service history.',
      description: 'Describe the car in at least 30 characters.',
    });
    expect(errorsOf(step5Schema, { price: '5000' }).price).toBe('Price must be at least ₹10,000.');
    expect(errorsOf(step5Schema, { price: '850000' })).toEqual({});
  });

  it('maps step values to API payloads', () => {
    expect(
      toPayload(0, { ...step1, variant: ' SX ', manufacture_year: 2020, registration_year: 2021 }),
    ).toEqual({
      model_id: 10,
      variant: 'SX',
      manufacture_year: 2020,
      registration_year: 2021,
    });
    expect(toPayload(1, { fuel: 'electric', engine_cc: 1200 }).engine_cc).toBeNull();
    expect(toPayload(4, { price: 850000 })).toEqual({ price: 850000 });
  });
});

describe('enquiry schema', () => {
  it('requires 10–1000 characters', () => {
    expect(errorsOf(enquirySchema, { message: 'hi' }).message).toBe('Write at least 10 characters.');
    expect(errorsOf(enquirySchema, { message: 'Is it still available?' })).toEqual({});
  });
});
