import { z } from 'zod';

export const enquirySchema = z.object({
  message: z
    .string()
    .trim()
    .min(10, 'Write at least 10 characters.')
    .max(1000, 'Keep your message under 1000 characters.'),
});

export const messageSchema = z.object({
  body: z.string().trim().min(1, 'Type a message.').max(1000, 'Keep your message under 1000 characters.'),
});
