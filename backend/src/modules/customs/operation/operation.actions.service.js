import fs from 'node:fs';
import { and, asc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { emailConfiguration, statusSegment } from '../../../db/schema/index.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../../core/http/index.js';
import { conversationFromCopy } from '../../conversation/conversation.service.js';
import { contactsForNumber } from '../mailDocuments/mailDocuments.share.js';
import { RECORD_TYPES } from './operation.constants.js';
import { fileStamp, removeStoredFiles, safeName, saveUpload } from './operation.files.js';

// Row actions of the BOE / SB lists on the old stored procedures. No e-mail or WhatsApp calls on purpose
// (the ULIP lookups are in operation.ulip.service.js).

const execObjects = (query) => db.execute(query, 'objects');
const DELETE_ROLES = ['ADMIN', 'DIRECTOR'];

// BE / SB no + date (dd-mm-yyyy) identify a shipment in every old table
export async function shipmentKeys(recordTypeKey, id) {
  const [row] = await db
    .select({
      id: emailConfiguration.emailConfigurationId,
      beNo: emailConfiguration.beOrSENo,
      beDate: emailConfiguration.beOrSEDate,
      jobId: emailConfiguration.jobId,
    })
    .from(emailConfiguration)
    .where(
      and(
        eq(emailConfiguration.emailConfigurationId, id),
        eq(emailConfiguration.recordType, RECORD_TYPES[recordTypeKey].recordType),
      ),
    );
  if (!row) throw new NotFoundError('Shipment not found');
  return row;
}

/**
 * The shipment's e-mail conversation: mails with its BE / SB no to / from its agent, copied from the company mailboxes
 * (CHA + Settings > E-mail) by the background sync; plus the last mail the old app saved for it (shippmentConversation), when there is one.
 */
export async function conversationOf(recordTypeKey, id) {
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  const [agent, [saved]] = await Promise.all([
    contactsForNumber(beNo, RECORD_TYPES[recordTypeKey].recordType),
    execObjects(sql`
      SELECT TOP 1 mailSubject AS subject, mailBody AS body, mailFrom AS [from], created
      FROM shippmentConversation
      WHERE BE_Or_SE_No = CAST(${beNo} AS varchar(100)) AND BE_Or_SE_Date = CAST(${beDate} AS varchar(100))
      ORDER BY id DESC`),
  ]);
  const conversation = await conversationFromCopy({ beNo: String(beNo), agentEmail: agent.email || null });
  return { beNo, agent: { name: agent.agentName, email: agent.email }, ...conversation, saved: saved || null };
}

const igmDateText = (iso) => (iso ? iso.split('-').reverse().join('/') : null);

export async function updateDetails(recordTypeKey, id, details) {
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  await execObjects(sql`EXEC email_update_form
    @jobId = ${details.jobId}, @portCode = ${details.portCode}, @BE_Or_SE_No = ${beNo}, @BE_Or_SE_Date = ${beDate},
    @mawb = ${details.mawbNo}, @hawb = ${details.hawbNo}, @clientId = ${details.clientId},
    @clientName = ${details.clientName}, @Docket_no = ${details.docketNo}, @shipmentStatus = ${details.shipmentStatus},
    @Email_Configuration_Id = ${id}, @fileById = ${details.fileById}, @fileByName = ${details.fileByName},
    @igmNo = ${details.igmNo}, @igmDate = ${igmDateText(details.igmDate)}, @containerNo = ${details.containerNo}`);
}

// the DSR (daily status) row of a shipment: dsrForm.boeNo + the day it was filed
async function dsrIdOf(beNo, beDate) {
  const [row] = await execObjects(sql`
    SELECT TOP 1 id FROM dsrForm
    WHERE boeNo = CAST(${beNo} AS varchar(100)) AND TRY_CAST(boeFilled AS date) = TRY_CONVERT(date, ${beDate}, 105)
    ORDER BY id DESC`);
  if (!row) throw new NotFoundError('There is no DSR (daily status) entry for this shipment yet');
  return row.id;
}

export async function statusOf(recordTypeKey, id) {
  const shipment = await shipmentKeys(recordTypeKey, id);
  const dsrId = await dsrIdOf(shipment.beNo, shipment.beDate);
  const [current = {}] = await execObjects(sql`EXEC get_status_and_email_by_id @id = ${dsrId}`);
  const counter = Number(current.statusCounter) || 0;
  const steps = await db
    .select({ step: statusSegment.statusStep, description: statusSegment.statusDesc })
    .from(statusSegment)
    .where(
      and(
        eq(statusSegment.recordType, RECORD_TYPES[recordTypeKey].recordType),
        gte(statusSegment.statusStep, counter),
        eq(statusSegment.status, true),
      ),
    )
    .orderBy(asc(statusSegment.statusStep));
  return {
    jobId: shipment.jobId,
    statusCounter: counter,
    isPriorityPlan: Boolean(current.isPriorityPlan),
    history: String(current.currStatus || '')
      .split(',')
      .map((line) => line.trim())
      .filter(Boolean),
    steps,
  };
}

export async function updateStatus(recordTypeKey, id, { statusCounter, description, isPriorityPlan }, userName) {
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  const dsrId = await dsrIdOf(beNo, beDate);
  // the history is one comma separated text, so a comma would split the line
  const line = `${description.replace(/,/g, ' ')} (Up. By ${userName})`;
  // @RowsAffected is a required OUTPUT parameter (no default): without it the procedure call fails
  await execObjects(sql`DECLARE @rows int; EXEC UpdateDSRStatus
    @id = ${dsrId}, @Description = ${line}, @statusCounter = ${statusCounter}, @isPriorityPlan = ${isPriorityPlan},
    @RowsAffected = @rows OUTPUT`);
}

export async function uploadDocuments(recordTypeKey, id, files) {
  if (!files?.length) throw new BadRequestError('Choose at least one file');
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  const saved = [];
  for (const file of files) {
    const { name, storedPath } = await saveUpload('ShippingDocs', file);
    await execObjects(sql`EXEC Save_ShippingDoc @Email_Configuration_Id = ${id}, @BE_or_SE_No = ${beNo},
      @BE_or_SE_Date = ${beDate}, @Docs_Name = ${name}, @Docs_Url = ${storedPath}`);
    saved.push(name);
  }
  return { saved };
}

export async function uploadDocket(recordTypeKey, id, files) {
  if (!files?.length) throw new BadRequestError('Choose the docket file');
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  for (const file of files) {
    const extension = (safeName(file.originalname).match(/\.[\w]{1,8}$/) || [''])[0];
    const { storedPath } = await saveUpload('ShippingDocs', file, `${fileStamp()} Docket File${extension}`);
    await execObjects(sql`EXEC Save_DocketDoc @Email_Configuration_Id = ${id}, @BE_or_SE_No = ${beNo},
      @BE_or_SE_Date = ${beDate}, @Docs_Name = ${'Docket File'}, @Docs_Url = ${storedPath}`);
  }
  return { saved: files.length };
}

/** Admin / Director only; the SP also removes the expenses and DSR rows. */
export async function deleteShipment(recordTypeKey, id, roles = []) {
  if (!roles.some((role) => DELETE_ROLES.includes(role))) {
    throw new ForbiddenError('Only an Admin or Director can delete a shipment');
  }
  await shipmentKeys(recordTypeKey, id);
  const [paths = {}] = await execObjects(sql`EXEC deleteShipment @EmailId = ${id}`);
  await removeStoredFiles(Object.values(paths).filter(Boolean));
}

const airlines = JSON.parse(fs.readFileSync(new URL('./data/airlines.json', import.meta.url), 'utf8'));

export const airlineOf = (mawb) =>
  airlines.find((airline) => airline.AirlineCode === String(mawb || '').slice(0, 3))?.AirlineName || null;
