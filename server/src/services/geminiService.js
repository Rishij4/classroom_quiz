import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env.js';
import { AppError } from '../middleware/validate.js';
import { validateQuestionInput } from '../utils/sanitize.js';

const QUESTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          options: {
            type: Type.OBJECT,
            properties: {
              A: { type: Type.STRING },
              B: { type: Type.STRING },
              C: { type: Type.STRING },
              D: { type: Type.STRING },
            },
            required: ['A', 'B', 'C', 'D'],
          },
          correctAnswer: {
            type: Type.STRING,
            enum: ['A', 'B', 'C', 'D'],
          },
          marks: { type: Type.INTEGER },
          difficulty: {
            type: Type.STRING,
            enum: ['easy', 'medium', 'hard'],
          },
          explanation: { type: Type.STRING },
        },
        required: ['text', 'options', 'correctAnswer', 'marks', 'difficulty', 'explanation'],
      },
    },
  },
  required: ['questions'],
};

export function parseAndValidateGeminiPayload(rawText, fallbackDifficulty = 'medium') {
  if (!rawText || typeof rawText !== 'string') {
    throw new AppError(502, 'Gemini returned an empty response.');
  }

  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  }

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new AppError(502, 'Gemini returned malformed JSON.');
  }

  const rawQuestions = Array.isArray(parsed?.questions) ? parsed.questions : null;
  if (!rawQuestions || rawQuestions.length === 0) {
    throw new AppError(502, 'Gemini did not return any questions.');
  }

  const validQuestions = [];
  for (const item of rawQuestions) {
    try {
      const normalized = validateQuestionInput(
        {
          text: item?.text,
          options: item?.options,
          correctAnswer: item?.correctAnswer,
          marks: Number.isInteger(Number(item?.marks)) ? Number(item.marks) : 1,
          difficulty: item?.difficulty || fallbackDifficulty,
          explanation: item?.explanation || '',
          source: 'gemini',
        },
        'gemini'
      );
      validQuestions.push(normalized);
    } catch {
      // Skip individual malformed items and validate remaining ones
    }
  }

  if (validQuestions.length === 0) {
    throw new AppError(
      502,
      'Generated questions failed server validation (options must be non-empty and unique).'
    );
  }

  return validQuestions;
}

export async function generateQuestionsWithGemini({
  topic,
  count,
  difficulty,
  instructions = '',
  subject = '',
}) {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(
      503,
      'GEMINI_API_KEY is not configured on the server. Add it to server/.env to use AI generation.'
    );
  }

  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

  const promptParts = [
    `Generate exactly ${count} multiple-choice quiz questions for a classroom quiz.`,
    subject ? `Subject: ${subject}` : '',
    `Topic: ${topic}`,
    `Target difficulty: ${difficulty}`,
    instructions ? `Additional teacher instructions: ${instructions}` : '',
    'Requirements:',
    '- Each question must have 4 distinct, non-empty options labeled A, B, C, and D.',
    '- Exactly one option is correct (correctAnswer must be A, B, C, or D).',
    '- marks should be a positive integer (1 to 5 based on complexity).',
    '- difficulty must be easy, medium, or hard.',
    '- Provide a brief, clear explanation for the correct answer.',
  ].filter(Boolean);

  try {
    let lastErr = null;
    let response = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        response = await ai.models.generateContent({
          model: env.GEMINI_MODEL,
          contents: promptParts.join('\n'),
          config: {
            responseMimeType: 'application/json',
            responseSchema: QUESTION_SCHEMA,
            temperature: 0.4,
          },
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        const msg = String(err?.message || '');
        const status = err?.status || err?.code;
        const isTransient =
          status === 503 ||
          status === 429 ||
          msg.includes('"code":503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('"code":429');

        if (!isTransient || attempt === 2) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
      }
    }

    if (lastErr) {
      throw lastErr;
    }

    const questions = parseAndValidateGeminiPayload(response?.text, difficulty);
    return {
      model: env.GEMINI_MODEL,
      questions: questions.slice(0, count),
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    const msg = String(err?.message || '');
    console.error('Gemini API error:', msg || err);
    if (msg.includes('"code":503') || msg.includes('UNAVAILABLE')) {
      throw new AppError(
        503,
        `Gemini model "${env.GEMINI_MODEL}" is temporarily busy (high demand). Please retry in a few seconds.`
      );
    }
    if (msg.includes('"code":429') || msg.includes('RESOURCE_EXHAUSTED')) {
      throw new AppError(
        429,
        'Gemini API quota or rate limit was reached. Please wait a moment and try again.'
      );
    }
    if (msg.includes('"code":404') || msg.includes('NOT_FOUND')) {
      throw new AppError(
        400,
        `Gemini model "${env.GEMINI_MODEL}" is unavailable or deprecated. Update GEMINI_MODEL in server/.env (for example, gemini-3.5-flash-lite).`
      );
    }
    throw new AppError(
      502,
      'Unable to generate questions from Gemini right now. Please check GEMINI_API_KEY and GEMINI_MODEL.'
    );
  }
}
