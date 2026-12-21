import { z } from 'zod';
import { requiredText } from '../../core/validation/index.js';

export const loginBody = z.object({
  email: requiredText(200, 'Email'),
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(200),
  // the phone app sends 'mobile' for its month-long session; the web sends nothing
  app: z.enum(['web', 'mobile']).optional(),
});
