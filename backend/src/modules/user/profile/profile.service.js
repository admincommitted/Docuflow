import { sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { BadRequestError } from '../../../core/http/index.js';
import { currentSession, verifyPassword } from '../../auth/auth.service.js';
import { photoVersion } from './profile.photo.js';

export async function getProfile(userId) {
  const [{ user }, version] = await Promise.all([currentSession(userId), photoVersion(userId)]);
  return { ...user, photoVersion: version };
}

/**
 * Changes the password with the old procedure (updateUser_PWD_By_Id), so the old app keeps working with it.
 * Unlike the old page, the current password must be given and only the signed-in user's own row is changed.
 */
export async function changePassword(userId, { currentPassword, newPassword }) {
  if (!(await verifyPassword(userId, currentPassword))) throw new BadRequestError('Current password is not correct');
  if (currentPassword === newPassword) throw new BadRequestError('New password must be different from the current one');
  const [result] = await db.execute(
    sql`EXEC updateUser_PWD_By_Id @User_Id = ${userId}, @User_Password = ${newPassword}`,
    'objects',
  );
  const changedRows = Number(result ? Object.values(result)[0] : 0);
  if (!changedRows) throw new BadRequestError('Password could not be changed');
}
