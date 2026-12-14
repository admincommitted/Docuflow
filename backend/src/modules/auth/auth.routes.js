import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { login, me } from './auth.controller.js';
import { loginBody } from './auth.validation.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

const loginLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: 'Too many login attempts. Please wait 15 minutes.' },
});

/** /api/auth: login is public, /me needs the token */
const router = Router();

router.post('/login', loginLimiter, validate({ body: loginBody }), login);
router.get('/me', authenticate, me);

export default router;
