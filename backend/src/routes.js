import { Router } from 'express';
import mastersRoutes from './modules/masters/masters.routes.js';
import lookupRoutes from './modules/lookups/lookups.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import expenseRoutes from './modules/customs/expense/expense.routes.js';
import operationRoutes from './modules/customs/operation/operation.routes.js';
import profileRoutes from './modules/user/profile/profile.routes.js';
import settingsRoutes from './modules/user/settings/settings.routes.js';

// Protected module routers, mounted under /api after authenticate. Add each new module here.
const PROTECTED_ROUTES = [
  ['/dashboard', dashboardRoutes],
  ['/lookups', lookupRoutes],
  ['/masters', mastersRoutes],
  ['/operations', operationRoutes],
  ['/expense', expenseRoutes],
  ['/profile', profileRoutes],
  ['/settings', settingsRoutes],
];

export function createProtectedApiRouter() {
  const router = Router();
  for (const [path, moduleRouter] of PROTECTED_ROUTES) router.use(path, moduleRouter);
  return router;
}
