/**
 * Which Docuflow pages a user may open, worked out the same way the old app did:
 * - ADMIN / DIRECTOR (designation or accessRole) see everything;
 * - others see a page when they have its old menu entry (subMenuHead controller/action),
 *   or when the old login sent their designation straight to it (IMPORT -> BEOmaster, EXPORT -> LEOmaster).
 */
export const PAGES = Object.freeze({
  dashboard: 'dashboard',
  importOperation: 'import-operation',
  exportOperation: 'export-operation',
  masters: 'masters',
  profile: 'profile',
});

const FULL_ACCESS_ROLES = ['ADMIN', 'DIRECTOR'];

const OLD_MENU_PAGES = {
  'home/index': PAGES.dashboard,
  'leo_beo/beomaster': PAGES.importOperation,
  'leo_beo/leomaster': PAGES.exportOperation,
  // the old Charges master menu opens the Masters page (charges, cargo types, status steps)
  'charges/chargesmaster': PAGES.masters,
};

const DESIGNATION_PAGES = {
  IMPORT: PAGES.importOperation,
  EXPORT: PAGES.exportOperation,
};

// the order also decides the first page after login
const PAGE_ORDER = [PAGES.dashboard, PAGES.importOperation, PAGES.exportOperation, PAGES.masters, PAGES.profile];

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

const oldMenuKey = ({ subMenuControllerName, subMenuActionName }) =>
  `${String(subMenuControllerName || '').trim()}/${String(subMenuActionName || '')
    .split('|')[0]
    .trim()}`.toLowerCase();

/** @param user users row; @param subMenus the user's subMenuHead rows */
export function pagesFor(user, subMenus) {
  const roles = rolesOf(user);
  if (roles.some((role) => FULL_ACCESS_ROLES.includes(role))) return [...PAGE_ORDER];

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
  return PAGE_ORDER.filter((page) => allowed.has(page));
}
