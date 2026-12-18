import { Router } from 'express';
import mastersRoutes from './modules/masters/masters.routes.js';
import dsrRoutes from './modules/dsr/dsr.routes.js';
import warehouseRoutes from './modules/warehouse/warehouse.routes.js';
import lookupRoutes from './modules/lookups/lookups.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import expenseRoutes from './modules/customs/expense/expense.routes.js';
import consoleRoutes from './modules/customs/console/console.routes.js';
import manifestRoutes from './modules/customs/manifest/manifest.routes.js';
import approvalRoutes from './modules/approvals/approvals.routes.js';
import operationRoutes from './modules/customs/operation/operation.routes.js';
import mailDocumentRoutes from './modules/customs/mailDocuments/mailDocuments.routes.js';
import profileRoutes from './modules/user/profile/profile.routes.js';
import settingsRoutes from './modules/user/settings/settings.routes.js';
import { clearApprovalsCacheOnWrite } from './modules/approvals/approvals.cache.js';

// Protected module routers, mounted under /api after authenticate. Add each new module here.
const PROTECTED_ROUTES = [
  ['/dashboard', dashboardRoutes],
  ['/lookups', lookupRoutes],
  ['/masters', mastersRoutes],
  ['/dsr', dsrRoutes],
  ['/warehouse', warehouseRoutes],
  ['/operations', operationRoutes],
  ['/mail-documents', mailDocumentRoutes],
  ['/expense', expenseRoutes],
  ['/consoles', consoleRoutes],
  ['/manifests', manifestRoutes],
  ['/approvals', approvalRoutes],
  ['/profile', profileRoutes],
  ['/settings', settingsRoutes],
];

export function createProtectedApiRouter() {
  const router = Router();
  router.use(clearApprovalsCacheOnWrite);
  for (const [path, moduleRouter] of PROTECTED_ROUTES) router.use(path, moduleRouter);
  return router;
}
