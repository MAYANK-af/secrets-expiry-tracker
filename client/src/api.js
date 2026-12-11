import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:3000/api',
  headers: { 'Content-Type': 'application/json' }
});

export async function fetchSummary() {
  const { data } = await api.get('/secrets/summary');
  return data;
}

export async function fetchSecrets(filters = {}) {
  const { data } = await api.get('/secrets', { params: filters });
  return data;
}

export async function fetchSecret(id) {
  const { data } = await api.get(`/secrets/${id}`);
  return data;
}

export async function createSecret(secret) {
  const { data } = await api.post('/secrets', secret);
  return data;
}

export async function updateSecret(id, secret) {
  const { data } = await api.put(`/secrets/${id}`, secret);
  return data;
}

export async function deleteSecret(id) {
  await api.delete(`/secrets/${id}`);
}

export async function renewSecret(id, expiryDate) {
  const { data } = await api.patch(`/secrets/${id}/renew`, { expiryDate });
  return data;
}

export function getErrorMessage(error) {
  return error.response?.data?.error || error.message || 'Something went wrong. Please try again.';
}
