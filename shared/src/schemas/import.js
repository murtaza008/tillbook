import { z } from 'zod';
import { IMPORT_FIELD_KEYS, IMPORT_FIELDS } from '../import.js';

export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_MAX_COLUMNS = 50;

const cell = z.union([z.string().max(500), z.number(), z.boolean(), z.null()]);

/** Body for /import/preview and /import/commit: the parsed rows plus the user's choices. */
export const importRequestSchema = z
  .object({
    fileName: z.string().max(200).default(''),
    mapping: z.partialRecord(
      z.enum(IMPORT_FIELD_KEYS),
      z
        .number()
        .int()
        .min(0)
        .max(IMPORT_MAX_COLUMNS - 1),
    ),
    mode: z.enum(['create', 'upsert']).default('create'),
    quantityMode: z.enum(['set', 'add']).default('set'),
    rows: z
      .array(
        z.object({
          row: z.number().int().min(1),
          cells: z.array(cell).max(IMPORT_MAX_COLUMNS),
        }),
      )
      .min(1, 'The file has no product rows')
      .max(IMPORT_MAX_ROWS, `Import at most ${IMPORT_MAX_ROWS} rows at a time`),
  })
  .superRefine((value, ctx) => {
    const missing = IMPORT_FIELDS.filter((f) => f.required && value.mapping[f.key] === undefined);
    if (missing.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['mapping'],
        message: `Choose a column for ${missing.map((f) => f.label).join(', ')}`,
      });
    }
    const columns = Object.values(value.mapping);
    if (new Set(columns).size !== columns.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['mapping'],
        message: 'Each column can be used for one field only',
      });
    }
  });
