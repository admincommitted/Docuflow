import { Router } from 'express';
import { ApiResponse } from '../../core/http/index.js';
import * as lookups from './lookups.service.js';

/** /api/lookups - id + name lists for dropdowns (any signed-in user) */
const router = Router();
const list = (load) => async (req, res) => ApiResponse.success(res, await load());

router.get('/clients', list(lookups.clientOptions));
router.get('/users', list(lookups.userOptions));
router.get('/cargo-types', list(lookups.cargoTypeOptions));

export default router;
