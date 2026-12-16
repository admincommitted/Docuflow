import { sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { NotFoundError } from '../../../core/http/index.js';
import { RECORD_TYPES } from './operation.constants.js';
import { airlineOf } from './operation.actions.service.js';
import { airportLabelsPdf } from './barcodeLabel.js';

// Ticked rows of the Import / Export list: labels of many jobs in one PDF (the docs zip and challans are in
// operation.service.js / operation.manual.service.js, shared with the one-row versions).

const execObjects = (query) => db.execute(query, 'objects');
const blank = (value) => (value == null ? '' : String(value).trim());

/**
 * The airport labels of several jobs, one PDF, with what each job row holds (the one-row popup lets the user type the
 * missing parts). A job whose MAWB does not start with the 3 digit airline code is skipped.
 * @returns {{ pdf: Buffer, printed: number, skipped: string[] }}
 */
export async function labelsOf(recordTypeKey, ids) {
  const rows = await execObjects(sql`
    SELECT e.Email_Configuration_Id AS id, e.BE_Or_SE_No AS beNo, e.MAWB_NO AS mawbNo, e.HAWB_No AS hawbNo,
      e.PKG AS packages, e.WT AS weight, e.Country_Of_Origin AS origin, e.Port_Of_Loading AS portOfLoading,
      e.Port_Of_Final_Destination AS destination, e.Port_Code AS portCode
    FROM Email_Configuration e
    WHERE e.Email_Configuration_Id IN (${sql.raw(ids.map(Number).join(', '))})
      AND e.Record_Type = CAST(${RECORD_TYPES[recordTypeKey].recordType} AS varchar(100))`);
  const ordered = ids.map((id) => rows.find((row) => row.id === id)).filter(Boolean);
  if (!ordered.length) throw new NotFoundError('Shipment not found');

  const specs = [];
  const skipped = [];
  for (const row of ordered) {
    const mawbNo = blank(row.mawbNo).replace(/[^\w]/g, '');
    if (!/^\d{3}\w{1,20}$/.test(mawbNo)) {
      skipped.push(blank(row.beNo) || String(row.id));
      continue;
    }
    specs.push({
      count: Number.parseInt(blank(row.packages), 10) || 1,
      airline: airlineOf(mawbNo) || `Airline ${mawbNo.slice(0, 3)}`,
      mawbNo,
      hawbNo: blank(row.hawbNo),
      origin: blank(row.origin) || blank(row.portOfLoading),
      destination: blank(row.destination) || blank(row.portCode),
      packages: blank(row.packages),
      weight: blank(row.weight),
    });
  }
  if (!specs.length) throw new NotFoundError('None of the ticked jobs has a MAWB that starts with the airline code.');
  return { pdf: await airportLabelsPdf(specs), printed: specs.length, skipped };
}
