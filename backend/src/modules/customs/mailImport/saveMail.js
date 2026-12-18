import fs from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { db, pool } from '../../../config/database.js';
import { env } from '../../../config/env.js';
import { fileStamp, safeName } from '../operation/operation.files.js';
import { istText, toDmy } from './mailDates.js';

// One document of a mail -> file on disk + Email_Configuration, through the same procedures the old app used (they
// add the job or update it by BE / SB no + date; a trigger adds the DSR row). Unlike the old app, a detail that is
// empty in the file never wipes one that is already on the job.

const execObjects = (query) => db.execute(query, 'objects');
const filled = (value) => value != null && String(value).trim() !== '';
const nameOfLink = (link) =>
  String(link ?? '')
    .split('/')
    .at(-1);

// CAST: the driver sends text as NVARCHAR, which would read the whole table instead of the index
async function currentJob(beNo, beDate) {
  const [row] = await execObjects(sql`
    SELECT TOP 1 * FROM Email_Configuration
    WHERE BE_Or_SE_No = CAST(${beNo} AS VARCHAR(100)) AND BE_Or_SE_Date = CAST(${beDate} AS VARCHAR(100))
    ORDER BY Email_Configuration_Id DESC`);
  return row ?? {};
}

// ICEGATE ends its file names with ddmmyyyyhhmm -> 'yyyymmddhhmm'
function stampOfName(name) {
  const match = /(\d{2})(\d{2})(20\d{2})(\d{4})\.pdf$/i.exec(name);
  return match ? match[3] + match[2] + match[1] + match[4] : null;
}

/** The job already has this file, or a newer one of the same kind (a copy restored from a later backup). */
function hasSameOrNewer(link, name) {
  if (!filled(link)) return false;
  const saved = nameOfLink(link);
  if (saved.toLowerCase() === name.toLowerCase()) return true;
  const [savedStamp, stamp] = [stampOfName(saved), stampOfName(name)];
  return Boolean(savedStamp && stamp && savedStamp > stamp);
}

/** Writes the file and returns { link, undo }. A different file with the same name is never overwritten. */
async function storeFile(folder, name, content) {
  const directory = path.join(path.resolve(env.docs.root), folder);
  await fs.promises.mkdir(directory, { recursive: true });
  let fileName = name;
  let created = true;
  try {
    await fs.promises.writeFile(path.join(directory, fileName), content, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (content.equals(await fs.promises.readFile(path.join(directory, fileName)))) created = false;
    else {
      fileName = `${fileStamp()}_${name}`;
      await fs.promises.writeFile(path.join(directory, fileName), content, { flag: 'wx' });
    }
  }
  return {
    link: `${env.docs.viewPrefix}${folder}/${fileName}`,
    // only a file made here: the same file can belong to an older entry
    undo: () => (created ? fs.promises.rm(path.join(directory, fileName), { force: true }) : undefined),
  };
}

async function withStoredFile(folder, name, content, save) {
  const { link, undo } = await storeFile(folder, name, content);
  try {
    await save(link);
  } catch (error) {
    await undo();
    throw error;
  }
}

const SAVED = { status: 'done' };
const ALREADY = { status: 'skipped', reason: 'Already on the list' };

async function saveCopy(details, file, isFinal) {
  const name = safeName(file.name);
  const job = await currentJob(details.beNo, details.beDate);
  if (hasSameOrNewer(isFinal ? job.Email_Configuration_Pdf_Url : job.emailFirstCopy_Pdf, name)) return ALREADY;

  const keep = (value, column) => (filled(value) ? value : (job[column] ?? ''));
  const leoDate = toDmy(details.leoDate) || !toDmy(job.Leo_date) ? keep(details.leoDate, 'Leo_date') : job.Leo_date;
  // the procedure adds these to what is there: not twice
  const isKnown = String(job.additionalInfo ?? '').includes(details.additionalInfo?.trim());
  const certificates = details.additionalInfo && !isKnown ? details.additionalInfo : null;
  const now = istText();
  const common = sql`
    @Port_Code = ${keep(details.portCode, 'Port_Code')}, @BE_Or_SE_No = ${details.beNo},
    @BE_Or_SE_Date = ${details.beDate}, @BE_Or_SE_Type = ${keep(details.beType, 'BE_Or_SE_Type')},
    @IEC = ${keep(details.iec, 'IEC')}, @Br = ${keep(details.br, 'Br')}, @GSTIN = ${keep(details.gstin, 'GSTIN')},
    @CB_Code = ${keep(details.cbCode, 'CB_Code')},
    @ImporterExporter_Name = ${keep(details.partyName, 'ImporterExporter_Name')},
    @ImporterExporter_Address = ${keep(details.partyAddress, 'ImporterExporter_Address')},
    @MAWB_NO = ${keep(details.mawbNo, 'MAWB_NO')}, @Invoice_No = ${keep(details.invoiceNo, 'Invoice_No')},
    @TOT_ASS_Val = ${keep(details.assessableValue, 'TOT_ASS_Val')},
    @Total_Duty = ${keep(details.totalDuty, 'Total_Duty')},
    @Country_Of_Origin = ${keep(details.origin, 'Country_Of_Origin')},
    @Port_Of_Loading = ${keep(details.portOfLoading, 'Port_Of_Loading')}, @ICEGET_Id = ${job.ICEGET_Id ?? ''},
    @Created = ${now}, @Updated = ${now}, @PKG = ${keep(details.packages, 'PKG')}, @WT = ${keep(details.weight, 'WT')},
    @Port_Of_Final_Destination = ${keep(details.destination, 'Port_Of_Final_Destination')},
    @Description = ${keep(details.description, 'Description')},
    @INV_Value = ${keep(details.invoiceValue, 'INV_Value')}, @FOB_Value = ${keep(details.fobValue, 'FOB_Value')},
    @HAWB_No = ${keep(details.hawbNo, 'HAWB_No')}, @Record_Type = ${details.recordType},
    @IGM_No = ${keep(details.igmNo, 'IGM_No')}, @IGM_Date = ${keep(details.igmDate, 'IGM_Date')},
    @Scheme_Desc = ${keep(details.scheme, 'Scheme_Desc')},
    @Reward_Benefit = ${keep(details.reward, 'Reward_Benefit')}, @Leo_date = ${leoDate},
    @nosOfInvoice = ${details.nosOfInvoice || job.nosOfInvoice || 0},
    @nosOfItem = ${details.nosOfItem || job.nosOfItem || 0},
    @nosOfContainer = ${keep(details.nosOfContainer, 'nosOfContainer')}, @containerNo = ${details.containerNo ?? null}`;

  const folder = isFinal ? 'Shipping_BillPDFs' : 'FirstCopy_Shipping_BillPDFs';
  await withStoredFile(folder, name, file.content, (link) =>
    isFinal
      ? execObjects(sql`EXEC usp_Email_Configuration_Insert ${common}, @Email_Configuration_Pdf_Url = ${link},
          @shipmentMode = ${details.shipmentMode ?? job.shipmentMode ?? null},
          @isReimport = ${details.isReimport ?? job.isReimport ?? null},
          @isExam = ${details.isExam ?? job.isExam ?? null}, @isHSS = ${details.isHSS ?? job.isHSS ?? null},
          @additionalInfo = ${null}`)
      : execObjects(sql`EXEC insert_First_Copy_Shipment_Pdf ${common}, @EmailFirstCopy_Pdf = ${link},
          @fineValue = ${keep(details.fineValue, 'fineValue')},
          @additionalInfo = ${certificates}`),
  );
  // for a job that is new, the first-copy procedure leaves the certificates out
  if (!isFinal && certificates && !job.Email_Configuration_Id)
    await execObjects(sql`
      UPDATE Email_Configuration SET additionalInfo = ${certificates}
      WHERE BE_Or_SE_No = CAST(${details.beNo} AS VARCHAR(100))
        AND BE_Or_SE_Date = CAST(${details.beDate} AS VARCHAR(100)) AND NULLIF(additionalInfo, '') IS NULL`);
  return SAVED;
}

export const saveFirstCopy = (details, file) => saveCopy(details, file, false);
export const saveFinalCopy = (details, file) => saveCopy(details, file, true);

export async function saveAcknowledgement(details, file) {
  // the old name: no spaces or underscores, .ack -> .txt
  const name = safeName(file.name.replace(/[_\s]/g, '').replace(/\.ack$/i, '.txt'));
  const job = await currentJob(details.beNo, details.beDate);
  if (hasSameOrNewer(job.ack_url, name)) return ALREADY;
  await withStoredFile('Acknowledgement_Files', name, file.content, (link) =>
    execObjects(sql`EXEC usp_JobId_Insert @BE_Or_SE_No = ${details.beNo}, @BE_Or_SE_Date = ${details.beDate},
      @Job_Id = ${details.jobId ?? job.Job_Id ?? null}, @Record_Type = ${details.recordType}, @ack_url = ${link},
      @Created = ${istText()}`),
  );
  return SAVED;
}

export async function saveGatepass(details, file) {
  const name = safeName(file.name);
  const job = await currentJob(details.beNo, details.beDate);
  if (hasSameOrNewer(job.gatepass_url, name)) return ALREADY;
  await withStoredFile('Gatepass_Docs', name, file.content, (link) =>
    execObjects(sql`EXEC updateGatepass_Date
      @ImporterExporter_Name = ${details.partyName ?? job.ImporterExporter_Name ?? ''},
      @BE_Or_SE_No = ${details.beNo}, @BE_Or_SE_Date = ${details.beDate}, @Gatepass_Date = ${details.gatepassDate},
      @gatepass_url = ${link}, @gatepassNo = ${details.gatepassNo ?? job.gatepassNo ?? ''},
      @MAWB_NO = ${details.mawbNo ?? job.MAWB_NO ?? ''}, @HAWB_No = ${details.hawbNo ?? job.HAWB_No ?? ''},
      @Record_Type = ${details.recordType}`),
  );
  return SAVED;
}

// the old app named customs copies "<.NET ticks of the import, Indian time>_<name>.txt"
const TICKS_1970 = 621355968000000000n;
const IST_MS = 330 * 60 * 1000;
const ticksNow = () => BigInt(Date.now() + IST_MS) * 10000n + TICKS_1970;
function importedAt(link) {
  const match = /^(\d{18})_/.exec(nameOfLink(link));
  return match ? Number((BigInt(match[1]) - TICKS_1970) / 10000n) - IST_MS : null;
}

const itemKey = (item) =>
  ['invoiceNo', 'invoiceDate', 'itemNo', 'quantity', 'unitPrice', 'cth'].map((key) => item[key]).join('|');

/** The BE's items (cthMaster); items that are already there are not added again. */
async function saveItems(details) {
  if (!details.items.length) return;
  const rows = await execObjects(sql`
    SELECT invoice_no AS invoiceNo, invoice_date AS invoiceDate, item_no AS itemNo, item_qty AS quantity,
      item_unit_price AS unitPrice, cth_item AS cth
    FROM cthMaster WHERE be_or_se_no = CAST(${details.beNo} AS VARCHAR(100))
      AND be_or_se_date = CAST(${details.beDate} AS VARCHAR(100))`);
  const known = new Set(rows.map(itemKey));
  const cut = (text) => String(text ?? '').slice(0, 100);
  for (const item of details.items) {
    if (known.has(itemKey(item))) continue;
    known.add(itemKey(item));
    await execObjects(sql`
      INSERT INTO cthMaster (importer_Exporter_Name, supplier_name, be_or_se_no, be_or_se_date, invoice_no,
        invoice_date, item_no, item_qty, item_unit_price, item_description, cth_item, bcd_rate, gst_rate, createdBy,
        created, status)
      VALUES (${cut(details.partyName)}, ${cut(item.supplierName)}, ${details.beNo}, ${details.beDate},
        ${cut(item.invoiceNo)}, ${cut(item.invoiceDate)}, ${cut(item.itemNo)}, ${cut(item.quantity)},
        ${cut(item.unitPrice)}, ${item.description}, ${cut(item.cth)}, ${cut(item.bcdRate)}, ${cut(item.gstRate)},
        'System', ${istText()}, 1)`);
  }
}

export async function saveCustomCopy(details, file, receivedAt) {
  const job = await currentJob(details.beNo, details.beDate);
  if ((importedAt(job.customCopyPath) ?? 0) >= receivedAt.getTime()) return ALREADY;
  const name = `${ticksNow()}_${safeName(path.basename(file.name, path.extname(file.name)))}.txt`;
  await withStoredFile('Custom_Copy_Pdf', name, file.content, async (link) => {
    // the items first: if they fail, the job has no link yet and the next try does the whole mail again
    await saveItems(details);
    await execObjects(sql`EXEC updateCustomCopy @BE_Or_SE_No = ${details.beNo}, @BE_Or_SE_Date = ${details.beDate},
      @MAWB_NO = ${details.mawbNo}, @HAWB_No = ${details.hawbNo}, @dutyValue = ${details.dutyValue},
      @ImporterExporter_Name = ${details.partyName}, @customCopyPath = ${link},
      @Record_Type = ${details.recordType}`);
  });
  return details.unread ? { ...SAVED, reason: `${details.unread} invoice(s) with an unreadable item line` } : SAVED;
}

const QUERY_TEXT = 'Query raised by officer';

/** Adds the query to the DSR status; the DSR row may come later than this mail, then it is tried again. */
export async function saveQuery(details) {
  const [{ changed }] = await execObjects(sql`
    DECLARE @changed INT = 0;
    EXEC email_update_query @BE_Or_SE_No = ${details.beNo}, @BE_Or_SE_Date = ${details.isoDate},
      @Record_Type = 'Import', @Description = ${QUERY_TEXT}, @RowsAffected = @changed OUTPUT;
    SELECT @changed AS changed`);
  if (changed > 0) return SAVED;
  const [row] = await execObjects(sql`
    SELECT TOP 1 id FROM dsrForm WHERE boeNo = CAST(${details.beNo} AS VARCHAR(100)) AND boeFilled = ${details.isoDate}`);
  return row ? ALREADY : { status: 'failed', reason: 'This BE is not on the DSR list yet' };
}

/** The list of handled mails (df_mail_import). */
export const mailLog = {
  async isReady() {
    const [row] = await execObjects(sql`SELECT OBJECT_ID('dbo.df_mail_import', 'U') AS id`);
    return Boolean(row.id);
  },
  /** Newest mail handled so far; before the first import, when the old app last saved a first copy here. */
  async newestMail() {
    const [row] = await execObjects(sql`
      SELECT CONVERT(VARCHAR(19), (SELECT MAX(received_at) FROM dbo.df_mail_import), 120) AS handled,
        CONVERT(VARCHAR(19), (SELECT TOP 1 Created FROM Email_Configuration WHERE emailFirstCopy_Pdf <> ''
          ORDER BY Email_Configuration_Id DESC), 120) AS imported`);
    const dateOf = (text) => (text ? new Date(`${text.replace(' ', 'T')}+05:30`) : null);
    return { handled: dateOf(row.handled), imported: dateOf(row.imported) };
  },
  /** Claims the mail: true when this run may import it (new, or failed / left half-way at least 9 minutes ago). */
  async claim({ key, kind, subject, receivedAt }, maxTries) {
    const now = istText();
    const request = pool.request();
    request
      .input('key', key.slice(0, 250))
      .input('kind', kind)
      .input('subject', String(subject ?? '').slice(0, 300));
    request.input('received', istText(receivedAt)).input('now', now).input('maxTries', maxTries);
    const { recordsets } = await request.query(`
      UPDATE dbo.df_mail_import SET status = 'working', tries = tries + 1, updated_at = @now
      OUTPUT inserted.id
      WHERE message_key = CAST(@key AS VARCHAR(250)) AND tries < @maxTries
        AND status IN ('failed', 'working')
        AND updated_at < DATEADD(MINUTE, -9, CONVERT(DATETIME2(0), @now));
      IF @@ROWCOUNT = 0
        INSERT INTO dbo.df_mail_import (message_key, kind, subject, received_at, status, created_at, updated_at)
        OUTPUT inserted.id
        SELECT @key, @kind, @subject, @received, 'working', @now, @now
        WHERE NOT EXISTS (SELECT 1 FROM dbo.df_mail_import WITH (UPDLOCK, HOLDLOCK) WHERE message_key = CAST(@key AS VARCHAR(250)));`);
    return recordsets.some((rows) => rows.length > 0);
  },
  async mayRetry(key, maxTries) {
    const [row] = await execObjects(
      sql`SELECT status, tries FROM dbo.df_mail_import WHERE message_key = CAST(${key.slice(0, 250)} AS VARCHAR(250))`,
    );
    return row?.status === 'working' || (row?.status === 'failed' && row.tries < maxTries);
  },
  async finish(key, { status, reason = null, beNo = null, beDate = null }) {
    await execObjects(sql`
      UPDATE dbo.df_mail_import SET status = ${status}, reason = ${reason && reason.slice(0, 500)}, be_no = ${beNo},
        be_date = ${beDate}, updated_at = ${istText()}
      WHERE message_key = CAST(${key.slice(0, 250)} AS VARCHAR(250))`);
  },
};
