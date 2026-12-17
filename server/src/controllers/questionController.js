import Question from '../models/Question.js';
import Quiz from '../models/Quiz.js';
import Session from '../models/Session.js';
import { AppError, assertObjectId } from '../middleware/validate.js';
import { validateQuestionInput } from '../utils/sanitize.js';
import { serializeQuestion } from './quizController.js';

async function assertEditableQuiz(quizId, teacherId) {
  assertObjectId(quizId, 'quiz ID');
  const quiz = await Quiz.findById(quizId);
  if (!quiz) {
    throw new AppError(404, 'Quiz not found.');
  }
  if (quiz.teacher.toString() !== teacherId.toString()) {
    throw new AppError(403, 'You do not have permission to modify this quiz.');
  }

  if (quiz.status === 'published') {
    const hasSessions = await Session.exists({ quiz: quiz._id });
    if (hasSessions) {
      throw new AppError(
        409,
        'This published quiz already has sessions and cannot be edited. Duplicate it instead.'
      );
    }
  }

  return quiz;
}

async function recalculateQuizStats(quizId) {
  const questions = await Question.find({ quiz: quizId }).select('marks');
  const questionCount = questions.length;
  const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 0), 0);

  await Quiz.updateOne(
    { _id: quizId },
    { $set: { questionCount, totalMarks } }
  );

  return { questionCount, totalMarks };
}

export async function createQuestion(req, res, next) {
  try {
    const quiz = await assertEditableQuiz(req.params.quizId, req.teacher._id);
    const data = validateQuestionInput(req.body, 'manual');

    const currentCount = await Question.countDocuments({ quiz: quiz._id });
    if (currentCount >= 100) {
      throw new AppError(400, 'A quiz cannot exceed 100 questions.');
    }

    const question = await Question.create({
      ...data,
      quiz: quiz._id,
      teacher: req.teacher._id,
      order: currentCount,
    });

    const stats = await recalculateQuizStats(quiz._id);

    return res.status(201).json({
      message: 'Question added.',
      question: serializeQuestion(question),
      ...stats,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createQuestionsBatch(req, res, next) {
  try {
    const quiz = await assertEditableQuiz(req.params.quizId, req.teacher._id);
    const rawItems = Array.isArray(req.body?.questions) ? req.body.questions : null;

    if (!rawItems || rawItems.length === 0) {
      throw new AppError(400, 'Provide at least one question to save.');
    }
    if (rawItems.length > 50) {
      throw new AppError(400, 'Cannot add more than 50 questions in a single batch.');
    }

    const currentCount = await Question.countDocuments({ quiz: quiz._id });
    if (currentCount + rawItems.length > 100) {
      throw new AppError(400, 'Adding these questions would exceed the 100-question limit per quiz.');
    }

    const validated = rawItems.map((item, idx) => {
      try {
        return {
          ...validateQuestionInput(item, item?.source || 'manual'),
          quiz: quiz._id,
          teacher: req.teacher._id,
          order: currentCount + idx,
        };
      } catch (err) {
        throw new AppError(400, `Question ${idx + 1}: ${err.message}`);
      }
    });

    const created = await Question.insertMany(validated);
    const stats = await recalculateQuizStats(quiz._id);

    return res.status(201).json({
      message: `${created.length} question(s) added.`,
      questions: created.map(serializeQuestion),
      ...stats,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateQuestion(req, res, next) {
  try {
    const quiz = await assertEditableQuiz(req.params.quizId, req.teacher._id);
    assertObjectId(req.params.questionId, 'question ID');

    const question = await Question.findOne({ _id: req.params.questionId, quiz: quiz._id });
    if (!question) {
      throw new AppError(404, 'Question not found in this quiz.');
    }

    const data = validateQuestionInput(req.body, question.source);
    question.text = data.text;
    question.options = data.options;
    question.correctAnswer = data.correctAnswer;
    question.marks = data.marks;
    question.difficulty = data.difficulty;
    question.explanation = data.explanation;
    question.source = data.source;
    await question.save();

    const stats = await recalculateQuizStats(quiz._id);

    return res.status(200).json({
      message: 'Question updated.',
      question: serializeQuestion(question),
      ...stats,
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteQuestion(req, res, next) {
  try {
    const quiz = await assertEditableQuiz(req.params.quizId, req.teacher._id);
    assertObjectId(req.params.questionId, 'question ID');

    const existingQuestions = await Question.find({ quiz: quiz._id }).sort({ order: 1, createdAt: 1 });
    const target = existingQuestions.find((q) => q._id.toString() === req.params.questionId);
    if (!target) {
      throw new AppError(404, 'Question not found in this quiz.');
    }

    if (quiz.status === 'published' && existingQuestions.length <= 1) {
      throw new AppError(400, 'A published quiz must have at least one question.');
    }

    await Question.deleteOne({ _id: target._id });

    const remaining = existingQuestions.filter((q) => q._id.toString() !== req.params.questionId);
    if (remaining.length > 0) {
      await Question.bulkWrite(
        remaining.map((q, idx) => ({
          updateOne: {
            filter: { _id: q._id },
            update: { $set: { order: idx } },
          },
        }))
      );
    }

    const stats = await recalculateQuizStats(quiz._id);

    return res.status(200).json({
      message: 'Question removed.',
      ...stats,
    });
  } catch (err) {
    return next(err);
  }
}

export async function reorderQuestions(req, res, next) {
  try {
    const quiz = await assertEditableQuiz(req.params.quizId, req.teacher._id);
    const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : null;

    if (!orderedIds || orderedIds.length === 0) {
      throw new AppError(400, 'orderedIds array is required.');
    }

    const questions = await Question.find({ quiz: quiz._id }).select('_id');
    if (questions.length !== orderedIds.length) {
      throw new AppError(400, 'orderedIds must include every question in the quiz.');
    }

    const existingSet = new Set(questions.map((q) => q._id.toString()));
    const seen = new Set();
    for (const id of orderedIds) {
      assertObjectId(id, 'question ID');
      if (!existingSet.has(id) || seen.has(id)) {
        throw new AppError(400, 'orderedIds contains invalid or duplicate question IDs.');
      }
      seen.add(id);
    }

    await Question.bulkWrite(
      orderedIds.map((id, idx) => ({
        updateOne: {
          filter: { _id: id, quiz: quiz._id },
          update: { $set: { order: idx } },
        },
      }))
    );

    const updated = await Question.find({ quiz: quiz._id }).sort({ order: 1 });
    return res.status(200).json({
      message: 'Question order updated.',
      questions: updated.map(serializeQuestion),
    });
  } catch (err) {
    return next(err);
  }
}
