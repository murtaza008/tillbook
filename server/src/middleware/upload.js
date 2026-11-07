import multer from 'multer';
import { badRequest } from '#src/lib/errors.js';

const SPREADSHEET = /\.(xlsx|xls|csv)$/i;

/** One spreadsheet in memory (never written to disk), up to 2 MB. */
export const spreadsheetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, done) => {
    if (SPREADSHEET.test(file.originalname)) done(null, true);
    else
      done(
        badRequest('Upload an Excel (.xlsx, .xls) or CSV file.', { file: 'Unsupported file type' }),
      );
  },
}).single('file');
