import { money, slabRangeText } from './quotation.rules.js';

// The rate card as a clean A4 page (new: the old app had no print of a quotation), to print or save as PDF and send
// to the client. Opened in a new tab by the page.

const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

const dmy = (ymd) => (ymd ? ymd.split('-').reverse().join('-') : '');
const todayDmy = () => dmy(new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10));

function slabTable(line) {
  const rows = line.slab.rows
    .map(
      (slab) =>
        `<tr><td>${escapeHtml(slabRangeText(slab))}</td><td class="num">${escapeHtml(money(slab.amount))}</td></tr>`,
    )
    .join('');
  return `<table class="slabs"><thead><tr><th>Range</th><th class="num">Amount</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function lineRow(line, index) {
  return `<tr>
    <td class="num">${index + 1}</td>
    <td><b>${escapeHtml(line.chargeName)}</b></td>
    <td>${escapeHtml(line.rule)}${line.basis === 'slab' ? slabTable(line) : ''}</td>
    <td>${line.mandatory ? 'Always' : 'When incurred'}</td>
    <td class="num">${escapeHtml(line.gst)}%</td>
    <td>${escapeHtml(line.narration)}</td>
  </tr>`;
}

export function rateCardHtml(card) {
  const facts = [
    ['Client', card.clientName],
    ['Sub-agent', card.subClientName],
    ['Shipment', `${card.type} by ${card.mode}`],
    ['Cargo type', card.cargoTypeName],
    ['Ports', card.ports.length ? card.ports.join(', ') : 'Any port'],
    ['Container', [card.containerType, card.containerSize && `${card.containerSize} ft`].filter(Boolean).join(' / ')],
    ['Valid', `${dmy(card.validFrom)} to ${dmy(card.validTo)}`],
  ].filter(([, value]) => value);
  const title = `Rate card ${card.clientName ?? ''} #${card.id}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #111; background: #eee; }
  .toolbar { position: sticky; top: 0; display: flex; gap: 12px; align-items: center; padding: 8px 16px;
    background: #fff; border-bottom: 1px solid #ccc; font-size: 13px; }
  .toolbar button { font: inherit; padding: 5px 14px; border: 0; border-radius: 5px; background: #0b5c63; color: #fff;
    cursor: pointer; }
  .toolbar span { color: #666; font-size: 12px; }
  .page { width: 210mm; min-height: 297mm; margin: 12px auto; padding: 12mm; background: #fff; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0b5c63;
    padding-bottom: 6px; }
  .company { font-size: 14pt; font-weight: 700; color: #0b5c63; }
  .address { font-size: 8pt; color: #444; line-height: 1.4; }
  .doc { text-align: right; }
  .doc h1 { margin: 0; font-size: 15pt; }
  .doc div { font-size: 8.5pt; color: #444; }
  .facts { display: grid; grid-template-columns: repeat(2, 1fr); gap: 3px 24px; margin: 10px 0 12px; }
  .facts div { display: flex; gap: 6px; }
  .facts span { color: #555; min-width: 70px; }
  table { width: 100%; border-collapse: collapse; }
  .lines th, .lines td { border: 1px solid #bbb; padding: 4px 5px; vertical-align: top; text-align: left; }
  .lines th { background: #e8f1f2; font-size: 9pt; }
  .num { text-align: right !important; white-space: nowrap; }
  .slabs { width: auto; min-width: 60%; margin-top: 4px; font-size: 9pt; }
  .slabs th, .slabs td { border: 1px solid #ddd; padding: 2px 6px; background: none; }
  .notes { margin-top: 12px; font-size: 8.5pt; color: #444; line-height: 1.5; }
  .sign { margin-top: 28px; text-align: right; font-size: 9pt; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none; }
    .page { margin: 0; padding: 0; width: auto; min-height: 0; }
    tr { page-break-inside: avoid; }
  }
</style>
</head>
<body>
<div class="toolbar">
  <button type="button" onclick="window.print()">Print</button>
  <span>Print, or choose "Save as PDF" in the print window to send it.</span>
</div>
<div class="page">
  <div class="head">
    <div>
      <div class="company">COMMITTED CARGO CARE LIMITED</div>
      <div class="address">
        Corp. Off.: A-406, Road No. 4, Street No. 9, Mahipalpur Extn., New Delhi - 110037<br>
        Tel.: +91 11 46151111 &nbsp;|&nbsp; contact@committedcargo.com &nbsp;|&nbsp; www.committedgroup.com
      </div>
    </div>
    <div class="doc">
      <h1>Rate Card</h1>
      <div>Quotation #${escapeHtml(card.id)} &nbsp;|&nbsp; ${escapeHtml(todayDmy())}</div>
    </div>
  </div>
  <div class="facts">
    ${facts.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join('\n    ')}
  </div>
  <table class="lines">
    <thead><tr><th class="num">#</th><th>Charge</th><th>Rate</th><th>Charged</th><th class="num">GST</th><th>Note</th></tr></thead>
    <tbody>
      ${card.lines.map(lineRow).join('\n')}
    </tbody>
  </table>
  <div class="notes">
    GST is extra at the rate shown. "At actual" charges are billed at the amount paid, with receipts.
    "When incurred" charges are billed only when the service is used.
  </div>
  <div class="sign">For Committed Cargo Care Limited</div>
</div>
</body>
</html>`;
}

const amountText = (value) =>
  Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Proforma invoice of a job (old Billing > Quotation popup "Print PDF" = performaInvoice.html): the shipment, the
 * ticked lines with GST, totals. A page to print or save as PDF.
 */
export function proformaHtml({ facts, card, lines }) {
  const isImport = facts.recordType !== 'Export';
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  const gst = lines.reduce((sum, line) => sum + line.gstAmount, 0);
  const pairs = [
    ['Job no', facts.jobId],
    ['Docket no', facts.docketNo],
    [isImport ? 'BOE no' : 'SB no', facts.beNo],
    [isImport ? 'BOE date' : 'SB date', facts.beDate],
    ['MAWB', facts.mawbNo],
    ['HAWB', facts.hawbNo],
    ['Port', facts.port],
    ['Origin port', facts.originPort],
    ['Gross weight', facts.grossWeight],
    ['Chargeable weight', facts.chargeableWeight],
    ['Packages', facts.packages],
    ['Assessable value', facts.assessableValue],
    ['Client', facts.client],
    ['Cargo type', facts.cargoType],
  ].filter(([, value]) => value != null && value !== '');
  const rows = lines
    .map(
      (line, index) => `<tr>
      <td class="num">${index + 1}</td>
      <td><b>${escapeHtml(line.chargeName)}</b>${line.narration ? `<div class="note">${escapeHtml(line.narration)}</div>` : ''}</td>
      <td class="num">${amountText(line.amount)}</td>
      <td class="num">${escapeHtml(line.gst)}%</td>
      <td class="num">${amountText(line.gstAmount)}</td>
      <td class="num">${amountText(line.total)}</td>
    </tr>`,
    )
    .join('\n');
  const title = `Proforma Invoice ${facts.beNo ?? ''} ${facts.beDate ?? ''}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #111; background: #eee; }
  .toolbar { position: sticky; top: 0; display: flex; gap: 12px; align-items: center; padding: 8px 16px;
    background: #fff; border-bottom: 1px solid #ccc; font-size: 13px; }
  .toolbar button { font: inherit; padding: 5px 14px; border: 0; border-radius: 5px; background: #0b5c63; color: #fff;
    cursor: pointer; }
  .toolbar span { color: #666; font-size: 12px; }
  .page { width: 210mm; min-height: 297mm; margin: 12px auto; padding: 12mm; background: #fff; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0b5c63;
    padding-bottom: 6px; }
  .company { font-size: 14pt; font-weight: 700; color: #0b5c63; }
  .address { font-size: 8pt; color: #444; line-height: 1.4; }
  .doc { text-align: right; }
  .doc h1 { margin: 0; font-size: 15pt; }
  .doc div { font-size: 8.5pt; color: #444; }
  .party { margin: 10px 0 6px; line-height: 1.4; }
  .party span { color: #555; }
  .facts { display: grid; grid-template-columns: repeat(2, 1fr); gap: 3px 24px; margin: 6px 0 12px; }
  .facts div { display: flex; gap: 6px; }
  .facts span { color: #555; min-width: 110px; }
  table { width: 100%; border-collapse: collapse; }
  .lines th, .lines td { border: 1px solid #bbb; padding: 4px 5px; vertical-align: top; text-align: left; }
  .lines th { background: #e8f1f2; font-size: 9pt; }
  .lines tfoot td { font-weight: 700; background: #f6f9f9; }
  .num { text-align: right !important; white-space: nowrap; }
  .note { font-size: 8.5pt; color: #555; }
  .desc { margin-top: 10px; font-size: 8.5pt; color: #444; }
  .sign { margin-top: 28px; text-align: right; font-size: 9pt; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none; }
    .page { margin: 0; padding: 0; width: auto; min-height: 0; }
    tr { page-break-inside: avoid; }
  }
</style>
</head>
<body>
<div class="toolbar">
  <button type="button" onclick="window.print()">Print</button>
  <span>Print, or choose "Save as PDF" in the print window.</span>
</div>
<div class="page">
  <div class="head">
    <div>
      <div class="company">COMMITTED CARGO CARE LIMITED</div>
      <div class="address">
        Corp. Off.: A-406, Road No. 4, Street No. 9, Mahipalpur Extn., New Delhi - 110037<br>
        Tel.: +91 11 46151111 &nbsp;|&nbsp; contact@committedcargo.com &nbsp;|&nbsp; www.committedgroup.com
      </div>
    </div>
    <div class="doc">
      <h1>Proforma Invoice</h1>
      <div>${escapeHtml(todayDmy())}${card ? ` &nbsp;|&nbsp; Rate card #${escapeHtml(card.id)}` : ''}</div>
    </div>
  </div>
  <div class="party">
    <span>${isImport ? 'Importer' : 'Exporter'}:</span> <b>${escapeHtml(facts.party)}</b><br>
    ${facts.partyAddress ? escapeHtml(facts.partyAddress) : ''}
  </div>
  <div class="facts">
    ${pairs.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join('\n    ')}
  </div>
  <table class="lines">
    <thead><tr><th class="num">#</th><th>Charge</th><th class="num">Amount</th><th class="num">GST %</th><th class="num">GST</th><th class="num">Total</th></tr></thead>
    <tbody>
      ${rows}
    </tbody>
    <tfoot>
      <tr><td colspan="2" class="num">Total</td><td class="num">${amountText(total)}</td><td></td><td class="num">${amountText(gst)}</td><td class="num">${amountText(total + gst)}</td></tr>
      <tr><td colspan="5" class="num">Grand total (Rs)</td><td class="num">${amountText(total + gst)}</td></tr>
    </tfoot>
  </table>
  ${facts.description ? `<div class="desc"><b>Description:</b> ${escapeHtml(facts.description)}</div>` : ''}
  <div class="sign">For Committed Cargo Care Limited</div>
</div>
</body>
</html>`;
}
