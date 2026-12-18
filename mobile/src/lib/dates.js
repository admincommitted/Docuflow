// dates the server expects (YYYY-MM-DD), in India time like the office
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

const isoOf = (time) => new Date(time + IST_OFFSET_MS).toISOString().slice(0, 10)

export const todayIso = () => isoOf(Date.now())
export const daysAgoIso = (days) => isoOf(Date.now() - days * DAY_MS)

/**
 * Every date on screen in one format, the office way: 2026-12-12 -> 12-12-2026, with the time kept when there is one
 * (2026-12-12T10:05 -> 12-12-2026 10:05). Text already dd-mm-yyyy, or not a date, is left as it is.
 */
export const dmy = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(value || '')
  if (!match) return value || ''
  const day = `${match[3]}-${match[2]}-${match[1]}`
  return match[4] && match[4] !== '00:00' ? `${day} ${match[4]}` : day
}
