import { Router } from 'express';
import { health } from './health.controller.js';

/** /api/health (public): is the API up, can it reach the database */
const router = Router();

router.get('/', health);

export default router;
