import nodemailer from 'nodemailer';
import { sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { env } from '../../../config/env.js';
import { ApiError, BadRequestError } from '../../../core/http/index.js';
import { mailDocumentOf } from './mailDocuments.service.js';

// Sends mailbox documents on to the agent / party from the no-reply mailbox (the old app's defaultEmail).
// Nothing is saved in the database: the tables stay as they are.

// Gmail refuses a mail over 25 MB; the base64 in the mail is about a third larger than the files
const MAX_ATTACH_BYTES = 18 * 1024 * 1024;

const isOutgoingConfigured = () => Boolean(env.outgoingMail.user && env.outgoingMail.password);

let transport = null;
const transportOf = () => {
  if (!transport) {
    const { host, port, user, password } = env.outgoingMail;
    transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user, pass: password },
      pool: true,
      maxConnections: 2,
      connectionTimeout: 15000,
      greetingTimeout: 10000,
      socketTimeout: 60000,
    });
  }
  return transport;
};

const firstMail = (text) =>
  String(text || '')
    .split(/[,;\s]+/)
    .find((part) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(part)) || '';
const mobileOf = (text) =>
  String(text || '')
    .replace(/\D/g, '')
    .slice(-10);

/** The agent of the newest job with this BE / SB no: { agentName, email, mobile, jobId }, blanks when unknown. */
export async function contactsForNumber(beNo, recordType) {
  const rows = await db.execute(
    sql`SELECT TOP 1 e.Job_Id AS jobId, c.client_name AS agentName, c.client_email AS email, c.client_mob AS mobile
        FROM Email_Configuration e
        LEFT JOIN clients c ON c.client_id = e.clientId
        WHERE e.BE_Or_SE_No = ${beNo}
          ${recordType ? sql`AND e.Record_Type = ${recordType}` : sql``}
        ORDER BY e.Email_Configuration_Id DESC`,
    'objects',
  );
  const row = rows[0] || {};
  return {
    jobId: row.jobId || null,
    agentName: row.agentName || '',
    email: firstMail(row.email),
    mobile: mobileOf(row.mobile),
  };
}

const escapeHtml = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

/** The message as a plain, readable mail: the user's text, the file list and a "do not reply" line. */
function htmlOf(message, names, sender) {
  const paragraphs = escapeHtml(message)
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 12px">${block.replace(/\n/g, '<br>')}</p>`);
  const files = names.map((name) => `<li style="margin:2px 0">${escapeHtml(name)}</li>`).join('');
  const replyLine = sender.email
    ? `Replies to this mail reach ${escapeHtml(sender.name || sender.email)} (${escapeHtml(sender.email)}).`
    : 'This mailbox is not read. Please do not reply to this mail.';
  return `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.5;color:#1f2937;max-width:640px">
${paragraphs.join('\n')}
<div style="margin:16px 0;padding:10px 14px;border:1px solid #e5e7eb;border-radius:8px;background:#f9fafb">
<div style="font-size:12px;font-weight:600;color:#6b7280;margin-bottom:4px">Attached (${names.length})</div>
<ul style="margin:0;padding-left:18px">${files}</ul>
</div>
<p style="margin:16px 0 0;font-size:12px;color:#6b7280">${replyLine}</p>
</div>`;
}

const SENDER_SQL = (id) => sql`SELECT TOP 1 user_name AS name, email FROM users WHERE user_id = ${id}`;

/** Mails the picked mailbox documents. files: [{ folderNo, uid, part }]; returns { accepted, files }. */
export async function sendMailDocuments({ files, to, cc, bcc, subject, message }, user) {
  if (!isOutgoingConfigured()) throw new ApiError(503, 'Mail sending is not set up yet. Please contact the admin.');

  const attachments = [];
  let total = 0;
  for (const file of files) {
    const { name, type, content } = await mailDocumentOf(file);
    total += content.length;
    if (total > MAX_ATTACH_BYTES) throw new BadRequestError('The files are too big for one mail. Pick fewer files.');
    attachments.push({ filename: name, content, contentType: type });
  }

  const [sender = {}] = await db.execute(SENDER_SQL(user.id), 'objects');
  const replyTo = firstMail(sender.email);
  const names = attachments.map((one) => one.filename);
  const info = await transportOf()
    .sendMail({
      from: { name: env.outgoingMail.fromName, address: env.outgoingMail.user },
      replyTo: replyTo ? { name: sender.name || replyTo, address: replyTo } : undefined,
      to,
      cc,
      bcc,
      subject,
      text: `${message}\n\nAttached: ${names.join(', ')}`,
      html: htmlOf(message, names, { name: sender.name, email: replyTo }),
      attachments,
    })
    .catch((error) => {
      // the error can carry the login exchange: only its code is logged
      console.error(`[Mail send] failed: ${error.code || 'unknown'} ${error.responseCode || ''}`);
      throw new ApiError(502, 'Mail not sent. Please try again in a minute.');
    });
  console.log(`[Mail send] user ${user.id} sent ${names.length} file(s) to ${info.accepted.length} address(es)`);
  return { accepted: info.accepted.length, files: names.length };
}
