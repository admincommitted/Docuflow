import { toDate, toYmd } from '@/utils/dates'

// Labels of the Quotation charge lines; the values are the ones the server (quotation.rules.js) expects.

export const BASIS_OPTIONS = [
  { value: 'flat', label: 'Flat' },
  { value: 'perUnit', label: 'Per unit' },
  { value: 'percent', label: 'Percent of' },
  { value: 'slab', label: 'Slab' },
  { value: 'actual', label: 'At actual' },
]
export const BASIS_LABEL = Object.fromEntries(BASIS_OPTIONS.map((option) => [option.value, option.label]))

export const UNIT_OPTIONS = [
  { value: 'chargableWT', label: 'Chargeable wt (kg)' },
  { value: 'WT', label: 'Gross wt (kg)' },
  { value: 'PKG', label: 'Packages' },
  { value: 'nosOfItem', label: 'Items' },
]

export const PERCENT_OF_OPTIONS = [
  { value: 'TOT_ASS_Val', label: 'Assessable value' },
  { value: 'Total_Duty', label: 'Duty' },
]

export const SLAB_ON_OPTIONS = [
  { value: 'chargableWt', label: 'Chargeable wt (kg)' },
  { value: 'Wt', label: 'Gross wt (kg)' },
  { value: 'pkg', label: 'Packages' },
  { value: 'nosOfItem', label: 'Items' },
  { value: 'TOT_ASS_Val', label: 'Assessable value' },
]

export const SLAB_RULE_OPTIONS = [
  { value: 'fixed', label: 'Fixed: amount of the slab it falls in' },
  { value: 'perUnit', label: 'Per unit: each unit at its slab rate' },
  { value: 'perBlock', label: 'Per block: last slab per block' },
  { value: 'blockPerUnit', label: 'Per block in every slab' },
]
export const BLOCK_RULES = ['perBlock', 'blockPerUnit']

export const TYPE_OPTIONS = ['Import', 'Export']
export const MODE_OPTIONS = ['Air', 'Sea']

/** 'YYYY-MM-DD' -> 'DD-MM-YYYY' */
export const dmy = (ymd) => (ymd ? String(ymd).slice(0, 10).split('-').reverse().join('-') : '')

export function addDays(ymd, days) {
  const date = toDate(ymd)
  if (!date) return ''
  date.setDate(date.getDate() + days)
  return toYmd(date)
}

export function addYears(ymd, years) {
  const date = toDate(ymd)
  if (!date) return ''
  date.setFullYear(date.getFullYear() + years)
  return toYmd(date)
}

export const EXPIRING_DAYS = 15
export const RENEW_WITHIN_DAYS = 30

/** Whole days from today to ymd (negative = past). */
export function daysUntil(ymd) {
  const date = toDate(ymd)
  const now = toDate(toYmd(new Date()))
  return date ? Math.round((date - now) / 86400000) : null
}

/** Days between two 'YYYY-MM-DD' dates. */
export function daysBetween(fromYmd, toYmdValue) {
  const from = toDate(fromYmd)
  const to = toDate(toYmdValue)
  return from && to ? Math.round((to - from) / 86400000) : 0
}
