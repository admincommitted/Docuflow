import {
  Banknote,
  CircleArrowLeft,
  CircleArrowRight,
  LayoutGrid,
  ListChecks,
  Plus,
  LayoutDashboard,
  UserRound,
} from 'lucide-react'

/** Page keys: the same names the server puts in the session (backend modules/auth/permissions.js). */
export const PAGES = {
  dashboard: 'dashboard',
  masters: 'masters',
  importOperation: 'import-operation',
  exportOperation: 'export-operation',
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
    description: 'Cargo types, charges and status steps',
    icon: Plus, // as in the old app (fa-plus)
    section: 'Masters',
    // the old Masters sub-menu, same names and order (Branch, Department, Agents, Users, E-mail notification: not built yet)
    children: [
      { path: '/masters/cargo-type', label: 'Cargo type', icon: LayoutGrid },
      { path: '/masters/charges', label: 'Charges Master', icon: Banknote },
      { path: '/masters/status', label: 'Status Master', icon: ListChecks },
    ],
  },
  {
    key: PAGES.importOperation,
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
    key: PAGES.profile,
    path: '/profile',
    label: 'Profile & Settings',
    description: 'Your details, password and appearance',
    icon: UserRound,
    section: 'Account',
  },
]

export const pageByPath = (pathname) => PAGE_LIST.find((page) => pathname.startsWith(page.path))

/** Where a user lands after login: the first page they may open. */
export const homePathFor = (allowedPages) =>
  (PAGE_LIST.find((page) => allowedPages.includes(page.key)) || PAGE_LIST.at(-1)).path
