import { Router } from 'express';
import { exportResultsCsv, getResults } from '../controllers/resultsController.js';
import { requireTeacherAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireTeacherAuth);

router.get('/sessions/:sessionId', getResults);
router.get('/sessions/:sessionId/export', exportResultsCsv);

export default router;
