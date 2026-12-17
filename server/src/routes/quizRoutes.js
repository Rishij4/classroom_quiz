import { Router } from 'express';
import {
  createQuiz,
  deleteQuiz,
  duplicateQuiz,
  getQuizById,
  listQuizzes,
  publishQuiz,
  updateQuiz,
} from '../controllers/quizController.js';
import {
  createQuestion,
  createQuestionsBatch,
  deleteQuestion,
  reorderQuestions,
  updateQuestion,
} from '../controllers/questionController.js';
import { requireTeacherAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireTeacherAuth);

router.get('/', listQuizzes);
router.post('/', createQuiz);
router.get('/:quizId', getQuizById);
router.put('/:quizId', updateQuiz);
router.patch('/:quizId/publish', publishQuiz);
router.post('/:quizId/duplicate', duplicateQuiz);
router.delete('/:quizId', deleteQuiz);

router.post('/:quizId/questions', createQuestion);
router.post('/:quizId/questions/batch', createQuestionsBatch);
router.patch('/:quizId/questions/reorder', reorderQuestions);
router.put('/:quizId/questions/:questionId', updateQuestion);
router.delete('/:quizId/questions/:questionId', deleteQuestion);

export default router;
