import { z } from 'zod';
import { id, isoDate, jsonOf, optionalId, text } from '../../../core/validation/index.js';

const decimal = /^\d+(\.\d{1,2})?$/;

export const fileParams = z.object({ recordType: z.enum(['import', 'export', 'console']), id });
export const consoleFileParams = z.object({ id });
export const lineParams = fileParams.extend({ expenseId: id });
export const receiptQuery = z.object({ which: z.enum(['receipt', 'account']).default('receipt') });

const expenseLine = z.object({
  chargeId: z.coerce.number().int().positive({ message: 'Pick the charge' }),
  amount: z.string().trim().regex(decimal, 'Amount must be a number (up to 2 decimals)'),
  paymode: z.enum(['Receipted', 'Non-Receipted']),
  date: isoDate,
  narration: z.string().trim().max(1000).default('N/A'),
  directorApproval: z.boolean().default(false),
  expenseById: optionalId,
  docketNo: text(100),
  cargoTypeId: optionalId,
  clientId: optionalId,
  clientName: text(500),
  subClientId: optionalId,
  subClientName: text(500),
  chargableWT: z
    .string()
    .trim()
    .regex(/^(\d+(\.\d{1,2})?)?$/, 'Chargeable weight must be a number (up to 2 decimals)')
    .nullish()
    .transform((value) => value || null),
  containerType: z
    .enum(['LCL', 'FCL', ''])
    .nullish()
    .transform((value) => value || null),
  containerSize: z
    .enum(['20', '40', ''])
    .nullish()
    .transform((value) => value || null),
  nosOfContainer: text(20),
  containerNo: text(1000),
  clearanceType: text(50),
  fileById: optionalId,
  fileByName: text(500),
});

// a change to a line already saved (wrong amount, wrong receipt): the charge only while the line is not sent yet
const lineChange = z.object({
  chargeId: z.coerce.number().int().positive().nullish(),
  amount: z.string().trim().regex(decimal, 'Amount must be a number (up to 2 decimals)'),
  paymode: z.enum(['Receipted', 'Non-Receipted']),
  date: isoDate,
  narration: z.string().trim().max(1000).default('N/A'),
});
/** multipart: "line" holds the changes as JSON, "file" a new receipt (optional: the old one stays) */
export const editLineBody = z.object({ line: jsonOf(lineChange) });

/** multipart: field "line" holds the expense line as JSON, "file" the receipt */
export const addLineBody = z.object({ line: jsonOf(expenseLine) });
export const approvalBody = z.object({ docketNo: text(100) });

// a console line (old ExpFormConsole): charge, amount and pay mode; the receipt comes as "file"
const consoleLine = z.object({
  chargeId: z.coerce.number().int().positive({ message: 'Pick the charge' }),
  amount: z.string().trim().regex(decimal, 'Amount must be a number (up to 2 decimals)'),
  paymode: z.enum(['Receipted', 'Non-Receipted']),
});
export const addConsoleLineBody = z.object({ line: jsonOf(consoleLine) });
