import { Router } from 'express';
import {
  cancelWaitingSession,
  createSession,
  endSession,
  getStudentSessionState,
  getTeacherSession,
  joinSession,
  listTeacherSessions,
  nextQuestion,
  removeStudent,
  skipWaiting,
  startSession,
  submitAnswer,
} from '../controllers/sessionController.js';
import { requireStudentAuth, requireTeacherAuth } from '../middleware/auth.js';
import { joinLimiter } from '../middleware/rateLimiters.js';

const router = Router();

// Student endpoints
router.post('/join', joinLimiter, joinSession);
router.get('/student/state', requireStudentAuth, getStudentSessionState);
router.post('/student/answer', requireStudentAuth, submitAnswer);

// Teacher endpoints
router.get('/', requireTeacherAuth, listTeacherSessions);
router.post('/', requireTeacherAuth, createSession);
router.get('/:sessionId', requireTeacherAuth, getTeacherSession);
router.delete('/:sessionId', requireTeacherAuth, cancelWaitingSession);
router.post('/:sessionId/start', requireTeacherAuth, startSession);
router.post('/:sessionId/next', requireTeacherAuth, nextQuestion);
router.post('/:sessionId/end', requireTeacherAuth, endSession);
router.post('/:sessionId/skip-waiting', requireTeacherAuth, skipWaiting);
router.post('/:sessionId/participants/:participantId/remove', requireTeacherAuth, removeStudent);

export default router;
