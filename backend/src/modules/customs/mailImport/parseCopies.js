import { toDmy } from './mailDates.js';

// First / Final copy of a BE or SB: PDF lines -> Email_Configuration values. Line and word numbers are the old app's
// (ExecuteTaskServiceCallJob.ReadOutEmail[FirstCopy]ShippingBillDataAsync), so the values match the rows it wrote.
// Two differences: a detail that is not where it should be leaves that one field empty instead of losing the whole
// mail, and the BE / SB no and date must always be there.

export const BE_HEADING = 'Port Code BE No BE Date BE Type';
export const SB_HEADING = 'Port Code SB No SB Date';

/** The file is readable, but not something the list can take; the text is kept with the mail. */
export class MailFileError extends Error {}

const squash = (text) =>
  String(text ?? '')
    .replace(/\s+/g, '')
    .toLowerCase();
const words = (text) => String(text ?? '').split(' ');
const realWords = (text) =>
  String(text ?? '')
    .split(' ')
    .filter(Boolean);
const before = (text, label) => {
  const end = String(text ?? '').indexOf(label);
  return (end < 0 ? String(text ?? '') : text.slice(0, end)).trim();
};
// spaces made single and a lone 0 taken out, as the old app did before counting the words
const withoutZeros = (text) =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\b0\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const recordTypeOf = (lines) => {
  if (lines[0]?.trim() === BE_HEADING) return 'Import';
  return lines[0]?.trim() === SB_HEADING ? 'Export' : null;
};

/** Line and heading helpers; a heading matches with any spacing. */
function reader(lines) {
  const keys = lines.map(squash);
  return {
    line: (index) => lines[index] ?? '',
    find: (label) => keys.findIndex((key) => key.includes(squash(label))),
    /** the line `offset` below the heading, '' when the heading is not in the file */
    below(label, offset = 1) {
      const index = this.find(label);
      return index < 0 ? '' : (lines[index + offset] ?? '');
    },
  };
}

export function beNoAndDate(lines) {
  const [portCode, beNo, beDateText, beType] = words(`${lines[1] ?? ''} NotAvailable`);
  const beDate = toDmy(beDateText);
  if (!beNo?.trim() || !beDate) throw new MailFileError('BE / SB no or date is not readable in the file');
  return { portCode: portCode.trim(), beNo: beNo.trim(), beDate, beType: beType.trim() };
}

function counts(read) {
  const found = realWords(read.below('TYPE INV ITEM CONT'));
  const number = (text) => (/^\d+$/.test(text ?? '') ? Number(text) : 0);
  if (found.length < 3) return { nosOfInvoice: 0, nosOfItem: 0, nosOfContainer: '' };
  const [invoices, items, containers] = found.slice(-3);
  return { nosOfInvoice: number(invoices), nosOfItem: number(items), nosOfContainer: containers };
}

const threeWords = (line) => {
  const found = words(line);
  return [2, 3, 4].map((index) => found[index] ?? '').join(' ');
};

// how many words are on the IGM / MAWB line -> where each value is
const AWB_WORDS = {
  4: { mawb: 0 },
  6: { mawb: 0, hawb: 2 },
  7: { mawb: 3 },
  8: { igm: 0, igmDate: 1, mawb: 2, hawb: 4 },
  9: { igm: 0, igmDate: 1, mawb: 3, hawb: 5 },
  11: { igm: 0, igmDate: 1, mawb: 5, hawb: 7 },
};

function importerOf(read) {
  const at = read.find('2.CB NAME');
  if (at < 0) return { partyName: '', partyAddress: '' };
  const upTo = (offset, label) => before(read.line(at + offset), label);
  const plain = (offset) => read.line(at + offset).trim();
  const isTop = (offset) => read.line(at + offset).startsWith('1.IMPORTER');
  if (isTop(-1))
    return {
      partyName: upTo(0, '2.CB NAME'),
      partyAddress: [plain(1), upTo(2, '3.AEO'), plain(3), upTo(4, '4.UCR')].join(' '),
    };
  if (isTop(-3))
    return {
      partyName: plain(-2),
      partyAddress: [plain(-1), upTo(0, '2.CB NAME'), upTo(1, '3.AEO')].join(' '),
    };
  return {
    partyName: plain(-1),
    partyAddress: [upTo(0, '2.CB NAME'), upTo(1, '3.AEO'), plain(2), upTo(3, '4.UCR')].join(' '),
  };
}

function certificatesOf(read, lines) {
  const start = read.find('Inv No Item No Agency Status');
  const stop = read.find('C. Compulsory Compliance');
  if (start < 0 || stop <= start + 1) return '';
  const found = new Map();
  for (const line of lines.slice(start + 1, stop)) {
    const name = words(line.trim()).slice(2).join(' ');
    if (!found.has(name.toLowerCase())) found.set(name.toLowerCase(), name);
  }
  return `${[...found.values()].join(',')} ^ `;
}

/** Final copy only: "... OOC COPY Air Y N N N ..." -> mode and the Y / N answers. */
function statusOf(read) {
  const heading = '1.BE STATUS 2.MODE 3.DEF BE 4.KACHA 5.SEC 48 6.REIMP 8.ASSESS 9.EXAM 10.HSS';
  const line = [1, 2].map((offset) => read.below(heading, offset)).find((text) => /^OOC COPY/i.test(text));
  const match = line && /(air|sea|land)/i.exec(line);
  if (!match) return {};
  const mode = match[1][0].toUpperCase() + match[1].slice(1).toLowerCase();
  const answers = line
    .slice(match.index + match[0].length)
    .split(/\s+/)
    .filter(Boolean);
  const yes = (index) => (answers.length > index ? answers[index].toUpperCase() === 'Y' : null);
  return { shipmentMode: mode, isReimport: yes(3), isExam: yes(6), isHSS: yes(7) };
}

function parseImport(lines, isFinal) {
  const read = reader(lines);
  const totals = read.below(
    '9.SG 10.SAED 11.GSIA 12.TTA 13.HEALTH 14.TOTAL DUTY 15.INT 16.PNLTY 17.FINE 19.TOT. AMOUNT',
  );
  const totalWords = words(totals);
  const fineWords = realWords(totals);
  const awb = withoutZeros(read.line(28)).split(' ');
  const at = AWB_WORDS[awb.length] ?? {};
  const container = withoutZeros(read.below('1.SNO 2.LCL/ 3.TRUCK 4.SEAL 5.CONTAINER NUMBER', 2));
  const invoiceValue = read.below(
    '1.INV VALUE 2.FREIGHT 3.INSURANCE 4.HSS. 5.LOADING 6.COMMN 7.PAY TERMS 8.VALUATION METHOD',
  );

  return {
    iec: words(read.line(2))[1] ?? '',
    br: words(read.line(2))[2] ?? '',
    gstin: words(read.line(3))[1] ?? '',
    cbCode: words(read.line(4))[2] ?? '',
    packages: words(read.line(8))[7] ?? '',
    weight: words(read.line(8))[10] ?? '',
    ...importerOf(read),
    origin: `${words(read.line(14))[3] ?? ''} ${words(read.line(14))[4] ?? ''}`.replace('14.COUNTRY', '').trim(),
    portOfLoading: `${words(read.line(15))[3] ?? ''} ${words(read.line(15))[4] ?? ''}`,
    destination: '',
    assessableValue: words(read.line(24)).at(-1),
    totalDuty: totalWords.length <= 5 ? totalWords[0] : totalWords.at(-5),
    igmNo: awb[at.igm] ?? '',
    igmDate: awb[at.igmDate] ?? '',
    mawbNo: awb[at.mawb] ?? '',
    hawbNo: awb[at.hawb] ?? '',
    invoiceNo: words(read.below('1.WBE NO. 2.DATE 3.WBE SITE 4.WH CODE 1.S.NO 2.INVOICE NO 3.INV. AMT 4.CUR'))[1] ?? '',
    // the old rows hold three spaces after the value
    invoiceValue: invoiceValue ? `${words(invoiceValue)[0]}   ` : '',
    fobValue: '',
    description: threeWords(read.below('1.S NO. 2.CTH 3.DESCRIPTION 4.UNIT PRICE 5.QUANTITY 6.UQC 7.AMOUNT')),
    containerNo: container.startsWith('1') ? container.split(' ').at(-1) : null,
    scheme: '',
    reward: '',
    leoDate: '',
    ...counts(read),
    ...(isFinal
      ? statusOf(read)
      : {
          fineValue: fineWords.length > 8 ? fineWords[8] : fineWords.length >= 5 ? fineWords.at(-2) : '0',
          additionalInfo: certificatesOf(read, lines),
        }),
  };
}

function leoDateOf(read) {
  const at = read.find('1.EVENT 2.DATE 3.TIME 4.LEO NO.');
  if (at < 0) return '';
  const date = words(read.line(at + 1))
    .at(-1)
    .trim();
  // not given yet: the old app kept the last word of the heading ("NO.")
  return (/^\d{1,2}-[a-z]{3}-\d{2}$/i.test(date) && toDmy(date)) || words(read.line(at)).at(-1).trim();
}

/** Line `number` of the file once the part from the summary heading up to `label` is cut out, as the old app did. */
function lineWithoutSummary(read, label, number) {
  const start = read.find('PART - I - SHIPPING BILL SUMMARY');
  const end = read.find(label);
  if (start < 0 || end < start) return '';
  return read.line(number < start ? number : number - start + end);
}

function parseExport(lines, isFinal) {
  const read = reader(lines);
  const modeLine = ['7.RODTP', '7.ROSL']
    .map((name) =>
      read.find(`1.MODE 2.ASSESS 3.EXMN 4.JOBBING 5.MEIS 6.DBK ${name} 8.DEEC/DFIA 9.DFRC 10.RE-EXP 11.LUT`),
    )
    .find((index) => index >= 0);
  const destination = read
    .line((modeLine ?? 14) + 3)
    .split('(')
    .at(-1);
  const packing = words(read.line(12).split('PKG')[1]);
  const hasPacking = packing.length >= 5;
  const exporter = read.find("1.EXPORTER'S NAME & ADDRESS 7.CONSIGNEE NAME & ADDRESS");
  const exporterLine = (offset) => (exporter < 0 ? '' : read.line(exporter + offset));
  const exporterName = [...words(exporterLine(1)), '', ''].slice(0, 3).join(' ');
  const awb = isFinal ? withoutZeros(read.line(33)).split(' ') : [];
  const schemeLabel = '19. SCHEME DESCRIPTION 20. SQC MSR 21. SQC UQC 22. STATE OF ORIGIN 23. DISTRICT OF ORIGIN';

  return {
    iec: words(read.line(3))[1] ?? '',
    br: words(read.line(3))[2] ?? '',
    gstin: words(read.line(5))[1] ?? '',
    cbCode: words(read.line(7))[2] ?? '',
    packages: hasPacking ? packing[1] : '',
    weight: hasPacking ? packing[4] : '',
    partyName: exporterName,
    partyAddress: `${exporterLine(2)} ${exporterLine(4).replace('2.Type', '-').split('-')[0]}`,
    origin: '',
    portOfLoading: '',
    destination: destination.split(')')[0].trim(),
    assessableValue: '',
    totalDuty: '',
    igmNo: '',
    igmDate: '',
    mawbNo: awb.length === 6 ? awb[0] : '',
    hawbNo: awb.length === 6 ? awb[1] : '',
    invoiceNo:
      words(
        read.below('1.S.No 2.INVOICE No. & Dt. 3.P.O.No. & Dt. 4.LoC No. & Dt 5.Contract No.&Dt 6.AD code 7.INVTERM'),
      )[1] ?? '',
    invoiceValue: '',
    fobValue: words(read.line(29))[0],
    description: threeWords(
      lineWithoutSummary(read, '1.ItemSNo 2.HS CD 3.DESCRIPTION 4.QUANTITY 5.UQC 6.RATE 7.VALUE(F/C)', 14),
    ),
    containerNo: null,
    scheme: words(lineWithoutSummary(read, schemeLabel, 14))[0],
    reward: words(lineWithoutSummary(read, schemeLabel, 16)).at(-2) ?? '',
    leoDate: leoDateOf(read),
    ...counts(read),
    ...(isFinal ? {} : { fineValue: '', additionalInfo: '' }),
  };
}

/** `lines` of a first / final copy -> the values to store; null when the PDF is some other document. */
export function parseCopy(lines, isFinal) {
  const recordType = recordTypeOf(lines);
  if (!recordType) return null;
  const details = recordType === 'Import' ? parseImport(lines, isFinal) : parseExport(lines, isFinal);
  return { recordType, ...beNoAndDate(lines), ...details };
}
