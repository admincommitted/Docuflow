import path from 'node:path';
import { NotFoundError } from '../../../core/http/index.js';
import { inFolder, withMailbox } from './mailbox.js';

/** The mails the old app takes documents from, by subject. Any other mail is never listed and cannot be opened. */
export const MAIL_KINDS = {
  'first-copy': 'Electronic First copy',
  'final-copy': 'Electronic Final',
  gatepass: 'Electronic eGatepass copy',
  'custom-copy': 'Outbound file generated',
};

// .prn (customs copy) is plain text
const FILE_TYPES = {
  '.pdf': 'application/pdf',
  '.prn': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};
const MAX_MAILS = 100;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const CACHE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const kindOf = (subject) =>
  Object.keys(MAIL_KINDS).find((kind) => (subject || '').toLowerCase().includes(MAIL_KINDS[kind].toLowerCase()));

const fileNameOf = (node) => path.basename(node.dispositionParameters?.filename || node.parameters?.name || '');

/** The document files of one mail's structure: [{ part, name, size }]. */
function filesOf(node, found = []) {
  for (const child of node?.childNodes || []) filesOf(child, found);
  if (!node?.childNodes?.length) {
    const name = fileNameOf(node || {});
    // base64 in the mail is about a third larger than the file
    if (FILE_TYPES[path.extname(name).toLowerCase()])
      found.push({ part: node.part || '1', name, size: Math.round((node.size || 0) * 0.73) });
  }
  return found;
}

// "... for Bill of Entry No5773331Dt17122026" -> 5773331: the BE / SB no the mail is about
const numberOf = (subject) => /\bNo\.?\s*(\d{5,})/i.exec(subject || '')?.[1] || null;

const quoted = (text) => `"${text.replace(/["\\]/g, ' ').trim()}"`;

/** Gmail's own search also reads inside the PDFs; any other mail server gets a plain subject + text search. */
function searchOf({ kind, from, to, search }, isGmail) {
  if (isGmail) {
    const subjects = (kind ? [kind] : Object.keys(MAIL_KINDS)).map((key) => `subject:${quoted(MAIL_KINDS[key])}`);
    const terms = [`{${subjects.join(' ')}}`, 'has:attachment'];
    if (search) terms.push(quoted(search));
    else {
      // seconds, Indian midnight: Gmail reads a plain date in its own time zone
      terms.push(`after:${Date.parse(`${from}T00:00:00+05:30`) / 1000}`);
      terms.push(`before:${(Date.parse(`${to}T00:00:00+05:30`) + DAY_MS) / 1000}`);
    }
    return { gmraw: terms.join(' ') };
  }
  const subject = kind
    ? { subject: MAIL_KINDS[kind] }
    : { or: Object.values(MAIL_KINDS).map((text) => ({ subject: text })) };
  if (search) return { ...subject, text: search };
  return { ...subject, since: from, before: new Date(Date.parse(to) + DAY_MS).toISOString().slice(0, 10) };
}

const cache = new Map();

async function readList(query) {
  return withMailbox(async ({ client, folders, isGmail }) => {
    const rows = [];
    let truncated = false;
    for (const [folderNo, folder] of folders.entries()) {
      await inFolder(client, folder, async () => {
        const uids = (await client.search(searchOf(query, isGmail), { uid: true })) || [];
        const newest = uids.sort((a, b) => b - a).slice(0, MAX_MAILS);
        if (uids.length > newest.length) truncated = true;
        if (!newest.length) return;
        for await (const mail of client.fetch(
          newest.join(','),
          { uid: true, envelope: true, internalDate: true, bodyStructure: true },
          { uid: true },
        )) {
          const kind = kindOf(mail.envelope?.subject);
          if (!kind) continue;
          const sentAt = mail.internalDate || mail.envelope.date;
          for (const file of filesOf(mail.bodyStructure))
            rows.push({
              id: `${folderNo}-${mail.uid}-${file.part}`,
              folderNo,
              uid: mail.uid,
              ...file,
              kind,
              subject: mail.envelope.subject,
              beNo: numberOf(mail.envelope.subject),
              receivedAt: sentAt ? new Date(sentAt).toISOString() : null,
            });
        }
      });
    }
    rows.sort((a, b) => String(b.receivedAt).localeCompare(String(a.receivedAt)));
    return { rows, truncated };
  });
}

/** The document files in the mailbox, newest first. The same question within a minute is answered from memory. */
export async function listMailDocuments(query) {
  const key = JSON.stringify(query);
  const now = Date.now();
  for (const [oldKey, entry] of cache) if (entry.until < now) cache.delete(oldKey);
  if (!cache.has(key)) {
    const answer = readList(query);
    cache.set(key, { until: now + CACHE_MS, answer });
    answer.catch(() => cache.delete(key));
  }
  return cache.get(key).answer;
}

// A file read from the mailbox (about 10 s each) is kept a while: view, WhatsApp and send of the same file then come
// from memory, and two asks for one file at once share one download. Mail files never change, so this stays right.
const FILE_CACHE_MS = 10 * 60 * 1000;
const FILE_CACHE_BYTES = 80 * 1024 * 1024;
const fileCache = new Map(); // key -> { until, answer, bytes }

function cachedFile(key, read) {
  const now = Date.now();
  for (const [oldKey, entry] of fileCache) if (entry.until < now) fileCache.delete(oldKey);
  const hit = fileCache.get(key);
  if (hit) return hit.answer;
  const entry = { until: now + FILE_CACHE_MS, bytes: 0, answer: read() };
  fileCache.set(key, entry);
  entry.answer.then(
    (file) => {
      entry.bytes = file.content.length;
      // over the cap: the oldest files go first (a Map keeps the order they came in)
      let total = [...fileCache.values()].reduce((sum, one) => sum + one.bytes, 0);
      for (const [oldKey, one] of fileCache) {
        if (total <= FILE_CACHE_BYTES || oldKey === key) break;
        total -= one.bytes;
        fileCache.delete(oldKey);
      }
    },
    () => fileCache.delete(key),
  );
  return entry.answer;
}

/** One file of one mail: { name, type, content }. The mail is checked again, so only the document mails open. */
export function mailDocumentOf({ folderNo, uid, part }) {
  return cachedFile(`${folderNo}-${uid}-${part}`, () => readMailDocument({ folderNo, uid, part }));
}

async function readMailDocument({ folderNo, uid, part }) {
  return withMailbox(async ({ client, folders }) => {
    const missing = () => new NotFoundError('File not found. Search again and retry.');
    if (!folders[folderNo]) throw missing();
    return inFolder(client, folders[folderNo], async () => {
      const mail = await client.fetchOne(
        String(uid),
        { uid: true, envelope: true, bodyStructure: true },
        { uid: true },
      );
      const file =
        mail && kindOf(mail.envelope?.subject) && filesOf(mail.bodyStructure).find((one) => one.part === part);
      if (!file) throw missing();
      const { content } = await client.download(String(uid), part, { uid: true, maxBytes: MAX_FILE_BYTES });
      if (!content) throw missing();
      const chunks = [];
      for await (const chunk of content) chunks.push(chunk);
      return {
        name: file.name,
        type: FILE_TYPES[path.extname(file.name).toLowerCase()],
        content: Buffer.concat(chunks),
      };
    });
  });
}
