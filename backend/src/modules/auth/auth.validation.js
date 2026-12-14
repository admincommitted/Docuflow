import { z } from 'zod';
import { requiredText } from '../../core/validation/index.js';

export const loginBody = z.object({
  email: requiredText(200, 'Email'),
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(200),
});
