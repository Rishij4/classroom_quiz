import { Router } from 'express';
import { generateQuestions } from '../controllers/aiController.js';
import { requireTeacherAuth } from '../middleware/auth.js';
import { geminiLimiter } from '../middleware/rateLimiters.js';

const router = Router();

router.post('/generate-questions', requireTeacherAuth, geminiLimiter, generateQuestions);

export default router;
