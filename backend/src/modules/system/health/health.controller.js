import { ApiResponse } from '../../../core/http/index.js';
import * as healthService from './health.service.js';

export async function health(req, res) {
  ApiResponse.success(res, await healthService.getHealth());
}
