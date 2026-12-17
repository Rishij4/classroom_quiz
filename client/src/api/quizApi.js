import api from './axios.js';

export async function fetchQuizzes() {
  const { data } = await api.get('/quizzes');
  return data;
}

export async function fetchQuiz(quizId) {
  const { data } = await api.get(`/quizzes/${quizId}`);
  return data;
}

export async function createQuiz(payload) {
  const { data } = await api.post('/quizzes', payload);
  return data;
}

export async function updateQuiz(quizId, payload) {
  const { data } = await api.put(`/quizzes/${quizId}`, payload);
  return data;
}

export async function publishQuiz(quizId) {
  const { data } = await api.patch(`/quizzes/${quizId}/publish`);
  return data;
}

export async function duplicateQuiz(quizId) {
  const { data } = await api.post(`/quizzes/${quizId}/duplicate`);
  return data;
}

export async function deleteQuiz(quizId) {
  const { data } = await api.delete(`/quizzes/${quizId}`);
  return data;
}

export async function createQuestion(quizId, payload) {
  const { data } = await api.post(`/quizzes/${quizId}/questions`, payload);
  return data;
}

export async function createQuestionsBatch(quizId, questions) {
  const { data } = await api.post(`/quizzes/${quizId}/questions/batch`, { questions });
  return data;
}

export async function updateQuestion(quizId, questionId, payload) {
  const { data } = await api.put(`/quizzes/${quizId}/questions/${questionId}`, payload);
  return data;
}

export async function deleteQuestion(quizId, questionId) {
  const { data } = await api.delete(`/quizzes/${quizId}/questions/${questionId}`);
  return data;
}

export async function reorderQuestions(quizId, orderedIds) {
  const { data } = await api.patch(`/quizzes/${quizId}/questions/reorder`, { orderedIds });
  return data;
}
