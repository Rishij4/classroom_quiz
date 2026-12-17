import mongoose from 'mongoose';

const optionsSchema = new mongoose.Schema(
  {
    A: { type: String, required: [true, 'Option A is required'], trim: true, maxlength: 500 },
    B: { type: String, required: [true, 'Option B is required'], trim: true, maxlength: 500 },
    C: { type: String, required: [true, 'Option C is required'], trim: true, maxlength: 500 },
    D: { type: String, required: [true, 'Option D is required'], trim: true, maxlength: 500 },
  },
  { _id: false }
);

const questionSchema = new mongoose.Schema(
  {
    quiz: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quiz',
      required: true,
      index: true,
    },
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    order: {
      type: Number,
      required: true,
      min: 0,
    },
    text: {
      type: String,
      required: [true, 'Question text is required'],
      trim: true,
      minlength: [3, 'Question text must be at least 3 characters'],
      maxlength: [2000, 'Question text cannot exceed 2000 characters'],
    },
    options: {
      type: optionsSchema,
      required: true,
      validate: {
        validator(opts) {
          if (!opts) return false;
          const values = ['A', 'B', 'C', 'D'].map((key) => (opts[key] || '').trim());
          if (values.some((v) => v.length === 0)) return false;
          const unique = new Set(values.map((v) => v.toLowerCase()));
          return unique.size === 4;
        },
        message: 'Options A, B, C, and D must all be non-empty and unique.',
      },
    },
    correctAnswer: {
      type: String,
      enum: ['A', 'B', 'C', 'D'],
      required: [true, 'Correct answer (A-D) is required'],
    },
    marks: {
      type: Number,
      required: true,
      min: [1, 'Marks must be at least 1'],
      max: [100, 'Marks cannot exceed 100'],
      default: 1,
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    explanation: {
      type: String,
      default: '',
      trim: true,
      maxlength: [2000, 'Explanation cannot exceed 2000 characters'],
    },
    source: {
      type: String,
      enum: ['manual', 'gemini'],
      default: 'manual',
    },
  },
  {
    timestamps: true,
  }
);

questionSchema.index({ quiz: 1, order: 1 });

const Question = mongoose.model('Question', questionSchema, 'questions');

export default Question;
