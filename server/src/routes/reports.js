import { Router } from 'express';
import { z } from 'zod';
import { dayCount, safeTimeZone } from '#src/lib/time.js';
import { requireAuth, requireRole } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { productReportWorkbook, salesReportWorkbook } from '#src/services/export.service.js';
import { dashboard, productReport, salesReport } from '#src/services/reports.service.js';

export const reportsRouter = Router();
export const dashboardRouter = Router();

const MAX_DAYS = 731;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// The reader's time zone decides which day a sale belongs to. Unknown zones fall back to UTC.
const tz = z
  .string()
  .max(64)
  .optional()
  .transform((v) => safeTimeZone(v) ?? 'UTC');

const range = {
  from: z.iso.date('Use a date like 2026-11-01'),
  to: z.iso.date('Use a date like 2026-11-30'),
  tz,
};
const checkRange = (value, ctx) => {
  if (value.to < value.from) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: 'The end date is before the start' });
  } else if (dayCount(value.from, value.to) > MAX_DAYS) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: 'Choose two years or less' });
  }
};

const salesQuery = z
  .object({ ...range, unit: z.enum(['day', 'month']).default('day') })
  .superRefine(checkRange);

const PRODUCT_SORTS = ['name', 'quantity', 'netSales', 'profit', 'margin', 'returned'];
const productsQuery = z
  .object({
    ...range,
    sort: z.enum(PRODUCT_SORTS.flatMap((s) => [s, `-${s}`])).default('-netSales'),
  })
  .superRefine(checkRange);

function sendXlsx(res, filename, buffer) {
  res
    .set({
      'Content-Type': XLSX,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
      'Cache-Control': 'private, no-store',
    })
    .send(buffer);
}

reportsRouter.use(requireAuth, requireRole('admin'));

reportsRouter.get('/sales', validate({ query: salesQuery }), async (req, res) => {
  res.json({ data: await salesReport(req.valid.query) });
});

reportsRouter.get('/sales.xlsx', validate({ query: salesQuery }), async (req, res) => {
  const report = await salesReport(req.valid.query);
  sendXlsx(res, `sales-${report.from}-to-${report.to}.xlsx`, await salesReportWorkbook(report));
});

reportsRouter.get('/products', validate({ query: productsQuery }), async (req, res) => {
  res.json({ data: await productReport(req.valid.query) });
});

reportsRouter.get('/products.xlsx', validate({ query: productsQuery }), async (req, res) => {
  const report = await productReport(req.valid.query);
  sendXlsx(
    res,
    `products-${report.from}-to-${report.to}.xlsx`,
    await productReportWorkbook(report),
  );
});

dashboardRouter.use(requireAuth, requireRole('admin'));

dashboardRouter.get('/', validate({ query: z.object({ tz }) }), async (req, res) => {
  res.set('Cache-Control', 'no-store').json({ data: await dashboard(req.valid.query) });
});
