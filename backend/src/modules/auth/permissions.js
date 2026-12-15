/**
 * Which Docuflow pages a user may open, worked out the same way the old app did:
 * - ADMIN / DIRECTOR (designation or accessRole) see everything;
 * - others see a page when they have its old menu entry (subMenuHead controller/action),
 *   or when the old login sent their designation straight to it (IMPORT -> BEOmaster, EXPORT -> LEOmaster).
 * Each master has its own key, and its report its own key, like the old menu (Branch Master / Branch Report).
 */
export const PAGES = Object.freeze({
  dashboard: 'dashboard',
  dashboardAnalytics: 'dashboard-analytics',
  importOperation: 'import-operation',
  exportOperation: 'export-operation',
  expenseBulkClose: 'expense-bulk-close',
  importConsole: 'import-console',
  manifest: 'manifest',
  masters: 'masters',
  masterBranch: 'master-branch',
  masterBranchReport: 'master-branch-report',
  masterDepartment: 'master-department',
  masterDepartmentReport: 'master-department-report',
  masterAgent: 'master-agent',
  masterAgentReport: 'master-agent-report',
  masterUser: 'master-user',
  masterUserReport: 'master-user-report',
  masterUserPermission: 'master-user-permission',
  masterEmail: 'master-email',
  masterEmailReport: 'master-email-report',
  masterCargoType: 'master-cargo-type',
  masterCharges: 'master-charges',
  masterStatus: 'master-status',
  masterQuotation: 'master-quotation',
  masterQuotationReport: 'master-quotation-report',
  masterCompanyDocs: 'master-company-docs',
  masterCompanyDocsReport: 'master-company-docs-report',
  warehouse: 'warehouse',
  warehouseBe: 'warehouse-be',
  warehouseManual: 'warehouse-manual',
  warehouseItems: 'warehouse-items',
  warehouseReport: 'warehouse-report',
  dsr: 'dsr',
  dsrChecklist: 'dsr-checklist',
  dsrReview: 'dsr-review',
  dsrClose: 'dsr-close',
  dsrReport: 'dsr-report',
  dsrPlan: 'dsr-plan',
  approvals: 'approvals',
  approvalExpense: 'approval-expense',
  approvalBill: 'approval-bill',
  accountPay: 'account-pay',
  billing: 'billing',
  profile: 'profile',
});

const FULL_ACCESS_ROLES = ['ADMIN', 'DIRECTOR'];

// old menu entry (controller/action, lower case) -> page. Cargo type and E-mail notification were
// never in the old permission list, so only ADMIN / DIRECTOR open them (as before).
const OLD_MENU_PAGES = {
  'home/index': PAGES.dashboard,
  'leo_beo/beomaster': PAGES.importOperation,
  'leo_beo/leomaster': PAGES.exportOperation,
  'branch/branchmaster': PAGES.masterBranch,
  'branch/branchreport': PAGES.masterBranchReport,
  'department/departmentmaster': PAGES.masterDepartment,
  'department/departmentreport': PAGES.masterDepartmentReport,
  'client/clientmaster': PAGES.masterAgent,
  'client/clientreport': PAGES.masterAgentReport,
  'user/usermaster': PAGES.masterUser,
  'user/userreport': PAGES.masterUserReport,
  'user/userpermission': PAGES.masterUserPermission,
  'charges/chargesmaster': PAGES.masterCharges,
  'statussegment/statussegmentmaster': PAGES.masterStatus,
  // the old Quotation Master (create) and Quotation View (list, on / off) are one Quotations page
  'quotation/quotationmaster': PAGES.masterQuotation,
  'quotation/quotationview': PAGES.masterQuotationReport,
  // the old Documents > Upload page is Masters > Company Documents
  'docsmanagement/index': PAGES.masterCompanyDocs,
  // the old Reports > Charts, Yearly Volume and Client Volume are the Analytics tab of the Dashboard
  'chartreport/index': PAGES.dashboardAnalytics,
  'leo_beo/yearlyvolume': PAGES.dashboardAnalytics,
  'leo_beo/clientwisevolume': PAGES.dashboardAnalytics,
  'warehouse/warehousemaster': PAGES.warehouseBe,
  'warehouse/warehouse_manual': PAGES.warehouseManual,
  // the old app named the items page WarehouseReport ("W. Curr. List") and the report WarehouseReport2
  'warehouse/warehousereport': PAGES.warehouseItems,
  'warehouse/warehousereport2': PAGES.warehouseReport,
  // the old Pending / Approved / Rejected pages of each approval are one tab of the new Approvals page
  'expensefile/expenseapprovallist': PAGES.approvalExpense,
  'expensefile/expenseapprovedlist': PAGES.approvalExpense,
  'expensefile/expenserejectedlist': PAGES.approvalExpense,
  'billing/billapprovelist': PAGES.approvalBill,
  'billing/billapprovedlist': PAGES.approvalBill,
  'billing/billrejectedlist': PAGES.approvalBill,
  'billing/billapprovepanel': PAGES.approvalBill,
  'consoleshipment/currentconsolebillapprovelist': PAGES.approvalBill,
  // the old console (break bulk) pages are the Console tab of Import Operation; Export Master, Console Account and
  // Console Billing are not built
  'consoleshipment/consolebeoform': PAGES.importConsole,
  'consoleshipment/currentconsoleshipment': PAGES.importConsole,
  'consoleshipment/closedconsoleshipment': PAGES.importConsole,
  'consoleshipment/consolebreakbulkreport': PAGES.importConsole,
  'consoleshipment/expformconsole': PAGES.importConsole,
  // the old Manifest upload, Manifest Report and Master / House Amendment pages are one Manifest page
  'manifest/index': PAGES.manifest,
  'manifest/report': PAGES.manifest,
  'manifestamendment/master': PAGES.manifest,
  'manifestamendment/house': PAGES.manifest,
  // the old accounts queue and its history are the Accounts tab of the Work Queue (the Approvals page)
  'account/expenseshipments': PAGES.accountPay,
  'account/expensehistory': PAGES.accountPay,
  // the old Unbilled / Bulk Unbilled / Billed Docket and Bill Upload pages are the Billing tab of the Work Queue. Not
  // the bill approval key: who makes a bill must not approve it
  'billing/openwork': PAGES.billing,
  'billing/bulkbillfilter': PAGES.billing,
  'billing/closework': PAGES.billing,
  'billing/billuploadpanel': PAGES.billing,
  'dsr/readchecklist': PAGES.dsrChecklist,
  'dsr/reviewchecklist': PAGES.dsrReview,
  'dsr/reportdsr': PAGES.dsrClose,
  'dsr/dsrreportnew': PAGES.dsrReport,
  // the old Operation Status menu (shipment list + planned list) is Plan / Return on DSR > Review
  'operation/shipmentdsr': PAGES.dsrPlan,
  'operation/viewplaningshipmentdsr': PAGES.dsrPlan,
  // the old Miscellaneous > Expense Open-Close is a popup on the Import / Export Operation toolbar
  'expensemng/index': PAGES.expenseBulkClose,
};

const DESIGNATION_PAGES = {
  IMPORT: PAGES.importOperation,
  EXPORT: PAGES.exportOperation,
};

const MASTER_PAGES = Object.values(PAGES).filter((page) => page.startsWith('master-'));
const WAREHOUSE_PAGES = Object.values(PAGES).filter((page) => page.startsWith('warehouse-'));
const APPROVAL_PAGES = Object.values(PAGES).filter((page) => page.startsWith('approval-'));
// the tabs of the Work Queue page (PAGES.approvals)
const QUEUE_PAGES = [...APPROVAL_PAGES, PAGES.accountPay, PAGES.billing];
const DSR_PAGES = Object.values(PAGES).filter((page) => page.startsWith('dsr-'));

// the order also decides the first page after login
const PAGE_ORDER = [
  PAGES.dashboard,
  PAGES.dashboardAnalytics,
  PAGES.importOperation,
  PAGES.importConsole,
  PAGES.manifest,
  PAGES.exportOperation,
  PAGES.expenseBulkClose,
  PAGES.masters,
  ...MASTER_PAGES,
  PAGES.warehouse,
  ...WAREHOUSE_PAGES,
  PAGES.dsr,
  ...DSR_PAGES,
  PAGES.approvals,
  ...QUEUE_PAGES,
  PAGES.profile,
];

export const rolesOf = ({ designation, accessRole }) => [
  ...new Set(
    [designation, ...String(accessRole || '').split(',')]
      .map((role) =>
        String(role || '')
          .trim()
          .toUpperCase(),
      )
      .filter(Boolean),
  ),
];

export const isFullAccess = (user) => rolesOf(user).some((role) => FULL_ACCESS_ROLES.includes(role));

const oldMenuKey = ({ subMenuControllerName, subMenuActionName }) =>
  `${String(subMenuControllerName || '').trim()}/${String(subMenuActionName || '')
    .split('|')[0]
    .trim()}`.toLowerCase();

/** @param user users row; @param subMenus the user's subMenuHead rows */
export function pagesFor(user, subMenus) {
  if (isFullAccess(user)) return [...PAGE_ORDER];

  const allowed = new Set([PAGES.profile]);
  for (const subMenu of subMenus) {
    const page = OLD_MENU_PAGES[oldMenuKey(subMenu)];
    if (page) allowed.add(page);
  }
  const designationPage =
    DESIGNATION_PAGES[
      String(user.designation || '')
        .trim()
        .toUpperCase()
    ];
  if (designationPage) allowed.add(designationPage);
  // the Analytics tab lives on the Dashboard page
  if (allowed.has(PAGES.dashboardAnalytics)) allowed.add(PAGES.dashboard);
  // the Masters menu shows when any one master is allowed
  if (MASTER_PAGES.some((page) => allowed.has(page))) allowed.add(PAGES.masters);
  if (WAREHOUSE_PAGES.some((page) => allowed.has(page))) allowed.add(PAGES.warehouse);
  if (QUEUE_PAGES.some((page) => allowed.has(page))) allowed.add(PAGES.approvals);
  // the DSR page shows when any one of its tabs is allowed
  if (DSR_PAGES.some((page) => allowed.has(page))) allowed.add(PAGES.dsr);
  return PAGE_ORDER.filter((page) => allowed.has(page));
}
