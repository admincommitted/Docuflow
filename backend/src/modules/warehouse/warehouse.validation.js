import { z } from 'zod';
import { id, isoDate, requiredText, text } from '../../core/validation/index.js';

export const SUPPLY_MODES = ['Air Import', 'Sea Import', 'Air Export', 'Sea Export'];
export const TRANSPORT_MODES = ['Transporter', 'Own Vehicle'];
export const REPORT_TYPES = ['All', 'Inward', 'Outward'];

// datetime-local from the browser ('yyyy-MM-ddTHH:mm[:ss]'), kept as IST wall-clock text 'yyyy-MM-dd HH:mm:ss'
const dateTime = (label) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/, `${label} is required (yyyy-MM-dd HH:mm)`)
    .transform((value) => `${value.replace('T', ' ').slice(0, 16)}:00`)
    .refine((value) => !Number.isNaN(Date.parse(value.replace(' ', 'T'))), `${label} is not a valid date`);

const mobile = z
  .string({ error: 'Driver mobile is required' })
  .trim()
  .transform((value) => value.replace(/[\s-]/g, ''))
  .refine((value) => /^\+?\d{10,13}$/.test(value), 'Driver mobile must be a 10 digit number');

const boxes = z.coerce
  .number({ error: 'No. of boxes must be a number' })
  .int('No. of boxes must be a whole number')
  .min(1, 'No. of boxes must be at least 1')
  .max(100000, 'No. of boxes is too large')
  .transform(String);

const transport = {
  modeTransport: z.enum(TRANSPORT_MODES, { error: 'Pick the mode of transport' }),
  transporterName: text(100),
  vehicleNo: requiredText(100, 'Vehicle no'),
  driverName: requiredText(100, 'Driver name'),
  driverMob: mobile,
  nosBox: boxes,
  description: text(4000),
  remark: text(4000),
};

const transporterRequired = (body, context) => {
  if (body.modeTransport === 'Transporter' && !body.transporterName) {
    context.addIssue({ code: 'custom', path: ['transporterName'], message: 'Transporter name is required' });
  }
};

const stockInFields = {
  supplyMode: z.enum(SUPPLY_MODES, { error: 'Pick the supply mode' }),
  consigneeShipper: requiredText(100, 'Consignee / shipper name'),
  agentName: requiredText(100, 'Agent name'),
  ...transport,
  inDateTime: dateTime('In date-time'),
};

export const stockInBody = z.object({ shipmentId: id, ...stockInFields }).superRefine(transporterRequired);

export const manualStockInBody = z.object(stockInFields).superRefine(transporterRequired);

export const stockOutBody = z
  .object({
    supplyMode: z
      .enum([...SUPPLY_MODES, ''])
      .optional()
      .transform((value) => value || null),
    ...transport,
    outDateTime: dateTime('Out date-time'),
  })
  .superRefine(transporterRequired);

// beDate may be left out: the BE / SB no alone finds its newest shipment
export const shipmentQuery = z.object({
  beNo: requiredText(100, 'BE / SB no'),
  beDate: isoDate.optional(),
});

export const linkBody = z.object({
  beNo: requiredText(100, 'BE / SB no'),
  beDate: isoDate,
  shipmentId: id.optional().nullable(),
});

export const idParams = z.object({ id });

const paging = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(200).default(25),
  search: text(100),
};

// from / to (in date) are optional and only used when there is no search: a search finds the entry whatever its date
export const itemsQuery = z
  .object({ ...paging, from: isoDate.optional(), to: isoDate.optional() })
  .refine((query) => !query.from || !query.to || query.from <= query.to, { message: 'From date is after the to date', path: ['from'] });

const reportFilters = {
  from: isoDate,
  to: isoDate,
  type: z.enum(REPORT_TYPES).default('All'),
  search: text(100),
};
const fromBeforeTo = [(query) => query.from <= query.to, { message: 'From date is after the to date', path: ['from'] }];

export const reportQuery = z.object({ ...paging, ...reportFilters }).refine(...fromBeforeTo);
export const exportQuery = z.object(reportFilters).refine(...fromBeforeTo);

export const fileQuery = z.object({ path: requiredText(1000, 'File path') });
