import { Router } from 'express';
import multer from 'multer';
import { BadRequestError } from '../../../core/http/index.js';
import { requirePage } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validate.middleware.js';
import { PAGES } from '../../auth/permissions.js';
import * as controller from './manifest.controller.js';
import { holdBody, idParams, listQuery, mawbParams, reportQuery } from './manifest.validation.js';

const MAX_FILE_MB = 25;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 2 },
}).fields([
  { name: 'upsFile', maxCount: 1 },
  { name: 'dataFile', maxCount: 1 },
]);

const receiveFiles = (req, res, next) =>
  upload(req, res, (error) => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') return next(new BadRequestError(`A file is larger than ${MAX_FILE_MB} MB.`));
    return next(new BadRequestError('Send the UPS file and the Data file only.'));
  });

/** /api/manifests - UPS express import console manifests (old Manifest + Manifest Report + Master / House Amendment) */
const router = Router();
router.use(requirePage(PAGES.manifest));

router.get('/', validate({ query: listQuery }), controller.listManifests);
router.get('/report', validate({ query: reportQuery }), controller.exportReport);
router.post('/upload', receiveFiles, controller.upload);
router.patch('/houses/:id/hold', validate({ params: idParams, body: holdBody }), controller.setHold);
router.get('/:mawbNo/houses', validate({ params: mawbParams }), controller.houses);
router.get('/:mawbNo/zip', validate({ params: mawbParams }), controller.zip);
router.get('/:mawbNo/tp-letter', validate({ params: mawbParams }), controller.tpLetter);
router.get('/:mawbNo/mawb', validate({ params: mawbParams }), controller.mawb);
router.get('/:mawbNo/tr6', validate({ params: mawbParams }), controller.tr6);
router.get('/:mawbNo/bill', validate({ params: mawbParams }), controller.bill);
router.get('/:mawbNo/bill/print', validate({ params: mawbParams }), controller.billPrint);

export default router;
