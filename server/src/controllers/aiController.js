import Quiz from '../models/Quiz.js';
import Session from '../models/Session.js';
import { AppError, assertObjectId, cleanString } from '../middleware/validate.js';
import { generateQuestionsWithGemini } from '../services/geminiService.js';

const DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

export async function generateQuestions(req, res, next) {
  try {
    const quizId = cleanString(req.body?.quizId);
    const topic = cleanString(req.body?.topic);
    const count = Number(req.body?.count);
    const difficulty = cleanString(req.body?.difficulty || 'medium').toLowerCase();
    const instructions = cleanString(req.body?.instructions);

    assertObjectId(quizId, 'quiz ID');

    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      throw new AppError(404, 'Quiz not found.');
    }
    if (quiz.teacher.toString() !== req.teacher._id.toString()) {
      throw new AppError(403, 'You do not have permission to modify this quiz.');
    }
    if (quiz.status === 'published') {
      const hasSessions = await Session.exists({ quiz: quiz._id });
      if (hasSessions) {
        throw new AppError(
          409,
          'This published quiz already has sessions and cannot be edited. Duplicate it first.'
        );
      }
    }

    if (topic.length < 2 || topic.length > 200) {
      throw new AppError(400, 'Topic must be between 2 and 200 characters.');
    }
    if (!Number.isInteger(count) || count < 1 || count > 15) {
      throw new AppError(400, 'Number of questions must be a whole number between 1 and 15.');
    }
    if (!DIFFICULTIES.has(difficulty)) {
      throw new AppError(400, 'Difficulty must be easy, medium, or hard.');
    }
    if (instructions.length > 500) {
      throw new AppError(400, 'Optional instructions cannot exceed 500 characters.');
    }

    const result = await generateQuestionsWithGemini({
      topic,
      count,
      difficulty,
      instructions,
      subject: quiz.subject,
    });

    return res.status(200).json({
      message: `Generated ${result.questions.length} question(s) for review.`,
      model: result.model,
      questions: result.questions,
    });
  } catch (err) {
    return next(err);
  }
}
