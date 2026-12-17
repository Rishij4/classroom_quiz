import Answer from '../models/Answer.js';
import Participant from '../models/Participant.js';
import Question from '../models/Question.js';
import Session from '../models/Session.js';
import { AppError, assertObjectId, cleanString } from '../middleware/validate.js';
import {
  buildStudentResultPayload,
  calculateAndSaveSessionResults,
} from './scoringService.js';

let ioInstance = null;

export function setSocketServer(io) {
  ioInstance = io;
}

export function getSocketServer() {
  return ioInstance;
}

function serializeSessionForTeacher(session, quiz, activeCount) {
  return {
    id: session._id.toString(),
    joinCode: session.joinCode,
    status: session.status,
    currentQuestionIndex: session.currentQuestionIndex,
    totalQuestions: session.totalQuestions,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    createdAt: session.createdAt,
    participantCount: activeCount,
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

export async function buildTeacherSessionSnapshot(sessionId, teacherId) {
  assertObjectId(sessionId, 'session ID');
  const session = await Session.findById(sessionId).populate(
    'quiz',
    'title subject difficulty duration totalMarks'
  );

  if (!session) {
    throw new AppError(404, 'Session not found.');
  }
  if (session.teacher.toString() !== teacherId.toString()) {
    throw new AppError(403, 'You do not have permission to access this session.');
  }

  const participants = await Participant.find({ session: session._id }).sort({ joinedAt: 1 });
  const activeParticipants = participants.filter((p) => !p.removed);
  const activeIdSet = new Set(activeParticipants.map((p) => p._id.toString()));

  let currentQuestion = null;
  const optionCounts = { A: 0, B: 0, C: 0, D: 0 };
  const answerByParticipant = new Map();

  if (session.status === 'live' && session.questionOrder.length > 0) {
    const qId = session.questionOrder[session.currentQuestionIndex];
    if (qId) {
      const qDoc = await Question.findById(qId);
      if (qDoc) {
        currentQuestion = {
          id: qDoc._id.toString(),
          index: session.currentQuestionIndex,
          text: qDoc.text,
          options: qDoc.options,
          marks: qDoc.marks,
          difficulty: qDoc.difficulty,
        };
      }

      const answers = await Answer.find({
        session: session._id,
        question: qId,
      });

      for (const ans of answers) {
        const pId = ans.participant.toString();
        if (!activeIdSet.has(pId)) continue;
        answerByParticipant.set(pId, ans);
        if (!ans.isSkipped && ans.selectedOption && optionCounts[ans.selectedOption] !== undefined) {
          optionCounts[ans.selectedOption] += 1;
        }
      }
    }
  }

  let answeredCount = 0;
  let skippedCount = 0;

  const serializedParticipants = participants.map((p) => {
    const pId = p._id.toString();
    const ans = answerByParticipant.get(pId);
    let currentStatus = 'waiting';
    if (!p.removed && ans) {
      if (ans.isSkipped) {
        currentStatus = 'skipped';
        skippedCount += 1;
      } else {
        currentStatus = 'answered';
        answeredCount += 1;
      }
    }

    return {
      id: pId,
      name: p.name,
      rollNumber: p.rollNumber,
      connected: Boolean(p.connected),
      removed: Boolean(p.removed),
      joinedAt: p.joinedAt,
      lastSeenAt: p.lastSeenAt,
      currentStatus,
    };
  });

  const totalActive = activeParticipants.length;
  const accountedCount = answeredCount + skippedCount;
  const unansweredCount = Math.max(0, totalActive - accountedCount);

  return {
    session: serializeSessionForTeacher(session, session.quiz, totalActive),
    currentQuestion,
    stats: {
      totalActive,
      answeredCount,
      skippedCount,
      unansweredCount,
      optionCounts,
    },
    participants: serializedParticipants,
  };
}

export async function buildStudentSessionSnapshot(participantDoc) {
  const session = await Session.findById(participantDoc.session).populate(
    'quiz',
    'title subject difficulty duration'
  );

  if (!session) {
    throw new AppError(404, 'Quiz session no longer exists.');
  }

  let currentQuestion = null;
  let submission = {
    submitted: false,
    isSkipped: false,
    selectedOption: null,
  };

  if (session.status === 'live' && session.questionOrder.length > 0) {
    const qId = session.questionOrder[session.currentQuestionIndex];
    if (qId) {
      const [qDoc, existingAnswer] = await Promise.all([
        Question.findById(qId).select('text options'),
        Answer.findOne({
          session: session._id,
          participant: participantDoc._id,
          question: qId,
        }).select('selectedOption isSkipped'),
      ]);

      if (qDoc) {
        // Never send correctAnswer, explanation, marks, or difficulty to students
        currentQuestion = {
          id: qDoc._id.toString(),
          index: session.currentQuestionIndex,
          text: qDoc.text,
          options: {
            A: qDoc.options.A,
            B: qDoc.options.B,
            C: qDoc.options.C,
            D: qDoc.options.D,
          },
        };
      }

      if (existingAnswer) {
        submission = {
          submitted: true,
          isSkipped: Boolean(existingAnswer.isSkipped),
          selectedOption: existingAnswer.selectedOption || null,
        };
      }
    }
  }

  const studentResult =
    session.status === 'completed'
      ? await buildStudentResultPayload(session._id, participantDoc._id)
      : null;

  return {
    participant: {
      id: participantDoc._id.toString(),
      name: participantDoc.name,
      rollNumber: participantDoc.rollNumber,
      joinedAt: participantDoc.joinedAt,
    },
    session: {
      id: session._id.toString(),
      joinCode: session.joinCode,
      status: session.status,
      currentQuestionIndex: session.currentQuestionIndex,
      totalQuestions: session.totalQuestions,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
    },
    quiz: session.quiz
      ? {
          title: session.quiz.title,
          subject: session.quiz.subject,
          difficulty: session.quiz.difficulty,
          duration: session.quiz.duration,
        }
      : null,
    currentQuestion,
    submission,
    studentResult,
  };
}

export async function emitTeacherUpdate(sessionId, teacherId) {
  if (!ioInstance) return;
  const snapshot = await buildTeacherSessionSnapshot(sessionId, teacherId);
  ioInstance.to(`teacher:${sessionId}`).emit('teacher:state_update', snapshot);
}

async function emitQuestionTransitionToRoom(session) {
  if (!ioInstance) return;

  let currentQuestion = null;
  if (session.status === 'live' && session.questionOrder.length > 0) {
    const qId = session.questionOrder[session.currentQuestionIndex];
    if (qId) {
      const qDoc = await Question.findById(qId).select('text options');
      if (qDoc) {
        currentQuestion = {
          id: qDoc._id.toString(),
          index: session.currentQuestionIndex,
          text: qDoc.text,
          options: {
            A: qDoc.options.A,
            B: qDoc.options.B,
            C: qDoc.options.C,
            D: qDoc.options.D,
          },
        };
      }
    }
  }

  ioInstance.to(`session:${session._id.toString()}`).emit('student:question_changed', {
    session: {
      id: session._id.toString(),
      joinCode: session.joinCode,
      status: session.status,
      currentQuestionIndex: session.currentQuestionIndex,
      totalQuestions: session.totalQuestions,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
    },
    currentQuestion,
    submission: {
      submitted: false,
      isSkipped: false,
      selectedOption: null,
    },
  });
}

async function getUnansweredActiveParticipants(session) {
  const qId = session.questionOrder[session.currentQuestionIndex];
  const activeParticipants = await Participant.find({
    session: session._id,
    removed: false,
  }).select('_id');

  if (activeParticipants.length === 0) {
    return [];
  }

  const existingAnswers = await Answer.find({
    session: session._id,
    question: qId,
  }).select('participant');

  const answeredSet = new Set(existingAnswers.map((a) => a.participant.toString()));
  return activeParticipants.filter((p) => !answeredSet.has(p._id.toString()));
}

function parseExpectedIndex(body) {
  const idx = body?.expectedQuestionIndex;
  if (!Number.isInteger(idx) || idx < 0) {
    throw new AppError(400, 'expectedQuestionIndex must be a non-negative integer.');
  }
  return idx;
}

export async function startLiveSession(sessionId, teacherId) {
  assertObjectId(sessionId, 'session ID');
  const existing = await Session.findById(sessionId);
  if (!existing) {
    throw new AppError(404, 'Session not found.');
  }
  if (existing.teacher.toString() !== teacherId.toString()) {
    throw new AppError(403, 'You do not have permission to start this session.');
  }
  if (existing.status !== 'waiting') {
    throw new AppError(409, 'This session has already started or completed.');
  }
  if (!existing.questionOrder || existing.questionOrder.length === 0) {
    throw new AppError(400, 'Session has no questions.');
  }

  const updated = await Session.findOneAndUpdate(
    { _id: existing._id, teacher: teacherId, status: 'waiting' },
    { $set: { status: 'live', currentQuestionIndex: 0, startedAt: new Date() } },
    { new: true }
  );

  if (!updated) {
    throw new AppError(409, 'Session could not be started because its state already changed.');
  }

  await Promise.all([
    emitQuestionTransitionToRoom(updated),
    emitTeacherUpdate(updated._id.toString(), teacherId),
  ]);

  return buildTeacherSessionSnapshot(updated._id.toString(), teacherId);
}

export async function advanceToNextQuestion(sessionId, teacherId, body) {
  assertObjectId(sessionId, 'session ID');
  const expectedIndex = parseExpectedIndex(body);

  const session = await Session.findById(sessionId);
  if (!session) {
    throw new AppError(404, 'Session not found.');
  }
  if (session.teacher.toString() !== teacherId.toString()) {
    throw new AppError(403, 'You do not have permission to control this session.');
  }
  if (session.status !== 'live') {
    throw new AppError(409, 'Session is not currently live.');
  }
  if (session.currentQuestionIndex !== expectedIndex) {
    throw new AppError(409, 'Question index has already changed. Please refresh.');
  }
  if (session.currentQuestionIndex >= session.totalQuestions - 1) {
    throw new AppError(400, 'Already on the last question. Use End Quiz instead.');
  }

  const unanswered = await getUnansweredActiveParticipants(session);
  if (unanswered.length > 0) {
    throw new AppError(
      409,
      `Waiting on ${unanswered.length} active student(s) to answer. Use Skip Waiting to override.`
    );
  }

  const updated = await Session.findOneAndUpdate(
    {
      _id: session._id,
      teacher: teacherId,
      status: 'live',
      currentQuestionIndex: expectedIndex,
    },
    { $inc: { currentQuestionIndex: 1 } },
    { new: true }
  );

  if (!updated) {
    throw new AppError(409, 'Question already advanced.');
  }

  await Promise.all([
    emitQuestionTransitionToRoom(updated),
    emitTeacherUpdate(updated._id.toString(), teacherId),
  ]);

  return buildTeacherSessionSnapshot(updated._id.toString(), teacherId);
}

export async function endLiveSession(sessionId, teacherId, body) {
  assertObjectId(sessionId, 'session ID');
  const expectedIndex = parseExpectedIndex(body);

  const session = await Session.findById(sessionId);
  if (!session) {
    throw new AppError(404, 'Session not found.');
  }
  if (session.teacher.toString() !== teacherId.toString()) {
    throw new AppError(403, 'You do not have permission to end this session.');
  }
  if (session.status !== 'live') {
    throw new AppError(409, 'Session is not currently live.');
  }
  if (session.currentQuestionIndex !== expectedIndex) {
    throw new AppError(409, 'Question index mismatch. Please refresh.');
  }
  if (session.currentQuestionIndex !== session.totalQuestions - 1) {
    throw new AppError(400, 'Quiz can only be ended on the final question.');
  }

  const unanswered = await getUnansweredActiveParticipants(session);
  if (unanswered.length > 0) {
    throw new AppError(
      409,
      `Waiting on ${unanswered.length} active student(s) to answer the final question. Use Skip Waiting to override.`
    );
  }

  const updated = await Session.findOneAndUpdate(
    {
      _id: session._id,
      teacher: teacherId,
      status: 'live',
      currentQuestionIndex: expectedIndex,
    },
    { $set: { status: 'completed', endedAt: new Date() } },
    { new: true }
  );

  if (!updated) {
    throw new AppError(409, 'Session has already ended.');
  }

  const savedResults = await calculateAndSaveSessionResults(updated._id);

  if (ioInstance) {
    const completedSessionPayload = {
      id: updated._id.toString(),
      joinCode: updated.joinCode,
      status: 'completed',
      currentQuestionIndex: updated.currentQuestionIndex,
      totalQuestions: updated.totalQuestions,
      endedAt: updated.endedAt,
    };

    await Promise.all(
      savedResults.map(async (r) => {
        const pId = r.participant.toString();
        const studentResult = await buildStudentResultPayload(updated._id, r.participant);
        ioInstance.to(`participant:${pId}`).emit('student:session_completed', {
          session: completedSessionPayload,
          studentResult,
        });
      })
    );
  }

  await emitTeacherUpdate(updated._id.toString(), teacherId);

  return buildTeacherSessionSnapshot(updated._id.toString(), teacherId);
}

export async function skipWaitingForCurrentQuestion(sessionId, teacherId, body) {
  assertObjectId(sessionId, 'session ID');
  const expectedIndex = parseExpectedIndex(body);

  const session = await Session.findById(sessionId);
  if (!session) {
    throw new AppError(404, 'Session not found.');
  }
  if (session.teacher.toString() !== teacherId.toString()) {
    throw new AppError(403, 'You do not have permission to modify this session.');
  }
  if (session.status !== 'live') {
    throw new AppError(409, 'Session is not currently live.');
  }
  if (session.currentQuestionIndex !== expectedIndex) {
    throw new AppError(409, 'Question index has already changed.');
  }

  const currentQuestionId = session.questionOrder[session.currentQuestionIndex];
  const unanswered = await getUnansweredActiveParticipants(session);

  if (unanswered.length > 0) {
    const docs = unanswered.map((p) => ({
      session: session._id,
      participant: p._id,
      question: currentQuestionId,
      questionIndex: session.currentQuestionIndex,
      selectedOption: null,
      isSkipped: true,
      isCorrect: false,
      marksAwarded: 0,
      submittedAt: new Date(),
    }));

    try {
      await Answer.insertMany(docs, { ordered: false });
    } catch (err) {
      // Ignore duplicate key races if a student submitted simultaneously
      if (err?.code !== 11000 && !err?.writeErrors) {
        throw err;
      }
    }

    if (ioInstance) {
      for (const p of unanswered) {
        ioInstance.to(`participant:${p._id.toString()}`).emit('student:question_skipped', {
          questionIndex: session.currentQuestionIndex,
          submission: {
            submitted: true,
            isSkipped: true,
            selectedOption: null,
          },
        });
      }
    }
  }

  await emitTeacherUpdate(session._id.toString(), teacherId);
  return buildTeacherSessionSnapshot(session._id.toString(), teacherId);
}

export async function removeParticipantFromSession(sessionId, participantId, teacherId) {
  assertObjectId(sessionId, 'session ID');
  assertObjectId(participantId, 'participant ID');

  const session = await Session.findById(sessionId);
  if (!session) {
    throw new AppError(404, 'Session not found.');
  }
  if (session.teacher.toString() !== teacherId.toString()) {
    throw new AppError(403, 'You do not have permission to modify this session.');
  }
  if (session.status === 'completed') {
    throw new AppError(409, 'Cannot remove a student after the session has completed.');
  }

  const participant = await Participant.findOne({
    _id: participantId,
    session: session._id,
  });
  if (!participant) {
    throw new AppError(404, 'Participant not found in this session.');
  }

  participant.removed = true;
  participant.connected = false;
  participant.removedAt = new Date();
  await participant.save();

  // Remove any answers recorded by this student so they are excluded from live stats and results
  await Answer.deleteMany({ session: session._id, participant: participant._id });

  if (ioInstance) {
    const room = `participant:${participant._id.toString()}`;
    ioInstance.to(room).emit('student:removed', {
      message: 'You were removed from this quiz session by the teacher.',
    });
    ioInstance.in(room).disconnectSockets(true);
  }

  await emitTeacherUpdate(session._id.toString(), teacherId);
  return buildTeacherSessionSnapshot(session._id.toString(), teacherId);
}

export async function submitStudentAnswer(participantDoc, body) {
  const questionId = cleanString(body?.questionId);
  const selectedOption = cleanString(body?.selectedOption).toUpperCase();

  assertObjectId(questionId, 'question ID');
  if (!['A', 'B', 'C', 'D'].includes(selectedOption)) {
    throw new AppError(400, 'Selected option must be A, B, C, or D.');
  }

  if (participantDoc.removed) {
    throw new AppError(403, 'You were removed from this quiz session.');
  }

  const session = await Session.findById(participantDoc.session);
  if (!session) {
    throw new AppError(404, 'Session not found.');
  }
  if (session.status !== 'live') {
    throw new AppError(409, 'Answers can only be submitted while the quiz is live.');
  }

  const activeQuestionId = session.questionOrder[session.currentQuestionIndex];
  if (!activeQuestionId || activeQuestionId.toString() !== questionId) {
    throw new AppError(409, 'This question is not the active question.');
  }

  const question = await Question.findById(activeQuestionId).select('correctAnswer marks');
  if (!question) {
    throw new AppError(404, 'Active question not found.');
  }

  const isCorrect = question.correctAnswer === selectedOption;
  const marksAwarded = isCorrect ? question.marks : 0;

  try {
    await Answer.create({
      session: session._id,
      participant: participantDoc._id,
      question: question._id,
      questionIndex: session.currentQuestionIndex,
      selectedOption,
      isSkipped: false,
      isCorrect,
      marksAwarded,
      submittedAt: new Date(),
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(409, 'Your answer for this question has already been recorded.');
    }
    throw err;
  }

  await emitTeacherUpdate(session._id.toString(), session.teacher);

  return {
    message: 'Answer submitted.',
    questionIndex: session.currentQuestionIndex,
    submission: {
      submitted: true,
      isSkipped: false,
      selectedOption,
    },
  };
}
