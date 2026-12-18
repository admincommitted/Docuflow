import { Router } from 'express';
import multer from 'multer';
import { requirePage } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validate.middleware.js';
import { PAGES } from '../../auth/permissions.js';
import { ForbiddenError } from '../../../core/http/index.js';
import { canSeeMoney, openRecordTypes, requireRecordTypePage } from './operation.access.js';
import * as controller from './operation.controller.js';
import {
  airlineQuery,
  barcodeBody,
  challanBody,
  clientAddressQuery,
  detailsBody,
  docsZipBody,
  documentParams,
  supportingFileParams,
  expenseCloseBody,
  expenseCloseQuery,
  labelsBody,
  listQuery,
  manualShipmentBody,
  moneyBody,
  partyQuery,
  recordTypeParams,
  rowParams,
  searchQuery,
  statusBody,
  trackParams,
  trackQuery,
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

// the global search and the party summary cover Import and Export: each answer holds only the types the user may open
const opensJobs = (req, res, next) =>
  openRecordTypes(req.user).length ? next() : next(new ForbiddenError('You do not have access to this page'));
// expense / bill figures: Admin / Director, Billing, Accounts or Bill approval (operation.access.js canSeeMoney)
const seesMoney = (req, res, next) =>
  canSeeMoney(req.user) ? next() : next(new ForbiddenError('You do not have access to expense and bill figures'));
router.get('/search', opensJobs, validate({ query: searchQuery }), controller.searchJobs);
router.get('/party-summary', opensJobs, validate({ query: partyQuery }), controller.partySummary);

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

router.post(
  `${list}/money`,
  requireRecordTypePage,
  seesMoney,
  validate({ params: recordTypeParams, body: moneyBody }),
  controller.listMoney,
);
const forBulk = (body) => [requireRecordTypePage, validate({ params: recordTypeParams, body })];
router.post(`${list}/bulk/docs-zip`, forBulk(docsZipBody), controller.bulkDocsZip);
router.post(`${list}/bulk/challan`, forBulk(challanBody), controller.bulkChallan);
router.post(`${list}/bulk/labels`, forBulk(labelsBody), controller.bulkLabels);

router.get(`${row}/summary`, forRow, controller.jobSummary);
router.delete(row, forRow, controller.deleteShipment);
router.get(
  `${row}/documents/:kind`,
  requireRecordTypePage,
  validate({ params: documentParams }),
  controller.downloadDocument,
);
router.get(`${row}/supporting-docs`, forRow, controller.downloadSupportingZip);
// one by one, for the phone app: the list, then a file
router.get(`${row}/supporting-docs/list`, forRow, controller.supportingFiles);
router.get(
  `${row}/supporting-docs/:docId/file`,
  requireRecordTypePage,
  validate({ params: supportingFileParams }),
  controller.supportingFile,
);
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
router.get(
  `${row}/track/:source`,
  requireRecordTypePage,
  validate({ params: trackParams, query: trackQuery }),
  controller.track,
);
router.post(
  `${row}/barcode`,
  requireRecordTypePage,
  validate({ params: rowParams, body: barcodeBody }),
  controller.barcodeLabels,
);

export default router;
