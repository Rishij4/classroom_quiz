import Participant from '../models/Participant.js';
import Question from '../models/Question.js';
import Quiz from '../models/Quiz.js';
import Session from '../models/Session.js';
import { AppError, assertObjectId, cleanString } from '../middleware/validate.js';
import {
  advanceToNextQuestion,
  buildStudentSessionSnapshot,
  buildTeacherSessionSnapshot,
  emitTeacherUpdate,
  endLiveSession,
  removeParticipantFromSession,
  skipWaitingForCurrentQuestion,
  startLiveSession,
  submitStudentAnswer,
} from '../services/liveSessionService.js';
import {
  generateParticipantToken,
  generateUniqueJoinCode,
  hashParticipantToken,
} from '../utils/joinCode.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function isOlderThanOneDay(dateValue) {
  return dateValue ? Date.now() - new Date(dateValue).getTime() > ONE_DAY_MS : false;
}

function serializeSessionSummary(session, quiz, participantCount = 0) {
  return {
    id: session._id.toString(),
    joinCode: session.joinCode,
    status: session.status,
    currentQuestionIndex: session.currentQuestionIndex,
    totalQuestions: session.totalQuestions,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    createdAt: session.createdAt,
    participantCount,
    quiz: quiz
      ? {
          id: quiz._id.toString(),
          title: quiz.title,
          subject: quiz.subject,
          difficulty: quiz.difficulty,
          duration: quiz.duration,
          totalMarks: quiz.totalMarks,
        }
      : null,
  };
}

export async function createSession(req, res, next) {
  try {
    const quizId = cleanString(req.body?.quizId);
    assertObjectId(quizId, 'quiz ID');

    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      throw new AppError(404, 'Quiz not found.');
    }
    if (quiz.teacher.toString() !== req.teacher._id.toString()) {
      throw new AppError(403, 'You do not have permission to run this quiz.');
    }
    if (quiz.status !== 'published') {
      throw new AppError(400, 'Publish the quiz before opening a live session.');
    }

    const questions = await Question.find({ quiz: quiz._id })
      .sort({ order: 1, createdAt: 1 })
      .select('_id');

    if (questions.length === 0) {
      throw new AppError(400, 'Quiz must have at least one question to start a session.');
    }

    // Reuse an already active (waiting or live) session created within the last 24 hours
    const existingActive = await Session.findOne({
      quiz: quiz._id,
      teacher: req.teacher._id,
      status: { $in: ['waiting', 'live'] },
      createdAt: { $gte: new Date(Date.now() - ONE_DAY_MS) },
    }).sort({ createdAt: -1 });

    if (existingActive) {
      const activeCount = await Participant.countDocuments({
        session: existingActive._id,
        removed: false,
      });
      return res.status(200).json({
        message: 'Resumed existing active session.',
        reused: true,
        session: serializeSessionSummary(existingActive, quiz, activeCount),
      });
    }

    const joinCode = await generateUniqueJoinCode();

    const session = await Session.create({
      quiz: quiz._id,
      teacher: req.teacher._id,
      joinCode,
      status: 'waiting',
      currentQuestionIndex: 0,
      questionOrder: questions.map((q) => q._id),
      totalQuestions: questions.length,
    });

    return res.status(201).json({
      message: 'Live session room opened.',
      session: serializeSessionSummary(session, quiz, 0),
    });
  } catch (err) {
    return next(err);
  }
}

export async function listTeacherSessions(req, res, next) {
  try {
    const sessions = await Session.find({ teacher: req.teacher._id })
      .sort({ createdAt: -1 })
      .populate('quiz', 'title subject difficulty duration totalMarks');

    const sessionIds = sessions.map((s) => s._id);
    const participantAgg =
      sessionIds.length > 0
        ? await Participant.aggregate([
            { $match: { session: { $in: sessionIds }, removed: false } },
            { $group: { _id: '$session', count: { $sum: 1 } } },
          ])
        : [];

    const countBySession = new Map(participantAgg.map((item) => [item._id.toString(), item.count]));

    const result = sessions.map((session) =>
      serializeSessionSummary(
        session,
        session.quiz,
        countBySession.get(session._id.toString()) || 0
      )
    );

    return res.status(200).json({ sessions: result });
  } catch (err) {
    return next(err);
  }
}

export async function getTeacherSession(req, res, next) {
  try {
    const snapshot = await buildTeacherSessionSnapshot(req.params.sessionId, req.teacher._id);
    return res.status(200).json(snapshot);
  } catch (err) {
    return next(err);
  }
}

export async function cancelWaitingSession(req, res, next) {
  try {
    assertObjectId(req.params.sessionId, 'session ID');
    const session = await Session.findById(req.params.sessionId);
    if (!session) {
      throw new AppError(404, 'Session not found.');
    }
    if (session.teacher.toString() !== req.teacher._id.toString()) {
      throw new AppError(403, 'You do not have permission to close this session.');
    }
    if (session.status !== 'waiting') {
      throw new AppError(409, 'Only waiting rooms that have not started can be closed.');
    }

    await Participant.deleteMany({ session: session._id });
    await Session.deleteOne({ _id: session._id });

    return res.status(200).json({ message: 'Waiting room closed.' });
  } catch (err) {
    return next(err);
  }
}

export async function startSession(req, res, next) {
  try {
    const snapshot = await startLiveSession(req.params.sessionId, req.teacher._id);
    return res.status(200).json({ message: 'Quiz started.', ...snapshot });
  } catch (err) {
    return next(err);
  }
}

export async function nextQuestion(req, res, next) {
  try {
    const snapshot = await advanceToNextQuestion(req.params.sessionId, req.teacher._id, req.body);
    return res.status(200).json({ message: 'Moved to next question.', ...snapshot });
  } catch (err) {
    return next(err);
  }
}

export async function endSession(req, res, next) {
  try {
    const snapshot = await endLiveSession(req.params.sessionId, req.teacher._id, req.body);
    return res.status(200).json({ message: 'Quiz session completed.', ...snapshot });
  } catch (err) {
    return next(err);
  }
}

export async function skipWaiting(req, res, next) {
  try {
    const snapshot = await skipWaitingForCurrentQuestion(
      req.params.sessionId,
      req.teacher._id,
      req.body
    );
    return res.status(200).json({
      message: 'Skipped waiting on unanswered students for this question.',
      ...snapshot,
    });
  } catch (err) {
    return next(err);
  }
}

export async function removeStudent(req, res, next) {
  try {
    const snapshot = await removeParticipantFromSession(
      req.params.sessionId,
      req.params.participantId,
      req.teacher._id
    );
    return res.status(200).json({ message: 'Student removed from session.', ...snapshot });
  } catch (err) {
    return next(err);
  }
}

export async function joinSession(req, res, next) {
  try {
    const joinCode = cleanString(req.body?.joinCode).toUpperCase();
    const name = cleanString(req.body?.name);
    const rollNumber = cleanString(req.body?.rollNumber);

    if (!joinCode || joinCode.length < 4 || joinCode.length > 12) {
      throw new AppError(400, 'Please enter a valid join code.');
    }
    if (name.length < 1 || name.length > 80) {
      throw new AppError(400, 'Name is required and cannot exceed 80 characters.');
    }
    if (rollNumber.length < 1 || rollNumber.length > 40) {
      throw new AppError(400, 'Roll number is required and cannot exceed 40 characters.');
    }

    const session = await Session.findOne({ joinCode });

    if (!session) {
      throw new AppError(404, 'No quiz session found with that join code.');
    }

    if (isOlderThanOneDay(session.createdAt)) {
      throw new AppError(410, 'This join code has expired after 24 hours.');
    }

    if (session.status !== 'waiting') {
      throw new AppError(
        403,
        'Joining is locked because this quiz session has already started or ended.'
      );
    }

    const rollNumberNormalized = rollNumber.toLowerCase();
    const existingRoll = await Participant.findOne({
      session: session._id,
      rollNumberNormalized,
    });

    if (existingRoll) {
      throw new AppError(409, 'This roll number is already registered in this session.');
    }

    const rawToken = generateParticipantToken();
    const tokenHash = hashParticipantToken(rawToken);

    let participant;
    try {
      participant = await Participant.create({
        session: session._id,
        name,
        rollNumber,
        rollNumberNormalized,
        tokenHash,
        connected: false,
        removed: false,
      });
    } catch (err) {
      if (err?.code === 11000) {
        throw new AppError(409, 'This roll number is already registered in this session.');
      }
      throw err;
    }

    const snapshot = await buildStudentSessionSnapshot(participant);
    await emitTeacherUpdate(session._id.toString(), session.teacher);

    return res.status(201).json({
      message: 'Joined session waiting room.',
      participantToken: rawToken,
      ...snapshot,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getStudentSessionState(req, res, next) {
  try {
    await Participant.updateOne(
      { _id: req.participant._id },
      { $set: { lastSeenAt: new Date() } }
    );

    const snapshot = await buildStudentSessionSnapshot(req.participant);
    return res.status(200).json(snapshot);
  } catch (err) {
    return next(err);
  }
}

export async function submitAnswer(req, res, next) {
  try {
    const result = await submitStudentAnswer(req.participant, req.body);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}
