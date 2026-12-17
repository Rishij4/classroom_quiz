import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { verifyTeacherToken } from '../middleware/auth.js';
import Participant from '../models/Participant.js';
import Session from '../models/Session.js';
import User from '../models/User.js';
import { hashParticipantToken } from '../utils/joinCode.js';
import {
  buildStudentSessionSnapshot,
  buildTeacherSessionSnapshot,
  emitTeacherUpdate,
  setSocketServer,
} from '../services/liveSessionService.js';

// Track active socket IDs per participant so multi-tab/refresh transitions don't prematurely mark offline
const participantSockets = new Map();

function addParticipantSocket(participantId, socketId) {
  let set = participantSockets.get(participantId);
  if (!set) {
    set = new Set();
    participantSockets.set(participantId, set);
  }
  set.add(socketId);
  return set.size;
}

function removeParticipantSocket(participantId, socketId) {
  const set = participantSockets.get(participantId);
  if (!set) return 0;
  set.delete(socketId);
  if (set.size === 0) {
    participantSockets.delete(participantId);
    return 0;
  }
  return set.size;
}

export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_ORIGINS,
      credentials: true,
    },
  });

  setSocketServer(io);

  io.use(async (socket, next) => {
    try {
      const auth = socket.handshake.auth || {};

      if (auth.role === 'teacher') {
        const token = typeof auth.token === 'string' ? auth.token.trim() : '';
        const sessionId = typeof auth.sessionId === 'string' ? auth.sessionId.trim() : '';
        if (!token || !sessionId) {
          return next(new Error('Teacher authentication and sessionId required.'));
        }

        const payload = verifyTeacherToken(token);
        if (!payload?.sub || payload.role !== 'teacher') {
          return next(new Error('Invalid teacher token.'));
        }

        const [teacher, session] = await Promise.all([
          User.findById(payload.sub).select('_id role'),
          Session.findById(sessionId).select('_id teacher'),
        ]);

        if (!teacher || teacher.role !== 'teacher') {
          return next(new Error('Teacher account not found.'));
        }
        if (!session || session.teacher.toString() !== teacher._id.toString()) {
          return next(new Error('Session access denied.'));
        }

        socket.data = {
          role: 'teacher',
          teacherId: teacher._id.toString(),
          sessionId: session._id.toString(),
        };
        return next();
      }

      if (auth.role === 'student') {
        const rawToken =
          typeof auth.participantToken === 'string' ? auth.participantToken.trim() : '';
        if (!rawToken) {
          return next(new Error('Participant token required.'));
        }

        const tokenHash = hashParticipantToken(rawToken);
        const participant = await Participant.findOne({ tokenHash });
        if (!participant) {
          return next(new Error('Invalid participant token.'));
        }
        if (participant.removed) {
          return next(new Error('You were removed from this quiz session.'));
        }

        const session = await Session.findById(participant.session).select('_id teacher');
        if (!session) {
          return next(new Error('Session not found.'));
        }

        socket.data = {
          role: 'student',
          participantId: participant._id.toString(),
          sessionId: session._id.toString(),
          teacherId: session.teacher.toString(),
        };
        return next();
      }

      return next(new Error('Invalid socket role.'));
    } catch {
      return next(new Error('Socket authentication failed.'));
    }
  });

  io.on('connection', async (socket) => {
    try {
      const { role, sessionId, teacherId, participantId } = socket.data;

      if (role === 'teacher') {
        await socket.join(`teacher:${sessionId}`);
        const snapshot = await buildTeacherSessionSnapshot(sessionId, teacherId);
        socket.emit('teacher:state_update', snapshot);
      } else if (role === 'student') {
        const participant = await Participant.findById(participantId);
        if (!participant || participant.removed) {
          socket.emit('student:removed', {
            message: 'You were removed from this quiz session by the teacher.',
          });
          socket.disconnect(true);
          return;
        }

        await socket.join(`session:${sessionId}`);
        await socket.join(`participant:${participantId}`);
        addParticipantSocket(participantId, socket.id);

        await Participant.updateOne(
          { _id: participantId },
          { $set: { connected: true, lastSeenAt: new Date() } }
        );

        const studentSnapshot = await buildStudentSessionSnapshot(participant);
        socket.emit('student:state_update', studentSnapshot);
        await emitTeacherUpdate(sessionId, teacherId);
      }
    } catch (err) {
      console.error('Socket connection setup error:', err.message);
    }

    socket.on('disconnect', async () => {
      try {
        if (socket.data?.role === 'student') {
          const { participantId, sessionId, teacherId } = socket.data;
          const remaining = removeParticipantSocket(participantId, socket.id);
          if (remaining === 0) {
            await Participant.updateOne(
              { _id: participantId },
              { $set: { connected: false, lastSeenAt: new Date() } }
            );
            await emitTeacherUpdate(sessionId, teacherId);
          }
        }
      } catch (err) {
        console.error('Socket disconnect cleanup error:', err.message);
      }
    });
  });

  return io;
}
