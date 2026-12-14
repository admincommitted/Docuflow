import { ApiResponse } from '../../../core/http/index.js';
import * as profileService from './profile.service.js';

export async function getProfile(req, res) {
  ApiResponse.success(res, await profileService.getProfile(req.user.id));
}

export async function changePassword(req, res) {
  await profileService.changePassword(req.user.id, req.valid.body);
  ApiResponse.success(res, null, 'Password changed');
}
