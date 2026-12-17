import { assertObjectId } from '../middleware/validate.js';
import { getSessionResultsReport } from '../services/scoringService.js';
import { buildResultsCsv } from '../utils/csvExport.js';

export async function getResults(req, res, next) {
  try {
    assertObjectId(req.params.sessionId, 'session ID');
    const report = await getSessionResultsReport(req.params.sessionId, req.teacher._id);
    return res.status(200).json(report);
  } catch (err) {
    return next(err);
  }
}

export async function exportResultsCsv(req, res, next) {
  try {
    assertObjectId(req.params.sessionId, 'session ID');
    const report = await getSessionResultsReport(req.params.sessionId, req.teacher._id);
    const csv = buildResultsCsv(report);
    const safeCode = (report.session?.joinCode || 'session').replace(/[^A-Z0-9_-]/gi, '');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="quiz-results-${safeCode}.csv"`);
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
}
