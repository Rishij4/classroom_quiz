import api from './axios.js';

export async function fetchSessionResults(sessionId) {
  const { data } = await api.get(`/results/sessions/${sessionId}`);
  return data;
}

export async function downloadResultsCsv(sessionId, joinCode = 'session') {
  const response = await api.get(`/results/sessions/${sessionId}/export`, {
    responseType: 'blob',
  });

  const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeCode = String(joinCode).replace(/[^A-Z0-9_-]/gi, '');
  link.href = url;
  link.setAttribute('download', `quiz-results-${safeCode}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
