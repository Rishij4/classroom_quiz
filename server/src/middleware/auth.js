import jwt from 'jsonwebtoken';
import Participant from '../models/Participant.js';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { hashParticipantToken } from '../utils/joinCode.js';

export function signTeacherToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

export function verifyTeacherToken(token) {
  return jwt.verify(token, env.JWT_SECRET);
}

export async function requireTeacherAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    const payload = verifyTeacherToken(token);
    if (!payload?.sub || payload.role !== 'teacher') {
      return res.status(401).json({ message: 'Invalid authentication token.' });
    }

    const teacher = await User.findById(payload.sub).select('-passwordHash');
    if (!teacher || teacher.role !== 'teacher') {
      return res.status(401).json({ message: 'Teacher account no longer exists.' });
    }

    req.teacher = teacher;
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ message: 'Invalid or expired authentication token.' });
  }
}

export async function requireStudentAuth(req, res, next) {
  try {
    const headerToken = req.headers['x-participant-token'];
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const rawToken = typeof headerToken === 'string' && headerToken.trim() ? headerToken.trim() : bearerToken;

    if (!rawToken) {
      return res.status(401).json({ message: 'Participant token is required.' });
    }

    const tokenHash = hashParticipantToken(rawToken);
    const participant = await Participant.findOne({ tokenHash });
    if (!participant) {
      return res.status(401).json({ message: 'Invalid participant session token.' });
    }

    if (participant.removed) {
      return res.status(403).json({
        message: 'You were removed from this quiz session by the teacher.',
        removed: true,
      });
    }

    req.participant = participant;
    return next();
  } catch (err) {
    return next(err);
  }
}
