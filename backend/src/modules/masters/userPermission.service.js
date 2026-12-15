import { asc, eq } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { menuHead, subMenuHead } from '../../db/schema/index.js';
import { BadRequestError } from '../../core/http/index.js';
import { isFullAccess } from '../auth/permissions.js';
import { PERMISSION_GROUPS, PERMISSION_ITEMS, valueOfRow } from './permissionCatalogue.js';
import { findUser } from './user.service.js';

// User Permission (old /User/UserPermission): the rows the old app builds its menu from (menuHead + subMenuHead).

const groupsForScreen = PERMISSION_GROUPS.map(({ menu, items }) => ({
  menu,
  items: items.map(({ value, label }) => ({ value, label })),
}));

export async function getPermissions(id) {
  const user = await findUser(id);
  const rows = await db
    .select({
      subMenuControllerName: subMenuHead.subMenuControllerName,
      subMenuActionName: subMenuHead.subMenuActionName,
    })
    .from(subMenuHead)
    .where(eq(subMenuHead.userId, id))
    .orderBy(asc(subMenuHead.id));
  const selected = [...new Set(rows.map(valueOfRow).filter(Boolean))];
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      designation: user.designation,
      accessRole: user.accessRole || user.designation,
      fullAccess: isFullAccess(user),
    },
    groups: groupsForScreen,
    selected,
  };
}

/** Same as the old save: in one transaction drop the user's rows, then one menuHead per heading + its items. */
export async function savePermissions(id, values) {
  await findUser(id);
  const unknown = values.filter((value) => !PERMISSION_ITEMS.has(value));
  if (unknown.length) throw new BadRequestError(`Unknown permission: ${unknown.join(', ')}`);
  const picked = new Set(values);

  await db.transaction(async (tx) => {
    await tx.delete(subMenuHead).where(eq(subMenuHead.userId, id));
    await tx.delete(menuHead).where(eq(menuHead.userId, id));
    for (const group of PERMISSION_GROUPS) {
      const items = group.items.filter((item) => picked.has(item.value));
      if (!items.length) continue;
      const [head] = await tx.insert(menuHead).output({ id: menuHead.id }).values({ menuName: group.menu, userId: id });
      await tx.insert(subMenuHead).values(
        items.map((item) => ({
          menuHeadId: head.id,
          userId: id,
          menuName: group.menu,
          subMenuName: item.name,
          subMenuControllerName: item.controller,
          subMenuActionName: item.action,
        })),
      );
    }
  });
  return picked.size;
}
