import { sql } from 'drizzle-orm';

// Air or Sea by the port code's last digit: 4 = airport, 1 = seaport, 6 = inland depot (sea containers). The old
// fun_GetPortCodes keeps two hand-written lists: Navi Mumbai airport (INNMI4) and some depots are in neither, Jaipur
// airport (INJAI4, all airway bills) is in both.

/** 'Air' | 'Sea' | null (no port yet) */
export function modeOfPort(portCode) {
  const code = String(portCode ?? '').trim();
  if (!code) return null;
  return code.endsWith('4') ? 'Air' : 'Sea';
}

/** The same rule in SQL, for 'Air' or 'Sea'; a job with no port yet is in neither. */
export const portIs = (mode, column = sql`e.Port_Code`) =>
  mode === 'Air' ? sql`RTRIM(${column}) LIKE '%4'` : sql`(RTRIM(${column}) <> '' AND RTRIM(${column}) NOT LIKE '%4')`;
