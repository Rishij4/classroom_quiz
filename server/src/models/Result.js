import mongoose from 'mongoose';

const answerSummarySchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question',
      required: true,
    },
    questionIndex: {
      type: Number,
      required: true,
    },
    selectedOption: {
      type: String,
      enum: ['A', 'B', 'C', 'D', null],
      default: null,
    },
    correctOption: {
      type: String,
      enum: ['A', 'B', 'C', 'D'],
      required: true,
    },
    isSkipped: {
      type: Boolean,
      default: false,
    },
    isCorrect: {
      type: Boolean,
      default: false,
    },
    marksAwarded: {
      type: Number,
      default: 0,
    },
    maxMarks: {
      type: Number,
      required: true,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const resultSchema = new mongoose.Schema(
  {
    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Session',
      required: true,
      index: true,
    },
    quiz: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quiz',
      required: true,
    },
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    participant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Participant',
      required: true,
    },
    studentName: {
      type: String,
      required: true,
      trim: true,
    },
    rollNumber: {
      type: String,
      required: true,
      trim: true,
    },
    score: {
      type: Number,
      required: true,
      min: 0,
    },
    totalMarks: {
      type: Number,
      required: true,
      min: 0,
    },
    percentage: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    answeredCount: {
      type: Number,
      required: true,
      min: 0,
    },
    skippedCount: {
      type: Number,
      required: true,
      min: 0,
    },
    totalQuestions: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['Submitted', 'Partial', 'Not submitted'],
      required: true,
    },
    lastSubmittedAt: {
      type: Date,
      default: null,
    },
    answersSummary: {
      type: [answerSummarySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

resultSchema.index(
  { session: 1, participant: 1 },
  {
    unique: true,
    partialFilterExpression: {
      session: { $type: 'objectId' },
      participant: { $type: 'objectId' },
    },
  }
);

// Automatically delete stored student result records after 1 day (86,400 seconds)
resultSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });

const Result = mongoose.model('Result', resultSchema, 'results');

export default Result;
