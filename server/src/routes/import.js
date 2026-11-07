import { Router } from 'express';
import { importRequestSchema } from '@tillbook/shared/schemas';
import { badRequest } from '#src/lib/errors.js';
import { requireAuth, requireRole } from '#src/middleware/auth.js';
import { spreadsheetUpload } from '#src/middleware/upload.js';
import { validate } from '#src/middleware/validate.js';
import { auditContext } from '#src/services/activity.service.js';
import * as importer from '#src/services/import.service.js';
import { getSettings } from '#src/services/settings.service.js';

export const importRouter = Router();

importRouter.use(requireAuth, requireRole('admin'));

importRouter.get('/template', async (_req, res) => {
  const { defaultReorderLevel } = await getSettings();
  res
    .set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="tillbook-import-template.xlsx"',
      'Cache-Control': 'no-store',
    })
    .send(importer.buildTemplate({ defaultReorderLevel }));
});

// Step 1: read the file and suggest a column mapping. Nothing is saved.
importRouter.post('/parse', spreadsheetUpload, (req, res) => {
  if (!req.file) throw badRequest('Choose a file to upload.', { file: 'Required' });
  const parsed = importer.parseWorkbook(req.file.buffer, req.file.originalname);
  res.json({ data: { fileName: req.file.originalname, ...parsed } });
});

// Step 2: what would happen to each row. Nothing is saved.
importRouter.post('/preview', validate({ body: importRequestSchema }), async (req, res) => {
  res.json({ data: await importer.previewImport(req.valid.body) });
});

// Step 3: import the valid rows in one transaction.
importRouter.post('/commit', validate({ body: importRequestSchema }), async (req, res) => {
  res.status(201).json({ data: await importer.commitImport(req.valid.body, auditContext(req)) });
});
