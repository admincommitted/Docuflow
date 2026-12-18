// Dates in the customs files -> dd-mm-yyyy text, the form the old tables keep.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const IST_MS = 330 * 60 * 1000;
const pad = (value) => String(value).padStart(2, '0');

function dmyOf(day, month, year) {
  const [d, m, y] = [Number(day), Number(month), Number(year)];
  const date = new Date(Date.UTC(y, m - 1, d));
  const real = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  return real && y >= 1990 && y <= 2100 ? `${pad(d)}-${pad(m)}-${y}` : null;
}

/** 11/12/2026, 11-12-2026, 2026-12-11, 2026/12/11 or 11-DEC-26 -> '11-12-2026'; null when it is not a real date. */
export function toDmy(text) {
  const value = String(text ?? '').trim();
  let match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(value);
  if (match) return dmyOf(match[1], match[2], match[3]);
  match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value);
  if (match) return dmyOf(match[3], match[2], match[1]);
  match = /^(\d{1,2})-([a-z]{3})-(\d{2}|\d{4})$/i.exec(value);
  if (!match) return null;
  const month = MONTHS.indexOf(match[2].toLowerCase()) + 1;
  return month ? dmyOf(match[1], month, match[3].length === 2 ? `20${match[3]}` : match[3]) : null;
}

/** The 8 digits of an acknowledgement: yyyymmdd when they start with this or last year, else ddmmyyyy. */
export function digitsToDmy(digits, now = new Date()) {
  const match = /^\d{8}$/.exec(String(digits ?? '').trim());
  if (!match) return null;
  const [text] = match;
  const thisYear = new Date(now.getTime() + IST_MS).getUTCFullYear();
  const year = Number(text.slice(0, 4));
  return year === thisYear || year === thisYear - 1
    ? dmyOf(text.slice(6), text.slice(4, 6), year)
    : dmyOf(text.slice(0, 2), text.slice(2, 4), text.slice(4));
}

/** 'yyyy-mm-dd hh:mm:ss' in Indian time, the way the old app wrote its dates. */
export const istText = (date = new Date()) =>
  new Date(date.getTime() + IST_MS).toISOString().replace('T', ' ').slice(0, 19);
