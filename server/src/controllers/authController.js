import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { signTeacherToken } from '../middleware/auth.js';
import { AppError, cleanString } from '../middleware/validate.js';

function verifyInviteCode(submittedCode) {
  const expected = env.TEACHER_INVITE_CODE || '';
  if (!expected) return false;
  const submittedHash = crypto.createHash('sha256').update(submittedCode).digest();
  const expectedHash = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(submittedHash, expectedHash);
}

function serializeTeacher(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export async function register(req, res, next) {
  try {
    const name = cleanString(req.body?.name);
    const email = cleanString(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const inviteCode = cleanString(req.body?.inviteCode);

    if (name.length < 2 || name.length > 80) {
      throw new AppError(400, 'Name must be between 2 and 80 characters.');
    }

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      throw new AppError(400, 'Please provide a valid email address.');
    }

    if (password.length < 8 || password.length > 128) {
      throw new AppError(400, 'Password must be between 8 and 128 characters.');
    }

    if (!inviteCode || !verifyInviteCode(inviteCode)) {
      throw new AppError(403, 'Invalid teacher invite code.');
    }

    const existing = await User.findOne({ email });
    if (existing) {
      throw new AppError(409, 'An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const teacher = await User.create({
      name,
      email,
      passwordHash,
      role: 'teacher',
    });

    const token = signTeacherToken(teacher);

    return res.status(201).json({
      message: 'Teacher account created successfully.',
      token,
      teacher: serializeTeacher(teacher),
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const email = cleanString(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      throw new AppError(400, 'Email and password are required.');
    }

    const teacher = await User.findOne({ email }).select('+passwordHash');
    if (!teacher) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const isMatch = await bcrypt.compare(password, teacher.passwordHash);
    if (!isMatch) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const token = signTeacherToken(teacher);

    return res.status(200).json({
      message: 'Logged in successfully.',
      token,
      teacher: serializeTeacher(teacher),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res) {
  return res.status(200).json({
    teacher: serializeTeacher(req.teacher),
  });
}
