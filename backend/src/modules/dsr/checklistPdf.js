import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// ICEGATE "Bill of Entry checklist" PDF -> DSR form fields. Same labels as the old mail job (ProcessPdfContent), but
// read with label-anchored patterns on lower-case, space-collapsed lines, so a missing label only leaves a field empty.

const Y_TOLERANCE = 2.5;

/** Text lines of a PDF, top to bottom per page; items on the same baseline are joined with a space (like iTextSharp). */
export async function pdfLines(buffer) {
  const loadingTask = getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: false,
    isEvalSupported: false,
    disableFontFace: true,
    verbosity: 0,
  });
  const pdf = await loadingTask.promise;
  const lines = [];
  try {
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo += 1) {
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();
      const rows = [];
      for (const item of content.items) {
        if (!item.str || !item.str.trim()) continue;
        const [, , , , x, y] = item.transform;
        let row = rows.find((entry) => Math.abs(entry.y - y) <= Y_TOLERANCE);
        if (!row) {
          row = { y, items: [] };
          rows.push(row);
        }
        row.items.push({ x, str: item.str });
      }
      rows.sort((a, b) => b.y - a.y);
      for (const row of rows) {
        row.items.sort((a, b) => a.x - b.x);
        lines.push(row.items.map((item) => item.str).join(' '));
      }
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }
  return lines;
}

/** The fields the parser tries to read (found / missing are counted over these). */
export const CHECKLIST_KEYS = [
  'location',
  'jobId',
  'boeNo',
  'boeFilled',
  'importerExporterName',
  'countryOfOrigin',
  'portOfFinalDestination',
  'mawbNO',
  'mawbDate',
  'hawbNo',
  'hawbDate',
  'mbl',
  'hbl',
  'igmNo',
  'igmDate',
  'gatewayIgmNo',
  'gatewayIgmDate',
  'pkg',
  'wt',
  'marksNo',
  'invoiceNo',
  'invoiceDate',
  'invValue',
  'toi',
  'supplierName',
  'totASSVal',
  'grossValue',
  'bcdValue',
  'igstValue',
  'totalDuty',
  'description',
  'containerNo',
];

const DATE_KEYS = new Set(['boeFilled', 'mawbDate', 'hawbDate', 'igmDate', 'gatewayIgmDate', 'invoiceDate']);
const OWN_COMPANY = 'committed cargo care ltd.';
const CONTAINER_NO = /^[a-z]{4}\d{6,7}$/i;

const collapse = (line) =>
  String(line ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const upper = (value) => collapse(value).toUpperCase();
const tokens = (value) => collapse(value).split(' ').filter(Boolean);
const firstNumber = (value) => (collapse(value).match(/-?[\d,]+(?:\.\d+)?/) || [''])[0].replace(/,/g, '');

/** dd/mm/yyyy, d/m/yyyy, dd.mm.yyyy or dd-mm-yyyy -> yyyy-mm-dd ('' when it is not a real date). */
export function checklistDate(value) {
  const match = collapse(value).match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!match) return '';
  const [, day, month, year] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const DATE_TOKEN = /\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/;
const firstDate = (value) => (collapse(value).match(DATE_TOKEN) || [''])[0];

/** First item line: drop the serial no and, when printed on the same line, the 8-digit RITC code. */
function dropItemPrefix(parts) {
  let start = /^\d{1,3}$/.test(parts[0] || '') ? 1 : 0;
  if (/^\d{8}$/.test(parts[start] || '')) start += 1;
  return parts.slice(start);
}

/** "123456 Dt. : 01/02/2026" -> ['123456', '01/02/2026'] */
function numberAndDate(part) {
  const [number, rest = ''] = collapse(part).split(/\s*\bdt\b\.?\s*:?\s*/i);
  return [upper(number), firstDate(rest)];
}

/**
 * Reads an ICEGATE BE checklist from its text lines. Never throws: a label that is not there leaves its field out.
 * Returns { fields, found, missing, warnings } with dates as yyyy-mm-dd.
 */
export function parseChecklistLines(rawLines) {
  const lines = (rawLines || []).map(collapse).filter(Boolean);
  const lower = lines.map((line) => line.toLowerCase());
  const raw = {};
  const warnings = [];
  const set = (key, value) => {
    const text = collapse(value);
    if (text && raw[key] === undefined) raw[key] = text;
  };
  let containerStart = -1;
  let containerEnd = -1;

  lines.forEach((line, index) => {
    const low = lower[index];
    let match;

    if ((match = line.match(/location\s*:\s*(.*?)\s*job no\s*\/\s*date\s*:\s*(.*)$/i))) {
      set('location', match[1]);
      set('jobId', match[2].split(/\s*\bdt\b/i)[0]);
    }
    if ((match = line.match(/b\/e no\.?\s*\/\s*date\s*:\s*(.*?)\s*user job no\s*:/i))) {
      const parts = tokens(match[1]);
      // before filing the line reads 'B/E No. / Date : Dt.' - no number yet
      if (parts.length && !/^dt\.?$/i.test(parts[0])) set('boeNo', parts[0].toUpperCase());
      set('boeFilled', firstDate(parts.slice(1).join(' ')));
    }
    if (/(importer|exporter) detail\s*:/.test(low) && lower[index + 1]?.includes(OWN_COMPANY)) {
      const next = lines[index + 1];
      set('importerExporterName', upper(next.slice(lower[index + 1].indexOf(OWN_COMPANY) + OWN_COMPANY.length)));
    }
    if ((match = line.match(/country\/origin\s*:\s*(.*?)\s*country\/consig\.?\s*:\s*(.*)$/i))) {
      set('countryOfOrigin', upper(match[1]));
      set('portOfFinalDestination', upper(match[2]));
    }
    if ((match = line.match(/mawb no\.?\s*:\s*(.*?)\s*hawb no\.?\s*:\s*(.*)$/i))) {
      const [mawb, mawbDate] = numberAndDate(match[1]);
      const [hawb, hawbDate] = numberAndDate(match[2]);
      set('mawbNO', mawb);
      set('mawbDate', mawbDate);
      set('hawbNo', hawb);
      set('hawbDate', hawbDate);
    }
    if ((match = line.match(/marks & no\.?\s*:\s*(.*)$/i))) set('marksNo', upper(match[1]));
    if ((match = line.match(/\bbl no\.?\s*:\s*(.*?)\s*house bl no\.?\s*:\s*(.*)$/i))) {
      const master = tokens(match[1]);
      const house = tokens(match[2]);
      if (master.length >= 3) set('mbl', master[0].toUpperCase());
      if (house.length >= 3) set('hbl', house[0].toUpperCase());
    }
    if ((match = line.match(/(?<!gateway )\bigm no\.?\s*:\s*(.*?)\s*port of loading\s*:/i))) {
      const parts = tokens(match[1]);
      if (parts.length && !/^(dt|0)\b/i.test(parts[0])) set('igmNo', parts[0].toUpperCase());
      set('igmDate', firstDate(parts.slice(1).join(' ')));
    }
    if ((match = line.match(/gateway igm no\.?\s*:\s*(.*?)\s*\bdate\s*:\s*(.*)$/i))) {
      if (!/^0?$/.test(collapse(match[1]))) set('gatewayIgmNo', upper(match[1]));
      set('gatewayIgmDate', firstDate(match[2]));
    }
    if ((match = line.match(/no\. of packages\s*:\s*(.*?)\s*gross weight\s*:\s*(.*)$/i))) {
      set('pkg', upper(match[1]));
      set('wt', upper(match[2]));
    }
    if ((match = line.match(/^inv no\.?\s*:\s*(.*?)\s*supplier detail\s*:/i))) {
      const [number, date] = numberAndDate(match[1]);
      set('invoiceNo', number);
      set('invoiceDate', date);
    }
    if ((match = line.match(/inv value\s*:\s*(.*?)\s*\btoi\s*:\s*(.*)$/i))) {
      set('invValue', match[1]);
      const afterToi = match[2];
      const supplier = afterToi.match(/^(.*?)\s*supplier detail\s*:\s*(.*)$/i);
      if (supplier) {
        set('toi', upper(supplier[1]));
        set('supplierName', upper(supplier[2]));
      } else {
        const [toi, ...rest] = tokens(afterToi);
        set('toi', upper(toi));
        set('supplierName', upper(rest.join(' ')));
      }
    }
    if ((match = line.match(/\brs\.\s*(.*?)\s*be gross total rs\.\s*(.*)$/i))) {
      set('totASSVal', firstNumber(match[1]));
      set('grossValue', firstNumber(match[2]));
    }
    // BCD sits under 'SWS Duty' on some checklists and on the same line as it on others
    if (
      (low.startsWith('bcd rs.') || (index > 0 && lower[index - 1].startsWith('sws duty'))) &&
      (match = line.match(/bcd rs\.\s*(.*)$/i))
    ) {
      set('bcdValue', firstNumber(match[1]));
    }
    if ((match = line.match(/\bigst rs\.\s*(.*?)\s*igst cess rs\./i))) set('igstValue', firstNumber(match[1]));
    if (low.startsWith('duty payable rupees')) set('totalDuty', firstNumber(tokens(line).at(-1)));
    if (low.includes('qty unit price cth std/pref cus notn. cus dty bcd amt(rs.)') && lines[index + 5]) {
      set('description', upper(dropItemPrefix(tokens(lines[index + 5])).join(' ')));
    }
    if (low.includes('container details') && lower[index + 1]?.includes('container no')) containerStart = index + 2;
    if (low.includes('single window info') && containerStart >= 0 && containerEnd < 0) containerEnd = index;
  });

  if (containerStart >= 0) {
    const end = containerEnd >= 0 ? containerEnd : Math.min(lines.length, containerStart + 50);
    const containers = lines
      .slice(containerStart, end)
      .map((line) => tokens(line)[1] || '')
      .filter((value) => CONTAINER_NO.test(value))
      .map((value) => value.toUpperCase());
    if (containers.length) set('containerNo', [...new Set(containers)].join(', '));
  }

  const fields = {};
  for (const [key, value] of Object.entries(raw)) {
    if (DATE_KEYS.has(key)) {
      const iso = checklistDate(value);
      if (iso) fields[key] = iso;
      else warnings.push(`${key}: "${value}" is not a date`);
    } else if (['invValue', 'totASSVal', 'grossValue', 'bcdValue', 'igstValue', 'totalDuty'].includes(key)) {
      const number = firstNumber(value);
      if (number) fields[key] = number;
      if (key === 'invValue') {
        const currency = value.match(/\b([A-Z]{3})\b/i)?.[1];
        if (currency && !/^(rs|inr)$/i.test(currency)) fields.currency = currency.toUpperCase();
      }
    } else {
      fields[key] = value;
    }
  }
  const found = CHECKLIST_KEYS.filter((key) => fields[key]);
  const missing = CHECKLIST_KEYS.filter((key) => !fields[key]);
  return { fields, found, missing, warnings };
}
