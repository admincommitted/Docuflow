import { sql } from 'drizzle-orm';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export const ymdToDmy = (ymd) => `${ymd.slice(8, 10)}-${ymd.slice(5, 7)}-${ymd.slice(0, 4)}`;

/** Every day from..to (YYYY-MM-DD, both included). */
export function isoDaysBetween(from, to) {
  const days = [];
  for (
    let day = new Date(`${from}T00:00:00Z`);
    day <= new Date(`${to}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    days.push(day.toISOString().slice(0, 10));
  }
  return days;
}

/**
 * The days from..to as 'dd-mm-yyyy' text literals for `col IN (...)` on the old varchar date columns (BE_Or_SE_Date
 * ...). Every stored value has that exact form, so this matches `CONVERT(date, col, 105) BETWEEN from AND to` row for
 * row, but compares text to text: no convert per row, no nvarchar parameter turning the compare into a scan.
 * Null when the range is empty.
 */
export function dmyDayList(from, to) {
  const days = isoDaysBetween(from, to);
  if (!days.every((day) => ISO_DAY.test(day))) throw new Error('Bad date range');
  return days.length ? sql.raw(days.map((day) => `'${ymdToDmy(day)}'`).join(', ')) : null;
}
