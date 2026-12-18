const digitsOf = (mawb) => mawb.replace(/[\s-]/g, '')

/**
 * The old window's tracking buttons, with the numbers now in the form (saved or not):
 * [{ source, label, numbers, problem }] - problem says what is missing, the button is then switched off.
 * Export had only ACMES.
 */
export function trackingButtons(recordType, { mawbNo, hawbNo, portCode, containerNo }) {
  const mawb = digitsOf(mawbNo)
  const container = containerNo
    .split(',')
    .map((item) => item.trim())
    .find((item) => /^[a-z0-9]{8,11}$/i.test(item))
  const acmes = {
    source: 'acmes',
    label: 'ACMES',
    numbers: { mawbNo: mawb, hawbNo: hawbNo.trim() },
    problem: /^\d{11}$/.test(mawb) ? '' : 'Enter the 11 digit MAWB no first',
  }
  if (recordType === 'export') return [acmes]
  return [
    {
      source: 'ldb',
      label: 'LDB',
      numbers: { containerNo: container },
      problem: container ? '' : 'Enter a container no first (8 to 11 letters and digits)',
    },
    acmes,
    { source: 'icegate02', label: 'ICEGATE 02', numbers: {}, problem: '' },
    {
      source: 'icegate09',
      label: 'ICEGATE 09',
      numbers: { mawbNo: mawb, portCode: portCode.trim() },
      problem: /^\d{1,20}$/.test(mawb) ? '' : 'Enter the MAWB no in digits first',
    },
  ]
}
