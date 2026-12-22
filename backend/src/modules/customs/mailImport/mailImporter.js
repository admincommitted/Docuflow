import path from 'node:path';
import { appSetting } from '../../appSettings/appSettings.service.js';
import { inFolder, isGmailClient } from '../mailDocuments/mailbox.js';
import { parseCopy } from './parseCopies.js';
import { linesOfText, parseAcknowledgement, parseCustomCopy, parseGatepass, parseQuery } from './parseOthers.js';
import { pdfLinesLikeOldApp } from './pdfText.js';
import {
  mailLog,
  saveAcknowledgement,
  saveCustomCopy,
  saveFinalCopy,
  saveFirstCopy,
  saveGatepass,
  saveQuery,
} from './saveMail.js';

// The customs mails -> jobs, as the old app's 15-minute job did, but only reading the mailbox: which mails are done is
// kept in df_mail_import, not by moving mails.

const pdf = { extension: '.pdf', read: pdfLinesLikeOldApp };
const KINDS = {
  query: { subject: 'Bill of entry pending for query reply' },
  acknowledgement: {
    subject: 'Job number',
    also: 'success',
    extension: '.ack',
    read: linesOfText,
    parse: parseAcknowledgement,
    save: saveAcknowledgement,
  },
  'custom-copy': {
    subject: 'Outbound file generated',
    extension: '.prn',
    read: linesOfText,
    parse: parseCustomCopy,
    save: saveCustomCopy,
  },
  'first-copy': {
    subject: 'Electronic First copy',
    ...pdf,
    parse: (lines) => parseCopy(lines, false),
    save: saveFirstCopy,
  },
  'final-copy': { subject: 'Electronic Final', ...pdf, parse: (lines) => parseCopy(lines, true), save: saveFinalCopy },
  gatepass: { subject: 'Electronic eGatepass copy', ...pdf, parse: parseGatepass, save: saveGatepass },
};

const DAY_MS = 24 * 60 * 60 * 1000;
const LOOK_BACK_MS = 2 * DAY_MS; // late mails and earlier failures
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TRIES = 5;
const MAX_QUERY_TRIES = 300; // waits for its DSR row: every 10 minutes for two days

const kindOf = (subject) => {
  const text = String(subject ?? '').toLowerCase();
  return Object.keys(KINDS).find(
    (kind) => text.includes(KINDS[kind].subject.toLowerCase()) && text.includes(KINDS[kind].also ?? ''),
  );
};

function partsOf(node, found = []) {
  for (const child of node?.childNodes || []) partsOf(child, found);
  if (node && !node.childNodes?.length) {
    const name = path.basename(node.dispositionParameters?.filename || node.parameters?.name || '');
    found.push({ part: node.part || '1', name, type: String(node.type ?? '').toLowerCase() });
  }
  return found;
}

/** Where to start looking: a server that was off for a week catches up by itself. */
async function startOfSearch() {
  const { handled, imported } = await mailLog.newestMail();
  if (handled) return new Date(handled.getTime() - LOOK_BACK_MS);
  const from = appSetting('mailImportFrom');
  if (from) return new Date(`${from}T00:00:00+05:30`);
  return new Date((imported?.getTime() ?? Date.now()) - LOOK_BACK_MS);
}

function searchOf(since, isGmail) {
  const subjects = Object.values(KINDS).map(({ subject }) => subject);
  return isGmail
    ? {
        gmraw: `{${subjects.map((text) => `subject:"${text}"`).join(' ')}} after:${Math.floor(since.getTime() / 1000)}`,
      }
    : { or: subjects.map((subject) => ({ subject })), since: since.toISOString().slice(0, 10) };
}

async function download(client, uid, part) {
  const { content } = await client.download(String(uid), part, { uid: true, maxBytes: MAX_FILE_BYTES });
  if (!content) throw new Error('The attachment could not be read');
  const chunks = [];
  for await (const chunk of content) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function importQuery(client, mail) {
  const texts = partsOf(mail.bodyStructure).filter(({ type, name }) => type.startsWith('text/') && !name);
  for (const { part } of texts) {
    const body = (await download(client, mail.uid, part)).toString('utf8');
    const details = parseQuery(body.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' '));
    if (details) return { ...(await saveQuery(details)), beNo: details.beNo, beDate: details.beDate };
  }
  return { status: 'skipped', reason: 'No BE no and date in the mail' };
}

/** One mail: every fitting attachment is read and saved. Returns what to keep in df_mail_import. */
async function importMail(client, mail) {
  if (mail.kind === 'query') return importQuery(client, mail);
  const { extension, read, parse, save } = KINDS[mail.kind];
  const files = partsOf(mail.bodyStructure).filter(({ name }) => path.extname(name).toLowerCase() === extension);
  let result = { status: 'skipped', reason: `No ${extension} file in the mail` };
  for (const { part, name } of files) {
    const content = await download(client, mail.uid, part);
    const details = parse(await read(content));
    if (!details) {
      if (result.status !== 'done') result = { ...result, reason: 'The file is not one the list takes' };
      continue;
    }
    const saved = await save(details, { name, content }, mail.receivedAt);
    if (result.status !== 'done') result = { ...saved, beNo: details.beNo, beDate: details.beDate };
  }
  return result;
}

const isLostConnection = (client) => !client.usable;
// the database text only: drizzle's own message holds the whole statement
const reasonOf = (error) => String(error.cause?.message ?? error.message ?? error);

/**
 * Finds the customs mails that are not handled yet and imports them, oldest first.
 * `settled` (folder:uid of mails that need no further look) belongs to one connection and saves asking for them again.
 */
export async function importNewMails(client, folders, settled) {
  const since = await startOfSearch();
  const counts = { done: 0, skipped: 0, failed: 0 };

  for (const folder of folders) {
    await inFolder(client, folder, async () => {
      const found = await client.search(searchOf(since, isGmailClient(client)), { uid: true });
      // imapflow answers false, not an error, when the server refuses: connect again instead of waiting 10 minutes
      if (!found) throw new Error('the mailbox did not answer the search');
      const uids = found.filter((uid) => !settled.has(`${folder}:${uid}`));
      if (!uids.length) return;

      const mails = [];
      const wanted = { uid: true, envelope: true, internalDate: true, bodyStructure: true };
      for await (const mail of client.fetch(uids.join(','), wanted, { uid: true })) {
        const kind = kindOf(mail.envelope?.subject);
        if (!kind) {
          settled.add(`${folder}:${mail.uid}`);
          continue;
        }
        const receivedAt = new Date(mail.internalDate || mail.envelope.date || Date.now());
        // Gmail's own number never changes, also when the old app moves the mail
        const key = mail.emailId || mail.envelope.messageId || `${folder}:${mail.uid}`;
        mails.push({ ...mail, kind, key, receivedAt });
      }
      mails.sort((a, b) => a.receivedAt - b.receivedAt);

      for (const mail of mails) {
        const maxTries = mail.kind === 'query' ? MAX_QUERY_TRIES : MAX_TRIES;
        const isMine = await mailLog.claim({ ...mail, subject: mail.envelope.subject }, maxTries);
        let status = 'settled';
        if (isMine) {
          let result;
          try {
            result = await importMail(client, mail);
          } catch (error) {
            // the mailbox went away: not this mail's fault, it is taken up again after the next connect
            if (isLostConnection(client)) throw error;
            result = { status: 'failed', reason: reasonOf(error) };
          }
          await mailLog.finish(mail.key, result);
          status = result.status;
          counts[status] += 1;
          if (status === 'failed')
            console.warn(`[Mail import] ${mail.kind} "${mail.envelope.subject}": ${result.reason}`);
        } else if (await mailLog.mayRetry(mail.key, maxTries)) status = 'failed';
        if (status !== 'failed') settled.add(`${folder}:${mail.uid}`);
      }
    });
  }
  return counts;
}
