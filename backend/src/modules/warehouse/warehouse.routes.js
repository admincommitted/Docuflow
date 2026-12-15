import path from 'node:path';
import { Router } from 'express';
import { ApiResponse } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { PAGES } from '../auth/permissions.js';
import { photoUpload, warehouseFile } from './warehouse.files.js';
import * as report from './warehouse.report.js';
import * as service from './warehouse.service.js';
import {
  exportQuery,
  fileQuery,
  idParams,
  itemsQuery,
  linkBody,
  manualStockInBody,
  reportQuery,
  shipmentQuery,
  stockInBody,
  stockOutBody,
} from './warehouse.validation.js';

// /api/warehouse: Warehouse BE/SB, Manual (no BE/SB), Warehouse Items, Warehouse Report.
// The old actions only checked the login; here every route checks the tab's page key.
const router = Router();
const canLookup = requirePage(PAGES.warehouseBe, PAGES.warehouseItems);
const canStockIn = requirePage(PAGES.warehouseBe);
const canManual = requirePage(PAGES.warehouseManual);
const canItems = requirePage(PAGES.warehouseItems);
const canReport = requirePage(PAGES.warehouseReport);
const canPhotos = requirePage(PAGES.warehouseItems, PAGES.warehouseReport);
const anyTab = requirePage(PAGES.warehouseBe, PAGES.warehouseManual, PAGES.warehouseItems, PAGES.warehouseReport);

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

router.get('/shipment', canLookup, validate({ query: shipmentQuery }), async (req, res) => {
  ApiResponse.success(res, await service.shipmentOf(req.valid.query));
});

router.get('/vehicles', anyTab, (req, res) => {
  ApiResponse.success(res, service.vehicles());
});

router.post('/stock-in', canStockIn, photoUpload, validate({ body: stockInBody }), async (req, res) => {
  const result = await service.stockIn(req.valid.body, req.files, req.user);
  ApiResponse.created(res, result, 'Stock in saved');
});

router.post('/manual-stock-in', canManual, photoUpload, validate({ body: manualStockInBody }), async (req, res) => {
  const result = await service.manualStockIn(req.valid.body, req.files, req.user);
  ApiResponse.created(res, result, 'Stock in saved');
});

router.get('/items', canItems, validate({ query: itemsQuery }), async (req, res) => {
  ApiResponse.success(res, await service.listItems(req.valid.query));
});

router.get('/items/:id', canItems, validate({ params: idParams }), async (req, res) => {
  ApiResponse.success(res, await service.itemOf(req.valid.params.id));
});

router.get('/items/:id/photos', canPhotos, validate({ params: idParams }), async (req, res) => {
  ApiResponse.success(res, await service.photosOf(req.valid.params.id));
});

router.put('/items/:id/link', canItems, validate({ params: idParams, body: linkBody }), async (req, res) => {
  const result = await service.linkItem(req.valid.params.id, req.valid.body);
  ApiResponse.success(res, result, `Linked to BE / SB ${result.beNo}`);
});

router.post(
  '/items/:id/stock-out',
  canItems,
  photoUpload,
  validate({ params: idParams, body: stockOutBody }),
  async (req, res) => {
    const result = await service.stockOut(req.valid.params.id, req.valid.body, req.files, req.user);
    ApiResponse.created(res, result, 'Stock out saved');
  },
);

router.get('/report', canReport, validate({ query: reportQuery }), async (req, res) => {
  ApiResponse.success(res, await report.report(req.valid.query));
});

router.get('/report/export', canReport, validate({ query: exportQuery }), async (req, res) => {
  const { buffer, count, capped } = await report.exportReport(req.valid.query);
  const { from, to } = req.valid.query;
  res
    .set('X-Row-Count', String(count))
    .set('X-Capped', capped ? '1' : '0')
    .attachment(`warehouse-report-${from}-to-${to}.xlsx`)
    .type(XLSX_TYPE)
    .send(Buffer.from(buffer));
});

// path = the stored link ("../D Drive/WarehouseDocs/..."); only files inside DOCS_ROOT/WarehouseDocs are sent
router.get('/files', canPhotos, validate({ query: fileQuery }), (req, res) => {
  const { fullPath, type, inline } = warehouseFile(req.valid.query.path);
  const fileName = path.basename(fullPath).replace(/[^\w .()-]/g, '_');
  res.sendFile(fullPath, {
    headers: {
      'Content-Type': type,
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${fileName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=3600',
    },
  });
});

export default router;
