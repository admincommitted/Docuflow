import { z } from 'zod';
import { id, isoDate, optionalId, optionalIsoDate, text } from '../../core/validation/index.js';
import { BASES, PERCENT_OF, SLAB_ON, SLAB_RULES, UNITS } from './quotation.rules.js';

// Shapes only; the rules of each basis (what must be filled, slab order, overlap) are checked in the service so the
// messages can name the line.

const amount = z.coerce.number({ error: 'Must be a number' }).min(0, 'Cannot be below 0').max(1e12);
const optionalAmount = z.preprocess((value) => (value === '' || value == null ? null : value), amount.nullable());
const optionalKey = (keys) =>
  z.preprocess((value) => (value === '' || value == null ? null : value), z.enum(keys).nullable());

const slabRow = z.object({
  from: amount,
  to: optionalAmount,
  amount,
});

const lineBody = z.object({
  chargeId: id,
  basis: z.enum(BASES, { error: 'Pick the basis' }),
  amount: optionalAmount,
  unit: optionalKey(Object.keys(UNITS)),
  percent: optionalAmount,
  percentOf: optionalKey(Object.keys(PERCENT_OF)),
  min: optionalAmount,
  max: optionalAmount,
  mandatory: z.boolean().default(false),
  gst: z.coerce.number({ error: 'GST % must be a number' }).min(0, 'GST % is 0 to 100').max(100, 'GST % is 0 to 100'),
  narration: text(500),
  slab: z
    .object({
      on: optionalKey(Object.keys(SLAB_ON)),
      rule: optionalKey(Object.keys(SLAB_RULES)),
      blockSize: z.preprocess(
        (value) => (value === '' || value == null ? null : value),
        z.coerce.number().int().nullable(),
      ),
      rows: z.array(slabRow).max(50).default([]),
    })
    .nullish()
    .transform((value) => value ?? null),
});

const portCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{3,10}$/, 'Port code is not valid');

export const quotationBody = z.object({
  clientId: id,
  subClientId: optionalId,
  type: z.enum(['Import', 'Export'], { error: 'Pick Import or Export' }),
  mode: z.enum(['Air', 'Sea'], { error: 'Pick Air or Sea' }),
  cargoTypeId: id,
  ports: z.array(portCode).max(50).default([]),
  validFrom: isoDate,
  validTo: isoDate,
  containerType: optionalKey(['FCL', 'LCL']),
  containerSize: optionalKey(['20', '40']),
  lines: z.array(lineBody).min(1, 'Add at least one charge line').max(100),
});

export const quotationListQuery = z.object({
  clientId: optionalId,
  type: optionalKey(['Import', 'Export']),
  mode: optionalKey(['Air', 'Sea']),
  status: z.enum(['active', 'inactive', 'all']).default('active'),
  validOn: optionalIsoDate,
  expiry: optionalKey(['expiring', 'expired']),
  search: text(100),
});

export const EXPIRING_DAYS = 15;

const estimateValue = z.preprocess(
  (value) => (value === '' || value == null ? 0 : value),
  z.coerce.number({ error: 'Must be a number' }).min(0, 'Cannot be below 0').max(1e12),
);

export const estimateBody = z.object({
  values: z
    .object({
      chargeableWeight: estimateValue,
      grossWeight: estimateValue,
      packages: estimateValue,
      items: estimateValue,
      assessableValue: estimateValue,
      duty: estimateValue,
    })
    .partial()
    .default({}),
  mode: z.enum(['mandatory', 'all']).default('mandatory'),
  include: z.array(id).max(200).default([]),
});

export const renewBody = z.object({
  validFrom: isoDate,
  validTo: isoDate,
  disableOld: z.boolean().default(true),
});
