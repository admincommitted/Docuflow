import { PERCENT_OF, SLAB_ON, SLAB_RULES, slabRangeText } from './quotation.rules.js';

// The rate card and its estimate as clean A4 pages (new: the old app had no print of a quotation), to print or save
// as PDF and send to the client. Opened in a new tab by the page.

/** Terms printed under every rate card (edit here). */
export const RATE_CARD_TERMS = [
  'GST is extra at the rates shown against each charge.',
  '"At actual" charges are billed at the amount paid, supported by receipts.',
  '"When incurred" charges are billed only if the service is used.',
  'Rates are valid for the period shown and are subject to change by customs, port or airport authorities.',
  'Payment terms as agreed.',
];

const ESTIMATE_NOTE =
  'This is an estimate for the values shown. The final bill follows the actual shipment details, and "at actual" charges are added at the amount paid.';

const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

const dmy = (ymd) => (ymd ? String(ymd).slice(0, 10).split('-').reverse().join('-') : '');
const todayYmd = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
const todayDmy = () => dmy(todayYmd());
const rupees = (value) =>
  `₹ ${Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const figure = (value) => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 4 });

const PER_UNIT = {
  chargableWT: 'Per kg chargeable wt',
  WT: 'Per kg gross wt',
  PKG: 'Per package',
  nosOfItem: 'Per item',
};

const COMPANY = `<div>
      <div class="company">COMMITTED CARGO CARE LIMITED</div>
      <div class="address">
        Corp. Off.: A-406, Road No. 4, Street No. 9, Mahipalpur Extn., New Delhi - 110037<br>
        Tel.: +91 11 46151111 &nbsp;|&nbsp; contact@committedcargo.com &nbsp;|&nbsp; www.committedgroup.com
      </div>
    </div>`;

const BASE_CSS = `
  @page { size: A4; margin: 12mm 12mm 16mm; @bottom-right { content: "Page " counter(page); font: 8pt Arial, sans-serif; color: #666; } }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; color: #111; background: #eee; }
  .toolbar { position: sticky; top: 0; z-index: 5; display: flex; gap: 12px; align-items: center; padding: 8px 16px;
    background: #fff; border-bottom: 1px solid #ccc; font-size: 13px; }
  .toolbar button { font: inherit; padding: 5px 14px; border: 0; border-radius: 5px; background: #0b5c63; color: #fff;
    cursor: pointer; }
  .toolbar span { color: #666; font-size: 12px; }
  .page { position: relative; width: 210mm; min-height: 297mm; margin: 12px auto; padding: 12mm; background: #fff; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0b5c63;
    padding-bottom: 6px; }
  .company { font-size: 14pt; font-weight: 700; color: #0b5c63; }
  .address { font-size: 8pt; color: #444; line-height: 1.4; }
  .doc { text-align: right; }
  .doc h1 { margin: 0; font-size: 15pt; letter-spacing: .5px; }
  .doc div { font-size: 8.5pt; color: #444; }
  .alert { margin: 8px 0 0; padding: 5px 8px; border: 1px solid #e5a3a3; background: #fdf0f0; color: #b42318;
    font-weight: 700; font-size: 9pt; }
  .watermark { position: fixed; top: 45%; left: 0; right: 0; text-align: center; transform: rotate(-30deg);
    font-size: 96pt; font-weight: 800; color: rgba(180, 35, 24, .08); pointer-events: none; z-index: 0; }
  .top { display: flex; gap: 12px; margin: 10px 0 8px; align-items: stretch; }
  .party { flex: 1; border: 1px solid #ccd; padding: 6px 8px; line-height: 1.45; }
  .party .label { font-size: 7.5pt; color: #666; text-transform: uppercase; letter-spacing: .4px; }
  .party .name { font-size: 11pt; font-weight: 700; }
  .party .muted { color: #444; font-size: 8.5pt; }
  .validity { width: 62mm; border: 1.5px solid #0b5c63; background: #e8f1f2; padding: 6px 8px; text-align: center; }
  .validity .label { font-size: 7.5pt; color: #0b5c63; text-transform: uppercase; letter-spacing: .4px; }
  .validity .dates { font-size: 10.5pt; font-weight: 700; margin-top: 2px; }
  .validity .meta { font-size: 8pt; color: #444; margin-top: 4px; }
  .facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px 18px; margin: 0 0 10px; font-size: 8.5pt; }
  .facts div { display: flex; gap: 6px; }
  .facts span { color: #555; min-width: 62px; }
  table { width: 100%; border-collapse: collapse; position: relative; z-index: 1; }
  thead { display: table-header-group; }
  tfoot { display: table-row-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  .lines th, .lines td { border: 1px solid #bbb; padding: 3px 5px; vertical-align: top; text-align: left; }
  .lines th { background: #e8f1f2; font-size: 8.5pt; }
  .lines tr.section td { background: #0b5c63; color: #fff; font-weight: 700; font-size: 9pt; letter-spacing: .3px; }
  .lines tr.group td { background: #f4f7f7; color: #444; font-size: 8pt; font-weight: 700; padding: 2px 5px; }
  .lines tfoot td { font-weight: 700; background: #f6f9f9; }
  .num { text-align: right !important; white-space: nowrap; }
  .small { font-size: 8pt; color: #555; }
  .slabs { width: auto; min-width: 70%; margin-top: 3px; font-size: 8pt; }
  .slabs th, .slabs td { border: 1px solid #ddd; padding: 1px 6px; background: none; }
  .terms { margin-top: 12px; font-size: 8.5pt; color: #333; line-height: 1.5; page-break-inside: avoid; }
  .terms h3 { margin: 0 0 3px; font-size: 9.5pt; }
  .terms ol { margin: 0; padding-left: 18px; }
  .sign { margin-top: 26px; display: flex; justify-content: space-between; font-size: 9pt; page-break-inside: avoid; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none; }
    .page { margin: 0; padding: 0; width: auto; min-height: 0; }
  }`;

function pageHtml({ title, docTitle, docMeta, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<style>${BASE_CSS}
</style>
</head>
<body>
<div class="toolbar">
  <button type="button" onclick="window.print()">Print</button>
  <span>Print, or choose "Save as PDF" in the print window to send it.</span>
</div>
<div class="page">
  <div class="head">
    ${COMPANY}
    <div class="doc">
      <h1>${escapeHtml(docTitle)}</h1>
      <div>${docMeta}</div>
    </div>
  </div>
  ${body}
</div>
</body>
</html>`;
}

/** EXPIRED / INACTIVE when the card no longer bills, else null. */
const cardState = (card) => (!card.active ? 'INACTIVE' : card.validTo < todayYmd() ? 'EXPIRED' : null);

/** Watermark + red note, client block with the validity box, and the card's facts: the top of both pages. */
function cardTop(card) {
  const state = cardState(card);
  const client = card.client || {};
  const preparedBy = card.updatedBy || card.createdBy;
  const preparedOn = dmy(card.updated || card.created);
  const contact = [
    client.contactPerson && `Contact: ${escapeHtml(client.contactPerson)}`,
    client.phone && `Ph: ${escapeHtml(client.phone)}`,
    client.email && escapeHtml(client.email.toLowerCase()),
  ].filter(Boolean);
  const facts = [
    ['Shipment', `${card.type} by ${card.mode}`],
    ['Cargo type', card.cargoTypeName],
    ['Ports', card.ports.length ? card.ports.join(', ') : 'Any port'],
    ['Container', [card.containerType, card.containerSize && `${card.containerSize} ft`].filter(Boolean).join(' / ')],
  ].filter(([, value]) => value);
  const stateNote = {
    INACTIVE: 'This rate card is inactive: billing does not use these rates.',
    EXPIRED: `This rate card expired on ${dmy(card.validTo)}: billing does not use these rates.`,
  }[state];
  return `${state ? `<div class="watermark">${state}</div><div class="alert">${escapeHtml(stateNote)}</div>` : ''}
  <div class="top">
    <div class="party">
      <div class="label">Client</div>
      <div class="name">${escapeHtml(card.clientName)}</div>
      ${client.address?.length ? `<div class="muted">${client.address.map(escapeHtml).join('<br>')}</div>` : ''}
      ${client.gstNo ? `<div><span class="small">GSTIN:</span> <b>${escapeHtml(client.gstNo)}</b></div>` : ''}
      ${contact.length ? `<div class="muted">${contact.join(' &nbsp;|&nbsp; ')}</div>` : ''}
      ${card.subClientName ? `<div><span class="small">Sub-agent:</span> <b>${escapeHtml(card.subClientName)}</b></div>` : ''}
    </div>
    <div class="validity">
      <div class="label">Validity</div>
      <div class="dates">Valid ${escapeHtml(dmy(card.validFrom))} to ${escapeHtml(dmy(card.validTo))}</div>
      ${preparedBy ? `<div class="meta">Prepared by ${escapeHtml(preparedBy)}${preparedOn ? `<br>on ${escapeHtml(preparedOn)}` : ''}</div>` : ''}
    </div>
  </div>
  <div class="facts">
    ${facts.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join('\n    ')}
  </div>`;
}

function basisText(line) {
  switch (line.basis) {
    case 'flat':
      return 'Flat';
    case 'perUnit':
      return escapeHtml(PER_UNIT[line.unit] ?? `Per ${line.unit}`);
    case 'percent':
      return escapeHtml(`% of ${PERCENT_OF[line.percentOf] ?? line.percentOf}`);
    case 'slab':
      return `Slab on ${escapeHtml(SLAB_ON[line.slab.on] ?? line.slab.on)}<div class="small">${escapeHtml(SLAB_RULES[line.slab.rule]?.label ?? '')}${
        line.slab.blockSize ? `, block of ${escapeHtml(figure(line.slab.blockSize))}` : ''
      }</div>`;
    case 'actual':
      return 'At actual';
    default:
      return '';
  }
}

function rateText(line) {
  if (line.basis === 'actual') return 'At actual';
  if (line.basis === 'percent') return `${escapeHtml(figure(line.percent))}%`;
  if (line.basis === 'slab') return '<span class="small">See slabs</span>';
  return escapeHtml(rupees(line.amount));
}

function slabTable(line) {
  const rows = line.slab.rows
    .map(
      (slab) =>
        `<tr><td>${escapeHtml(slabRangeText(slab))}</td><td class="num">${escapeHtml(rupees(slab.amount))}</td></tr>`,
    )
    .join('');
  return `<table class="slabs"><thead><tr><th>Range</th><th class="num">Amount</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// the form saves the rule in words as the narration when none is typed: print it only when it says something more
const noteOf = (line) => (line.narration && line.narration.trim() !== line.rule ? line.narration : '');

function lineRow(line, number) {
  const limit = (value) => (value != null && line.basis !== 'slab' && line.basis !== 'actual' ? rupees(value) : '');
  return `<tr>
      <td class="num">${number}</td>
      <td><b>${escapeHtml(line.chargeName)}</b></td>
      <td>${basisText(line)}${line.basis === 'slab' ? slabTable(line) : ''}</td>
      <td class="num">${rateText(line)}</td>
      <td class="num">${escapeHtml(limit(line.min))}</td>
      <td class="num">${escapeHtml(limit(line.max))}</td>
      <td class="num">${escapeHtml(figure(line.gst))}%</td>
      <td class="small">${escapeHtml(noteOf(line))}</td>
    </tr>`;
}

const OTHER_SECTION = 'Other charges';

/** Lines grouped by the charge's sub head (Charges master), "Other charges" last; Always lines first in each. */
function sectionsOf(lines) {
  const map = new Map();
  for (const line of lines) {
    const name = line.subHead || OTHER_SECTION;
    if (!map.has(name)) map.set(name, []);
    map.get(name).push(line);
  }
  return [...map.entries()].sort(([a], [b]) => (a === OTHER_SECTION) - (b === OTHER_SECTION) || a.localeCompare(b));
}

function linesTable(lines) {
  let number = 0;
  const sections = sectionsOf(lines);
  const titled = sections.length > 1 || sections[0]?.[0] !== OTHER_SECTION;
  const body = sections
    .map(([name, sectionLines]) => {
      const groups = [
        ['Always charged', sectionLines.filter((line) => line.mandatory)],
        ['When incurred', sectionLines.filter((line) => !line.mandatory)],
      ].filter(([, group]) => group.length);
      const rows = groups
        .map(
          ([label, group]) =>
            `<tr class="group"><td colspan="8">${label}</td></tr>\n${group.map((line) => lineRow(line, ++number)).join('\n')}`,
        )
        .join('\n');
      return `<tbody>${titled ? `<tr class="section"><td colspan="8">${escapeHtml(name)}</td></tr>` : ''}\n${rows}</tbody>`;
    })
    .join('\n');
  return `<table class="lines">
    <colgroup><col style="width:4%"><col style="width:25%"><col style="width:14%"><col style="width:11%"><col style="width:9%"><col style="width:9%"><col style="width:6%"><col style="width:22%"></colgroup>
    <thead><tr><th class="num">#</th><th>Charge</th><th>Basis</th><th class="num">Rate (₹)</th><th class="num">Min</th><th class="num">Max</th><th class="num">GST %</th><th>Note</th></tr></thead>
    ${body || '<tbody><tr><td colspan="8">No charge line.</td></tr></tbody>'}
  </table>`;
}

const termsBlock = (extra = []) => `<div class="terms">
    <h3>Terms &amp; conditions</h3>
    <ol>${[...extra, ...RATE_CARD_TERMS].map((term) => `<li>${escapeHtml(term)}</li>`).join('')}</ol>
  </div>`;

const SIGN = `<div class="sign"><span>Accepted by client (sign &amp; stamp)</span><span>For Committed Cargo Care Limited</span></div>`;

export function rateCardHtml(card) {
  return pageHtml({
    title: `Rate card ${card.clientName ?? ''} #${card.id}`,
    docTitle: 'Rate Card',
    docMeta: `Quotation #${escapeHtml(card.id)} &nbsp;|&nbsp; Printed ${escapeHtml(todayDmy())}`,
    body: `${cardTop(card)}
  ${linesTable(card.lines)}
  ${termsBlock()}
  ${SIGN}`,
  });
}

const VALUE_LABELS = {
  chargeableWeight: ['Chargeable weight', 'kg'],
  grossWeight: ['Gross weight', 'kg'],
  packages: ['Packages', ''],
  items: ['Items', ''],
  assessableValue: ['Assessable value', '₹'],
  duty: ['Duty', '₹'],
};

/** The estimate of a card for typed-in values (Quotation popup "Print estimate"). */
export function estimateHtml({ card, estimate, values = {} }) {
  const valueText = estimate.inputs
    .map((field) => {
      const [label, unit] = VALUE_LABELS[field];
      const value = figure(values[field] ?? 0);
      return `<div><span>${escapeHtml(label)}</span><b>${escapeHtml(unit === '₹' ? `₹ ${value}` : `${value} ${unit}`.trim())}</b></div>`;
    })
    .join('\n    ');
  const counted = estimate.lines.filter((line) => line.included && !line.note?.startsWith('At actual'));
  const atActual = estimate.lines.filter((line) => line.included && line.note?.startsWith('At actual'));
  const rows = counted
    .map(
      (line, index) => `<tr>
      <td class="num">${index + 1}</td>
      <td><b>${escapeHtml(line.chargeName)}</b><div class="small">${escapeHtml(line.calc)}${line.note ? ` · ${escapeHtml(line.note)}` : ''}</div></td>
      <td class="num">${escapeHtml(rupees(line.amount))}</td>
      <td class="num">${escapeHtml(figure(line.gstPct))}%</td>
      <td class="num">${escapeHtml(rupees(line.gstAmount))}</td>
      <td class="num">${escapeHtml(rupees(line.total))}</td>
    </tr>`,
    )
    .join('\n');
  const { totals } = estimate;
  return pageHtml({
    title: `Estimate ${card.clientName ?? ''} #${card.id}`,
    docTitle: 'Estimate',
    docMeta: `Rate card #${escapeHtml(card.id)} &nbsp;|&nbsp; ${escapeHtml(todayDmy())}`,
    body: `${cardTop(card)}
  ${valueText ? `<div class="facts">\n    ${valueText}\n  </div>` : ''}
  <table class="lines">
    <thead><tr><th class="num">#</th><th>Charge</th><th class="num">Amount</th><th class="num">GST %</th><th class="num">GST</th><th class="num">Total</th></tr></thead>
    <tbody>
      ${rows || '<tr><td colspan="6">No charge in this estimate.</td></tr>'}
    </tbody>
    <tfoot>
      <tr><td colspan="5" class="num">Sub total</td><td class="num">${escapeHtml(rupees(totals.subTotal))}</td></tr>
      <tr><td colspan="5" class="num">GST</td><td class="num">${escapeHtml(rupees(totals.gst))}</td></tr>
      <tr><td colspan="5" class="num">Grand total</td><td class="num">${escapeHtml(rupees(totals.grandTotal))}</td></tr>
    </tfoot>
  </table>
  ${atActual.length ? `<div class="terms"><b>Billed at actual (not in the total):</b> ${atActual.map((line) => escapeHtml(line.chargeName)).join(', ')}</div>` : ''}
  ${termsBlock([ESTIMATE_NOTE])}
  ${SIGN}`,
  });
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
