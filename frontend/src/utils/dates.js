const twoDigits = (number) => String(number).padStart(2, '0')

/** Date -> 'YYYY-MM-DD' in local time ('' for no date) */
export const toYmd = (date) =>
  !date || isNaN(date) ? '' : `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`

/** 'YYYY-MM-DD' -> local Date, or null */
export const toDate = (ymd) => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''))
  if (!parts) return null
  const date = new Date(+parts[1], +parts[2] - 1, +parts[3])
  return isNaN(date) ? null : date
}

export const today = () => toYmd(new Date())

export const daysAgo = (days) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return toYmd(date)
}

/** 'DD-MM-YYYY' / 'DD/MM/YYYY' (old tables) or 'YYYY-MM-DD…' -> 'YYYY-MM-DD' ('' when neither) */
export const oldDateToYmd = (value) => {
  const text = String(value || '')
  const match = /^(\d{2})[-/](\d{2})[-/](\d{4})/.exec(text)
  if (match) return `${match[3]}-${match[2]}-${match[1]}`
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : ''
}
