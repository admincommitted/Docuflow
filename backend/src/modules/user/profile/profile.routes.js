import { Router } from 'express';
import { validate } from '../../../middlewares/validate.middleware.js';
import { changePassword, getProfile } from './profile.controller.js';
import { changePasswordBody } from './profile.validation.js';
import { photoUpload, removePhoto, savePhoto, sendPhoto } from './profile.photo.js';

/** /api/profile - the signed-in user's own details, password and profile picture */
const router = Router();

router.get('/', getProfile);
router.put('/password', validate({ body: changePasswordBody }), changePassword);
router.get('/photo', sendPhoto);
router.put('/photo', photoUpload, savePhoto);
router.delete('/photo', removePhoto);

export default router;
