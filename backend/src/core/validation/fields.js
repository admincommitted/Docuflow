import { z } from 'zod';

export const id = z.coerce.number({ error: 'Must be a number' }).int().positive();
export const optionalId = id
  .optional()
  .nullable()
  .catch(null)
  .transform((value) => value ?? null);

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
export const optionalIsoDate = isoDate
  .optional()
  .nullable()
  .or(z.literal(''))
  .transform((value) => value || null);

/** Optional text: trimmed, empty becomes null. */
export const text = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => value || null);

export const requiredText = (max, label) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max);

/** A JSON string field (multipart forms) checked against a schema. */
export const jsonOf = (schema) =>
  z
    .string()
    .transform((value, context) => {
      try {
        return JSON.parse(value);
      } catch {
        context.addIssue({ code: 'custom', message: 'Not valid JSON' });
        return z.NEVER;
      }
    })
    .pipe(schema);
