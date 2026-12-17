import Answer from '../models/Answer.js';
import Participant from '../models/Participant.js';
import Question from '../models/Question.js';
import Result from '../models/Result.js';
import Session from '../models/Session.js';
import { AppError } from '../middleware/validate.js';

function roundTwoDecimals(value) {
  return Math.round(value * 100) / 100;
}

async function loadOrderedSessionQuestions(session) {
  const questionIds = session.questionOrder || [];
  if (questionIds.length === 0) return [];

  const docs = await Question.find({ _id: { $in: questionIds } });
  const byId = new Map(docs.map((q) => [q._id.toString(), q]));

  return questionIds
    .map((id) => byId.get(id.toString()))
    .filter(Boolean);
}

export async function calculateAndSaveSessionResults(sessionId) {
  const session = await Session.findById(sessionId);
  if (!session) {
    throw new AppError(404, 'Session not found.');
  }

  const orderedQuestions = await loadOrderedSessionQuestions(session);
  const totalQuestions = orderedQuestions.length;
  const totalMarks = orderedQuestions.reduce((sum, q) => sum + (q.marks || 0), 0);

  // Exclude removed participants from results
  const activeParticipants = await Participant.find({
    session: session._id,
    removed: false,
  }).sort({ joinedAt: 1 });

  if (activeParticipants.length === 0) {
    await Result.deleteMany({ session: session._id });
    return [];
  }

  const activeIds = activeParticipants.map((p) => p._id);
  const answers = await Answer.find({
    session: session._id,
    participant: { $in: activeIds },
  });

  const answerLookup = new Map();
  for (const ans of answers) {
    answerLookup.set(`${ans.participant.toString()}:${ans.question.toString()}`, ans);
  }

  const ops = activeParticipants.map((participant) => {
    const pId = participant._id.toString();
    let score = 0;
    let answeredCount = 0;
    let skippedCount = 0;
    let lastSubmittedAt = null;

    const answersSummary = orderedQuestions.map((question, idx) => {
      const qId = question._id.toString();
      const ans = answerLookup.get(`${pId}:${qId}`);

      if (!ans || ans.isSkipped || !ans.selectedOption) {
        skippedCount += 1;
        return {
          questionId: question._id,
          questionIndex: idx,
          selectedOption: null,
          correctOption: question.correctAnswer,
          isSkipped: true,
          isCorrect: false,
          marksAwarded: 0,
          maxMarks: question.marks,
          submittedAt: null,
        };
      }

      const isCorrect = ans.selectedOption === question.correctAnswer;
      const marksAwarded = isCorrect ? question.marks : 0;
      score += marksAwarded;
      answeredCount += 1;

      if (ans.submittedAt && (!lastSubmittedAt || ans.submittedAt > lastSubmittedAt)) {
        lastSubmittedAt = ans.submittedAt;
      }

      return {
        questionId: question._id,
        questionIndex: idx,
        selectedOption: ans.selectedOption,
        correctOption: question.correctAnswer,
        isSkipped: false,
        isCorrect,
        marksAwarded,
        maxMarks: question.marks,
        submittedAt: ans.submittedAt || null,
      };
    });

    let status = 'Partial';
    if (totalQuestions > 0 && answeredCount === totalQuestions) {
      status = 'Submitted';
    } else if (answeredCount === 0) {
      status = 'Not submitted';
    }

    const percentage = totalMarks > 0 ? roundTwoDecimals((score / totalMarks) * 100) : 0;

    return {
      updateOne: {
        filter: { session: session._id, participant: participant._id },
        update: {
          $set: {
            session: session._id,
            quiz: session.quiz,
            teacher: session.teacher,
            participant: participant._id,
            studentName: participant.name,
            rollNumber: participant.rollNumber,
            score,
            totalMarks,
            percentage,
            answeredCount,
            skippedCount,
            totalQuestions,
            status,
            lastSubmittedAt,
            answersSummary,
          },
        },
        upsert: true,
      },
    };
  });

  if (ops.length > 0) {
    await Result.bulkWrite(ops);
  }

  return Result.find({ session: session._id }).sort({ score: -1, lastSubmittedAt: 1, rollNumber: 1 });
}

export async function getSessionResultsReport(sessionId, teacherId) {
  const session = await Session.findById(sessionId).populate(
    'quiz',
    'title subject difficulty duration totalMarks'
  );

  if (!session) {
    throw new AppError(404, 'Session not found.');
  }
  if (session.teacher.toString() !== teacherId.toString()) {
    throw new AppError(403, 'You do not have permission to view these results.');
  }
  if (session.status !== 'completed') {
    throw new AppError(409, 'Results are calculated after the quiz session is completed.');
  }

  const orderedQuestions = await loadOrderedSessionQuestions(session);
  const activeCount = await Participant.countDocuments({ session: session._id, removed: false });

  let results = await Result.find({ session: session._id }).sort({
    score: -1,
    lastSubmittedAt: 1,
    rollNumber: 1,
  });

  if (results.length === 0 && activeCount > 0) {
    results = await calculateAndSaveSessionResults(session._id);
  }

  const totalStudents = results.length;
  const questionAnalytics = orderedQuestions.map((question, idx) => {
    const qId = question._id.toString();
    const optionCounts = { A: 0, B: 0, C: 0, D: 0 };
    let correctCount = 0;
    let answeredCount = 0;
    let skippedCount = 0;

    for (const res of results) {
      const entry = (res.answersSummary || []).find(
        (a) => a.questionId.toString() === qId || a.questionIndex === idx
      );
      if (!entry || entry.isSkipped || !entry.selectedOption) {
        skippedCount += 1;
      } else {
        answeredCount += 1;
        if (optionCounts[entry.selectedOption] !== undefined) {
          optionCounts[entry.selectedOption] += 1;
        }
        if (entry.isCorrect) {
          correctCount += 1;
        }
      }
    }

    const accuracy = totalStudents > 0 ? roundTwoDecimals((correctCount / totalStudents) * 100) : 0;

    return {
      questionId: qId,
      index: idx,
      text: question.text,
      options: question.options,
      correctAnswer: question.correctAnswer,
      marks: question.marks,
      explanation: question.explanation,
      optionCounts,
      correctCount,
      answeredCount,
      skippedCount,
      totalStudents,
      accuracy,
    };
  });

  const averageScore =
    totalStudents > 0
      ? roundTwoDecimals(results.reduce((sum, r) => sum + r.score, 0) / totalStudents)
      : 0;
  const averagePercentage =
    totalStudents > 0
      ? roundTwoDecimals(results.reduce((sum, r) => sum + r.percentage, 0) / totalStudents)
      : 0;

  const rankedResults = results.map((r, index) => ({
    id: r._id.toString(),
    participantId: r.participant.toString(),
    rank: index + 1,
    studentName: r.studentName,
    rollNumber: r.rollNumber,
    score: r.score,
    totalMarks: r.totalMarks,
    percentage: r.percentage,
    answeredCount: r.answeredCount,
    skippedCount: r.skippedCount,
    totalQuestions: r.totalQuestions,
    status: r.status,
    lastSubmittedAt: r.lastSubmittedAt,
    answersSummary: (r.answersSummary || []).map((a) => ({
      questionId: a.questionId.toString(),
      questionIndex: a.questionIndex,
      selectedOption: a.selectedOption,
      correctOption: a.correctOption,
      isSkipped: a.isSkipped,
      isCorrect: a.isCorrect,
      marksAwarded: a.marksAwarded,
      maxMarks: a.maxMarks,
      submittedAt: a.submittedAt,
    })),
  }));

  const winners = rankedResults
    .filter((r) => r.answeredCount > 0)
    .slice(0, 5)
    .map((r, idx) => ({
      place: idx + 1,
      participantId: r.participantId,
      studentName: r.studentName,
      rollNumber: r.rollNumber,
      score: r.score,
      totalMarks: r.totalMarks,
      percentage: r.percentage,
    }));

  return {
    session: {
      id: session._id.toString(),
      joinCode: session.joinCode,
      status: session.status,
      totalQuestions: session.totalQuestions,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      quiz: session.quiz
        ? {
            id: session.quiz._id.toString(),
            title: session.quiz.title,
            subject: session.quiz.subject,
            difficulty: session.quiz.difficulty,
            duration: session.quiz.duration,
            totalMarks: session.quiz.totalMarks,
          }
        : null,
    },
    summary: {
      totalStudents,
      submittedCount: results.filter((r) => r.status === 'Submitted').length,
      partialCount: results.filter((r) => r.status === 'Partial').length,
      notSubmittedCount: results.filter((r) => r.status === 'Not submitted').length,
      averageScore,
      averagePercentage,
    },
    winners,
    studentResults: rankedResults,
    questionAnalytics,
  };
}

export async function buildStudentResultPayload(sessionId, participantId) {
  const session = await Session.findById(sessionId);
  if (!session || session.status !== 'completed') {
    return null;
  }

  let results = await Result.find({ session: session._id }).sort({
    score: -1,
    lastSubmittedAt: 1,
    rollNumber: 1,
  });

  if (results.length === 0) {
    results = await calculateAndSaveSessionResults(session._id);
  }

  const targetIdx = results.findIndex(
    (r) => r.participant.toString() === participantId.toString()
  );
  if (targetIdx === -1) {
    return null;
  }

  const resultDoc = results[targetIdx];
  const orderedQuestions = await loadOrderedSessionQuestions(session);
  const questionById = new Map(orderedQuestions.map((q) => [q._id.toString(), q]));

  const eligibleForPodium = results.filter((r) => r.answeredCount > 0);
  const podiumPlace = eligibleForPodium.findIndex(
    (r) => r.participant.toString() === participantId.toString()
  );
  const winnerPlace = podiumPlace >= 0 && podiumPlace < 5 ? podiumPlace + 1 : null;

  const answers = (resultDoc.answersSummary || []).map((entry) => {
    const q = questionById.get(entry.questionId.toString()) || orderedQuestions[entry.questionIndex];
    return {
      questionIndex: entry.questionIndex,
      questionText: q ? q.text : `Question ${entry.questionIndex + 1}`,
      options: q
        ? {
            A: q.options.A,
            B: q.options.B,
            C: q.options.C,
            D: q.options.D,
          }
        : null,
      selectedOption: entry.selectedOption,
      correctOption: entry.correctOption,
      isSkipped: Boolean(entry.isSkipped),
      isCorrect: Boolean(entry.isCorrect),
      marksAwarded: entry.marksAwarded,
      maxMarks: entry.maxMarks,
      explanation: q?.explanation || '',
    };
  });

  return {
    rank: targetIdx + 1,
    winnerPlace,
    totalStudents: results.length,
    score: resultDoc.score,
    totalMarks: resultDoc.totalMarks,
    percentage: resultDoc.percentage,
    answeredCount: resultDoc.answeredCount,
    skippedCount: resultDoc.skippedCount,
    totalQuestions: resultDoc.totalQuestions,
    status: resultDoc.status,
    lastSubmittedAt: resultDoc.lastSubmittedAt,
    answers,
  };
}
