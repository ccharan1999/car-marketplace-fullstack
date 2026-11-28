import { z } from 'zod';

export const REPORT_REASONS = [
  { value: 'fake_listing', label: 'Fake listing' },
  { value: 'wrong_price', label: 'Wrong price' },
  { value: 'already_sold', label: 'Already sold' },
  { value: 'spam', label: 'Spam or fraud' },
  { value: 'other', label: 'Other' },
];

export const reportSchema = z
  .object({
    reason: z.string().min(1, 'Choose a reason.'),
    details: z.string().trim().max(500, 'Keep it under 500 characters.'),
  })
  .superRefine((d, ctx) => {
    if (d.reason === 'other' && !d.details) {
      ctx.addIssue({ code: 'custom', path: ['details'], message: 'Please describe the problem.' });
    }
  });

/** Admin resolve/dismiss note. */
export const noteSchema = z.object({
  note: z
    .string()
    .trim()
    .min(3, 'Add a short note (at least 3 characters).')
    .max(500, 'Keep it under 500 characters.'),
});
