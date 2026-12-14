import { Router } from 'express';
import { validate } from '../../../middlewares/validate.middleware.js';
import { changePassword, getProfile } from './profile.controller.js';
import { changePasswordBody } from './profile.validation.js';

/** /api/profile - the signed-in user's own details and password */
const router = Router();

router.get('/', getProfile);
router.put('/password', validate({ body: changePasswordBody }), changePassword);

export default router;
