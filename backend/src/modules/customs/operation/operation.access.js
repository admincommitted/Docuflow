import { ForbiddenError } from '../../../core/http/index.js';
import { PAGES } from '../../auth/permissions.js';

const PAGE_OF_RECORD_TYPE = { import: PAGES.importOperation, export: PAGES.exportOperation };

/** :recordType import needs the Import Operation page, export the Export Operation page. */
export function requireRecordTypePage(req, res, next) {
  const page = PAGE_OF_RECORD_TYPE[req.params.recordType];
  if (page && req.user.pages?.includes(page)) return next();
  return next(new ForbiddenError('You do not have access to this page'));
}
