import { z } from 'zod';

const MIN_PASSWORD_LENGTH = 6;

export const changePasswordBody = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `New password needs at least ${MIN_PASSWORD_LENGTH} characters`)
    .max(100),
});
