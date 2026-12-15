import { BadRequestError } from '../../core/http/index.js';
import { DSR_FIELDS } from './dsr.fields.js';

// One place that turns form values into what the dsrForm columns hold, and stored values back into form values.
// The old pages wrote every date shape (dd-MM-yyyy, yyyy-MM-dd, 1753-01-01 for "empty", today for an empty invoice
// date); here every write is one shape and an empty box is NULL.

const pad = (value) => String(value).padStart(2, '0');
const SENTINEL_YEAR = 1900;

function isoDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  if (year < SENTINEL_YEAR || year > 2100) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** yyyy-mm-dd, dd-mm-yyyy, dd/mm/yyyy, dd.mm.yyyy (with or without a time after it) -> 'yyyy-mm-dd' or null. */
export function toIsoDate(value) {
  const text = String(value ?? '').trim();
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/);
  if (match) return isoDate(Number(match[1]), Number(match[2]), Number(match[3]));
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[T ].*)?$/);
  if (match) return isoDate(Number(match[3]), Number(match[2]), Number(match[1]));
  return null;
}

/** '14:05', '2:05 pm', '02:05 PM', '3.18' (old rows) -> { hours (0-23), minutes } or null. */
function parseTime(value) {
  const match = String(value ?? '')
    .trim()
    .match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.[0]?.toLowerCase();
  if (minutes > 59) return null;
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (meridiem === 'p' ? 12 : 0);
  } else if (hours > 23) return null;
  return { hours, minutes };
}

/** -> 'hh:mm AM' (the old page's format) */
export function toAmPm(value) {
  const time = parseTime(value);
  if (!time) return null;
  const hours12 = time.hours % 12 || 12;
  return `${pad(hours12)}:${pad(time.minutes)} ${time.hours < 12 ? 'AM' : 'PM'}`;
}

/** -> 'HH:mm' (24 h, what <input type="time"> shows) */
export const toTime24 = (value) => {
  const time = parseTime(value);
  return time ? `${pad(time.hours)}:${pad(time.minutes)}` : null;
};

/** 'yyyy-mm-ddTHH:mm', 'yyyy-mm-dd HH:mm:ss' -> 'yyyy-mm-dd HH:mm:ss' or null. */
export function toDateTime(value) {
  const text = String(value ?? '').trim();
  const match = text.match(/^(\d{4}-\d{1,2}-\d{1,2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return null;
  const date = toIsoDate(match[1]);
  const [hours, minutes, seconds] = [Number(match[2]), Number(match[3]), Number(match[4] || 0)];
  if (!date || hours > 23 || minutes > 59 || seconds > 59) return null;
  return `${date} ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

const typeError = {
  amount: 'Must be a number',
  int: 'Must be a whole number',
  date: 'Not a valid date',
  ddate: 'Not a valid date',
  time: 'Not a valid time (hh:mm AM)',
  datetime: 'Not a valid date and time',
};

/** One form value -> { value } (undefined = leave the column alone, null = empty) or { error }. */
function columnValue(key, input) {
  const { type, max } = DSR_FIELDS[key];
  if (input === undefined) return { value: undefined };
  const text = String(input ?? '').trim();
  if (!text) return { value: null };
  let value;
  switch (type) {
    case 'amount': {
      const number = text.replace(/[,\s]/g, '');
      value = /^-?\d+(\.\d+)?$/.test(number) ? number : undefined;
      break;
    }
    case 'int':
      value = /^\d+$/.test(text.replace(/[,\s]/g, '')) ? text.replace(/[,\s]/g, '') : undefined;
      if (key === 'clientId' && value !== undefined) value = Number(value);
      break;
    case 'date':
    case 'ddate':
      value = toIsoDate(text) ?? undefined;
      break;
    case 'time':
      value = toAmPm(text) ?? undefined;
      break;
    case 'datetime':
      value = toDateTime(text) ?? undefined;
      break;
    default:
      value = text;
  }
  if (value === undefined) return { error: typeError[type] };
  if (max && String(value).length > max) return { error: `Too long (max ${max})` };
  return { value };
}

/**
 * Form values -> { columnKey: value } for the given keys of DSR_FIELDS (unknown keys are ignored).
 * mode 'fill': an empty value is left out (the column keeps what it has); mode 'set': empty -> NULL.
 * Every bad value is collected, then one 400 lists them (details.fields = { key: message }).
 */
export function dsrColumns(fields, mode) {
  const values = {};
  const errors = {};
  for (const key of Object.keys(DSR_FIELDS)) {
    if (!Object.hasOwn(fields || {}, key)) continue;
    const { value, error } = columnValue(key, fields[key]);
    if (error) errors[key] = error;
    else if (value !== undefined && !(value === null && mode === 'fill')) values[key] = value;
  }
  if (Object.keys(errors).length) throw fieldErrors(errors);
  return values;
}

export const fieldErrors = (errors) =>
  new BadRequestError('Some fields are not valid', {
    details: { fields: errors },
  });

/** A stored dsrForm row -> form values: every key, dates 'yyyy-mm-dd', time 'HH:mm', datetime 'yyyy-mm-ddTHH:mm'. */
export function formValues(row) {
  const fields = {};
  for (const [key, { type }] of Object.entries(DSR_FIELDS)) {
    const stored = row[key];
    if (stored === null || stored === undefined || stored === '') {
      fields[key] = '';
      continue;
    }
    const text = String(stored).trim();
    if (type === 'date' || type === 'ddate') fields[key] = toIsoDate(text) || (/^1753/.test(text) ? '' : text);
    else if (type === 'time') fields[key] = toTime24(text) || text;
    else if (type === 'datetime') fields[key] = toDateTime(text)?.slice(0, 16).replace(' ', 'T') || '';
    else fields[key] = text;
  }
  return fields;
}

/** India time now: { stamp: 'yyyy-mm-dd HH:mm:ss', history: 'dd-MM-yyyy hh:mm AM' } (as SaveDSRForm wrote it). */
export function istStamps(now = Date.now()) {
  const iso = new Date(now + 330 * 60 * 1000).toISOString();
  const [date, time] = [iso.slice(0, 10), iso.slice(11, 19)];
  const [year, month, day] = date.split('-');
  return { stamp: `${date} ${time}`, date, history: `${day}-${month}-${year} ${toAmPm(time.slice(0, 5))}` };
}

/** The history entry SaveDSRForm / UpdateDSRStatus append: 'Text (Up. By Name) dd-MM-yyyy hh:mm AM'. */
export const historyEntry = (statusText, userName, at = istStamps().history) =>
  `${statusText} (Up. By ${userName}) ${at}`;

export const appendHistory = (current, entry) => (current && current.trim() ? `${current}, ${entry}` : entry);

/** Whole days from the DSR's created date to its release date (or to today). */
export function daysOpen(created, releaseDt, today = istStamps().date) {
  const start = toIsoDate(created);
  if (!start) return null;
  const end = toIsoDate(releaseDt) || today;
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000);
  return days >= 0 ? days : 0;
}
