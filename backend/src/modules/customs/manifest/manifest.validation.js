import { z } from 'zod';
import { id, optionalIsoDate, text } from '../../../core/validation/index.js';

export const idParams = z.object({ id });

export const mawbParams = z.object({
  mawbNo: z.string().trim().min(1, 'MAWB No is required').max(100),
});

const filters = z.object({
  from: optionalIsoDate,
  to: optionalIsoDate,
  search: text(100),
  view: z.enum(['all', 'tp', 'hold']).default('all'),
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

export const holdBody = z.object({
  level: z.enum(['master', 'house']),
  hold: z.boolean(),
});
