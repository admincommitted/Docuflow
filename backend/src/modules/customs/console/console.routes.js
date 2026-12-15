import { Router } from 'express';
import multer from 'multer';
import { requirePage } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validate.middleware.js';
import { PAGES } from '../../auth/permissions.js';
import * as controller from './console.controller.js';
import { consoleBody, idParams, listQuery, reportQuery } from './console.validation.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 20 } });

/** /api/consoles - the Console (break bulk) tab of Import Operation; its expenses are /api/expense/console/:id */
const router = Router();
router.use(requirePage(PAGES.importConsole));

router.get('/', validate({ query: listQuery }), controller.listConsoles);
router.get('/report', validate({ query: reportQuery }), controller.exportReport);
router.post('/', validate({ body: consoleBody }), controller.createConsole);
router.get('/:id', validate({ params: idParams }), controller.consoleOf);
router.put('/:id', validate({ params: idParams, body: consoleBody }), controller.updateConsole);
router.get('/:id/docs', validate({ params: idParams }), controller.listDocs);
router.get('/:id/docs/zip', validate({ params: idParams }), controller.docsZip);
router.post('/:id/docs', upload.array('files'), validate({ params: idParams }), controller.uploadDocs);

export default router;
