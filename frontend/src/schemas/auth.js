import { z } from 'zod';

const email = z.string().trim().min(1, 'Email is required.').pipe(z.email('Enter a valid email address.'));

const password = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(128, 'Use at most 128 characters.')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Use letters and numbers.');

export const fullName = z
  .string()
  .trim()
  .min(2, 'Enter your full name.')
  .max(100, 'Keep it under 100 characters.')
  .regex(/^[A-Za-z .'-]+$/, 'Use letters only.');

export const phone = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.');

export const city = z.string().min(1, 'Choose your city.');

const matching =
  (field, confirm = 'confirm_password') =>
  (data, ctx) => {
    if (data[field] !== data[confirm]) {
      ctx.addIssue({ code: 'custom', path: [confirm], message: 'Passwords do not match.' });
    }
  };

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required.'),
});

export const registerSchema = z
  .object({
    full_name: fullName,
    email,
    phone,
    city,
    password,
    confirm_password: z.string().min(1, 'Confirm your password.'),
    accept_terms: z.literal(true, { error: 'You must accept the terms to register.' }),
  })
  .superRefine(matching('password'));

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({ new_password: password, confirm_password: z.string().min(1, 'Confirm your password.') })
  .superRefine(matching('new_password'));

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password.'),
    new_password: password,
    confirm_password: z.string().min(1, 'Confirm your password.'),
  })
  .superRefine(matching('new_password'));

export const profileSchema = z.object({ full_name: fullName, phone, city });
