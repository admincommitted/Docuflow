import { z } from 'zod';
import { id, isoDate, optionalIsoDate, requiredText, text } from '../../../core/validation/index.js';

export const idParams = z.object({ id });

const filters = z.object({
  status: z.enum(['open', 'released']).default('open'),
  from: optionalIsoDate,
  to: optionalIsoDate,
  search: text(100),
});
const datesInOrder = [
  (query) => !query.from || !query.to || query.from <= query.to,
  { path: ['from'], message: 'From date must be before To date' },
];

export const listQuery = filters
  .extend({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(50),
  })
  .refine(...datesInOrder);

export const reportQuery = filters.refine(...datesInOrder);

const decimal = /^(\d+(\.\d{1,3})?)?$/;

// old Console Registration (consoleBEOForm) without the Import / Export select (always Import)
export const consoleBody = z.object({
  shipmentDate: isoDate.optional(),
  docketNo: requiredText(100, 'Docket No'),
  clientId: z.coerce.number({ error: 'Pick the party' }).int().positive('Pick the party'),
  subClientName: text(200),
  flightNo: requiredText(200, 'Flight No'),
  flightDate: isoDate,
  igmNo: requiredText(200, 'IGM No'),
  igmDate: isoDate,
  origin: requiredText(200, 'Origin'),
  destination: requiredText(200, 'Destination'),
  mawbNo: requiredText(200, 'MAWB No'),
  quantityHawb: z
    .string({ error: 'Quantity of HAWB is required' })
    .trim()
    .regex(/^\d{1,6}$/, 'Quantity of HAWB must be a whole number'),
  hawbNo: text(200),
  chargableWT: z
    .string()
    .trim()
    .regex(decimal, 'Chargeable WT must be a number')
    .nullish()
    .transform((value) => value || null),
  containerType: z
    .enum(['L C L', 'F C L', ''])
    .nullish()
    .transform((value) => value || null),
  containerSize: z
    .enum(['20"', '40"', ''])
    .nullish()
    .transform((value) => value || null),
  nosOfContainer: text(100),
  containerNo: text(4000),
});
