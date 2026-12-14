import { ApiResponse } from '../../../core/http/index.js';
import * as settingsService from './settings.service.js';

export async function getAppearance(req, res) {
  ApiResponse.success(res, await settingsService.getAppearance(req.user.id));
}

export async function saveAppearance(req, res) {
  ApiResponse.success(res, await settingsService.saveAppearance(req.user.id, req.valid.body), 'Settings saved');
}
