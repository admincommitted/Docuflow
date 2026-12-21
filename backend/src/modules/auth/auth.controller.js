import { ApiResponse } from '../../core/http/index.js';
import * as authService from './auth.service.js';

export async function login(req, res) {
  ApiResponse.success(res, await authService.login(req.valid.body));
}

export async function me(req, res) {
  ApiResponse.success(res, await authService.currentSession(req.user.id, req.user.app));
}
