import crypto from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { subMenuHead, users } from '../../db/schema/index.js';
import { UnauthorizedError } from '../../core/http/index.js';
import { signToken } from '../../middlewares/auth.middleware.js';
import { pagesFor, rolesOf } from './permissions.js';

const ACTIVE_STATUS = '1';
const LOGIN_FAILED_MESSAGE = 'Email or password is not correct';

const userColumns = {
  id: users.userId,
  name: users.userName,
  email: users.email,
  mobile: users.mob,
  branch: users.branch,
  department: users.department,
  designation: users.designation,
  accessRole: users.accessRole,
  reportingPerson1: users.rptPerson1,
  reportingPerson2: users.rptPerson2,
};

// The old system keeps passwords as plain text (same users table, so the old app keeps working);
// compare in constant time so the answer time does not tell how much of a password matched.
function passwordsMatch(given, stored) {
  const givenHash = crypto.createHash('sha256').update(String(given)).digest();
  const storedHash = crypto.createHash('sha256').update(String(stored)).digest();
  return crypto.timingSafeEqual(givenHash, storedHash);
}

/** The user as the app shows it: never the password or the SMTP secret. */
function publicUser(user) {
  const { accessRole, ...rest } = user;
  return { ...rest, roles: rolesOf(user) };
}

async function activeUserBy(condition) {
  const [user] = await db
    .select({ ...userColumns, password: users.password })
    .from(users)
    .where(and(condition, eq(users.status, ACTIVE_STATUS)));
  return user;
}

async function pagesOfUser(user) {
  const subMenus = await db
    .select({
      subMenuControllerName: subMenuHead.subMenuControllerName,
      subMenuActionName: subMenuHead.subMenuActionName,
    })
    .from(subMenuHead)
    .where(eq(subMenuHead.userId, user.id));
  return pagesFor(user, subMenus);
}

async function sessionFor(user) {
  const { password, ...safeUser } = user;
  const pages = await pagesOfUser(safeUser);
  return { user: publicUser(safeUser), pages };
}

export async function login({ email, password, app = 'web' }) {
  const user = await activeUserBy(eq(users.email, email.trim()));
  if (!user || !passwordsMatch(password, user.password)) throw new UnauthorizedError(LOGIN_FAILED_MESSAGE);
  const session = await sessionFor(user);
  const token = signToken({ id: user.id, name: user.name, roles: session.user.roles, pages: session.pages, app });
  return { token, ...session };
}

/**
 * The signed-in user again (after a page reload), with the pages they may open now. A fresh token comes with it, so
 * a page added since the last login (new module, changed menu rights) is allowed by the API too, not only shown.
 * The new token runs its full time again from now (a day on the web, a month on the phone): a session ends only
 * after that long without opening the app. A disabled user is turned away here.
 */
export async function currentSession(userId, app = 'web') {
  const user = await activeUserBy(eq(users.userId, userId));
  if (!user) throw new UnauthorizedError('Account not found or inactive. Please log in again.');
  const session = await sessionFor(user);
  const token = signToken({ id: user.id, name: user.name, roles: session.user.roles, pages: session.pages, app });
  return { token, ...session };
}

export async function verifyPassword(userId, password) {
  const user = await activeUserBy(eq(users.userId, userId));
  return Boolean(user) && passwordsMatch(password, user.password);
}
