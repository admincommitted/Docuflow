import { ApiResponse } from '../../core/http/index.js';
import * as dashboardService from './dashboard.service.js';

export async function counts(req, res) {
  const { counts: items, loadedAt } = await dashboardService.getCounts({ force: req.valid.query.refresh === '1' });
  ApiResponse.success(res, { counts: items, loadedAt });
}
