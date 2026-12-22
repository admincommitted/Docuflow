import cron from 'node-cron';
import { sql } from 'drizzle-orm';
import { appSetting } from '../appSettings/appSettings.service.js';
import { execObjects } from '../masters/common.js';
import { mailErrorText, mailClient, mailboxesToSearch, noteResult } from './mailboxStore.js';

// A shipment's e-mail conversation. Every few minutes (CONVERSATION_SYNC=1, office server) the NEW mails of every
// company mailbox (CHA + Settings > E-mail) are read READ-ONLY: folders open with EXAMINE and bodies come with
// BODY.PEEK, so no mail turns "read", moves or changes. A mail that names a real BE / SB no (one in
// Email_Configuration) is copied to df_conversation_mail; the timeline then reads only that table, so it opens at once.

const TEXT_BYTES = 40 * 1024;
const TEXT_CHARS = 5000;
const MAX_PER_RUN = 400; // mails read per folder per run; a long first copy goes on in the next runs
const CHUNK = 50;
const MAX_MESSAGES = 50;
const DAY_MS = 24 * 60 * 60 * 1000;
// customs (ICEGATE) document mails: already in "Mail documents", not a conversation
const SKIP_SENDERS = /@(icegate\.gov\.in|.*\.icegate\.gov\.in)$/i;

async function foldersOf(client) {
  const boxes = await client.list();
  const all = boxes.find((box) => box.specialUse === '\\All');
  if (all) return [all.path];
  return boxes.filter((box) => box.path === 'INBOX' || box.specialUse === '\\Sent').map((box) => box.path);
}

const textPart = (node) => ({
  part: node.part || '1',
  encoding: String(node.encoding || '').toLowerCase(),
  charset: String(node.parameters?.charset || 'utf-8').toLowerCase(),
});

// the text part to show (plain first, else html) and the attached file names
function partsOf(node, found = { plain: null, html: null, files: [] }) {
  if (!node) return found;
  if (node.childNodes?.length) {
    for (const child of node.childNodes) partsOf(child, found);
    return found;
  }
  const name = node.dispositionParameters?.filename || node.parameters?.name;
  if (name && node.disposition !== 'inline') found.files.push(name);
  else if (node.type === 'text/plain' && !found.plain) found.plain = textPart(node);
  else if (node.type === 'text/html' && !found.html) found.html = textPart(node);
  return found;
}

const decodeEntities = (text) =>
  text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

const htmlToText = (html) =>
  decodeEntities(
    html
      .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|tr|li|h\d)>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  );

/** Only the new part of a reply: the quoted older mail ("On ... wrote:", "> ...", "From: ...") is cut off. */
function newPartOf(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const cut = lines.findIndex(
    (line, index) =>
      /^On .+wrote:\s*$/i.test(line.trim()) ||
      (/^On .+/i.test(line.trim()) && /wrote:\s*$/i.test(lines[index + 1] || '')) ||
      /^-{2,}\s*Original Message\s*-{2,}/i.test(line.trim()) ||
      (/^From:\s/i.test(line.trim()) && /^(Sent|Date):\s/i.test((lines[index + 1] || '').trim())),
  );
  const kept = (cut > 0 ? lines.slice(0, cut) : lines).filter((line) => !line.startsWith('>'));
  return kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, TEXT_CHARS);
}

const decodeQuotedPrintable = (text) =>
  Buffer.from(
    text.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16))),
    'latin1',
  );

/** The raw body part (as the mail server sends it) as readable text: only the new part of the mail. */
function readableText(raw, { encoding, charset }, isHtml) {
  const text = raw.toString('latin1');
  const bytes =
    encoding === 'base64'
      ? Buffer.from(text.replace(/\s+/g, ''), 'base64')
      : encoding === 'quoted-printable'
        ? decodeQuotedPrintable(text)
        : Buffer.from(text, 'latin1');
  let decoded;
  try {
    decoded = new TextDecoder(charset).decode(bytes);
  } catch {
    decoded = bytes.toString('utf8');
  }
  return newPartOf(isHtml ? htmlToText(decoded) : decoded);
}

/** The text of many mails in one go: one FETCH per body-part number instead of one download per mail. */
async function fillTexts(client, mails) {
  const byPart = new Map();
  for (const mail of mails) {
    const chosen = mail.parts.plain || mail.parts.html;
    if (!chosen) continue;
    if (!byPart.has(chosen.part)) byPart.set(chosen.part, []);
    byPart.get(chosen.part).push(mail);
  }
  for (const [part, list] of byPart) {
    const byUid = new Map(list.map((mail) => [mail.uid, mail]));
    for await (const fetched of client.fetch(
      [...byUid.keys()].join(','),
      { uid: true, bodyParts: [part] },
      { uid: true },
    )) {
      const mail = byUid.get(fetched.uid);
      const raw = fetched.bodyParts?.get(part);
      if (!mail || !raw) continue;
      const isHtml = !mail.parts.plain;
      mail.text = readableText(raw.subarray(0, TEXT_BYTES * 4), isHtml ? mail.parts.html : mail.parts.plain, isHtml);
    }
  }
}

const addressOf = (item) => ({ name: item?.name || '', address: (item?.address || '').toLowerCase() });

// open connections, kept 30 quiet minutes: opening Gmail's All Mail takes many seconds, a kept one answers at once
const SESSION_IDLE_MS = 30 * 60 * 1000;
const sessions = new Map(); // email -> { client, folders, isGmail, timer, opening }

async function sessionOf(box) {
  const old = sessions.get(box.email);
  if (old?.client.usable) return old;
  if (old?.opening && old.password === box.password) return old.opening;
  const client = mailClient(box);
  const opening = (async () => {
    await client.connect();
    const session = {
      client,
      password: box.password,
      folders: await foldersOf(client),
      isGmail: client.capabilities.has('X-GM-EXT-1'),
    };
    client.on('close', () => {
      if (sessions.get(box.email)?.client === client) sessions.delete(box.email);
    });
    sessions.set(box.email, session);
    return session;
  })();
  sessions.set(box.email, { client, password: box.password, opening });
  try {
    return await opening;
  } catch (error) {
    sessions.delete(box.email);
    client.close();
    throw error;
  }
}

function closeLater(email) {
  const session = sessions.get(email);
  if (!session) return;
  clearTimeout(session.timer);
  session.timer = setTimeout(() => {
    sessions.delete(email);
    session.client.logout().catch(() => session.client.close());
  }, SESSION_IDLE_MS);
  session.timer.unref();
}

// ---- the background copy ----
const BE_CANDIDATE = /(?<!\d)\d{7}(?!\d)/g;
// in the text a no counts only right after a BE / SB word ("BE No 5637317", "B/E: 5637317", "Shipping Bill 1234567")
const BE_IN_TEXT =
  /\b(?:B\s*\/?\s*E|BOE|Bill\s+of\s+Entry|S\s*\/?\s*B|Shipping\s+Bill|LEO)\b[^\d\n]{0,20}(\d{7})(?!\d)/gi;
// newsletters / bulk mail carry one of these headers: never a shipment conversation
const isBulk = (headers) => /^(list-unsubscribe|list-id):|^precedence:\s*(bulk|list|junk)/im.test(headers);

/** The possible BE / SB nos of a mail: any 7-digit no in the subject or a file name, and in the text after a BE word. */
const numbersIn = (mail) =>
  new Set([
    ...[...`${mail.subject} ${mail.parts.files.join(' ')}`.matchAll(BE_CANDIDATE)].map((match) => match[0]),
    ...[...mail.text.matchAll(BE_IN_TEXT)].map((match) => match[1]),
  ]);
const iso = (date) => new Date(date || 0).toISOString();

/** The 7-digit numbers in the mail that are real BE / SB nos (in Email_Configuration). */
async function realNumbers(candidates) {
  const list = [...candidates];
  if (!list.length) return new Set();
  const rows = await execObjects(sql`
    SELECT DISTINCT BE_Or_SE_No AS no FROM Email_Configuration
    WHERE BE_Or_SE_No IN (${sql.join(
      list.map((no) => sql`${no}`),
      sql`, `,
    )})`);
  return new Set(rows.map((row) => String(row.no).trim()));
}

async function saveMail(mail, beNo, mailbox) {
  const people = [mail.from, ...mail.to, ...mail.cc].map((person) => person.address).filter(Boolean);
  await execObjects(sql`
    IF EXISTS (SELECT 1 FROM dbo.df_conversation_mail WHERE message_key = ${mail.key} AND be_no = ${beNo})
      UPDATE dbo.df_conversation_mail SET mailboxes = mailboxes + ';' + ${mailbox}
      WHERE message_key = ${mail.key} AND be_no = ${beNo} AND CHARINDEX(${mailbox}, mailboxes) = 0
    ELSE
      INSERT INTO dbo.df_conversation_mail
        (be_no, message_key, subject, from_email, from_name, to_list, cc_list, people, files, body_text, mailboxes, sent_at, created_at)
      VALUES (${beNo}, ${mail.key}, ${mail.subject.slice(0, 500)}, ${mail.from.address.slice(0, 200) || null},
        ${mail.from.name.slice(0, 200) || null}, ${JSON.stringify(mail.to).slice(0, 2000)},
        ${JSON.stringify(mail.cc).slice(0, 2000)}, ${`;${people.join(';')};`.slice(0, 2000)},
        ${JSON.stringify(mail.files).slice(0, 2000)}, ${mail.text}, ${mailbox}, ${mail.sentAt}, SYSUTCDATETIME())`);
}

async function stateOf(email) {
  const rows = await execObjects(sql`
    SELECT folder, uid_validity AS uidValidity, last_uid AS lastUid
    FROM dbo.df_conversation_sync WHERE mailbox_email = ${email}`);
  return new Map(
    rows.map((row) => [row.folder, { uidValidity: Number(row.uidValidity), lastUid: Number(row.lastUid) }]),
  );
}

async function saveState(email, folder, uidValidity, lastUid, error = null) {
  await execObjects(sql`
    IF EXISTS (SELECT 1 FROM dbo.df_conversation_sync WHERE mailbox_email = ${email} AND folder = ${folder})
      UPDATE dbo.df_conversation_sync
      SET uid_validity = ${uidValidity}, last_uid = ${lastUid}, synced_at = SYSUTCDATETIME(), last_error = ${error}
      WHERE mailbox_email = ${email} AND folder = ${folder}
    ELSE
      INSERT INTO dbo.df_conversation_sync (mailbox_email, folder, uid_validity, last_uid, synced_at, last_error)
      VALUES (${email}, ${folder}, ${uidValidity}, ${lastUid}, SYSUTCDATETIME(), ${error})`);
}

/** Copies the new mails of one folder; returns how many mails were saved against a BE / SB no. */
async function syncFolder(client, box, folder, state) {
  const lock = await client.getMailboxLock(folder, { readOnly: true });
  try {
    const uidValidity = Number(client.mailbox.uidValidity);
    const known = state.get(folder);
    const fresh = !known || known.uidValidity !== uidValidity;
    const lastUid = fresh ? 0 : known.lastUid;
    const query = fresh
      ? { since: new Date(Date.now() - appSetting('conversationSyncDays') * DAY_MS) }
      : { uid: `${lastUid + 1}:*` };
    const uids = ((await client.search(query, { uid: true })) || [])
      .filter((uid) => uid > lastUid)
      .sort((a, b) => a - b)
      .slice(0, MAX_PER_RUN);
    if (!uids.length) {
      const top = fresh ? Math.max(0, Number(client.mailbox.uidNext) - 1) : lastUid;
      await saveState(box.email, folder, uidValidity, top);
      return 0;
    }

    let saved = 0;
    for (let start = 0; start < uids.length; start += CHUNK) {
      const chunk = uids.slice(start, start + CHUNK);
      const mails = [];
      for await (const item of client.fetch(
        chunk.join(','),
        {
          uid: true,
          envelope: true,
          internalDate: true,
          bodyStructure: true,
          headers: ['list-unsubscribe', 'list-id', 'precedence'],
        },
        { uid: true },
      )) {
        const from = addressOf(item.envelope?.from?.[0]);
        if (SKIP_SENDERS.test(from.address) || isBulk(item.headers?.toString() || '')) continue;
        mails.push({
          uid: item.uid,
          key: String(item.envelope?.messageId || `${box.email}:${folder}:${item.uid}`).slice(0, 300),
          subject: item.envelope?.subject || '(no subject)',
          from,
          to: (item.envelope?.to || []).map(addressOf),
          cc: (item.envelope?.cc || []).map(addressOf),
          sentAt: iso(item.internalDate || item.envelope?.date),
          parts: partsOf(item.bodyStructure),
          text: '',
        });
      }
      await fillTexts(client, mails).catch(() => {});
      const candidates = new Set(mails.flatMap((mail) => [...numbersIn(mail)]));
      const real = await realNumbers(candidates);
      for (const mail of mails)
        for (const no of numbersIn(mail))
          if (real.has(no)) {
            await saveMail({ ...mail, files: mail.parts.files }, no, box.email);
            saved += 1;
          }
      await saveState(box.email, folder, uidValidity, chunk.at(-1));
    }
    return saved;
  } finally {
    lock.release();
  }
}

let syncing = null;
let lastRun = null; // { at, saved, errors }

/** One pass over every mailbox (CHA + Settings > E-mail). A pass already running is joined, not started again. */
export function syncConversations() {
  syncing ??= (async () => {
    const boxes = await mailboxesToSearch();
    let saved = 0;
    let errors = 0;
    for (const box of boxes) {
      try {
        const { client, folders } = await sessionOf(box);
        const state = await stateOf(box.email);
        for (const folder of folders) saved += await syncFolder(client, box, folder, state);
        await noteResult(box.id, null);
      } catch (error) {
        errors += 1;
        const reason = mailErrorText(error);
        console.error(`[Conversation sync] ${box.email}: ${error?.code || error?.message}`);
        await noteResult(box.id, reason);
        sessions.get(box.email)?.client.close();
        sessions.delete(box.email);
      } finally {
        closeLater(box.email);
      }
    }
    lastRun = { at: new Date().toISOString(), saved, errors };
    if (saved) console.log(`[Conversation sync] ${saved} mail(s) saved to shipments`);
    return lastRun;
  })().finally(() => {
    syncing = null;
  });
  return syncing;
}

let task = null;

/** Every CONVERSATION_SYNC_MINUTES (default 10), and once a minute after the start. Only where CONVERSATION_SYNC=1. */
export function startConversationSync() {
  if (!appSetting('conversationSync') || task) return;
  const run = () => syncConversations().catch((error) => console.error(`[Conversation sync] ${error.message}`));
  task = cron.schedule(`*/${appSetting('conversationSyncMinutes')} * * * *`, run);
  setTimeout(run, 60 * 1000).unref();
  console.log(`[Conversation sync] On: every ${appSetting('conversationSyncMinutes')} min`);
}

export function stopConversationSync() {
  task?.stop();
  task = null;
  for (const { client } of sessions.values()) client?.close();
  sessions.clear();
}

/** Settings: is the sync on, when did it last run, per mailbox the last copy time and error. */
export async function syncStatus() {
  let mailboxes = [];
  try {
    mailboxes = await execObjects(sql`
      SELECT mailbox_email AS email, CONVERT(VARCHAR(19), MIN(synced_at), 126) AS syncedAt, MAX(last_error) AS error
      FROM dbo.df_conversation_sync GROUP BY mailbox_email`);
  } catch {
    mailboxes = [];
  }
  return {
    isOn: appSetting('conversationSync'),
    minutes: appSetting('conversationSyncMinutes'),
    running: Boolean(syncing),
    lastRun,
    mailboxes: mailboxes.map((row) => ({ ...row, syncedAt: row.syncedAt ? `${row.syncedAt}Z` : null })),
  };
}

const jsonList = (text) => {
  try {
    return JSON.parse(text || '[]');
  } catch {
    return [];
  }
};

/** The copied mails of this BE / SB no, newest first; with the agent's e-mail only those sent to / from the agent. */
export async function conversationFromCopy({ beNo, agentEmail }) {
  const agent = agentEmail ? agentEmail.toLowerCase() : null;
  let rows;
  try {
    rows = await execObjects(sql`
      SELECT TOP (${MAX_MESSAGES}) id, message_key AS messageKey, subject, from_email AS fromEmail, from_name AS fromName,
        to_list AS toList, cc_list AS ccList, files, body_text AS text, mailboxes,
        CONVERT(VARCHAR(19), sent_at, 126) AS sentAt
      FROM dbo.df_conversation_mail
      WHERE be_no = ${String(beNo)} ${agent ? sql`AND people LIKE ${`%;${agent};%`}` : sql``}
      ORDER BY sent_at DESC`);
  } catch {
    return { messages: [], ready: false, sync: await syncStatus() };
  }
  const messages = rows.map((row) => ({
    id: String(row.id),
    subject: row.subject || '(no subject)',
    from: { name: row.fromName || '', address: row.fromEmail || '' },
    to: jsonList(row.toList),
    cc: jsonList(row.ccList),
    date: `${row.sentAt}Z`,
    files: jsonList(row.files),
    text: row.text || '',
    mailboxes: String(row.mailboxes || '')
      .split(';')
      .filter(Boolean),
  }));
  return { messages, ready: true, sync: await syncStatus() };
}
