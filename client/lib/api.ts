import axios from 'axios'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api'

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/auth/login'
    }
    return Promise.reject(error)
  }
)

export const auth = {
  register: (data: { email: string; password: string; name: string }) =>
    api.post('/auth/register', data),
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  me: () => api.get('/auth/me'),
}

export const subscriptions = {
  getPlans: () => api.get('/subscriptions/plans'),
  getCurrent: () => api.get('/subscriptions/current'),
  subscribe: (planId: number) => api.post('/subscriptions/subscribe', { plan_id: planId }),
  createCheckout: (planId: number) => api.post('/subscriptions/checkout', { plan_id: planId }),
  cancel: () => api.post('/subscriptions/cancel'),
}

export const pipelines = {
  getTypes: () => api.get('/pipelines/types'),
  getAll: () => api.get('/pipelines'),
  getOne: (id: number) => api.get(`/pipelines/${id}`),
  create: (data: { pipeline_type_id: number; name: string; config: any }) =>
    api.post('/pipelines', data),
  delete: (id: number) => api.delete(`/pipelines/${id}`),
  run: (id: number, inputData: any) =>
    api.post(`/pipelines/${id}/run`, { input_data: inputData }),
  getRuns: (id: number) => api.get(`/pipelines/${id}/runs`),
  getRunDetails: (runId: number) => api.get(`/pipelines/runs/${runId}`),
}

export const usage = {
  getStats: (period?: string) => api.get('/usage/stats', { params: { period } }),
  getHistory: (limit?: number, offset?: number) =>
    api.get('/usage/history', { params: { limit, offset } }),
  getDaily: (days?: number) => api.get('/usage/daily', { params: { days } }),
}

export const projects = {
  getAll: () => api.get('/projects'),
  getOne: (id: number) => api.get(`/projects/${id}`),
  delete: (id: number) => api.delete(`/projects/${id}`),
}

export default api
