import { AppError, cleanString } from '../middleware/validate.js';

const DIFFICULTIES = new Set(['easy', 'medium', 'hard']);
const OPTION_KEYS = ['A', 'B', 'C', 'D'];
const SOURCES = new Set(['manual', 'gemini']);

export function validateQuizInput(body = {}) {
  const title = cleanString(body.title);
  const description = cleanString(body.description);
  const subject = cleanString(body.subject);
  const duration = Number(body.duration);
  const difficulty = cleanString(body.difficulty || 'medium').toLowerCase();

  if (title.length < 2 || title.length > 160) {
    throw new AppError(400, 'Quiz title must be between 2 and 160 characters.');
  }
  if (description.length > 1000) {
    throw new AppError(400, 'Description cannot exceed 1000 characters.');
  }
  if (subject.length < 1 || subject.length > 100) {
    throw new AppError(400, 'Subject is required and cannot exceed 100 characters.');
  }
  if (!Number.isInteger(duration) || duration < 1 || duration > 300) {
    throw new AppError(400, 'Duration must be a whole number between 1 and 300 minutes.');
  }
  if (!DIFFICULTIES.has(difficulty)) {
    throw new AppError(400, 'Difficulty must be easy, medium, or hard.');
  }

  return {
    title,
    description,
    subject,
    duration,
    difficulty,
  };
}

export function validateQuestionInput(body = {}, defaultSource = 'manual') {
  const text = cleanString(body.text);
  const rawOptions = body.options || {};
  const correctAnswer = cleanString(body.correctAnswer).toUpperCase();
  const marks = body.marks === undefined || body.marks === '' ? 1 : Number(body.marks);
  const difficulty = cleanString(body.difficulty || 'medium').toLowerCase();
  const explanation = cleanString(body.explanation);
  const source = cleanString(body.source || defaultSource).toLowerCase();

  if (text.length < 3 || text.length > 2000) {
    throw new AppError(400, 'Question text must be between 3 and 2000 characters.');
  }

  const options = {};
  for (const key of OPTION_KEYS) {
    const val = cleanString(rawOptions[key]);
    if (!val || val.length > 500) {
      throw new AppError(400, `Option ${key} must be non-empty and at most 500 characters.`);
    }
    options[key] = val;
  }

  const uniqueValues = new Set(OPTION_KEYS.map((key) => options[key].toLowerCase()));
  if (uniqueValues.size !== 4) {
    throw new AppError(400, 'All four options (A, B, C, D) must be unique.');
  }

  if (!OPTION_KEYS.includes(correctAnswer)) {
    throw new AppError(400, 'Correct answer must be A, B, C, or D.');
  }

  if (!Number.isInteger(marks) || marks < 1 || marks > 100) {
    throw new AppError(400, 'Marks must be a whole number between 1 and 100.');
  }

  if (!DIFFICULTIES.has(difficulty)) {
    throw new AppError(400, 'Question difficulty must be easy, medium, or hard.');
  }

  if (explanation.length > 2000) {
    throw new AppError(400, 'Explanation cannot exceed 2000 characters.');
  }

  if (!SOURCES.has(source)) {
    throw new AppError(400, 'Question source must be manual or gemini.');
  }

  return {
    text,
    options,
    correctAnswer,
    marks,
    difficulty,
    explanation,
    source,
  };
}
