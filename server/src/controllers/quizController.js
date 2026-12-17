import Answer from '../models/Answer.js';
import Participant from '../models/Participant.js';
import Question from '../models/Question.js';
import Quiz from '../models/Quiz.js';
import Result from '../models/Result.js';
import Session from '../models/Session.js';
import { AppError, assertObjectId } from '../middleware/validate.js';
import { validateQuizInput } from '../utils/sanitize.js';

async function getOwnedQuizOrThrow(quizId, teacherId) {
  assertObjectId(quizId, 'quiz ID');
  const quiz = await Quiz.findById(quizId);
  if (!quiz) {
    throw new AppError(404, 'Quiz not found.');
  }
  if (quiz.teacher.toString() !== teacherId.toString()) {
    throw new AppError(403, 'You do not have permission to access this quiz.');
  }
  return quiz;
}

async function getQuizSessionMeta(quizId) {
  const [sessionCount, activeSession] = await Promise.all([
    Session.countDocuments({ quiz: quizId }),
    Session.findOne({ quiz: quizId, status: { $in: ['waiting', 'live'] } })
      .sort({ createdAt: -1 })
      .select('_id joinCode status'),
  ]);

  return {
    sessionCount,
    hasActiveSession: Boolean(activeSession),
    activeSessionId: activeSession ? activeSession._id.toString() : null,
    activeJoinCode: activeSession ? activeSession.joinCode : null,
    activeSessionStatus: activeSession ? activeSession.status : null,
  };
}

function serializeQuiz(quiz, meta = { sessionCount: 0, hasActiveSession: false }) {
  const isLocked = quiz.status === 'published' && meta.sessionCount > 0;
  return {
    id: quiz._id.toString(),
    title: quiz.title,
    description: quiz.description,
    subject: quiz.subject,
    duration: quiz.duration,
    difficulty: quiz.difficulty,
    status: quiz.status,
    questionCount: quiz.questionCount,
    totalMarks: quiz.totalMarks,
    sessionCount: meta.sessionCount,
    hasActiveSession: meta.hasActiveSession,
    activeSessionId: meta.activeSessionId || null,
    activeJoinCode: meta.activeJoinCode || null,
    activeSessionStatus: meta.activeSessionStatus || null,
    isLocked,
    createdAt: quiz.createdAt,
    updatedAt: quiz.updatedAt,
  };
}

export function serializeQuestion(question) {
  return {
    id: question._id.toString(),
    quiz: question.quiz.toString(),
    order: question.order,
    text: question.text,
    options: question.options,
    correctAnswer: question.correctAnswer,
    marks: question.marks,
    difficulty: question.difficulty,
    explanation: question.explanation,
    source: question.source,
    createdAt: question.createdAt,
    updatedAt: question.updatedAt,
  };
}

export async function listQuizzes(req, res, next) {
  try {
    const quizzes = await Quiz.find({ teacher: req.teacher._id }).sort({ updatedAt: -1 });
    const quizIds = quizzes.map((q) => q._id);

    const sessionAgg =
      quizIds.length > 0
        ? await Session.aggregate([
            { $match: { quiz: { $in: quizIds } } },
            { $sort: { createdAt: -1 } },
            {
              $group: {
                _id: '$quiz',
                sessionCount: { $sum: 1 },
                activeSessions: {
                  $push: {
                    $cond: [
                      { $in: ['$status', ['waiting', 'live']] },
                      { id: '$_id', joinCode: '$joinCode', status: '$status' },
                      '$$REMOVE',
                    ],
                  },
                },
              },
            },
          ])
        : [];

    const metaByQuiz = new Map(
      sessionAgg.map((item) => {
        const latestActive = item.activeSessions?.[0] || null;
        return [
          item._id.toString(),
          {
            sessionCount: item.sessionCount,
            hasActiveSession: Boolean(latestActive),
            activeSessionId: latestActive ? latestActive.id.toString() : null,
            activeJoinCode: latestActive ? latestActive.joinCode : null,
            activeSessionStatus: latestActive ? latestActive.status : null,
          },
        ];
      })
    );

    const result = quizzes.map((quiz) =>
      serializeQuiz(
        quiz,
        metaByQuiz.get(quiz._id.toString()) || { sessionCount: 0, hasActiveSession: false }
      )
    );

    return res.status(200).json({ quizzes: result });
  } catch (err) {
    return next(err);
  }
}

export async function createQuiz(req, res, next) {
  try {
    const data = validateQuizInput(req.body);
    const quiz = await Quiz.create({
      ...data,
      teacher: req.teacher._id,
      status: 'draft',
      questionCount: 0,
      totalMarks: 0,
    });

    return res.status(201).json({
      message: 'Quiz draft created.',
      quiz: serializeQuiz(quiz),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getQuizById(req, res, next) {
  try {
    const quiz = await getOwnedQuizOrThrow(req.params.quizId, req.teacher._id);
    const [questions, meta] = await Promise.all([
      Question.find({ quiz: quiz._id }).sort({ order: 1, createdAt: 1 }),
      getQuizSessionMeta(quiz._id),
    ]);

    return res.status(200).json({
      quiz: serializeQuiz(quiz, meta),
      questions: questions.map(serializeQuestion),
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateQuiz(req, res, next) {
  try {
    const quiz = await getOwnedQuizOrThrow(req.params.quizId, req.teacher._id);
    const meta = await getQuizSessionMeta(quiz._id);

    if (quiz.status === 'published' && meta.sessionCount > 0) {
      throw new AppError(
        409,
        'This published quiz already has sessions and cannot be edited. Duplicate it instead.'
      );
    }

    const data = validateQuizInput(req.body);
    quiz.title = data.title;
    quiz.description = data.description;
    quiz.subject = data.subject;
    quiz.duration = data.duration;
    quiz.difficulty = data.difficulty;
    await quiz.save();

    return res.status(200).json({
      message: 'Quiz updated.',
      quiz: serializeQuiz(quiz, meta),
    });
  } catch (err) {
    return next(err);
  }
}

export async function publishQuiz(req, res, next) {
  try {
    const quiz = await getOwnedQuizOrThrow(req.params.quizId, req.teacher._id);
    const meta = await getQuizSessionMeta(quiz._id);

    if (quiz.status === 'published' && meta.sessionCount > 0) {
      throw new AppError(
        409,
        'This published quiz already has sessions and cannot be modified. Duplicate it instead.'
      );
    }

    const questionCount = await Question.countDocuments({ quiz: quiz._id });
    if (questionCount < 1) {
      throw new AppError(400, 'Add at least one question before publishing this quiz.');
    }

    quiz.status = 'published';
    await quiz.save();

    return res.status(200).json({
      message: 'Quiz published successfully.',
      quiz: serializeQuiz(quiz, meta),
    });
  } catch (err) {
    return next(err);
  }
}

export async function duplicateQuiz(req, res, next) {
  try {
    const sourceQuiz = await getOwnedQuizOrThrow(req.params.quizId, req.teacher._id);
    const sourceQuestions = await Question.find({ quiz: sourceQuiz._id }).sort({ order: 1, createdAt: 1 });

    const suffix = ' (Copy)';
    const baseTitle = sourceQuiz.title.slice(0, 160 - suffix.length);
    const newQuiz = await Quiz.create({
      teacher: req.teacher._id,
      title: `${baseTitle}${suffix}`,
      description: sourceQuiz.description,
      subject: sourceQuiz.subject,
      duration: sourceQuiz.duration,
      difficulty: sourceQuiz.difficulty,
      status: 'draft',
      questionCount: sourceQuestions.length,
      totalMarks: sourceQuestions.reduce((sum, q) => sum + (q.marks || 0), 0),
    });

    let newQuestions = [];
    if (sourceQuestions.length > 0) {
      const docs = sourceQuestions.map((q, index) => ({
        quiz: newQuiz._id,
        teacher: req.teacher._id,
        order: index,
        text: q.text,
        options: {
          A: q.options.A,
          B: q.options.B,
          C: q.options.C,
          D: q.options.D,
        },
        correctAnswer: q.correctAnswer,
        marks: q.marks,
        difficulty: q.difficulty,
        explanation: q.explanation,
        source: q.source,
      }));
      newQuestions = await Question.insertMany(docs);
    }

    return res.status(201).json({
      message: 'Quiz duplicated as a new draft.',
      quiz: serializeQuiz(newQuiz),
      questions: newQuestions.map(serializeQuestion),
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteQuiz(req, res, next) {
  try {
    const quiz = await getOwnedQuizOrThrow(req.params.quizId, req.teacher._id);
    const meta = await getQuizSessionMeta(quiz._id);

    if (meta.hasActiveSession) {
      throw new AppError(
        409,
        'Cannot delete a quiz that has an active waiting or live session.'
      );
    }

    const [sessions, questions] = await Promise.all([
      Session.find({ quiz: quiz._id }).select('_id'),
      Question.find({ quiz: quiz._id }).select('_id'),
    ]);
    const sessionIds = sessions.map((s) => s._id);
    const questionIds = questions.map((q) => q._id);

    const answerConditions = [];
    if (sessionIds.length > 0) answerConditions.push({ session: { $in: sessionIds } });
    if (questionIds.length > 0) answerConditions.push({ question: { $in: questionIds } });

    const resultConditions = [{ quiz: quiz._id }];
    if (sessionIds.length > 0) resultConditions.push({ session: { $in: sessionIds } });

    await Promise.all([
      answerConditions.length > 0
        ? Answer.deleteMany({ $or: answerConditions })
        : Promise.resolve(),
      sessionIds.length > 0
        ? Participant.deleteMany({ session: { $in: sessionIds } })
        : Promise.resolve(),
      Result.deleteMany({ $or: resultConditions }),
      Session.deleteMany({ quiz: quiz._id }),
      Question.deleteMany({ quiz: quiz._id }),
      Quiz.deleteOne({ _id: quiz._id }),
    ]);

    return res.status(200).json({
      message: 'Quiz and all its questions, options, answers, explanations, sessions, and results were deleted.',
    });
  } catch (err) {
    return next(err);
  }
}
