/** Short Indian money: ₹1.48 Cr, ₹45.9 L, ₹6,500. */
export function shortMoney(value) {
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount === 0) return null
  if (Math.abs(amount) >= 1e7) return `₹${(amount / 1e7).toFixed(2).replace(/\.?0+$/, '')} Cr`
  if (Math.abs(amount) >= 1e5) return `₹${(amount / 1e5).toFixed(1).replace(/\.0$/, '')} L`
  return `₹${Math.round(amount).toLocaleString('en-IN')}`
}

/** 5356.3 → "5,356.3" */
export function shortNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) && number ? number.toLocaleString('en-IN', { maximumFractionDigits: 1 }) : null
}
