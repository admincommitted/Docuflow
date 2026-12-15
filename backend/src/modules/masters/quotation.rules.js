// Quotation (client rate card) charge lines: the one "basis" of the new form <-> the old yes / no columns of
// quotationMasterCharge, which the old billing procedures (getQuotationByBE_SB_No_And_Date,
// calculateApplicableAmountFromQuotationSlab) still read. Values here are the exact strings those procedures test.

export const BASES = ['flat', 'perUnit', 'percent', 'slab', 'actual'];

export const UNITS = {
  chargableWT: { label: 'Chargeable weight', per: 'kg (chargeable weight)' },
  WT: { label: 'Gross weight', per: 'kg (gross weight)' },
  PKG: { label: 'Packages', per: 'package' },
  nosOfItem: { label: 'Items', per: 'item' },
};

export const PERCENT_OF = {
  TOT_ASS_Val: 'assessable value',
  Total_Duty: 'duty',
};

export const SLAB_ON = {
  chargableWt: 'chargeable weight (kg)',
  Wt: 'gross weight (kg)',
  pkg: 'packages',
  nosOfItem: 'items',
  TOT_ASS_Val: 'assessable value (Rs)',
};

// fixed / perUnit = the old "dynamic" slab; perBlock / blockPerUnit = the old "block" slab (needs a block size)
export const SLAB_RULES = {
  fixed: { slabType: 'dynamicSlab', calculation: 'fixed', label: 'amount of the slab the value falls in' },
  perUnit: { slabType: 'dynamicSlab', calculation: 'perUnit', label: 'each unit at its slab rate (tiered)' },
  perBlock: { slabType: 'blockSlab', calculation: 'perBlock', label: 'full slabs at their amount, the last per block' },
  blockPerUnit: { slabType: 'blockSlab', calculation: 'perUnit', label: 'every slab per block' },
};
export const BLOCK_RULES = ['perBlock', 'blockPerUnit'];

// the old screen stored "and above" as -1
export const OPEN_SLAB_TO = -1;

const keyOf = (options, value) =>
  Object.keys(options).find((key) => key.toLowerCase() === String(value ?? '').toLowerCase()) ?? null;

const num = (value) => (value == null ? null : Number(value));
const positiveOrNull = (value) => (value ? Number(value) : null);

/** A new-form line -> the old quotationMasterCharge columns (without the quotation id). */
export function toChargeColumns(line, chargeName) {
  const columns = {
    chargeId: line.chargeId,
    chargeName,
    chargeAmt: 0,
    isAnyMiniAmt: false,
    miniAmt: null,
    isAnyMaxAmt: false,
    maxAmt: null,
    isAnyMiniPer: false,
    miniPer: null,
    miniPerValue: null,
    atWhichValue: null,
    isThisMandCharge: line.mandatory,
    isThisActualCharge: false,
    isSlab: false,
    // the old form sent these defaults on every line, slab or not
    slabType: 'dynamicSlab',
    dynamicSlabDependUpon: 'chargableWt',
    dynamicSlabCalculation: 'perUnit',
    blockSlabDependUpon: null,
    blockSlabRateCalculation: null,
    blockSlabSize: null,
    taxPercentage: line.gst,
    narration: line.narration,
  };
  const max = line.max ?? null;
  switch (line.basis) {
    case 'flat':
      return { ...columns, chargeAmt: line.amount };
    case 'perUnit':
      // the minimum flag is always on: the procedure multiplies the rate only when it is set (min 0 = no minimum)
      return {
        ...columns,
        chargeAmt: line.amount,
        atWhichValue: line.unit,
        isAnyMiniAmt: true,
        miniAmt: line.min ?? 0,
        isAnyMaxAmt: max != null,
        maxAmt: max,
      };
    case 'percent':
      // as the old form: % in miniPer, the minimum in miniPerValue, miniAmt and chargeAmt
      return {
        ...columns,
        chargeAmt: line.min ?? 0,
        atWhichValue: line.percentOf,
        isAnyMiniPer: true,
        miniPer: line.percent,
        isAnyMiniAmt: true,
        miniAmt: line.min ?? 0,
        miniPerValue: line.min ?? 0,
        isAnyMaxAmt: max != null,
        maxAmt: max,
      };
    case 'actual':
      return { ...columns, chargeAmt: line.amount ?? 0, isThisActualCharge: true };
    case 'slab': {
      const rule = SLAB_RULES[line.slab.rule];
      const block = rule.slabType === 'blockSlab';
      return {
        ...columns,
        isSlab: true,
        slabType: rule.slabType,
        dynamicSlabDependUpon: block ? null : line.slab.on,
        dynamicSlabCalculation: block ? null : rule.calculation,
        blockSlabDependUpon: block ? line.slab.on : null,
        blockSlabRateCalculation: block ? rule.calculation : null,
        blockSlabSize: block ? line.slab.blockSize : null,
      };
    }
    default:
      throw new Error(`Unknown basis ${line.basis}`);
  }
}

function slabRuleOf(row) {
  if (String(row.slabType).toLowerCase() === 'blockslab') {
    return String(row.blockSlabRateCalculation).toLowerCase() === 'perunit' ? 'blockPerUnit' : 'perBlock';
  }
  return String(row.dynamicSlabCalculation).toLowerCase() === 'fixed' ? 'fixed' : 'perUnit';
}

/** Old quotationMasterCharge row (+ its slab rows) -> the new-form line. */
export function fromChargeRow(row, slabRows = []) {
  const line = {
    id: row.id,
    chargeId: row.chargeId,
    chargeName: row.chargeName,
    basis: 'flat',
    amount: num(row.chargeAmt),
    unit: null,
    percent: null,
    percentOf: null,
    min: null,
    max: row.isAnyMaxAmt ? num(row.maxAmt) : null,
    mandatory: Boolean(row.isThisMandCharge),
    gst: num(row.taxPercentage) ?? 0,
    narration: row.narration ?? '',
    slab: null,
  };
  if (row.isSlab) {
    const block = String(row.slabType).toLowerCase() === 'blockslab';
    return {
      ...line,
      basis: 'slab',
      amount: null,
      max: null,
      slab: {
        on: keyOf(SLAB_ON, block ? row.blockSlabDependUpon : row.dynamicSlabDependUpon) ?? 'chargableWt',
        rule: slabRuleOf(row),
        blockSize: block ? num(row.blockSlabSize) : null,
        rows: slabRows.map((slab) => ({
          from: num(slab.unitFrom),
          to: Number(slab.unitTo) === OPEN_SLAB_TO ? null : num(slab.unitTo),
          amount: num(slab.amount),
        })),
      },
    };
  }
  if (row.isAnyMiniPer) {
    return {
      ...line,
      basis: 'percent',
      amount: null,
      percent: num(row.miniPer),
      percentOf: keyOf(PERCENT_OF, row.atWhichValue) ?? row.atWhichValue,
      min: row.isAnyMiniAmt ? positiveOrNull(row.miniPerValue ?? row.miniAmt) : null,
    };
  }
  if (row.isThisActualCharge) return { ...line, basis: 'actual', max: null };
  if (row.atWhichValue || row.isAnyMiniAmt || row.isAnyMaxAmt) {
    return {
      ...line,
      basis: 'perUnit',
      unit: keyOf(UNITS, row.atWhichValue) ?? row.atWhichValue,
      min: row.isAnyMiniAmt ? positiveOrNull(row.miniAmt) : null,
    };
  }
  return { ...line, max: null };
}

const money = (value) =>
  `Rs ${Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const figure = (value) => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 4 });

function limits(line) {
  const parts = [line.min != null && `min ${money(line.min)}`, line.max != null && `max ${money(line.max)}`];
  const text = parts.filter(Boolean).join(', ');
  return text ? ` (${text})` : '';
}

/** One line in plain words: "0.36% of assessable value (min Rs 3,328)". */
export function ruleText(line) {
  switch (line.basis) {
    case 'flat':
      return `${money(line.amount)} flat`;
    case 'perUnit':
      return `${money(line.amount)} per ${UNITS[line.unit]?.per ?? line.unit}${limits(line)}`;
    case 'percent':
      return `${figure(line.percent)}% of ${PERCENT_OF[line.percentOf] ?? line.percentOf}${limits(line)}`;
    case 'actual':
      return 'At actual (amount paid)';
    case 'slab':
      return `Slab on ${SLAB_ON[line.slab.on] ?? line.slab.on}: ${SLAB_RULES[line.slab.rule].label}${
        BLOCK_RULES.includes(line.slab.rule) ? `, block of ${figure(line.slab.blockSize)}` : ''
      }`;
    default:
      return '';
  }
}

export const slabRangeText = (slab) =>
  slab.to == null ? `${figure(slab.from)} and above` : `${figure(slab.from)} to ${figure(slab.to)}`;

export { money };
