import axios from 'axios';

const API_BASE_URL =
  typeof __APP_API_URL__ !== 'undefined'
    ? __APP_API_URL__
    : (typeof process !== 'undefined' && process.env?.VITE_API_URL) || 'http://localhost:5000/api';

const TOKEN_KEY = 'feedback_auth_token';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const authApi = {
  login: (payload) => api.post('/auth/login', payload).then((res) => res.data),
  registerStudent: (payload) => api.post('/auth/register', payload).then((res) => res.data),
  registerAdmin: (payload) => api.post('/auth/register-admin', payload).then((res) => res.data),
  getMe: () => api.get('/auth/me').then((res) => res.data),
};

export const feedbackApi = {
  getCategories: () => api.get('/categories').then((res) => res.data),
  submitFeedback: (payload) => api.post('/feedback', payload).then((res) => res.data),
  getMyFeedback: () => api.get('/feedback/my').then((res) => res.data),
  getAllFeedback: (params = {}) => api.get('/feedback', { params }).then((res) => res.data),
  deleteFeedback: (id) => api.delete(`/feedback/${id}`).then((res) => res.data),
};

export const adminApi = {
  getDashboard: (refresh = false) =>
    api.get('/admin/dashboard', { params: refresh ? { refresh: 'true' } : {} }).then((res) => res.data),
  getCategoryReport: (category, refresh = false) =>
    api
      .get('/admin/category-report', {
        params: refresh ? { category, refresh: 'true' } : { category },
      })
      .then((res) => res.data),
  askQuestion: (payload) => api.post('/admin/ask', payload).then((res) => res.data),
};

export { TOKEN_KEY };
export default api;
