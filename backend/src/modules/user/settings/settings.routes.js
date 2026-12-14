import { Router } from 'express';
import { validate } from '../../../middlewares/validate.middleware.js';
import { getAppearance, saveAppearance } from './settings.controller.js';
import { appearanceBody } from './settings.validation.js';

/** /api/settings - the signed-in user's appearance (theme, colours, font, sidebar) */
const router = Router();

router.get('/appearance', getAppearance);
router.put('/appearance', validate({ body: appearanceBody }), saveAppearance);

export default router;
