import mongoose from 'mongoose';

const participantSchema = new mongoose.Schema(
  {
    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Session',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Student name is required'],
      trim: true,
      minlength: [1, 'Name is required'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    rollNumber: {
      type: String,
      required: [true, 'Roll number is required'],
      trim: true,
      maxlength: [40, 'Roll number cannot exceed 40 characters'],
    },
    rollNumberNormalized: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    connected: {
      type: Boolean,
      default: false,
    },
    removed: {
      type: Boolean,
      default: false,
    },
    removedAt: {
      type: Date,
      default: null,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Roll number must be unique within a session
participantSchema.index({ session: 1, rollNumberNormalized: 1 }, { unique: true });

// Automatically delete stored student participant records after 1 day (86,400 seconds)
participantSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });

const Participant = mongoose.model('Participant', participantSchema, 'participants');

export default Participant;
