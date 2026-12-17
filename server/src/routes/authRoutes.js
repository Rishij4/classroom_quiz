import { Router } from 'express';
import { getMe, login, register } from '../controllers/authController.js';
import { requireTeacherAuth } from '../middleware/auth.js';
import { loginLimiter } from '../middleware/rateLimiters.js';

const router = Router();

router.post('/register', loginLimiter, register);
router.post('/login', loginLimiter, login);
router.get('/me', requireTeacherAuth, getMe);

export default router;
