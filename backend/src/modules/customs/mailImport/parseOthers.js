import { BE_HEADING, MailFileError, beNoAndDate, recordTypeOf } from './parseCopies.js';
import { digitsToDmy, toDmy } from './mailDates.js';

// Acknowledgement, gatepass, customs copy (.prn) and "query raised" mail -> the values to store. Same places in the
// files as the old app (ExecuteTaskServiceCallJob), without its leftovers of the mail before.

const squash = (text) =>
  String(text ?? '')
    .replace(/\s+/g, '')
    .toLowerCase();
const single = (text) =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const wordsOf = (text) => single(text).split(' ').filter(Boolean);
const between = (text, start, end) => {
  const from = text.indexOf(start);
  if (from < 0) return null;
  const to = text.indexOf(end, from + start.length);
  return to < 0 ? null : single(text.slice(from + start.length, to));
};

export const linesOfText = (buffer) =>
  buffer
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\n|\r/);

/** .ack file: fields split by the character 0x1D. null = an amendment, which the list does not take. */
export function parseAcknowledgement(lines) {
  const fields = (line) => String(line ?? '').replaceAll('\u001d', ' ');
  let main = fields(lines[1]);
  if (main.trim().startsWith('A')) return null;
  if (main.includes('F ')) main = main.slice(2);
  const parts = main.split(' ');
  const inMain = Boolean(parts[4]);
  const beNo = (inMain ? parts[3] : fields(lines[3]).split(' ')[1])?.trim();
  const beDate = digitsToDmy(inMain ? parts[4] : parts[2]);
  if (!beNo || !beDate) throw new MailFileError('BE / SB no or date is not readable in the acknowledgement');
  const head = lines[0] ?? '';
  const isExport = inMain ? !head.includes('CHCAI02') : head.includes('CHCAE02');
  return { recordType: isExport ? 'Export' : 'Import', jobId: parts[1]?.trim() || null, beNo, beDate };
}

/** Gatepass PDF lines; null when the PDF is some other document. Details that are not found are null. */
export function parseGatepass(lines) {
  const recordType = recordTypeOf(lines);
  if (!recordType) return null;
  const isImport = lines[0].trim() === BE_HEADING;
  const { beNo, beDate } = beNoAndDate(lines);

  const nameLine = isImport
    ? lines.find(
        (line, i) =>
          i > 0 && line.startsWith('Importer') && lines[i - 1].startsWith('Name') && lines[i + 1]?.startsWith('CHA'),
      )
    : lines.find((line) => line.startsWith('3.Exporter'));
  const partyName = nameLine?.replace(isImport ? 'Importer' : '3.Exporter', '').trim() || null;

  const labels = isImport ? ['BL / MAWB NO', 'HBL / HAWB NO', 'PKG'] : ['7.BL / MAWB NO', '8.HBL / HAWB', 'Pkg'];
  const awbLine = lines.map(single).find((line) => labels.every((label) => line.includes(label)));

  const at = lines.findIndex((line) => line.includes('Custodian Copy -'));
  const passWords = at < 0 ? [] : (lines[at + 1] ?? '').split(' ');
  const passDate = toDmy(passWords.at(-1));
  return {
    recordType,
    beNo,
    beDate,
    partyName,
    mawbNo: (awbLine && between(awbLine, labels[0], labels[1])) || null,
    hawbNo: (awbLine && between(awbLine, labels[1], labels[2])) || null,
    gatepassNo: passDate ? passWords.at(-2)?.trim() || null : null,
    gatepassDate: passDate ?? beDate, // not printed in the file: the BE / SB date, as the old app did
  };
}

const ITEM_HEADING = 'slnoritcdescriptionrsploadprov';

/** One invoice's first item (the old app also took one item per invoice). */
function itemAfter(lines, start) {
  const heading = lines.findIndex((line, i) => i >= start && squash(line) === ITEM_HEADING);
  if (heading < 0) return null;
  const at = /^\d+$/.test(wordsOf(lines[heading + 4])[0] ?? '') ? heading : heading + 2;
  const first = wordsOf(`${lines[at + 4] ?? ''} ${lines[at + 5] ?? ''}`);
  const amounts = wordsOf(lines[at + 6]);
  const tax = wordsOf(lines[at + 14]);
  if (first.length < 2 || amounts.length < 3) return null;
  const rate = (found) => (found.length >= 3 ? `${found.at(-3)} ${found.at(-2)}` : '');
  return {
    itemNo: first[0],
    description: first.slice(2).join(' '),
    quantity: amounts[0],
    unitPrice: amounts[1],
    cth: amounts[2],
    bcdRate: rate(amounts),
    gstRate: rate(tax),
  };
}

/** Customs copy of a BE (.prn text). */
export function parseCustomCopy(lines) {
  const label = 'BE No/Dt./cc/Typ:';
  const at = lines.findIndex((line, i) => i >= 3 && i < 7 && line.includes(label));
  if (at < 0) throw new MailFileError('BE no and date are not in the customs copy');
  const [beNo, day, month, year] = lines[at].trim().replace(label, '').split('/');
  const beDate = toDmy(`${day}-${month}-${year}`);
  if (!beNo?.trim() || !beDate) throw new MailFileError('BE no or date is not readable in the customs copy');

  const duty = lines.map((line) => /Duty Payable:\s*Rs\.(.*)/.exec(line)).find(Boolean);
  const awbLine = lines
    .map(single)
    .find(
      (line) =>
        (line.includes('MAWB No :') && line.includes('HAWB No :')) ||
        (line.includes('BL No :') && line.includes('H/BL No :')),
    );
  const [master, house] = awbLine?.startsWith('MAWB') ? ['MAWB No :', 'HAWB No :'] : ['BL No :', 'H/BL No :'];

  const partyName = single(lines[at + 2]);
  const items = [];
  let unread = 0;
  lines.forEach((line, i) => {
    if (!/^Inv No & Dt\./i.test(line)) return;
    const invoice = wordsOf(line);
    const item = itemAfter(lines, i);
    if (!item) unread += 1;
    else
      items.push({
        ...item,
        invoiceNo: invoice[5] ?? '',
        invoiceDate: invoice[6] ?? '',
        supplierName: invoice.slice(7).join(' '),
      });
  });
  return {
    recordType: 'Import',
    beNo: beNo.trim(),
    beDate,
    partyName: partyName || null,
    dutyValue: duty?.[1].trim() || null,
    mawbNo: (awbLine && between(awbLine, master, house)) || null,
    hawbNo: (awbLine && single(awbLine.slice(awbLine.indexOf(house) + house.length))) || null,
    items,
    unread,
  };
}

/** "Bill of entry pending for query reply": BE no and date (yyyy-mm-dd) from the mail text; null when not there. */
export function parseQuery(text) {
  const match = /BE number\s+(\d+)\s+dated\s+(\d{4}-\d{2}-\d{2})/i.exec(single(text));
  return match && toDmy(match[2])
    ? { recordType: 'Import', beNo: match[1], beDate: toDmy(match[2]), isoDate: match[2] }
    : null;
}
