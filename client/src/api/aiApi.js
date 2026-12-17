import api from './axios.js';

export async function generateQuestionsApi(payload) {
  const { data } = await api.post('/ai/generate-questions', payload, {
    timeout: 60000,
  });
  return data;
}
