import { Router } from 'express';
import multer from 'multer';
import { requirePage } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validate.middleware.js';
import { PAGES } from '../../auth/permissions.js';
import { requireRecordTypePage } from './operation.access.js';
import * as controller from './operation.controller.js';
import {
  airlineQuery,
  barcodeBody,
  clientAddressQuery,
  detailsBody,
  documentParams,
  expenseCloseBody,
  expenseCloseQuery,
  listQuery,
  manualShipmentBody,
  recordTypeParams,
  rowParams,
  statusBody,
} from './operation.validation.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 20 } });

/** /api/operations - Import (old BEOmaster) and Export (old LEOmaster) lists and their row actions */
const router = Router();
const list = '/:recordType';
const row = '/:recordType/:id';
const forList = [requireRecordTypePage, validate({ params: recordTypeParams })];
const forRow = [requireRecordTypePage, validate({ params: rowParams })];

router.get('/airline', validate({ query: airlineQuery }), controller.airline);
router.get('/client-addresses', validate({ query: clientAddressQuery }), controller.clientAddresses);
router.get('/excel-template', controller.excelTemplate);

// old Miscellaneous > Expense Open-Close (ADMIN / DIRECTOR + page key expense-bulk-close)
const canBulkClose = requirePage(PAGES.expenseBulkClose);
router.get(
  '/expense-close/:recordType/preview',
  canBulkClose,
  validate({ params: recordTypeParams, query: expenseCloseQuery }),
  controller.previewExpenseClose,
);
router.post(
  '/expense-close/:recordType',
  canBulkClose,
  validate({ params: recordTypeParams, body: expenseCloseBody }),
  controller.applyExpenseClose,
);

router.get(
  list,
  requireRecordTypePage,
  validate({ params: recordTypeParams, query: listQuery }),
  controller.listShipments,
);
router.post(
  `${list}/manual`,
  requireRecordTypePage,
  upload.single('file'),
  validate({ params: recordTypeParams, body: manualShipmentBody }),
  controller.addManual,
);
router.post(`${list}/manual/excel`, forList, upload.single('file'), controller.addFromExcel);

router.delete(row, forRow, controller.deleteShipment);
router.get(
  `${row}/documents/:kind`,
  requireRecordTypePage,
  validate({ params: documentParams }),
  controller.downloadDocument,
);
router.get(`${row}/supporting-docs`, forRow, controller.downloadSupportingZip);
router.post(`${row}/supporting-docs`, forRow, upload.array('files'), controller.uploadDocuments);
router.post(`${row}/docket`, forRow, upload.array('files'), controller.uploadDocket);
router.get(`${row}/conversation`, forRow, controller.conversation);
router.put(
  `${row}/details`,
  requireRecordTypePage,
  validate({ params: rowParams, body: detailsBody }),
  controller.updateDetails,
);
router.get(`${row}/status`, forRow, controller.status);
router.put(
  `${row}/status`,
  requireRecordTypePage,
  validate({ params: rowParams, body: statusBody }),
  controller.updateStatus,
);
router.get(`${row}/challan`, forRow, controller.challan);
router.post(
  `${row}/barcode`,
  requireRecordTypePage,
  validate({ params: rowParams, body: barcodeBody }),
  controller.barcodeLabels,
);

export default router;
