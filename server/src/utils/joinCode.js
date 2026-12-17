import crypto from 'crypto';
import Session from '../models/Session.js';

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const JOIN_CODE_LENGTH = 6;

export async function generateUniqueJoinCode() {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    let code = '';
    for (let i = 0; i < JOIN_CODE_LENGTH; i += 1) {
      code += JOIN_CODE_ALPHABET[crypto.randomInt(0, JOIN_CODE_ALPHABET.length)];
    }

    const exists = await Session.exists({ joinCode: code });
    if (!exists) {
      return code;
    }
  }

  throw new Error('Could not generate a unique join code. Please try again.');
}

export function generateParticipantToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function hashParticipantToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
