import { BadRequestError } from '../../core/http/index.js';
import { shipmentKeys } from '../customs/expense/expense.service.js';
import { quotationForJob } from '../masters/quotation.calc.js';
import { proformaHtml } from '../masters/quotation.print.js';

// "From quotation" of the bill card: the job's charges from the client's rate card, and the proforma invoice of the
// lines the user ticked.

const round2 = (value) => Math.round(value * 100) / 100;

export async function jobQuotation(recordTypeKey, id) {
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  const result = await quotationForJob(beNo, beDate);
  const amount = round2(result.lines.reduce((sum, line) => sum + line.amount, 0));
  const gst = round2(result.lines.reduce((sum, line) => sum + line.gstAmount, 0));
  return { ...result, totals: { amount, gst, total: round2(amount + gst) } };
}

/** keys: the ticked lines (line.key), in the order shown */
export async function proforma(recordTypeKey, id, keys) {
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  const result = await quotationForJob(beNo, beDate);
  if (!result.facts) throw new BadRequestError('Shipment details not found.');
  const picked = result.lines.filter((line) => keys.includes(line.key));
  if (!picked.length) throw new BadRequestError('Tick at least one line for the proforma invoice.');
  return proformaHtml({ facts: result.facts, card: result.card, lines: picked });
}
