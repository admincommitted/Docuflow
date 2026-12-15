import fs from 'node:fs';
import { ddMmmYyyy, parseOldDate } from './manifest.excel.js';

// The old Manifest print pages (house manifest, TP letter, MAWB, TR-6 challan, bill), filled as the old code did.
// Pages opened from the list get a small Print bar (hidden on paper): print or "Save as PDF" from the browser.

const template = (name) => fs.readFileSync(new URL(`./templates/${name}`, import.meta.url), 'utf8');
const HOUSE = template('houseManifest.html');
const TP_LETTER = template('tpLetter.html');
const TR6 = template('tr6Challan.html');
const BILL = template('manifestPerformaInvoice.html');
const MAWB = template('mawb.html');

// the old TP letter port names; another destination prints its code
const TP_PORTS = { BOM: 'Mumbai', AMD: 'Ahmedabad', JAI: 'Jaipur', CCU: 'Kolkata', DEL: 'Delhi' };
// TR-6 head of account, as printed by the old app
const TR6_HEAD_OF_ACCOUNT = 'C-0037001050600';

export const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

const fill = (html, values, open = '{{', close = '}}') =>
  Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`${open}${key}${close}`, value), html);

export const cleanMawb = (mawbNo) => String(mawbNo ?? '').replace(/[^a-zA-Z0-9]/g, '');
const pad = (number) => String(number).padStart(2, '0');

/** A decimal column as .NET printed it: with the column's scale (ActWt 6.00, Value 4398.2500); null -> '' */
export const scaled = (value, scale) => (value == null || value === '' ? '' : Number(value).toFixed(scale));

const PRINT_BAR = `
<style>@media print { .df-print-bar { display: none !important; } }</style>
<div class="df-print-bar" style="position: sticky; top: 0; z-index: 10; display: flex; gap: 10px; align-items: center;
  padding: 6px 12px; background: #fff; border-bottom: 1px solid #ccc; font: 13px Arial, sans-serif;">
  <button type="button" onclick="window.print()" style="font: inherit; padding: 4px 14px; border: 0; border-radius: 5px;
    background: #0b5c63; color: #fff; cursor: pointer;">Print</button>
  <span style="color: #555;">Use "Save as PDF" in the print window for a PDF.</span>
</div>`;

const withPrintBar = (html) => html.replace(/<body([^>]*)>/i, (tag) => `${tag}${PRINT_BAR}`);

const page = (title, body) => `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title></head>
<body>${PRINT_BAR}${body}</body>
</html>`;

/** houseManifest.html of one house (old CreateHouseManifestUsingHtmlTemplate). */
export function houseManifestHtml(house, { fromUpload = false } = {}) {
  const wt = (value) => (fromUpload ? (value ?? '') : scaled(value, 2));
  const value = fromUpload ? (house.value ?? '') : scaled(house.value, 4);
  const values = {
    houseNo1: house.hawbNo,
    ShipperName: house.shipperName,
    ShipmentDate: ddMmmYyyy(house.shipmentDate),
    ShipperAddress1: house.shipperAddress1,
    ShipperAddress2: house.shipperAddress2,
    ShipperAddress3: `${house.shipperCity ?? ''}, ${house.shipperCountry ?? ''}`,
    TotalValue: `${value} ${house.currency ?? ''}`,
    TotalPkg: house.pkgs ?? '',
    ActualWt: `${wt(house.actWt)} KGS`,
    TrackingNo: house.trackingNo,
    ChargeableWt: `${wt(house.chrgWt)} KGS`,
    Contents: house.contents,
    MasterNo: house.mawbNo,
    ConsigneeName: house.consigneeName,
    ConsigneeAddress1: house.consigneeAddress1,
    ConsigneeAddress2: house.consigneeAddress2,
    ConsigneeAddress3: `${house.consigneeCity ?? ''}, ${house.consigneeCountry ?? ''}`,
    houseNo2: house.hawbNo,
  };
  return fill(HOUSE, Object.fromEntries(Object.entries(values).map(([key, text]) => [key, escapeHtml(text)])));
}

const istToday = () => new Date(Date.now() + 330 * 60 * 1000);

/** T/P letter (old prepareManifestTpLetterByMawbNo; the old app sent it as Word, here a page to print). */
export function tpLetterHtml(summary, houses) {
  let pkgs = 0;
  let weight = 0;
  const body = houses
    .map((house, index) => {
      pkgs += house.pkgs ?? 0;
      weight += Number(house.chrgWt ?? 0);
      return `
        <tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(house.hawbNo)}</td>
          <td contenteditable="true"></td>
          <td>${escapeHtml(house.flightNo)}</td>
          <td contenteditable="true"></td>
          <td>${escapeHtml(house.pkgs ?? '')}</td>
          <td>${escapeHtml(scaled(house.chrgWt, 2))}</td>
          <td>${escapeHtml(`${scaled(house.value, 4)} ${house.currency ?? ''}`)}</td>
          <td>${escapeHtml(house.mawbNo)}</td>
        </tr>`;
    })
    .join('');
  const footer = `
    <tr><td></td><td></td><td></td><td></td><td></td><td>${pkgs}</td><td>${weight.toFixed(2)}</td><td></td><td></td></tr>`;
  const today = istToday();
  const dest = String(summary.dest ?? '').trim();
  return withPrintBar(
    fill(TP_LETTER, {
      printDate: `${pad(today.getUTCDate())}/${pad(today.getUTCMonth() + 1)}/${today.getUTCFullYear()}`,
      portName: escapeHtml(TP_PORTS[dest.slice(0, 3).toUpperCase()] ?? dest),
      masterNo: escapeHtml(summary.mawbNo),
      destCode1: escapeHtml(dest),
      destCode2: escapeHtml(dest),
      tblBody: body,
      tblFooter: footer,
    }),
  );
}

/** The MAWB print (old prepareManifestMawbByMawbNo, its inline template). */
export function mawbHtml(summary) {
  const clean = cleanMawb(summary.mawbNo);
  const spaced = `${clean.slice(0, 3)} ${clean.slice(3, 7)} ${clean.slice(7)}`;
  const body = fill(MAWB, {
    airlineCode: escapeHtml(clean.slice(0, 3)),
    destCode: escapeHtml(String(summary.dest ?? '').trim()),
    airwaybillNo: escapeHtml(clean.slice(3)),
    masterNo: escapeHtml(spaced),
    Pkg: Number(summary.totalPkgs ?? 0).toFixed(2),
    Wt: Number(summary.totalActWt ?? 0).toFixed(2),
    ChargeableWt: Number(summary.totalChrgWt ?? 0).toFixed(2),
    totalPkg: Number(summary.totalPkgs ?? 0).toFixed(2),
    totalWt: Number(summary.totalActWt ?? 0).toFixed(2),
    shipmentDate: escapeHtml(ddMmmYyyy(summary.flightDate)),
    masterNoBottom: escapeHtml(spaced),
  });
  return page(`Mawb_${clean}`, body);
}

/** TR-6 challan for short land / amendment charges (old DownloadTr6Challan). */
export function tr6Html(mawbNo) {
  const description =
    'Short Land<br/>Amendment Charges<br/>' +
    `M-${escapeHtml(cleanMawb(mawbNo))}<br/><br/><br/><br/><br/><br/>${TR6_HEAD_OF_ACCOUNT}`;
  return withPrintBar(fill(TR6, { descriptionForAuthority: description }));
}

/**
 * The handling bill lines from the manifestQuotation tariff (old GenerateManifestBillHtml + AddCharge):
 * per master / per house / per amendment (houses on hold); port- and shipment-type-dependent lines; CUSTOM FEE only
 * with an amendment; per flight lines are skipped.
 */
export function billLines(summary, houses, tariff) {
  const houseCount = houses.length;
  const amendments = houses.filter((house) => house.isHouseAmend).length;
  const shipmentType = String(summary.shipmentType ?? '').toLowerCase();
  const dest = String(summary.dest ?? '');
  const lines = [];
  const add = (charge) => {
    const rate = Number(charge.chargeAmt ?? 0);
    const per = charge.applicablePer;
    if (per === 'perMaster') lines.push({ name: charge.chargeName, basis: 'Per master', quantity: 1, rate });
    else if (per === 'perHouse')
      lines.push({ name: charge.chargeName, basis: 'Per house', quantity: houseCount, rate });
    else if (per === 'perAmendment' && amendments > 0) {
      lines.push({ name: charge.chargeName, basis: 'Per amendment', quantity: amendments, rate });
    }
  };
  for (const charge of tariff) {
    if (charge.isDependable) {
      const dependsOn = String(charge.dependUpon ?? '').toLowerCase();
      if (dependsOn === 'port') {
        const ports = String(charge.applicablePort ?? '')
          .split('|')
          .map((port) => port.toUpperCase());
        if (ports.includes(dest.toUpperCase())) add(charge);
      } else if (dependsOn === 'shipmenttype' && shipmentType === 'tp') add(charge);
    } else {
      if (String(charge.chargeName ?? '').toUpperCase() === 'CUSTOM FEE' && amendments === 0) continue;
      add(charge);
    }
  }
  const withAmounts = lines.map((line) => ({ ...line, amount: line.rate * line.quantity }));
  return { lines: withAmounts, total: withAmounts.reduce((sum, line) => sum + line.amount, 0), amendments };
}

const dmy = (text) => {
  const date = parseOldDate(text);
  return date ? `${pad(date.getUTCDate())}-${pad(date.getUTCMonth() + 1)}-${date.getUTCFullYear()}` : '';
};

/** manifestPerformaInvoice.html filled with the bill lines (old prepareManifestBillTemplate). */
export function billHtml(summary, bill) {
  const cell = "style='border: 1px solid black; padding: 3px;'";
  const rows = bill.lines
    .map(
      (line, index) => `
        <tr>
          <td ${cell}>${index + 1}</td>
          <td ${cell}>${escapeHtml(line.name)}</td>
          <td ${cell}>${line.amount.toFixed(2)}</td>
        </tr>`,
    )
    .join('');
  const total = `
        <tr>
          <td colspan='2' style='border: 1px solid black; padding: 3px; text-align:right;'>Total : </td>
          <td ${cell}>${bill.total.toFixed(2)}</td>
        </tr>`;
  return withPrintBar(
    fill(
      BILL,
      {
        mawbNo: escapeHtml(summary.mawbNo),
        shipmentDate: escapeHtml(dmy(summary.flightDate)),
        shipmentType: escapeHtml(summary.shipmentType),
        destination: escapeHtml(summary.dest),
        totalPkgs: String(summary.totalPkgs ?? 0),
        actualWt: Number(summary.totalActWt ?? 0).toFixed(2),
        chargeableWt: Number(summary.totalChrgWt ?? 0).toFixed(2),
        nosOfHawb: String(summary.nosHawb ?? 0),
        expenseTbl: rows + total,
      },
      '{',
      '}',
    ),
  );
}
