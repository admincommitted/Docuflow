import { z } from 'zod';
import { id, requiredText, text } from '../../core/validation/index.js';

export const idParams = z.object({ id });
export const activeBody = z.object({ active: z.boolean() });
export const statusStepsQuery = z.object({ recordType: z.enum(['Import', 'Export']).default('Import') });

export const chargeBody = z.object({
  name: requiredText(100, 'Charge name'),
  subName: text(100),
  subHead: text(100),
  approveByDirector: z.boolean().default(false),
  directToBill: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const cargoTypeBody = z.object({
  name: requiredText(100, 'Cargo type'),
  active: z.boolean().default(true),
});

export const statusStepBody = z.object({
  recordType: z.enum(['Import', 'Export']),
  step: z.coerce.number().int().min(1).max(999),
  description: requiredText(500, 'Status text').refine(
    (value) => !value.includes(','),
    'Status text cannot have a comma',
  ),
  sectionStep: z.coerce
    .number()
    .int()
    .min(0)
    .max(999)
    .nullish()
    .transform((value) => value ?? null),
  section: text(50),
  active: z.boolean().default(true),
});
