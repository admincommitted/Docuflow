import { env } from '../../../config/env.js';
import { appSetting } from '../../appSettings/appSettings.service.js';
import { createMailClient, documentFolders, inFolder, isMailConfigured } from '../mailDocuments/mailbox.js';
import { importNewMails } from './mailImporter.js';
import { mailLog } from './saveMail.js';

// Keeps one quiet connection to the mailbox. The mail server says when a mail arrives (IMAP IDLE), so a new mail is
// imported within seconds and waiting costs no CPU; a full check every 10 minutes picks up anything that was missed.

const CHECK_MS = 10 * 60 * 1000;
const SETTLE_MS = 2000; // customs sends several mails together
const IDLE_RENEW_MS = 4 * 60 * 1000; // renewed often, so a silently dead connection is noticed
const RETRY_MS = [15, 60, 300].map((seconds) => seconds * 1000);
const LOGIN_RETRY_MS = 30 * 60 * 1000; // a refused login is not tried again and again: the account could be locked

let client = null;
let running = false;
let stopped = true;
let failures = 0;
let timer = null; // next connect
let wake = null; // ends the waiting between two checks

const sleep = (ms) =>
  new Promise((resolve) => {
    const id = setTimeout(resolve, ms);
    wake = () => {
      clearTimeout(id);
      resolve();
    };
  });

async function watch() {
  client = createMailClient({ maxIdleTime: IDLE_RENEW_MS, socketTimeout: IDLE_RENEW_MS + 60000 });
  let newMail = false;
  client.on('exists', () => {
    newMail = true;
    wake?.();
  });
  client.on('close', () => wake?.());
  await client.connect();
  const folders = await documentFolders(client);
  if (!folders.length) throw new Error('no folder with customs mails');
  console.log(`[Mail import] connected, watching ${folders[0]}`);

  const settled = new Set();
  while (!stopped && client.usable) {
    newMail = false;
    const { done, skipped, failed } = await importNewMails(client, folders, settled);
    failures = 0;
    if (done || failed || skipped) console.log(`[Mail import] ${done} imported, ${skipped} skipped, ${failed} failed`);
    // the first folder stays open: that is the one the server reports new mails for
    if (folders.length > 1) await inFolder(client, folders[0], async () => {});
    if (!newMail && client.usable) {
      client.idle().catch(() => {}); // ends by itself with the next command
      await sleep(CHECK_MS);
    }
    if (newMail) await sleep(SETTLE_MS);
  }
}

async function run() {
  timer = null;
  let wait = RETRY_MS[0];
  try {
    if (!(await mailLog.isReady())) {
      console.error(
        '[Mail import] Not started: the table df_mail_import is missing (backend/db/sql/003_df_mail_import.sql).',
      );
      running = false;
      return;
    }
    await watch();
  } catch (error) {
    if (stopped) return;
    // never log the error object: it can hold the login command
    const refused = Boolean(error.authenticationFailed);
    console.error(`[Mail import] ${refused ? 'login refused' : (error.cause?.message ?? error.code ?? error.message)}`);
    wait = refused ? LOGIN_RETRY_MS : RETRY_MS[Math.min(failures, RETRY_MS.length - 1)];
    failures += 1;
  } finally {
    client?.close();
    client = null;
  }
  if (!stopped) timer = setTimeout(run, wait);
}

/** Starts the import when MAIL_IMPORT=1. Never throws and never holds up the API. */
export function startMailImport() {
  if (!appSetting('mailImport') || running) return;
  if (!isMailConfigured()) {
    console.error('[Mail import] Not started: CHA_EMAIL and CHA_EMAIL_PASSWORD are not set in backend/.env.');
    return;
  }
  running = true;
  stopped = false;
  run();
}

/** Closes the connection; a mail that is half done is taken up again at the next start. */
export async function stopMailImport() {
  stopped = true;
  running = false;
  clearTimeout(timer);
  wake?.();
  client?.close();
}
