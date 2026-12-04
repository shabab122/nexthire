import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { hiringReport, reportCsv } from '../lib/analytics.js';
export const analyticsRouter = Router();
analyticsRouter.use(requireAuth, requireRole(['recruiter', 'admin']));
analyticsRouter.get('/', async (req, res) => res.json(await hiringReport(req.user, req.query)));
analyticsRouter.get('/export', async (req, res) => {
  const report = await hiringReport(req.user, req.query);
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="nexthire-hiring-report.csv"',
  });
  res.send(reportCsv(report));
});
