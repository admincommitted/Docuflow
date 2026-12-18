import { ImapFlow } from 'imapflow';
import { env } from '../../../config/env.js';
import { ApiError } from '../../../core/http/index.js';

// The old app still works on this mailbox: it takes new mails from INBOX and moves them to its own folders.
// So this file only READS. Every folder is opened with EXAMINE (readOnly), where the mail server itself refuses any
// change, and imapflow fetches with BODY.PEEK, so a mail never turns "read". Never add move / flag / delete here.

const IDLE_CLOSE_MS = 2 * 60 * 1000;
// used only when the mailbox has no "All Mail" folder: INBOX and the folders the old app moves mails to
const OLD_APP_FOLDERS = ['INBOX', 'FirstCopy_ShipBill', 'ShipBill', 'eGatepass', 'Custom_Copy'];

let session = null; // { client, folders, isGmail }
let opening = null;
let idleTimer = null;
let inUse = 0;

export const isMailConfigured = () => Boolean(env.documentMail.user && env.documentMail.password);

/** A connection that is not opened yet. The error object is never logged: it can hold the login command. */
export function createMailClient(options) {
  const { host, port, user, password } = env.documentMail;
  const client = new ImapFlow({
    host,
    port,
    secure: true,
    auth: { user, pass: password },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 10000,
    ...options,
  });
  // without a listener a dropped connection would stop the server
  client.on('error', () => {});
  return client;
}

/** Gmail's All Mail, else INBOX and the folders the old app moves mails to. */
export async function documentFolders(client) {
  const boxes = await client.list();
  const allMail = boxes.find((box) => box.specialUse === '\\All');
  return allMail ? [allMail.path] : boxes.filter((box) => OLD_APP_FOLDERS.includes(box.path)).map((box) => box.path);
}

export const isGmailClient = (client) => client.capabilities.has('X-GM-EXT-1');

// a dropped connection is opened again by the next request
async function open() {
  const client = createMailClient({ disableAutoIdle: true, socketTimeout: 60000 });
  client.on('close', () => {
    if (session?.client === client) session = null;
  });
  await client.connect();

  return { client, folders: await documentFolders(client), isGmail: isGmailClient(client) };
}

function connect() {
  if (session?.client.usable) return session;
  opening ??= open()
    .then((opened) => (session = opened))
    .finally(() => {
      opening = null;
    });
  return opening;
}

function closeWhenIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (inUse || !session) return;
    const { client } = session;
    session = null;
    client.logout().catch(() => client.close());
  }, IDLE_CLOSE_MS);
  idleTimer.unref();
}

/** Runs work({ client, folders, isGmail }) on one shared connection, which closes after 2 quiet minutes. */
export async function withMailbox(work) {
  if (!isMailConfigured()) throw new ApiError(503, 'Mail documents are not set up yet.');
  inUse += 1;
  try {
    return await work(await connect());
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // never log the error object: it can hold the login command
    console.error(`[Mail documents] ${error.authenticationFailed ? 'login refused' : error.code || error.message}`);
    throw new ApiError(502, 'The mailbox could not be opened. Please try again in a minute.');
  } finally {
    inUse -= 1;
    closeWhenIdle();
  }
}

/** Opens one folder read-only, runs work(client) and frees the folder again. */
export async function inFolder(client, folder, work) {
  const lock = await client.getMailboxLock(folder, { readOnly: true });
  try {
    return await work(client);
  } finally {
    lock.release();
  }
}
