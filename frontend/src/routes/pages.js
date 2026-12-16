import {
  BadgeCheck,
  Banknote,
  Building2,
  CircleArrowLeft,
  CircleArrowRight,
  ClipboardList,
  FileBadge,
  Handshake,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  Mail,
  Network,
  Plus,
  ReceiptText,
  ScrollText,
  UserRound,
  UsersRound,
  Warehouse,
} from 'lucide-react'

/** Page keys: the same names the server puts in the session (backend modules/auth/permissions.js). */
export const PAGES = {
  dashboard: 'dashboard',
  dashboardAnalytics: 'dashboard-analytics',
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
  warehouse: 'warehouse',
  warehouseBe: 'warehouse-be',
  warehouseManual: 'warehouse-manual',
  warehouseItems: 'warehouse-items',
  warehouseReport: 'warehouse-report',
  importOperation: 'import-operation',
  importConsole: 'import-console',
  manifest: 'manifest',
  exportOperation: 'export-operation',
  expenseBulkClose: 'expense-bulk-close',
  profile: 'profile',
}

/** Sidebar sections, in order. */
// export const MENU_SECTIONS = ['Overview', 'Customs Operations', 'Account']

/** The pages of the app; the sidebar shows them under their section, in this order. */
export const PAGE_LIST = [
  {
    key: PAGES.dashboard,
    path: '/dashboard',
    label: 'Dashboard',
    description: "Today's numbers across all branches",
    icon: LayoutDashboard,
    section: 'Overview',
  },
  {
    key: PAGES.masters,
    path: '/masters',
    label: 'Masters',
    description: 'Branches, departments, agents, users and other masters',
    icon: Plus, // as in the old app (fa-plus)
    section: 'Masters',
    // the old Masters sub-menu, same names and order; pages: the keys that open it (master and its report)
    children: [
      {
        path: '/masters/branch',
        label: 'Branch',
        icon: Building2,
        pages: [PAGES.masterBranch, PAGES.masterBranchReport],
      },
      {
        path: '/masters/department',
        label: 'Department',
        icon: Network,
        pages: [PAGES.masterDepartment, PAGES.masterDepartmentReport],
      },
      {
        path: '/masters/agents',
        label: 'Agents',
        icon: Handshake,
        pages: [PAGES.masterAgent, PAGES.masterAgentReport],
      },
      {
        path: '/masters/users',
        label: 'Users',
        icon: UsersRound,
        pages: [PAGES.masterUser, PAGES.masterUserReport, PAGES.masterUserPermission],
      },
      {
        path: '/masters/email-notification',
        label: 'E-mail notification',
        icon: Mail,
        pages: [PAGES.masterEmail, PAGES.masterEmailReport],
      },
      { path: '/masters/cargo-type', label: 'Cargo type', icon: LayoutGrid, pages: [PAGES.masterCargoType] },
      { path: '/masters/charges', label: 'Charges Master', icon: Banknote, pages: [PAGES.masterCharges] },
      { path: '/masters/status', label: 'Status Master', icon: ListChecks, pages: [PAGES.masterStatus] },
      {
        path: '/masters/company-docs',
        label: 'Company Documents',
        icon: FileBadge,
        pages: [PAGES.masterCompanyDocs, PAGES.masterCompanyDocsReport],
      },
    ],
  },
  {
    key: PAGES.warehouse,
    path: '/warehouse',
    label: 'Warehouse',
    description: 'Warehouse in / out against BE / SB, manual entries, item stock and report',
    icon: Warehouse,
    section: 'Customs Operations',
  },
  {
    key: PAGES.dsr,
    path: '/dsr',
    label: 'DSR',
    description: 'Daily status report: checklist, review, closed DSR and agent reports',
    icon: ClipboardList,
    section: 'Customs Operations',
  },
  {
    key: PAGES.importOperation,
    // the Console (break bulk) tab alone also opens the page
    alsoKeys: [PAGES.importConsole],
    path: '/import-operation',
    label: 'Import Operation',
    description: 'Bills of entry, gatepasses and documents',
    icon: CircleArrowLeft, // as in the old app (fa-arrow-circle-left)
    section: 'Customs Operations',
  },
  {
    key: PAGES.exportOperation,
    path: '/export-operation',
    label: 'Export Operation',
    description: 'Shipping bills, LEO and documents',
    icon: CircleArrowRight, // as in the old app (fa-arrow-circle-right)
    section: 'Customs Operations',
  },
  {
    // client rate cards: was under Masters, now its own menu item (same page keys)
    key: PAGES.masterQuotation,
    alsoKeys: [PAGES.masterQuotationReport],
    path: '/quotations',
    label: 'Quotation',
    description: 'Client rate cards: rates, validity, estimate and print',
    icon: ReceiptText,
    section: 'Customs Operations',
  },
  {
    key: PAGES.approvals,
    path: '/approvals',
    label: 'Work Queue',
    description: 'Approvals, payments and billing: lines and bills for the director, accounts to pay, jobs to bill',
    icon: BadgeCheck,
    section: 'Accounts',
  },
  {
    key: PAGES.manifest,
    path: '/manifest',
    label: 'Manifest',
    description: 'UPS console manifests: upload, holds, TP letter, MAWB, TR-6 and bill',
    icon: ScrollText,
    section: 'Customs Operations',
  },
  {
    key: PAGES.profile,
    path: '/profile',
    label: 'Profile & Settings',
    description: 'Your details, password and appearance',
    icon: UserRound,
    section: 'Account',
  },
]

/** A menu page opens with its own key or one of its alsoKeys. */
export const canOpenPage = (page, allowedPages) =>
  [page.key, ...(page.alsoKeys || [])].some((key) => allowedPages.includes(key))

export const pageByPath = (pathname) => PAGE_LIST.find((page) => pathname.startsWith(page.path))

/** Where a user lands after login: the first page they may open. */
export const homePathFor = (allowedPages) =>
  (PAGE_LIST.find((page) => canOpenPage(page, allowedPages)) || PAGE_LIST.at(-1)).path
