// Formatting shared by the job tracker, the list cells and the party summary.

export const rupees = (value) =>
  `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 0 })}`

export const BILL_STATE_LABEL = {
  none: 'Not billed',
  billed: 'Billed',
  pending: 'With director',
  revised: 'Sent back',
  approved: 'Approved',
}
