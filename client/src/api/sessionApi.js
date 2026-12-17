import api from './axios.js';

export async function createSession(quizId) {
  const { data } = await api.post('/sessions', { quizId });
  return data;
}

export async function fetchTeacherSessions() {
  const { data } = await api.get('/sessions');
  return data;
}

export async function fetchTeacherSession(sessionId) {
  const { data } = await api.get(`/sessions/${sessionId}`);
  return data;
}

export async function cancelWaitingSessionApi(sessionId) {
  const { data } = await api.delete(`/sessions/${sessionId}`);
  return data;
}

export async function startSessionApi(sessionId) {
  const { data } = await api.post(`/sessions/${sessionId}/start`);
  return data;
}

export async function nextQuestionApi(sessionId, expectedQuestionIndex) {
  const { data } = await api.post(`/sessions/${sessionId}/next`, { expectedQuestionIndex });
  return data;
}

export async function endSessionApi(sessionId, expectedQuestionIndex) {
  const { data } = await api.post(`/sessions/${sessionId}/end`, { expectedQuestionIndex });
  return data;
}

export async function skipWaitingApi(sessionId, expectedQuestionIndex) {
  const { data } = await api.post(`/sessions/${sessionId}/skip-waiting`, {
    expectedQuestionIndex,
  });
  return data;
}

export async function removeStudentApi(sessionId, participantId) {
  const { data } = await api.post(`/sessions/${sessionId}/participants/${participantId}/remove`);
  return data;
}

export async function joinSessionApi(payload) {
  const { data } = await api.post('/sessions/join', payload, {
    skipAuth: true,
    skipAuthRedirect: true,
  });
  return data;
}

export async function fetchStudentState(participantToken) {
  const { data } = await api.get('/sessions/student/state', {
    skipAuth: true,
    skipAuthRedirect: true,
    headers: {
      'x-participant-token': participantToken,
    },
  });
  return data;
}

export async function submitStudentAnswerApi(participantToken, payload) {
  const { data } = await api.post('/sessions/student/answer', payload, {
    skipAuth: true,
    skipAuthRedirect: true,
    headers: {
      'x-participant-token': participantToken,
    },
  });
  return data;
}
