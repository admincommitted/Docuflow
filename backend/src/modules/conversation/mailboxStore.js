import { ImapFlow } from 'imapflow';
import { sql } from 'drizzle-orm';
import { env } from '../../config/env.js';
import { BadRequestError, NotFoundError } from '../../core/http/index.js';
import { execObjects } from '../masters/common.js';
import { decryptSecret, encryptSecret } from './secretBox.js';

// Settings > E-mail: the company mailboxes searched for a shipment's conversation (df_conversation_mailbox).
// The CHA mailbox from backend/.env is always searched too. Passwords never leave the server.

const NOW_IST = sql`DATEADD(MINUTE, 330, SYSUTCDATETIME())`;

/** An IMAP connection, not opened yet. The error object is never logged: it can hold the login command. */
export function mailClient({ host, email, password }) {
  const client = new ImapFlow({
    host: host || 'imap.gmail.com',
    port: 993,
    secure: true,
    auth: { user: email, pass: password },
    logger: false,
    disableAutoIdle: true,
    connectionTimeout: 15000,
    greetingTimeout: 10000,
    socketTimeout: 45000,
  });
  client.on('error', () => {});
  return client;
}

/** A plain reason for a failed login / search, for the admin. */
export function mailErrorText(error) {
  if (error?.authenticationFailed) return 'Login refused. Check the e-mail and the app password.';
  if (['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET'].includes(error?.code))
    return 'The mail server could not be reached. Check the internet and try again.';
  if (error?.message === 'timeout') return 'The mailbox took too long to answer.';
  return 'The mailbox could not be opened.';
}

/** Logs in once and out again: throws a BadRequest with a plain reason when it does not work. */
export async function checkLogin(box) {
  const client = mailClient(box);
  try {
    await client.connect();
    await client.logout();
  } catch (error) {
    client.close();
    throw new BadRequestError(mailErrorText(error));
  }
}

const listColumns = sql`id, email, label, imap_host AS host, is_active AS active,
  CONVERT(VARCHAR(19), last_ok_at, 120) AS lastOkAt, last_error AS lastError`;

/** The saved mailboxes, without passwords, plus the CHA mailbox of this server (fixed). */
export async function listMailboxes() {
  const rows = await execObjects(sql`SELECT ${listColumns} FROM dbo.df_conversation_mailbox ORDER BY id`);
  const cha = env.documentMail.user
    ? {
        id: 'cha',
        email: env.documentMail.user.toLowerCase(),
        label: 'CHA mailbox (server)',
        fixed: true,
        active: true,
      }
    : null;
  return { cha, mailboxes: rows.map((row) => ({ ...row, active: Boolean(row.active) })) };
}

async function rowOf(id) {
  const [row] = await execObjects(
    sql`SELECT id, email, imap_host AS host, password_enc AS passwordEnc FROM dbo.df_conversation_mailbox WHERE id = ${id}`,
  );
  if (!row) throw new NotFoundError('Mailbox not found');
  return row;
}

export async function addMailbox({ email, label, host, password }, userId) {
  const [taken] = await execObjects(sql`SELECT id FROM dbo.df_conversation_mailbox WHERE email = ${email}`);
  if (taken || email === env.documentMail.user?.toLowerCase())
    throw new BadRequestError('This mailbox is already added');
  await checkLogin({ host, email, password });
  await execObjects(sql`
    INSERT INTO dbo.df_conversation_mailbox (email, label, imap_host, password_enc, last_ok_at, created_by, created_at, updated_at)
    VALUES (${email}, ${label || null}, ${host}, ${encryptSecret(password)}, ${NOW_IST}, ${userId}, ${NOW_IST}, ${NOW_IST})`);
  return listMailboxes();
}

/** Label / on-off / a new app password (checked before it is saved). */
export async function updateMailbox(id, { label, active, password }) {
  const row = await rowOf(id);
  if (password) await checkLogin({ host: row.host, email: row.email, password });
  await execObjects(sql`
    UPDATE dbo.df_conversation_mailbox SET
      label = ${label === undefined ? sql`label` : label || null},
      is_active = ${active === undefined ? sql`is_active` : active ? 1 : 0},
      password_enc = ${password ? encryptSecret(password) : sql`password_enc`},
      last_error = ${password ? null : sql`last_error`},
      last_ok_at = ${password ? NOW_IST : sql`last_ok_at`},
      updated_at = ${NOW_IST}
    WHERE id = ${id}`);
  return listMailboxes();
}

export async function removeMailbox(id) {
  await rowOf(id);
  await execObjects(sql`DELETE FROM dbo.df_conversation_mailbox WHERE id = ${id}`);
  return listMailboxes();
}

/** Logs in with the saved password and notes the result. */
export async function testMailbox(id) {
  const row = await rowOf(id);
  const password = decryptSecret(row.passwordEnc);
  if (!password) throw new BadRequestError('The saved password cannot be read any more. Type the app password again.');
  try {
    await checkLogin({ host: row.host, email: row.email, password });
    await noteResult(id, null);
  } catch (error) {
    await noteResult(id, error.message);
    throw error;
  }
  return listMailboxes();
}

/** Every mailbox to search: CHA (from .env) + the active saved ones, with passwords. Server only. */
export async function mailboxesToSearch() {
  const boxes = [];
  const { user, password, host } = env.documentMail;
  if (user && password) boxes.push({ id: 'cha', email: user.toLowerCase(), label: 'CHA mailbox', host, password });
  let rows = [];
  try {
    rows = await execObjects(sql`
      SELECT id, email, label, imap_host AS host, password_enc AS passwordEnc
      FROM dbo.df_conversation_mailbox WHERE is_active = 1 ORDER BY id`);
  } catch {
    rows = []; // the table is made at the next start (db/sql/004)
  }
  for (const row of rows) {
    const secret = decryptSecret(row.passwordEnc);
    if (secret) boxes.push({ ...row, password: secret });
  }
  return boxes;
}

/** Saves the last search / login result of a saved mailbox (error = null when it worked). */
export async function noteResult(id, error) {
  if (id === 'cha') return;
  await execObjects(sql`
    UPDATE dbo.df_conversation_mailbox
    SET last_error = ${error ? String(error).slice(0, 300) : null},
        last_ok_at = ${error ? sql`last_ok_at` : NOW_IST}
    WHERE id = ${id}`).catch(() => {});
}
