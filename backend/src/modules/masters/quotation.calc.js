import { sql } from 'drizzle-orm';
import { beKey } from '../approvals/approvals.sql.js';
import { execObjects } from './common.js';
import { SLAB_ON, fromChargeRow, money, ruleText } from './quotation.rules.js';

// A job's charges from the client's active quotation (old SP getQuotationByBE_SB_No_And_Date +
// calculateApplicableAmountFromQuotationSlab, which stay untouched in the database). Worked out here with the old
// SPs' bugs fixed:
// - a value below the minimum gives the minimum (old min + max rule gave the maximum);
// - a rate or a percent without the minimum flag is still multiplied (old gave the flat amount);
// - "at actual" is the amount paid, also on mandatory lines (old: mandatory lines ignored it);
// - mandatory lines are always there (old dropped them when the job had no unbilled line);
// - a job without a sub-agent matches only cards without one (old matched sub-agent cards too: double lines);
// - one rate card and one shipment row per job (old joined every Email_Configuration row of the BE: double lines);
// - a value between two slabs (150.5 with 1-150 / 151-300) falls in the next slab (old gave 0);
// - tiered slabs count each unit once (old counted one unit too many on a slab starting at 0);
// - only an active card valid on the BE / SB date counts, also for "not in quotation" (old ignored the validity there).

const RECEIPTS = sql`('BILL RECEIPT', 'BULK RECEIPT')`;

// docket NDL/AI/123/26: the part after the first "/" (old SUBSTRING(Docket_No, CHARINDEX('/') + 1, 2))
const DIVISIONS = {
  AI: { type: 'Import', mode: 'Air' },
  AE: { type: 'Export', mode: 'Air' },
  SI: { type: 'Import', mode: 'Sea' },
  SE: { type: 'Export', mode: 'Sea' },
};
export const divisionOf = (docketNo) => {
  const text = String(docketNo || '');
  const slash = text.indexOf('/');
  return slash < 0 ? null : text.slice(slash + 1, slash + 3).toUpperCase();
};

// half away from zero on the decimal figure (0.25% of 16,41,126 = 4,102.815 -> 4,102.82, as SQL rounds it)
const round2 = (value) => {
  const number = Number(value) || 0;
  return Math.round((number + Math.sign(number) * 1e-9) * 100) / 100;
};
const numberOf = (value) => {
  const parsed = Number(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
const textOf = (value) => {
  const trimmed = value == null ? '' : String(value).trim();
  return trimmed || null;
};
const sameText = (a, b) =>
  String(a ?? '')
    .trim()
    .toUpperCase() ===
  String(b ?? '')
    .trim()
    .toUpperCase();
const portsOf = (text) =>
  String(text || '')
    .split(',')
    .map((port) => port.trim().toUpperCase())
    .filter(Boolean);

// shipment value names (quotationMasterCharge.atWhichValue / slab "depends on") -> the shipment's column
const VALUE_COLUMN = {
  chargablewt: 'chargableWT',
  wt: 'WT',
  pkg: 'PKG',
  nosofitem: 'nosOfItem',
  tot_ass_val: 'TOT_ASS_Val',
  total_duty: 'Total_Duty',
};
const VALUE_LABEL = {
  chargableWT: 'chargeable weight',
  WT: 'gross weight',
  PKG: 'packages',
  nosOfItem: 'items',
  TOT_ASS_Val: 'assessable value',
  Total_Duty: 'duty',
};
const columnOf = (name) => VALUE_COLUMN[String(name || '').toLowerCase()] || null;

const figure = (value) => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

function clamp(raw, min, max) {
  if (min != null && raw < min) return { amount: min, limit: `minimum ${money(min)}` };
  if (max != null && raw > max) return { amount: max, limit: `maximum ${money(max)}` };
  return { amount: raw, limit: null };
}

/**
 * Slab amount; slabs sorted by "from". A slab covers the values above the previous slab's "to" up to its own "to"
 * (unitTo -1 = and above); the first slab starts one below its "from" when that is 1 or more (1-150 = 150 units).
 */
export function slabAmount(rows, rule, base, blockSize) {
  const slabs = [...rows].sort((a, b) => a.from - b.from);
  if (!slabs.length || !(base > 0)) return 0;
  const bounds = slabs.map((slab, index) => ({
    ...slab,
    lower: index === 0 ? (slab.from >= 1 ? slab.from - 1 : slab.from) : (slabs[index - 1].to ?? slab.from),
    upper: slab.to,
  }));
  if (rule === 'fixed') {
    const hit = bounds.find((slab) => slab.upper == null || base <= slab.upper);
    return hit && base > hit.lower ? hit.amount : 0;
  }
  const size = Number(blockSize) > 0 ? Number(blockSize) : 1;
  let total = 0;
  for (const slab of bounds) {
    if (base <= slab.lower) break;
    const units = Math.min(base, slab.upper ?? Infinity) - slab.lower;
    if (rule === 'perUnit') total += units * slab.amount;
    else if (rule === 'blockPerUnit') total += Math.ceil(units / size) * slab.amount;
    else if (rule === 'perBlock') total += slab.upper == null ? Math.ceil(units / size) * slab.amount : slab.amount;
  }
  return total;
}

/** One quotation line worked out for the shipment; null amount = no figure (shown as 0). */
function priceLine(line, shipment, paidLines) {
  const valueAt = (name) => {
    const column = columnOf(name);
    return column ? { column, value: numberOf(shipment[column]) } : null;
  };
  switch (line.basis) {
    case 'actual': {
      const paid = paidLines.reduce((sum, row) => sum + numberOf(row.Amount), 0);
      return {
        amount: paid,
        calc: paidLines.length ? `Paid ${money(paid)}` : 'Nothing paid yet for this charge',
      };
    }
    case 'perUnit': {
      const at = valueAt(line.unit);
      if (!at) return { amount: line.amount ?? 0, calc: `${money(line.amount)} flat (no value to multiply)` };
      const { amount, limit } = clamp(at.value * (line.amount ?? 0), line.min, line.max);
      return {
        amount,
        calc: `${figure(at.value)} ${VALUE_LABEL[at.column]} × ${money(line.amount)}${limit ? `; ${limit}` : ''}`,
      };
    }
    case 'percent': {
      const at = valueAt(line.percentOf);
      const raw = at ? (at.value * (line.percent ?? 0)) / 100 : 0;
      const { amount, limit } = clamp(raw, line.min, line.max);
      return {
        amount,
        calc: `${figure(line.percent)}% of ${at ? `${VALUE_LABEL[at.column]} ${figure(at.value)}` : '—'}${limit ? `; ${limit}` : ''}`,
      };
    }
    case 'slab': {
      const column = columnOf(line.slab.on);
      const base = column ? numberOf(shipment[column]) : 0;
      return {
        amount: slabAmount(line.slab.rows, line.slab.rule, base, line.slab.blockSize),
        calc: `${SLAB_ON[line.slab.on] ?? line.slab.on} ${figure(base)}`,
      };
    }
    default:
      return { amount: line.amount ?? 0, calc: 'Flat' };
  }
}

/** A quotationMasterCharge row (+ the card's slab rows) as billing reads it. */
function billingLine(row, slabRows) {
  const base = fromChargeRow(
    row,
    slabRows
      .filter((slab) => slab.quotationMasterChargeId === row.id)
      .map((slab) => ({ unitFrom: slab.unitFrom, unitTo: slab.unitTo, amount: slab.amount })),
  );
  // "at actual" wins over min / max flags left on the line (old Block 2 tested it first)
  return row.isThisActualCharge && !row.isSlab ? { ...base, basis: 'actual', max: null } : base;
}

/** The newest Email_Configuration row of a job, with what the rate card match and the proforma need. */
async function shipmentOf(beNo, beDate) {
  const [row] = await execObjects(sql`
    SELECT TOP 1 e.Email_Configuration_Id, e.Record_Type, e.Docket_No, e.clientId, e.subClientId, e.cargoTypeId,
      e.Port_Code, e.containerType, e.containerSize, e.chargableWT, e.WT, e.PKG, e.nosOfItem, e.TOT_ASS_Val,
      e.Total_Duty, e.Job_Id, e.ImporterExporter_Name, e.ImporterExporter_Address, e.clientName, e.MAWB_NO, e.HAWB_No,
      e.Port_Of_Loading, e.Description, e.BE_Or_SE_No, e.BE_Or_SE_Date, c.cargoTypeName,
      TRY_CONVERT(date, e.BE_Or_SE_Date, 105) AS beDateValue
    FROM Email_Configuration e
    LEFT JOIN cargoType c ON c.id = e.cargoTypeId
    WHERE e.BE_Or_SE_No = ${beKey(beNo)} AND e.BE_Or_SE_Date = ${beKey(beDate)}
    ORDER BY e.Email_Configuration_Id DESC`);
  return row || null;
}

const SPECIFIC = (card) => (card.ports.length ? 4 : 0) + (card.containerType ? 2 : 0) + (card.containerSize ? 1 : 0);

/** The active rate cards that fit the shipment, best fit first. */
async function cardsFor(shipment, division) {
  if (!shipment.clientId || !shipment.cargoTypeId || !shipment.beDateValue) return [];
  const rows = await execObjects(sql`
    SELECT q.id, q.subClientId, q.containerType, q.containerSize, q.shipmentPort,
      CONVERT(varchar(10), q.quotCreated, 120) AS validFrom, CONVERT(varchar(10), q.quotValidUpto, 120) AS validTo
    FROM quotationMaster q
    WHERE q.clientId = ${shipment.clientId} AND q.status = 1 AND q.cargoTypeId = ${shipment.cargoTypeId}
      AND q.shipmentType = ${division.type} AND q.shipmentMode = ${division.mode}
      AND CAST(q.quotCreated AS date) <= ${shipment.beDateValue} AND CAST(q.quotValidUpto AS date) >= ${shipment.beDateValue}
      AND ${shipment.subClientId ? sql`q.subClientId = ${shipment.subClientId}` : sql`q.subClientId IS NULL`}`);
  const port = String(shipment.Port_Code || '')
    .trim()
    .toUpperCase();
  return rows
    .map((row) => ({ ...row, ports: portsOf(row.shipmentPort) }))
    .filter(
      (card) =>
        (!card.ports.length || card.ports.includes(port)) &&
        (!textOf(card.containerType) || sameText(card.containerType, shipment.containerType)) &&
        (!textOf(card.containerSize) || sameText(card.containerSize, shipment.containerSize)),
    )
    .sort((a, b) => SPECIFIC(b) - SPECIFIC(a) || b.validFrom.localeCompare(a.validFrom) || b.id - a.id);
}

const NO_MATCH = {
  noShipment: 'Shipment details not found.',
  noDivision: 'The docket no does not show AI / AE / SI / SE, so no rate card can be matched.',
  noClient: 'The shipment has no client or cargo type filled, so no rate card can be matched.',
  noCard: 'No active rate card of this client fits this shipment on its BE / SB date.',
};

/** Facts printed on the proforma invoice. */
const factsOf = (shipment) => ({
  recordType: textOf(shipment.Record_Type),
  beNo: textOf(shipment.BE_Or_SE_No),
  beDate: textOf(shipment.BE_Or_SE_Date),
  jobId: textOf(shipment.Job_Id),
  docketNo: textOf(shipment.Docket_No),
  party: textOf(shipment.ImporterExporter_Name),
  partyAddress: textOf(shipment.ImporterExporter_Address),
  client: textOf(shipment.clientName),
  mawbNo: textOf(shipment.MAWB_NO),
  hawbNo: textOf(shipment.HAWB_No),
  port: textOf(shipment.Port_Code),
  originPort: textOf(shipment.Port_Of_Loading),
  grossWeight: textOf(shipment.WT),
  chargeableWeight: textOf(shipment.chargableWT),
  packages: textOf(shipment.PKG),
  items: shipment.nosOfItem ?? null,
  assessableValue: textOf(shipment.TOT_ASS_Val),
  duty: textOf(shipment.Total_Duty),
  cargoType: textOf(shipment.cargoTypeName),
  description: textOf(shipment.Description),
});

const withTax = (row) => {
  const amount = round2(row.amount);
  const gst = Number(row.gst) || 0;
  const gstAmount = round2((amount * gst) / 100);
  return { ...row, amount, gst, gstAmount, total: round2(amount + gstAmount) };
};

/**
 * The job's bill lines from its rate card: { card, lines, facts, reason }. Lines: every quotation line that is
 * mandatory or whose charge was paid on the job (at actual: one line per paid expense), then the paid expenses whose
 * charge is not on the card (at the amount paid, no GST), as the old "Quotation" popup listed them.
 */
export async function quotationForJob(beNo, beDate) {
  const shipment = await shipmentOf(beNo, beDate);
  if (!shipment) return { card: null, lines: [], facts: null, reason: NO_MATCH.noShipment };
  const facts = factsOf(shipment);
  const division = DIVISIONS[divisionOf(shipment.Docket_No)];

  const paid = await execObjects(sql`
    SELECT ex.Id, ex.charge_id, ex.Charges, ex.Amount, ex.Narration, ex.isBilled FROM ExpenseDetails ex
    WHERE ex.BE_or_SE_No = ${beKey(beNo)} AND ex.BE_or_SE_Date = ${beKey(beDate)} AND ex.status = '0' AND ex.isValid = 1
      AND ex.isPayed = 1 AND ex.Charges NOT IN ${RECEIPTS}
    ORDER BY ex.Id`);

  let reason = null;
  let cards = [];
  if (!division) reason = NO_MATCH.noDivision;
  else if (!shipment.clientId || !shipment.cargoTypeId) reason = NO_MATCH.noClient;
  else {
    cards = await cardsFor(shipment, division);
    if (!cards.length) reason = NO_MATCH.noCard;
  }
  const card = cards[0] || null;

  const quoteRows = card
    ? await execObjects(sql`SELECT * FROM quotationMasterCharge WHERE quotationMasterId = ${card.id} ORDER BY id`)
    : [];
  const slabRows = quoteRows.some((row) => row.isSlab)
    ? await execObjects(sql`
        SELECT quotationMasterChargeId, unitFrom, unitTo, amount FROM quotationMasterChargeSlab
        WHERE quotationMasterId = ${card.id}`)
    : [];

  const covered = new Set();
  const paidFor = (row) =>
    paid.filter((line) =>
      line.charge_id != null ? line.charge_id === row.chargeId : sameText(line.Charges, row.chargeName),
    );
  const lines = [];
  for (const row of quoteRows) {
    const line = billingLine(row, slabRows);
    const paidLines = paidFor(row);
    paidLines.forEach((paidLine) => covered.add(paidLine.Id));
    if (!line.mandatory && !paidLines.length) continue;
    const common = {
      chargeName: row.chargeName,
      rule: ruleText(line),
      basis: line.basis,
      mandatory: line.mandatory,
      gst: line.gst,
      narration: textOf(row.narration),
      source: 'quotation',
    };
    if (line.basis === 'actual' && paidLines.length > 1) {
      paidLines.forEach((paidLine) =>
        lines.push(
          withTax({
            ...common,
            key: `q${row.id}-e${paidLine.Id}`,
            amount: numberOf(paidLine.Amount),
            calc: `Paid ${money(numberOf(paidLine.Amount))}`,
          }),
        ),
      );
      continue;
    }
    lines.push(withTax({ ...common, key: `q${row.id}`, ...priceLine(line, shipment, paidLines) }));
  }
  for (const paidLine of paid) {
    if (covered.has(paidLine.Id)) continue;
    lines.push(
      withTax({
        key: `e${paidLine.Id}`,
        chargeName: textOf(paidLine.Charges),
        rule: card ? 'Not in the rate card: amount paid' : 'Amount paid',
        basis: 'expense',
        mandatory: false,
        gst: 0,
        narration: textOf(paidLine.Narration),
        source: 'expense',
        amount: numberOf(paidLine.Amount),
        calc: `Paid ${money(numberOf(paidLine.Amount))}`,
      }),
    );
  }

  return {
    card: card && {
      id: card.id,
      validFrom: card.validFrom,
      validTo: card.validTo,
      ports: card.ports,
      otherMatches: cards.length - 1,
    },
    reason,
    facts,
    lines,
  };
}

// ---------- Estimate (Quotation popup): the card's lines priced for typed-in values, the same way as billing ----------
export const ESTIMATE_FIELDS = {
  chargeableWeight: 'chargableWT',
  grossWeight: 'WT',
  packages: 'PKG',
  items: 'nosOfItem',
  assessableValue: 'TOT_ASS_Val',
  duty: 'Total_Duty',
};
const FIELD_OF_COLUMN = Object.fromEntries(Object.entries(ESTIMATE_FIELDS).map(([field, column]) => [column, field]));

const VALUE_NAME = { perUnit: (line) => line.unit, percent: (line) => line.percentOf, slab: (line) => line.slab.on };

/** The card's charge and slab rows, read as billing reads them. */
export async function cardRowsFor(quotationId) {
  const [rows, slabRows] = await Promise.all([
    execObjects(sql`SELECT * FROM quotationMasterCharge WHERE quotationMasterId = ${quotationId} ORDER BY id`),
    execObjects(sql`
      SELECT quotationMasterChargeId, unitFrom, unitTo, amount FROM quotationMasterChargeSlab
      WHERE quotationMasterId = ${quotationId}`),
  ]);
  return { rows, slabRows };
}

/**
 * Prices every line of a card for typed-in values (no job, so "at actual" lines stay out at 0).
 * mode 'mandatory': the "Always" lines plus the line ids in include; 'all': every line.
 * Returns { inputs: the value fields the lines use, lines, totals }, rounded as billing rounds.
 */
export function estimateCard({ rows, slabRows }, { values = {}, mode = 'mandatory', include = [] } = {}) {
  const shipment = Object.fromEntries(
    Object.entries(ESTIMATE_FIELDS).map(([field, column]) => [column, numberOf(values[field])]),
  );
  const extra = new Set(include);
  const used = new Set();
  const lines = rows.map((row) => {
    const line = billingLine(row, slabRows);
    const column = columnOf(VALUE_NAME[line.basis]?.(line));
    if (column) used.add(FIELD_OF_COLUMN[column]);
    const actual = line.basis === 'actual';
    const priced = actual ? { amount: 0, calc: 'At actual' } : priceLine(line, shipment, []);
    const limit = /; (minimum|maximum) /.exec(priced.calc)?.[1];
    const taxed = withTax({ amount: priced.amount, gst: line.gst });
    return {
      id: row.id,
      chargeName: row.chargeName,
      mandatory: line.mandatory,
      included: line.mandatory || mode === 'all' || extra.has(row.id),
      rule: ruleText(line),
      calc: priced.calc,
      amount: taxed.amount,
      gstPct: taxed.gst,
      gstAmount: taxed.gstAmount,
      total: taxed.total,
      note: actual
        ? 'At actual – not included'
        : limit === 'minimum'
          ? 'Min applied'
          : limit === 'maximum'
            ? 'Max applied'
            : null,
    };
  });
  const counted = lines.filter((line) => line.included);
  const subTotal = round2(counted.reduce((sum, line) => sum + line.amount, 0));
  const gst = round2(counted.reduce((sum, line) => sum + line.gstAmount, 0));
  return {
    inputs: Object.keys(ESTIMATE_FIELDS).filter((field) => used.has(field)),
    lines,
    totals: { subTotal, gst, grandTotal: round2(subTotal + gst) },
  };
}
