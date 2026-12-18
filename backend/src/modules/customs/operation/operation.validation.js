import { z } from 'zod';
import { id, isoDate, optionalId, optionalIsoDate, requiredText, text } from '../../../core/validation/index.js';
import {
  BOE_TYPES,
  MAX_DATE_RANGE_DAYS,
  PARAM_SEARCH_FIELDS,
  RECORD_TYPES,
  ROW_DOCUMENTS,
  SHIPMENT_TYPES,
} from './operation.constants.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_MODES = ['date', 'gatepass', 'released'];

export const recordTypeSchema = z.enum(Object.keys(RECORD_TYPES));
export const recordTypeParams = z.object({ recordType: recordTypeSchema });
export const rowParams = recordTypeParams.extend({ id });
export const supportingFileParams = rowParams.extend({ docId: z.string().regex(/^\d{1,19}$/) });
export const documentParams = rowParams.extend({ kind: z.enum(Object.keys(ROW_DOCUMENTS)) });

export const airlineQuery = z.object({ mawb: z.string().trim().max(30).default('') });
export const clientAddressQuery = z.object({ clientId: id });

export const listQuery = z
  .object({
    mode: z.enum(['today', 'date', 'gatepass', 'param', 'pending', 'released']).default('today'),
    from: isoDate.optional(),
    to: isoDate.optional(),
    shipmentType: z.enum(SHIPMENT_TYPES).default('both'),
    boeType: z
      .enum(Object.keys(BOE_TYPES))
      .optional()
      .transform((value) => value || null),
    search: text(100),
    paramField: z.enum(PARAM_SEARCH_FIELDS).optional(),
  })
  .superRefine((query, context) => {
    const issue = (path, message) => context.addIssue({ code: 'custom', path: [path], message });

    if (DATE_MODES.includes(query.mode)) {
      if (!query.from || !query.to) return issue('from', 'From and To dates are required');
      const days = (Date.parse(query.to) - Date.parse(query.from)) / DAY_MS;
      if (days < 0) issue('to', 'To date must be after From date');
      if (days > MAX_DATE_RANGE_DAYS) issue('to', `Pick at most ${MAX_DATE_RANGE_DAYS} days`);
    }
    if (query.mode === 'param' && (query.search?.length ?? 0) < 3) {
      issue('search', 'Type at least 3 characters to search');
    }
  });

export const detailsBody = z.object({
  portCode: text(100),
  jobId: text(100),
  mawbNo: text(100),
  hawbNo: text(100),
  clientId: optionalId,
  clientName: text(500),
  docketNo: text(100),
  shipmentStatus: text(1000),
  igmNo: text(100),
  igmDate: optionalIsoDate,
  fileById: optionalId,
  fileByName: text(500),
  containerNo: text(1000),
});

export const trackParams = rowParams.extend({ source: z.enum(['ldb', 'acmes', 'icegate02', 'icegate09']) });
export const trackQuery = z.object({
  mawbNo: text(100),
  hawbNo: text(100),
  containerNo: text(20),
  portCode: text(100),
});

export const statusBody = z.object({
  statusCounter: z.coerce.number().int().min(0),
  description: z.string().trim().min(2, 'Write the status').max(1000),
  isPriorityPlan: z.boolean().default(false),
});

export const barcodeBody = z.object({
  count: z.coerce.number().int().min(1).max(500),
  airline: requiredText(100, 'Airline'),
  mawbNo: z
    .string()
    .trim()
    .regex(/^\d{3}\w{1,20}$/, 'MAWB must start with the 3 digit airline code'),
  hawbNo: text(100),
  origin: requiredText(60, 'Origin'),
  destination: requiredText(60, 'Destination'),
  packages: text(30),
  weight: text(30),
});

export const manualShipmentBody = z.object({
  portCode: z
    .string()
    .trim()
    .length(6, 'Port code must be 6 characters')
    .transform((value) => value.toUpperCase()),
  beNo: z
    .string()
    .trim()
    .regex(/^\d{1,7}$/, 'BE / SB no: up to 7 digits'),
  beDate: isoDate,
  beType: text(10),
  partyName: requiredText(100, 'Party'),
  partyAddress: requiredText(1000, 'Party address'),
  leoDate: optionalIsoDate,
  invoiceNo: text(100),
  packages: text(100),
  weight: text(100),
  fobValue: text(100),
  mawbNo: requiredText(100, 'MAWB no'),
  hawbNo: text(100),
  origin: text(100),
  destination: text(500),
  jobId: requiredText(100, 'Job no'),
  iec: text(100),
  br: text(100),
  gstin: text(100),
  cbCode: text(100),
  assessableValue: text(100),
  dutyValue: text(100),
  portOfLoading: text(100),
  igmNo: text(100),
  igmDate: optionalIsoDate,
  scheme: text(100),
  reward: text(100),
  description: text(100),
});

// old Expense Open-Close: a BE / SB date range of at most a year
const MAX_EXPENSE_CLOSE_DAYS = 366;
const expenseCloseFields = z.object({
  from: isoDate,
  to: isoDate,
  action: z.enum(['close', 'open']),
});
const checkExpenseCloseRange = (query, context) => {
  const days = (Date.parse(query.to) - Date.parse(query.from)) / DAY_MS;
  if (days < 0) context.addIssue({ code: 'custom', path: ['to'], message: 'To date must be after From date' });
  if (days > MAX_EXPENSE_CLOSE_DAYS) {
    context.addIssue({ code: 'custom', path: ['to'], message: 'Pick at most one year' });
  }
};
export const expenseCloseQuery = expenseCloseFields.superRefine(checkExpenseCloseRange);
export const expenseCloseBody = expenseCloseFields
  .extend({ expected: z.coerce.number().int().min(1, 'Nothing to change in this range') })
  .superRefine(checkExpenseCloseRange);

// ---- job tracker, global search, party summary, ticked rows ----
export const BULK_LIMITS = Object.freeze({ docsZip: 50, challan: 100, labels: 50, money: 500 });

const idList = (max, what) =>
  z.object({
    ids: z
      .array(id)
      .min(1, 'Tick at least one row')
      .max(max, `Tick at most ${max} rows for ${what}`)
      .transform((ids) => [...new Set(ids)]),
  });

export const docsZipBody = idList(BULK_LIMITS.docsZip, 'one zip');
export const challanBody = idList(BULK_LIMITS.challan, 'one print');
export const labelsBody = idList(BULK_LIMITS.labels, 'one label print');
export const moneyBody = idList(BULK_LIMITS.money, 'expense figures');

export const searchQuery = z.object({
  q: z.string().trim().min(3, 'Type at least 3 characters').max(60),
});

export const partyQuery = z.object({
  name: z.string().trim().min(2, 'Pick a party').max(500),
});
