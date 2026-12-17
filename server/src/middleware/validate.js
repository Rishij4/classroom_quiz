import mongoose from 'mongoose';

export class AppError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function isValidObjectId(id) {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
}

export function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function assertObjectId(id, label = 'ID') {
  if (!isValidObjectId(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}
