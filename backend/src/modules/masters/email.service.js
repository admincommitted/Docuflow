import { and, asc, desc, eq, ne } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { clients, emailNotificationMaster, emailNotificationType } from '../../db/schema/index.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../core/http/index.js';

// E-mail notification master / report (old /EmailNotification). Rows keep the old form: type and agent names
// copied in, CC joined by ",", status bit.

const toNotification = ({ status, sendCC, ...row }) => ({
  ...row,
  sendCC: sendCC || '',
  ccList: (sendCC || '')
    .split(',')
    .map((mail) => mail.trim())
    .filter(Boolean),
  active: Boolean(status),
});

export async function listNotifications() {
  const rows = await db
    .select({
      id: emailNotificationMaster.id,
      recordType: emailNotificationMaster.recordType,
      typeId: emailNotificationMaster.emailNotificationTypeId,
      typeName: emailNotificationMaster.emailNotificationTypeName,
      clientId: emailNotificationMaster.clientId,
      clientName: emailNotificationMaster.clientName,
      sendTo: emailNotificationMaster.sendTo,
      sendCC: emailNotificationMaster.sendCC,
      status: emailNotificationMaster.status,
    })
    .from(emailNotificationMaster)
    .orderBy(desc(emailNotificationMaster.id));
  return rows.map(toNotification);
}

export async function listTypes() {
  return db
    .select({
      id: emailNotificationType.id,
      name: emailNotificationType.name,
      recordType: emailNotificationType.recordType,
    })
    .from(emailNotificationType)
    .orderBy(asc(emailNotificationType.recordType), asc(emailNotificationType.name));
}

async function findNotification(id) {
  const [row] = await db
    .select({ id: emailNotificationMaster.id })
    .from(emailNotificationMaster)
    .where(eq(emailNotificationMaster.id, id));
  if (!row) throw new NotFoundError('E-mail notification not found');
}

/** Checks the type (and that it belongs to the record type) and the agent, and returns their names. */
async function resolveNames(input) {
  const [[type], [client]] = await Promise.all([
    db
      .select({ name: emailNotificationType.name, recordType: emailNotificationType.recordType })
      .from(emailNotificationType)
      .where(eq(emailNotificationType.id, input.typeId)),
    db.select({ name: clients.clientName }).from(clients).where(eq(clients.clientId, input.clientId)),
  ]);
  if (!type) throw new BadRequestError('Notification type not found');
  if (type.recordType !== input.recordType) {
    throw new BadRequestError(`${type.name} is not an ${input.recordType} notification`);
  }
  if (!client) throw new BadRequestError('Agent not found');
  return { typeName: type.name, clientName: client.name };
}

/** The old save skipped a second row for the same type + record type + agent without a word; now it is refused. */
async function assertUnique(input, names, exceptId) {
  const [twin] = await db
    .select({ id: emailNotificationMaster.id })
    .from(emailNotificationMaster)
    .where(
      and(
        eq(emailNotificationMaster.emailNotificationTypeId, input.typeId),
        eq(emailNotificationMaster.recordType, input.recordType),
        eq(emailNotificationMaster.clientId, input.clientId),
        exceptId ? ne(emailNotificationMaster.id, exceptId) : undefined,
      ),
    );
  if (twin) {
    throw new ConflictError(`${names.clientName} already has the ${input.recordType} notification "${names.typeName}"`);
  }
}

const rowValues = (input, names) => ({
  recordType: input.recordType,
  emailNotificationTypeId: input.typeId,
  emailNotificationTypeName: names.typeName,
  clientId: input.clientId,
  clientName: names.clientName,
  sendTo: input.sendTo,
  sendCC: input.sendCC.join(','),
});

export async function createNotification(input) {
  const names = await resolveNames(input);
  await assertUnique(input, names);
  await db.insert(emailNotificationMaster).values({ ...rowValues(input, names), status: true });
}

export async function updateNotification(id, input) {
  await findNotification(id);
  const names = await resolveNames(input);
  await assertUnique(input, names, id);
  await db.update(emailNotificationMaster).set(rowValues(input, names)).where(eq(emailNotificationMaster.id, id));
}

export async function setNotificationActive(id, active) {
  await findNotification(id);
  await db.update(emailNotificationMaster).set({ status: active }).where(eq(emailNotificationMaster.id, id));
}
