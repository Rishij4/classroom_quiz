import mongoose from 'mongoose';

const answerSchema = new mongoose.Schema(
  {
    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Session',
      required: true,
    },
    participant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Participant',
      required: true,
    },
    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question',
      required: true,
    },
    questionIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    selectedOption: {
      type: String,
      enum: ['A', 'B', 'C', 'D', null],
      default: null,
    },
    isSkipped: {
      type: Boolean,
      default: false,
    },
    isCorrect: {
      type: Boolean,
      required: true,
      default: false,
    },
    marksAwarded: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Enforce at most one answer per participant per question in a session
answerSchema.index({ session: 1, participant: 1, question: 1 }, { unique: true });
answerSchema.index({ session: 1, questionIndex: 1 });

// Automatically delete stored student answers after 1 day (86,400 seconds)
answerSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });

const Answer = mongoose.model('Answer', answerSchema, 'answers');

export default Answer;
