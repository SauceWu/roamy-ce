import { z } from 'zod';

/**
 * Credentials login/register body. Email OR phone (at least one) + password.
 * `.nullable()` (not `.optional()`) expresses "this path absent" — CORE-03 strict style.
 * Password only gets a structural floor here; password hashing happens server-side.
 */
export const CredentialsInput = z
  .object({
    email: z.string().email().nullable(),
    phone: z.string().min(3).nullable(),
    password: z.string().min(8),
  })
  .refine((d) => d.email !== null || d.phone !== null, 'email or phone required');

export type CredentialsInputT = z.infer<typeof CredentialsInput>;

/** Raw Telegram initData string; HMAC verification happens server-side (apps/api). */
export const TelegramLoginInput = z.object({
  initData: z.string().min(1),
});

export type TelegramLoginInputT = z.infer<typeof TelegramLoginInput>;
