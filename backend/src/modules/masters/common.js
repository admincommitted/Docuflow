import { db } from '../../config/database.js';

// India time as the old app wrote it: 'yyyy-mm-dd hh:mm:ss'
export const istNow = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);

export const execObjects = (query) => db.execute(query, 'objects');

// branch, department, clients, users keep status as char(1): '1' active, '0' inactive
export const isActive = (status) => String(status ?? '').trim() === '1';
export const statusChar = (active) => (active ? '1' : '0');

/** datetime column -> 'yyyy-mm-dd hh:mm' (or null) */
export const stamp = (value) => {
  if (!value) return null;
  const text = value instanceof Date ? value.toISOString() : String(value);
  return text.replace('T', ' ').slice(0, 16);
};

/** Trimmed, upper case: the old masters saved every name in capitals. */
export const upper = (value) => (value == null ? value : String(value).trim().toUpperCase());
