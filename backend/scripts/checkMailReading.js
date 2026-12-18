import fs from 'node:fs/promises';
import { sql } from 'drizzle-orm';
import { checkDatabase, closeDatabase, databaseLabel, db } from '../src/config/database.js';
import { physicalPathOf } from '../src/modules/customs/operation/operation.files.js';
import { parseCopy } from '../src/modules/customs/mailImport/parseCopies.js';
import { pdfLinesLikeOldApp } from '../src/modules/customs/mailImport/pdfText.js';

// npm run mail:check [how many]: reads the newest BE / SB PDFs the old app saved and compares what the new reader
// finds with what the old app stored. Only reads: no mailbox, no change in the database or the files.

const COLUMNS = {
  portCode: 'Port_Code',
  beNo: 'BE_Or_SE_No',
  beDate: 'BE_Or_SE_Date',
  recordType: 'Record_Type',
  beType: 'BE_Or_SE_Type',
  iec: 'IEC',
  br: 'Br',
  gstin: 'GSTIN',
  cbCode: 'CB_Code',
  partyName: 'ImporterExporter_Name',
  partyAddress: 'ImporterExporter_Address',
  packages: 'PKG',
  weight: 'WT',
  mawbNo: 'MAWB_NO',
  hawbNo: 'HAWB_No',
  invoiceNo: 'Invoice_No',
  invoiceValue: 'INV_Value',
  fobValue: 'FOB_Value',
  assessableValue: 'TOT_ASS_Val',
  totalDuty: 'Total_Duty',
  origin: 'Country_Of_Origin',
  portOfLoading: 'Port_Of_Loading',
  destination: 'Port_Of_Final_Destination',
  description: 'Description',
  igmNo: 'IGM_No',
  igmDate: 'IGM_Date',
  scheme: 'Scheme_Desc',
  reward: 'Reward_Benefit',
  leoDate: 'Leo_date',
  nosOfInvoice: 'nosOfInvoice',
  nosOfItem: 'nosOfItem',
};
// written again by the gatepass and customs-copy mails, so they may rightly differ from the PDF
const CHANGED_LATER = new Set(['partyName', 'mawbNo', 'hawbNo', 'igmNo', 'igmDate']);

const clean = (value) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const howMany = Math.min(Math.max(Number(process.argv[2]) || 100, 1), 2000);

await checkDatabase();
console.log(`Database ${databaseLabel()}: newest ${howMany} jobs with a PDF\n`);
const jobs = await db.execute(
  sql`SELECT TOP (${howMany}) * FROM Email_Configuration
    WHERE NULLIF(emailFirstCopy_Pdf, '') IS NOT NULL ORDER BY Email_Configuration_Id DESC`,
  'objects',
);

const different = new Map();
let read = 0;
let missing = 0;
let unreadable = 0;
for (const job of jobs) {
  const isFinal = Boolean(clean(job.Email_Configuration_Pdf_Url));
  const file = physicalPathOf(isFinal ? job.Email_Configuration_Pdf_Url : job.emailFirstCopy_Pdf);
  let content;
  try {
    content = await fs.readFile(file);
  } catch {
    missing += 1;
    continue;
  }
  try {
    const details = parseCopy(await pdfLinesLikeOldApp(content), isFinal);
    if (!details) throw new Error('not a BE / SB copy');
    read += 1;
    for (const [key, column] of Object.entries(COLUMNS)) {
      if (CHANGED_LATER.has(key) && (job.gatepass_url || job.customCopyPath)) continue;
      const [now, before] = [clean(details[key]), clean(job[column])];
      // the column holds at most 100 characters
      if (now === before || now.slice(0, 100).trim() === before) continue;
      if (!different.has(key)) different.set(key, []);
      different.get(key).push(`${job.BE_Or_SE_No} ${job.BE_Or_SE_Date}: old "${before}" | new "${now}"`);
    }
  } catch (error) {
    unreadable += 1;
    console.log(`Not readable: ${job.BE_Or_SE_No} ${job.BE_Or_SE_Date}: ${error.message}`);
  }
}

console.log(`${read} PDFs read, ${missing} files not found (check DOCS_ROOT), ${unreadable} not readable.`);
if (read && !different.size) console.log('Every detail is the same as in the old app.');
for (const [key, lines] of different) {
  console.log(`\n${key}: ${lines.length} of ${read} different`);
  for (const line of lines.slice(0, 3)) console.log(`  ${line}`);
}
await closeDatabase();
